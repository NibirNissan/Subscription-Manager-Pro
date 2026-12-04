import mongoose from "mongoose";
import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin, requireSuperPermission, requirePermission } from "../middlewares/requireAuth";
import { PaymentRequest } from "../models/PaymentRequest";
import { Seller } from "../models/Seller";
import { SaasOffer } from "../models/SaasOffer";
import { offerProblem } from "./offers";
import { getPlan, getPlatform, addDaysFrom } from "../lib/platform";

const router: IRouter = Router();

const PLAN_DAYS: Record<string, number> = {
  starter: 30,
  standard: 180,
  yearly: 365,
  custom: 365,
};

const PLAN_PRICES: Record<string, number> = {
  starter: 1200,
  standard: 5400,
  yearly: 6000,
  custom: 10000,
  trial: 0,
};

const VALID_PLANS = ["starter", "standard", "yearly", "custom"];

function serializePR(pr: any) {
  return {
    id: pr._id.toString(),
    sellerId: pr.sellerId?.toString(),
    businessName: pr.businessName,
    planType: pr.planType,
    amount: pr.amount ?? PLAN_PRICES[pr.planType] ?? 0,
    offerId: pr.offerId ? pr.offerId.toString() : null,
    offerTitle: pr.offerTitle || "",
    durationDays: pr.durationDays ?? PLAN_DAYS[pr.planType] ?? null,
    method: pr.method,
    senderNumber: pr.senderNumber,
    trxId: pr.trxId,
    status: pr.status,
    denialReason: pr.denialReason,
    submittedAt: pr.submittedAt?.toISOString(),
    approvedAt: pr.approvedAt ? pr.approvedAt.toISOString() : null,
  };
}

router.post("/payment/submit", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const { method, senderNumber, trxId, offerId } = req.body;
  let { planType } = req.body;

  // Paying for an offer: price, plan and length come from the offer, not the request.
  let offer: any = null;
  if (offerId) {
    offer = mongoose.isValidObjectId(String(offerId)) ? await SaasOffer.findById(String(offerId)).lean() : null;
    const problem = await offerProblem(offer, user.sellerId || user.id);
    if (problem) { res.status(400).json({ error: problem }); return; }
    planType = offer.planType;
  }

  if (!planType || !VALID_PLANS.includes(planType)) {
    res.status(400).json({ error: "Invalid plan type" });
    return;
  }
  if (!method || !["bkash", "nagad"].includes(method)) {
    res.status(400).json({ error: "Method must be bkash or nagad" });
    return;
  }
  if (!senderNumber?.trim()) {
    res.status(400).json({ error: "Sender number is required" });
    return;
  }
  if (!trxId?.trim()) {
    res.status(400).json({ error: "Transaction ID is required" });
    return;
  }

  const dupTrxId = await PaymentRequest.findOne({ trxId: trxId.trim() });
  if (dupTrxId) {
    res.status(400).json({ error: "This Transaction ID has already been submitted. Please check and try again." });
    return;
  }

  const seller = await Seller.findById(user.sellerId || user.id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const existingPending = await PaymentRequest.findOne({
    sellerId: seller._id,
    status: "pending",
  });
  if (existingPending) {
    res.status(400).json({
      error: "You already have a pending payment. Please wait for admin approval.",
      alreadyPending: true,
    });
    return;
  }

  // List prices and lengths are edited on SaaS Network > Platform; the old numbers are the fallback.
  const plan = await getPlan(planType);
  const amount = offer ? offer.price : (plan?.price ?? PLAN_PRICES[planType] ?? 0);

  const pr = await PaymentRequest.create({
    sellerId: seller._id,
    businessName: (seller as any).businessName,
    planType,
    amount,
    offerId: offer ? offer._id : null,
    offerTitle: offer ? offer.title : "",
    durationDays: offer ? offer.durationDays : (plan?.days ?? null),
    method,
    senderNumber: senderNumber.trim(),
    trxId: trxId.trim(),
    status: "pending",
    submittedAt: new Date(),
  });

  await Seller.findByIdAndUpdate(seller._id, {
    paymentStatus: "pending",
    paymentDenialReason: "",
  });

  res.status(201).json(serializePR(pr));
});

router.get("/payment/status", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const sellerId = user.sellerId || user.id;

  const pr = await PaymentRequest.findOne({ sellerId })
    .sort({ submittedAt: -1 });

  if (!pr) {
    res.json({ status: "none" });
    return;
  }

  res.json(serializePR(pr));
});

// Seller: full billing history (all statuses, newest first)
// Super admins see ALL transactions across all sellers
router.get("/billing/history", requireAuth, requirePermission("billing"), async (req, res): Promise<void> => {
  const user = (req as any).currentUser;

  const filter: any = user.isSuperAdmin
    ? {}
    : { sellerId: user.sellerId || user.id };

  const limit = user.isSuperAdmin ? 500 : 100;

  const records = await PaymentRequest.find(filter)
    .sort({ submittedAt: -1 })
    .limit(limit);

  res.json(records.map(serializePR));
});

// Super admin: all transactions across all sellers
router.get("/saas/transactions", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { status, page = "1", limit = "50" } = req.query as Record<string, string>;

  const filter: any = {};
  if (status && ["pending", "approved", "denied"].includes(status)) {
    filter.status = status;
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [records, total] = await Promise.all([
    PaymentRequest.find(filter).sort({ submittedAt: -1 }).skip(skip).limit(limitNum),
    PaymentRequest.countDocuments(filter),
  ]);

  res.json({
    transactions: records.map(serializePR),
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
  });
});

