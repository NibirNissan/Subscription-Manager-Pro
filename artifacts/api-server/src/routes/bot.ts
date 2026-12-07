import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { BotAgent } from "../models/BotAgent";
import { Seller } from "../models/Seller";
import { getTenantConnection, getBotJobModel, getBotEventModel, getSubscriptionModel } from "../lib/tenantDb";

// WhatsApp bot on the owner's PC, driven from the portal.
// Admin side: /bot/* (portal login). Bot side: /bot/agent/* (bot token made in the portal).
const router: IRouter = Router();

const ONLINE_MS = 90_000;
const SEND_KINDS = ["queue", "daily", "followup"];
const ALL_KINDS = [...SEND_KINDS, "preview", "check"];
// A job the bot has not picked up within this time is dropped, so an old click never sends by surprise.
const STALE_QUEUED_MS = 6 * 3600_000;

const hash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
const dhakaDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");

export const PACE_LIMITS = { gapMin: 15, gapMax: 600, capMin: 1, capMax: 100 };
function paceOf(a: any) {
  const gapMin = Math.min(PACE_LIMITS.gapMax, Math.max(PACE_LIMITS.gapMin, Math.round(Number(a?.gapMin ?? 30)) || 30));
  const gapMax = Math.min(PACE_LIMITS.gapMax, Math.max(gapMin, Math.round(Number(a?.gapMax ?? 90)) || 90));
  const dailyCap = Math.min(PACE_LIMITS.capMax, Math.max(PACE_LIMITS.capMin, Math.round(Number(a?.dailyCap ?? 40)) || 40));
  return { gapMin, gapMax, dailyCap };
}

function agentView(a: any) {
  const online = Boolean(a?.lastSeen && Date.now() - new Date(a.lastSeen).getTime() < ONLINE_MS);
  return {
    hasToken: Boolean(a?.tokenHash),
    tokenCreatedAt: a?.tokenCreatedAt ?? null,
    online,
    lastSeen: a?.lastSeen ?? null,
    waState: online ? a?.waState || "unknown" : "unknown",
    waCheckedAt: a?.waCheckedAt ?? null,
    busy: online ? Boolean(a?.busy) : false,
    version: a?.version || "",
    pace: paceOf(a),
  };
}

function jobView(j: any) {
  if (!j) return null;
  return {
    id: String(j._id),
    kind: j.kind,
    status: j.status,
    createdAt: j.createdAt,
    startedAt: j.startedAt,
    finishedAt: j.finishedAt,
    cancelRequested: Boolean(j.cancelRequested),
    needsQr: Boolean(j.needsQr),
    plan: j.plan ?? null,
    progress: j.progress ?? { done: 0, total: 0, current: "" },
    items: (j.items || []).slice(-200),
    summary: j.summary || "",
    error: j.error || "",
    ...(j.kind === "promo" ? { message: j.message || "", recipients: j.recipients || [] } : {}),
  };
}

// Same rules as the bot's normalizePhone: BD numbers become 8801XXXXXXXXX, "+" numbers abroad are kept, anything else is null.
export function promoPhone(v: unknown): string | null {
  const raw = String(v ?? "").trim();
  let p = raw.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6)).replace(/\D/g, "");
  if (p.startsWith("00")) p = p.slice(2);
  if (/^01\d{9}$/.test(p)) p = "88" + p;
  if (/^1[3-9]\d{8}$/.test(p)) p = "880" + p;
  if (raw.startsWith("+") && !p.startsWith("880") && /^[1-9][0-9]{7,14}$/.test(p)) return p;
  return /^8801[3-9]\d{8}$/.test(p) ? p : null;
}
export const PROMO_MAX = 300;

async function dropStale(Job: mongoose.Model<any>) {
  await Job.updateMany(
    { status: "queued", createdAt: { $lt: new Date(Date.now() - STALE_QUEUED_MS) } },
    { $set: { status: "cancelled", finishedAt: new Date(), error: "The bot did not pick this up within 6 hours (PC off?)." } },
  );
}

// Creates a job unless one of the same group is already waiting or running. Exported for the reminder list's "Send via Bot".
export async function createBotJob(db: mongoose.Connection, kind: string, createdBy: string) {
  const Job = getBotJobModel(db);
  await dropStale(Job);
  const group = SEND_KINDS.includes(kind) ? SEND_KINDS : [kind];
  const active = await Job.findOne({ kind: { $in: group }, status: { $in: ["queued", "running"] } }).lean();
  if (active) return { job: active, created: false };
  const job = await Job.create({ kind, createdBy });
  return { job: job.toObject(), created: true };
}

