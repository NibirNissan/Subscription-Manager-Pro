import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { getFinanceRecordModel, getExpenseModel, getPartnerModel, getPartnerPaymentModel, getCustomerModel } from "../lib/tenantDb";

const router: IRouter = Router();

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthLabel(key: string): string {
  const [y, m] = key.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[parseInt(m) - 1]} ${y}`;
}

router.get("/finance", requireAuth, requirePermission("finance"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);
  const Expense = getExpenseModel(db);
  const Partner = getPartnerModel(db);
  const PartnerPayment = getPartnerPaymentModel(db);
  const [records, expenses, partners, allPayments] = await Promise.all([
    FinanceRecord.find({ isDeleted: { $ne: true } }).sort({ date: 1 }),
    Expense.find().sort({ date: 1 }),
    Partner.find().sort({ createdAt: 1 }),
    PartnerPayment.find().sort({ date: 1 }),
  ]);

  // Build a set of active partner IDs so payouts for deleted partners
  // are excluded from the balance calculation — prevents ghost balances
  const activePartnerIds = new Set(partners.map((p: any) => String(p._id)));

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let monthlyRevenue = 0;
  let totalRevenue = 0;
  let monthlyExpenses = 0;
  let totalExpenses = 0;

  const revenueByMonth: Record<string, number> = {};
  const revenueByProduct: Record<string, number> = {};
  const monthlyRevenueByProduct: Record<string, number> = {};

  const last6Months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last6Months.push(getMonthKey(d));
  }
  for (const mk of last6Months) {
    revenueByMonth[mk] = 0;
  }

  // Build 24-month chart window
  const last24Months: string[] = [];
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last24Months.push(getMonthKey(d));
  }
  const revenueByMonth24: Record<string, number> = {};
  for (const mk of last24Months) revenueByMonth24[mk] = 0;

  // Yearly breakdown for YoY cards
  const revenueByYear: Record<string, number> = {};

  let allTimeGrossRevenue = 0;

  const formatted = records.map((r: any) => {
    allTimeGrossRevenue += r.price;
    totalRevenue += r.price;
    if (new Date(r.date) >= startOfMonth) monthlyRevenue += r.price;

    const mk = getMonthKey(new Date(r.date));
    if (mk in revenueByMonth) revenueByMonth[mk] += r.price;
    if (mk in revenueByMonth24) revenueByMonth24[mk] += r.price;

    const yr = String(new Date(r.date).getFullYear());
    revenueByYear[yr] = (revenueByYear[yr] || 0) + r.price;

    const product = r.product || "Netflix";
    revenueByProduct[product] = (revenueByProduct[product] || 0) + r.price;
    if (new Date(r.date) >= startOfMonth) {
      monthlyRevenueByProduct[product] = (monthlyRevenueByProduct[product] || 0) + r.price;
    }

    return {
      id: r._id,
      date: r.date.toISOString(),
      customerName: r.customerName,
      gmail: r.gmail,
      profileName: r.profileName,
      product,
      price: r.price,
      type: r.type,
      isHistorical: (r as any).isHistorical ?? false,
    };
  });

  const monthlyExpensesByCategory: Record<string, number> = {};
  const formattedExpenses = expenses.map((e: any) => {
    totalExpenses += e.amount;
    if (new Date(e.date) >= startOfMonth) {
      monthlyExpenses += e.amount;
      const cat = e.category || "other";
      monthlyExpensesByCategory[cat] = (monthlyExpensesByCategory[cat] || 0) + e.amount;
    }
    return {
      id: e._id,
      description: e.description,
      category: e.category,
      amount: e.amount,
      date: e.date.toISOString(),
    };
  });

  formatted.reverse();
  formattedExpenses.reverse();

  const monthlyRevenueChart = last6Months.map((mk) => ({
    month: getMonthLabel(mk),
    revenue: revenueByMonth[mk],
  }));

  const monthlyRevenueAllTimeChart = last24Months.map((mk) => ({
    month: getMonthLabel(mk),
    revenue: revenueByMonth24[mk],
  }));

  const yearlyRevenueBreakdown = Object.entries(revenueByYear)
    .map(([year, revenue]) => ({ year, revenue: parseFloat(revenue.toFixed(2)) }))
    .sort((a, b) => Number(a.year) - Number(b.year));

  const productRevenueChart = Object.entries(revenueByProduct)
    .map(([product, revenue]) => ({ product, revenue }))
    .sort((a, b) => b.revenue - a.revenue);

  // Net profit ratios — expenses are distributed proportionally across revenue.
  // Partner share is applied to net profit, not gross revenue.
  const allTimeNetRatio = totalRevenue > 0 ? Math.max(0, (totalRevenue - totalExpenses) / totalRevenue) : 0;
  const monthlyNetRatio = monthlyRevenue > 0 ? Math.max(0, (monthlyRevenue - monthlyExpenses) / monthlyRevenue) : 0;

  let partnerGrossThisMonth = 0;
  let partnerGrossAllTime = 0;
  for (const record of records) {
    // Skip settled records and unpaid-customer records — partner share not yet earned
    if ((record as any).partnerShareSettled) continue;
    if ((record as any).customerPaymentStatus === "Unpaid") continue;
    const product = (record as any).product || "Netflix";
    for (const partner of partners) {
      const shares = (partner as any).productShares as Map<string, number>;
      const pct = shares?.get(product) ?? 0;
      if (pct > 0) {
        const grossShare = ((record as any).price * pct) / 100;
        partnerGrossAllTime += grossShare;
        if (new Date((record as any).date) >= startOfMonth) {
          partnerGrossThisMonth += grossShare;
        }
      }
    }
  }

  // Scale gross shares down by net profit ratio → partner earns % of net profit, not gross
  const partnerEarnedAllTime = partnerGrossAllTime * allTimeNetRatio;
  const partnerEarnedThisMonth = partnerGrossThisMonth * monthlyNetRatio;

  // Only count payouts to currently active partners — prevents ghost balances
  // from deleted partners from skewing the balance calculation
  const activePayments = allPayments.filter((p: any) => activePartnerIds.has(String(p.partnerId)));

  const partnerPaidThisMonth = activePayments
    .filter((p: any) => new Date(p.date) >= startOfMonth)
    .reduce((sum: number, p: any) => sum + (p.amount || 0), 0);

  const partnerPaidAllTime = activePayments
    .reduce((sum: number, p: any) => sum + (p.amount || 0), 0);

  const partnerPayoutsThisMonth = Math.max(0, partnerEarnedThisMonth - partnerPaidThisMonth);

  // All-time balance: net-profit-adjusted earned (non-settled) by active partners minus paid.
  // Uses same formula as /payouts-summary so both numbers always match.
  const allTimePartnerBalance = Math.max(0, partnerEarnedAllTime - partnerPaidAllTime);

  res.json({
    records: formatted,
    expenses: formattedExpenses,
    monthlyRevenue,
    totalRevenue,
    allTimeGrossRevenue: parseFloat(allTimeGrossRevenue.toFixed(2)),
    monthlyExpenses,
    totalExpenses,
    monthlyNetProfit: monthlyRevenue - monthlyExpenses,
    totalNetProfit: totalRevenue - totalExpenses,
    monthlyRevenueChart,
    monthlyRevenueAllTimeChart,
    yearlyRevenueBreakdown,
    productRevenueChart,
    monthlyRevenueByProduct,
    monthlyExpensesByCategory,
    partnerPayoutsThisMonth,
    allTimePartnerBalance,
  });
});

// Bulk import historical finance records from CSV (parsed client-side → sent as JSON)
router.post("/finance/import-history", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);
  const Customer = getCustomerModel(db);

  const { records: incoming, settleHistoricalShares = true, settledCutoffDate } = req.body;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    res.status(400).json({ error: "No records provided" });
    return;
  }
  if (incoming.length > 5000) {
    res.status(400).json({ error: "Max 5,000 records per import" });
    return;
  }

  // Cutoff: any record dated before this will have its partner share auto-settled
  const cutoff = settledCutoffDate ? new Date(settledCutoffDate) : new Date();
  cutoff.setHours(23, 59, 59, 999); // include full cutoff day

  const toInsert: any[] = [];
  const errors: string[] = [];

  for (let i = 0; i < incoming.length; i++) {
    const row = incoming[i];
    const rowNum = i + 1;
    const date = row.date ? new Date(row.date) : null;
    if (!date || isNaN(date.getTime())) { errors.push(`Row ${rowNum}: invalid date "${row.date}"`); continue; }

    const price = parseFloat(row.amount ?? row.price ?? "");
    if (isNaN(price) || price < 0) { errors.push(`Row ${rowNum}: invalid amount "${row.amount ?? row.price}"`); continue; }

    const customerName = String(row.customerName || row.customer || row.name || "").trim();
    if (!customerName) { errors.push(`Row ${rowNum}: customerName is required`); continue; }

    const whatsappNumber = String(row.whatsappNumber || row.whatsapp || row.phone || row.mobile || "").trim();
    const facebookId = String(row.facebookId || row.facebook || row.fbid || row.facebooklink || row.fblink || "").trim();

    // Auto-settle partner share for records before the cutoff date
    const autoSettle = settleHistoricalShares && date <= cutoff;

    // CSV can supply payment status via: paymentStatus, paid, customerPaid, payment_status
    const rawPayStatus = String(row.paymentStatus ?? row.paid ?? row.customerPaid ?? row.payment_status ?? "Paid").trim();
    const customerPaymentStatus = rawPayStatus.toLowerCase() === "unpaid" ? "Unpaid" : "Paid";
    // Only auto-settle if customer has actually paid
    const shouldSettle = autoSettle && customerPaymentStatus === "Paid";

    toInsert.push({
      date,
      customerName,
      gmail: String(row.gmail || "").trim(),
      profileName: String(row.profileName || row.profile || "").trim(),
      product: String(row.product || "Netflix").trim(),
      price,
      type: String(row.type || "historical").trim(),
      whatsappNumber,
      facebookId,
      isHistorical: true,
      customerPaymentStatus,
      partnerShareSettled: shouldSettle,
      isDeleted: false,
    });
  }

  if (toInsert.length === 0) {
    res.status(400).json({ error: "No valid records to import", errors });
    return;
  }

  await FinanceRecord.insertMany(toInsert);

  // Auto-create Customer docs for unique WhatsApp numbers not already in the collection
  const uniqueByWhatsapp: Record<string, { name: string; whatsapp: string; facebookId: string; date: Date }> = {};
  for (const row of toInsert) {
    if (!row.whatsappNumber) continue;
    const key = row.whatsappNumber;
    if (!uniqueByWhatsapp[key]) {
      uniqueByWhatsapp[key] = { name: row.customerName, whatsapp: key, facebookId: row.facebookId || "", date: row.date };
    }
  }

  const whatsappNumbers = Object.keys(uniqueByWhatsapp);
  if (whatsappNumbers.length > 0) {
    const existing = await Customer.find({ whatsappNumber: { $in: whatsappNumbers } }).select("whatsappNumber");
    const existingSet = new Set(existing.map((c: any) => c.whatsappNumber));
    const newCustomers = whatsappNumbers
      .filter((n) => !existingSet.has(n))
      .map((n) => ({
        name: uniqueByWhatsapp[n].name,
        whatsappNumber: n,
        facebookId: uniqueByWhatsapp[n].facebookId,
        isHistorical: true,
        source: "historical",
        purchaseCount: 0,
        status: "historical",
        firstSeen: uniqueByWhatsapp[n].date,
        lastSeen: uniqueByWhatsapp[n].date,
      }));
    if (newCustomers.length > 0) {
      await Customer.insertMany(newCustomers);
    }
  }

  res.status(201).json({ imported: toInsert.length, skipped: incoming.length - toInsert.length, errors });
});

router.get("/finance/integrity-check", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);
  const Partner = getPartnerModel(db);
  const PartnerPayment = getPartnerPaymentModel(db);

  const [records, partners, allPayments] = await Promise.all([
    FinanceRecord.find({ isDeleted: { $ne: true } }).sort({ date: -1 }),
    Partner.find().sort({ createdAt: 1 }),
    PartnerPayment.find(),
  ]);

  // Build product → total partner share % map from partner config
  const productSharePctMap: Record<string, { total: number; breakdown: Array<{ partnerName: string; pct: number }> }> = {};
  for (const partner of partners) {
    const shares = (partner as any).productShares as Map<string, number>;
    if (!shares) continue;
    for (const [product, pct] of shares.entries()) {
      if (!pct || pct <= 0) continue;
      if (!productSharePctMap[product]) productSharePctMap[product] = { total: 0, breakdown: [] };
      productSharePctMap[product].total += pct;
      productSharePctMap[product].breakdown.push({ partnerName: (partner as any).name, pct });
    }
  }

  // Product-level warnings: any product where total partner shares exceed 100%
  const productWarnings: Array<{
    product: string;
    totalSharePct: number;
    breakdown: Array<{ partnerName: string; pct: number }>;
    errorType: "over_allocated";
  }> = [];
  for (const [product, info] of Object.entries(productSharePctMap)) {
    if (info.total > 100) {
      productWarnings.push({
        product,
        totalSharePct: info.total,
        breakdown: info.breakdown,
        errorType: "over_allocated",
      });
    }
  }

  // Per-record violations: check each sale individually
  const violations: Array<{
    recordId: string;
    date: string;
    customerName: string;
    product: string;
    revenue: number;
    totalPartnerSharePct: number;
    totalPartnerShareAmt: number;
    adminProfit: number;
    errorTypes: string[];
  }> = [];

  for (const record of records) {
    const product = (record as any).product || "Netflix";
    const revenue = (record as any).price as number;
    const shareInfo = productSharePctMap[product];
    const totalPartnerSharePct = shareInfo?.total ?? 0;
    const totalPartnerShareAmt = parseFloat(((revenue * totalPartnerSharePct) / 100).toFixed(2));
    const adminProfit = parseFloat((revenue - totalPartnerShareAmt).toFixed(2));

    const errorTypes: string[] = [];
    if (totalPartnerSharePct > 100) errorTypes.push("partner_shares_exceed_100");
    if (adminProfit < 0) errorTypes.push("negative_admin_profit");

    if (errorTypes.length > 0) {
      violations.push({
        recordId: String((record as any)._id),
        date: (record as any).date.toISOString(),
        customerName: (record as any).customerName,
        product,
        revenue,
        totalPartnerSharePct,
        totalPartnerShareAmt,
        adminProfit,
        errorTypes,
      });
    }
  }

  // Summary stats — even for clean records, return totals for display
  const summary = records.map((record: any) => {
    const product = record.product || "Netflix";
    const revenue = record.price as number;
    const shareInfo = productSharePctMap[product];
    const totalPartnerSharePct = shareInfo?.total ?? 0;
    const totalPartnerShareAmt = parseFloat(((revenue * totalPartnerSharePct) / 100).toFixed(2));
    const adminProfit = parseFloat((revenue - totalPartnerShareAmt).toFixed(2));
    return { revenue, totalPartnerShareAmt, adminProfit };
  });

  const grandTotalRevenue = parseFloat(summary.reduce((s, r) => s + r.revenue, 0).toFixed(2));
  const grandTotalPartnerShare = parseFloat(summary.reduce((s, r) => s + r.totalPartnerShareAmt, 0).toFixed(2));
  const grandTotalAdminProfit = parseFloat(summary.reduce((s, r) => s + r.adminProfit, 0).toFixed(2));
  const isBalanced = parseFloat((grandTotalPartnerShare + grandTotalAdminProfit).toFixed(2)) === grandTotalRevenue;

  // Balance coherence: verify sum of individual partner balances (same formula as /payouts-summary)
  // Each partner: earned from non-settled, customer-paid records − payments received = balance due
  const activePartnerIds = new Set(partners.map((p: any) => String(p._id)));
  const sumOfIndividualBalances = parseFloat(partners.reduce((total: number, partner: any) => {
    const shares = (partner as any).productShares as Map<string, number>;
    let earnedNonSettled = 0;
    for (const record of records) {
      if ((record as any).partnerShareSettled) continue;
      if ((record as any).customerPaymentStatus === "Unpaid") continue;
      const product = (record as any).product || "Netflix";
      const pct = shares?.get(product) ?? 0;
      if (pct > 0) earnedNonSettled += ((record as any).price * pct) / 100;
    }
    const paid = allPayments
      .filter((p: any) => String(p.partnerId) === String(partner._id))
      .reduce((s: number, p: any) => s + (p.amount || 0), 0);
    return total + Math.max(0, earnedNonSettled - paid);
  }, 0).toFixed(2));

  // Global balance card uses: allEarned(non-settled, customer-paid, active partners) - allPaid(active partners)
  let globalEarned = 0;
  for (const record of records) {
    if ((record as any).partnerShareSettled) continue;
    if ((record as any).customerPaymentStatus === "Unpaid") continue;
    const product = (record as any).product || "Netflix";
    for (const partner of partners) {
      const shares = (partner as any).productShares as Map<string, number>;
      const pct = shares?.get(product) ?? 0;
      if (pct > 0) globalEarned += ((record as any).price * pct) / 100;
    }
  }
  const globalPaid = allPayments
    .filter((p: any) => activePartnerIds.has(String(p.partnerId)))
    .reduce((s: number, p: any) => s + (p.amount || 0), 0);
  const globalBalance = parseFloat(Math.max(0, globalEarned - globalPaid).toFixed(2));
  const balancesCoherent = sumOfIndividualBalances === globalBalance;

  res.json({
    hasIssues: violations.length > 0 || productWarnings.length > 0 || !balancesCoherent,
    totalRecords: records.length,
    totalViolations: violations.length,
    isBalanced,
    grandTotalRevenue,
    grandTotalPartnerShare,
    grandTotalAdminProfit,
    sumOfIndividualBalances,
    globalBalance,
    balancesCoherent,
    productWarnings,
    violations,
  });
});

router.post("/finance/expenses", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Expense = getExpenseModel(db);
  const { description, category, amount, date } = req.body;
  if (!description || amount === undefined || amount === null) {
    res.status(400).json({ error: "Description and amount are required" });
    return;
  }
  const expense = await Expense.create({
    description, category: category || "other", amount, date: date ? new Date(date) : new Date(),
  });

  res.status(201).json({
    id: expense._id, description: (expense as any).description, category: (expense as any).category, amount: (expense as any).amount, date: (expense as any).date.toISOString(),
  });
});

router.delete("/finance/records/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);
  const id = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid record id" }); return; }
  const record = await FinanceRecord.findByIdAndUpdate(id, { $set: { isDeleted: true, deletedAt: new Date() } }, { new: true });
  if (!record) { res.status(404).json({ error: "Finance record not found" }); return; }
  res.json({ message: "Finance record moved to trash" });
});

router.delete("/finance/expenses/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Expense = getExpenseModel(db);
  const id = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid expense id" }); return; }
  const expense = await Expense.findByIdAndDelete(id);
  if (!expense) { res.status(404).json({ error: "Expense not found" }); return; }
  res.json({ message: "Expense deleted successfully" });
});

router.post("/finance/records/bulk-action", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);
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
    await FinanceRecord.updateMany({ _id: { $in: validIds } }, { $set: { isDeleted: true, deletedAt: new Date() } });
    res.json({ affected: validIds.length });
  } else {
    res.status(400).json({ error: "Invalid action" });
  }
});

router.get("/finance/partners/payouts-summary", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const PartnerPayment = getPartnerPaymentModel(db);
  const FinanceRecord = getFinanceRecordModel(db);
  const Expense = getExpenseModel(db);

  const [partners, allPayments, records, expenses] = await Promise.all([
    Partner.find().sort({ createdAt: 1 }),
    PartnerPayment.find().sort({ date: -1 }),
    FinanceRecord.find({ isDeleted: { $ne: true } }),
    Expense.find(),
  ]);

  // Compute net profit ratio: partner share is applied to net profit, not gross revenue
  const totalRevenue = records.reduce((sum: number, r: any) => sum + (r.price || 0), 0);
  const totalExpenses = expenses.reduce((sum: number, e: any) => sum + (e.amount || 0), 0);
  const netRatio = totalRevenue > 0 ? Math.max(0, (totalRevenue - totalExpenses) / totalRevenue) : 0;

  const partnerList = partners.map((partner: any) => {
    const shares = partner.productShares as Map<string, number>;
    let grossEarnedAllTime = 0;   // active (non-settled, customer-paid) partner gross share
    let settledAllTime = 0;       // auto-settled from historical records — already "paid"
    let pendingAllTime = 0;       // customer hasn't paid yet — partner share not yet earned
    for (const record of records) {
      const product = (record as any).product || "Netflix";
      const pct = shares?.get(product) ?? 0;
      if (pct <= 0) continue;
      const share = ((record as any).price * pct) / 100;
      if ((record as any).partnerShareSettled) {
        settledAllTime += share;  // historical auto-settled — NOT added to Balance Due
      } else if ((record as any).customerPaymentStatus === "Unpaid") {
        pendingAllTime += share;  // customer hasn't paid — NOT added to Balance Due
      } else {
        grossEarnedAllTime += share;  // normal records — will be scaled by net ratio
      }
    }
    // Scale earned share down to net profit — partner gets their % of net profit, not gross
    const earnedAllTime = grossEarnedAllTime * netRatio;
    const paidAllTime = allPayments
      .filter((p: any) => String(p.partnerId) === String(partner._id))
      .reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    const balance = Math.max(0, earnedAllTime - paidAllTime);
    return {
      id: partner._id,
      name: partner.name,
      contact: partner.contact,
      productShares: Object.fromEntries(shares || new Map()),
      earnedAllTime,
      settledAllTime,
      pendingAllTime,
      paidAllTime,
      balance,
    };
  });

  const totalDue = partnerList.reduce((s, p) => s + p.balance, 0);
  res.json({ totalDue, partners: partnerList });
});

router.get("/finance/partners/:id/payments", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const PartnerPayment = getPartnerPaymentModel(db);
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const payments = await PartnerPayment.find({ partnerId: new mongoose.Types.ObjectId(id) }).sort({ date: -1 });
  res.json(payments.map((p: any) => ({
    id: p._id,
    amount: p.amount,
    note: p.note,
    method: p.method,
    date: p.date.toISOString(),
    createdAt: p.createdAt.toISOString(),
  })));
});

router.post("/finance/partners/:id/payments", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const PartnerPayment = getPartnerPaymentModel(db);
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const partner = await Partner.findById(id);
  if (!partner) { res.status(404).json({ error: "Partner not found" }); return; }
  const { amount, note, method, date } = req.body;
  if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
    res.status(400).json({ error: "A positive amount is required" }); return;
  }
  const payment = await PartnerPayment.create({
    partnerId: new mongoose.Types.ObjectId(id),
    amount: Number(amount),
    note: note || "",
    method: method || "Cash",
    date: date ? new Date(date) : new Date(),
  });
  res.status(201).json({
    id: (payment as any)._id,
    partnerName: (partner as any).name,
    amount: (payment as any).amount,
    note: (payment as any).note,
    method: (payment as any).method,
    date: (payment as any).date.toISOString(),
    createdAt: (payment as any).createdAt.toISOString(),
  });
});

router.get("/finance/partners", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const partners = await Partner.find().sort({ createdAt: 1 });
  res.json(partners.map((p: any) => ({
    id: p._id,
    name: p.name,
    contact: p.contact,
    productShares: Object.fromEntries(p.productShares || new Map()),
    createdAt: p.createdAt,
  })));
});

router.post("/finance/partners", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const { name, contact, productShares } = req.body;
  if (!name) { res.status(400).json({ error: "Partner name is required" }); return; }
  const partner = await Partner.create({ name, contact: contact || "", productShares: productShares || {} });
  res.status(201).json({
    id: (partner as any)._id,
    name: (partner as any).name,
    contact: (partner as any).contact,
    productShares: Object.fromEntries((partner as any).productShares || new Map()),
    createdAt: (partner as any).createdAt,
  });
});

router.put("/finance/partners/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const { name, contact, productShares } = req.body;
  const partner = await Partner.findByIdAndUpdate(id, { $set: { name, contact, productShares: productShares || {} } }, { new: true });
  if (!partner) { res.status(404).json({ error: "Partner not found" }); return; }
  res.json({
    id: (partner as any)._id,
    name: (partner as any).name,
    contact: (partner as any).contact,
    productShares: Object.fromEntries((partner as any).productShares || new Map()),
    createdAt: (partner as any).createdAt,
  });
});

router.delete("/finance/partners/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const PartnerPayment = getPartnerPaymentModel(db);
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const partner = await Partner.findByIdAndDelete(id);
  if (!partner) { res.status(404).json({ error: "Partner not found" }); return; }

  // Cascade: wipe all payout records for this partner so no ghost balances remain
  const { deletedCount } = await PartnerPayment.deleteMany({ partnerId: new mongoose.Types.ObjectId(id) });

  res.json({ message: "Partner deleted", payoutRecordsRemoved: deletedCount ?? 0 });
});

// Sync Balances: purge orphaned payout records (whose partner no longer exists)
// and return updated balance stats so the UI can refresh immediately.
router.post("/finance/sync-balances", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const PartnerPayment = getPartnerPaymentModel(db);
  const FinanceRecord = getFinanceRecordModel(db);

  const [partners, allPayments, records] = await Promise.all([
    Partner.find(),
    PartnerPayment.find(),
    FinanceRecord.find({ isDeleted: { $ne: true } }),
  ]);

  const activePartnerIds = new Set(partners.map((p: any) => String(p._id)));

  // Find orphaned payments (partnerId references a deleted partner)
  const orphanedIds = allPayments
    .filter((p: any) => !activePartnerIds.has(String(p.partnerId)))
    .map((p: any) => p._id);

  let removedCount = 0;
  if (orphanedIds.length > 0) {
    const result = await PartnerPayment.deleteMany({ _id: { $in: orphanedIds } });
    removedCount = result.deletedCount ?? 0;
  }

  // Recalculate global balance using only active partners
  const activePayments = allPayments.filter((p: any) => activePartnerIds.has(String(p.partnerId)));

  let totalEarned = 0;
  for (const record of records) {
    const product = (record as any).product || "Netflix";
    for (const partner of partners) {
      const shares = (partner as any).productShares as Map<string, number>;
      const pct = shares?.get(product) ?? 0;
      if (pct > 0) totalEarned += ((record as any).price * pct) / 100;
    }
  }

  const totalPaid = activePayments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
  const newBalance = Math.max(0, totalEarned - totalPaid);

  res.json({
    removedCount,
    totalEarned: parseFloat(totalEarned.toFixed(2)),
    totalPaid: parseFloat(totalPaid.toFixed(2)),
    newBalance: parseFloat(newBalance.toFixed(2)),
    activePartners: partners.length,
  });
});

router.get("/finance/partners/:id/report", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Partner = getPartnerModel(db);
  const FinanceRecord = getFinanceRecordModel(db);
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const partner = await Partner.findById(id);
  if (!partner) { res.status(404).json({ error: "Partner not found" }); return; }

  const shares = (partner as any).productShares as Map<string, number>;
  const records = await FinanceRecord.find({ isDeleted: { $ne: true } }).sort({ date: -1 });

  let totalRevenue = 0;
  let totalPartnerShare = 0;
  const transactions: any[] = [];

  for (const r of records) {
    const product = (r as any).product || "Netflix";
    const pct = shares?.get(product) ?? 0;
    if (pct <= 0) continue;
    const revenue = (r as any).price;
    const partnerShare = (revenue * pct) / 100;
    totalRevenue += revenue;
    totalPartnerShare += partnerShare;
    const settled = Boolean((r as any).partnerShareSettled);
    const customerPaymentStatus = (r as any).customerPaymentStatus || "Paid";
    transactions.push({
      id: r._id,
      date: (r as any).date.toISOString(),
      customerName: (r as any).customerName,
      product,
      revenue,
      sharePercent: pct,
      partnerShare,
      partnerShareSettled: settled,
      customerPaymentStatus,
    });
  }

  res.json({
    partner: {
      id: (partner as any)._id,
      name: (partner as any).name,
      contact: (partner as any).contact,
      productShares: Object.fromEntries(shares || new Map()),
    },
    totalRevenue,
    totalPartnerShare,
    transactions,
  });
});

// Retroactive fix: mark partner shares for historical records as settled.
// Only settles records where the customer has actually paid (customerPaymentStatus = "Paid").
// Supports dryRun mode to preview the impact before applying.
router.post("/finance/mark-historical-settled", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);

  const rawCutoff = req.body?.cutoffDate;
  const cutoff = rawCutoff ? new Date(rawCutoff) : new Date("2025-12-31T23:59:59.999Z");
  const dryRun = Boolean(req.body?.dryRun);

  if (isNaN(cutoff.getTime())) {
    res.status(400).json({ error: "Invalid cutoffDate" });
    return;
  }

  // Base filter: historical, before cutoff, not deleted, not already settled
  const baseFilter = { isHistorical: true, date: { $lte: cutoff }, isDeleted: { $ne: true }, partnerShareSettled: { $ne: true } };

  if (dryRun) {
    // Count how many would be settled (customer paid) vs skipped (customer unpaid)
    const [wouldSettle, wouldSkip] = await Promise.all([
      FinanceRecord.countDocuments({ ...baseFilter, customerPaymentStatus: { $ne: "Unpaid" } }),
      FinanceRecord.countDocuments({ ...baseFilter, customerPaymentStatus: "Unpaid" }),
    ]);
    res.json({ dryRun: true, wouldSettle, wouldSkip });
    return;
  }

  // Apply: only settle records where customer has paid
  const result = await FinanceRecord.updateMany(
    { ...baseFilter, customerPaymentStatus: { $ne: "Unpaid" } },
    { $set: { partnerShareSettled: true } }
  );

  // Count skipped (unpaid customer records that were excluded)
  const skipped = await FinanceRecord.countDocuments({ ...baseFilter, customerPaymentStatus: "Unpaid" });

  res.json({
    marked: result.modifiedCount,
    skipped,
    message: `${result.modifiedCount} record(s) settled. ${skipped} skipped (customer payment pending — partner share stays Due).`,
  });
});

// Toggle customerPaymentStatus on a single finance record (Paid ↔ Unpaid)
router.patch("/finance/records/:id/payment-status", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const FinanceRecord = getFinanceRecordModel(db);
  const { id } = req.params;
  const { customerPaymentStatus } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  if (!["Paid", "Unpaid"].includes(customerPaymentStatus)) {
    res.status(400).json({ error: "customerPaymentStatus must be 'Paid' or 'Unpaid'" }); return;
  }

  const record = await FinanceRecord.findOneAndUpdate(
    { _id: id, isDeleted: { $ne: true } },
    { $set: { customerPaymentStatus } },
    { new: true }
  );
  if (!record) { res.status(404).json({ error: "Record not found" }); return; }

  res.json({ id: record._id, customerPaymentStatus: (record as any).customerPaymentStatus });
});

export default router;
