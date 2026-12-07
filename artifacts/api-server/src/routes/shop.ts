// Public shop API (/api/shop/*): catalogue, checkout, order page, tracking,
// and the SMS forwarder webhook that verifies bKash/Nagad payments.
import express, { Router, type IRouter, type Request, type Response } from "express";
import { ShopCategory, ShopCustomer, ShopKey, ShopOrder, ShopPayment, ShopProduct, getShopSettings } from "../models/Shop";
import { clientIp, createLimiter } from "../lib/rateLimit";
import {
  OPEN_STATUSES, audit, bdPhone, deliveredGoods, isId, markOrderPaid, matchPayment, newOrderNo,
  parsePaymentSms, pickAdjust, randomToken, showPhone, startShopSweeper,
} from "../lib/shop";

const router: IRouter = Router();
startShopSweeper();

const checkoutLimit = createLimiter(12, 60 * 60e3);
const payLimit = createLimiter(10, 15 * 60e3);
const trackLimit = createLimiter(10, 15 * 60e3);
const smsLimit = createLimiter(120, 60e3);

const limited = (res: Response, r: { allowed: boolean; resetInMs: number }) => {
  if (r.allowed) return false;
  res.status(429).json({ error: `Too many tries. Please wait ${Math.ceil(r.resetInMs / 60000)} minute(s).` });
  return true;
};

const publicProduct = (p: any, stock?: Map<string, number>) => ({
  id: String(p._id),
  slug: p.slug,
  name: p.name,
  categoryId: p.categoryId ? String(p.categoryId) : "",
  tagline: p.tagline,
  description: p.description,
  accent: p.accent,
  badge: p.badge,
  imageUrl: p.imageUrl,
  delivery: p.delivery,
  inStock: p.delivery !== "auto" || (stock?.get(String(p._id)) ?? 0) > 0,
  plans: (p.plans || []).filter((x: any) => x.active).map((x: any) => ({ id: String(x._id), label: x.label, months: x.months, price: x.price, comparePrice: x.comparePrice || 0 })),
});

router.get("/shop/catalogue", async (_req, res) => {
  const [settings, cats, prods] = await Promise.all([
    getShopSettings(),
    ShopCategory.find({ active: true }).sort({ sort: 1, name: 1 }).lean(),
    ShopProduct.find({ status: "active" }).sort({ sort: 1, createdAt: 1 }).lean(),
  ]);
  const stockAgg = await ShopKey.aggregate([{ $match: { status: "free" } }, { $group: { _id: "$productId", n: { $sum: 1 } } }]);
  const stock = new Map<string, number>(stockAgg.map((s: any) => [String(s._id), s.n]));
  res.set("Cache-Control", "public, max-age=30");
  res.json({
    store: {
      open: settings.storeOpen,
      notice: settings.notice,
      methods: [
        ...(settings.bkashEnabled && settings.bkashNumber ? ["bkash"] : []),
        ...(settings.nagadEnabled && settings.nagadNumber ? ["nagad"] : []),
      ],
      whatsapp: settings.supportWhatsapp,
    },
    categories: cats.map((c: any) => ({ id: String(c._id), name: c.name, slug: c.slug })),
    products: prods.map((p) => publicProduct(p, stock)),
  });
});

