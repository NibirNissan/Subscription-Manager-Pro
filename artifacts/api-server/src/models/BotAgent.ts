import mongoose from "mongoose";

// The WhatsApp bot on a seller's PC. Master DB, one per seller.
// The bot authenticates with a token made in the portal; only its sha256 hash is stored.
const botAgentSchema = new mongoose.Schema({
  sellerId: { type: String, required: true, unique: true },
  tokenHash: { type: String, default: "", index: true },
  tokenCreatedAt: { type: Date, default: null },
  lastSeen: { type: Date, default: null },
  // ready = WhatsApp Web logged in, qr = needs a QR scan, closed = WhatsApp not open right now, unknown
  waState: { type: String, default: "unknown" },
  waCheckedAt: { type: Date, default: null },
  busy: { type: Boolean, default: false },
  version: { type: String, default: "" },
  // Sending pace set by the owner on the WhatsApp Bot page; the bot reads it with every job.
  gapMin: { type: Number, default: 30 },
  gapMax: { type: Number, default: 90 },
  dailyCap: { type: Number, default: 40 },
});

export const BotAgent = mongoose.models.BotAgent || mongoose.model("BotAgent", botAgentSchema);
