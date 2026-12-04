import { Router, type IRouter } from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import { requireAuth, requireSuperPermission } from "../middlewares/requireAuth";
import { PlatformSettings } from "../models/PlatformSettings";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { PaymentRequest } from "../models/PaymentRequest";
import { getPlatform, clearPlatformCache, PLAN_IDS, addDaysFrom } from "../lib/platform";
import { getTenantConnection, getSubscriptionModel } from "../lib/tenantDb";
import { PUBLIC_APP_URL } from "../lib/mailer";
import { runSellerReminders } from "../lib/sellerReminders";

const router: IRouter = Router();
const SAAS = requireSuperPermission("saas");

const num = (v: any, min: number, max: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

function publicPlans(platform: any) {
  return platform.plans
    .filter((p: any) => p.visible !== false)
    .map((p: any) => ({ id: p.id, name: p.name, tagline: p.tagline, price: p.price, days: p.days, features: p.features || [], badge: p.badge || "", maxEmployees: p.maxEmployees || 0, maxCustomers: p.maxCustomers || 0 }));
}

// ── Public: plans and sign-up rules (front page, Pricing, Register) ─────────
router.get("/public/plans", async (_req, res): Promise<void> => {
  const p = await getPlatform();
  res.set("Cache-Control", "public, max-age=60");
  res.json(publicPlans(p));
});

router.get("/public/registration", async (_req, res): Promise<void> => {
  const p = await getPlatform();
  res.json({
    open: Boolean(p.registration.open),
    inviteOnly: Boolean(p.registration.inviteOnly),
    requireApproval: Boolean(p.registration.requireApproval),
    trialDays: p.registration.trialDays,
    referralEnabled: Boolean(p.referral.enabled),
    newSellerDays: p.referral.newSellerDays,
  });
});

// ── Super admin: SaaS Network > Platform ────────────────────────────────────
router.get("/saas/platform", requireAuth, SAAS, async (_req, res): Promise<void> => {
  const p = await getPlatform(true);
  res.json({
    plans: p.plans, trialLimits: p.trialLimits, registration: p.registration, invites: p.invites,
    reminders: p.reminders, referral: p.referral, announcements: p.announcements,
  });
});

router.patch("/saas/platform", requireAuth, SAAS, async (req, res): Promise<void> => {
  const b = req.body || {};
  const set: any = { updatedAt: new Date() };
  if (Array.isArray(b.plans)) {
    const plans = b.plans.filter((p: any) => PLAN_IDS.includes(p?.id)).map((p: any) => ({
      id: p.id,
      name: String(p.name || "").trim().slice(0, 40) || p.id,
      tagline: String(p.tagline || "").trim().slice(0, 80),
      price: num(p.price, 0, 10_000_000, 0),
      days: num(p.days, 1, 3650, 30),
      features: (Array.isArray(p.features) ? p.features : []).map((f: any) => String(f).trim()).filter(Boolean).slice(0, 20),
      badge: String(p.badge || "").trim().slice(0, 20),
      visible: p.visible !== false,
      maxEmployees: num(p.maxEmployees, 0, 10000, 0),
      maxCustomers: num(p.maxCustomers, 0, 1_000_000, 0),
    }));
    set.plans = plans;
  }
  if (b.trialLimits) set.trialLimits = { maxEmployees: num(b.trialLimits.maxEmployees, 0, 10000, 0), maxCustomers: num(b.trialLimits.maxCustomers, 0, 1_000_000, 0) };
  if (b.registration) set.registration = {
    open: b.registration.open !== false,
    requireApproval: Boolean(b.registration.requireApproval),
    trialDays: num(b.registration.trialDays, 1, 365, 30),
    inviteOnly: Boolean(b.registration.inviteOnly),
  };
  if (b.reminders) {
    const days = (Array.isArray(b.reminders.daysBefore) ? b.reminders.daysBefore : [])
      .map((d: any) => num(d, 1, 60, 0)).filter((d: number) => d > 0);
    set.reminders = { enabled: b.reminders.enabled !== false, daysBefore: [...new Set(days)].sort((x: any, y: any) => y - x).slice(0, 5), graceDays: num(b.reminders.graceDays, 0, 60, 0) };
  }
  if (b.referral) set.referral = {
    enabled: Boolean(b.referral.enabled),
    referrerDays: num(b.referral.referrerDays, 0, 365, 30),
    newSellerDays: num(b.referral.newSellerDays, 0, 365, 7),
  };
  await PlatformSettings.updateOne({ key: "main" }, { $set: set }, { upsert: true });
  clearPlatformCache();
  const p = await getPlatform(true);
  res.json({ plans: p.plans, trialLimits: p.trialLimits, registration: p.registration, invites: p.invites, reminders: p.reminders, referral: p.referral, announcements: p.announcements });
});

// Send due plan reminders now instead of waiting for the hourly check.
router.post("/saas/platform/reminders/run", requireAuth, SAAS, async (_req, res): Promise<void> => {
  if (!process.env.RESEND_API_KEY) { res.status(400).json({ error: "Email is not set up on the server (RESEND_API_KEY)." }); return; }
  res.json(await runSellerReminders());
});

// Invite codes
router.post("/saas/platform/invites", requireAuth, SAAS, async (req, res): Promise<void> => {
  const p = await getPlatform(true);
  let code = String(req.body?.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (!code) code = "INV-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  if (p.invites.some((i: any) => i.code === code)) { res.status(400).json({ error: "This code already exists" }); return; }
  const invite = { code, note: String(req.body?.note || "").slice(0, 80), maxUses: num(req.body?.maxUses, 0, 100000, 1), usedCount: 0, createdAt: new Date() };
  await PlatformSettings.updateOne({ key: "main" }, { $push: { invites: invite } }, { upsert: true });
  clearPlatformCache();
  res.status(201).json({ ...invite, link: `${PUBLIC_APP_URL}/register?invite=${encodeURIComponent(code)}` });
});

router.delete("/saas/platform/invites/:code", requireAuth, SAAS, async (req, res): Promise<void> => {
  await PlatformSettings.updateOne({ key: "main" }, { $pull: { invites: { code: String(req.params.code) } } });
  clearPlatformCache();
  res.json({ success: true });
});

// Announcements
function cleanAnnouncement(b: any) {
  const title = String(b?.title || "").trim().slice(0, 80);
  const message = String(b?.message || "").trim().slice(0, 500);
  const level = ["info", "success", "warning"].includes(b?.level) ? b.level : "info";
  const endsAt = b?.endsAt ? new Date(b.endsAt) : null;
  return { title, message, level, active: b?.active !== false, endsAt: endsAt && !isNaN(endsAt.getTime()) ? endsAt : null };
}

router.post("/saas/platform/announcements", requireAuth, SAAS, async (req, res): Promise<void> => {
  const a = cleanAnnouncement(req.body);
  if (!a.message) { res.status(400).json({ error: "Message is required" }); return; }
  const doc = { id: crypto.randomBytes(6).toString("hex"), ...a, createdAt: new Date() };
  await PlatformSettings.updateOne({ key: "main" }, { $push: { announcements: { $each: [doc], $position: 0 } } }, { upsert: true });
  clearPlatformCache();
  res.status(201).json(doc);
});

router.patch("/saas/platform/announcements/:id", requireAuth, SAAS, async (req, res): Promise<void> => {
  const p = await getPlatform(true);
  const cur = p.announcements.find((x: any) => x.id === req.params.id);
  if (!cur) { res.status(404).json({ error: "Not found" }); return; }
  const a = cleanAnnouncement({ ...cur, ...req.body });
  await PlatformSettings.updateOne({ key: "main", "announcements.id": req.params.id }, {
    $set: { "announcements.$.title": a.title, "announcements.$.message": a.message, "announcements.$.level": a.level, "announcements.$.active": a.active, "announcements.$.endsAt": a.endsAt },
  });
  clearPlatformCache();
  res.json({ ...cur, ...a });
});

router.delete("/saas/platform/announcements/:id", requireAuth, SAAS, async (req, res): Promise<void> => {
  await PlatformSettings.updateOne({ key: "main" }, { $pull: { announcements: { id: String(req.params.id) } } });
  clearPlatformCache();
  res.json({ success: true });
});

// Sellers (and their staff) see live announcements as a banner.
router.get("/announcements", requireAuth, async (_req, res): Promise<void> => {
  const p = await getPlatform();
  const now = Date.now();
  res.json(p.announcements
    .filter((a: any) => a.active && (!a.endsAt || new Date(a.endsAt).getTime() > now))
    .map((a: any) => ({ id: a.id, title: a.title, message: a.message, level: a.level })));
});

// ── Seller profile (SaaS Network > seller row) ──────────────────────────────
router.get("/saas/sellers/:id/profile", requireAuth, SAAS, async (req, res): Promise<void> => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) { res.status(400).json({ error: "Invalid seller" }); return; }
  const s: any = await Seller.findById(id).lean();
  if (!s) { res.status(404).json({ error: "Seller not found" }); return; }
  const [employees, payments, referredCount, referrer] = await Promise.all([
    Employee.countDocuments({ sellerId: id }),
    PaymentRequest.find({ sellerId: id }).sort({ submittedAt: -1 }).limit(50).lean(),
    Seller.countDocuments({ referredBy: id }),
    s.referredBy ? Seller.findById(s.referredBy).select("businessName username").lean() : null,
  ]);
  // Customer count lives in the seller's own database; give up after 5 s.
  let activeSubscriptions: number | null = null;
  try {
    activeSubscriptions = await Promise.race([
      (async () => {
        const conn = await getTenantConnection(s.tenantMongoUri);
        return getSubscriptionModel(conn).countDocuments({ isDeleted: { $ne: true }, isCancelled: { $ne: true } });
      })(),
      new Promise<null>((r) => setTimeout(() => r(null), 5000)),
    ]);
  } catch { activeSubscriptions = null; }
  const paid = payments.filter((p: any) => p.status === "approved");
  res.json({
    id, username: s.username, businessName: s.businessName, displayName: s.displayName, email: s.email || "", phone: s.phone || "",
    planType: s.planType, planStatus: s.planStatus, planEndsAt: s.planEndsAt ? new Date(s.planEndsAt).toISOString() : null,
    createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
    lastLoginAt: s.lastLoginAt ? new Date(s.lastLoginAt).toISOString() : null,
    approvalStatus: s.approvalStatus || "approved", suspended: Boolean(s.suspended), adminNote: s.adminNote || "",
    employees, activeSubscriptions, estimatedCustomers: s.estimatedCustomers || 0,
    totalPaid: paid.reduce((t: number, p: any) => t + (p.amount || 0), 0),
    referredCount, referredBy: referrer ? (referrer as any).businessName || (referrer as any).username : null,
    payments: payments.map((p: any) => ({
      id: p._id.toString(), planType: p.planType, offerTitle: p.offerTitle || "", amount: p.amount || 0, method: p.method,
      status: p.status, trxId: p.trxId, submittedAt: p.submittedAt ? new Date(p.submittedAt).toISOString() : null,
    })),
  });
});

