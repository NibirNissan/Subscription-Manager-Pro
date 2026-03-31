import { Router, type IRouter } from "express";
import { db, customersTable, subscriptionsTable } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/customers", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const customers = await db.select().from(customersTable).orderBy(customersTable.lastSeen);
  const subs = await db.select().from(subscriptionsTable);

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
      id: c.id,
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
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid customer id" }); return; }
  const [customer] = await db.delete(customersTable).where(eq(customersTable.id, id)).returning();
  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }
  res.json({ message: "Customer deleted successfully" });
});

export default router;
