import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin } from "../middlewares/requireAuth";
import { HouseholdCodeSettings, HouseholdCodeLog, getCodeSettings } from "../models/HouseholdCode";
import { mailboxConfigured, mailboxUser, mailboxHealth, searchNetflixMails, mailMatchesKind, forwardedAccounts } from "../lib/codeMailbox";
import { corePhoneDigits, phoneEndRegex } from "../lib/rateLimit";
import { getSubscriptionModel } from "../lib/tenantDb";

// Admin controls for the customer-portal Netflix code feature (super admin only).
const router: IRouter = Router();
router.use("/admin/household-code", requireAuth, requireSuperAdmin);

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

router.get("/admin/household-code/settings", async (_req, res): Promise<void> => {
  const s = await getCodeSettings();
  res.json({ ...s, mailboxConfigured: mailboxConfigured(), mailboxUser: mailboxUser() });
});

router.put("/admin/household-code/settings", async (req, res): Promise<void> => {
  const cur = await getCodeSettings();
  const b = req.body || {};
  const next = {
    enabled: typeof b.enabled === "boolean" ? b.enabled : cur.enabled,
    maxPerHour: clampInt(b.maxPerHour, 1, 20, cur.maxPerHour),
    maxPerDay: clampInt(b.maxPerDay, 1, 100, cur.maxPerDay),
    lookbackMinutes: clampInt(b.lookbackMinutes, 5, 60, cur.lookbackMinutes),
    allowTv: typeof b.allowTv === "boolean" ? b.allowTv : cur.allowTv,
    shareHouseholdLinks: typeof b.shareHouseholdLinks === "boolean" ? b.shareHouseholdLinks : cur.shareHouseholdLinks,
    blockedPhones: Array.isArray(b.blockedPhones)
      ? [...new Set((b.blockedPhones as unknown[]).map(p => corePhoneDigits(String(p))).filter(p => p.length >= 10))]
      : cur.blockedPhones,
    updatedAt: new Date(),
  };
  await HouseholdCodeSettings.updateOne({ key: "default" }, { $set: next }, { upsert: true });
  res.json({ ...next, mailboxConfigured: mailboxConfigured(), mailboxUser: mailboxUser() });
});

router.post("/admin/household-code/test", async (_req, res): Promise<void> => {
  res.json(await mailboxHealth());
});

router.get("/admin/household-code/logs", async (req, res): Promise<void> => {
  const limit = clampInt(req.query.limit, 1, 500, 100);
  const filter: Record<string, unknown> = {};
  if (req.query.result) filter.result = String(req.query.result);
  const rows = await HouseholdCodeLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  const since = new Date(Date.now() - 86400_000);
  const [today, todaySuccess] = await Promise.all([
    HouseholdCodeLog.countDocuments({ createdAt: { $gte: since } }),
    HouseholdCodeLog.countDocuments({ createdAt: { $gte: since }, result: "success" }),
  ]);
  res.json({
    stats: { last24h: today, last24hSuccess: todaySuccess },
    logs: rows.map((r: any) => ({
      id: String(r._id),
      createdAt: r.createdAt,
      phone: r.phone,
      customerName: r.customerName,
      product: r.product,
      profileName: r.profileName,
      accountEmail: r.accountEmail,
      kind: r.kind || "sign_in",
      result: r.result,
      code: r.code,
      detail: r.detail,
      ip: r.ip,
    })),
  });
});

// Admin code finder. q = Netflix Gmail, customer phone, customer name or
// empty (all recent mails). Returns matching subscriptions and the mails with
// code and the original button links (Get code / Yes this was me / ...).
router.get("/admin/household-code/mails", async (req, res): Promise<void> => {
  if (!mailboxConfigured()) {
    res.status(503).json({ error: "Mailbox not set. Add CODE_MAILBOX_USER and CODE_MAILBOX_APP_PASSWORD in Render." });
    return;
  }
  const q = String(req.query.q || "").trim();
  const hours = clampInt(req.query.hours, 1, 72, 24);

  let accounts: string[] = [];
  let matches: any[] = [];
  if (q) {
    const Sub = getSubscriptionModel((req as any).tenantDb);
    const digits = corePhoneDigits(q);
    let filter: Record<string, unknown>;
    if (q.includes("@")) {
      filter = { gmail: { $regex: new RegExp(`^${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } };
    } else if (/^[+\d\s-]+$/.test(q) && digits.length >= 6) {
      filter = { whatsappNumber: { $regex: phoneEndRegex(digits) } };
    } else {
      filter = { customerName: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } };
    }
    // Same set as the dashboard: no deleted, no cancelled entries.
    const subs = await Sub.find({ ...filter, isDeleted: { $ne: true }, isCancelled: { $ne: true } })
      .sort({ expiryDate: -1 }).limit(30).lean() as any[];
    matches = subs.map(s => ({
      customerName: s.customerName,
      phone: s.whatsappNumber,
      product: s.product,
      profileName: s.profileName,
      gmail: (s.gmail || "").toLowerCase(),
      expiryDate: s.expiryDate,
      isCancelled: Boolean(s.isCancelled),
    }));
    accounts = [...new Set(matches.map(m => m.gmail).filter(Boolean))];
    if (q.includes("@") && !accounts.includes(q.toLowerCase())) accounts.push(q.toLowerCase());
    if (accounts.length === 0) {
      res.json({ matches, mails: [], note: "No Netflix account found for this search." });
      return;
    }
  }

  try {
    const type = String(req.query.type || "all");
    let mails = await searchNetflixMails({ accounts, hours, limit: 40 });
    if (type === "sign_in" || type === "household") mails = mails.filter(m => mailMatchesKind(m, type));
    res.json({ matches, accounts, mails });
  } catch (err: any) {
    console.error("[code] admin mail search failed:", err?.message || err);
    res.status(502).json({ error: `Mailbox error: ${err?.message || "unknown"}` });
  }
});

// Forwarding overview: accounts that send Netflix mail into the mailbox, and
// Netflix accounts in active subscriptions that have sent nothing yet.
router.get("/admin/household-code/accounts", async (req, res): Promise<void> => {
  if (!mailboxConfigured()) {
    res.status(503).json({ error: "Mailbox not set." });
    return;
  }
  const days = clampInt(req.query.days, 1, 90, 30);
  try {
    const [{ total, accounts }, subs] = await Promise.all([
      forwardedAccounts(days),
      getSubscriptionModel((req as any).tenantDb)
        .find({ product: { $regex: /netflix/i }, isDeleted: { $ne: true }, isCancelled: { $ne: true }, gmail: { $nin: ["", null] } })
        .select("gmail customerName expiryDate isOneTime")
        .lean() as Promise<any[]>,
    ]);
    const byGmail = new Map<string, { gmail: string; customers: number; active: number }>();
    for (const s of subs) {
      const g = String(s.gmail).trim().toLowerCase();
      const cur = byGmail.get(g) || { gmail: g, customers: 0, active: 0 };
      cur.customers += 1;
      if (s.isOneTime || new Date(s.expiryDate).getTime() > Date.now()) cur.active += 1;
      byGmail.set(g, cur);
    }
    const seen = new Set(accounts.map(a => a.account));
    res.json({
      days,
      totalMails: total,
      forwarding: accounts.map(a => ({ ...a, inSubscriptions: byGmail.has(a.account), customers: byGmail.get(a.account)?.customers || 0 })),
      missing: [...byGmail.values()].filter(g => !seen.has(g.gmail)).sort((a, b) => b.active - a.active),
      netflixAccountsTotal: byGmail.size,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Mailbox error: ${err?.message || "unknown"}` });
  }
});

export default router;
