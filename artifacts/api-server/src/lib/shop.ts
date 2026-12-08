import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import {
  ShopAudit, ShopCustomer, ShopKey, ShopOrder, ShopPayment, ShopProduct, ShopRole,
  ShopSession, ShopStaff, SHOP_MODULES, type ShopAccess, type ShopModule, getShopSettings,
} from "../models/Shop";
import { decrypt, encrypt } from "./crypto";
import { corePhoneDigits } from "./rateLimit";

// ── small helpers ─────────────────────────────────────────────────────────
export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString("hex");
export const isId = (v: unknown): v is string => typeof v === "string" && mongoose.isValidObjectId(v);

export function slugify(s: string): string {
  return (s || "").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60) || randomToken(3);
}

// A Bangladeshi mobile number as 10 core digits ("1712345678"), or "" if invalid.
export function bdPhone(raw: unknown): string {
  const core = corePhoneDigits(String(raw ?? ""));
  return /^1[3-9]\d{8}$/.test(core) ? core : "";
}
export const showPhone = (core: string) => (core ? `0${core}` : "");

// Order numbers are short but not guessable: SS-7K2M9Q
const ORDER_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newOrderNo(): string {
  const b = crypto.randomBytes(6);
  let s = "";
  for (let i = 0; i < 6; i++) s += ORDER_ALPHABET[b[i] % ORDER_ALPHABET.length];
  return `SS-${s}`;
}

export function safeDecrypt(v: string): string {
  if (!v) return "";
  try { return decrypt(v); } catch { return ""; }
}

// ── roles & permissions ───────────────────────────────────────────────────
const all = (level: ShopAccess) => Object.fromEntries(SHOP_MODULES.map((m) => [m, level]));

export const DEFAULT_ROLES: { key: string; name: string; perms: Record<string, ShopAccess> }[] = [
  { key: "owner", name: "Owner", perms: all("edit") },
  { key: "manager", name: "Manager", perms: { ...all("edit"), staff: "view", settings: "view", audit: "view" } },
  { key: "orders", name: "Order handler", perms: { ...all("none"), dashboard: "view", orders: "edit", payments: "edit", customers: "view", products: "view", keys: "view" } },
  { key: "content", name: "Content editor", perms: { ...all("none"), dashboard: "view", products: "edit", keys: "edit" } },
];

export async function ensureDefaultRoles() {
  for (const r of DEFAULT_ROLES) {
    const found = await ShopRole.findOne({ key: r.key, system: true });
    if (!found) await ShopRole.create({ ...r, system: true });
  }
}

export function cleanPerms(raw: any): Record<string, ShopAccess> {
  const out: Record<string, ShopAccess> = {};
  for (const m of SHOP_MODULES) {
    const v = raw?.[m];
    out[m] = v === "edit" || v === "view" ? v : "none";
  }
  return out;
}

export type ShopUser = { id: string; name: string; username: string; isOwner: boolean; roleId: string; roleName: string; perms: Record<string, ShopAccess> };

export async function createShopSession(staffId: string): Promise<string> {
  const token = randomToken(32);
  await ShopSession.create({ tokenHash: sha256(token), staffId, expiresAt: new Date(Date.now() + 30 * 864e5) });
  return token;
}

export async function shopUserFromToken(token: string): Promise<ShopUser | null> {
  if (!token) return null;
  const session: any = await ShopSession.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;
  const staff: any = await ShopStaff.findById(session.staffId).lean();
  if (!staff || !staff.active) return null;
  const role: any = await ShopRole.findById(staff.roleId).lean();
  const perms = staff.isOwner ? all("edit") : cleanPerms(role?.perms);
  return { id: String(staff._id), name: staff.name, username: staff.username, isOwner: !!staff.isOwner, roleId: String(staff.roleId), roleName: staff.isOwner ? "Owner" : role?.name || "", perms };
}

export async function requireShopStaff(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization || "";
  const user = await shopUserFromToken(h.startsWith("Bearer ") ? h.slice(7) : "");
  if (!user) { res.status(401).json({ error: "Please sign in to the shop admin." }); return; }
  (req as any).shopUser = user;
  next();
}

// can("orders", "edit") lets edit through; "view" lets view or edit through.
export function can(module: ShopModule, level: "view" | "edit") {
  return (req: Request, res: Response, next: NextFunction) => {
    const u: ShopUser | undefined = (req as any).shopUser;
    const has = u?.perms[module] ?? "none";
    const ok = level === "view" ? has === "view" || has === "edit" : has === "edit";
    if (!ok) { res.status(403).json({ error: "Your role can't do this. Ask the owner for access." }); return; }
    next();
  };
}
export const shopUser = (req: Request): ShopUser => (req as any).shopUser;

