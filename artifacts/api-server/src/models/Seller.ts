import mongoose from "mongoose";

const sellerSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  displayName: { type: String, required: true },
  businessName: { type: String, required: true },
  phone: { type: String, default: "" },
  logoUrl: { type: String, default: "" },
  estimatedCustomers: { type: Number, default: 0 },
  tenantMongoUri: { type: String, required: true },
  isSuperAdmin: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export const Seller = mongoose.models.Seller || mongoose.model("Seller", sellerSchema);