router.patch("/saas/sellers/:id/note", requireAuth, SAAS, async (req, res): Promise<void> => {
  const note = String(req.body?.note || "").slice(0, 2000);
  await Seller.updateOne({ _id: String(req.params.id) }, { $set: { adminNote: note } });
  res.json({ adminNote: note });
});

// Give free days (or take them back with a negative number).
router.post("/saas/sellers/:id/add-days", requireAuth, SAAS, async (req, res): Promise<void> => {
  const days = num(req.body?.days, -365, 3650, 0);
  if (!days) { res.status(400).json({ error: "Enter a number of days" }); return; }
  const s: any = await Seller.findById(String(req.params.id));
  if (!s) { res.status(404).json({ error: "Seller not found" }); return; }
  const planEndsAt = days > 0 ? addDaysFrom(s.planEndsAt, days) : new Date((s.planEndsAt ? new Date(s.planEndsAt).getTime() : Date.now()) + days * 86400000);
  const set: any = { planEndsAt };
  if (s.planStatus === "trial") set.trialEndsAt = planEndsAt;
  if (s.planStatus === "expired" && planEndsAt.getTime() > Date.now()) set.planStatus = s.planType === "trial" ? "trial" : "active";
  await Seller.updateOne({ _id: s._id }, { $set: set });
  res.json({ planEndsAt: planEndsAt.toISOString(), planStatus: set.planStatus || s.planStatus });
});