export async function audit(req: Request | null, action: string, target = "", meta: any = {}) {
  const u = req ? (req as any).shopUser as ShopUser | undefined : undefined;
  try {
    await ShopAudit.create({ staffId: u?.id ?? null, staffName: u?.name ?? "System", action, target, meta });
  } catch { /* audit must never break the action */ }
}

// ── orders: unique amounts ────────────────────────────────────────────────
export const OPEN_STATUSES = ["pending", "review"];
const OPEN_WINDOW_MS = 48 * 3600e3;

// Smallest extra taka (0-29) so no other open order asks for the same total.
export async function pickAdjust(subtotal: number, unique: boolean): Promise<number> {
  if (!unique) return 0;
  const since = new Date(Date.now() - OPEN_WINDOW_MS);
  const taken = new Set<number>(
    (await ShopOrder.find({ status: { $in: OPEN_STATUSES }, createdAt: { $gte: since }, total: { $gte: subtotal, $lt: subtotal + 30 } }, { total: 1 }).lean())
      .map((o: any) => o.total),
  );
  for (let a = 0; a < 30; a++) if (!taken.has(subtotal + a)) return a;
  return 0;
}

// ── SMS parsing ───────────────────────────────────────────────────────────
export type ParsedSms = { method: "bkash" | "nagad"; amount: number; sender: string; trxId: string };

const num = (s: string) => Number(s.replace(/,/g, ""));

// Reads an incoming-money SMS from bKash or Nagad. Returns null for anything
// else (sent money, OTPs, offers). Formats checked against bKash
// "You have received Tk 500.00 from 01712345678. ... TrxID ABC123 at ..." and
// Nagad "Money Received. Amount: Tk 500.00 Sender: 01712345678 ... TxnID: 7AB...".
export function parsePaymentSms(from: string, text: string): ParsedSms | null {
  const f = (from || "").toLowerCase();
  const t = (text || "").replace(/\s+/g, " ").trim();
  const method = f.includes("bkash") ? "bkash" : f.includes("nagad") ? "nagad" : null;
  if (!method || !t) return null;
  const incoming = /you have received|money received|cash in|received tk|payment received|received money/i.test(t);
  if (!incoming) return null;
  const amountM = t.match(/amount\s*:?\s*tk\.?\s*([\d,]+(?:\.\d+)?)/i) || t.match(/tk\.?\s*([\d,]+(?:\.\d+)?)/i);
  const trxM = t.match(/(?:trxid|txnid|trx id|txn id|transaction id)\s*[:.]?\s*([A-Z0-9]{6,})/i);
  const senderM = t.match(/(?:from|sender\s*:?)\s*(\+?8?8?01[3-9]\d{8})/i) || t.match(/(\+?8?8?01[3-9]\d{8})/);
  if (!amountM || !trxM) return null;
  const amount = num(amountM[1]);
  if (!(amount > 0)) return null;
  return { method, amount: Math.round(amount), sender: senderM ? bdPhone(senderM[1]) : "", trxId: trxM[1].toUpperCase() };
}

