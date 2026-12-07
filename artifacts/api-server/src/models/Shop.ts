import mongoose from "mongoose";

// ---------------------------------------------------------------------------
// The Subspot shop (/shop). A separate store with its own CMS at /shop/admin.
// Every collection is prefixed shop_ so it never mixes with the portal data.
// Money is whole taka (BDT has no paisa in bKash/Nagad payments).
// ---------------------------------------------------------------------------

const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

// Plain `any` documents: keeps the type checker fast with mongoose's schema inference.
function model(name: string, schema: any, collection: string): mongoose.Model<any> {
  return (mongoose.models[name] as mongoose.Model<any>) || (mongoose.model as any)(name, schema, collection);
}

// Modules a role can see or edit. Keep in sync with subspot-pro src/shop/admin/modules.ts
export const SHOP_MODULES = [
  "dashboard",
  "orders",
  "payments",
  "products",
  "keys",
  "customers",
  "staff",
  "settings",
  "audit",
] as const;
export type ShopModule = (typeof SHOP_MODULES)[number];
export type ShopAccess = "none" | "view" | "edit";

// ── Catalogue ──────────────────────────────────────────────────────────────
const categorySchema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, trim: true },
  sort: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true });
export const ShopCategory = model("ShopCategory", categorySchema, "shop_categories");

const planSchema = new Schema({
  label: { type: String, required: true, trim: true },   // "1 month"
  months: { type: Number, default: 1 },
  price: { type: Number, required: true, min: 0 },      // taka
  comparePrice: { type: Number, default: 0 },           // struck-through price, 0 = none
  active: { type: Boolean, default: true },
});

const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, trim: true },
  categoryId: { type: ObjectId, ref: "ShopCategory", default: null },
  tagline: { type: String, default: "" },
  description: { type: String, default: "" },
  accent: { type: String, default: "#c50337" },
  badge: { type: String, default: "" },
  imageUrl: { type: String, default: "" },
  status: { type: String, enum: ["draft", "active", "hidden"], default: "draft" },
  sort: { type: Number, default: 0 },
  // auto = take a key/account from the pool when paid; manual = staff sends it.
  delivery: { type: String, enum: ["auto", "manual"], default: "manual" },
  // Shown to the buyer with the delivered item (how to log in, rules, etc.).
  instructions: { type: String, default: "" },
  plans: { type: [planSchema], default: [] },
  salesCount: { type: Number, default: 0 },
}, { timestamps: true });
export const ShopProduct = model("ShopProduct", productSchema, "shop_products");

// One deliverable item: a licence key, or an account login. Secret is encrypted.
const keySchema = new Schema({
  productId: { type: ObjectId, ref: "ShopProduct", required: true, index: true },
  planId: { type: String, default: "" },           // "" = any plan of the product
  label: { type: String, default: "" },            // safe preview for staff, e.g. account email
  secretEnc: { type: String, required: true },
  status: { type: String, enum: ["free", "sold", "void"], default: "free", index: true },
  orderId: { type: ObjectId, ref: "ShopOrder", default: null },
  soldAt: { type: Date, default: null },
  addedBy: { type: String, default: "" },
}, { timestamps: true });
export const ShopKey = model("ShopKey", keySchema, "shop_keys");

// ── Customers & orders ────────────────────────────────────────────────────
const customerSchema = new Schema({
  phone: { type: String, required: true, unique: true }, // core digits, no 880/0
  name: { type: String, default: "" },
  email: { type: String, default: "" },
  orders: { type: Number, default: 0 },
  paidOrders: { type: Number, default: 0 },
  totalSpent: { type: Number, default: 0 },
  lastOrderAt: { type: Date, default: null },
  notes: { type: String, default: "" },
  blocked: { type: Boolean, default: false },
}, { timestamps: true });
export const ShopCustomer = model("ShopCustomer", customerSchema, "shop_customers");

const orderItemSchema = new Schema({
  productId: { type: ObjectId, ref: "ShopProduct" },
  planId: String,
  name: String,
  planLabel: String,
  months: Number,
  unitPrice: Number,
  qty: { type: Number, default: 1 },
  // Delivered goods: key ids from the pool, or text typed by staff (encrypted).
  keyIds: { type: [ObjectId], default: [] },
  manualEnc: { type: String, default: "" },
  delivered: { type: Boolean, default: false },
}, { _id: false });

const historySchema = new Schema({
  at: { type: Date, default: Date.now },
  status: String,
  by: String,
  note: String,
}, { _id: false });

export const ORDER_STATUSES = ["pending", "review", "paid", "delivered", "cancelled", "refunded"] as const;

