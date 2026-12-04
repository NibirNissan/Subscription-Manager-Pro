import { Router, type IRouter, type Request } from "express";
import mongoose from "mongoose";
import { requireAuth, requireSuperPermission } from "../middlewares/requireAuth";
import { SaasOffer } from "../models/SaasOffer";
import { PaymentRequest } from "../models/PaymentRequest";

const router: IRouter = Router();

const PLAN_TYPES = ["starter", "standard", "yearly", "custom"];

export function serializeOffer(o: any, forAdmin = false) {
  const base = {
    id: o._id.toString(),
    title: o.title,
    description: o.description || "",
    planType: o.planType,
    durationDays: o.durationDays,
    price: o.price,
    originalPrice: o.originalPrice || 0,
    badge: o.badge || "",
    endsAt: o.endsAt ? new Date(o.endsAt).toISOString() : null,
    newSellersOnly: Boolean(o.newSellersOnly),
  };
  if (!forAdmin) return base;
  return {
    ...base,
    code: o.code || "",
    startsAt: o.startsAt ? new Date(o.startsAt).toISOString() : null,
    isActive: Boolean(o.isActive),
    maxUses: o.maxUses || 0,
    usedCount: o.usedCount || 0,
    createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : null,
  };
}

/** Why this offer can't be used right now, or null when it can. */
export async function offerProblem(o: any, sellerId?: string): Promise<string | null> {
  if (!o || !o.isActive) return "This offer is not available.";
  const now = Date.now();
  if (o.startsAt && new Date(o.startsAt).getTime() > now) return "This offer has not started yet.";
  if (o.endsAt && new Date(o.endsAt).getTime() < now) return "This offer has ended.";
  if (o.maxUses > 0 && (o.usedCount || 0) >= o.maxUses) return "This offer has been fully used.";
  if (o.newSellersOnly && sellerId) {
    const paidBefore = await PaymentRequest.exists({ sellerId, status: "approved" });
    if (paidBefore) return "This offer is for new sellers only.";
  }
  return null;
}

function parseBody(req: Request): { data?: any; error?: string } {
  const b = req.body || {};
  const title = String(b.title || "").trim();
  if (!title) return { error: "Title is required" };
  if (!PLAN_TYPES.includes(b.planType)) return { error: "Choose a plan" };
  const durationDays = Math.round(Number(b.durationDays));
  if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) return { error: "Duration must be 1 to 3650 days" };
  const price = Number(b.price);
  if (!Number.isFinite(price) || price < 0) return { error: "Price must be 0 or more" };
  const originalPrice = Number(b.originalPrice || 0);
  if (!Number.isFinite(originalPrice) || originalPrice < 0) return { error: "Original price must be 0 or more" };
  const maxUses = Math.max(0, Math.round(Number(b.maxUses || 0)) || 0);
  const code = String(b.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const toDate = (v: any) => (v ? new Date(v) : null);
  const startsAt = toDate(b.startsAt);
  const endsAt = toDate(b.endsAt);
  if ((startsAt && isNaN(startsAt.getTime())) || (endsAt && isNaN(endsAt.getTime()))) return { error: "Invalid date" };
  if (startsAt && endsAt && endsAt <= startsAt) return { error: "End date must be after the start date" };
  return {
    data: {
      title, description: String(b.description || "").trim().slice(0, 500), planType: b.planType, durationDays, price, originalPrice,
      badge: String(b.badge || "").trim().slice(0, 30), code, startsAt, endsAt,
      isActive: b.isActive !== false, maxUses, newSellersOnly: Boolean(b.newSellersOnly),
    },
  };
}

async function codeTaken(code: string, exceptId?: string) {
  if (!code) return false;
  const q: any = { code };
  if (exceptId) q._id = { $ne: exceptId };
  return Boolean(await SaasOffer.exists(q));
}

// ── Super admin (SaaS Network > Offers) ─────────────────────────────────────
router.get("/saas/offers", requireAuth, requireSuperPermission("saas"), async (_req, res): Promise<void> => {
  const offers = await SaasOffer.find().sort({ createdAt: -1 }).lean();
  res.json(offers.map((o) => serializeOffer(o, true)));
});

router.post("/saas/offers", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { data, error } = parseBody(req);
  if (error) { res.status(400).json({ error }); return; }
  if (await codeTaken(data.code)) { res.status(400).json({ error: "Another offer already uses this code" }); return; }
  const o = await SaasOffer.create(data);
  res.status(201).json(serializeOffer(o, true));
});

router.patch("/saas/offers/:id", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) { res.status(400).json({ error: "Invalid offer" }); return; }
  // Quick on/off switch without sending the whole offer.
  if (Object.keys(req.body || {}).length === 1 && typeof req.body.isActive === "boolean") {
    const o = await SaasOffer.findByIdAndUpdate(id, { $set: { isActive: req.body.isActive } }, { new: true });
    if (!o) { res.status(404).json({ error: "Offer not found" }); return; }
    res.json(serializeOffer(o, true));
    return;
  }
  const { data, error } = parseBody(req);
  if (error) { res.status(400).json({ error }); return; }
  if (await codeTaken(data.code, id)) { res.status(400).json({ error: "Another offer already uses this code" }); return; }
  const o = await SaasOffer.findByIdAndUpdate(id, { $set: data }, { new: true });
  if (!o) { res.status(404).json({ error: "Offer not found" }); return; }
  res.json(serializeOffer(o, true));
});

router.delete("/saas/offers/:id", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) { res.status(400).json({ error: "Invalid offer" }); return; }
  await SaasOffer.findByIdAndDelete(id);
  res.json({ success: true });
});

// ── Sellers (Pricing and Payment pages) ─────────────────────────────────────
router.get("/offers", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const offers = await SaasOffer.find({ isActive: true, code: "" }).sort({ price: 1 }).lean();
  const out = [];
  for (const o of offers) {
    if (!(await offerProblem(o, user.sellerId))) out.push(serializeOffer(o));
  }
  res.json(out);
});

router.get("/offers/code/:code", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const code = String(req.params.code || "").trim().toUpperCase();
  const o = code ? await SaasOffer.findOne({ code }).lean() : null;
  if (!o) { res.status(404).json({ error: "No offer with this code" }); return; }
  const problem = await offerProblem(o, user.sellerId);
  if (problem) { res.status(400).json({ error: problem }); return; }
  res.json(serializeOffer(o));
});

router.get("/offers/:id", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) { res.status(404).json({ error: "Offer not found" }); return; }
  const o = await SaasOffer.findById(id).lean();
  const problem = await offerProblem(o, user.sellerId);
  if (problem) { res.status(400).json({ error: problem }); return; }
  res.json(serializeOffer(o));
});

export default router;
