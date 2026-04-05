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
  deviceType: { type: String, default: "Mobile/PC", enum: ["TV", "Mobile/PC"] },
  accountPassword: { type: String, default: "" },
  pin: { type: String, default: "" },
  customerName: { type: String, required: true },
  whatsappNumber: { type: String, default: "" },
  customerEmail: { type: String, default: "" },
  startDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  durationMonths: { type: Number, default: 1 },
  price: { type: Number, default: 0 },
  isOneTime: { type: Boolean, default: false },
  followUpStatus: { type: String, default: "Pending", enum: ["Pending", "Messaged", "Will Renew", "Cancelled"] },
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
  createdAt: { type: Date, default: Date.now },
});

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
