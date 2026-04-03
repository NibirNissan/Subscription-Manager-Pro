import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema({
  sellerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Seller" },
  employeeId: { type: String, default: null },
  employeeName: { type: String, required: true },
  role: { type: String, default: "employee" },
  action: { type: String, required: true },
  details: { type: String, default: "" },
  ip: { type: String, default: "" },
  device: { type: String, default: "Unknown" },
  timestamp: { type: Date, default: Date.now },
});

export const ActivityLog = mongoose.models.ActivityLog || mongoose.model("ActivityLog", activityLogSchema);
