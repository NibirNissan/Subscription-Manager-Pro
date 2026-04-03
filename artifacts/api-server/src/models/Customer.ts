import mongoose from "mongoose";

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  whatsappNumber: { type: String, required: true },
  firstSeen: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
  status: { type: String, default: "active" },
  isActive: { type: Boolean, default: true },
  purchaseCount: { type: Number, default: 1 },
  lastProduct: { type: String, default: "" },
  email: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

export const Customer = mongoose.models.Customer || mongoose.model("Customer", customerSchema);
