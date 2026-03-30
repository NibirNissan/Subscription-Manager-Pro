import { Router, type IRouter } from "express";
import { db, financeRecordsTable } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { gte } from "drizzle-orm";

const router: IRouter = Router();

router.get("/finance", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const records = await db
    .select()
    .from(financeRecordsTable)
    .orderBy(financeRecordsTable.date);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let monthlyRevenue = 0;
  let totalRevenue = 0;

  const formatted = records.map((r) => {
    totalRevenue += r.price;
    const recordDate = new Date(r.date);
    if (recordDate >= startOfMonth) {
      monthlyRevenue += r.price;
    }
    return {
      id: r.id,
      date: r.date.toISOString(),
      customerName: r.customerName,
      gmail: r.gmail,
      profileName: r.profileName,
      price: r.price,
      type: r.type,
    };
  });

  formatted.reverse();

  res.json({
    records: formatted,
    monthlyRevenue,
    totalRevenue,
  });
});

export default router;
