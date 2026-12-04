import type mongoose from "mongoose";
import type { Request, Response } from "express";
import { createHash, randomBytes, randomInt } from "crypto";
import { getPortalPinModel, getPaymentSettingsModel, getCustomerSessionModel } from "./tenantDb";
import { encrypt, decrypt } from "./crypto";

// Customer portal PIN and login sessions.
// - pinRequired (admin switch) = customers must log in before they see anything.
// - A customer with a PIN can always log in; the login gives a 30 day session
//   cookie so the PIN is not typed again on every visit.
// PINs are stored encrypted so the admin can see and resend them.

// 5 wrong PINs lock the number for 30 minutes. The third lock in a row keeps it
// locked until the admin unlocks it or sets a new PIN. Counters live in the
// database so a Render restart does not reset them.
const MAX_WRONG = 5;
const LOCK_MS = 30 * 60 * 1000;
const HARD_LOCK_AFTER = 3;

export const SESSION_COOKIE = "sp_portal";
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 3600 * 1000;

export async function pinRequired(db: mongoose.Connection): Promise<boolean> {
  const doc = (await getPaymentSettingsModel(db).findOne({ key: "main" }).select("pinRequired").lean()) as any;
  return Boolean(doc?.pinRequired);
}

export function randomPin(digits = 4): string {
  const min = 10 ** (digits - 1);
  return String(randomInt(min, min * 10));
}

export function readPin(req: Request): string {
  const h = req.headers["x-portal-pin"];
  const v = Array.isArray(h) ? h[0] : h;
  return String(v || (req.body && (req.body as any).pin) || "").replace(/\D/g, "").slice(0, 8);
}

export async function getPin(db: mongoose.Connection, phone: string): Promise<string | null> {
  const doc = (await getPortalPinModel(db).findOne({ phone }).lean()) as any;
  if (!doc) return null;
  try { return decrypt(doc.pinEnc); } catch { return null; }
}

/** Sets a PIN and clears any lock on the number. */
export async function setPin(db: mongoose.Connection, phone: string, pin: string) {
  await getPortalPinModel(db).updateOne(
    { phone },
    {
      $set: { pinEnc: encrypt(pin), wrongCount: 0, lockedUntil: null, lockCount: 0, hardLocked: false, updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );
}

export async function unlockPin(db: mongoose.Connection, phone: string) {
  await getPortalPinModel(db).updateOne(
    { phone },
    { $set: { wrongCount: 0, lockedUntil: null, lockCount: 0, hardLocked: false, updatedAt: new Date() } },
  );
}

export type PinCheck = { ok: true } | { ok: false; status: number; error: string };

/** Checks a PIN for a core phone number, counting wrong tries. Always checks, whatever the switch. */
export async function verifyPin(db: mongoose.Connection, phone: string, pin: string): Promise<PinCheck> {
  const Pin = getPortalPinModel(db);
  const doc = (await Pin.findOne({ phone }).lean()) as any;
  if (!doc) return { ok: false, status: 401, error: "PIN_NOT_SET" };
  const now = Date.now();
  if (doc.hardLocked) return { ok: false, status: 423, error: "PIN_HARD_LOCKED" };
  if (doc.lockedUntil && new Date(doc.lockedUntil).getTime() > now) return { ok: false, status: 429, error: "PIN_LOCKED" };
  if (!pin) return { ok: false, status: 401, error: "PIN_REQUIRED" };

  let real: string | null = null;
  try { real = decrypt(doc.pinEnc); } catch { real = null; }
  if (!real) return { ok: false, status: 401, error: "PIN_NOT_SET" };

  if (real === pin) {
    if (doc.wrongCount || doc.lockCount || doc.lockedUntil) {
      await Pin.updateOne({ phone }, { $set: { wrongCount: 0, lockCount: 0, lockedUntil: null } });
    }
    return { ok: true };
  }

  // A lock that has run out starts a fresh count.
  const wrongCount = (doc.lockedUntil ? 0 : doc.wrongCount || 0) + 1;
  if (wrongCount >= MAX_WRONG) {
    const lockCount = (doc.lockCount || 0) + 1;
    const hardLocked = lockCount >= HARD_LOCK_AFTER;
    await Pin.updateOne({ phone }, { $set: { wrongCount: 0, lockCount, hardLocked, lockedUntil: new Date(now + LOCK_MS) } });
    return { ok: false, status: hardLocked ? 423 : 429, error: hardLocked ? "PIN_HARD_LOCKED" : "PIN_LOCKED" };
  }
  await Pin.updateOne({ phone }, { $set: { wrongCount, lockedUntil: null } });
  return { ok: false, status: 401, error: "PIN_WRONG" };
}

/** Old style check used by number lookups: passes when the login switch is off. */
export async function checkPortalPin(db: mongoose.Connection, phone: string, pin: string): Promise<PinCheck> {
  if (!(await pinRequired(db))) return { ok: true };
  return verifyPin(db, phone, pin);
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

function readCookie(req: Request, name: string): string {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return ""; }
    }
  }
  return "";
}

function cookieOptions(req: Request) {
  return {
    httpOnly: true,
    secure: req.secure || req.headers["x-forwarded-proto"] === "https",
    sameSite: "lax" as const,
    path: "/api/portal",
  };
}

export async function createSession(db: mongoose.Connection, req: Request, res: Response, phone: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await getCustomerSessionModel(db).create({
    tokenHash: hashToken(token),
    phone,
    ip: req.ip || "",
    userAgent: String(req.headers["user-agent"] || "").slice(0, 200),
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MS),
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
}

/** Core phone of the logged-in customer, or null. */
export async function sessionPhone(db: mongoose.Connection, req: Request): Promise<string | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || token.length < 20) return null;
  const Session = getCustomerSessionModel(db);
  const s = (await Session.findOne({ tokenHash: hashToken(token) }).lean()) as any;
  if (!s || new Date(s.expiresAt).getTime() <= Date.now()) return null;
  // Touch at most once an hour.
  if (Date.now() - new Date(s.lastSeenAt).getTime() > 3600_000) {
    Session.updateOne({ _id: s._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
  }
  return s.phone;
}

export async function endSession(db: mongoose.Connection, req: Request, res: Response) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await getCustomerSessionModel(db).deleteOne({ tokenHash: hashToken(token) });
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
}

export async function endAllSessions(db: mongoose.Connection, phone: string) {
  await getCustomerSessionModel(db).deleteMany({ phone });
}

/**
 * Access check for portal actions on a phone number: a session for that
 * number passes; otherwise the old number + PIN check applies.
 */
export async function portalAuth(db: mongoose.Connection, phone: string, req: Request): Promise<PinCheck> {
  const sp = await sessionPhone(db, req);
  if (sp && sp === phone) return { ok: true };
  return checkPortalPin(db, phone, readPin(req));
}
