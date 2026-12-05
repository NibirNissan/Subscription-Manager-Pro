import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { Seller } from "../models/Seller";
import { ActivityLog } from "../models/ActivityLog";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { getTenantConnection, getSubscriptionModel, getCustomerPaymentModel, getPaymentSettingsModel, getPortalPinModel } from "../lib/tenantDb";
import { createLimiter, clientIp, corePhoneDigits, phoneEndRegex, phoneContainsRegex, looseNameRegex } from "../lib/rateLimit";
import { portalAuth, getPin, setPin, randomPin, endAllSessions } from "../lib/portalPin";
import { applyCombos, comboRows, deviceKey } from "../lib/customerPayments";
import { getPaymentSettings, expectedPrice, isTvSub, renewSubscription, METHOD_TYPES, WALLET_TYPES, methodUsable, type PaymentSettings } from "../lib/customerPayments";

const router: IRouter = Router();

const isId = (id: unknown) => typeof id === "string" && mongoose.Types.ObjectId.isValid(id);
const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clampInt = (v: unknown, min: number, max: number, fb: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
};

async function sellerBySlug(slug: string) {
  let seller = await Seller.findOne({ brandSlug: slug });
  if (!seller) seller = await Seller.findOne({ username: slug });
  return seller;
}

function publicPayment(p: any) {
  return {
    id: String(p._id),
    createdAt: new Date(p.createdAt).toISOString(),
    status: p.status === "processing" ? "pending" : p.status,
    method: p.method,
    methodLabel: p.methodLabel || "",
    trxId: p.trxId,
    amountSent: p.amountSent,
    expectedTotal: p.expectedTotal,
    approvedTotal: p.approvedTotal || 0,
    rejectReason: p.rejectReason || "",
    items: (p.items || []).map((i: any) => ({
      subscriptionId: i.subscriptionId,
      product: i.product,
      profileName: i.profileName,
      months: i.months,
      approvedMonths: i.approvedMonths || 0,
      expiryAfter: i.expiryAfter ? new Date(i.expiryAfter).toISOString() : null,
    })),
  };
}

function priceOptions(sub: any, settings: PaymentSettings) {
  const opts: Array<{ months: number; amount: number }> = [];
  for (let m = 1; m <= settings.maxMonths; m++) {
    const { amount } = expectedPrice(sub, m, settings);
    opts.push({ months: m, amount });
  }
  return opts;
}

/** Extra payment data for the portal lookup (called from portal check-status). */
export async function portalPaymentData(db: mongoose.Connection, subs: any[], phone: string) {
  const settings = await getPaymentSettings(db);
  const Pay = getCustomerPaymentModel(db);
  const payments = (await Pay.find({ phone }).sort({ createdAt: -1 }).limit(10).lean()) as any[];
  const perSub = new Map<string, { monthlyPrice: number; priceSource: string; priceOptions: Array<{ months: number; amount: number }>; device: string }>();
  for (const s of subs) {
    const one = expectedPrice(s, 1, settings);
    perSub.set(String(s._id), { monthlyPrice: one.amount, priceSource: one.source, priceOptions: priceOptions(s, settings), device: deviceKey(s) });
  }
  return {
    perSub,
    payment: {
      enabled: settings.enabled && settings.methods.some(methodUsable),
      methods: settings.methods.filter(methodUsable),
      instructions: settings.instructions,
      maxMonths: settings.maxMonths,
      combos: comboRows(settings.prices),
    },
    payments: payments.map(publicPayment),
  };
}

// ---------------------------------------------------------------------------
// Public: customer submits a manual payment
// ---------------------------------------------------------------------------
const submitIpLimiter = createLimiter(6, 60 * 60 * 1000);

