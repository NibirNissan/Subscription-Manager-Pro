import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  userType: { type: String, required: true, default: "seller" },
  createdAt: { type: Date, default: Date.now },
});

export const Session = mongoose.models.Session || mongoose.model("Session", sessionSchema);