// ---------- Admin ----------
router.use("/bot", (req, res, next) => (req.path.startsWith("/agent/") ? next() : requireAuth(req, res, next)));
router.use("/bot", (req, res, next) => (req.path.startsWith("/agent/") ? next() : requirePermission("whatsapp_bot")(req, res, next)));

router.get("/bot/overview", async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const sellerId = (req as any).currentUser.sellerId;
  const Job = getBotJobModel(db);
  const Event = getBotEventModel(db);
  const Sub = getSubscriptionModel(db);
  await dropStale(Job);

  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.day || "")) ? String(req.query.day) : dhakaDay(new Date());
  const since = dhakaDay(new Date(Date.now() - 13 * 86400_000));

  const [agent, active, recent, preview, perDay, dayEvents, replies, queued] = await Promise.all([
    BotAgent.findOne({ sellerId }).lean(),
    Job.find({ status: { $in: ["queued", "running"] } }).sort({ createdAt: 1 }).lean(),
    Job.find({ kind: { $ne: "preview" } }).sort({ createdAt: -1 }).limit(10).lean(),
    Job.findOne({ kind: "preview", status: "done" }).sort({ finishedAt: -1 }).lean(),
    Event.aggregate([
      { $match: { day: { $gte: since } } },
      { $group: { _id: { day: "$day", type: "$type" }, n: { $sum: 1 } } },
    ]),
    Event.find({ day }).sort({ at: -1 }).limit(500).lean(),
    Event.find({ type: "reply", day: { $gte: since } }).sort({ at: -1 }).limit(200).lean(),
    Sub.countDocuments({ botQueuedAt: { $gte: new Date(Date.now() - 72 * 3600_000) }, followUpStatus: "Pending", isDeleted: { $ne: true }, isCancelled: { $ne: true } }),
  ]);

  const days: Record<string, Record<string, number>> = {};
  for (const r of perDay as any[]) {
    days[r._id.day] ??= {};
    days[r._id.day][r._id.type] = r.n;
  }
  const ev = (e: any) => ({ at: e.at, day: e.day, type: e.type, name: e.name, phone: e.phone, products: e.products, replyKind: e.replyKind, detail: e.detail });

  res.json({
    agent: agentView(agent),
    activeJobs: (active as any[]).map(jobView),
    recentJobs: (recent as any[]).map(jobView),
    preview: jobView(preview),
    perDay: Object.entries(days).sort((a, b) => b[0].localeCompare(a[0])).map(([d, counts]) => ({ day: d, counts })),
    day,
    dayEvents: (dayEvents as any[]).map(ev),
    replies: (replies as any[]).map(ev),
    queuedCount: queued,
  });
});

router.post("/bot/jobs", async (req, res): Promise<void> => {
  const kind = String(req.body?.kind || "");
  if (!ALL_KINDS.includes(kind)) {
    res.status(400).json({ error: "Unknown job" });
    return;
  }
  const { job, created } = await createBotJob((req as any).tenantDb, kind, (req as any).currentUser.username || "");
  res.status(created ? 201 : 200).json({ created, job: jobView(job) });
});

