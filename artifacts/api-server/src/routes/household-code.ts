import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin, requireSuperPermission } from "../middlewares/requireAuth";
import { HouseholdCodeSettings, HouseholdCodeLog, getCodeSettings, TvHouseholdUpdate } from "../models/HouseholdCode";
import { tvUpdateWarnings, expireOldPending, loopAccounts, tvPhonesByAccount, isTvSubscription } from "../lib/tvHousehold";
import { getMasters, clearMastersCache } from "../lib/codeMailbox";
import { MailboxAccount } from "../models/HouseholdCode";
import { randomBytes } from "crypto";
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
  const masters = (await getMasters(true)).map(m => ({ id: m.id, label: m.label, user: m.user, source: m.source, enabled: m.enabled }));
  return { mailboxConfigured: masters.some(m => m.enabled), mailboxUser: info.user, mailboxSource: info.source, renderMailboxSet: info.renderSet, masters };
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
    tvUpdateEnabled: typeof b.tvUpdateEnabled === "boolean" ? b.tvUpdateEnabled : cur.tvUpdateEnabled,
    tvUpdateMode: b.tvUpdateMode === "direct" || b.tvUpdateMode === "approval" ? b.tvUpdateMode : cur.tvUpdateMode,
    tvUpdateMaxPerAccountPerDay: clampInt(b.tvUpdateMaxPerAccountPerDay, 1, 10, cur.tvUpdateMaxPerAccountPerDay),
    tvUpdateCooldownDays: clampInt(b.tvUpdateCooldownDays, 0, 60, cur.tvUpdateCooldownDays),
    tvLoopDays: clampInt(b.tvLoopDays, 1, 120, cur.tvLoopDays),
    tvLoopUsers: clampInt(b.tvLoopUsers, 2, 10, cur.tvLoopUsers),
    updatedAt: new Date(),
  };
  await HouseholdCodeSettings.updateOne({ key: "default" }, { $set: next }, { upsert: true });
  res.json({ ...next, ...(await mailboxFields()) });
});

router.post("/admin/household-code/test", async (req, res): Promise<void> => {
  res.json(await mailboxHealth(String(req.body?.masterId || "primary")));
});

// ---- Extra master mailboxes ------------------------------------------------
function checkCreds(user: string, pass: string): string {
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(user)) return "Enter a valid Gmail address.";
  if (!/^[a-z]{16}$/i.test(pass)) return "The app password is 16 letters (spaces are fine).";
  return "";
}

router.post("/admin/household-code/masters", requireSuperAdmin, async (req, res): Promise<void> => {
  const user = String(req.body?.user || "").trim().toLowerCase();
  const pass = String(req.body?.appPassword || "").replace(/\s+/g, "");
  const bad = checkCreds(user, pass);
  if (bad) { res.status(400).json({ error: bad }); return; }
  const existing = await getMasters(true);
  if (existing.some(m => m.user === user)) { res.status(400).json({ error: "This Gmail is already a master mailbox." }); return; }
  if (existing.length >= 6) { res.status(400).json({ error: "Up to 6 master mailboxes." }); return; }
  const result = await testLogin(user, pass);
  if (!result.ok) { res.status(400).json({ error: result.error || "Login failed." }); return; }
  const label = String(req.body?.label || "").trim().slice(0, 40) || `Master ${existing.length + 1}`;
  await HouseholdCodeSettings.updateOne(
    { key: "default" },
    { $push: { extraMailboxes: { id: randomBytes(6).toString("hex"), label, user, passEnc: encrypt(pass), enabled: true, createdAt: new Date() } } },
    { upsert: true },
  );
  clearMastersCache();
  res.json({ ...result, ...(await mailboxFields()) });
});

