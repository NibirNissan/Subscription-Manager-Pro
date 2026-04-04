import { Router, type IRouter } from "express";
import { google } from "googleapis";
import { Seller } from "../models/Seller";
import { getTenantConnection, getSubscriptionModel, getPriceListModel, getProductModel, getKnowledgeBaseModel } from "../lib/tenantDb";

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

router.get("/portal/:sellerUsername/check-status", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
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
  const subs = await Sub.find({
    whatsappNumber: { $regex: phone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") },
  });

  if (subs.length === 0) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const subscriptions = subs.map((sub: any) => {
    const expiryDate = new Date(sub.expiryDate);
    const daysLeft = calcDaysLeft(expiryDate);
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
      startDate: new Date(sub.startDate).toISOString(),
      expiryDate: expiryDate.toISOString(),
      daysLeft,
      isExpired: daysLeft <= 0,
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

function extractTextFromPayload(payload: any): string {
  if (!payload) return "";
  const mimeType: string = payload.mimeType || "";
  if ((mimeType === "text/plain" || mimeType === "text/html") && payload.body?.data) {
    let text = decodeBase64url(payload.body.data);
    if (mimeType === "text/html") text = text.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
    return text;
  }
  if (payload.parts && Array.isArray(payload.parts)) {
    return payload.parts.map(extractTextFromPayload).join("\n");
  }
  return "";
}

function extractOtpCode(text: string): string | null {
  if (!text) return null;
  const patterns = [
    /temporary access code[^\d]*(\d{4,8})/i,
    /temporary code[^\d]*(\d{4,8})/i,
    /access code[:\s]+(\d{4,8})/i,
    /your code[:\s]+(\d{4,8})/i,
    /verification code[:\s]+(\d{4,8})/i,
    /code[:\s]+(\d{4,8})/i,
    /\b(\d{6})\b/,
    /\b(\d{4})\b/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }
  return null;
}

async function fetchNetflixOtpFromGmail(netflixAccountEmail: string): Promise<string | null> {
  const gmail = getGmailClient();
  const afterTimestamp = Math.floor((Date.now() - 10 * 60 * 1000) / 1000);
  const query = `from:info@account.netflix.com deliveredto:${netflixAccountEmail} after:${afterTimestamp}`;

  const listRes = await gmail.users.messages.list({ userId: "me", q: query, maxResults: 5 });
  const messages = listRes.data.messages;
  if (!messages || messages.length === 0) return null;

  for (const msg of messages) {
    const fullMsg = await gmail.users.messages.get({ userId: "me", id: msg.id!, format: "full" });
    const payload = fullMsg.data.payload;
    if (!payload) continue;

    const headers: Array<{ name: string; value: string }> = payload.headers || [];
    const subject = headers.find(h => h.name.toLowerCase() === "subject")?.value || "";

    // Extra safety: confirm the original recipient matches
    const toHeader = headers.find(h => h.name.toLowerCase() === "to")?.value || "";
    const deliveredTo = headers.find(h => h.name.toLowerCase() === "delivered-to")?.value || "";
    const xFwdTo = headers.find(h => h.name.toLowerCase() === "x-forwarded-to")?.value || "";
    const recipientText = [toHeader, deliveredTo, xFwdTo].join(" ").toLowerCase();

    if (recipientText.length > 0 && !recipientText.includes(netflixAccountEmail.toLowerCase())) {
      continue;
    }

    let code = extractOtpCode(subject);
    if (!code) {
      const bodyText = extractTextFromPayload(payload);
      code = extractOtpCode(bodyText);
    }
    if (code) return code;
  }
  return null;
}

// ---------------------------------------------------------------------------
// POST /api/portal/:sellerUsername/otp
// Body: { phone, product }
// Public endpoint — no auth required (customer portal)
// ---------------------------------------------------------------------------
router.post("/portal/:sellerUsername/otp", async (req, res): Promise<void> => {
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

  const phone = rawPhone.replace(/\s+/g, "");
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
    whatsappNumber: { $regex: phone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") },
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
    const code = await fetchNetflixOtpFromGmail(netflixEmail);

    if (!code) {
      res.status(404).json({
        error: "No code found. Please click 'Send Email' on Netflix and wait 30 seconds before retrying.",
        remaining: rl.remaining,
      });
      return;
    }

    res.json({ code, remaining: rl.remaining });
  } catch (err: any) {
    const msg = (err?.message || "").toLowerCase();
    if (msg.includes("invalid_grant") || msg.includes("token")) {
      res.status(401).json({ error: "Gmail API authentication failed. Contact admin." });
    } else if (msg.includes("quota") || msg.includes("rate")) {
      res.status(429).json({ error: "Gmail API quota exceeded. Please try again later." });
    } else {
      res.status(500).json({ error: "Could not connect to email service. Please try again." });
    }
  }
});

export default router;
