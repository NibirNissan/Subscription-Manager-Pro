import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { getSubscriptionModel, getFinanceRecordModel } from "../lib/tenantDb";

const router: IRouter = Router();

router.get("/trash/subscriptions", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const subs = await Sub.find({ isDeleted: true }).sort({ deletedAt: -1 });
  const result = subs.map((s: any) => ({
    id: s._id.toString(),
    customerName: s.customerName,
    whatsappNumber: s.whatsappNumber,
    product: s.product,
    gmail: s.gmail,
    profileName: s.profileName,
    expiryDate: s.expiryDate ? new Date(s.expiryDate).toISOString() : null,
    price: s.price,
    deletedAt: s.deletedAt ? new Date(s.deletedAt).toISOString() : null,
    createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
  }));
  res.json(result);
});

router.get("/trash/finance", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const FinanceRecord = getFinanceRecordModel((req as any).tenantDb);
  const records = await FinanceRecord.find({ isDeleted: true }).sort({ deletedAt: -1 });
  const result = records.map((r: any) => ({
    id: r._id.toString(),
    customerName: r.customerName,
    gmail: r.gmail,
    profileName: r.profileName,
    product: r.product,
    price: r.price,
    type: r.type,
    date: r.date ? new Date(r.date).toISOString() : null,
    deletedAt: r.deletedAt ? new Date(r.deletedAt).toISOString() : null,
  }));
  res.json(result);
});

router.post("/trash/subscriptions/restore", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) { res.status(400).json({ error: "ids required" }); return; }
  const validIds = ids.filter((id: string) => mongoose.Types.ObjectId.isValid(id)).map((id: string) => new mongoose.Types.ObjectId(id));
  if (validIds.length === 0) { res.status(400).json({ error: "No valid ids" }); return; }
  await Sub.updateMany({ _id: { $in: validIds } }, { $set: { isDeleted: false, deletedAt: null } });
  res.json({ restored: validIds.length });
});

router.delete("/trash/subscriptions", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) { res.status(400).json({ error: "ids required" }); return; }
  const validIds = ids.filter((id: string) => mongoose.Types.ObjectId.isValid(id)).map((id: string) => new mongoose.Types.ObjectId(id));
  if (validIds.length === 0) { res.status(400).json({ error: "No valid ids" }); return; }
  await Sub.deleteMany({ _id: { $in: validIds }, isDeleted: true });
  res.json({ deleted: validIds.length });
});

router.post("/trash/finance/restore", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const FinanceRecord = getFinanceRecordModel((req as any).tenantDb);
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) { res.status(400).json({ error: "ids required" }); return; }
  const validIds = ids.filter((id: string) => mongoose.Types.ObjectId.isValid(id)).map((id: string) => new mongoose.Types.ObjectId(id));
  if (validIds.length === 0) { res.status(400).json({ error: "No valid ids" }); return; }
  await FinanceRecord.updateMany({ _id: { $in: validIds } }, { $set: { isDeleted: false, deletedAt: null } });
  res.json({ restored: validIds.length });
});

router.delete("/trash/finance", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const FinanceRecord = getFinanceRecordModel((req as any).tenantDb);
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) { res.status(400).json({ error: "ids required" }); return; }
  const validIds = ids.filter((id: string) => mongoose.Types.ObjectId.isValid(id)).map((id: string) => new mongoose.Types.ObjectId(id));
  if (validIds.length === 0) { res.status(400).json({ error: "No valid ids" }); return; }
  await FinanceRecord.deleteMany({ _id: { $in: validIds }, isDeleted: true });
  res.json({ deleted: validIds.length });
});

router.delete("/trash/empty", requireAuth, requirePermission("trash"), async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const FinanceRecord = getFinanceRecordModel((req as any).tenantDb);
  const [subsResult, finResult] = await Promise.all([
    Sub.deleteMany({ isDeleted: true }),
    FinanceRecord.deleteMany({ isDeleted: true }),
  ]);
  res.json({ deletedSubscriptions: subsResult.deletedCount, deletedFinanceRecords: finResult.deletedCount });
});

export default router;
