// Page permissions the owner can give an employee on the Employees page.
// Keep in sync with EMPLOYEE_PERMISSIONS in artifacts/api-server/src/middlewares/requireAuth.ts.
// The Employees page itself is owner-only on purpose.

export type PermissionKey =
  | "subscriptions" | "finance" | "customers" | "payments" | "categories" | "pricing" | "shop"
  | "saas" | "whatsapp_bot" | "netflix_code" | "settings" | "feature_requests" | "billing" | "trash";

export interface PermissionInfo {
  key: PermissionKey;
  label: string;
  desc: string;
  /** Page exists only on the main (super admin) account. */
  superOnly?: boolean;
}

export const EMPLOYEE_PERMISSIONS: PermissionInfo[] = [
  { key: "subscriptions", label: "Dashboard actions", desc: "Add, edit, renew, extra days, shift, cancel & bulk reminders" },
  { key: "finance", label: "Finance", desc: "Revenue, expenses, partners & profit" },
  { key: "customers", label: "Customers", desc: "Customer list, delete & bulk actions" },
  { key: "payments", label: "Payments", desc: "Approve customer payments, prices & PINs", superOnly: true },
  { key: "categories", label: "Categories", desc: "Add, rename & reorder product categories" },
  { key: "pricing", label: "Manage Pricing", desc: "Package prices & products" },
  { key: "shop", label: "Shop Manager", desc: "Stock accounts, credentials & shop" },
  { key: "saas", label: "SaaS Network", desc: "Sellers, plans, offers & payment numbers", superOnly: true },
  { key: "whatsapp_bot", label: "WhatsApp Bot", desc: "Bot status, jobs & sending speed" },
  { key: "netflix_code", label: "Netflix Code", desc: "Find sign-in codes for customers", superOnly: true },
  { key: "settings", label: "Settings", desc: "Branding, portal & theme" },
  { key: "feature_requests", label: "Feature Requests", desc: "Send and read feature requests" },
  { key: "billing", label: "Billing History", desc: "Plan payments and invoices" },
  { key: "trash", label: "Trash", desc: "Restore or permanently delete items" },
];

type PermUser = { role?: string; permissions?: string[]; isViewOnly?: boolean } | null | undefined;

/** Can open the page (View Only employees can open every page). */
export function canView(user: PermUser, key: PermissionKey): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role !== "employee") return false;
  return Boolean(user.isViewOnly) || (user.permissions || []).includes(key);
}

/** Can change things on the page. View Only employees never can. */
export function canEdit(user: PermUser, key: PermissionKey): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role !== "employee" || user.isViewOnly) return false;
  return (user.permissions || []).includes(key);
}
