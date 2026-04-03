import mongoose from "mongoose";

const featureRequestSchema = new mongoose.Schema(
  {
    sellerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Seller" },
    sellerBusinessName: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    status: { type: String, enum: ["pending", "reviewing", "completed", "rejected"], default: "pending" },
    adminNote: { type: String, default: "" },
    isReadByAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const FeatureRequest =
  mongoose.models.FeatureRequest ||
  mongoose.model("FeatureRequest", featureRequestSchema);
