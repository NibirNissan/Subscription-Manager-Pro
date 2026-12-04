import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin, requireSuperPermission, requirePermission } from "../middlewares/requireAuth";
import { FeatureRequest } from "../models/FeatureRequest";
import { Seller } from "../models/Seller";

const router: IRouter = Router();

async function requireEnterprisePlan(req: any, res: any, next: any): Promise<void> {
  const user = req.currentUser;
  if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
  if (user.isSuperAdmin) { next(); return; }

  const seller = await Seller.findById(user.sellerId || user.id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const planType: string = (seller as any).planType || "trial";
  if (planType !== "yearly" && planType !== "custom") {
    res.status(403).json({
      error: "Feature Requests are available on Enterprise and Custom plans only.",
      requiresEnterprise: true,
    });
    return;
  }
  next();
}

router.post("/feature-requests", requireAuth, requirePermission("feature_requests"), requireEnterprisePlan, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const { title, description, priority } = req.body;

  if (!title?.trim()) {
    res.status(400).json({ error: "Feature title is required" });
    return;
  }

  const VALID_PRIORITIES = ["low", "medium", "high"];
  const resolvedPriority = VALID_PRIORITIES.includes(priority) ? priority : "medium";

  const seller = await Seller.findById(user.sellerId || user.id);
  const businessName = (seller as any)?.businessName || (seller as any)?.displayName || "Unknown";

  const fr = await FeatureRequest.create({
    sellerId: user.sellerId || user.id,
    sellerBusinessName: businessName,
    title: title.trim(),
    description: (description || "").trim(),
    priority: resolvedPriority,
    status: "pending",
    isReadByAdmin: false,
  });

  res.status(201).json(serializeFR(fr));
});

router.get("/feature-requests", requireAuth, requirePermission("feature_requests"), requireEnterprisePlan, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const sellerId = user.sellerId || user.id;

  const requests = await FeatureRequest.find({ sellerId })
    .sort({ createdAt: -1 });

  res.json(requests.map(serializeFR));
});

router.get("/saas/feature-requests/unread-count", requireAuth, requireSuperPermission("feature_requests"), async (_req, res): Promise<void> => {
  const count = await FeatureRequest.countDocuments({ isReadByAdmin: false });
  res.json({ count });
});

router.get("/saas/feature-requests", requireAuth, requireSuperPermission("feature_requests"), async (req, res): Promise<void> => {
  const requests = await FeatureRequest.find()
    .sort({ createdAt: -1 });

  await FeatureRequest.updateMany({ isReadByAdmin: false }, { isReadByAdmin: true });

  res.json(requests.map(serializeFR));
});

router.patch("/saas/feature-requests/:id", requireAuth, requireSuperPermission("feature_requests"), async (req, res): Promise<void> => {
  const { id } = req.params;
  const { status, adminNote } = req.body;

  const VALID_STATUSES = ["pending", "reviewing", "completed", "rejected"];
  const updates: Record<string, any> = {};
  if (status !== undefined && VALID_STATUSES.includes(status)) updates.status = status;
  if (adminNote !== undefined) updates.adminNote = adminNote;

  const fr = await FeatureRequest.findByIdAndUpdate(id, updates, { new: true });
  if (!fr) { res.status(404).json({ error: "Feature request not found" }); return; }

  res.json(serializeFR(fr));
});

function serializeFR(fr: any) {
  return {
    id: fr._id.toString(),
    sellerId: fr.sellerId?.toString(),
    sellerBusinessName: fr.sellerBusinessName,
    title: fr.title,
    description: fr.description,
    priority: fr.priority,
    status: fr.status,
    adminNote: fr.adminNote,
    isReadByAdmin: fr.isReadByAdmin,
    createdAt: fr.createdAt?.toISOString(),
    updatedAt: fr.updatedAt?.toISOString(),
  };
}

export default router;
