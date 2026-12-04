import bcrypt from "bcryptjs";
import { Router, type IRouter } from "express";
import { Employee } from "../models/Employee";
import { Seller } from "../models/Seller";
import { limitsFor } from "../lib/platform";
import { requireAuth, requireAdmin, EMPLOYEE_PERMISSIONS } from "../middlewares/requireAuth";

const router: IRouter = Router();

const VALID_PERMISSIONS: readonly string[] = EMPLOYEE_PERMISSIONS;

router.get("/employees", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.id;
  const employees = await Employee.find({ sellerId }).sort({ createdAt: -1 });
  res.json(
    employees.map((e: any) => ({
      id: e._id,
      username: e.username,
      displayName: e.displayName,
      permissions: Array.isArray(e.permissions) ? e.permissions : [],
      isViewOnly: e.isViewOnly || false,
      createdAt: e.createdAt.toISOString(),
    }))
  );
});

router.post("/employees", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.id;
  const { username, password, displayName, permissions, isViewOnly } = req.body;

  if (!username || !password || !displayName) {
    res.status(400).json({ error: "username, password, and displayName are required" });
    return;
  }

  const existing = await Employee.findOne({ username });
  if (existing) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }

  // Plan limit set on SaaS Network > Platform (0 = no limit).
  const { maxEmployees } = await limitsFor(await Seller.findById(sellerId).select("isSuperAdmin planType").lean());
  if (maxEmployees > 0 && (await Employee.countDocuments({ sellerId })) >= maxEmployees) {
    res.status(402).json({ error: `Your plan allows ${maxEmployees} employee account(s). Upgrade your plan to add more.`, requiresUpgrade: true });
    return;
  }

  const sanitizedPerms = Array.isArray(permissions)
    ? permissions.filter((p: string) => VALID_PERMISSIONS.includes(p))
    : [];

  if (typeof password !== "string" || password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const employee = await Employee.create({
    username,
    password: await bcrypt.hash(password, 12),
    displayName,
    sellerId,
    permissions: sanitizedPerms,
    isViewOnly: Boolean(isViewOnly),
  });
  res.status(201).json({
    id: employee._id,
    username: (employee as any).username,
    displayName: (employee as any).displayName,
    permissions: (employee as any).permissions || [],
    isViewOnly: (employee as any).isViewOnly || false,
    createdAt: (employee as any).createdAt.toISOString(),
  });
});

router.patch("/employees/:id/permissions", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.id;
  const { id } = req.params;
  const { permissions, isViewOnly } = req.body;

  if (!Array.isArray(permissions)) {
    res.status(400).json({ error: "permissions must be an array" });
    return;
  }

  const employee = await Employee.findOne({ _id: id, sellerId });
  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  const sanitized = permissions.filter((p: string) => VALID_PERMISSIONS.includes(p));
  const updateFields: any = { permissions: sanitized };
  if (typeof isViewOnly === "boolean") updateFields.isViewOnly = isViewOnly;

  const updated = await Employee.findByIdAndUpdate(id, { $set: updateFields }, { new: true });

  res.json({
    id: (updated as any)._id,
    username: (updated as any).username,
    displayName: (updated as any).displayName,
    permissions: (updated as any).permissions || [],
    isViewOnly: (updated as any).isViewOnly || false,
    createdAt: (updated as any).createdAt.toISOString(),
  });
});

router.delete("/employees/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.id;
  const { id } = req.params;

  const employee = await Employee.findOne({ _id: id, sellerId });
  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  await Employee.findByIdAndDelete(id);
  res.json({ message: "Employee deleted" });
});

export default router;
