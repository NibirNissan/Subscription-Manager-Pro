import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { Customer } from "../models/Customer";
import { Subscription } from "../models/Subscription";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/customers", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const customers = await Customer.find().sort({ lastSeen: 1 });
  const subs = await Subscription.find();

  const subsByNumber: Record<string, any[]> = {};
  for (const sub of subs) {
    if (!subsByNumber[sub.whatsappNumber]) subsByNumber[sub.whatsappNumber] = [];
    subsByNumber[sub.whatsappNumber].push(sub);
  }

  const result = customers.map((c: any) => {
    const customerSubs = subsByNumber[c.whatsappNumber] || [];
    let computedStatus = "expired";
    for (const sub of customerSubs) {
      if (calcDaysLeft(new Date(sub.expiryDate)) > 0) { computedStatus = "active"; break; }
    }
    if (customerSubs.length === 0 && !c.isActive) computedStatus = "cancelled";

    return {
      id: c._id,
      name: c.name,
      whatsappNumber: c.whatsappNumber,
      firstSeen: c.firstSeen.toISOString(),
      lastSeen: c.lastSeen?.toISOString() || c.firstSeen.toISOString(),
      status: computedStatus,
      isActive: computedStatus === "active",
      purchaseCount: c.purchaseCount || 1,
      lastProduct: c.lastProduct || "",
    };
  });

  result.reverse();
  res.json(result);
});

router.delete("/customers/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid customer id" }); return; }
  const customer = await Customer.findByIdAndDelete(id);
  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }
  res.json({ message: "Customer deleted successfully" });
});

export default router;