router.patch("/saas/sellers/:id/approval", requireAuth, SAAS, async (req, res): Promise<void> => {
  const status = req.body?.status;
  if (!["approved", "rejected"].includes(status)) { res.status(400).json({ error: "Invalid status" }); return; }
  const s: any = await Seller.findById(String(req.params.id));
  if (!s) { res.status(404).json({ error: "Seller not found" }); return; }
  const set: any = { approvalStatus: status };
  // The trial starts when the account is approved, not when it registered.
  if (status === "approved" && s.approvalStatus === "pending" && s.planStatus === "trial") {
    const p = await getPlatform();
    const ends = new Date(Date.now() + (Number(p.registration.trialDays) || 30) * 86400000);
    set.trialEndsAt = ends; set.planEndsAt = ends;
  }
  await Seller.updateOne({ _id: s._id }, { $set: set });
  res.json({ approvalStatus: status });
});

// ── Referral (seller's own Settings page) ───────────────────────────────────
router.get("/sellers/referral", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  if (user.role !== "admin") { res.status(403).json({ error: "Admins only" }); return; }
  const p = await getPlatform();
  const s: any = await Seller.findById(user.sellerId);
  if (!s) { res.status(404).json({ error: "Seller not found" }); return; }
  if (!s.referralCode) {
    for (let i = 0; i < 5 && !s.referralCode; i++) {
      const code = crypto.randomBytes(3).toString("hex").toUpperCase();
      if (!(await Seller.exists({ referralCode: code }))) {
        s.referralCode = code;
        await Seller.updateOne({ _id: s._id }, { $set: { referralCode: code } });
      }
    }
  }
  const [referred, rewarded] = await Promise.all([
    Seller.countDocuments({ referredBy: s._id }),
    Seller.countDocuments({ referredBy: s._id, referralRewarded: true }),
  ]);
  res.json({
    enabled: Boolean(p.referral.enabled), code: s.referralCode,
    link: `${PUBLIC_APP_URL}/register?ref=${s.referralCode}`,
    referred, rewarded, referrerDays: p.referral.referrerDays, newSellerDays: p.referral.newSellerDays,
  });
});

