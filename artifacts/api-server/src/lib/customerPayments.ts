import type mongoose from "mongoose";
import { Seller } from "../models/Seller";
import { getSubscriptionModel, getFinanceRecordModel, getCustomerModel, getPaymentSettingsModel } from "./tenantDb";
import { sendInvoiceEmail, portalUrlForSeller } from "./mailer";
import { corePhoneDigits, phoneEndRegex } from "./rateLimit";

export interface PaymentMethod { type: string; number: string; accountType: string; note: string; label: string; bankName: string; accountName: string; branch: string; details: string }
export type DeviceKey = "mobile" | "tv" | "tvall";
export interface PriceRow { product: string; device: "any" | DeviceKey; months: number; price: number }
export interface PaymentSettings {
  enabled: boolean;
  methods: PaymentMethod[];
  instructions: string;
  maxMonths: number;
  prices: PriceRow[];
  pinRequired: boolean;
}

export const METHOD_TYPES = ["bkash", "nagad", "rocket", "upay", "bank", "other"];
export const WALLET_TYPES = ["bkash", "nagad", "rocket", "upay"];
/** A method is usable when it has a number (wallet/bank) or, for "other", a name. */
export const methodUsable = (m: PaymentMethod) => Boolean(m.number || (m.type === "other" && m.label));

export async function getPaymentSettings(db: mongoose.Connection): Promise<PaymentSettings> {
  const PS = getPaymentSettingsModel(db);
  const doc = (await PS.findOne({ key: "main" }).lean()) as any;
  return {
    enabled: Boolean(doc?.enabled),
    methods: (doc?.methods || []).map((m: any) => ({
      type: m.type, number: m.number || "", accountType: m.accountType || "personal", note: m.note || "",
      label: m.label || "", bankName: m.bankName || "", accountName: m.accountName || "", branch: m.branch || "", details: m.details || "",
    })),
    instructions: doc?.instructions || "",
    maxMonths: doc?.maxMonths || 3,
    pinRequired: Boolean(doc?.pinRequired),
    prices: (doc?.prices || []).map((p: any) => ({ product: p.product, device: p.device || "any", months: p.months, price: p.price })),
  };
}

/** "tvall" = TV plus all other devices, "tv" = TV only, else phone/laptop. */
export function deviceKey(sub: any): DeviceKey {
  if (sub?.deviceType === "TV+All") return "tvall";
  if (sub?.deviceType === "TV" || /tv/i.test(sub?.deviceName || "")) return "tv";
  return "mobile";
}

export function isTvSub(sub: any): boolean {
  return deviceKey(sub) !== "mobile";
}

// "Netflix+Prime Video", "netflix  +  prime video" and "Netflix + Prime Video" are the same name.
const norm = (s: string) => (s || "").trim().toLowerCase().replace(/\s*\+\s*/g, " + ").replace(/\s+/g, " ");
const DEVICE_FALLBACK: Record<DeviceKey, string[]> = { tvall: ["tvall", "tv", "any"], tv: ["tv", "any"], mobile: ["mobile", "any"] };

/** Standard table price for a product/device for exactly `months`, or null. */
export function tablePrice(rows: PriceRow[], product: string, device: DeviceKey, months: number): number | null {
  const forProduct = rows.filter(r => norm(r.product) === norm(product) && r.months === months);
  for (const d of DEVICE_FALLBACK[device]) {
    const hit = forProduct.find(r => r.device === d);
    if (hit) return hit.price;
  }
  return null;
}

function tableOrPerMonth(rows: PriceRow[], product: string, device: DeviceKey, months: number): number | null {
  const exact = tablePrice(rows, product, device, months);
  if (exact !== null) return exact;
  const one = tablePrice(rows, product, device, 1);
  return one !== null ? one * months : null;
}

/** Combo rows are price rows whose product is written like "Netflix + Prime Video". */
export function comboRows(rows: PriceRow[]): PriceRow[] {
  return rows.filter(r => r.product.includes("+"));
}

const RANK: Record<DeviceKey, number> = { mobile: 0, tv: 1, tvall: 2 };

