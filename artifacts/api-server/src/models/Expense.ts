import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema({
  description: { type: String, required: true },
  category: { type: String, default: "other" },
  amount: { type: Number, required: true },
  date: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
});

export const Expense = mongoose.models.Expense || mongoose.model("Expense", expenseSchema);