router.patch("/admin/household-code/masters/:id", requireSuperAdmin, async (req, res): Promise<void> => {
  const id = String(req.params.id);
  const b = req.body || {};
  if (id === "primary") {
    if (typeof b.label === "string") await HouseholdCodeSettings.updateOne({ key: "default" }, { $set: { mailboxLabel: b.label.trim().slice(0, 40) || "Master 1" } }, { upsert: true });
    clearMastersCache();
    res.json(await mailboxFields());
    return;
  }
  const set: Record<string, unknown> = {};
  if (typeof b.label === "string") set["extraMailboxes.$.label"] = b.label.trim().slice(0, 40);
  if (typeof b.enabled === "boolean") set["extraMailboxes.$.enabled"] = b.enabled;
  if (b.appPassword) {
    const m = (await getMasters(true)).find(x => x.id === id);
    if (!m) { res.status(404).json({ error: "Not found" }); return; }
    const pass = String(b.appPassword).replace(/\s+/g, "");
    const bad = checkCreds(m.user, pass);
    if (bad) { res.status(400).json({ error: bad }); return; }
    const t = await testLogin(m.user, pass);
    if (!t.ok) { res.status(400).json({ error: t.error || "Login failed." }); return; }
    set["extraMailboxes.$.passEnc"] = encrypt(pass);
  }
  const r = await HouseholdCodeSettings.updateOne({ key: "default", "extraMailboxes.id": id }, { $set: set });
  if (!r.matchedCount) { res.status(404).json({ error: "Not found" }); return; }
  clearMastersCache();
  res.json(await mailboxFields());
});

router.delete("/admin/household-code/masters/:id", requireSuperAdmin, async (req, res): Promise<void> => {
  const id = String(req.params.id);
  await HouseholdCodeSettings.updateOne({ key: "default" }, { $pull: { extraMailboxes: { id } } });
  await MailboxAccount.deleteMany({ masterId: id, source: "auto" });
  clearMastersCache();
  res.json(await mailboxFields());
});

