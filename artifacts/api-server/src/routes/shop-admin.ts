// Shop CMS API (/api/shop/admin/*). Own staff accounts and roles; every route
// checks the staff member's per-module access (none / view / edit).
import { Router, type IRouter, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import {
  ShopAudit, ShopCategory, ShopCustomer, ShopKey, ShopOrder, ShopPayment, ShopProduct, ShopRole,
  ShopSession, ShopStaff, SHOP_MODULES, getShopSettings,
} from "../models/Shop";
import { Seller } from "../models/Seller";
import { getSessionFromToken } from "../lib/tokens";
import { clientIp, createLimiter } from "../lib/rateLimit";
import {
  OPEN_STATUSES, audit, autoDeliver, bdPhone, can, cleanPerms, createShopSession, deliveredGoods,
  encryptSecret, ensureDefaultRoles, finishIfDelivered, isId, markOrderPaid, matchPayment, randomToken,
  requireShopStaff, safeDecrypt, sha256, shopUser, showPhone, slugify,
} from "../lib/shop";
import { encrypt } from "../lib/crypto";

const router: IRouter = Router();
const loginLimit = createLimiter(10, 15 * 60e3);
const A = "/shop/admin";

const str = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const int = (v: unknown, min = 0, max = 10_000_000) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const notFound = (res: Response): void => { res.status(404).json({ error: "Not found" }); };

// ── sign in ───────────────────────────────────────────────────────────────
router.post(`${A}/login`, async (req, res) => {
  const r = loginLimit(`shoplogin::${clientIp(req)}`);
  if (!r.allowed) { res.status(429).json({ error: "Too many attempts. Try again in a few minutes." }); return; }
  const username = str(req.body?.username, 60).toLowerCase();
  const password = String(req.body?.password ?? "");
  const staff: any = await ShopStaff.findOne({ username });
  if (!staff || !staff.active || !staff.passwordHash || !(await bcrypt.compare(password, staff.passwordHash))) {
    res.status(401).json({ error: "Wrong username or password." }); return;
  }
  staff.lastLoginAt = new Date(); await staff.save();
  const token = await createShopSession(String(staff._id));
  await ShopAudit.create({ staffId: staff._id, staffName: staff.name, action: "staff.login" });
  res.json({ token });
});

// The portal's super admin signs in as shop Owner with their portal session.
// This is also how the very first owner account is made.
router.post(`${A}/sso`, async (req, res) => {
  const h = req.headers.authorization || "";
  const session = h.startsWith("Bearer ") ? await getSessionFromToken(h.slice(7)) : null;
  if (!session || session.userType !== "seller") { res.status(401).json({ error: "Sign in to Subspot Pro as the main admin first." }); return; }
  const seller: any = await Seller.findById(session.userId).lean();
  if (!seller?.isSuperAdmin) { res.status(403).json({ error: "Only the main admin can open the shop admin this way." }); return; }
  await ensureDefaultRoles();
  const ownerRole: any = await ShopRole.findOne({ key: "owner", system: true });
  let staff: any = await ShopStaff.findOne({ sellerId: String(seller._id) });
  if (!staff) {
    let username = `owner-${slugify(seller.username || "admin")}`;
    if (await ShopStaff.exists({ username })) username = `${username}-${randomToken(2)}`;
    staff = await ShopStaff.create({ name: seller.displayName || seller.username || "Owner", username, roleId: ownerRole._id, isOwner: true, sellerId: String(seller._id) });
  }
  if (!staff.active) { res.status(403).json({ error: "This owner account is switched off." }); return; }
  staff.lastLoginAt = new Date(); await staff.save();
  const token = await createShopSession(String(staff._id));
  await ShopAudit.create({ staffId: staff._id, staffName: staff.name, action: "staff.login", meta: { via: "portal" } });
  res.json({ token });
});

router.use(A, requireShopStaff);

router.post(`${A}/logout`, async (req, res) => {
  const h = req.headers.authorization || "";
  await ShopSession.deleteOne({ tokenHash: sha256(h.slice(7)) });
  res.json({ ok: true });
});

router.get(`${A}/me`, (req, res) => { res.json({ user: shopUser(req), modules: SHOP_MODULES }); });

// ── dashboard ─────────────────────────────────────────────────────────────
router.get(`${A}/dashboard`, can("dashboard", "view"), async (_req, res) => {
  const now = new Date();
  const dhakaMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 6 * 3600e3);
  if (dhakaMidnight.getTime() + 24 * 3600e3 <= now.getTime()) dhakaMidnight.setTime(dhakaMidnight.getTime() + 24 * 3600e3);
  const since30 = new Date(dhakaMidnight.getTime() - 29 * 864e5);
  const paidStatuses = ["paid", "delivered"];
  const [today, byStatus, daily, unmatched, recent, top, stockAgg, autoProducts, settings] = await Promise.all([
    ShopOrder.aggregate([{ $match: { status: { $in: paidStatuses }, paidAt: { $gte: dhakaMidnight } } }, { $group: { _id: null, revenue: { $sum: "$total" }, orders: { $sum: 1 } } }]),
    ShopOrder.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ShopOrder.aggregate([
      { $match: { status: { $in: paidStatuses }, paidAt: { $gte: since30 } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$paidAt", timezone: "Asia/Dhaka" } }, revenue: { $sum: "$total" }, orders: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    ShopPayment.countDocuments({ status: "unmatched" }),
    ShopOrder.find({}).sort({ createdAt: -1 }).limit(8).lean(),
    ShopProduct.find({}).sort({ salesCount: -1 }).limit(5).lean(),
    ShopKey.aggregate([{ $match: { status: "free" } }, { $group: { _id: "$productId", n: { $sum: 1 } } }]),
    ShopProduct.find({ delivery: "auto", status: "active" }, { name: 1 }).lean(),
    getShopSettings(),
  ]);
  const stock = new Map<string, number>(stockAgg.map((s: any) => [String(s._id), s.n]));
  res.json({
    today: { revenue: today[0]?.revenue || 0, orders: today[0]?.orders || 0 },
    statuses: Object.fromEntries(byStatus.map((s: any) => [s._id, s.n])),
    daily,
    unmatched,
    recent: recent.map(orderRow),
    top: top.map((p: any) => ({ id: String(p._id), name: p.name, sold: p.salesCount })),
    lowStock: autoProducts.map((p: any) => ({ id: String(p._id), name: p.name, free: stock.get(String(p._id)) || 0 })).filter((p) => p.free < 3),
    setup: {
      payNumber: !!(settings.bkashNumber || settings.nagadNumber),
      sms: !!settings.smsLastAt,
      products: await ShopProduct.countDocuments({ status: "active" }),
    },
  });
});

// ── categories ────────────────────────────────────────────────────────────
router.get(`${A}/categories`, can("products", "view"), async (_req, res) => {
  res.json((await ShopCategory.find().sort({ sort: 1, name: 1 }).lean()).map((c: any) => ({ id: String(c._id), name: c.name, slug: c.slug, sort: c.sort, active: c.active })));
});
router.post(`${A}/categories`, can("products", "edit"), async (req, res) => {
  const name = str(req.body?.name, 60);
  if (!name) { res.status(400).json({ error: "Name is required" }); return; }
  let slug = slugify(name);
  if (await ShopCategory.exists({ slug })) slug = `${slug}-${randomToken(2)}`;
  const c: any = await ShopCategory.create({ name, slug, sort: int(req.body?.sort, -999, 999) });
  await audit(req, "category.create", name);
  res.json({ id: String(c._id) });
});
router.put(`${A}/categories/:id`, can("products", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const set: any = {};
  if (req.body?.name !== undefined) set.name = str(req.body.name, 60);
  if (req.body?.sort !== undefined) set.sort = int(req.body.sort, -999, 999);
  if (req.body?.active !== undefined) set.active = !!req.body.active;
  await ShopCategory.updateOne({ _id: req.params.id }, { $set: set });
  await audit(req, "category.update", req.params.id, set);
  res.json({ ok: true });
});
router.delete(`${A}/categories/:id`, can("products", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  await ShopProduct.updateMany({ categoryId: req.params.id }, { $set: { categoryId: null } });
  await ShopCategory.deleteOne({ _id: req.params.id });
  await audit(req, "category.delete", req.params.id);
  res.json({ ok: true });
});

// ── products ──────────────────────────────────────────────────────────────
function productInput(b: any) {
  const out: any = {};
  if (b.name !== undefined) out.name = str(b.name, 80);
  if (b.tagline !== undefined) out.tagline = str(b.tagline, 160);
  if (b.description !== undefined) out.description = str(b.description, 4000);
  if (b.instructions !== undefined) out.instructions = str(b.instructions, 2000);
  if (b.accent !== undefined) out.accent = /^#[0-9a-f]{6}$/i.test(b.accent) ? b.accent : "#c50337";
  if (b.badge !== undefined) out.badge = str(b.badge, 30);
  if (b.imageUrl !== undefined) out.imageUrl = /^https:\/\//.test(String(b.imageUrl)) ? str(b.imageUrl, 500) : "";
  if (b.status !== undefined) out.status = ["draft", "active", "hidden"].includes(b.status) ? b.status : "draft";
  if (b.delivery !== undefined) out.delivery = b.delivery === "auto" ? "auto" : "manual";
  if (b.sort !== undefined) out.sort = int(b.sort, -999, 999);
  if (b.categoryId !== undefined) out.categoryId = isId(b.categoryId) ? b.categoryId : null;
  if (Array.isArray(b.plans)) {
    out.plans = b.plans.slice(0, 12).map((p: any) => ({
      ...(isId(p.id) ? { _id: p.id } : {}),
      label: str(p.label, 40) || `${int(p.months, 1, 60) || 1} month`,
      months: int(p.months, 0, 60),
      price: int(p.price),
      comparePrice: int(p.comparePrice),
      active: p.active !== false,
    }));
  }
  return out;
}

const productRow = (p: any, stock?: Map<string, number>) => ({
  id: String(p._id), name: p.name, slug: p.slug, categoryId: p.categoryId ? String(p.categoryId) : "",
  tagline: p.tagline, description: p.description, instructions: p.instructions, accent: p.accent, badge: p.badge,
  imageUrl: p.imageUrl, status: p.status, delivery: p.delivery, sort: p.sort, salesCount: p.salesCount,
  plans: (p.plans || []).map((x: any) => ({ id: String(x._id), label: x.label, months: x.months, price: x.price, comparePrice: x.comparePrice, active: x.active })),
  stock: stock?.get(String(p._id)) ?? 0,
  updatedAt: p.updatedAt,
});

router.get(`${A}/products`, can("products", "view"), async (_req, res) => {
  const [prods, stockAgg] = await Promise.all([
    ShopProduct.find().sort({ sort: 1, createdAt: 1 }).lean(),
    ShopKey.aggregate([{ $match: { status: "free" } }, { $group: { _id: "$productId", n: { $sum: 1 } } }]),
  ]);
  const stock = new Map<string, number>(stockAgg.map((s: any) => [String(s._id), s.n]));
  res.json(prods.map((p) => productRow(p, stock)));
});
router.post(`${A}/products`, can("products", "edit"), async (req, res) => {
  const data = productInput(req.body || {});
  if (!data.name) { res.status(400).json({ error: "Name is required" }); return; }
  let slug = slugify(req.body?.slug || data.name);
  if (await ShopProduct.exists({ slug })) slug = `${slug}-${randomToken(2)}`;
  const p: any = await ShopProduct.create({ ...data, slug });
  await audit(req, "product.create", data.name);
  res.json(productRow(p.toObject()));
});
router.put(`${A}/products/:id`, can("products", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const data = productInput(req.body || {});
  if (data.name === "") delete data.name;
  if (req.body?.slug) {
    const slug = slugify(req.body.slug);
    if (!(await ShopProduct.exists({ slug, _id: { $ne: req.params.id } }))) data.slug = slug;
  }
  const p: any = await ShopProduct.findByIdAndUpdate(req.params.id, { $set: data }, { new: true }).lean();
  if (!p) { notFound(res); return; }
  await audit(req, "product.update", p.name, { fields: Object.keys(data) });
  res.json(productRow(p));
});
router.delete(`${A}/products/:id`, can("products", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const sold = await ShopOrder.exists({ "items.productId": req.params.id });
  if (sold) {
    await ShopProduct.updateOne({ _id: req.params.id }, { $set: { status: "hidden" } });
    await audit(req, "product.hide", req.params.id);
    res.json({ ok: true, hidden: true }); return;
  }
  await ShopKey.deleteMany({ productId: req.params.id, status: "free" });
  await ShopProduct.deleteOne({ _id: req.params.id });
  await audit(req, "product.delete", req.params.id);
  res.json({ ok: true });
});

// ── digital stock (keys / accounts) ───────────────────────────────────────
router.get(`${A}/keys`, can("keys", "view"), async (req, res) => {
  const q: any = {};
  if (isId(req.query.productId)) q.productId = req.query.productId;
  if (["free", "sold", "void"].includes(String(req.query.status))) q.status = req.query.status;
  const keys = await ShopKey.find(q).sort({ createdAt: -1 }).limit(500).lean();
  const orders = new Map<string, any>((await ShopOrder.find({ _id: { $in: keys.map((k: any) => k.orderId).filter(Boolean) } }, { orderNo: 1 }).lean()).map((o: any) => [String(o._id), o.orderNo]));
  res.json(keys.map((k: any) => ({
    id: String(k._id), productId: String(k.productId), planId: k.planId, label: k.label, status: k.status,
    orderNo: k.orderId ? orders.get(String(k.orderId)) || "" : "", soldAt: k.soldAt, createdAt: k.createdAt, addedBy: k.addedBy,
  })));
});
// One item per line: "secret" or "label | secret" (label = what staff see, e.g. the account email).
router.post(`${A}/keys`, can("keys", "edit"), async (req, res) => {
  const productId = req.body?.productId;
  if (!isId(productId) || !(await ShopProduct.exists({ _id: productId }))) { res.status(400).json({ error: "Pick a product" }); return; }
  const planId = isId(req.body?.planId) ? String(req.body.planId) : "";
  const lines = String(req.body?.lines || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 1000);
  if (!lines.length) { res.status(400).json({ error: "Paste at least one line" }); return; }
  const u = shopUser(req);
  const docs = lines.map((l) => {
    const i = l.indexOf("|");
    const label = i > 0 ? l.slice(0, i).trim() : "";
    const secret = i > 0 ? l.slice(i + 1).trim() : l;
    return { productId, planId, label: label.slice(0, 120), secretEnc: encryptSecret(secret.slice(0, 2000)), addedBy: u.name };
  });
  await ShopKey.insertMany(docs);
  await audit(req, "keys.add", productId, { count: docs.length });
  // waiting paid orders may now be deliverable
  const waiting = await ShopOrder.find({ status: "paid", "items.productId": productId }).limit(50);
  for (const o of waiting) await autoDeliver(o, u.name);
  res.json({ added: docs.length });
});
router.get(`${A}/keys/:id/reveal`, can("keys", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const k: any = await ShopKey.findById(req.params.id).lean();
  if (!k) { notFound(res); return; }
  await audit(req, "keys.reveal", req.params.id);
  res.json({ secret: safeDecrypt(k.secretEnc) });
});
router.post(`${A}/keys/:id/void`, can("keys", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  await ShopKey.updateOne({ _id: req.params.id, status: "free" }, { $set: { status: "void" } });
  await audit(req, "keys.void", req.params.id);
  res.json({ ok: true });
});

// ── orders ────────────────────────────────────────────────────────────────
function orderRow(o: any) {
  return {
    id: String(o._id), orderNo: o.orderNo, status: o.status, name: o.name, phone: showPhone(o.phone), email: o.email,
    total: o.total, adjust: o.adjust, method: o.method, trxId: o.trxId, payerNumber: showPhone(o.payerNumber),
    items: (o.items || []).map((i: any) => ({ name: i.name, planLabel: i.planLabel, qty: i.qty, unitPrice: i.unitPrice, delivered: i.delivered, productId: String(i.productId), auto: i.keyIds?.length > 0 })),
    createdAt: o.createdAt, paidAt: o.paidAt, deliveredAt: o.deliveredAt,
  };
}

router.get(`${A}/orders`, can("orders", "view"), async (req, res) => {
  const q: any = {};
  const status = String(req.query.status || "");
  if (status === "open") q.status = { $in: OPEN_STATUSES };
  else if (["pending", "review", "paid", "delivered", "cancelled", "refunded"].includes(status)) q.status = status;
  const text = str(req.query.q, 60);
  if (text) {
    const phone = bdPhone(text);
    q.$or = [{ orderNo: new RegExp(esc(text.toUpperCase())) }, { name: new RegExp(esc(text), "i") }, { trxId: text.toUpperCase() }, ...(phone ? [{ phone }] : [])];
  }
  const page = int(req.query.page, 1, 1000) || 1;
  const [rows, total] = await Promise.all([
    ShopOrder.find(q).sort({ createdAt: -1 }).skip((page - 1) * 50).limit(50).lean(),
    ShopOrder.countDocuments(q),
  ]);
  res.json({ rows: rows.map(orderRow), total, page });
});

router.get(`${A}/orders/:id`, can("orders", "view"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const o: any = await ShopOrder.findById(req.params.id);
  if (!o) { notFound(res); return; }
  const canEdit = shopUser(req).perms.orders === "edit";
  const payment: any = o.paymentId ? await ShopPayment.findById(o.paymentId).lean() : null;
  res.json({
    ...orderRow(o.toObject()),
    subtotal: o.subtotal, utm: o.utm, ip: canEdit ? o.ip : "", staffNote: o.staffNote,
    history: o.history, token: canEdit ? o.token : "",
    payment: payment ? { amount: payment.amount, trxId: payment.trxId, sender: showPhone(payment.sender), source: payment.source, matchedBy: payment.matchedBy, raw: payment.raw, receivedAt: payment.receivedAt } : null,
    goods: canEdit ? await deliveredGoods(o) : [],
  });
});

async function loadOrder(req: Request, res: Response) {
  if (!isId(req.params.id)) { notFound(res); return null; }
  const o: any = await ShopOrder.findById(req.params.id);
  if (!o) { notFound(res); return null; }
  return o;
}

router.post(`${A}/orders/:id/mark-paid`, can("orders", "edit"), async (req, res) => {
  const o = await loadOrder(req, res); if (!o) return;
  if (!OPEN_STATUSES.includes(o.status) && o.status !== "cancelled") { res.status(400).json({ error: "This order is already paid." }); return; }
  if (o.status === "cancelled") o.status = "pending";
  const u = shopUser(req);
  const trxId = str(req.body?.trxId, 20).toUpperCase();
  let payment: any = null;
  if (trxId) {
    payment = await ShopPayment.findOne({ trxId });
    if (payment && payment.status === "matched" && String(payment.orderId) !== String(o._id)) { res.status(409).json({ error: "That TrxID is already used by another order." }); return; }
    if (!payment) payment = await ShopPayment.create({ source: "staff", method: o.method, amount: o.total, trxId, sender: o.payerNumber, by: u.name });
    if (payment.status !== "unmatched") payment = null;
  }
  await markOrderPaid(o, payment, "staff", u.name);
  await audit(req, "order.mark_paid", o.orderNo, { trxId });
  res.json({ ok: true });
});

// Staff delivers an item by hand (manual products, or when stock ran out).
router.post(`${A}/orders/:id/deliver`, can("orders", "edit"), async (req, res) => {
  const o = await loadOrder(req, res); if (!o) return;
  if (!["paid", "delivered"].includes(o.status)) { res.status(400).json({ error: "Mark the order paid first." }); return; }
  const idx = int(req.body?.item, 0, 50);
  const text = String(req.body?.text ?? "").trim().slice(0, 3000);
  const it = o.items[idx];
  if (!it || !text) { res.status(400).json({ error: "Write what to deliver" }); return; }
  it.manualEnc = encrypt(text);
  it.delivered = true;
  o.markModified("items");
  o.history.push({ status: o.status, by: shopUser(req).name, note: `Delivered ${it.name} by hand` });
  finishIfDelivered(o, shopUser(req).name);
  await o.save();
  await audit(req, "order.deliver", o.orderNo, { item: it.name });
  res.json({ ok: true });
});

router.post(`${A}/orders/:id/auto-deliver`, can("orders", "edit"), async (req, res) => {
  const o = await loadOrder(req, res); if (!o) return;
  await autoDeliver(o, shopUser(req).name);
  res.json({ ok: true, status: o.status });
});

router.post(`${A}/orders/:id/status`, can("orders", "edit"), async (req, res) => {
  const o = await loadOrder(req, res); if (!o) return;
  const to = String(req.body?.status);
  if (!["cancelled", "refunded"].includes(to)) { res.status(400).json({ error: "Unknown status" }); return; }
  if (to === "cancelled" && !OPEN_STATUSES.includes(o.status)) { res.status(400).json({ error: "Only unpaid orders can be cancelled. Use refund for paid ones." }); return; }
  if (to === "refunded" && !["paid", "delivered"].includes(o.status)) { res.status(400).json({ error: "Only paid orders can be refunded." }); return; }
  if (to === "refunded") await ShopCustomer.updateOne({ _id: o.customerId }, { $inc: { totalSpent: -o.total, paidOrders: -1 } });
  o.status = to;
  o.history.push({ status: to, by: shopUser(req).name, note: str(req.body?.note, 300) });
  await o.save();
  await audit(req, `order.${to}`, o.orderNo);
  res.json({ ok: true });
});

router.put(`${A}/orders/:id/note`, can("orders", "edit"), async (req, res) => {
  const o = await loadOrder(req, res); if (!o) return;
  o.staffNote = str(req.body?.note, 2000);
  await o.save();
  res.json({ ok: true });
});

// ── payments (money in) ───────────────────────────────────────────────────
router.get(`${A}/payments`, can("payments", "view"), async (req, res) => {
  const q: any = {};
  if (["matched", "unmatched", "ignored"].includes(String(req.query.status))) q.status = req.query.status;
  const rows = await ShopPayment.find(q).sort({ createdAt: -1 }).limit(200).lean();
  const orders = new Map<string, any>((await ShopOrder.find({ _id: { $in: rows.map((p: any) => p.orderId).filter(Boolean) } }, { orderNo: 1 }).lean()).map((o: any) => [String(o._id), o.orderNo]));
  const s = await getShopSettings();
  res.json({
    smsLastAt: s.smsLastAt,
    rows: rows.map((p: any) => ({
      id: String(p._id), source: p.source, method: p.method, amount: p.amount, trxId: p.trxId, sender: showPhone(p.sender),
      raw: p.raw, status: p.status, matchedBy: p.matchedBy, orderNo: p.orderId ? orders.get(String(p.orderId)) || "" : "", by: p.by, receivedAt: p.receivedAt,
    })),
  });
});
router.post(`${A}/payments`, can("payments", "edit"), async (req, res) => {
  const method = req.body?.method === "nagad" ? "nagad" : "bkash";
  const amount = int(req.body?.amount);
  const trxId = str(req.body?.trxId, 20).toUpperCase();
  if (!amount || !/^[A-Z0-9]{6,14}$/.test(trxId)) { res.status(400).json({ error: "Amount and TrxID are required" }); return; }
  if (await ShopPayment.exists({ trxId })) { res.status(409).json({ error: "This TrxID is already recorded." }); return; }
  const p: any = await ShopPayment.create({ source: "staff", method, amount, trxId, sender: bdPhone(req.body?.sender), by: shopUser(req).name });
  const order = await matchPayment(String(p._id), shopUser(req).name);
  await audit(req, "payment.add", trxId, { amount, orderNo: order?.orderNo });
  res.json({ ok: true, matched: order?.orderNo || null });
});
router.post(`${A}/payments/:id/match`, can("payments", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const p: any = await ShopPayment.findById(req.params.id);
  if (!p || p.status === "matched") { res.status(400).json({ error: "This payment is already matched." }); return; }
  const no = str(req.body?.orderNo, 20).toUpperCase();
  const o: any = await ShopOrder.findOne({ orderNo: no.startsWith("SS-") ? no : `SS-${no}` });
  if (!o) { res.status(404).json({ error: "Order not found" }); return; }
  if (!OPEN_STATUSES.includes(o.status) && o.status !== "cancelled") { res.status(400).json({ error: "That order is already paid." }); return; }
  if (o.status === "cancelled") o.status = "pending";
  p.status = "unmatched";
  await markOrderPaid(o, p, "staff", shopUser(req).name);
  await audit(req, "payment.match", p.trxId, { orderNo: o.orderNo, amount: p.amount, total: o.total });
  res.json({ ok: true });
});
router.post(`${A}/payments/:id/ignore`, can("payments", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  await ShopPayment.updateOne({ _id: req.params.id, status: "unmatched" }, { $set: { status: "ignored", by: shopUser(req).name } });
  await audit(req, "payment.ignore", req.params.id);
  res.json({ ok: true });
});

// ── customers ─────────────────────────────────────────────────────────────
router.get(`${A}/customers`, can("customers", "view"), async (req, res) => {
  const text = str(req.query.q, 60);
  const phone = bdPhone(text);
  const q: any = text ? { $or: [{ name: new RegExp(esc(text), "i") }, { email: new RegExp(esc(text), "i") }, ...(phone ? [{ phone }] : [])] } : {};
  const rows = await ShopCustomer.find(q).sort({ lastOrderAt: -1 }).limit(200).lean();
  res.json(rows.map((c: any) => ({ id: String(c._id), name: c.name, phone: showPhone(c.phone), email: c.email, orders: c.orders, paidOrders: c.paidOrders, totalSpent: c.totalSpent, lastOrderAt: c.lastOrderAt, blocked: c.blocked, notes: c.notes })));
});
router.get(`${A}/customers/:id`, can("customers", "view"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const c: any = await ShopCustomer.findById(req.params.id).lean();
  if (!c) { notFound(res); return; }
  const orders = await ShopOrder.find({ customerId: c._id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ id: String(c._id), name: c.name, phone: showPhone(c.phone), email: c.email, notes: c.notes, blocked: c.blocked, totalSpent: c.totalSpent, orders: orders.map(orderRow) });
});
router.put(`${A}/customers/:id`, can("customers", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const set: any = {};
  if (req.body?.notes !== undefined) set.notes = str(req.body.notes, 2000);
  if (req.body?.blocked !== undefined) set.blocked = !!req.body.blocked;
  if (req.body?.name !== undefined) set.name = str(req.body.name, 80);
  await ShopCustomer.updateOne({ _id: req.params.id }, { $set: set });
  await audit(req, "customer.update", req.params.id, set);
  res.json({ ok: true });
});

// ── staff & roles ─────────────────────────────────────────────────────────
router.get(`${A}/staff`, can("staff", "view"), async (_req, res) => {
  await ensureDefaultRoles();
  const [staff, roles] = await Promise.all([ShopStaff.find().sort({ createdAt: 1 }).lean(), ShopRole.find().sort({ system: -1, createdAt: 1 }).lean()]);
  res.json({
    modules: SHOP_MODULES,
    roles: roles.map((r: any) => ({ id: String(r._id), name: r.name, key: r.key, system: r.system, perms: cleanPerms(r.perms), members: staff.filter((s: any) => String(s.roleId) === String(r._id)).length })),
    staff: staff.map((s: any) => ({ id: String(s._id), name: s.name, username: s.username, roleId: String(s.roleId), isOwner: s.isOwner, active: s.active, lastLoginAt: s.lastLoginAt, viaPortal: !!s.sellerId })),
  });
});

const passOk = (p: string) => p.length >= 8;

router.post(`${A}/staff`, can("staff", "edit"), async (req, res) => {
  const name = str(req.body?.name, 60);
  const username = str(req.body?.username, 40).toLowerCase().replace(/[^a-z0-9._-]/g, "");
  const password = String(req.body?.password ?? "");
  const roleId = req.body?.roleId;
  if (!name || !username) { res.status(400).json({ error: "Name and username are required" }); return; }
  if (!passOk(password)) { res.status(400).json({ error: "Password needs at least 8 characters" }); return; }
  const role: any = isId(roleId) ? await ShopRole.findById(roleId).lean() : null;
  if (!role) { res.status(400).json({ error: "Pick a role" }); return; }
  if (role.key === "owner" && !shopUser(req).isOwner) { res.status(403).json({ error: "Only an owner can add another owner." }); return; }
  if (await ShopStaff.exists({ username })) { res.status(409).json({ error: "That username is taken" }); return; }
  const s: any = await ShopStaff.create({ name, username, passwordHash: await bcrypt.hash(password, 10), roleId: role._id, isOwner: role.key === "owner" && role.system });
  await audit(req, "staff.create", username, { role: role.name });
  res.json({ id: String(s._id) });
});
router.put(`${A}/staff/:id`, can("staff", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const s: any = await ShopStaff.findById(req.params.id);
  if (!s) { notFound(res); return; }
  const me = shopUser(req);
  if (s.isOwner && !me.isOwner) { res.status(403).json({ error: "Only an owner can change an owner." }); return; }
  if (req.body?.name !== undefined) s.name = str(req.body.name, 60) || s.name;
  if (req.body?.active !== undefined) {
    if (String(s._id) === me.id && !req.body.active) { res.status(400).json({ error: "You can't switch yourself off." }); return; }
    s.active = !!req.body.active;
  }
  if (req.body?.roleId !== undefined && isId(req.body.roleId)) {
    const role: any = await ShopRole.findById(req.body.roleId).lean();
    if (!role) { res.status(400).json({ error: "Pick a role" }); return; }
    if (role.key === "owner" && !me.isOwner) { res.status(403).json({ error: "Only an owner can make an owner." }); return; }
    if (s.isOwner && role.key !== "owner" && (await ShopStaff.countDocuments({ isOwner: true, active: true })) <= 1) { res.status(400).json({ error: "The shop needs at least one owner." }); return; }
    s.roleId = role._id;
    s.isOwner = role.key === "owner" && role.system;
  }
  if (req.body?.password) {
    if (!passOk(String(req.body.password))) { res.status(400).json({ error: "Password needs at least 8 characters" }); return; }
    s.passwordHash = await bcrypt.hash(String(req.body.password), 10);
    await ShopSession.deleteMany({ staffId: s._id });
  }
  await s.save();
  if (!s.active) await ShopSession.deleteMany({ staffId: s._id });
  await audit(req, "staff.update", s.username, { fields: Object.keys(req.body || {}).filter((k) => k !== "password").concat(req.body?.password ? ["password"] : []) });
  res.json({ ok: true });
});
router.delete(`${A}/staff/:id`, can("staff", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const s: any = await ShopStaff.findById(req.params.id);
  if (!s) { notFound(res); return; }
  if (String(s._id) === shopUser(req).id) { res.status(400).json({ error: "You can't remove yourself." }); return; }
  if (s.isOwner && !shopUser(req).isOwner) { res.status(403).json({ error: "Only an owner can remove an owner." }); return; }
  await ShopSession.deleteMany({ staffId: s._id });
  await ShopStaff.deleteOne({ _id: s._id });
  await audit(req, "staff.delete", s.username);
  res.json({ ok: true });
});

router.post(`${A}/roles`, can("staff", "edit"), async (req, res) => {
  const name = str(req.body?.name, 40);
  if (!name) { res.status(400).json({ error: "Role name is required" }); return; }
  const r: any = await ShopRole.create({ name, perms: cleanPerms(req.body?.perms) });
  await audit(req, "role.create", name);
  res.json({ id: String(r._id) });
});
router.put(`${A}/roles/:id`, can("staff", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const r: any = await ShopRole.findById(req.params.id);
  if (!r) { notFound(res); return; }
  if (r.key === "owner" && r.system) { res.status(400).json({ error: "Owner always has full access." }); return; }
  if (req.body?.name !== undefined) r.name = str(req.body.name, 40) || r.name;
  if (req.body?.perms) { r.perms = cleanPerms(req.body.perms); r.markModified("perms"); }
  await r.save();
  await audit(req, "role.update", r.name, { perms: r.perms });
  res.json({ ok: true });
});
router.delete(`${A}/roles/:id`, can("staff", "edit"), async (req, res) => {
  if (!isId(req.params.id)) { notFound(res); return; }
  const r: any = await ShopRole.findById(req.params.id);
  if (!r) { notFound(res); return; }
  if (r.system) { res.status(400).json({ error: "Built-in roles can't be deleted." }); return; }
  if (await ShopStaff.exists({ roleId: r._id })) { res.status(400).json({ error: "Move the staff in this role first." }); return; }
  await r.deleteOne();
  await audit(req, "role.delete", r.name);
  res.json({ ok: true });
});

// ── settings ──────────────────────────────────────────────────────────────
function settingsView(s: any, full: boolean) {
  return {
    storeOpen: s.storeOpen, notice: s.notice,
    bkashEnabled: s.bkashEnabled, bkashNumber: s.bkashNumber, bkashType: s.bkashType,
    nagadEnabled: s.nagadEnabled, nagadNumber: s.nagadNumber, nagadType: s.nagadType,
    uniqueAmount: s.uniqueAmount, orderExpiryMinutes: s.orderExpiryMinutes, autoDeliver: s.autoDeliver,
    supportWhatsapp: s.supportWhatsapp, emailReceipts: s.emailReceipts,
    smsPath: full && s.smsToken ? `/api/shop/sms/${s.smsToken}` : "", smsSet: !!s.smsToken, smsLastAt: s.smsLastAt,
    couriers: Object.fromEntries(["steadfast", "pathao", "redx"].map((k) => [k, { enabled: !!s.couriers?.[k]?.enabled, hasKey: !!s.couriers?.[k]?.apiKeyEnc }])),
  };
}
router.get(`${A}/settings`, can("settings", "view"), async (req, res) => {
  res.json(settingsView(await getShopSettings(), shopUser(req).perms.settings === "edit"));
});
router.put(`${A}/settings`, can("settings", "edit"), async (req, res) => {
  const s = await getShopSettings();
  const b = req.body || {};
  const bool = (k: string) => { if (b[k] !== undefined) s[k] = !!b[k]; };
  ["storeOpen", "bkashEnabled", "nagadEnabled", "uniqueAmount", "autoDeliver", "emailReceipts"].forEach(bool);
  if (b.notice !== undefined) s.notice = str(b.notice, 300);
  for (const k of ["bkashNumber", "nagadNumber"]) {
    if (b[k] !== undefined) {
      const p = b[k] ? bdPhone(b[k]) : "";
      if (b[k] && !p) { res.status(400).json({ error: "Write the number as 01XXXXXXXXX" }); return; }
      s[k] = p ? `0${p}` : "";
    }
  }
  for (const k of ["bkashType", "nagadType"]) if (["personal", "agent", "merchant"].includes(b[k])) s[k] = b[k];
  if (b.orderExpiryMinutes !== undefined) s.orderExpiryMinutes = int(b.orderExpiryMinutes, 15, 2880);
  if (b.supportWhatsapp !== undefined) s.supportWhatsapp = b.supportWhatsapp ? (bdPhone(b.supportWhatsapp) ? `880${bdPhone(b.supportWhatsapp)}` : str(b.supportWhatsapp, 20).replace(/\D/g, "")) : "";
  if (b.couriers && typeof b.couriers === "object") {
    for (const k of ["steadfast", "pathao", "redx"]) {
      const c = b.couriers[k];
      if (!c) continue;
      if (c.enabled !== undefined) s.couriers[k].enabled = !!c.enabled;
      if (c.apiKey) s.couriers[k].apiKeyEnc = encrypt(str(c.apiKey, 300));
      if (c.secret) s.couriers[k].secretEnc = encrypt(str(c.secret, 300));
    }
    s.markModified("couriers");
  }
  await s.save();
  await audit(req, "settings.update", "", { fields: Object.keys(b) });
  res.json(settingsView(s, true));
});
router.post(`${A}/settings/sms-token`, can("settings", "edit"), async (req, res) => {
  const s = await getShopSettings();
  s.smsToken = randomToken(20);
  await s.save();
  await audit(req, "settings.sms_token");
  res.json(settingsView(s, true));
});

// ── audit log ─────────────────────────────────────────────────────────────
router.get(`${A}/audit`, can("audit", "view"), async (_req, res) => {
  const rows = await ShopAudit.find().sort({ createdAt: -1 }).limit(300).lean();
  res.json(rows.map((r: any) => ({ id: String(r._id), staffName: r.staffName, action: r.action, target: r.target, meta: r.meta, at: r.createdAt })));
});

export default router;
