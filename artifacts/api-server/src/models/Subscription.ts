import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema({
  product: { type: String, required: true, default: "General" },
  gmail: { type: String, default: "" },
  profileName: { type: String, default: "" },
  deviceName: { type: String, default: "" },
  accountPassword: { type: String, default: "" },
  pin: { type: String, default: "" },
  customerName: { type: String, required: true },
  whatsappNumber: { type: String, default: "" },
  startDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  durationMonths: { type: Number, default: 1 },
  price: { type: Number, default: 0 },
  isOneTime: { type: Boolean, default: false },
  followUpStatus: { type: String, default: "Pending", enum: ["Pending", "Messaged", "Will Renew", "Cancelled"] },
  customerEmail: { type: String, default: "" },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

subscriptionSchema.pre("save", function () {
  this.updatedAt = new Date();
});

export const Subscription = mongoose.models.Subscription || mongoose.model("Subscription", subscriptionSchema);
