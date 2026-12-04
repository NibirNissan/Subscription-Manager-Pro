import mongoose from "mongoose";

const paymentRequestSchema = new mongoose.Schema({
  sellerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Seller" },
  businessName: { type: String, required: true },
  planType: { type: String, required: true },
  amount: { type: Number, default: 0 },
  method: { type: String, enum: ["bkash", "nagad"], required: true },
  senderNumber: { type: String, required: true },
  trxId: { type: String, required: true, unique: true },
  status: { type: String, enum: ["pending", "approved", "denied"], default: "pending" },
  denialReason: { type: String, default: "" },
  submittedAt: { type: Date, default: Date.now },
  approvedAt: { type: Date, default: null },
  // Set when the seller paid for a SaaS offer instead of a list-price plan.
  offerId: { type: mongoose.Schema.Types.ObjectId, ref: "SaasOffer", default: null },
  offerTitle: { type: String, default: "" },
  durationDays: { type: Number, default: null },
});

export const PaymentRequest =
  mongoose.models.PaymentRequest ||
  mongoose.model("PaymentRequest", paymentRequestSchema);