router.post("/portal/:sellerUsername/payments", async (req, res): Promise<void> => {
  const ip = clientIp(req);
  if (!submitIpLimiter(`pay::${ip}`).allowed) {
    res.status(429).json({ error: "অনেকবার চেষ্টা করা হয়েছে। এক ঘণ্টা পর আবার চেষ্টা করুন বা WhatsApp এ যোগাযোগ করুন।" });
    return;
  }

  const seller = await sellerBySlug(String(req.params.sellerUsername));
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  const settings = await getPaymentSettings(db);
  if (!settings.enabled) { res.status(403).json({ error: "অনলাইন পেমেন্ট এখন বন্ধ আছে। WhatsApp এ যোগাযোগ করুন।" }); return; }

  const b = req.body || {};
  const phone = corePhoneDigits(String(b.phone || ""));
  const senderNumber = corePhoneDigits(String(b.senderNumber || ""));
  let trxId = String(b.trxId || "").trim().toUpperCase().replace(/\s+/g, "");
  const method = String(b.method || "");
  const isWallet = WALLET_TYPES.includes(method);
  const senderName = String(b.senderName || "").trim().slice(0, 80);
  const customerNote = String(b.note || "").trim().slice(0, 500);
  const receipt = typeof b.receipt === "string" ? b.receipt : "";
  const amountSent = Math.round(Number(b.amountSent));
  const rawItems: any[] = Array.isArray(b.items) ? b.items.slice(0, 10) : [];

  if (phone.length < 10) { res.status(400).json({ error: "সঠিক WhatsApp নাম্বার দিন।" }); return; }
  const usable = settings.methods.filter(methodUsable);
  const idx = Number.isInteger(b.methodIndex) ? b.methodIndex : -1;
  const methodCfg = (idx >= 0 && usable[idx]?.type === method ? usable[idx] : undefined) || usable.find(m => m.type === method);
  if (!methodCfg) { res.status(400).json({ error: "পেমেন্ট মেথড বেছে নিন।" }); return; }
  if (receipt && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(receipt) || receipt.length > 900_000)) {
    res.status(400).json({ error: "রিসিটের ছবিটা অনেক বড় বা ঠিক নেই। আরেকটা ছবি দিন।" }); return;
  }
  if (isWallet) {
    if (senderNumber.length < 10) { res.status(400).json({ error: "যে নাম্বার থেকে টাকা পাঠিয়েছেন সেটা সঠিকভাবে দিন।" }); return; }
    if (!/^[A-Z0-9]{6,20}$/.test(trxId)) { res.status(400).json({ error: "Transaction ID সঠিক নয়। মেসেজে থাকা TrxID হুবহু দিন।" }); return; }
  } else {
    // Bank / Taptap Send etc.: a reference number or a receipt photo, plus who sent it.
    if (!senderName && senderNumber.length < 10) { res.status(400).json({ error: "যার নামে/যে একাউন্ট থেকে টাকা পাঠিয়েছেন সেটা লিখুন।" }); return; }
    if (trxId && !/^[A-Z0-9\-_/#.]{4,40}$/.test(trxId)) { res.status(400).json({ error: "রেফারেন্স / ট্রানজেকশন নাম্বারটা ঠিকভাবে দিন।" }); return; }
    if (!trxId && !receipt) { res.status(400).json({ error: "রেফারেন্স নাম্বার দিন অথবা রিসিট / ইনভয়েসের ছবি দিন।" }); return; }
    if (!trxId) trxId = `NOREF-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }
  if (!Number.isFinite(amountSent) || amountSent <= 0 || amountSent > 200000) { res.status(400).json({ error: "কত টাকা পাঠিয়েছেন সেটা লিখুন।" }); return; }
  if (!rawItems.length) { res.status(400).json({ error: "অন্তত একটি সাবস্ক্রিপশন বেছে নিন।" }); return; }

  const pinCheck = await portalAuth(db, phone, req);
  if (!pinCheck.ok) { res.status(pinCheck.status).json({ error: "PIN মেলেনি। পেজ রিফ্রেশ করে নাম্বার আর PIN আবার দিন।" }); return; }

  const Pay = getCustomerPaymentModel(db);
  const Sub = getSubscriptionModel(db);

  const pendingCount = await Pay.countDocuments({ phone, status: { $in: ["pending", "processing"] } });
  if (pendingCount >= 3) {
    res.status(429).json({ error: "আপনার ৩টি পেমেন্ট যাচাইয়ের অপেক্ষায় আছে। সেগুলো যাচাই হওয়া পর্যন্ত অপেক্ষা করুন।" });
    return;
  }
  if (await Pay.exists({ trxId })) {
    res.status(409).json({ error: "এই Transaction ID দিয়ে আগেই পেমেন্ট জমা দেওয়া হয়েছে।" });
    return;
  }

  const ids = [...new Set(rawItems.map(i => String(i?.subscriptionId || "")).filter(isId))];
  const subs = (await Sub.find({
    _id: { $in: ids },
    whatsappNumber: { $regex: phoneEndRegex(phone) },
    isDeleted: { $ne: true },
    isCancelled: { $ne: true },
  }).lean()) as any[];
  if (!subs.length || subs.length !== ids.length) {
    res.status(400).json({ error: "সাবস্ক্রিপশন খুঁজে পাওয়া যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।" });
    return;
  }

  const base = subs.map(s => {
    const raw = rawItems.find(i => String(i.subscriptionId) === String(s._id));
    const months = clampInt(raw?.months, 1, settings.maxMonths, 1);
    const price = expectedPrice(s, months, settings);
    return { s, months, product: s.product as string, device: deviceKey(s), personal: price.source === "personal", amount: price.amount };
  });
  const priced = applyCombos(base, settings.prices);
  const items = priced.map(({ s, months, amount }) => {
    return {
      subscriptionId: String(s._id),
      product: s.product,
      profileName: s.profileName || "",
      gmail: s.gmail || "",
      isTv: isTvSub(s),
      months,
      expectedAmount: amount,
      expiryBefore: s.expiryDate,
    };
  });

  try {
    const p = await Pay.create({
      phone,
      customerName: subs[0].customerName || "",
      whatsappNumber: subs[0].whatsappNumber || "",
      items,
      expectedTotal: items.reduce((a, i) => a + i.expectedAmount, 0),
      amountSent,
      method,
      methodLabel: methodCfg.label || (methodCfg.type === "bank" ? methodCfg.bankName : ""),
      paidTo: methodCfg.number || methodCfg.label,
      senderNumber,
      senderName,
      customerNote,
      receipt,
      hasReceipt: Boolean(receipt),
      trxId,
      ip,
    });
    res.status(201).json(publicPayment(p));
  } catch (err: any) {
    if (err?.code === 11000) { res.status(409).json({ error: "এই Transaction ID দিয়ে আগেই পেমেন্ট জমা দেওয়া হয়েছে।" }); return; }
    console.error("[customer-payments] submit failed:", err?.message || err);
    res.status(500).json({ error: "পেমেন্ট জমা দেওয়া যায়নি। একটু পর আবার চেষ্টা করুন।" });
  }
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
// Dashboard helper: portal PINs for the numbers on screen, so the admin can
// copy login details with the PIN in one go. Needs the subscriptions
// permission (dashboard), not payments. create=1 makes a PIN for a number
// that has none yet (used by "Copy login details").
router.get("/portal-pins/lookup", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const phones = [...new Set(String(req.query.phones || "").split(",").map(p => corePhoneDigits(p)).filter(p => p.length >= 10))].slice(0, 40);
  const create = req.query.create === "1" && !(req as any).currentUser?.isViewOnly;
  const pins: Record<string, string | null> = {};
  for (const phone of phones) {
    let pin = await getPin(db, phone);
    if (!pin && create) { pin = randomPin(); await setPin(db, phone, pin); }
    pins[phone] = pin;
  }
  const settings = (await getPaymentSettingsModel(db).findOne({ key: "main" }).select("pinRequired").lean()) as any;
  res.json({ pins, pinRequired: Boolean(settings?.pinRequired) });
});

router.use("/customer-payments", requireAuth, requirePermission("payments"));

router.get("/customer-payments/settings", async (req, res): Promise<void> => {
  res.json(await getPaymentSettings((req as any).tenantDb));
});

router.put("/customer-payments/settings", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const cur = await getPaymentSettings(db);
  const b = req.body || {};
  const methods = Array.isArray(b.methods)
    ? b.methods.slice(0, 10).map((m: any) => {
        const type = METHOD_TYPES.includes(m?.type) ? m.type : "bkash";
        const wallet = WALLET_TYPES.includes(type);
        return {
          type,
          // Wallets: digits only. Bank / other: account numbers can have letters (IBAN) or be an email.
          number: wallet ? String(m?.number || "").replace(/[^\d+]/g, "").slice(0, 16) : String(m?.number || "").trim().slice(0, 60),
          accountType: ["personal", "agent", "merchant"].includes(m?.accountType) ? m.accountType : "personal",
          note: String(m?.note || "").slice(0, 200),
          label: String(m?.label || "").trim().slice(0, 40),
          bankName: String(m?.bankName || "").trim().slice(0, 80),
          accountName: String(m?.accountName || "").trim().slice(0, 80),
          branch: String(m?.branch || "").trim().slice(0, 80),
          details: String(m?.details || "").slice(0, 1000),
        };
      }).filter(methodUsable)
    : cur.methods;
  const prices = Array.isArray(b.prices)
    ? b.prices.slice(0, 200).map((p: any) => ({
        product: String(p?.product || "").trim().slice(0, 80),
        device: ["any", "mobile", "tv", "tvall"].includes(p?.device) ? p.device : "any",
        months: clampInt(p?.months, 1, 12, 1),
        price: Math.max(0, Math.round(Number(p?.price) || 0)),
      })).filter((p: any) => p.product && p.price > 0)
    : cur.prices;
  const next = {
    enabled: typeof b.enabled === "boolean" ? b.enabled : cur.enabled,
    // Only the main portal (super admin) supports PIN login so far.
    pinRequired: typeof b.pinRequired === "boolean" && (req as any).currentUser?.isSuperAdmin ? b.pinRequired : cur.pinRequired,
    instructions: typeof b.instructions === "string" ? b.instructions.slice(0, 1000) : cur.instructions,
    maxMonths: clampInt(b.maxMonths, 1, 12, cur.maxMonths),
    methods,
    prices,
    updatedAt: new Date(),
  };
  await getPaymentSettingsModel(db).updateOne({ key: "main" }, { $set: next }, { upsert: true });
  res.json(await getPaymentSettings(db));
});

router.get("/customer-payments/summary", async (req, res): Promise<void> => {
  const Pay = getCustomerPaymentModel((req as any).tenantDb);
  const now = new Date();
  // Day/month boundaries in Bangladesh time (UTC+6).
  const bd = new Date(now.getTime() + 6 * 3600_000);
  const dayStart = new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), bd.getUTCDate()) - 6 * 3600_000);
  const monthStart = new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), 1) - 6 * 3600_000);
  const sum = async (from: Date) => {
    const r = await Pay.aggregate([
      { $match: { status: "approved", reviewedAt: { $gte: from } } },
      { $group: { _id: null, total: { $sum: "$approvedTotal" }, count: { $sum: 1 } } },
    ]);
    return { total: r[0]?.total || 0, count: r[0]?.count || 0 };
  };
  const [pending, today, month] = await Promise.all([
    Pay.countDocuments({ status: { $in: ["pending", "processing"] } }),
    sum(dayStart),
    sum(monthStart),
  ]);
  res.json({ pending, today, month });
});

router.get("/customer-payments", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Pay = getCustomerPaymentModel(db);
  const Sub = getSubscriptionModel(db);
  const status = String(req.query.status || "pending");
  const q = String(req.query.q || "").trim().slice(0, 60);

  const filter: any = {};
  if (status === "pending") filter.status = { $in: ["pending", "processing"] };
  else if (["approved", "rejected"].includes(status)) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRx(q), "i");
    const digits = corePhoneDigits(q);
    filter.$or = [
      { trxId: rx }, { customerName: looseNameRegex(q) }, { senderName: looseNameRegex(q) }, { "items.gmail": rx }, { "items.product": rx },
      ...(digits.length >= 4 ? [{ phone: { $regex: escapeRx(digits) } }, { senderNumber: { $regex: escapeRx(digits) } }] : []),
    ];
  }

  const rows = (await Pay.find(filter).sort({ createdAt: status === "pending" ? 1 : -1 }).limit(200).lean()) as any[];
  const subIds = [...new Set(rows.flatMap(r => r.items.map((i: any) => i.subscriptionId)).filter(isId))];
  const subs = (await Sub.find({ _id: { $in: subIds } }).lean()) as any[];
  const subMap = new Map(subs.map(s => [String(s._id), s]));
  const settings = await getPaymentSettings(db);

  res.json(rows.map(r => ({
    id: String(r._id),
    createdAt: new Date(r.createdAt).toISOString(),
    status: r.status,
    phone: r.phone,
    customerName: r.customerName,
    whatsappNumber: r.whatsappNumber,
    method: r.method,
    paidTo: r.paidTo,
    methodLabel: r.methodLabel || "",
    senderName: r.senderName || "",
    customerNote: r.customerNote || "",
    hasReceipt: Boolean(r.hasReceipt),
    senderNumber: r.senderNumber,
    trxId: r.trxId,
    amountSent: r.amountSent,
    expectedTotal: r.expectedTotal,
    approvedTotal: r.approvedTotal || 0,
    rejectReason: r.rejectReason || "",
    adminNote: r.adminNote || "",
    reviewedBy: r.reviewedBy || "",
    reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
    items: r.items.map((i: any) => {
      const s = subMap.get(i.subscriptionId);
      return {
        subscriptionId: i.subscriptionId,
        product: i.product,
        profileName: i.profileName,
        gmail: i.gmail,
        isTv: i.isTv,
        months: i.months,
        expectedAmount: i.expectedAmount,
        approvedMonths: i.approvedMonths || 0,
        approvedAmount: i.approvedAmount || 0,
        expiryBefore: i.expiryBefore ? new Date(i.expiryBefore).toISOString() : null,
        expiryAfter: i.expiryAfter ? new Date(i.expiryAfter).toISOString() : null,
        exists: Boolean(s && !s.isDeleted),
        currentExpiry: s ? new Date(s.expiryDate).toISOString() : null,
        monthlyPrice: s ? expectedPrice(s, 1, settings).amount : 0,
        priceOptions: s ? priceOptions(s, { ...settings, maxMonths: 12 }) : [],
      };
    }),
  })));
});

router.get("/customer-payments/:id/receipt", async (req, res): Promise<void> => {
  if (!isId(req.params.id)) { res.status(400).json({ error: "Bad id" }); return; }
  const p = (await getCustomerPaymentModel((req as any).tenantDb).findById(req.params.id).select("+receipt").lean()) as any;
  if (!p?.receipt) { res.status(404).json({ error: "No receipt" }); return; }
  res.json({ dataUrl: p.receipt });
});

router.post("/customer-payments/:id/approve", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const cu = (req as any).currentUser;
  const id = String(req.params.id);
  if (!isId(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const Pay = getCustomerPaymentModel(db);

  // Lock: only one approve can move a payment out of pending.
  const p = (await Pay.findOneAndUpdate({ _id: id, status: "pending" }, { $set: { status: "processing" } }, { new: true })) as any;
  if (!p) { res.status(409).json({ error: "This payment was already reviewed." }); return; }

  const body: any[] = Array.isArray(req.body?.items) ? req.body.items : [];
  const results: any[] = [];
  const failed: string[] = [];
  for (const item of p.items) {
    const edit = body.find(b => String(b?.subscriptionId) === item.subscriptionId);
    const months = clampInt(edit?.months ?? item.months, 0, 24, item.months);
    const amount = Math.max(0, Math.round(Number(edit?.amount ?? item.expectedAmount) || 0));
    if (months === 0) { results.push({ ...item.toObject(), approvedMonths: 0, approvedAmount: 0 }); continue; }
    try {
      const r = await renewSubscription(db, cu.sellerId, item.subscriptionId, { price: amount, months, customerPaymentId: id });
      if (!r) { failed.push(`${item.product} ${item.profileName}`.trim()); results.push(item.toObject()); continue; }
      results.push({ ...item.toObject(), approvedMonths: months, approvedAmount: amount, expiryBefore: r.before.expiryDate, expiryAfter: r.after.expiryDate });
    } catch (err: any) {
      console.error("[customer-payments] renew failed:", err?.message || err);
      failed.push(`${item.product} ${item.profileName}`.trim());
      results.push(item.toObject());
    }
  }

  const renewed = results.filter(r => r.approvedMonths > 0);
  if (!renewed.length) {
    await Pay.updateOne({ _id: id }, { $set: { status: "pending" } });
    res.status(400).json({ error: failed.length ? `Could not renew: ${failed.join(", ")}` : "Set at least one subscription to 1 month or more." });
    return;
  }

  const approvedTotal = renewed.reduce((a, r) => a + r.approvedAmount, 0);
  const note = [String(req.body?.adminNote || "").slice(0, 300), failed.length ? `Not renewed: ${failed.join(", ")}` : ""].filter(Boolean).join(" | ");
  await Pay.updateOne({ _id: id }, {
    $set: { status: "approved", items: results, approvedTotal, adminNote: note, reviewedBy: cu.displayName || cu.username, reviewedAt: new Date() },
  });

  ActivityLog.create({
    sellerId: cu.sellerId, employeeName: cu.displayName || cu.username, role: cu.role,
    action: "Approved customer payment", details: `${p.customerName} ${p.trxId} ৳${approvedTotal}`, ip: clientIp(req),
  }).catch(() => {});

  res.json({ ok: true, approvedTotal, failed, items: renewed.map(r => ({ product: r.product, profileName: r.profileName, months: r.approvedMonths, expiryAfter: r.expiryAfter })) });
});

router.post("/customer-payments/:id/reject", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const cu = (req as any).currentUser;
  const id = String(req.params.id);
  if (!isId(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const reason = String(req.body?.reason || "").trim().slice(0, 300);
  const Pay = getCustomerPaymentModel(db);
  const p = await Pay.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status: "rejected", rejectReason: reason, reviewedBy: cu.displayName || cu.username, reviewedAt: new Date() } },
    { new: true },
  );
  if (!p) { res.status(409).json({ error: "This payment was already reviewed." }); return; }
  ActivityLog.create({
    sellerId: cu.sellerId, employeeName: cu.displayName || cu.username, role: cu.role,
    action: "Rejected customer payment", details: `${(p as any).customerName} ${(p as any).trxId} ${reason}`, ip: clientIp(req),
  }).catch(() => {});
  res.json({ ok: true });
});

// Customer-specific prices ---------------------------------------------------
router.get("/customer-payments/customer-prices", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const settings = await getPaymentSettings(db);
  const q = String(req.query.q || "").trim().slice(0, 60);
  const onlyCustom = req.query.custom === "1";
  const filter: any = { isDeleted: { $ne: true }, isCancelled: { $ne: true }, isOneTime: { $ne: true } };
  if (onlyCustom) filter.monthlyPrice = { $gt: 0 };
  if (q) {
    const rx = new RegExp(escapeRx(q), "i");
    const digits = corePhoneDigits(q);
    filter.$or = [{ customerName: looseNameRegex(q) }, { gmail: rx }, { profileName: rx }, ...(digits.length >= 4 ? [{ whatsappNumber: { $regex: phoneContainsRegex(digits) } }] : [])];
  } else if (!onlyCustom) {
    res.json([]);
    return;
  }
  const subs = (await Sub.find(filter).sort({ customerName: 1 }).limit(60).lean()) as any[];
  res.json(subs.map(s => {
    const standard = expectedPrice({ ...s, monthlyPrice: 0 }, 1, settings);
    return {
      id: String(s._id),
      customerName: s.customerName,
      whatsappNumber: s.whatsappNumber || "",
      product: s.product,
      profileName: s.profileName || "",
      gmail: s.gmail || "",
      isTv: isTvSub(s),
      expiryDate: new Date(s.expiryDate).toISOString(),
      monthlyPrice: s.monthlyPrice || 0,
      standardPrice: standard.amount,
      standardSource: standard.source,
    };
  }));
});

router.patch("/customer-payments/customer-prices/:id", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const id = String(req.params.id);
  if (!isId(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const monthlyPrice = Math.max(0, Math.round(Number(req.body?.monthlyPrice) || 0));
  const Sub = getSubscriptionModel(db);
  const s = await Sub.findByIdAndUpdate(id, { $set: { monthlyPrice } }, { new: true });
  if (!s) { res.status(404).json({ error: "Subscription not found" }); return; }
  res.json({ ok: true, monthlyPrice });
});

// Portal PINs ---------------------------------------------------------------
// One PIN per customer phone number (core digits).
export async function customerList(db: mongoose.Connection) {
  const Sub = getSubscriptionModel(db);
  const subs = (await Sub.find({ isDeleted: { $ne: true }, isCancelled: { $ne: true } })
    .select("customerName whatsappNumber product expiryDate").lean()) as any[];
  const map = new Map<string, { phone: string; whatsappNumber: string; customerName: string; products: string[]; latestExpiry: number }>();
  for (const s of subs) {
    const phone = corePhoneDigits(s.whatsappNumber || "");
    if (phone.length < 10) continue;
    const cur = map.get(phone) || { phone, whatsappNumber: s.whatsappNumber, customerName: s.customerName, products: [] as string[], latestExpiry: 0 };
    if (!cur.products.includes(s.product)) cur.products.push(s.product);
    cur.latestExpiry = Math.max(cur.latestExpiry, new Date(s.expiryDate).getTime() || 0);
    map.set(phone, cur);
  }
  return [...map.values()];
}

router.get("/customer-payments/pins", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const q = String(req.query.q || "").trim().toLowerCase();
  const digits = corePhoneDigits(q);
  const all = await customerList(db);
  let list = all;
  const PinModel = getPortalPinModel(db);
  const pinDocs = (await PinModel.find({}).select("phone").lean()) as any[];
  const withPin = new Set(pinDocs.map(d => d.phone));
  if (q) { const nameRx = looseNameRegex(q); list = list.filter(c => nameRx.test(c.customerName || "") || (digits.length >= 4 && c.phone.includes(digits))); }
  if (req.query.missing === "1") list = list.filter(c => !withPin.has(c.phone));
  const product = String(req.query.product || "").trim().toLowerCase();
  if (product) list = list.filter(c => c.products.some(p => p.toLowerCase() === product));
  list.sort((a, b) => b.latestExpiry - a.latestExpiry);
  const page = list.slice(0, 100);
  const rows = await Promise.all(page.map(async c => ({
    phone: c.phone,
    whatsappNumber: c.whatsappNumber,
    customerName: c.customerName,
    products: c.products,
    active: c.latestExpiry > Date.now(),
    pin: withPin.has(c.phone) ? await getPin(db, c.phone) : null,
  })));
  const missing = all.filter(c => !withPin.has(c.phone)).length;
  const products = [...new Set(all.flatMap(c => c.products))].sort();
  res.json({ total: all.length, withPin: all.length - missing, missing, products, shown: list.length, rows });
});

router.post("/customer-payments/pins/:phone", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const phone = corePhoneDigits(String(req.params.phone));
  if (phone.length < 10) { res.status(400).json({ error: "Invalid number" }); return; }
  const given = String(req.body?.pin || "").replace(/\D/g, "");
  if (given && (given.length < 4 || given.length > 6)) { res.status(400).json({ error: "PIN must be 4 to 6 digits" }); return; }
  const pin = given || randomPin();
  await setPin(db, phone, pin);
  // A new PIN from the admin logs the customer out everywhere (lost phone etc.).
  await endAllSessions(db, phone);
  res.json({ ok: true, phone, pin });
});

router.post("/customer-payments/pins-generate-missing", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const PinModel = getPortalPinModel(db);
  const have = new Set<string>(((await PinModel.find({}).select("phone").lean()) as any[]).map(d => d.phone));
  const missing = (await customerList(db)).filter(c => !have.has(c.phone));
  for (const c of missing) await setPin(db, c.phone, randomPin());
  res.json({ ok: true, created: missing.length });
});

export default router;
