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

  const [subs, financeRecords] = await Promise.all([
    Sub.find().lean(),
    Finance.find({ isDeleted: { $ne: true } }).sort({ date: -1 }).lean(),
  ]);

  let totalActive = 0;
  let totalExpired = 0;
  let expiringIn3Days = 0;
  const gmailSet = new Set<string>();
  const productCounts: Record<string, { active: number; expired: number }> = {};
  const expiredSubs: any[] = [];

  for (const sub of subs) {
    const s = sub as any;
    const isOneTime = Boolean(s.isOneTime);
    const daysLeft = isOneTime ? 99999 : calcDaysLeft(new Date(s.expiryDate));
    if (s.gmail) gmailSet.add(s.gmail);
    const product = s.product || "Netflix";
    if (!productCounts[product]) productCounts[product] = { active: 0, expired: 0 };
    if (daysLeft <= 0) {
      totalExpired++;
      productCounts[product].expired++;
      expiredSubs.push(s);
    } else {
      totalActive++;
      productCounts[product].active++;
      if (daysLeft <= 3) expiringIn3Days++;
    }
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let collectedMonthlyRevenue = 0;
  const lastPriceByCustomerProduct = new Map<string, number>();
  const lastPriceByCustomer = new Map<string, number>();

  for (const record of financeRecords) {
    const r = record as any;
    const cn: string = r.customerName || "";
    const prod: string = r.product || "";
    const cpKey = `${cn}||${prod}`;

    if (new Date(r.date) >= startOfMonth && r.customerPaymentStatus !== "Unpaid") {
      collectedMonthlyRevenue += r.price || 0;
    }

    if (!lastPriceByCustomerProduct.has(cpKey)) {
      lastPriceByCustomerProduct.set(cpKey, r.price || 0);
    }
    if (!lastPriceByCustomer.has(cn)) {
      lastPriceByCustomer.set(cn, r.price || 0);
    }
  }

  let expectedRevenue = 0;
  for (const s of expiredSubs) {
    const cn: string = s.customerName || "";
    const prod: string = s.product || "";
    const cpKey = `${cn}||${prod}`;

    const lastPrice =
      lastPriceByCustomerProduct.get(cpKey) ??
      lastPriceByCustomer.get(cn) ??
      (s.price || 0);

    expectedRevenue += lastPrice;
  }

  res.json({
    totalActive,
    totalExpired,
    expiringIn3Days,
    totalFamilyAccounts: gmailSet.size,
    expectedRevenue,
    collectedMonthlyRevenue,
    productCounts,
  });
});

export default router;
