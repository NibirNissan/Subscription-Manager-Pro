import type mongoose from "mongoose";
import { TvHouseholdUpdate, type CodeSettingsValue } from "../models/HouseholdCode";
import { getSubscriptionModel, getAccountInventoryModel } from "./tenantDb";
import type { MailLink } from "./codeMailbox";
import { corePhoneDigits } from "./rateLimit";

// ---------------------------------------------------------------------------
// TV "Update Household". A Netflix account can have only one TV confirmed as
// its household at a time. When two TV customers share an account, each
// update kicks the other TV out, so updates are limited and logged here.
// ---------------------------------------------------------------------------

export const PENDING_MINUTES = 30;
const DAY = 86_400_000;

export function isTvSubscription(sub: any): boolean {
  return /tv/i.test(sub?.deviceName || "") || sub?.deviceType === "TV" || sub?.deviceType === "TV+All";
}

/** The mail's "Update household" / "Yes, this was me" button. */
export function updateLink(links: MailLink[]): MailLink | null {
  return links.find(l => /update|yes|this was me|confirm|approve/i.test(l.label) && !/get\s*code/i.test(l.label)) || links[0] || null;
}

const norm = (s: string) => (s || "").trim().toLowerCase();

/**
 * Phones that currently have a TV subscription on each account. Only these
 * count for TV limits and loop warnings: a Phone/PC household update never
 * kicks a TV out, and a TV update never logs a phone out.
 */