/**
 * Applies combo prices: when the same payment renews, for the same number of
 * months, one subscription of each product in a combo (e.g. Netflix + Prime
 * Video), the pair is charged the combo price, split between the two.
 * Subscriptions with the customer's own price are left alone.
 */
export function applyCombos<T extends { product: string; device: DeviceKey; personal: boolean; months: number; amount: number; combo?: string }>(items: T[], rows: PriceRow[]): T[] {
  const out = items.map(i => ({ ...i }));
  const names = [...new Set(comboRows(rows).map(r => r.product))];
  for (const name of names) {
    const parts = name.split("+").map(norm).filter(Boolean);
    if (parts.length < 2) continue;
    for (;;) {
      const free = out.filter(i => !i.combo && !i.personal && i.months > 0);
      const first = free.find(i => norm(i.product) === parts[0]);
      if (!first) break;
      const group: T[] = [first];
      for (const part of parts.slice(1)) {
        const m = free.find(i => !group.includes(i) && norm(i.product) === part && i.months === first.months);
        if (m) group.push(m);
      }
      if (group.length !== parts.length) break;
      const device = group.reduce<DeviceKey>((d, i) => (RANK[i.device] > RANK[d] ? i.device : d), "mobile");
      const price = tableOrPerMonth(rows, name, device, first.months);
      if (price === null) break;
      const sum = group.reduce((a, i) => a + i.amount, 0);
      let left = price;
      group.forEach((i, k) => {
        const share = k === group.length - 1 ? left : Math.round(sum > 0 ? (price * i.amount) / sum : price / group.length);
        left -= share;
        i.amount = share;
        i.combo = name;
      });
    }
  }
  return out;
}

export type PriceSource = "personal" | "table" | "last" | "none";

/**
 * What a customer should pay for `months` of this subscription.
 * Order: the customer's own monthly price, the standard table (exact month
 * count, else 1-month price x months), then the last renewal price per month.
 */
export function expectedPrice(sub: any, months: number, settings: PaymentSettings): { amount: number; source: PriceSource } {
  const personal = Number(sub?.monthlyPrice) || 0;
  if (personal > 0) return { amount: Math.round(personal * months), source: "personal" };
  const fromTable = tableOrPerMonth(settings.prices, sub?.product, deviceKey(sub), months);
  if (fromTable !== null) return { amount: fromTable, source: "table" };
  const last = Number(sub?.price) || 0;
  if (last > 0) {
    const perMonth = Math.round(last / Math.max(1, Number(sub?.durationMonths) || 1));
    return { amount: perMonth * months, source: "last" };
  }
  return { amount: 0, source: "none" };
}

/**
 * Renew one subscription: extend expiry by months x 30 days (same rule as the
 * admin Renew button), record the finance entry and email an invoice.
 */
export async function renewSubscription(
  db: mongoose.Connection,
  sellerId: string,
  id: string,
  opts: { price: number; months: number; customerPaymentId?: string },
): Promise<{ before: any; after: any } | null> {
  const Sub = getSubscriptionModel(db);
  const Finance = getFinanceRecordModel(db);
  const existing = (await Sub.findById(id)) as any;
  if (!existing) return null;

  const months = Math.max(1, Math.round(opts.months || 1));
  const price = Number(opts.price) || 0;
  const newExpiry = new Date(existing.expiryDate);
  newExpiry.setDate(newExpiry.getDate() + months * 30);

  const sub = await Sub.findByIdAndUpdate(
    id,
    { $set: { expiryDate: newExpiry, durationMonths: months, price, followUpStatus: "Pending", updatedAt: new Date() } },
    { new: true },
  );

  await Finance.create({
    customerName: existing.customerName,
    gmail: existing.gmail,
    profileName: existing.profileName,
    product: existing.product,
    price,
    type: "renewal",
    date: new Date(),
    customerEmail: existing.customerEmail || "",
    whatsappNumber: existing.whatsappNumber || "",
    subscriptionId: String(existing._id),
    months,
    customerPaymentId: opts.customerPaymentId || "",
  });

  await upsertCustomer(db, existing.whatsappNumber, existing.customerName, existing.product);

  if (existing.customerEmail) {
    try {
      const seller = await Seller.findById(sellerId);
      await sendInvoiceEmail(existing.customerEmail, {
        customerName: existing.customerName,
        product: existing.product,
        profileName: existing.profileName || "",
        expiryDate: newExpiry.toISOString(),
        price,
        businessName: (seller as any)?.businessName || "The Subspot Pro",
        logoUrl: (seller as any)?.logoUrl || "",
        accountEmail: existing.gmail || "",
        accountPassword: existing.accountPassword || "",
        isNewCustomer: false,
        portalUrl: portalUrlForSeller(seller),
      });
    } catch (err) {
      console.error("[Invoice] Failed to send renewal invoice:", err);
    }
  }

  return { before: existing, after: sub };
}

