import { Router, type IRouter } from "express";
import { google } from "googleapis";
import { Subscription } from "../models/Subscription";

const router: IRouter = Router();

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
// Gmail API OAuth2 client (uses master Gmail account credentials)
// ---------------------------------------------------------------------------
function getGmailClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.GMAIL_REFRESH_TOKEN,
  });
  return google.gmail({ version: "v1", auth: oauth2Client });
}

// ---------------------------------------------------------------------------
// Extract OTP code from decoded email text
// ---------------------------------------------------------------------------
function extractOtpCode(text: string): string | null {
  if (!text) return null;
  const patterns = [
    /temporary access code[^\d]*(\d{4,8})/i,
    /temporary code[^\d]*(\d{4,8})/i,
    /access code[:\s]+(\d{4,8})/i,
    /your code[:\s]+(\d{4,8})/i,
    /verification code[:\s]+(\d{4,8})/i,
    /code[:\s]+(\d{4,8})/i,
    // Standalone prominent number — 6 digit first (most common), then 4
    /\b(\d{6})\b/,
    /\b(\d{4})\b/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Decode base64url-encoded Gmail message part data
// ---------------------------------------------------------------------------
function decodeBase64url(data: string): string {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(base64, "base64").toString("utf-8");
}

// ---------------------------------------------------------------------------
// Recursively extract plain text from a Gmail message payload
// ---------------------------------------------------------------------------
function extractTextFromPayload(payload: any): string {
  if (!payload) return "";

  const mimeType: string = payload.mimeType || "";

  // Leaf text parts
  if ((mimeType === "text/plain" || mimeType === "text/html") && payload.body?.data) {
    let text = decodeBase64url(payload.body.data);
    if (mimeType === "text/html") {
      // Strip HTML tags
      text = text.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&#\d+;/g, "");
    }
    return text;
  }

  // Recurse into multipart parts
  if (payload.parts && Array.isArray(payload.parts)) {
    return payload.parts.map(extractTextFromPayload).join("\n");
  }

  return "";
}

// ---------------------------------------------------------------------------
// Search Master Gmail for a Netflix OTP email addressed to the customer's
// Netflix account email, received in the last 10 minutes.
// ---------------------------------------------------------------------------
async function fetchNetflixOtpFromGmail(netflixAccountEmail: string): Promise<string | null> {
  const gmail = getGmailClient();

  // Gmail search query — searches master inbox for Netflix emails
  // The "deliveredto:" operator matches the original To/Delivered-To header
  // even when email is forwarded into the master account.
  const afterTimestamp = Math.floor((Date.now() - 10 * 60 * 1000) / 1000);
  const query = `from:info@account.netflix.com deliveredto:${netflixAccountEmail} after:${afterTimestamp}`;

  const listRes = await gmail.users.messages.list({
    userId: "me",
    q: query,
    maxResults: 5,
  });

  const messages = listRes.data.messages;
  if (!messages || messages.length === 0) return null;

  // Process newest first (list is already newest-first by default)
  for (const msg of messages) {
    const fullMsg = await gmail.users.messages.get({
      userId: "me",
      id: msg.id!,
      format: "full",
    });

    const payload = fullMsg.data.payload;
    if (!payload) continue;

    // Check subject for relevance
    const headers: Array<{ name: string; value: string }> = payload.headers || [];
    const subject = headers.find(h => h.name.toLowerCase() === "subject")?.value || "";

    // Also verify the original recipient matches (extra safety check)
    const toHeader = headers.find(h => h.name.toLowerCase() === "to")?.value || "";
    const deliveredTo = headers.find(h => h.name.toLowerCase() === "delivered-to")?.value || "";
    const xForwardedTo = headers.find(h => h.name.toLowerCase() === "x-forwarded-to")?.value || "";

    const recipientHeaders = [toHeader, deliveredTo, xForwardedTo].join(" ").toLowerCase();
    const accountEmail = netflixAccountEmail.toLowerCase();

    // If none of the recipient headers contain the account email, skip
    // (unless Gmail query already filtered perfectly — keep as safety net)
    if (
      recipientHeaders.length > 0 &&
      !recipientHeaders.includes(accountEmail)
    ) {
      continue;
    }

    // Try to extract from subject first
    let code = extractOtpCode(subject);

    // Then from body
    if (!code) {
      const bodyText = extractTextFromPayload(payload);
      code = extractOtpCode(bodyText);
    }

    if (code) return code;
  }

  return null;
}

// ---------------------------------------------------------------------------
// POST /api/subscriptions/otp
// Body: { phone, product }
// Public endpoint — used by the customer portal (no seller auth)
// ---------------------------------------------------------------------------
router.post("/subscriptions/otp", async (req, res): Promise<void> => {
  // Validate Gmail API config
  if (
    !process.env.GMAIL_CLIENT_ID ||
    !process.env.GMAIL_CLIENT_SECRET ||
    !process.env.GMAIL_REFRESH_TOKEN ||
    !process.env.GMAIL_MASTER_EMAIL
  ) {
    res.status(503).json({ error: "OTP service is not configured. Please contact admin." });
    return;
  }

  const { phone: rawPhone, product } = req.body as { phone?: string; product?: string };

  if (!rawPhone || !product) {
    res.status(400).json({ error: "phone and product are required" });
    return;
  }

  const phone = rawPhone.replace(/\s+/g, "");
  const rlKey = `${phone}::${product.toLowerCase()}`;

  // Rate limit check
  const rl = checkRateLimit(rlKey);
  if (!rl.allowed) {
    const minutesLeft = Math.ceil(rl.resetInMs / 60000);
    res.status(429).json({
      error: `Too many requests. You can request an OTP ${MAX_REQUESTS} times per hour. Try again in ~${minutesLeft} minute(s).`,
      resetInMs: rl.resetInMs,
    });
    return;
  }

  // Find the subscription
  const sub = await Subscription.findOne({
    whatsappNumber: { $regex: phone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") },
    product: { $regex: new RegExp(`^${product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    isDeleted: { $ne: true },
  }).lean() as any;

  if (!sub) {
    res.status(404).json({ error: "Subscription not found for this phone number and product." });
    return;
  }

  // Must be active (not expired)
  const daysLeft = Math.ceil((new Date(sub.expiryDate).getTime() - Date.now()) / 86400000);
  if (daysLeft <= 0) {
    res.status(403).json({ error: "Your subscription has expired. Please renew to use this feature." });
    return;
  }

  // TV devices cannot use OTP
  const deviceName = (sub.deviceName || "").toLowerCase();
  if (deviceName.includes("tv") || sub.deviceType === "TV") {
    res.status(403).json({ error: "TV_DEVICE" });
    return;
  }

  // Must have a linked Gmail (Netflix account email)
  const netflixEmail = (sub.gmail || "").trim().toLowerCase();
  if (!netflixEmail) {
    res.status(400).json({ error: "No Netflix account email is linked to this subscription. Contact admin." });
    return;
  }

  // Fetch OTP from Master Gmail via Gmail API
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
    const status = err?.response?.status || err?.code;

    if (status === 401 || msg.includes("invalid_grant") || msg.includes("token")) {
      res.status(401).json({
        error: "Gmail API authentication failed. The refresh token may have expired. Contact admin.",
      });
    } else if (status === 403 || msg.includes("quota") || msg.includes("rate")) {
      res.status(429).json({
        error: "Gmail API quota exceeded. Please try again later.",
      });
    } else {
      res.status(500).json({
        error: "Could not connect to the email service. Please try again in a moment.",
      });
    }
  }
});

export default router;