export async function tvPhonesByAccount(db: mongoose.Connection | undefined, accounts: string[]): Promise<Map<string, Set<string>> | null> {
  if (!db || !accounts.length) return null;
  const Sub = getSubscriptionModel(db);
  const list = [...new Set(accounts.map(norm).filter(Boolean))];
  const rx = list.map(a => new RegExp(`^\\s*${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"));
  const subs = (await Sub.find({ gmail: { $in: rx }, isDeleted: { $ne: true }, isCancelled: { $ne: true } })
    .select("gmail whatsappNumber deviceName deviceType").lean()) as any[];
  const out = new Map<string, Set<string>>();
  for (const sub of subs) {
    if (!isTvSubscription(sub)) continue;
    const digits = corePhoneDigits(String(sub.whatsappNumber || ""));
    if (!digits) continue;
    const k = norm(sub.gmail);
    const set = out.get(k) || new Set<string>();
    set.add(digits);
    out.set(k, set);
  }
  return out;
}

const countsAsTv = (r: any, tv: Map<string, Set<string>> | null) =>
  r.isTv !== false && (!tv || Boolean(tv.get(norm(r.accountEmail))?.has(String(r.phone || ""))));

export interface TvWarning { kind: "limit" | "other_user"; text: string; customerName?: string; profileName?: string; phone?: string; at?: string }

/** Rules for one account + customer. Returns warnings (empty = fine). */
export async function tvUpdateWarnings(s: CodeSettingsValue, accountEmail: string, phone: string, db?: mongoose.Connection): Promise<TvWarning[]> {
  const out: TvWarning[] = [];
  const now = Date.now();
  const since = new Date(now - Math.max(1, s.tvUpdateCooldownDays) * DAY);
  const tv = await tvPhonesByAccount(db, [accountEmail]);
  const rows = ((await TvHouseholdUpdate.find({
    accountEmail, status: "done", createdAt: { $gte: since < new Date(now - DAY) ? since : new Date(now - DAY) },
  }).sort({ createdAt: -1 }).lean()) as any[]).filter(r => countsAsTv(r, tv));
  const dayCount = rows.filter(r => new Date(r.createdAt).getTime() >= now - DAY).length;
  if (dayCount >= s.tvUpdateMaxPerAccountPerDay) {
    out.push({ kind: "limit", text: `This account already had ${dayCount} TV household update(s) in the last 24 hours (limit ${s.tvUpdateMaxPerAccountPerDay}).` });
  }
  const other = rows.find(r => r.phone !== phone && new Date(r.createdAt).getTime() >= now - s.tvUpdateCooldownDays * DAY);
  if (other) {
    out.push({
      kind: "other_user",
      text: `Another TV customer on this account (${other.customerName || other.phone}${other.profileName ? `, profile ${other.profileName}` : ""}) updated household ${Math.max(1, Math.round((now - new Date(other.createdAt).getTime()) / 3600_000))}h ago. Updating now will kick their TV out.`,
      customerName: other.customerName, profileName: other.profileName, phone: other.phone,
      at: new Date(other.createdAt).toISOString(),
    });
  }
  return out;
}

/** Pending requests older than PENDING_MINUTES become expired (Netflix links die). */
export async function expireOldPending() {
  await TvHouseholdUpdate.updateMany(
    { status: "pending", createdAt: { $lt: new Date(Date.now() - PENDING_MINUTES * 60_000) } },
    { $set: { status: "expired", decidedAt: new Date() } },
  );
}

export interface LoopAccount {
  accountEmail: string;
  product: string;
  users: Array<{ phone: string; customerName: string; profileName: string; updates: number; blocked: number; lastAt: string }>;
  suggestions: Array<{ loginEmail: string; usedSlots: number; totalSlots: number; tvUsers: number }>;
}

/** Accounts where 2+ different TV customers updated (or were blocked) recently. */
export async function loopAccounts(db: mongoose.Connection, s: CodeSettingsValue): Promise<LoopAccount[]> {
  const since = new Date(Date.now() - s.tvLoopDays * DAY);
  const rows = (await TvHouseholdUpdate.find({
    createdAt: { $gte: since },
    $or: [{ status: "done" }, { status: "blocked", reason: /other_user/ }],
  }).sort({ createdAt: -1 }).lean()) as any[];
  const tvAll = await tvPhonesByAccount(db, rows.map(r => r.accountEmail));
  const byAcc = new Map<string, { product: string; users: Map<string, LoopAccount["users"][number]> }>();
  for (const r of rows) {
    if (!countsAsTv(r, tvAll)) continue;
    const acc = byAcc.get(r.accountEmail) || { product: r.product, users: new Map() };
    const u = acc.users.get(r.phone) || { phone: r.phone, customerName: r.customerName, profileName: r.profileName, updates: 0, blocked: 0, lastAt: new Date(r.createdAt).toISOString() };
    if (r.status === "done") u.updates += 1; else u.blocked += 1;
    acc.users.set(r.phone, u);
    byAcc.set(r.accountEmail, acc);
  }
  const loops = [...byAcc.entries()].filter(([, a]) => a.users.size >= s.tvLoopUsers);
  if (!loops.length) return [];

  // Move suggestions: same product, not dead, has a free slot, fewest TV users.
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);
  const inv = (await Inv.find({ isDead: { $ne: true } }).lean()) as any[];
  const subs = (await Sub.find({ isDeleted: { $ne: true }, isCancelled: { $ne: true }, expiryDate: { $gt: new Date() } })
    .select("gmail product deviceName deviceType").lean()) as any[];
  const key = (p: string, g: string) => `${(p || "").trim().toLowerCase()}::${(g || "").trim().toLowerCase()}`;
  const used = new Map<string, { n: number; tv: number }>();
  for (const sub of subs) {
    const k = key(sub.product, sub.gmail);
    const u = used.get(k) || { n: 0, tv: 0 };
    u.n += 1; if (isTvSubscription(sub)) u.tv += 1;
    used.set(k, u);
  }
  return loops.map(([accountEmail, a]) => {
    const suggestions = inv
      .filter(i => (i.product || "").trim().toLowerCase() === (a.product || "").trim().toLowerCase()
        && (i.loginEmail || "").trim().toLowerCase() !== accountEmail)
      .map(i => {
        const u = used.get(key(i.product, i.loginEmail)) || { n: 0, tv: 0 };
        return { loginEmail: i.loginEmail, usedSlots: u.n, totalSlots: i.totalSlots || 1, tvUsers: u.tv };
      })
      .filter(x => x.usedSlots < x.totalSlots)
      .sort((x, y) => x.tvUsers - y.tvUsers || (y.totalSlots - y.usedSlots) - (x.totalSlots - x.usedSlots))
      .slice(0, 3);
    return { accountEmail, product: a.product, users: [...a.users.values()], suggestions };
  });
}