// ── matching money to orders ──────────────────────────────────────────────
// Called when an SMS lands or staff add a payment. Rules, in order:
//   1. an open order where the buyer typed this TrxID and the amount covers it
//   2. exactly one open order for this exact amount (amounts are made unique)
//   3. several with that amount: the one whose payer number is the SMS sender
// Anything else waits in Payments for staff.
export async function matchPayment(paymentId: string, by = "auto"): Promise<any | null> {
  const p: any = await ShopPayment.findById(paymentId);
  if (!p || p.status !== "unmatched") return null;
  const since = new Date(Date.now() - OPEN_WINDOW_MS);
  const base = { status: { $in: OPEN_STATUSES }, method: p.method };

  let order: any = null, how = "";
  if (p.trxId) {
    order = await ShopOrder.findOne({ ...base, trxId: p.trxId });
    if (order && p.amount >= order.total) how = "trxid"; else order = null;
  }
  if (!order) {
    const same = await ShopOrder.find({ ...base, total: p.amount, createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(10);
    if (same.length === 1) { order = same[0]; how = "unique_amount"; }
    else if (same.length > 1 && p.sender) {
      const bySender = same.filter((o: any) => o.payerNumber === p.sender || o.phone === p.sender);
      if (bySender.length === 1) { order = bySender[0]; how = "sender_amount"; }
    }
  }
  if (!order) return null;
  await markOrderPaid(order, p, how, by);
  return order;
}

export async function markOrderPaid(order: any, payment: any | null, how: string, by: string) {
  if (!OPEN_STATUSES.includes(order.status)) return order;
  if (payment) {
    payment.status = "matched";
    payment.orderId = order._id;
    payment.matchedBy = how;
    if (by !== "auto") payment.by = by;
    await payment.save();
    order.paymentId = payment._id;
    if (!order.trxId && payment.trxId) order.trxId = payment.trxId;
    if (!order.payerNumber && payment.sender) order.payerNumber = payment.sender;
  }
  order.status = "paid";
  order.paidAt = new Date();
  order.history.push({ status: "paid", by, note: how ? `Payment matched (${how.replace("_", " ")})` : "Marked paid" });
  await order.save();
  await ShopCustomer.updateOne({ _id: order.customerId }, { $inc: { paidOrders: 1, totalSpent: order.total } });
  for (const it of order.items) await ShopProduct.updateOne({ _id: it.productId }, { $inc: { salesCount: it.qty } });
  const s = await getShopSettings();
  if (s.autoDeliver) await autoDeliver(order, by);
  return order;
}

// Takes keys/accounts from the pool for every auto-delivery item. Items with
// no stock (or manual products) stay for staff; the order is "delivered" only
// when every item is out.
export async function autoDeliver(order: any, by = "auto") {
  if (order.status !== "paid") return order;
  const products = new Map<string, any>(
    (await ShopProduct.find({ _id: { $in: order.items.map((i: any) => i.productId) } }).lean()).map((p: any) => [String(p._id), p]),
  );
  let short = false;
  for (const it of order.items) {
    if (it.delivered) continue;
    const prod = products.get(String(it.productId));
    if (!prod || prod.delivery !== "auto") continue;
    const need = Math.max(0, it.qty - it.keyIds.length);
    for (let n = 0; n < need; n++) {
      const key: any = await ShopKey.findOneAndUpdate(
        { productId: it.productId, status: "free", planId: { $in: [it.planId, ""] } },
        { $set: { status: "sold", orderId: order._id, soldAt: new Date() } },
        { sort: { planId: -1, createdAt: 1 }, new: true },
      );
      if (!key) { short = true; break; }
      it.keyIds.push(key._id);
    }
    if (it.keyIds.length >= it.qty) it.delivered = true;
  }
  if (short) order.history.push({ status: "paid", by, note: "Out of stock for an item; waiting for staff" });
  finishIfDelivered(order, by);
  order.markModified("items");
  await order.save();
  return order;
}

export function finishIfDelivered(order: any, by: string) {
  if (order.status === "paid" && order.items.length && order.items.every((i: any) => i.delivered)) {
    order.status = "delivered";
    order.deliveredAt = new Date();
    order.history.push({ status: "delivered", by, note: "Delivered" });
  }
}

// What the buyer sees for each delivered item.
export async function deliveredGoods(order: any): Promise<{ index: number; name: string; planLabel: string; lines: { label: string; secret: string }[]; note: string }[]> {
  const keyIds = order.items.flatMap((i: any) => i.keyIds);
  const keys = new Map<string, any>((await ShopKey.find({ _id: { $in: keyIds } }).lean()).map((k: any) => [String(k._id), k]));
  const prods = new Map<string, any>((await ShopProduct.find({ _id: { $in: order.items.map((i: any) => i.productId) } }, { instructions: 1 }).lean()).map((p: any) => [String(p._id), p]));
  return order.items.map((i: any, index: number) => ({ i, index })).filter(({ i }: any) => i.delivered || i.keyIds.length || i.manualEnc).map(({ i, index }: any) => ({
    index,
    name: i.name,
    planLabel: i.planLabel,
    lines: [
      ...i.keyIds.map((id: any) => { const k = keys.get(String(id)); return { label: k?.label || "", secret: k ? safeDecrypt(k.secretEnc) : "" }; }),
      ...(i.manualEnc ? [{ label: "", secret: safeDecrypt(i.manualEnc) }] : []),
    ],
    note: prods.get(String(i.productId))?.instructions || "",
  }));
}

export const encryptSecret = (s: string) => encrypt(s);

// Pending orders older than two days are closed so their amounts free up.
let sweeper: NodeJS.Timeout | null = null;
export function startShopSweeper() {
  if (sweeper) return;
  sweeper = setInterval(async () => {
    try {
      if (mongoose.connection.readyState !== 1) return;
      const old = new Date(Date.now() - OPEN_WINDOW_MS);
      await ShopOrder.updateMany(
        { status: "pending", createdAt: { $lt: old } },
        { $set: { status: "cancelled" }, $push: { history: { at: new Date(), status: "cancelled", by: "System", note: "No payment within 48 hours" } } },
      );
    } catch { /* try again next time */ }
  }, 15 * 60e3);
  sweeper.unref?.();
}
