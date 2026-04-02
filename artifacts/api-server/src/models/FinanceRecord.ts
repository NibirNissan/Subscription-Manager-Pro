import mongoose from "mongoose";

const financeRecordSchema = new mongoose.Schema({
  date: { type: Date, required: true, default: Date.now },
  customerName: { type: String, required: true },
  gmail: { type: String, default: "" },
  profileName: { type: String, default: "" },
  product: { type: String, default: "Netflix" },
  price: { type: Number, required: true },
  type: { type: String, default: "new" },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

export const FinanceRecord = mongoose.models.FinanceRecord || mongoose.model("FinanceRecord", financeRecordSchema);
