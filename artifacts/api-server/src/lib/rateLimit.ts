import type { Request, Response, NextFunction } from "express";

// ---------------------------------------------------------------------------
// Small in-memory fixed-window rate limiter.
// Good enough for a single Render instance. Resets on restart.
// ---------------------------------------------------------------------------
interface Bucket { count: number; resetAt: number }

export function createLimiter(max: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();

  // Periodically drop expired buckets so memory does not grow forever.
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (now >= b.resetAt) buckets.delete(k);
  }, Math.max(windowMs, 60_000)).unref?.();

  return function hit(key: string): { allowed: boolean; remaining: number; resetInMs: number } {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(key, b);
    }
    if (b.count >= max) return { allowed: false, remaining: 0, resetInMs: b.resetAt - now };
    b.count += 1;
    return { allowed: true, remaining: max - b.count, resetInMs: b.resetAt - now };
  };
}

export function clientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

// Phone lookups expose account credentials, so keep them tight:
// 8 lookups per 15 minutes per IP.
const lookupLimiter = createLimiter(8, 15 * 60 * 1000);

export function lookupHit(req: Request) {
  return lookupLimiter(`lookup::${clientIp(req)}`);
}

export function phoneLookupLimit(req: Request, res: Response, next: NextFunction): void {
  const r = lookupHit(req);
  if (!r.allowed) {
    const minutes = Math.ceil(r.resetInMs / 60000);
    res.status(429).json({
      error: `Too many attempts. Please try again in ${minutes} minute(s).`,
      retryInMinutes: minutes,
    });
    return;
  }
  next();
}

// Strip a Bangladeshi number down to its core digits (no 880 / leading 0).
export function corePhoneDigits(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("880")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

// Digits with any separators allowed between them ("1711-439846", "1711 439 846").
function looseDigits(digits: string): string {
  return digits.replace(/\D/g, "").split("").join("\\D*");
}

// End-anchored regex so "1712345678" matches "+8801712345678", "01712345678",
// "+880 1712-345678" and other spellings with spaces or dashes.
export function phoneEndRegex(core: string): RegExp {
  return new RegExp(looseDigits(core) + "\\D*$");
}

// Same as phoneEndRegex but matches the digits anywhere (admin partial search).
export function phoneContainsRegex(core: string): RegExp {
  return new RegExp(looseDigits(core));
}

// Name search that ignores case, symbols like "~" and word order:
// "tanveer mohammed" matches "~TanveeR MohammeD" and "Mohammed Tanveer".
export function looseNameRegex(q: string): RegExp {
  const words = (q || "").toLowerCase().split(/[^\p{L}\p{N}@.]+/u).filter(Boolean).slice(0, 6);
  if (!words.length) return /^$/;
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(words.map(w => `(?=.*${esc(w)})`).join(""), "i");
}

/** Express middleware: at most `max` requests per IP per window for one named action. */
export function ipLimit(name: string, max: number, windowMs: number) {
  const limiter = createLimiter(max, windowMs);
  return (req: Request, res: Response, next: NextFunction): void => {
    const r = limiter(`${name}::${clientIp(req)}`);
    if (!r.allowed) {
      const minutes = Math.ceil(r.resetInMs / 60000);
      res.status(429).json({ error: `Too many attempts. Please try again in ${minutes} minute(s).`, retryInMinutes: minutes });
      return;
    }
    next();
  };
}

/** Public AI chat: cap message and history size so nobody can run up the seller's AI bill. */
export function limitChatBody(req: Request, res: Response, next: NextFunction): void {
  const b = req.body || {};
  if (typeof b.message !== "string" || b.message.length > 1000) {
    res.status(400).json({ error: "Message must be text under 1000 characters" });
    return;
  }
  const history = Array.isArray(b.history) ? b.history : [];
  b.history = history.slice(-10).map((m: any) => ({
    role: m?.role === "assistant" || m?.role === "model" ? m.role : "user",
    content: String(m?.content ?? "").slice(0, 2000),
  }));
  next();
}
