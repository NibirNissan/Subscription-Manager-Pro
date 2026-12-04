import { Router, type IRouter } from "express";
import { requireAuth, requireSuperAdmin, requireSuperPermission, requirePermission } from "../middlewares/requireAuth";
import { GlobalSettings } from "../models/GlobalSettings";

const router: IRouter = Router();

router.get("/settings/payment-numbers", async (_req, res): Promise<void> => {
  const settings = await GlobalSettings.findOne({}).lean() as any;
  res.json({
    bkashNumber: settings?.bkashNumber || "",
    nagadNumber: settings?.nagadNumber || "",
  });
});

router.patch("/saas/settings/payment-numbers", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { bkashNumber, nagadNumber } = req.body;
  if (bkashNumber === undefined && nagadNumber === undefined) {
    res.status(400).json({ error: "At least one field required" });
    return;
  }
  const update: Record<string, any> = { updatedAt: new Date() };
  if (bkashNumber !== undefined) update.bkashNumber = String(bkashNumber).trim();
  if (nagadNumber !== undefined) update.nagadNumber = String(nagadNumber).trim();

  await GlobalSettings.findOneAndUpdate({}, { $set: update }, { upsert: true, new: true });
  res.json({ success: true });
});

router.get("/saas/settings/payment-numbers", requireAuth, requireSuperPermission("saas"), async (_req, res): Promise<void> => {
  const settings = await GlobalSettings.findOne({}).lean() as any;
  res.json({
    bkashNumber: settings?.bkashNumber || "",
    nagadNumber: settings?.nagadNumber || "",
  });
});

export default router;