// Promotional message to customers picked on the Customers page (e.g. cancelled ones). The bot sends it one by one
// with the same pace and daily limit as renewals, and skips anyone who got a promo in the last 7 days.
router.post("/bot/promo", async (req, res): Promise<void> => {
  const message = typeof req.body?.message === "string" ? req.body.message.replace(/\r/g, "").trim() : "";
  if (!message || message.length > 2000) {
    res.status(400).json({ error: message ? "Message is too long (2000 characters max)." : "Write a message first." });
    return;
  }
  const list = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
  const seen = new Set<string>();
  const recipients: { name: string; phone: string }[] = [];
  const skipped: { name: string; phone: string; reason: string }[] = [];
  for (const r of list.slice(0, 2000)) {
    const name = str(r?.name, 120);
    const rawPhone = str(r?.phone, 40);
    const phone = promoPhone(rawPhone);
    if (!phone) { skipped.push({ name, phone: rawPhone, reason: "No WhatsApp number" }); continue; }
    if (seen.has(phone)) continue;
    seen.add(phone);
    if (recipients.length >= PROMO_MAX) { skipped.push({ name, phone: rawPhone, reason: `Over ${PROMO_MAX} in one go` }); continue; }
    recipients.push({ name, phone });
  }
  if (!recipients.length) {
    res.status(400).json({ error: "None of these customers has a WhatsApp number the bot can use.", skipped });
    return;
  }
  const Job = getBotJobModel((req as any).tenantDb);
  await dropStale(Job);
  const busy = await Job.findOne({ kind: "promo", status: { $in: ["queued", "running"] } }).lean();
  if (busy) {
    res.status(409).json({ error: "A promo message is already waiting or being sent. Stop it on the WhatsApp Bot page or wait for it to finish.", skipped });
    return;
  }
  const job = await Job.create({ kind: "promo", createdBy: (req as any).currentUser.username || "", message, recipients });
  res.status(201).json({ job: jobView(job.toObject()), queued: recipients.length, skipped });
});

router.post("/bot/jobs/:id/cancel", async (req, res): Promise<void> => {
  const Job = getBotJobModel((req as any).tenantDb);
  if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
    res.status(400).json({ error: "Bad id" });
    return;
  }
  const j: any = await Job.findById(String(req.params.id));
  if (!j) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (j.status === "queued") {
    j.status = "cancelled";
    j.finishedAt = new Date();
  } else if (j.status === "running") {
    const agent: any = await BotAgent.findOne({ sellerId: (req as any).currentUser.sellerId }).lean();
    if (agentView(agent).online) {
      j.cancelRequested = true; // the bot stops before the next customer
    } else {
      j.status = "cancelled"; // the bot is gone, nothing will finish it
      j.finishedAt = new Date();
    }
  }
  await j.save();
  res.json({ job: jobView(j.toObject()) });
});

router.post("/bot/settings", async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.sellerId;
  const pace = paceOf(req.body || {});
  await BotAgent.updateOne({ sellerId }, { $set: pace }, { upsert: true });
  res.json({ pace });
});

// A new token replaces the old one, so a lost or leaked token can be cut off here.
router.post("/bot/token", requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.sellerId;
  const token = "sbot_" + crypto.randomBytes(24).toString("base64url");
  await BotAgent.updateOne(
    { sellerId },
    { $set: { tokenHash: hash(token), tokenCreatedAt: new Date(), lastSeen: null } },
    { upsert: true },
  );
  res.json({ token });
});

// ---------- Bot ----------
async function requireBot(req: Request, res: Response, next: NextFunction): Promise<void> {
  const h = String(req.headers.authorization || "");
  const token = h.startsWith("Bot ") ? h.slice(4).trim() : "";
  if (!token.startsWith("sbot_")) {
    res.status(401).json({ error: "Bot token missing" });
    return;
  }
  const agent: any = await BotAgent.findOne({ tokenHash: hash(token) });
  if (!agent) {
    res.status(401).json({ error: "Bot token not valid (made a new one?)" });
    return;
  }
  const seller: any = await Seller.findById(agent.sellerId);
  if (!seller || seller.suspended) {
    res.status(403).json({ error: "Seller not active" });
    return;
  }
  (req as any).botAgent = agent;
  (req as any).tenantDb = await getTenantConnection(seller.tenantMongoUri);
  next();
}

router.use("/bot/agent", requireBot);

router.post("/bot/agent/heartbeat", async (req, res): Promise<void> => {
  const agent = (req as any).botAgent;
  const set: any = { lastSeen: new Date(), busy: Boolean(req.body?.busy), version: str(req.body?.version, 40) };
  if (["ready", "qr", "closed", "unknown"].includes(req.body?.waState)) {
    set.waState = req.body.waState;
    if (req.body.waState !== "unknown" && req.body.waState !== "closed") set.waCheckedAt = new Date();
  }
  await BotAgent.updateOne({ _id: agent._id }, { $set: set });
  res.json({ ok: true });
});

// Sent when the bot starts: a job it was running before a crash or shutdown is closed.
router.post("/bot/agent/hello", async (req, res): Promise<void> => {
  const Job = getBotJobModel((req as any).tenantDb);
  const r = await Job.updateMany(
    { status: "running" },
    { $set: { status: "failed", finishedAt: new Date(), error: "The bot restarted while this was running (PC off or closed?)." } },
  );
  await BotAgent.updateOne({ _id: (req as any).botAgent._id }, { $set: { lastSeen: new Date(), version: str(req.body?.version, 40), busy: false } });
  res.json({ closed: r.modifiedCount ?? 0 });
});

