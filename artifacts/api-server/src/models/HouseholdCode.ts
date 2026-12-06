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
  // TV "Update Household" from the portal (TV customers only).
  tvUpdateEnabled: { type: Boolean, default: false },
  tvUpdateMode: { type: String, default: "approval" }, // approval | direct
  tvUpdateMaxPerAccountPerDay: { type: Number, default: 1 },
  tvUpdateCooldownDays: { type: Number, default: 7 },
  tvLoopDays: { type: Number, default: 30 },
  tvLoopUsers: { type: Number, default: 2 },
  // Core phone digits (no 880 / leading 0) that may not request codes.
  blockedPhones: { type: [String], default: [] },
  // Master mailbox set from the admin page (overrides Render env).
  mailboxUser: { type: String, default: "" },
  mailboxPassEnc: { type: String, default: "" }, // encrypted app password
  mailboxLabel: { type: String, default: "Master 1" },
  // More master mailboxes (spread the risk: a locked Gmail only stops its part).
  extraMailboxes: {
    type: [{
      id: String,
      label: String,
      user: String,
      passEnc: String,
      enabled: { type: Boolean, default: true },
      createdAt: { type: Date, default: Date.now },
    }],
    default: [],
  },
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
  tvUpdateEnabled: boolean;
  tvUpdateMode: "approval" | "direct";
  tvUpdateMaxPerAccountPerDay: number;
  tvUpdateCooldownDays: number;
  tvLoopDays: number;
  tvLoopUsers: number;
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
    tvUpdateEnabled: Boolean(doc?.tvUpdateEnabled),
    tvUpdateMode: doc?.tvUpdateMode === "direct" ? "direct" : "approval",
    tvUpdateMaxPerAccountPerDay: doc?.tvUpdateMaxPerAccountPerDay ?? 1,
    tvUpdateCooldownDays: doc?.tvUpdateCooldownDays ?? 7,
    tvLoopDays: doc?.tvLoopDays ?? 30,
    tvLoopUsers: doc?.tvLoopUsers ?? 2,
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

// TV "Update Household" requests and updates, one row each.
// status: pending (waiting for admin) | done (link given / admin confirmed)
//         | rejected | blocked (stopped by a rule) | expired
const tvUpdateSchema = new mongoose.Schema({
  accountEmail: { type: String, index: true },
  product: { type: String, default: "" },
  phone: { type: String, index: true },
  customerName: { type: String, default: "" },
  profileName: { type: String, default: "" },
  status: { type: String, index: true },
  reason: { type: String, default: "" },
  source: { type: String, default: "portal" }, // portal | admin
  // false = Phone/PC household update logged by mistake; never counts for TV rules.
  isTv: { type: Boolean, default: true },
  linkUrl: { type: String, default: "" }, // Netflix "Update household" button (short-lived)
  linkLabel: { type: String, default: "" },
  mailAt: { type: Date },
  decidedAt: { type: Date },
  decidedBy: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true },
});
tvUpdateSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 3600, name: "ttl_180d" });

export const TvHouseholdUpdate =
  mongoose.models.TvHouseholdUpdate ||
  mongoose.model("TvHouseholdUpdate", tvUpdateSchema);

// Which master mailbox a Netflix Gmail forwards into. "auto" rows are learned
// from the mail itself; "manual" rows are set by the admin and win.
const mailboxAccountSchema = new mongoose.Schema({
  account: { type: String, unique: true },
  masterId: { type: String, default: "" },
  source: { type: String, default: "auto" }, // auto | manual
  lastSeenAt: { type: Date },
  updatedAt: { type: Date, default: Date.now },
});

export const MailboxAccount =
  mongoose.models.MailboxAccount ||
  mongoose.model("MailboxAccount", mailboxAccountSchema);
