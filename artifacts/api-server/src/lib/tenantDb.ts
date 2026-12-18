import mongoose from "mongoose";

const connections = new Map<string, mongoose.Connection>();

export async function getTenantConnection(uri: string): Promise<mongoose.Connection> {
  const existing = connections.get(uri);
  if (existing && existing.readyState === 1) return existing;

  const conn = mongoose.createConnection(uri, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });
  await conn.asPromise();
  connections.set(uri, conn);
  return conn;
}

const subscriptionSchema = new mongoose.Schema({
  product: { type: String, required: true, default: "Netflix" },
  gmail: { type: String, default: "" },
  profileName: { type: String, default: "" },
  deviceName: { type: String, default: "" },
  deviceType: { type: String, default: "Mobile/PC", enum: ["TV", "TV+All", "Mobile/PC"] },
  accountPassword: { type: String, default: "" },
  pin: { type: String, default: "" },
  customerName: { type: String, required: true },
  whatsappNumber: { type: String, default: "" },
  customerEmail: { type: String, default: "" },
  startDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  durationMonths: { type: Number, default: 1 },
  price: { type: Number, default: 0 },
  // Customer's own monthly price for portal payments (0 = use the standard price table).
  monthlyPrice: { type: Number, default: 0 },
  isOneTime: { type: Boolean, default: false },
  followUpStatus: { type: String, default: "Pending", enum: ["Pending", "Messaged", "Will Renew", "Cancelled"] },
  // Set when the admin picks this reminder for the WhatsApp bot on their PC; the bot clears it after handling.
  botQueuedAt: { type: Date, default: null },
  isCancelled: { type: Boolean, default: false },
  cancelledAt: { type: Date, default: null },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  whatsappNumber: { type: String, required: true },
  email: { type: String, default: "" },
  facebookId: { type: String, default: "" },
  isHistorical: { type: Boolean, default: false },
  source: { type: String, default: "subscription" },
  firstSeen: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
  status: { type: String, default: "active" },
  isActive: { type: Boolean, default: true },
  purchaseCount: { type: Number, default: 0 },
  lastProduct: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

const financeRecordSchema = new mongoose.Schema({
  date: { type: Date, required: true, default: Date.now },
  customerName: { type: String, required: true },
  gmail: { type: String, default: "" },
  profileName: { type: String, default: "" },
  product: { type: String, default: "Netflix" },
  price: { type: Number, required: true },
  type: { type: String, default: "new" },
  subscriptionId: { type: String, default: "" },
  months: { type: Number, default: 0 },
  customerPaymentId: { type: String, default: "" },
  whatsappNumber: { type: String, default: "" },
  customerEmail: { type: String, default: "" },
  facebookId: { type: String, default: "" },
  isHistorical: { type: Boolean, default: false },
  partnerShareSettled: { type: Boolean, default: false },
  // "Paid" = customer has paid; "Unpaid" = customer owes money (partner share not yet earned)
  customerPaymentStatus: { type: String, default: "Paid", enum: ["Paid", "Unpaid"] },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

const expenseSchema = new mongoose.Schema({
  description: { type: String, required: true },
  category: { type: String, default: "other" },
  amount: { type: Number, required: true },
  date: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
});

const priceListSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  price: { type: Number, required: true },
  details: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

const productSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  description: { type: String, default: "" },
  price: { type: Number, required: true },
  category: { type: String, default: "General" },
  imageUrl: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

// WhatsApp bot work orders made in the portal and run by the bot on the owner's PC.
const botJobSchema = new mongoose.Schema({
  kind: { type: String, required: true, enum: ["queue", "daily", "followup", "preview", "check", "promo"] },
  status: { type: String, default: "queued", enum: ["queued", "running", "done", "failed", "cancelled"] },
  createdBy: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  startedAt: { type: Date, default: null },
  finishedAt: { type: Date, default: null },
  cancelRequested: { type: Boolean, default: false },
  needsQr: { type: Boolean, default: false },
  // What the bot will do: { send: [...], skipped: [...], followups: [...] } (shape set by the bot).
  plan: { type: mongoose.Schema.Types.Mixed, default: null },
  progress: { done: { type: Number, default: 0 }, total: { type: Number, default: 0 }, current: { type: String, default: "" } },
  items: { type: [{ name: String, phone: String, result: String, detail: String, at: Date }], default: [] },
  summary: { type: String, default: "" },
  error: { type: String, default: "" },
  // Promo jobs only: the text (with {name}) and who gets it, picked on the Customers page.
  message: { type: String, default: "" },
  recipients: { type: [{ _id: false, name: String, phone: String }], default: undefined },
});

// What the bot did, one row per customer action (sent, follow-up, reply seen, payment sign, not on WhatsApp...).
const botEventSchema = new mongoose.Schema({
  uid: { type: String, required: true, unique: true }, // set by the bot, so a resend is not counted twice
  at: { type: Date, required: true },
  day: { type: String, required: true, index: true }, // YYYY-MM-DD, Dhaka
  type: { type: String, required: true },
  name: { type: String, default: "" },
  phone: { type: String, default: "" },
  products: { type: [String], default: [] },
  replyKind: { type: String, default: "" },
  detail: { type: String, default: "" },
  jobId: { type: String, default: "" },
});

export function getBotJobModel(conn: mongoose.Connection) {
  return conn.models["BotJob"] || conn.model("BotJob", botJobSchema);
}

export function getBotEventModel(conn: mongoose.Connection) {
  return conn.models["BotEvent"] || conn.model("BotEvent", botEventSchema);
}

export function getSubscriptionModel(conn: mongoose.Connection) {
  return conn.models["Subscription"] || conn.model("Subscription", subscriptionSchema);
}

export function getCustomerModel(conn: mongoose.Connection) {
  return conn.models["Customer"] || conn.model("Customer", customerSchema);
}

export function getFinanceRecordModel(conn: mongoose.Connection) {
  return conn.models["FinanceRecord"] || conn.model("FinanceRecord", financeRecordSchema);
}

export function getExpenseModel(conn: mongoose.Connection) {
  return conn.models["Expense"] || conn.model("Expense", expenseSchema);
}

export function getPriceListModel(conn: mongoose.Connection) {
  return conn.models["PriceList"] || conn.model("PriceList", priceListSchema);
}

export function getProductModel(conn: mongoose.Connection) {
  return conn.models["Product"] || conn.model("Product", productSchema);
}

const accountInventorySchema = new mongoose.Schema({
  product: { type: String, required: true },
  loginEmail: { type: String, required: true },
  password: { type: String, default: "" },
  totalSlots: { type: Number, default: 1, min: 1 },
  notes: { type: String, default: "" },
  isDead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export function getAccountInventoryModel(conn: mongoose.Connection) {
  return conn.models["AccountInventory"] || conn.model("AccountInventory", accountInventorySchema);
}

/** Key used to match a subscription to its shared account: product + login email, case and spaces ignored. */
export function accountKey(product: string | undefined, email: string | undefined): string {
  return `${(product || "").trim().toLowerCase()}::${(email || "").trim().toLowerCase()}`;
}

/**
 * Current account passwords from AccountInventory for the given subscriptions,
 * keyed by accountKey(product, gmail). This is the same password the admin
 * Shared Accounts list shows, so the client portal and admin always agree.
 * Accounts with an empty inventory password are left out (caller falls back
 * to the subscription's own accountPassword).
 */
export async function inventoryPasswordsFor(
  conn: mongoose.Connection,
  subs: Array<{ product?: string; gmail?: string }>,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const emails = [...new Set(subs.map((s) => (s.gmail || "").trim().toLowerCase()).filter(Boolean))];
  if (emails.length === 0) return out;
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const Inv = getAccountInventoryModel(conn);
  const rows = await Inv.find(
    { loginEmail: { $in: emails.map((e) => new RegExp(`^\\s*${escape(e)}\\s*$`, "i")) } },
    { product: 1, loginEmail: 1, password: 1 },
  ).lean();
  for (const r of rows as any[]) {
    if (r.password) out.set(accountKey(r.product, r.loginEmail), r.password);
  }
  return out;
}

const partnerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  contact: { type: String, default: "" },
  productShares: { type: Map, of: Number, default: {} },
  createdAt: { type: Date, default: Date.now },
});

export function getPartnerModel(conn: mongoose.Connection) {
  return conn.models["Partner"] || conn.model("Partner", partnerSchema);
}

const partnerPaymentSchema = new mongoose.Schema({
  partnerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  amount: { type: Number, required: true },
  note: { type: String, default: "" },
  method: { type: String, default: "Cash" },
  date: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
});

export function getPartnerPaymentModel(conn: mongoose.Connection) {
  return conn.models["PartnerPayment"] || conn.model("PartnerPayment", partnerPaymentSchema);
}

const knowledgeBaseSchema = new mongoose.Schema({
  topic: { type: String, required: true },
  question: { type: String, required: true },
  answer: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const supportTicketSchema = new mongoose.Schema({
  customerName: { type: String, required: true },
  phone: { type: String, default: "" },
  product: { type: String, default: "" },
  issue: { type: String, required: true },
  conversationSummary: { type: String, default: "" },
  status: { type: String, default: "open", enum: ["open", "in_progress", "resolved"] },
  createdAt: { type: Date, default: Date.now },
});

export function getKnowledgeBaseModel(conn: mongoose.Connection) {
  return conn.models["KnowledgeBase"] || conn.model("KnowledgeBase", knowledgeBaseSchema);
}

export function getSupportTicketModel(conn: mongoose.Connection) {
  return conn.models["SupportTicket"] || conn.model("SupportTicket", supportTicketSchema);
}

// ---------------------------------------------------------------------------
// Customer portal payments (manual bKash / Nagad send money, admin approves).
// ---------------------------------------------------------------------------
const paymentMethodSchema = new mongoose.Schema({
  type: { type: String, enum: ["bkash", "nagad", "rocket", "upay", "bank", "other"], default: "bkash" },
  number: { type: String, default: "" }, // wallet number, or bank account number / receiver id
  accountType: { type: String, enum: ["personal", "agent", "merchant"], default: "personal" },
  note: { type: String, default: "" },
  // Bank transfer / other method (e.g. Taptap Send, Wise)
  label: { type: String, default: "" },
  bankName: { type: String, default: "" },
  accountName: { type: String, default: "" },
  branch: { type: String, default: "" },
  details: { type: String, default: "" },
}, { _id: false });

const priceRowSchema = new mongoose.Schema({
  product: { type: String, required: true },
  device: { type: String, enum: ["any", "mobile", "tv", "tvall"], default: "any" },
  months: { type: Number, required: true, min: 1 },
  price: { type: Number, required: true, min: 0 },
}, { _id: false });

const paymentSettingsSchema = new mongoose.Schema({
  key: { type: String, default: "main", unique: true },
  enabled: { type: Boolean, default: false },
  methods: { type: [paymentMethodSchema], default: [] },
  instructions: { type: String, default: "" },
  maxMonths: { type: Number, default: 3, min: 1, max: 12 },
  // Portal login needs number + PIN when on.
  pinRequired: { type: Boolean, default: false },
  prices: { type: [priceRowSchema], default: [] },
  updatedAt: { type: Date, default: Date.now },
});

const paymentItemSchema = new mongoose.Schema({
  subscriptionId: { type: String, required: true },
  product: { type: String, default: "" },
  profileName: { type: String, default: "" },
  gmail: { type: String, default: "" },
  isTv: { type: Boolean, default: false },
  months: { type: Number, required: true, min: 1 },
  expectedAmount: { type: Number, default: 0 },
  approvedMonths: { type: Number, default: 0 },
  approvedAmount: { type: Number, default: 0 },
  expiryBefore: { type: Date, default: null },
  expiryAfter: { type: Date, default: null },
}, { _id: false });

const customerPaymentSchema = new mongoose.Schema({
  phone: { type: String, required: true, index: true }, // core digits
  customerName: { type: String, default: "" },
  whatsappNumber: { type: String, default: "" },
  items: { type: [paymentItemSchema], default: [] },
  expectedTotal: { type: Number, default: 0 },
  amountSent: { type: Number, default: 0 },
  method: { type: String, default: "bkash" },
  paidTo: { type: String, default: "" },
  senderNumber: { type: String, default: "" },
  methodLabel: { type: String, default: "" },
  senderName: { type: String, default: "" },
  customerNote: { type: String, default: "" },
  // Receipt / invoice image as a compressed data URL (bank, Taptap Send etc.)
  receipt: { type: String, default: "", select: false },
  hasReceipt: { type: Boolean, default: false },
  trxId: { type: String, required: true, unique: true },
  status: { type: String, enum: ["pending", "processing", "approved", "rejected"], default: "pending", index: true },
  rejectReason: { type: String, default: "" },
  adminNote: { type: String, default: "" },
  approvedTotal: { type: Number, default: 0 },
  reviewedBy: { type: String, default: "" },
  reviewedAt: { type: Date, default: null },
  ip: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true },
});

export function getPaymentSettingsModel(conn: mongoose.Connection) {
  return conn.models["PaymentSettings"] || conn.model("PaymentSettings", paymentSettingsSchema);
}

export function getCustomerPaymentModel(conn: mongoose.Connection) {
  return conn.models["CustomerPayment"] || conn.model("CustomerPayment", customerPaymentSchema);
}

const portalPinSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true }, // core digits
  pinEnc: { type: String, required: true },
  // Wrong-PIN tracking (kept in the database so a server restart does not reset it).
  wrongCount: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null },
  lockCount: { type: Number, default: 0 },
  // After repeated locks the number stays locked until the admin unlocks it or sets a new PIN.
  hardLocked: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export function getPortalPinModel(conn: mongoose.Connection) {
  return conn.models["PortalPin"] || conn.model("PortalPin", portalPinSchema);
}

// ---------------------------------------------------------------------------
// Customer portal login sessions and profiles (main portal only).
// ---------------------------------------------------------------------------
const customerSessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  phone: { type: String, required: true, index: true }, // core digits
  ip: { type: String, default: "" },
  userAgent: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});
customerSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export function getCustomerSessionModel(conn: mongoose.Connection) {
  return conn.models["CustomerSession"] || conn.model("CustomerSession", customerSessionSchema);
}

const customerProfileSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true }, // core digits, the login number
  name: { type: String, default: "" },
  email: { type: String, default: "" },
  altPhone: { type: String, default: "" },
  avatar: { type: String, default: "" },
  // Customer agreed to get offers and reminders on WhatsApp / email.
  consentMarketing: { type: Boolean, default: false },
  consentAt: { type: Date, default: null },
  // Set the first time the customer saves the profile form.
  completedAt: { type: Date, default: null },
  firstLoginAt: { type: Date, default: null },
  lastLoginAt: { type: Date, default: null },
  loginCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export function getCustomerProfileModel(conn: mongoose.Connection) {
  return conn.models["CustomerProfile"] || conn.model("CustomerProfile", customerProfileSchema);
}
