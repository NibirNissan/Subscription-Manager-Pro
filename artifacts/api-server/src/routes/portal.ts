import { Router, type IRouter } from "express";
import { google } from "googleapis";
import { Seller } from "../models/Seller";
import { getTenantConnection, getSubscriptionModel, getPriceListModel, getProductModel, getKnowledgeBaseModel } from "../lib/tenantDb";
import { phoneLookupLimit, corePhoneDigits, phoneEndRegex, createLimiter, clientIp } from "../lib/rateLimit";

const router: IRouter = Router();

async function getSellerDb(slug: string) {
  let seller = await Seller.findOne({ brandSlug: slug });
  if (!seller) seller = await Seller.findOne({ username: slug });
  if (!seller) return null;
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  return { db, seller };
}

async function getSellerBySlug(slug: string) {
  let seller = await Seller.findOne({ brandSlug: slug });
  if (!seller) seller = await Seller.findOne({ username: slug });
  return seller;
}

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/portal/:sellerUsername/check-status", phoneLookupLimit, async (req, res): Promise<void> => {
  const sellerUsername = String(req.params.sellerUsername);
  const phone = ((req.query.phone as string) || "").replace(/\s+/g, "");

  if (!phone || phone.length < 6) {
    res.status(400).json({ error: "Please provide a valid WhatsApp number" });
    return;
  }

  const result = await getSellerDb(sellerUsername);
  if (!result) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  const Sub = getSubscriptionModel(result.db);

  const digits = corePhoneDigits(phone);

  // Require a full local number (10 core digits for BD) so partial
  // numbers cannot be used to sweep other customers' accounts.
  if (digits.length < 10) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const regex = phoneEndRegex(digits);

  const subs = await Sub.find({
    whatsappNumber: { $regex: regex },
    isDeleted: { $ne: true },
    isCancelled: { $ne: true },
  });

  if (subs.length === 0) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const subscriptions = subs.map((sub: any) => {
    const expiryDate = new Date(sub.expiryDate);
    const isOneTime = Boolean(sub.isOneTime);
    const daysLeft = isOneTime ? 99999 : calcDaysLeft(expiryDate);
    const deviceName = sub.deviceName || "";
    const isTvDevice = /tv/i.test(deviceName) || sub.deviceType === "TV";
    return {
      product: sub.product || "Unknown",
      profileName: sub.profileName || "",
      customerName: sub.customerName,
      gmail: sub.gmail || "",
      accountPassword: sub.accountPassword || "",
      pin: sub.pin || "",
      deviceName,
      isTvDevice,
      isCancelled: sub.isCancelled || false,
      isOneTime,
      startDate: new Date(sub.startDate).toISOString(),
      expiryDate: expiryDate.toISOString(),
      daysLeft,
      isExpired: isOneTime ? false : daysLeft <= 0,
    };
  });

  res.json({ found: true, subscriptions });
});

router.get("/portal/:sellerUsername/pricelist", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }

  const PL = getPriceListModel(result.db);
  const items = await PL.find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      price: item.price,
      details: item.details,
      createdAt: item.createdAt.toISOString(),
    }))
  );
});

router.get("/portal/:sellerUsername/products", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }

  const Prod = getProductModel(result.db);
  const items = await Prod.find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      description: item.description,
      price: item.price,
      category: item.category,
      createdAt: item.createdAt.toISOString(),
    }))
  );
});

router.get("/portal/:sellerUsername/kb", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }
  const KB = getKnowledgeBaseModel(result.db);
  const entries = await KB.find().sort({ topic: 1, createdAt: 1 });
  res.json(
    entries.map((e: any) => ({
      id: e._id.toString(),
      topic: e.topic,
      question: e.question,
      answer: e.answer,
    }))
  );
});

router.get("/portal/:sellerUsername/info", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const seller = await getSellerBySlug(sellerUsername);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  res.json({
    username: (seller as any).username,
    businessName: (seller as any).businessName,
    displayName: (seller as any).displayName,
    phone: (seller as any).phone || "",
    logoUrl: (seller as any).logoUrl || "",
    publicBrandName: (seller as any).publicBrandName || "",
    brandSlug: (seller as any).brandSlug || "",
    primaryCurrency: (seller as any).primaryCurrency || "BDT",
    secondaryCurrency: (seller as any).secondaryCurrency || "USD",
    exchangeRate: (seller as any).exchangeRate || 120,
  });
});

// ---------------------------------------------------------------------------
// In-memory rate limiter: 3 OTP requests per hour per (phone::product) key
// ---------------------------------------------------------------------------
interface RateBucket { count: number; resetAt: number }
const rateLimiter = new Map<string, RateBucket>();
const MAX_REQUESTS = 3;
const WINDOW_MS = 60 * 60 * 1000;

