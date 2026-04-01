import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { getSubscriptionModel } from "../lib/tenantDb";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/customers", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const subs = await Sub.find().sort({ createdAt: -1 });

  const customerMap: Record<string, {
    id: string;
    name: string;
    whatsappNumber: string;
    firstSeen: Date;
    lastSeen: Date;
    status: string;
    purchaseCount: number;
    lastProduct: string;
  }> = {};

  for (const sub of subs) {
    const key = sub.whatsappNumber;
    const isActive = calcDaysLeft(new Date(sub.expiryDate)) > 0;

    if (!customerMap[key]) {
      customerMap[key] = {
        id: (sub as any)._id.toString(),
        name: sub.customerName,
        whatsappNumber: sub.whatsappNumber,
        firstSeen: new Date(sub.startDate),
        lastSeen: new Date(sub.startDate),
        status: isActive ? "active" : "expired",
        purchaseCount: 1,
        lastProduct: sub.product,
      };
    } else {
      const existing = customerMap[key];
      existing.purchaseCount += 1;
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

  const result = Object.values(customerMap).map((c) => ({
    id: c.id,
    name: c.name,
    whatsappNumber: c.whatsappNumber,
    firstSeen: c.firstSeen.toISOString(),
    lastSeen: c.lastSeen.toISOString(),
    status: c.status,
    isActive: c.status === "active",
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
  const sub = await Sub.findByIdAndDelete(id);
  if (!sub) { res.status(404).json({ error: "Customer not found" }); return; }
  res.json({ message: "Customer deleted successfully" });
});

export default router;