// ── checkout ──────────────────────────────────────────────────────────────
router.post("/shop/checkout", async (req: Request, res: Response) => {
  if (limited(res, checkoutLimit(`co::${clientIp(req)}`))) return;
  const s = await getShopSettings();
  if (!s.storeOpen) { res.status(503).json({ error: "The shop is closed right now. Please try again later." }); return; }

  const b = req.body || {};
  const phone = bdPhone(b.phone);
  const name = String(b.name || "").trim().slice(0, 80);
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120);
  const method = b.method === "nagad" ? "nagad" : b.method === "bkash" ? "bkash" : "";
  if (!phone) { res.status(400).json({ error: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।" }); return; }
  if (!name) { res.status(400).json({ error: "আপনার নাম লিখুন।" }); return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.status(400).json({ error: "ইমেইল ঠিক নেই।" }); return; }
  const methodOn = method === "bkash" ? s.bkashEnabled && s.bkashNumber : method === "nagad" ? s.nagadEnabled && s.nagadNumber : false;
  if (!methodOn) { res.status(400).json({ error: "এই পেমেন্ট মেথড এখন বন্ধ।" }); return; }

  const raw: any[] = Array.isArray(b.items) ? b.items.slice(0, 20) : [];
  if (!raw.length) { res.status(400).json({ error: "কার্ট খালি।" }); return; }
  const ids = raw.map((i) => i.productId).filter(isId);
  const prods = new Map<string, any>((await ShopProduct.find({ _id: { $in: ids }, status: "active" }).lean()).map((p: any) => [String(p._id), p]));
  const items: any[] = [];
  for (const r of raw) {
    const p = prods.get(String(r.productId));
    const plan = p?.plans?.find((x: any) => String(x._id) === String(r.planId) && x.active);
    if (!p || !plan) { res.status(400).json({ error: "কার্টের একটি প্রোডাক্ট এখন পাওয়া যাচ্ছে না। কার্ট আবার দেখুন।", stale: true }); return; }
    const qty = Math.min(10, Math.max(1, Math.floor(Number(r.qty) || 1)));
    if (p.delivery === "auto") {
      const free = await ShopKey.countDocuments({ productId: p._id, status: "free", planId: { $in: [String(plan._id), ""] } });
      if (free < qty) { res.status(409).json({ error: `${p.name} এখন স্টকে নেই।` }); return; }
    }
    items.push({ productId: p._id, planId: String(plan._id), name: p.name, planLabel: plan.label, months: plan.months, unitPrice: plan.price, qty });
  }

  const existing: any = await ShopCustomer.findOne({ phone }, { blocked: 1 }).lean();
  if (existing?.blocked) { res.status(403).json({ error: "এই নম্বর থেকে অর্ডার নেওয়া যাচ্ছে না। সাপোর্টে যোগাযোগ করুন।" }); return; }
  const open = await ShopOrder.countDocuments({ phone, status: { $in: OPEN_STATUSES } });
  if (open >= 3) { res.status(429).json({ error: "আপনার ৩টি অর্ডার পেমেন্টের অপেক্ষায় আছে। আগে সেগুলো শেষ করুন।" }); return; }
  const customer: any = await ShopCustomer.findOneAndUpdate(
    { phone },
    { $set: { name, ...(email ? { email } : {}), lastOrderAt: new Date() }, $inc: { orders: 1 } },
    { upsert: true, new: true },
  );

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const adjust = await pickAdjust(subtotal, s.uniqueAmount);
  const utm = typeof b.utm === "object" && b.utm ? Object.fromEntries(Object.entries(b.utm).slice(0, 6).map(([k, v]) => [String(k).slice(0, 20), String(v).slice(0, 80)])) : {};

  let order: any = null;
  for (let tries = 0; tries < 4 && !order; tries++) {
    try {
      order = await ShopOrder.create({
        orderNo: newOrderNo(), token: randomToken(16), customerId: customer._id, phone, name, email, items,
        subtotal, adjust, total: subtotal + adjust, method,
        expiresAt: new Date(Date.now() + (s.orderExpiryMinutes || 120) * 60e3),
        history: [{ status: "pending", by: "Buyer", note: "Order placed" }], utm, ip: clientIp(req),
      });
    } catch (e: any) { if (e?.code !== 11000) throw e; }
  }
  res.json({ orderNo: order.orderNo, token: order.token });
});

// ── the buyer's order page ────────────────────────────────────────────────
async function findOrder(req: Request) {
  const t = String(req.query.t || req.body?.t || "");
  if (!t) return null;
  const o: any = await ShopOrder.findOne({ orderNo: String(req.params.orderNo).toUpperCase() });
  return o && o.token === t ? o : null;
}

async function orderView(o: any) {
  const s = await getShopSettings();
  const number = o.method === "bkash" ? s.bkashNumber : s.nagadNumber;
  const type = o.method === "bkash" ? s.bkashType : s.nagadType;
  return {
    orderNo: o.orderNo,
    status: o.status,
    createdAt: o.createdAt,
    name: o.name,
    phone: showPhone(o.phone),
    items: o.items.map((i: any) => ({ name: i.name, planLabel: i.planLabel, qty: i.qty, unitPrice: i.unitPrice, delivered: i.delivered })),
    subtotal: o.subtotal,
    adjust: o.adjust,
    total: o.total,
    method: o.method,
    pay: OPEN_STATUSES.includes(o.status) ? { number, type, amount: o.total, expiresAt: o.expiresAt } : null,
    trxId: o.trxId,
    goods: ["paid", "delivered"].includes(o.status) ? await deliveredGoods(o) : [],
    whatsapp: s.supportWhatsapp,
    history: o.history.map((h: any) => ({ at: h.at, status: h.status, note: h.note })),
  };
}

router.get("/shop/orders/:orderNo", async (req, res) => {
  const o = await findOrder(req);
  if (!o) { res.status(404).json({ error: "অর্ডার পাওয়া যায়নি।" }); return; }
  res.set("Cache-Control", "no-store");
  res.json(await orderView(o));
});

// Buyer says "I paid": TrxID (and the number they paid from).
router.post("/shop/orders/:orderNo/pay", async (req, res) => {
  if (limited(res, payLimit(`pay::${clientIp(req)}`))) return;
  const o = await findOrder(req);
  if (!o) { res.status(404).json({ error: "অর্ডার পাওয়া যায়নি।" }); return; }
  if (!OPEN_STATUSES.includes(o.status)) { res.json(await orderView(o)); return; }
  const trxId = String(req.body?.trxId || "").trim().toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z0-9]{6,14}$/.test(trxId)) { res.status(400).json({ error: "TrxID ঠিক নেই। মেসেজে যেমন আছে তেমন লিখুন।" }); return; }
  const used = await ShopOrder.findOne({ trxId, _id: { $ne: o._id } }, { _id: 1 }).lean();
  if (used) { res.status(409).json({ error: "এই TrxID আগে অন্য অর্ডারে ব্যবহার হয়েছে।" }); return; }
  const payer = bdPhone(req.body?.payerNumber);
  o.trxId = trxId;
  if (payer) o.payerNumber = payer;

  // The SMS may already be here.
  const p: any = await ShopPayment.findOne({ trxId });
  if (p && p.status === "unmatched" && p.method === o.method && p.amount >= o.total) {
    await o.save();
    await markOrderPaid(o, p, "trxid", "auto");
  } else {
    if (o.status !== "review") {
      o.status = "review";
      o.history.push({ status: "review", by: "Buyer", note: `TrxID ${trxId} submitted` });
    }
    await o.save();
  }
  const fresh = await ShopOrder.findById(o._id);
  res.json(await orderView(fresh));
});

