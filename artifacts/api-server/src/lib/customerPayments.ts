import type mongoose from "mongoose";
import { Seller } from "../models/Seller";
import { getSubscriptionModel, getFinanceRecordModel, getCustomerModel, getPaymentSettingsModel } from "./tenantDb";
import { sendInvoiceEmail, portalUrlForSeller } from "./mailer";

export interface PaymentMethod { type: string; number: string; accountType: string; note: string }
export interface PriceRow { product: string; device: "any" | "mobile" | "tv"; months: number; price: number }
export interface PaymentSettings {
  enabled: boolean;
  methods: PaymentMethod[];
  instructions: string;
  maxMonths: number;
  prices: PriceRow[];
  pinRequired: boolean;
}

export const METHOD_TYPES = ["bkash", "nagad", "rocket", "upay"];

export async function getPaymentSettings(db: mongoose.Connection): Promise<PaymentSettings> {
  const PS = getPaymentSettingsModel(db);
  const doc = (await PS.findOne({ key: "main" }).lean()) as any;
  return {
    enabled: Boolean(doc?.enabled),
    methods: (doc?.methods || []).map((m: any) => ({ type: m.type, number: m.number || "", accountType: m.accountType || "personal", note: m.note || "" })),
    instructions: doc?.instructions || "",
    maxMonths: doc?.maxMonths || 3,
    pinRequired: Boolean(doc?.pinRequired),
    prices: (doc?.prices || []).map((p: any) => ({ product: p.product, device: p.device || "any", months: p.months, price: p.price })),
  };
}

export function isTvSub(sub: any): boolean {
  return /tv/i.test(sub?.deviceName || "") || sub?.deviceType === "TV";
}

const norm = (s: string) => (s || "").trim().toLowerCase();

/** Standard table price for a product/device for exactly `months`, or null. */
function tablePrice(rows: PriceRow[], product: string, tv: boolean, months: number): number | null {
  const forProduct = rows.filter(r => norm(r.product) === norm(product) && r.months === months);
  const exact = forProduct.find(r => r.device === (tv ? "tv" : "mobile"));
  const any = forProduct.find(r => r.device === "any");
  const hit = exact || any;
  return hit ? hit.price : null;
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
  const tv = isTvSub(sub);
  const exact = tablePrice(settings.prices, sub?.product, tv, months);
  if (exact !== null) return { amount: exact, source: "table" };
  const one = tablePrice(settings.prices, sub?.product, tv, 1);
  if (one !== null) return { amount: one * months, source: "table" };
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
  const existing = await Customer.findOne({ whatsappNumber });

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
      { whatsappNumber },
      {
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
export async function paymentHistory(db: mongoose.Connection, subs: any[]): Promise<Map<string, Array<{ date: string; amount: number; type: string; months: number }>>> {
  const Finance = getFinanceRecordModel(db);
  const out = new Map<string, Array<{ date: string; amount: number; type: string; months: number }>>();
  if (!subs.length) return out;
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

  for (const s of subs) {
    const id = String(s._id);
    const mine = rows.filter(r =>
      r.subscriptionId ? r.subscriptionId === id
        : r.customerName === s.customerName && (r.gmail || "") === (s.gmail || "") && (r.profileName || "") === (s.profileName || "") && r.product === s.product,
    );
    out.set(id, mine.slice(0, 12).map(r => ({
      date: new Date(r.date).toISOString(),
      amount: r.price,
      type: r.type === "renewal" ? "renewal" : "new",
      months: r.months || 0,
    })));
  }
  return out;
}