const orderSchema = new Schema({
  orderNo: { type: String, required: true, unique: true },
  token: { type: String, required: true, index: true }, // secret for the buyer's order page
  customerId: { type: ObjectId, ref: "ShopCustomer" },
  phone: { type: String, required: true, index: true },
  name: { type: String, default: "" },
  email: { type: String, default: "" },
  items: { type: [orderItemSchema], default: [] },
  subtotal: { type: Number, default: 0 },
  // Few taka added so this order's amount is unique among open orders (auto-match).
  adjust: { type: Number, default: 0 },
  total: { type: Number, required: true },
  method: { type: String, enum: ["bkash", "nagad"], required: true },
  // pending = waiting for money, review = buyer sent TrxID but no SMS match yet,
  // paid = money confirmed, delivered = goods out.
  status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
  trxId: { type: String, default: "" },
  payerNumber: { type: String, default: "" },
  paymentId: { type: ObjectId, ref: "ShopPayment", default: null },
  paidAt: { type: Date, default: null },
  deliveredAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  history: { type: [historySchema], default: [] },
  utm: { type: Schema.Types.Mixed, default: {} },
  ip: { type: String, default: "" },
  staffNote: { type: String, default: "" },
}, { timestamps: true });
orderSchema.index({ status: 1, total: 1 });
export const ShopOrder = model("ShopOrder", orderSchema, "shop_orders");

// Money that came in: from the SMS forwarder, a buyer's TrxID, or staff.
const paymentSchema = new Schema({
  source: { type: String, enum: ["sms", "buyer", "staff"], required: true },
  method: { type: String, enum: ["bkash", "nagad"], required: true },
  amount: { type: Number, required: true },
  trxId: { type: String, default: "" },
  sender: { type: String, default: "" },   // core digits of the payer number
  raw: { type: String, default: "" },      // the SMS text
  receivedAt: { type: Date, default: Date.now },
  status: { type: String, enum: ["matched", "unmatched", "ignored"], default: "unmatched", index: true },
  orderId: { type: ObjectId, ref: "ShopOrder", default: null },
  matchedBy: { type: String, default: "" }, // trxid | sender_amount | unique_amount | staff
  by: { type: String, default: "" },
}, { timestamps: true });
paymentSchema.index({ trxId: 1 }, { unique: true, partialFilterExpression: { trxId: { $type: "string", $gt: "" } } });
export const ShopPayment = model("ShopPayment", paymentSchema, "shop_payments");

// ── Staff, roles, sessions, audit ─────────────────────────────────────────
const roleSchema = new Schema({
  name: { type: String, required: true, trim: true },
  key: { type: String, default: "" },          // owner | manager | orders | content for built-ins
  system: { type: Boolean, default: false },   // built-in roles can't be deleted
  perms: { type: Schema.Types.Mixed, default: {} }, // { [module]: "none" | "view" | "edit" }
}, { timestamps: true });
export const ShopRole = model("ShopRole", roleSchema, "shop_roles");

const staffSchema = new Schema({
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, default: "" },
  roleId: { type: ObjectId, ref: "ShopRole", required: true },
  isOwner: { type: Boolean, default: false },
  sellerId: { type: String, default: "" },     // set when the portal super admin signs in
  active: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });
export const ShopStaff = model("ShopStaff", staffSchema, "shop_staff");

const sessionSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  staffId: { type: ObjectId, ref: "ShopStaff", required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const ShopSession = model("ShopSession", sessionSchema, "shop_sessions");

const auditSchema = new Schema({
  staffId: { type: ObjectId, ref: "ShopStaff", default: null },
  staffName: { type: String, default: "" },
  action: { type: String, required: true },
  target: { type: String, default: "" },
  meta: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false } });
auditSchema.index({ createdAt: -1 });
export const ShopAudit = model("ShopAudit", auditSchema, "shop_audit");

// ── Settings (one document) ───────────────────────────────────────────────
const courierSchema = new Schema({
  enabled: { type: Boolean, default: false },
  apiKeyEnc: { type: String, default: "" },
  secretEnc: { type: String, default: "" },
}, { _id: false });

const settingsSchema = new Schema({
  key: { type: String, default: "default", unique: true },
  storeOpen: { type: Boolean, default: true },
  notice: { type: String, default: "" },
  bkashEnabled: { type: Boolean, default: true },
  bkashNumber: { type: String, default: "" },
  bkashType: { type: String, default: "personal" }, // personal | agent | merchant
  nagadEnabled: { type: Boolean, default: false },
  nagadNumber: { type: String, default: "" },
  nagadType: { type: String, default: "personal" },
  // Add 1-9 taka so two open orders never ask for the same amount.
  uniqueAmount: { type: Boolean, default: true },
  orderExpiryMinutes: { type: Number, default: 120 },
  autoDeliver: { type: Boolean, default: true },
  smsToken: { type: String, default: "" },  // secret in the SMS forwarder URL
  smsLastAt: { type: Date, default: null },
  supportWhatsapp: { type: String, default: "" },
  emailReceipts: { type: Boolean, default: false },
  couriers: {
    steadfast: { type: courierSchema, default: () => ({}) },
    pathao: { type: courierSchema, default: () => ({}) },
    redx: { type: courierSchema, default: () => ({}) },
  },
}, { timestamps: true });
export const ShopSettings = model("ShopSettings", settingsSchema, "shop_settings");

export async function getShopSettings(): Promise<any> {
  let s = await ShopSettings.findOne({ key: "default" });
  if (!s) s = await ShopSettings.create({ key: "default" });
  return s;
}
