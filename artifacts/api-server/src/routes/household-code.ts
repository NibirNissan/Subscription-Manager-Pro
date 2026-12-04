import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin, requireSuperPermission } from "../middlewares/requireAuth";
import { HouseholdCodeSettings, HouseholdCodeLog, getCodeSettings } from "../models/HouseholdCode";
import { mailboxConfigured, mailboxInfo, mailboxHealth, searchNetflixMails, mailMatchesKind, forwardedAccounts, testLogin, clearMailboxCache, forwardConfirmations, readGetCodePage } from "../lib/codeMailbox";
import { encrypt } from "../lib/crypto";
import { corePhoneDigits, phoneEndRegex, looseNameRegex } from "../lib/rateLimit";
import { getSubscriptionModel, getAccountInventoryModel } from "../lib/tenantDb";

// Admin controls for the customer-portal Netflix code feature (super admin only).
const router: IRouter = Router();
router.use("/admin/household-code", requireAuth, requireSuperPermission("netflix_code"));

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

async function mailboxFields() {
  const info = await mailboxInfo();
  return { mailboxConfigured: Boolean(info.user), mailboxUser: info.user, mailboxSource: info.source, renderMailboxSet: info.renderSet };
}

router.get("/admin/household-code/settings", async (_req, res): Promise<void> => {
  const s = await getCodeSettings();
  res.json({ ...s, ...(await mailboxFields()) });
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
  res.json({ ...next, ...(await mailboxFields()) });
});

router.post("/admin/household-code/test", async (_req, res): Promise<void> => {
  res.json(await mailboxHealth());
});

// Set / change the master mailbox from the admin page. The login is tested
// first; nothing is saved if Gmail refuses it. Stored encrypted.
router.put("/admin/household-code/mailbox", requireSuperAdmin, async (req, res): Promise<void> => {
  const user = String(req.body?.user || "").trim().toLowerCase();
  const pass = String(req.body?.appPassword || "").replace(/\s+/g, "");
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(user)) {
    res.status(400).json({ error: "Enter a valid Gmail address." });
    return;
  }
  if (!/^[a-z]{16}$/i.test(pass)) {
    res.status(400).json({ error: "The app password is 16 letters (spaces are fine)." });
    return;
  }
  const result = await testLogin(user, pass);
  if (!result.ok) {
    res.status(400).json({ error: result.error || "Login failed." });
    return;
  }
  await HouseholdCodeSettings.updateOne(
    { key: "default" },
    { $set: { mailboxUser: user, mailboxPassEnc: encrypt(pass), updatedAt: new Date() } },
    { upsert: true },
  );
  clearMailboxCache();
  res.json({ ...result, ...(await mailboxFields()) });
});

// Remove the portal-saved mailbox (falls back to Render env if that is set).
router.delete("/admin/household-code/mailbox", requireSuperAdmin, async (_req, res): Promise<void> => {
  await HouseholdCodeSettings.updateOne({ key: "default" }, { $set: { mailboxUser: "", mailboxPassEnc: "" } });
  clearMailboxCache();
  res.json(await mailboxFields());
});

// Google forwarding confirmation codes that arrived in the master mailbox.
// Open a temporary access mail's "Get Code" link from the server and read
// the 4-digit code on the page (test for the customer portal's direct code).
router.post("/admin/household-code/read-get-code", async (req, res): Promise<void> => {
  const url = String(req.body?.url || "");
  const r = await readGetCodePage(url);
  res.json(r);
});

router.get("/admin/household-code/forward-confirmations", async (req, res): Promise<void> => {
  if (!(await mailboxConfigured())) {
    res.status(503).json({ error: "Mailbox not set." });
    return;
  }
  try {
    res.json({ confirmations: await forwardConfirmations(clampInt(req.query.days, 1, 30, 3)) });
  } catch (err: any) {
    res.status(502).json({ error: `Mailbox error: ${err?.message || "unknown"}` });
  }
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
  if (!(await mailboxConfigured())) {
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
      filter = { customerName: { $regex: looseNameRegex(q) } };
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
  if (!(await mailboxConfigured())) {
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
    // For addresses with no active customer: is it in the account inventory (Shop Manager), and dead?
    const others = accounts.map(a => a.account).filter(a => !byGmail.has(a));
    const inv = others.length
      ? await getAccountInventoryModel((req as any).tenantDb)
          .find({ loginEmail: { $in: others.map(o => new RegExp(`^${o.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")) } })
          .select("loginEmail isDead").lean() as any[]
      : [];
    const invStatus = new Map<string, "dead" | "inventory">();
    for (const i of inv) invStatus.set(String(i.loginEmail).toLowerCase(), i.isDead ? "dead" : "inventory");
    const master = (await mailboxInfo()).user.toLowerCase();
    res.json({
      days,
      totalMails: total,
      forwarding: accounts.map(a => ({
        ...a,
        inSubscriptions: byGmail.has(a.account),
        customers: byGmail.get(a.account)?.customers || 0,
        otherReason: byGmail.has(a.account) ? "" : a.account === master ? "master" : invStatus.get(a.account) || "unknown",
      })),
      missing: [...byGmail.values()].filter(g => !seen.has(g.gmail)).sort((a, b) => b.active - a.active),
      netflixAccountsTotal: byGmail.size,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Mailbox error: ${err?.message || "unknown"}` });
  }
});

export default router;
