import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "User" },
  createdAt: { type: Date, default: Date.now },
});

export const Session = mongoose.models.Session || mongoose.model("Session", sessionSchema);
