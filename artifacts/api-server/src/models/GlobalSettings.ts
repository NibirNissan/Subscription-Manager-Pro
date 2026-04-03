import mongoose from "mongoose";

const globalSettingsSchema = new mongoose.Schema({
  bkashNumber: { type: String, default: "" },
  nagadNumber: { type: String, default: "" },
  updatedAt: { type: Date, default: Date.now },
});

export const GlobalSettings =
  mongoose.models.GlobalSettings ||
  mongoose.model("GlobalSettings", globalSettingsSchema);
