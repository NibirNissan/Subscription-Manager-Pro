import mongoose from "mongoose";

// One document (key "main") holding the SaaS platform rules the super admin
// edits on SaaS Network: plan prices, registration, reminders, referral,
// announcements. Defaults live in lib/platform.ts.
const planSchema = new mongoose.Schema({
  id: { type: String, required: true }, // starter | standard | yearly | custom
  name: String,
  tagline: String,
  price: Number,
  days: Number,
  features: [String],
  badge: String,
  visible: { type: Boolean, default: true },
  maxEmployees: { type: Number, default: 0 }, // 0 = no limit
  maxCustomers: { type: Number, default: 0 },
}, { _id: false });

const inviteSchema = new mongoose.Schema({
  code: String,
  note: String,
  maxUses: { type: Number, default: 0 },
  usedCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const announcementSchema = new mongoose.Schema({
  id: String,
  title: String,
  message: String,
  level: { type: String, default: "info" }, // info | success | warning
  active: { type: Boolean, default: true },
  endsAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const platformSettingsSchema = new mongoose.Schema({
  key: { type: String, default: "main", unique: true },
  plans: { type: [planSchema], default: undefined },
  trialLimits: { maxEmployees: { type: Number, default: 0 }, maxCustomers: { type: Number, default: 0 } },
  registration: {
    open: { type: Boolean, default: true },
    requireApproval: { type: Boolean, default: false },
    trialDays: { type: Number, default: 30 },
    inviteOnly: { type: Boolean, default: false },
  },
  invites: { type: [inviteSchema], default: [] },
  reminders: {
    enabled: { type: Boolean, default: true },
    daysBefore: { type: [Number], default: [7, 3, 1] },
    graceDays: { type: Number, default: 0 },
  },
  referral: {
    enabled: { type: Boolean, default: false },
    referrerDays: { type: Number, default: 30 },
    newSellerDays: { type: Number, default: 7 },
  },
  announcements: { type: [announcementSchema], default: [] },
  updatedAt: { type: Date, default: Date.now },
});

export const PlatformSettings =
  mongoose.models.PlatformSettings ||
  mongoose.model("PlatformSettings", platformSettingsSchema);
