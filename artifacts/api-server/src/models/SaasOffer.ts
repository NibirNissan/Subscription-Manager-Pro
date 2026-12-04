import mongoose from "mongoose";

// A special price for seller plans, made by the super admin on SaaS Network > Offers.
// Sellers see active offers on their Pricing page; a code-only offer is hidden
// until the seller enters its code.
const saasOfferSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: "" },
  // Plan level the seller gets after the payment is approved.
  planType: { type: String, enum: ["starter", "standard", "yearly", "custom"], required: true },
  durationDays: { type: Number, required: true, min: 1 },
  price: { type: Number, required: true, min: 0 },
  originalPrice: { type: Number, default: 0 },
  badge: { type: String, default: "" },
  code: { type: String, default: "" },
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
  maxUses: { type: Number, default: 0 }, // 0 = unlimited
  usedCount: { type: Number, default: 0 },
  newSellersOnly: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export const SaasOffer =
  mongoose.models.SaasOffer ||
  mongoose.model("SaasOffer", saasOfferSchema);
