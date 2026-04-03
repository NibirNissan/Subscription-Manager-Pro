import mongoose from "mongoose";

const employeeSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  displayName: { type: String, required: true },
  sellerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Seller" },
  permissions: { type: [String], default: [] },
  isViewOnly: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export const Employee = mongoose.models.Employee || mongoose.model("Employee", employeeSchema);
