import { Router, type IRouter } from "express";
import { ImapFlow } from "imapflow";
import { Subscription } from "../models/Subscription";
import { Seller } from "../models/Seller";
import { getTenantConnection, getAccountInventoryModel } from "../lib/tenantDb";

const router: IRouter = Router();

// ---------------------------------------------------------------------------
// In-memory rate limiter: 3 OTP requests per hour per (phone::product) key
// ---------------------------------------------------------------------------
interface RateBucket { count: number; resetAt: number }
const rateLimiter = new Map<string, RateBucket>();
const MAX_REQUESTS = 3;
const WINDOW_MS = 60 * 60 * 1000; // 1 hour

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
// Decode quoted-printable encoding (Gmail often encodes email body this way)
// ---------------------------------------------------------------------------
function decodeQP(text: string): string {
  return text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// ---------------------------------------------------------------------------
// Decode base64 MIME parts
// ---------------------------------------------------------------------------
function decodeBase64(text: string): string {
  try {
    return Buffer.from(text.replace(/\s+/g, ""), "base64").toString("utf-8");
  } catch {
    return text;
  }
}

// ---------------------------------------------------------------------------
// Extract readable text from raw MIME source (without external parser)
// ---------------------------------------------------------------------------
function extractTextFromMime(source: Buffer): string {
  const raw = source.toString("utf-8");

  // Try to find text/plain or text/html parts
  const parts: string[] = [];

  // Split by MIME boundaries
  const boundaryMatch = raw.match(/boundary="?([^"\r\n;]+)"?/i);
  if (boundaryMatch) {
    const boundary = boundaryMatch[1];
    const sections = raw.split(new RegExp(`--${boundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g"));
    for (const section of sections) {
      const isTextPart = /content-type:\s*text\//i.test(section);
      if (!isTextPart) continue;
      const isBase64 = /content-transfer-encoding:\s*base64/i.test(section);
      const isQP = /content-transfer-encoding:\s*quoted-printable/i.test(section);
      // Body is after double CRLF
      const bodyMatch = section.match(/\r?\n\r?\n([\s\S]+)/);
      if (!bodyMatch) continue;
      let body = bodyMatch[1].trim();
      if (isBase64) body = decodeBase64(body);
      else if (isQP) body = decodeQP(body);
      // Strip HTML tags for html parts
      body = body.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&#\d+;/g, " ");
      parts.push(body);
    }
  }

  // Fallback: use entire raw source stripped of tags
  if (parts.length === 0) {
    parts.push(raw.replace(/<[^>]+>/g, " "));
  }

  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// Extract OTP code from decoded text
// ---------------------------------------------------------------------------
function extractOtpCode(text: string): string | null {
  if (!text) return null;

  const patterns = [
    /temporary access code[^\d]*(\d{4,8})/i,
    /access code[:\s]+(\d{4,8})/i,
    /your code[:\s]+(\d{4,8})/i,
    /verification code[:\s]+(\d{4,8})/i,
    /code[:\s]+(\d{4,8})/i,
    // Standalone 6-digit number (most common in Netflix emails)
    /\b(\d{6})\b/,
    /\b(\d{4})\b/,
  ];

  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m) return m[1];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Fetch the latest Netflix OTP email via IMAP
// ---------------------------------------------------------------------------
async function fetchNetflixOtp(gmail: string, password: string): Promise<string | null> {
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: gmail, pass: password },
    logger: false,
    tls: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");

    try {
      const since = new Date(Date.now() - 10 * 60 * 1000);

      // Search for emails from Netflix sent in the last 10 minutes
      const uids = await client.search({ since, from: "info@account.netflix.com" });

      if (!uids || uids.length === 0) return null;

      // Process from newest UID to oldest
      const sortedUids = [...uids].sort((a, b) => Number(b) - Number(a));

      for (const uid of sortedUids) {
        const msg = await client.fetchOne(String(uid), { envelope: true, source: true });
        if (!msg) continue;

        const subject = msg.envelope?.subject || "";
        const isRelevant =
          /access code/i.test(subject) ||
          /traveling/i.test(subject) ||
          /household/i.test(subject) ||
          /verify/i.test(subject) ||
          /temporary/i.test(subject) ||
          /netflix/i.test(subject);

        if (!isRelevant) continue;

        // Try subject first (sometimes code is in subject)
        let code = extractOtpCode(subject);
        if (!code && msg.source) {
          const bodyText = extractTextFromMime(msg.source);
          code = extractOtpCode(bodyText);
        }

        if (code) return code;
      }
    } finally {
      lock.release();
    }

    return null;
  } finally {
    try { await client.logout(); } catch {}
  }
}

// ---------------------------------------------------------------------------
// POST /api/subscriptions/otp
// Body: { phone, product }
// Public endpoint — no seller auth required (customer portal use)
// ---------------------------------------------------------------------------
router.post("/subscriptions/otp", async (req, res): Promise<void> => {
  const { phone: rawPhone, product } = req.body as { phone?: string; product?: string };

  if (!rawPhone || !product) {
    res.status(400).json({ error: "phone and product are required" });
    return;
  }

  const phone = rawPhone.replace(/\s+/g, "");
  const rlKey = `${phone}::${product.toLowerCase()}`;

  // Rate limit check (consume 1 token per request)
  const rl = checkRateLimit(rlKey);
  if (!rl.allowed) {
    const minutesLeft = Math.ceil(rl.resetInMs / 60000);
    res.status(429).json({
      error: `Too many requests. You can request an OTP ${MAX_REQUESTS} times per hour. Try again in ~${minutesLeft} minute(s).`,
      resetInMs: rl.resetInMs,
    });
    return;
  }

  // Find the subscription by phone + product
  const sub = await Subscription.findOne({
    whatsappNumber: { $regex: phone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") },
    product: { $regex: new RegExp(`^${product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    isDeleted: { $ne: true },
  }).lean() as any;

  if (!sub) {
    res.status(404).json({ error: "Subscription not found for this phone and product." });
    return;
  }

  // Must not be expired
  const daysLeft = Math.ceil((new Date(sub.expiryDate).getTime() - Date.now()) / 86400000);
  if (daysLeft <= 0) {
    res.status(403).json({ error: "Your subscription has expired. Please renew to use this feature." });
    return;
  }

  // TV devices are excluded from OTP
  const deviceName = (sub.deviceName || "").toLowerCase();
  if (deviceName.includes("tv")) {
    res.status(403).json({ error: "TV_DEVICE" });
    return;
  }

  const gmail = (sub.gmail || "").trim().toLowerCase();
  if (!gmail) {
    res.status(400).json({ error: "No account email is linked to this subscription. Contact admin." });
    return;
  }

  // Get IMAP password: try inventory account first (admin-set), fall back to accountPassword on sub
  let imapPassword = (sub.accountPassword || "").trim();

  try {
    const seller = await Seller.findOne().lean() as any;
    if (seller?.tenantMongoUri) {
      const db = await getTenantConnection(seller.tenantMongoUri);
      const Inv = getAccountInventoryModel(db);
      const inv = await Inv.findOne({
        loginEmail: { $regex: new RegExp(`^${gmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
        product: { $regex: new RegExp(`^${product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      }).lean() as any;
      if (inv?.password) imapPassword = inv.password;
    }
  } catch {
    // non-fatal — use accountPassword fallback
  }

  if (!imapPassword) {
    res.status(500).json({ error: "No password configured for this account. Please contact admin." });
    return;
  }

  // Fetch OTP from Gmail IMAP
  try {
    const code = await fetchNetflixOtp(gmail, imapPassword);

    if (!code) {
      res.status(404).json({
        error: "No OTP email found in the last 10 minutes. Make sure you clicked 'Send Email' on Netflix first, then try again.",
        remaining: rl.remaining,
      });
      return;
    }

    res.json({ code, remaining: rl.remaining });
  } catch (err: any) {
    const msg = (err?.message || "").toLowerCase();
    if (msg.includes("authenticationfailed") || msg.includes("invalid credentials") || msg.includes("username and password")) {
      res.status(401).json({
        error: "Gmail login failed. The account's Gmail password or App Password may need to be updated. Contact admin.",
      });
    } else {
      res.status(500).json({
        error: "Could not connect to the email inbox. Please try again in a moment.",
      });
    }
  }
});

export default router;