function checkRateLimit(key: string): { allowed: boolean; remaining: number; resetInMs: number } {
  const now = Date.now();
  let bucket = rateLimiter.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    rateLimiter.set(key, bucket);
  }
  if (bucket.count >= MAX_REQUESTS) {
    return { allowed: false, remaining: 0, resetInMs: bucket.resetAt - now };
  }
  bucket.count += 1;
  return { allowed: true, remaining: MAX_REQUESTS - bucket.count, resetInMs: bucket.resetAt - now };
}

// ---------------------------------------------------------------------------
// Gmail API helpers
// ---------------------------------------------------------------------------
function getGmailClient() {
  const oauth2 = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
  );
  oauth2.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  return google.gmail({ version: "v1", auth: oauth2 });
}

function decodeBase64url(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");
}

// Returns the raw HTML of the email (prefers text/html part, falls back to text/plain)
function extractRawHtmlFromPayload(payload: any): string {
  if (!payload) return "";
  const mimeType: string = payload.mimeType || "";

  if (mimeType === "text/html" && payload.body?.data) {
    return decodeBase64url(payload.body.data);
  }
  if (mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64url(payload.body.data);
  }
  if (payload.parts && Array.isArray(payload.parts)) {
    // Prefer HTML part for link extraction
    const htmlPart = payload.parts.find((p: any) => p.mimeType === "text/html");
    if (htmlPart) return extractRawHtmlFromPayload(htmlPart);
    // Recurse into nested multipart
    for (const part of payload.parts) {
      const result = extractRawHtmlFromPayload(part);
      if (result) return result;
    }
  }
  return "";
}

// Convert HTML to plain readable text
function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

// Extract OTP code from plain text — tries specific patterns first, then generic
function extractOtpCode(text: string): string | null {
  if (!text) return null;
  const patterns = [
    /temporary access code[^\d]*(\d{4,8})/i,
    /temporary code[^\d]*(\d{4,8})/i,
    /access code[:\s]+(\d{4,8})/i,
    /your code[:\s]+(\d{4,8})/i,
    /verification code[:\s]+(\d{4,8})/i,
    /code[:\s]+(\d{4,8})/i,
    // NOTE: no "any 4/6 digit number" fallback. It used to pick up years
    // (e.g. "2026") or footer numbers and show customers a wrong code.
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }
  return null;
}

// Find the "Get Code" / "Verify" link URL from the raw email HTML
// Netflix now sends a button link instead of putting the code in the body
function extractGetCodeUrl(html: string): string | null {
  // Strategy 1: anchor tag whose visible text matches "get code", "verify", "access code", etc.
  const anchorRe = /<a(?:\s[^>]*)?\shref=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRe.exec(html)) !== null) {
    const href = match[1].trim();
    const label = match[2].replace(/<[^>]+>/g, "").toLowerCase().trim();
    if (/get\s*code|access\s*code/i.test(label)) {
      return href;
    }
  }

  // Strategy 2: Netflix travel/verify/code URLs inside href attributes
  const netflixHrefRe = /href=['"]?(https?:\/\/(?:www\.|mailer\.)?netflix\.com\/[^'">\s]*(?:travel|verify|code|access|member)[^'">\s]*)/gi;
  while ((match = netflixHrefRe.exec(html)) !== null) {
    return match[1];
  }

  // Strategy 3: click-tracking mailer.netflix.com links (redirect to the verify page)
  const mailerRe = /href=['"]?(https?:\/\/mailer\.netflix\.com[^'">\s]+)/gi;
  match = mailerRe.exec(html);
  if (match) return match[1];

  // Strategy 4: any Netflix.com link (last resort)
  const anyNetflixRe = /href=['"]?(https?:\/\/(?:www\.)?netflix\.com\/[^'">\s]+)/gi;
  match = anyNetflixRe.exec(html);
  if (match) return match[1];

  return null;
}

// Follow a Netflix "Get Code" link and extract the numeric code from the landing page
async function fetchCodeFromNetflixPage(url: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = await res.text();
    return extractOtpCode(htmlToText(html));
  } catch {
    return null;
  }
}

