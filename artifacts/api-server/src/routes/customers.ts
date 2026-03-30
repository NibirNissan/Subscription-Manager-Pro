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
  const customers = await db
    .select()
    .from(customersTable)
    .orderBy(customersTable.firstSeen);

  const subs = await db.select().from(subscriptionsTable);

  const subsByNumber: Record<string, any[]> = {};
  for (const sub of subs) {
    if (!subsByNumber[sub.whatsappNumber]) subsByNumber[sub.whatsappNumber] = [];
    subsByNumber[sub.whatsappNumber].push(sub);
  }

  const result = customers.map((c) => {
    const customerSubs = subsByNumber[c.whatsappNumber] || [];
    let computedStatus = "expired";
    for (const sub of customerSubs) {
      const daysLeft = calcDaysLeft(new Date(sub.expiryDate));
      if (daysLeft > 0) {
        computedStatus = "active";
        break;
      }
    }
    if (customerSubs.length === 0 && !c.isActive) {
      computedStatus = "cancelled";
    }

    return {
      id: c.id,
      name: c.name,
      whatsappNumber: c.whatsappNumber,
      firstSeen: c.firstSeen.toISOString(),
      lastSeen: c.lastSeen?.toISOString() || c.firstSeen.toISOString(),
      status: computedStatus,
      isActive: computedStatus === "active",
    };
  });

  res.json(result);
});

export default router;