// Set (or clear) which master a Netflix Gmail forwards to.
router.put("/admin/household-code/account-master", async (req, res): Promise<void> => {
  const account = String(req.body?.account || "").trim().toLowerCase();
  const masterId = String(req.body?.masterId || "");
  if (!account) { res.status(400).json({ error: "account required" }); return; }
  if (!masterId) { await MailboxAccount.deleteOne({ account }); res.json({ ok: true }); return; }
  await MailboxAccount.updateOne({ account }, { $set: { masterId, source: "manual", updatedAt: new Date() } }, { upsert: true });
  res.json({ ok: true });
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

// TV Update Household: pending requests (with warnings), history, loops.
function tvRow(r: any) {
  return {
    id: String(r._id), accountEmail: r.accountEmail, product: r.product, phone: r.phone,
    customerName: r.customerName, profileName: r.profileName, status: r.status, reason: r.reason || "",
    source: r.source || "portal", hasLink: Boolean(r.linkUrl), linkUrl: r.status === "pending" ? r.linkUrl || "" : "",
    linkLabel: r.linkLabel || "", createdAt: new Date(r.createdAt).toISOString(),
    decidedAt: r.decidedAt ? new Date(r.decidedAt).toISOString() : "", decidedBy: r.decidedBy || "",
    countsAsTv: r.countsAsTv !== false,
  };
}

router.get("/admin/household-code/tv-updates", async (req, res): Promise<void> => {
  const s = await getCodeSettings();
  await expireOldPending();
  const days = clampInt(req.query.days, 1, 120, s.tvLoopDays);
  const [pendingRaw, history] = await Promise.all([
    TvHouseholdUpdate.find({ status: "pending" }).sort({ createdAt: -1 }).limit(50).lean(),
    TvHouseholdUpdate.find({ createdAt: { $gte: new Date(Date.now() - days * 86_400_000) } }).sort({ createdAt: -1 }).limit(300).lean(),
  ]);
  const db = (req as any).tenantDb;
  const pending = await Promise.all((pendingRaw as any[]).map(async r => ({
    ...tvRow(r),
    warnings: await tvUpdateWarnings(s, r.accountEmail, r.phone, db),
  })));
  // Mark rows whose customer has no TV on that account (Phone/PC): shown, not counted.
  let tv: Map<string, Set<string>> | null = null;
  try { tv = await tvPhonesByAccount(db, (history as any[]).map(r => r.accountEmail)); } catch { /* show all */ }
  for (const r of history as any[]) {
    r.countsAsTv = r.isTv !== false && (!tv || Boolean(tv.get(String(r.accountEmail || "").trim().toLowerCase())?.has(String(r.phone || ""))));
  }
  let loops: any[] = [];
  try { loops = await loopAccounts((req as any).tenantDb, s); } catch (err: any) { console.error("[tv] loops failed:", err?.message || err); }
  res.json({ pending, history: (history as any[]).map(tvRow), loops, days });
});

// Admin updated a TV household by hand (e.g. from WhatsApp): record it so
// the limits and loop warnings know about it.
router.post("/admin/household-code/tv-updates/log", async (req, res): Promise<void> => {
  const phone = corePhoneDigits(String(req.body?.phone || ""));
  if (phone.length < 10) { res.status(400).json({ error: "Enter the customer's phone number" }); return; }
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const subs = (await Sub.find({ whatsappNumber: { $regex: phoneEndRegex(phone) }, isDeleted: { $ne: true }, isCancelled: { $ne: true }, product: /netflix/i }).lean()) as any[];
  const sub = subs.find(isTvSubscription);
  if (!subs.length) { res.status(404).json({ error: "No Netflix subscription for this number" }); return; }
  if (!sub) {
    // Phone/PC household updates don't affect TVs, so they are not logged here.
    res.status(400).json({ error: "This customer has no TV profile (Phone/PC only). Phone/PC household updates never log a TV out, so there is nothing to log here." });
    return;
  }
  if (!sub.gmail) { res.status(400).json({ error: "This subscription has no Netflix account" }); return; }
  const s = await getCodeSettings();
  const accountEmail = String(sub.gmail).trim().toLowerCase();
  const warnings = await tvUpdateWarnings(s, accountEmail, phone, (req as any).tenantDb);
  const who = (req as any).currentUser?.username || "admin";
  const row = await TvHouseholdUpdate.create({
    accountEmail, product: sub.product || "", phone, customerName: sub.customerName || "", profileName: sub.profileName || "",
    status: "done", source: "admin", reason: warnings.map(w => `${w.kind}: ${w.text}`).join(" | "), decidedAt: new Date(), decidedBy: who,
  });
  res.json({ ok: true, row: tvRow(row), warnings });
});

router.post("/admin/household-code/tv-updates/:id/:action", async (req, res): Promise<void> => {
  const action = String(req.params.action);
  if (!["approve", "done", "reject"].includes(action)) { res.status(400).json({ error: "Unknown action" }); return; }
  const r = (await TvHouseholdUpdate.findById(String(req.params.id))) as any;
  if (!r) { res.status(404).json({ error: "Request not found" }); return; }
  if (r.status !== "pending") { res.status(409).json({ error: `Request is already ${r.status}` }); return; }
  const who = (req as any).currentUser?.username || (req as any).currentUser?.email || "admin";
  r.decidedAt = new Date();
  r.decidedBy = who;
  if (action === "reject") {
    r.status = "rejected";
  } else {
    r.status = "done";
    // "done" = the admin opened the link themselves; the customer just sees "updated".
    if (action === "done") r.linkUrl = "";
  }
  await r.save();
  res.json({ ok: true, row: tvRow(r) });
});

router.get("/admin/household-code/forward-confirmations", async (req, res): Promise<void> => {
  if (!(await mailboxConfigured())) {
    res.status(503).json({ error: "Mailbox not set." });
    return;
  }
  try {
    res.json({ confirmations: await forwardConfirmations(clampInt(req.query.days, 1, 30, 3), String(req.query.master || "")) });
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
    const [{ total, accounts, masters }, subs] = await Promise.all([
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
    const masterUsers = new Set((await getMasters(true)).map(m => m.user));
    const manual = new Map(((await MailboxAccount.find({ source: "manual" }).lean()) as any[]).map(r => [r.account, r.masterId]));
    const forwarding = accounts.map(a => ({
      ...a,
      inSubscriptions: byGmail.has(a.account),
      customers: byGmail.get(a.account)?.customers || 0,
      manualMasterId: manual.get(a.account) || "",
      otherReason: byGmail.has(a.account) ? "" : masterUsers.has(a.account) ? "master" : invStatus.get(a.account) || "unknown",
    }));
    // Your Netflix Gmails per master (capacity guide: 40-60 per master).
    const perMaster = masters.map(m => ({
      ...m,
      yourAccounts: forwarding.filter(f => f.inSubscriptions && f.masterId === m.id).length,
    }));
    res.json({
      days,
      totalMails: total,
      masters: perMaster,
      forwarding,
      missing: [...byGmail.values()].filter(g => !seen.has(g.gmail)).map(g => ({ ...g, manualMasterId: manual.get(g.gmail) || "" })).sort((a, b) => b.active - a.active),
      netflixAccountsTotal: byGmail.size,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Mailbox error: ${err?.message || "unknown"}` });
  }
});

export default router;
