import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { getSubscriptionModel, getFinanceRecordModel } from "../lib/tenantDb";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/dashboard/summary", requireAuth, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const Finance = getFinanceRecordModel(db);

  const subs = await Sub.find();

  let totalActive = 0;
  let totalExpired = 0;
  let expiringIn3Days = 0;
  const gmailSet = new Set<string>();
  const productCounts: Record<string, { active: number; expired: number }> = {};

  for (const sub of subs) {
    const daysLeft = calcDaysLeft(new Date((sub as any).expiryDate));
    if ((sub as any).gmail) gmailSet.add((sub as any).gmail);
    const product = (sub as any).product || "Netflix";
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
  const financeRecords = await Finance.find();

  let monthlyRevenue = 0;
  let collectedMonthlyRevenue = 0;
  for (const record of financeRecords) {
    if (new Date((record as any).date) >= startOfMonth) {
      monthlyRevenue += (record as any).price;
      if ((record as any).customerPaymentStatus !== "Unpaid") {
        collectedMonthlyRevenue += (record as any).price;
      }
    }
  }

  res.json({
    totalActive,
    totalExpired,
    expiringIn3Days,
    totalFamilyAccounts: gmailSet.size,
    monthlyRevenue,
    collectedMonthlyRevenue,
    productCounts,
  });
});

export default router;
