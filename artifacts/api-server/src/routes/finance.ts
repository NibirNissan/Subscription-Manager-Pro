import { Router, type IRouter } from "express";
import { db, financeRecordsTable, expensesTable } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.get("/finance", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const records = await db
    .select()
    .from(financeRecordsTable)
    .orderBy(financeRecordsTable.date);

  const expenses = await db
    .select()
    .from(expensesTable)
    .orderBy(expensesTable.date);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let monthlyRevenue = 0;
  let totalRevenue = 0;
  let monthlyExpenses = 0;
  let totalExpenses = 0;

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

  const formattedExpenses = expenses.map((e) => {
    totalExpenses += e.amount;
    const expenseDate = new Date(e.date);
    if (expenseDate >= startOfMonth) {
      monthlyExpenses += e.amount;
    }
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

  res.json({
    records: formatted,
    expenses: formattedExpenses,
    monthlyRevenue,
    totalRevenue,
    monthlyExpenses,
    totalExpenses,
    monthlyNetProfit: monthlyRevenue - monthlyExpenses,
    totalNetProfit: totalRevenue - totalExpenses,
  });
});

router.post("/finance/expenses", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { description, category, amount, date } = req.body;

  if (!description || amount === undefined || amount === null) {
    res.status(400).json({ error: "Description and amount are required" });
    return;
  }

  const [expense] = await db
    .insert(expensesTable)
    .values({
      description,
      category: category || "other",
      amount,
      date: date ? new Date(date) : new Date(),
    })
    .returning();

  res.status(201).json({
    id: expense.id,
    description: expense.description,
    category: expense.category,
    amount: expense.amount,
    date: expense.date.toISOString(),
  });
});

router.delete("/finance/expenses/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid expense id" });
    return;
  }

  const [expense] = await db
    .delete(expensesTable)
    .where(eq(expensesTable.id, id))
    .returning();

  if (!expense) {
    res.status(404).json({ error: "Expense not found" });
    return;
  }

  res.json({ message: "Expense deleted successfully" });
});

export default router;