// ── Reports (SaaS Network > Reports) ────────────────────────────────────────
router.get("/saas/reports", requireAuth, SAAS, async (_req, res): Promise<void> => {
  const sellers: any[] = await Seller.find({ isSuperAdmin: { $ne: true } }).select("createdAt planStatus planType planEndsAt approvalStatus referredBy").lean();
  const approved: any[] = await PaymentRequest.find({ status: "approved" }).select("sellerId amount approvedAt submittedAt").sort({ approvedAt: 1 }).lean();
  const now = new Date();
  const months: { key: string; label: string; start: Date; end: Date }[] = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    months.push({ key: `${start.getFullYear()}-${start.getMonth() + 1}`, label: start.toLocaleString("en-US", { month: "short", year: "2-digit" }), start, end });
  }
  const firstPaid = new Map<string, number>();
  for (const p of approved) {
    const k = String(p.sellerId); const t = new Date(p.approvedAt || p.submittedAt).getTime();
    if (!firstPaid.has(k) || t < firstPaid.get(k)!) firstPaid.set(k, t);
  }
  const rows = months.map((m) => {
    const inMonth = (d: any) => d && new Date(d) >= m.start && new Date(d) < m.end;
    const pays = approved.filter((p) => inMonth(p.approvedAt || p.submittedAt));
    const firstTime = pays.filter((p) => firstPaid.get(String(p.sellerId)) === new Date(p.approvedAt || p.submittedAt).getTime());
    return {
      month: m.label,
      revenue: pays.reduce((t, p) => t + (p.amount || 0), 0),
      payments: pays.length,
      newSellers: sellers.filter((s) => inMonth(s.createdAt)).length,
      firstPayments: firstTime.length,
      renewals: pays.length - firstTime.length,
      // Plans that ended this month and have not been renewed since.
      churned: sellers.filter((s) => s.planType !== "trial" && inMonth(s.planEndsAt) && new Date(s.planEndsAt) < now).length,
    };
  });
  const isLive = (s: any) => s.planEndsAt && new Date(s.planEndsAt) > now;
  res.json({
    months: rows,
    totals: {
      sellers: sellers.length,
      paying: sellers.filter((s) => s.planType !== "trial" && isLive(s)).length,
      trial: sellers.filter((s) => s.planType === "trial" && isLive(s)).length,
      expired: sellers.filter((s) => !isLive(s)).length,
      pendingApproval: sellers.filter((s) => s.approvalStatus === "pending").length,
      referred: sellers.filter((s) => s.referredBy).length,
      revenueAllTime: approved.reduce((t, p) => t + (p.amount || 0), 0),
    },
  });
});

export default router;