// Track by order number + phone; returns the private link token.
router.post("/shop/track", async (req, res) => {
  if (limited(res, trackLimit(`track::${clientIp(req)}`))) return;
  const orderNo = String(req.body?.orderNo || "").trim().toUpperCase();
  const phone = bdPhone(req.body?.phone);
  if (!orderNo || !phone) { res.status(400).json({ error: "অর্ডার নম্বর আর মোবাইল নম্বর দিন।" }); return; }
  const o: any = await ShopOrder.findOne({ orderNo: orderNo.startsWith("SS-") ? orderNo : `SS-${orderNo}`, phone }).lean();
  if (!o) { res.status(404).json({ error: "এই নম্বরে এমন কোনো অর্ডার নেই।" }); return; }
  res.json({ orderNo: o.orderNo, token: o.token });
});

// ── SMS forwarder webhook ─────────────────────────────────────────────────
// An Android SMS-forwarding app on the phone with the shop's bKash/Nagad SIM
// posts every SMS here. Accepts JSON or form fields with common names.
router.post("/shop/sms/:token", express.text({ type: "text/*", limit: "16kb" }), async (req, res) => {
  if (limited(res, smsLimit(`sms::${clientIp(req)}`))) return;
  const s = await getShopSettings();
  if (!s.smsToken || req.params.token !== s.smsToken) { res.status(404).json({ error: "Not found" }); return; }
  // plain-text bodies: the SMS is the body, the sender comes in ?from=
  const b: any = typeof req.body === "string" ? { text: req.body } : req.body || {};
  const q: any = req.query || {};
  const pick = (...keys: string[]) => { for (const k of keys) { if (b[k]) return String(b[k]); if (q[k]) return String(q[k]); } return ""; };
  const from = pick("from", "sender", "address", "number", "phone", "originatingAddress", "title");
  const text = pick("text", "message", "body", "content", "msg", "sms");
  s.smsLastAt = new Date();
  await s.save();

  const parsed = parsePaymentSms(from, text);
  if (!parsed) { res.json({ ok: true, payment: false }); return; }
  try {
    const p: any = await ShopPayment.create({ source: "sms", method: parsed.method, amount: parsed.amount, trxId: parsed.trxId, sender: parsed.sender, raw: text.slice(0, 600) });
    const order = await matchPayment(String(p._id));
    await audit(null, order ? "payment.auto_matched" : "payment.received", parsed.trxId, { amount: parsed.amount, orderNo: order?.orderNo });
    res.json({ ok: true, payment: true, matched: order?.orderNo || null });
  } catch (e: any) {
    if (e?.code === 11000) { res.json({ ok: true, payment: true, duplicate: true }); return; }
    throw e;
  }
});

export default router;