// Super admin: profit overview
router.get("/saas/profit-overview", requireAuth, requireSuperPermission("saas"), async (_req, res): Promise<void> => {
  const now = new Date();

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);

  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

  const [allApproved, thisMonth, thisWeek, lastMonth, pending, denied] = await Promise.all([
    PaymentRequest.aggregate([
      { $match: { status: "approved" } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    PaymentRequest.aggregate([
      { $match: { status: "approved", approvedAt: { $gte: startOfMonth } } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    PaymentRequest.aggregate([
      { $match: { status: "approved", approvedAt: { $gte: startOfWeek } } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    PaymentRequest.aggregate([
      { $match: { status: "approved", approvedAt: { $gte: startOfLastMonth, $lte: endOfLastMonth } } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    PaymentRequest.countDocuments({ status: "pending" }),
    PaymentRequest.countDocuments({ status: "denied" }),
  ]);

  res.json({
    totalRevenue: allApproved[0]?.total ?? 0,
    totalApproved: allApproved[0]?.count ?? 0,
    thisMonthRevenue: thisMonth[0]?.total ?? 0,
    thisMonthCount: thisMonth[0]?.count ?? 0,
    thisWeekRevenue: thisWeek[0]?.total ?? 0,
    thisWeekCount: thisWeek[0]?.count ?? 0,
    lastMonthRevenue: lastMonth[0]?.total ?? 0,
    lastMonthCount: lastMonth[0]?.count ?? 0,
    pendingCount: pending,
    deniedCount: denied,
  });
});

router.get("/saas/payment-requests", requireAuth, requireSuperPermission("saas"), async (_req, res): Promise<void> => {
  const requests = await PaymentRequest.find({ status: "pending" }).sort({ submittedAt: 1 });
  res.json(requests.map(serializePR));
});

router.get("/saas/payment-requests/count", requireAuth, requireSuperPermission("saas"), async (_req, res): Promise<void> => {
  const count = await PaymentRequest.countDocuments({ status: "pending" });
  res.json({ count });
});

router.patch("/saas/payment-requests/:id/approve", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { id } = req.params;

  const pr = await PaymentRequest.findById(id);
  if (!pr) { res.status(404).json({ error: "Payment request not found" }); return; }
  if ((pr as any).status !== "pending") {
    res.status(400).json({ error: "This payment request is no longer pending" });
    return;
  }

  const seller = await Seller.findById((pr as any).sellerId);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const planType = (pr as any).planType as string;
  let days = (pr as any).durationDays || (await getPlan(planType))?.days || PLAN_DAYS[planType] || 30;

  // Referral: on the referred seller's first approved payment, both get free days.
  const platform = await getPlatform();
  const s0: any = seller;
  let referralNote = "";
  if (platform.referral?.enabled && s0.referredBy && !s0.referralRewarded) {
    const referrer: any = await Seller.findById(s0.referredBy);
    if (referrer) {
      const extra = Math.max(0, Number(platform.referral.referrerDays) || 0);
      if (extra > 0) {
        const newEnd = addDaysFrom(referrer.planEndsAt, extra);
        await Seller.updateOne({ _id: referrer._id }, {
          $set: { planEndsAt: newEnd, ...(referrer.planStatus === "trial" ? { trialEndsAt: newEnd } : {}), ...(referrer.planStatus === "expired" ? { planStatus: "active" } : {}) },
        });
      }
      days += Math.max(0, Number(platform.referral.newSellerDays) || 0);
      referralNote = `Referral: ${referrer.businessName || referrer.username} got ${extra} days`;
    }
    await Seller.updateOne({ _id: s0._id }, { $set: { referralRewarded: true } });
  }

  // Smart expiry: if seller has an active plan not yet expired, extend from their
  // existing expiry date. For trial users or expired plans, start fresh from today.
  const now = new Date();
  const existingExpiry: Date | null = (seller as any).planEndsAt ? new Date((seller as any).planEndsAt) : null;
  const isCurrentlyActive =
    (seller as any).planStatus === "active" &&
    existingExpiry !== null &&
    existingExpiry > now;

  const baseDate = isCurrentlyActive ? existingExpiry! : now;
  const planEndsAt = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);

  const wasExtended = isCurrentlyActive;

  await PaymentRequest.findByIdAndUpdate(id, { status: "approved", approvedAt: now });
  if ((pr as any).offerId) await SaasOffer.updateOne({ _id: (pr as any).offerId }, { $inc: { usedCount: 1 } });
  await Seller.findByIdAndUpdate((pr as any).sellerId, {
    planStatus: "active",
    planType,
    planEndsAt,
    paymentStatus: "none",
    paymentDenialReason: "",
  });

  res.json({
    success: true,
    planEndsAt: planEndsAt.toISOString(),
    wasExtended,
    referralNote,
    previousExpiry: existingExpiry ? existingExpiry.toISOString() : null,
  });
});

router.patch("/saas/payment-requests/:id/deny", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { id } = req.params;
  const { reason } = req.body;

  if (!reason?.trim()) {
    res.status(400).json({ error: "Denial reason is required" });
    return;
  }

  const pr = await PaymentRequest.findById(id);
  if (!pr) { res.status(404).json({ error: "Payment request not found" }); return; }
  if ((pr as any).status !== "pending") {
    res.status(400).json({ error: "This payment request is no longer pending" });
    return;
  }

  await PaymentRequest.findByIdAndUpdate(id, {
    status: "denied",
    denialReason: reason.trim(),
  });
  await Seller.findByIdAndUpdate((pr as any).sellerId, {
    paymentStatus: "denied",
    paymentDenialReason: reason.trim(),
  });

  res.json({ success: true });
});

export default router;
