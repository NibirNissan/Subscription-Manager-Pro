import { PlatformSettings } from "../models/PlatformSettings";

export interface PlanDef {
  id: string; name: string; tagline: string; price: number; days: number; features: string[];
  badge: string; visible: boolean; maxEmployees: number; maxCustomers: number;
}

// The prices that were hard-coded before plans became editable.
export const DEFAULT_PLANS: PlanDef[] = [
  { id: "starter", name: "Starter", tagline: "Perfect for getting started", price: 1200, days: 30, badge: "", visible: true, maxEmployees: 0, maxCustomers: 0,
    features: ["Unlimited subscriptions", "Dashboard analytics", "Customer management", "Shared account manager", "Basic financial reports", "Customer portal"] },
  { id: "standard", name: "Standard", tagline: "Most popular for growing businesses", price: 5400, days: 180, badge: "POPULAR", visible: true, maxEmployees: 5, maxCustomers: 0,
    features: ["Everything in Starter", "Business Partner payouts", "Shop manager & portal", "Employee accounts (up to 5)", "AI-powered customer support", "Advanced financial analytics", "Priority email support"] },
  { id: "yearly", name: "Best Value", tagline: "Maximum savings for serious sellers", price: 6000, days: 365, badge: "BEST VALUE", visible: true, maxEmployees: 0, maxCustomers: 0,
    features: ["Everything in Standard", "Unlimited employee accounts", "Custom branding & domain", "Feature request priority", "Dedicated support", "Extended data retention", "API access"] },
  { id: "custom", name: "Custom Setup", tagline: "Full setup + ongoing maintenance", price: 10000, days: 365, badge: "ONE-TIME", visible: true, maxEmployees: 0, maxCustomers: 0,
    features: ["Everything in Best Value", "One-time setup fee", "Dedicated onboarding call", "Custom feature development", "Monthly maintenance included", "White-label option", "SLA guarantee"] },
];

export const PLAN_IDS = DEFAULT_PLANS.map((p) => p.id);

let cache: { at: number; doc: any } | null = null;

/** The settings document, created with defaults on first use. Cached for 30 s. */
export async function getPlatform(fresh = false): Promise<any> {
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache.doc;
  let doc: any = await PlatformSettings.findOne({ key: "main" }).lean();
  if (!doc) {
    try { await PlatformSettings.create({ key: "main" }); } catch { /* created by a parallel request */ }
    doc = await PlatformSettings.findOne({ key: "main" }).lean();
  }
  // Fill plans the document doesn't have yet with the defaults.
  const saved: any[] = Array.isArray(doc?.plans) ? doc.plans : [];
  doc.plans = DEFAULT_PLANS.map((d) => ({ ...d, ...(saved.find((p) => p.id === d.id) || {}) }));
  doc.registration = { open: true, requireApproval: false, trialDays: 30, inviteOnly: false, ...(doc.registration || {}) };
  doc.reminders = { enabled: true, daysBefore: [7, 3, 1], graceDays: 0, ...(doc.reminders || {}) };
  doc.referral = { enabled: false, referrerDays: 30, newSellerDays: 7, ...(doc.referral || {}) };
  doc.trialLimits = { maxEmployees: 0, maxCustomers: 0, ...(doc.trialLimits || {}) };
  doc.invites = doc.invites || [];
  doc.announcements = doc.announcements || [];
  cache = { at: Date.now(), doc };
  return doc;
}

export function clearPlatformCache() { cache = null; }

export async function getPlan(id: string): Promise<PlanDef | undefined> {
  const p = await getPlatform();
  return p.plans.find((x: PlanDef) => x.id === id);
}

/** Employee/customer limits for a seller's current plan (0 = no limit). */
export async function limitsFor(seller: any): Promise<{ maxEmployees: number; maxCustomers: number }> {
  const p = await getPlatform();
  if (!seller || seller.isSuperAdmin) return { maxEmployees: 0, maxCustomers: 0 };
  if (!seller.planType || seller.planType === "trial") return p.trialLimits;
  const plan = p.plans.find((x: PlanDef) => x.id === seller.planType);
  return { maxEmployees: plan?.maxEmployees || 0, maxCustomers: plan?.maxCustomers || 0 };
}

/** "expired" only after planEndsAt plus the grace days set on SaaS Network. */
export async function isPastGrace(planEndsAt: Date | null | undefined): Promise<boolean> {
  if (!planEndsAt) return false;
  const p = await getPlatform();
  const grace = Math.max(0, Number(p.reminders?.graceDays) || 0);
  return Date.now() > new Date(planEndsAt).getTime() + grace * 86400000;
}

export function addDaysFrom(base: Date | null | undefined, days: number): Date {
  const start = base && new Date(base).getTime() > Date.now() ? new Date(base) : new Date();
  return new Date(start.getTime() + days * 86400000);
}