// Takes the oldest waiting job and marks it running.
router.post("/bot/agent/claim", async (req, res): Promise<void> => {
  const Job = getBotJobModel((req as any).tenantDb);
  await dropStale(Job);
  const j = await Job.findOneAndUpdate(
    { status: "queued" },
    { $set: { status: "running", startedAt: new Date() } },
    { sort: { createdAt: 1 }, new: true },
  ).lean();
  await BotAgent.updateOne({ _id: (req as any).botAgent._id }, { $set: { lastSeen: new Date() } });
  res.json({ job: jobView(j), pace: paceOf((req as any).botAgent) });
});

router.post("/bot/agent/jobs/:id", async (req, res): Promise<void> => {
  const Job = getBotJobModel((req as any).tenantDb);
  if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
    res.status(400).json({ error: "Bad id" });
    return;
  }
  const b = req.body || {};
  const set: any = {};
  const push: any = {};
  if (["running", "done", "failed", "cancelled"].includes(b.status)) {
    set.status = b.status;
    if (b.status !== "running") set.finishedAt = new Date();
  }
  if (b.plan !== undefined) set.plan = b.plan;
  if (b.progress) set.progress = { done: Number(b.progress.done) || 0, total: Number(b.progress.total) || 0, current: str(b.progress.current, 200) };
  if (b.needsQr !== undefined) set.needsQr = Boolean(b.needsQr);
  if (b.summary !== undefined) set.summary = str(b.summary, 4000);
  if (b.error !== undefined) set.error = str(b.error, 1000);
  if (Array.isArray(b.items) && b.items.length) {
    push.items = {
      $each: b.items.slice(0, 100).map((i: any) => ({ name: str(i.name, 120), phone: str(i.phone, 40), result: str(i.result, 40), detail: str(i.detail, 500), at: new Date() })),
    };
  }
  const update: any = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(push).length) update.$push = push;
  const j: any = await Job.findOneAndUpdate({ _id: req.params.id, status: { $in: ["running", "queued"] } }, update, { new: true }).lean();
  res.json({ ok: Boolean(j), cancelRequested: Boolean(j?.cancelRequested) });
});

router.post("/bot/agent/events", async (req, res): Promise<void> => {
  const Event = getBotEventModel((req as any).tenantDb);
  // The bot takes back its own earlier rows that turned out wrong (e.g. "Not on WhatsApp" for a number it later reached).
  let retracted = 0;
  if (Array.isArray(req.body?.retract) && req.body.retract.length) {
    const uids = req.body.retract.filter((u: unknown) => typeof u === "string").slice(0, 200);
    const r = await Event.deleteMany({ uid: { $in: uids }, type: { $in: ["no-chat", "failed"] } });
    retracted = r.deletedCount ?? 0;
  }
  const list = Array.isArray(req.body?.events) ? req.body.events.slice(0, 1000) : [];
  const docs = list
    .filter((e: any) => typeof e?.uid === "string" && e.uid && typeof e?.type === "string" && !isNaN(Date.parse(e.at)))
    .map((e: any) => {
      const at = new Date(e.at);
      return {
        uid: str(e.uid, 200),
        at,
        day: /^\d{4}-\d{2}-\d{2}$/.test(e.day) ? e.day : dhakaDay(at),
        type: str(e.type, 30),
        name: str(e.name, 120),
        phone: str(e.phone, 40),
        products: Array.isArray(e.products) ? e.products.slice(0, 10).map((p: any) => str(p, 80)) : [],
        replyKind: str(e.replyKind, 30),
        detail: str(e.detail, 500),
        jobId: str(e.jobId, 40),
      };
    });
  let inserted = 0;
  if (docs.length) {
    try {
      const r = await Event.insertMany(docs, { ordered: false });
      inserted = r.length;
    } catch (err: any) {
      // Duplicates (already uploaded) are expected; count the rest.
      inserted = err?.insertedDocs?.length ?? err?.result?.insertedCount ?? 0;
    }
  }
  res.json({ received: docs.length, inserted, retracted });
});

export default router;
