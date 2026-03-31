import { Router, type IRouter } from "express";
import { Subscription } from "../models/Subscription";
import { FinanceRecord } from "../models/FinanceRecord";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/dashboard/summary", requireAuth, async (req, res): Promise<void> => {
  const subs = await Subscription.find();

  let totalActive = 0;
  let totalExpired = 0;
  let expiringIn3Days = 0;
  const gmailSet = new Set<string>();
  const productCounts: Record<string, { active: number; expired: number }> = {};

  for (const sub of subs) {
    const daysLeft = calcDaysLeft(new Date(sub.expiryDate));
    if (sub.gmail) gmailSet.add(sub.gmail);
    const product = sub.product || "Netflix";
    if (!productCounts[product]) productCounts[product] = { active: 0, expired: 0 };
    if (daysLeft <= 0) {
      totalExpired++;
      productCounts[product].expired++;
    } else {
      totalActive++;
      productCounts[product].active++;
      if (daysLeft <= 3) expiringIn3Days++;
    }
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const financeRecords = await FinanceRecord.find();

  let monthlyRevenue = 0;
  for (const record of financeRecords) {
    if (new Date(record.date) >= startOfMonth) {
      monthlyRevenue += record.price;
    }
  }

  res.json({
    totalActive,
    totalExpired,
    expiringIn3Days,
    totalFamilyAccounts: gmailSet.size,
    monthlyRevenue,
    productCounts,
  });
});

export default router;
