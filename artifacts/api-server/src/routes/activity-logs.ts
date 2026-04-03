import { Router, type IRouter } from "express";
import { ActivityLog } from "../models/ActivityLog";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.get("/activity-logs", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const { search, date, limit = "200" } = req.query;

  const query: any = { sellerId: user.sellerId || user.id };

  if (search && String(search).trim()) {
    query.employeeName = { $regex: String(search).trim(), $options: "i" };
  }

  if (date && String(date).trim()) {
    const d = new Date(String(date).trim());
    if (!isNaN(d.getTime())) {
      const nextDay = new Date(d);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      query.timestamp = { $gte: d, $lt: nextDay };
    }
  }

  const logs = await ActivityLog.find(query)
    .sort({ timestamp: -1 })
    .limit(Number(limit));

  res.json(logs);
});

router.post("/activity-logs", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  const { action, details } = req.body;

  if (!action) {
    res.status(400).json({ error: "action is required" });
    return;
  }

  const ip =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    "";
  const ua = req.headers["user-agent"] || "";
  const device = /mobile|android|iphone|ipad|tablet/i.test(ua) ? "Mobile" : "Desktop";

  const log = await ActivityLog.create({
    sellerId: user.sellerId || user.id,
    employeeId: user.id,
    employeeName: user.displayName || user.username,
    role: user.role,
    action,
    details: details || "",
    ip,
    device,
  });

  res.status(201).json(log);
});

router.delete("/activity-logs/clear-all", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const user = (req as any).currentUser;
  await ActivityLog.deleteMany({ sellerId: user.sellerId || user.id });
  res.json({ message: "All logs cleared" });
});

router.delete("/activity-logs/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  await ActivityLog.findByIdAndDelete(req.params.id);
  res.json({ message: "Log deleted" });
});

export default router;
