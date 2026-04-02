import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { requireAuth, requireSuperAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.patch("/sellers/branding", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Only admin accounts can update branding" });
    return;
  }

  const { businessName, logoUrl, phone, email } = req.body;
  if (!businessName || businessName.trim() === "") {
    res.status(400).json({ error: "Business name is required" });
    return;
  }

  if (email !== undefined && email.trim()) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailRegex.test(normalizedEmail)) {
      res.status(400).json({ error: "Please enter a valid email address" });
      return;
    }
    const taken = await Seller.findOne({ email: normalizedEmail, _id: { $ne: currentUser.id } });
    if (taken) {
      res.status(400).json({ error: "This email is already used by another account" });
      return;
    }
  }

  const updateData: Record<string, string> = {
    businessName: businessName.trim(),
    logoUrl: (logoUrl || "").trim(),
    phone: (phone || "").trim(),
  };
  if (email !== undefined) updateData.email = email.trim().toLowerCase();

  const seller = await Seller.findByIdAndUpdate(
    currentUser.id,
    updateData,
    { new: true }
  );

  if (!seller) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  res.json({
    id: (seller as any)._id,
    username: (seller as any).username,
    role: "admin",
    displayName: (seller as any).displayName,
    businessName: (seller as any).businessName,
    logoUrl: (seller as any).logoUrl || "",
    phone: (seller as any).phone || "",
    email: (seller as any).email || "",
    isSuperAdmin: (seller as any).isSuperAdmin || false,
  });
});

router.patch("/sellers/password", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Only admin accounts can change password" });
    return;
  }

  const { newPassword, confirmPassword } = req.body;
  if (!newPassword || !confirmPassword) {
    res.status(400).json({ error: "Both password fields are required" });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: "Passwords do not match" });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const hashed = await bcrypt.hash(newPassword, 12);
  const seller = await Seller.findByIdAndUpdate(
    currentUser.id,
    { password: hashed },
    { new: true }
  );

  if (!seller) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  res.json({ message: "Password updated successfully" });
});

router.get("/sellers/categories", requireAuth, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.sellerId;
  const seller = await Seller.findById(sellerId);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  const categories = ((seller as any).categories || []).sort((a: any, b: any) => a.order - b.order);
  res.json(categories.map((c: any) => ({
    id: c._id.toString(),
    name: c.name,
    slotCount: c.slotCount,
    isShared: c.isShared,
    order: c.order,
  })));
});

router.put("/sellers/categories", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Only admin accounts can manage categories" });
    return;
  }

  const { categories } = req.body;
  if (!Array.isArray(categories)) {
    res.status(400).json({ error: "categories must be an array" });
    return;
  }

  for (const cat of categories) {
    if (!cat.name || typeof cat.name !== "string" || cat.name.trim() === "") {
      res.status(400).json({ error: "Each category must have a non-empty name" });
      return;
    }
    if (cat.slotCount !== undefined && (isNaN(cat.slotCount) || cat.slotCount < 1 || cat.slotCount > 100)) {
      res.status(400).json({ error: `Slot count for "${cat.name}" must be between 1 and 100` });
      return;
    }
  }

  const names = categories.map((c: any) => c.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) {
    res.status(400).json({ error: "Category names must be unique" });
    return;
  }

  const normalized = categories.map((c: any, i: number) => ({
    name: c.name.trim(),
    slotCount: Number(c.slotCount) || 1,
    isShared: Boolean(c.isShared),
    order: i,
  }));

  const seller = await Seller.findByIdAndUpdate(
    currentUser.sellerId,
    { $set: { categories: normalized } },
    { new: true }
  );

  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const saved = ((seller as any).categories || []).map((c: any) => ({
    id: c._id.toString(),
    name: c.name,
    slotCount: c.slotCount,
    isShared: c.isShared,
    order: c.order,
  }));

  res.json(saved);
});

router.get("/saas/sellers", requireAuth, requireSuperAdmin, async (_req, res): Promise<void> => {
  const sellers = await Seller.find().sort({ createdAt: -1 });

  const result = await Promise.all(
    sellers.map(async (s: any) => {
      const employeeCount = await Employee.countDocuments({ sellerId: s._id });
      return {
        id: s._id,
        username: s.username,
        displayName: s.displayName,
        businessName: s.businessName,
        email: s.email || "",
        phone: s.phone,
        estimatedCustomers: s.estimatedCustomers,
        isSuperAdmin: s.isSuperAdmin,
        employeeCount,
        createdAt: s.createdAt.toISOString(),
      };
    })
  );

  res.json(result);
});

export default router;