// Main function: get Netflix OTP from master Gmail inbox
// Tries the "Get Code" link approach first, falls back to direct body extraction
async function fetchNetflixOtpFromGmail(netflixAccountEmail: string): Promise<{ code: string | null; debugInfo: string }> {
  const gmail = getGmailClient();
  const afterTimestamp = Math.floor((Date.now() - 10 * 60 * 1000) / 1000);

  // Broad search — we verify the recipient ourselves below
  const query = `from:info@account.netflix.com after:${afterTimestamp}`;

  const listRes = await gmail.users.messages.list({ userId: "me", q: query, maxResults: 10 });
  const messages = listRes.data.messages;
  if (!messages || messages.length === 0) {
    return { code: null, debugInfo: "no_emails_found" };
  }

  for (const msg of messages) {
    const fullMsg = await gmail.users.messages.get({ userId: "me", id: msg.id!, format: "full" });
    const payload = fullMsg.data.payload;
    if (!payload) continue;

    const headers: Array<{ name: string; value: string }> = payload.headers || [];

    // Verify the original recipient matches the customer's Netflix account email
    const toHeader = headers.find(h => h.name.toLowerCase() === "to")?.value || "";
    const deliveredTo = headers.find(h => h.name.toLowerCase() === "delivered-to")?.value || "";
    const xFwdTo = headers.find(h => h.name.toLowerCase() === "x-forwarded-to")?.value || "";
    const recipientText = [toHeader, deliveredTo, xFwdTo].join(" ").toLowerCase();
    const targetEmail = netflixAccountEmail.toLowerCase();

    // Skip if headers are present but none contain the customer's email
    if (recipientText.trim().length > 0 && !recipientText.includes(targetEmail)) {
      continue;
    }

    const subject = headers.find(h => h.name.toLowerCase() === "subject")?.value || "";
    const rawHtml = extractRawHtmlFromPayload(payload);

    // ── Approach 1: find and follow the "Get Code" button link ──
    const codeUrl = extractGetCodeUrl(rawHtml);
    if (codeUrl) {
      const codeFromPage = await fetchCodeFromNetflixPage(codeUrl);
      if (codeFromPage) return { code: codeFromPage, debugInfo: "link_followed" };
    }

    // ── Approach 2: extract code directly from email body / subject ──
    let code = extractOtpCode(subject);
    if (!code) code = extractOtpCode(htmlToText(rawHtml));
    if (code) return { code, debugInfo: "direct_extraction" };
  }

  return { code: null, debugInfo: "emails_found_no_code" };
}

// ---------------------------------------------------------------------------
// POST /api/portal/:sellerUsername/otp
// Body: { phone, product }
// Public endpoint — no auth required (customer portal)
// ---------------------------------------------------------------------------
const otpIpLimiter = createLimiter(10, 60 * 60 * 1000);

