import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin } from "../middlewares/requireAuth";
import { HouseholdCodeSettings, HouseholdCodeLog, getCodeSettings } from "../models/HouseholdCode";
import { mailboxConfigured, mailboxUser, mailboxHealth } from "../lib/codeMailbox";
import { corePhoneDigits } from "../lib/rateLimit";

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
      result: r.result,
      code: r.code,
      detail: r.detail,
      ip: r.ip,
    })),
  });
});

export default router;
