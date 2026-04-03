import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { getSubscriptionModel, getCustomerModel } from "../lib/tenantDb";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/customers", requireAuth, requirePermission("customers"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const CustomerModel = getCustomerModel(db);

  const [subs, historicalCustomers] = await Promise.all([
    Sub.find({ isDeleted: { $ne: true } }).sort({ createdAt: -1 }),
    CustomerModel.find({ isHistorical: true }),
  ]);

  const customerMap: Record<string, {
    id: string;
    name: string;
    whatsappNumber: string;
    email: string;
    facebookId: string;
    firstSeen: Date;
    lastSeen: Date;
    status: string;
    isHistorical: boolean;
    purchaseCount: number;
    lastProduct: string;
  }> = {};

  for (const sub of subs) {
    const key = sub.whatsappNumber;
    const isActive = calcDaysLeft(new Date(sub.expiryDate)) > 0;
    const subEmail = (sub as any).customerEmail || "";

    if (!customerMap[key]) {
      customerMap[key] = {
        id: (sub as any)._id.toString(),
        name: sub.customerName,
        whatsappNumber: sub.whatsappNumber,
        email: subEmail,
        facebookId: "",
        firstSeen: new Date(sub.startDate),
        lastSeen: new Date(sub.startDate),
        status: isActive ? "active" : "expired",
        isHistorical: false,
        purchaseCount: 1,
        lastProduct: sub.product,
      };
    } else {
      const existing = customerMap[key];
      existing.purchaseCount += 1;
      if (subEmail && !existing.email) existing.email = subEmail;
      if (new Date(sub.startDate) < existing.firstSeen) {
        existing.firstSeen = new Date(sub.startDate);
      }
      if (new Date(sub.startDate) > existing.lastSeen) {
        existing.lastSeen = new Date(sub.startDate);
        existing.lastProduct = sub.product;
      }
      if (isActive) {
        existing.status = "active";
      }
    }
  }

  // Merge in historical-only customers (not already in the map from subscriptions)
  for (const hc of historicalCustomers) {
    const key = (hc as any).whatsappNumber;
    if (!key || customerMap[key]) continue;
    customerMap[key] = {
      id: (hc as any)._id.toString(),
      name: (hc as any).name,
      whatsappNumber: key,
      email: "",
      facebookId: (hc as any).facebookId || "",
      firstSeen: new Date((hc as any).firstSeen || (hc as any).createdAt),
      lastSeen: new Date((hc as any).lastSeen || (hc as any).createdAt),
      status: "historical",
      isHistorical: true,
      purchaseCount: 0,
      lastProduct: "",
    };
  }

  const result = Object.values(customerMap).map((c) => ({
    id: c.id,
    name: c.name,
    whatsappNumber: c.whatsappNumber,
    email: c.email,
    facebookId: c.facebookId,
    firstSeen: c.firstSeen.toISOString(),
    lastSeen: c.lastSeen.toISOString(),
    status: c.status,
    isActive: c.status === "active",
    isHistorical: c.isHistorical,
    purchaseCount: c.purchaseCount,
    lastProduct: c.lastProduct,
  }));

  result.sort((a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime());

  res.json(result);
});

router.delete("/customers/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const id = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid customer id" }); return; }
  const sub = await Sub.findByIdAndUpdate(id, { $set: { isDeleted: true, deletedAt: new Date() } }, { new: true });
  if (!sub) { res.status(404).json({ error: "Customer not found" }); return; }
  res.json({ message: "Customer moved to trash" });
});

router.post("/customers/bulk-action", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const { action, ids } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: "ids required" });
    return;
  }

  const validIds = ids
    .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
    .map((id: string) => new mongoose.Types.ObjectId(id));

  if (validIds.length === 0) {
    res.status(400).json({ error: "No valid ids" });
    return;
  }

  if (action === "delete") {
    await Sub.updateMany({ _id: { $in: validIds } }, { $set: { isDeleted: true, deletedAt: new Date() } });
    res.json({ affected: validIds.length });
  } else {
    res.status(400).json({ error: "Invalid action" });
  }
});

export default router;
