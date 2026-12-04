import type mongoose from "mongoose";
import type { Request } from "express";
import { getPortalPinModel, getPaymentSettingsModel } from "./tenantDb";
import { encrypt, decrypt } from "./crypto";

// Customer portal PIN: when switched on, a lookup needs the number AND the
// PIN the shop gave that customer. PINs are stored encrypted so the admin
// can see and resend them.

// 5 wrong PINs for a number locks it for 30 minutes (in memory, per instance).
const MAX_WRONG = 5;
const LOCK_MS = 30 * 60 * 1000;
const wrong = new Map<string, { count: number; until: number }>();

export async function pinRequired(db: mongoose.Connection): Promise<boolean> {
  const doc = (await getPaymentSettingsModel(db).findOne({ key: "main" }).select("pinRequired").lean()) as any;
  return Boolean(doc?.pinRequired);
}

export function randomPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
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

export async function setPin(db: mongoose.Connection, phone: string, pin: string) {
  await getPortalPinModel(db).updateOne(
    { phone },
    { $set: { pinEnc: encrypt(pin), updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true },
  );
}

export type PinCheck = { ok: true } | { ok: false; status: number; error: string };

/** Checks the PIN for a core phone number. Passes when PINs are off. */
export async function checkPortalPin(db: mongoose.Connection, phone: string, pin: string): Promise<PinCheck> {
  if (!(await pinRequired(db))) return { ok: true };
  const key = `${(db as any).name || ""}::${phone}`;
  const now = Date.now();
  const w = wrong.get(key);
  if (w && w.until > now && w.count >= MAX_WRONG) return { ok: false, status: 429, error: "PIN_LOCKED" };
  if (!pin) return { ok: false, status: 401, error: "PIN_REQUIRED" };
  const real = await getPin(db, phone);
  if (!real) return { ok: false, status: 401, error: "PIN_NOT_SET" };
  if (real === pin) { wrong.delete(key); return { ok: true }; }
  const next = w && w.until > now ? { count: w.count + 1, until: w.until } : { count: 1, until: now + LOCK_MS };
  wrong.set(key, next);
  return { ok: false, status: next.count >= MAX_WRONG ? 429 : 401, error: next.count >= MAX_WRONG ? "PIN_LOCKED" : "PIN_WRONG" };
}
