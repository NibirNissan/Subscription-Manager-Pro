import mongoose from "mongoose";

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ["shared", "individual", "direct"], default: "individual" },
  slotCount: { type: Number, default: 1, min: 1, max: 100 },
  fields: { type: [String], default: [] },
  order: { type: Number, default: 0 },
}, { _id: true });

const sellerSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  email: { type: String, default: "" },
  displayName: { type: String, required: true },
  businessName: { type: String, required: true },
  phone: { type: String, default: "" },
  logoUrl: { type: String, default: "" },
  estimatedCustomers: { type: Number, default: 0 },
  tenantMongoUri: { type: String, required: true },
  isSuperAdmin: { type: Boolean, default: false },
  otpCode: { type: String, default: "" },
  otpExpiry: { type: Date, default: null },
  otpUsed: { type: Boolean, default: false },
  categories: { type: [categorySchema], default: [] },
  geminiApiKey: { type: String, default: "" },
  publicBrandName: { type: String, default: "" },
  brandSlug: { type: String, default: "", sparse: true },
  portalTheme: { type: String, default: "indigo" }, // customer portal colour theme
  adminTheme: { type: String, default: "indigo" }, // admin panel colour theme (super admin's also used on public pages)
  suspended: { type: Boolean, default: false },
  planStatus: { type: String, enum: ["trial", "active", "expired"], default: "trial" },
  planType: { type: String, enum: ["trial", "starter", "standard", "yearly", "custom"], default: "trial" },
  trialEndsAt: { type: Date, default: null },
  planEndsAt: { type: Date, default: null },
  paymentStatus: { type: String, enum: ["none", "pending", "denied"], default: "none" },
  paymentDenialReason: { type: String, default: "" },
  autoInvoiceEnabled: { type: Boolean, default: false },
  primaryCurrency: { type: String, default: "BDT" },
  secondaryCurrency: { type: String, default: "USD" },
  exchangeRate: { type: Number, default: 120 },
  createdAt: { type: Date, default: Date.now },
});

export const Seller = mongoose.models.Seller || mongoose.model("Seller", sellerSchema);
