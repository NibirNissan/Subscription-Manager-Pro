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

export function phoneLookupLimit(req: Request, res: Response, next: NextFunction): void {
  const r = lookupLimiter(`lookup::${clientIp(req)}`);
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

// End-anchored regex so "1712345678" matches "+8801712345678", "01712345678", etc.
export function phoneEndRegex(core: string): RegExp {
  return new RegExp(core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$");
}