export async function upsertCustomer(tenantDb: any, whatsappNumber: string, customerName: string, product: string, customerEmail?: string) {
  const Customer = getCustomerModel(tenantDb);
  // Same number written differently ("+880 1711-439846" vs "+8801711439846")
  // is the same customer.
  const core = corePhoneDigits(whatsappNumber || "");
  const existing = core.length >= 10
    ? await Customer.findOne({ whatsappNumber: { $regex: phoneEndRegex(core) } })
    : await Customer.findOne({ whatsappNumber });

  const emailUpdate = customerEmail ? { email: customerEmail } : {};

  if (!existing) {
    await Customer.create({
      name: customerName,
      whatsappNumber,
      isActive: true,
      status: "active",
      lastSeen: new Date(),
      purchaseCount: 1,
      lastProduct: product,
      ...emailUpdate,
    });
  } else {
    await Customer.updateOne(
      { _id: (existing as any)._id },
      {
        whatsappNumber,
        isActive: true,
        name: customerName,
        status: "active",
        lastSeen: new Date(),
        purchaseCount: (existing as any).purchaseCount + 1,
        lastProduct: product,
        ...emailUpdate,
      }
    );
  }
}

/**
 * Finance history for a set of subscriptions. New records carry
 * subscriptionId; older ones are matched on gmail + profile + name + product.
 */
export interface PortalHistoryRow { id: string; date: string; amount: number; type: string; months: number; product: string; profileName: string }

/** One payment history for the whole customer (all products), newest first. */
export async function customerPaymentHistory(db: mongoose.Connection, subs: any[]): Promise<{ perSub: Map<string, PortalHistoryRow[]>; all: PortalHistoryRow[] }> {
  const Finance = getFinanceRecordModel(db);
  const perSub = new Map<string, PortalHistoryRow[]>();
  if (!subs.length) return { perSub, all: [] };
  const ids = subs.map(s => String(s._id));
  const legacy = subs.map(s => ({
    subscriptionId: { $in: ["", null] },
    customerName: s.customerName,
    gmail: s.gmail || "",
    profileName: s.profileName || "",
    product: s.product,
  }));
  const rows = (await Finance.find({
    isDeleted: { $ne: true },
    $or: [{ subscriptionId: { $in: ids } }, ...legacy],
  }).sort({ date: -1 }).limit(300).lean()) as any[];

  const toRow = (r: any, s: any): PortalHistoryRow => ({
    id: String(r._id),
    date: new Date(r.date).toISOString(),
    amount: Number(r.price) || 0,
    type: r.type === "renewal" ? "renewal" : "new",
    months: r.months || 0,
    product: r.product || s?.product || "",
    profileName: r.profileName || s?.profileName || "",
  });

  const seen = new Map<string, PortalHistoryRow>();
  for (const s of subs) {
    const id = String(s._id);
    const mine = rows.filter(r =>
      r.subscriptionId ? r.subscriptionId === id
        : r.customerName === s.customerName && (r.gmail || "") === (s.gmail || "") && (r.profileName || "") === (s.profileName || "") && r.product === s.product,
    );
    const list = mine.map(r => toRow(r, s));
    for (const row of list) if (!seen.has(row.id)) seen.set(row.id, row);
    perSub.set(id, list.slice(0, 12));
  }
  const all = [...seen.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 120);
  return { perSub, all };
}