router.post("/portal/:sellerUsername/otp", async (req, res): Promise<void> => {
  // The code service stays off until the mailbox reader is set up and the
  // admin turns it on with HOUSEHOLD_CODE_ENABLED=true. The portal shows a
  // friendly "contact us on WhatsApp" message for this error code.
  if (process.env.HOUSEHOLD_CODE_ENABLED !== "true") {
    res.status(503).json({ error: "CODE_SERVICE_NOT_READY" });
    return;
  }

  const ipHit = otpIpLimiter(`otp::${clientIp(req)}`);
  if (!ipHit.allowed) {
    res.status(429).json({ error: "Too many code requests from this device. Please try again later." });
    return;
  }

  if (
    !process.env.GMAIL_CLIENT_ID ||
    !process.env.GMAIL_CLIENT_SECRET ||
    !process.env.GMAIL_REFRESH_TOKEN
  ) {
    res.status(503).json({ error: "OTP service is not configured. Contact admin." });
    return;
  }

  const { sellerUsername } = req.params;
  const { phone: rawPhone, product } = req.body as { phone?: string; product?: string };

  if (!rawPhone || !product) {
    res.status(400).json({ error: "phone and product are required" });
    return;
  }

  const phone = corePhoneDigits(rawPhone);
  if (phone.length < 10) {
    res.status(400).json({ error: "Please enter your full phone number." });
    return;
  }
  const rlKey = `${sellerUsername}::${phone}::${product.toLowerCase()}`;

  const rl = checkRateLimit(rlKey);
  if (!rl.allowed) {
    const minutesLeft = Math.ceil(rl.resetInMs / 60000);
    res.status(429).json({
      error: `Too many requests. You can request an OTP ${MAX_REQUESTS} times per hour. Try again in ~${minutesLeft} minute(s).`,
    });
    return;
  }

  // Find seller + tenant DB
  const sellerResult = await getSellerDb(sellerUsername);
  if (!sellerResult) {
    res.status(404).json({ error: "Seller not found." });
    return;
  }

  // Find subscription in tenant DB
  const Sub = getSubscriptionModel(sellerResult.db);
  const sub = await Sub.findOne({
    whatsappNumber: { $regex: phoneEndRegex(phone) },
    isCancelled: { $ne: true },
    product: { $regex: new RegExp(`^${product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    isDeleted: { $ne: true },
  }).lean() as any;

  if (!sub) {
    res.status(404).json({ error: "Subscription not found for this phone number and product." });
    return;
  }

  // Must be active
  const daysLeft = Math.ceil((new Date(sub.expiryDate).getTime() - Date.now()) / 86400000);
  if (daysLeft <= 0) {
    res.status(403).json({ error: "Your subscription has expired. Please renew to use this feature." });
    return;
  }

  // TV devices excluded
  const deviceName = (sub.deviceName || "").toLowerCase();
  if (deviceName.includes("tv") || sub.deviceType === "TV") {
    res.status(403).json({ error: "TV_DEVICE" });
    return;
  }

  const netflixEmail = (sub.gmail || "").trim().toLowerCase();
  if (!netflixEmail) {
    res.status(400).json({ error: "No Netflix account email is linked to this subscription. Contact admin." });
    return;
  }

  try {
    const { code, debugInfo } = await fetchNetflixOtpFromGmail(netflixEmail);

    if (!code) {
      const msg = debugInfo === "no_emails_found"
        ? "No Netflix email found in the last 10 minutes. Please click 'Send Email' on Netflix, wait 30 seconds, then try again."
        : "No code found. Please click 'Send Email' on Netflix, wait 30 seconds, then try again.";
      res.status(404).json({ error: msg, remaining: rl.remaining });
      return;
    }

    res.json({ code, remaining: rl.remaining });
  } catch (err: any) {
    // Log the real error server-side so we can diagnose it
    console.error("[OTP] Gmail API error:", err?.message || err);
    const msg = (err?.message || "").toLowerCase();
    if (msg.includes("insufficient") || msg.includes("scope") || msg.includes("forbidden")) {
      res.status(403).json({ error: "Gmail API permission error: the token does not have email read access. Contact admin to re-authorise." });
    } else if (msg.includes("invalid_grant") || msg.includes("token expired") || err?.response?.status === 401) {
      res.status(401).json({ error: "Gmail API authentication failed. The refresh token may have expired — contact admin." });
    } else if (msg.includes("quota") || msg.includes("rate limit") || err?.response?.status === 429) {
      res.status(429).json({ error: "Gmail API quota exceeded. Please try again in a few minutes." });
    } else {
      res.status(500).json({ error: `Email service error: ${err?.message || "Unknown error"}. Please try again.` });
    }
  }
});

// ---------------------------------------------------------------------------
// Startup Gmail connectivity probe — runs once when the module is loaded
// ---------------------------------------------------------------------------
(async () => {
  if (
    !process.env.GMAIL_CLIENT_ID ||
    !process.env.GMAIL_CLIENT_SECRET ||
    !process.env.GMAIL_REFRESH_TOKEN
  ) {
    console.warn("[OTP] ⚠️  Gmail secrets not set — OTP feature disabled.");
    return;
  }
  const token = process.env.GMAIL_REFRESH_TOKEN || "";
  console.log(`[OTP] Token loaded — length: ${token.length}, starts with: "${token.slice(0, 8)}..."`);
  try {
    // Exchange refresh token for access token and inspect its scopes
    const oauth2 = new google.auth.OAuth2(
      process.env.GMAIL_CLIENT_ID,
      process.env.GMAIL_CLIENT_SECRET,
    );
    oauth2.setCredentials({ refresh_token: token });
    const { credentials } = await oauth2.refreshAccessToken();
    const accessToken = credentials.access_token;
    if (accessToken) {
      const infoRes = await fetch(`https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=${accessToken}`);
      const info: any = await infoRes.json();
      if (info.error) {
        console.error("[OTP] Token info error:", info.error, info.error_description);
      } else {
        console.log("[OTP] Token scopes:", info.scope || "(none)");
        const hasGmail = (info.scope || "").includes("gmail.readonly") || (info.scope || "").includes("mail.google");
        if (hasGmail) {
          console.log("[OTP] ✅ gmail.readonly scope confirmed — ready.");
        } else {
          console.error("[OTP] ❌ gmail.readonly scope missing. Token only has:", info.scope);
          // Print the exact URL the user should visit to get the correct token
          const authUrl = `https://accounts.google.com/o/oauth2/auth?client_id=${encodeURIComponent(process.env.GMAIL_CLIENT_ID!)}&redirect_uri=${encodeURIComponent("https://developers.google.com/oauthplayground")}&response_type=code&scope=${encodeURIComponent("https://www.googleapis.com/auth/gmail.readonly")}&access_type=offline&prompt=consent`;
          console.log("[OTP] 👉 Visit this URL to authorise with the correct scope:");
          console.log("[OTP] " + authUrl);
          console.log("[OTP] After approving, paste the auth code into OAuth Playground Step 2 to get a refresh token.");
        }
      }
    }
    // Try the real Gmail API call
    const gmail = getGmailClient();
    await gmail.users.labels.list({ userId: "me" });
    console.log("[OTP] ✅ Gmail API connected and token is valid.");
  } catch (err: any) {
    console.error("[OTP] ❌ Gmail API startup check FAILED:", err?.message || err);
  }
})();

export default router;
