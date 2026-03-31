import { Router, type IRouter } from "express";
import { db, financeRecordsTable, expensesTable } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthLabel(key: string): string {
  const [y, m] = key.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[parseInt(m) - 1]} ${y}`;
}

router.get("/finance", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const records = await db.select().from(financeRecordsTable).orderBy(financeRecordsTable.date);
  const expenses = await db.select().from(expensesTable).orderBy(expensesTable.date);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let monthlyRevenue = 0;
  let totalRevenue = 0;
  let monthlyExpenses = 0;
  let totalExpenses = 0;

  const revenueByMonth: Record<string, number> = {};
  const revenueByProduct: Record<string, number> = {};

  const last6Months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last6Months.push(getMonthKey(d));
  }
  for (const mk of last6Months) {
    revenueByMonth[mk] = 0;
  }

  const formatted = records.map((r: any) => {
    totalRevenue += r.price;
    if (new Date(r.date) >= startOfMonth) monthlyRevenue += r.price;

    const mk = getMonthKey(new Date(r.date));
    if (mk in revenueByMonth) revenueByMonth[mk] += r.price;

    const product = r.product || "Netflix";
    revenueByProduct[product] = (revenueByProduct[product] || 0) + r.price;

    return {
      id: r.id,
      date: r.date.toISOString(),
      customerName: r.customerName,
      gmail: r.gmail,
      profileName: r.profileName,
      product,
      price: r.price,
      type: r.type,
    };
  });

  const formattedExpenses = expenses.map((e: any) => {
    totalExpenses += e.amount;
    if (new Date(e.date) >= startOfMonth) monthlyExpenses += e.amount;
    return {
      id: e.id,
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

  const productRevenueChart = Object.entries(revenueByProduct)
    .map(([product, revenue]) => ({ product, revenue }))
    .sort((a, b) => b.revenue - a.revenue);

  res.json({
    records: formatted,
    expenses: formattedExpenses,
    monthlyRevenue,
    totalRevenue,
    monthlyExpenses,
    totalExpenses,
    monthlyNetProfit: monthlyRevenue - monthlyExpenses,
    totalNetProfit: totalRevenue - totalExpenses,
    monthlyRevenueChart,
    productRevenueChart,
  });
});

router.post("/finance/expenses", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { description, category, amount, date } = req.body;
  if (!description || amount === undefined || amount === null) {
    res.status(400).json({ error: "Description and amount are required" });
    return;
  }
  const [expense] = await db.insert(expensesTable).values({
    description, category: category || "other", amount, date: date ? new Date(date) : new Date(),
  }).returning();

  res.status(201).json({
    id: expense.id, description: expense.description, category: expense.category, amount: expense.amount, date: expense.date.toISOString(),
  });
});

router.delete("/finance/records/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid record id" }); return; }
  const [record] = await db.delete(financeRecordsTable).where(eq(financeRecordsTable.id, id)).returning();
  if (!record) { res.status(404).json({ error: "Finance record not found" }); return; }
  res.json({ message: "Finance record deleted successfully" });
});

router.delete("/finance/expenses/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid expense id" }); return; }
  const [expense] = await db.delete(expensesTable).where(eq(expensesTable.id, id)).returning();
  if (!expense) { res.status(404).json({ error: "Expense not found" }); return; }
  res.json({ message: "Expense deleted successfully" });
});

export default router;
