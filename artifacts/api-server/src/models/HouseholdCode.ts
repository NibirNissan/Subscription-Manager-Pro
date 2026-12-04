import mongoose from "mongoose";

// Settings for the customer-portal "get Netflix code" feature.
// Single document, edited by the super admin from the admin panel.
const settingsSchema = new mongoose.Schema({
  key: { type: String, default: "default", unique: true },
  enabled: { type: Boolean, default: false },
  maxPerHour: { type: Number, default: 3 },
  maxPerDay: { type: Number, default: 10 },
  lookbackMinutes: { type: Number, default: 15 },
  allowTv: { type: Boolean, default: false },
  // Give customers the household mail button link in the portal (off until tested).
  shareHouseholdLinks: { type: Boolean, default: false },
  // Core phone digits (no 880 / leading 0) that may not request codes.
  blockedPhones: { type: [String], default: [] },
  // Master mailbox set from the admin page (overrides Render env).
  mailboxUser: { type: String, default: "" },
  mailboxPassEnc: { type: String, default: "" }, // encrypted app password
  updatedAt: { type: Date, default: Date.now },
});

export const HouseholdCodeSettings =
  mongoose.models.HouseholdCodeSettings ||
  mongoose.model("HouseholdCodeSettings", settingsSchema);

export interface CodeSettingsValue {
  enabled: boolean;
  maxPerHour: number;
  maxPerDay: number;
  lookbackMinutes: number;
  allowTv: boolean;
  shareHouseholdLinks: boolean;
  blockedPhones: string[];
}

export async function getCodeSettings(): Promise<CodeSettingsValue> {
  const doc: any = await HouseholdCodeSettings.findOne({ key: "default" }).lean();
  return {
    enabled: Boolean(doc?.enabled),
    maxPerHour: doc?.maxPerHour ?? 3,
    maxPerDay: doc?.maxPerDay ?? 10,
    lookbackMinutes: doc?.lookbackMinutes ?? 15,
    allowTv: Boolean(doc?.allowTv),
    shareHouseholdLinks: Boolean(doc?.shareHouseholdLinks),
    blockedPhones: Array.isArray(doc?.blockedPhones) ? doc.blockedPhones : [],
  };
}

// One row per code request from the portal, success or not.
const logSchema = new mongoose.Schema({
  phone: { type: String, index: true },
  customerName: { type: String, default: "" },
  product: { type: String, default: "" },
  profileName: { type: String, default: "" },
  accountEmail: { type: String, default: "" },
  ip: { type: String, default: "" },
  kind: { type: String, default: "sign_in" }, // sign_in | household | admin
  result: { type: String, index: true }, // success | link_shared | no_mail | no_code | link_only | limit | blocked | expired | tv | not_found | error | disabled
  code: { type: String, default: "" },
  detail: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true },
});

// Keep 90 days of history.
logSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600, name: "ttl_90d" });

export const HouseholdCodeLog =
  mongoose.models.HouseholdCodeLog ||
  mongoose.model("HouseholdCodeLog", logSchema);
