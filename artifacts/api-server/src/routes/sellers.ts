import { Router, type IRouter } from "express";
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

  const { businessName, logoUrl, phone } = req.body;
  if (!businessName || businessName.trim() === "") {
    res.status(400).json({ error: "Business name is required" });
    return;
  }

  const seller = await Seller.findByIdAndUpdate(
    currentUser.id,
    {
      businessName: businessName.trim(),
      logoUrl: (logoUrl || "").trim(),
      phone: (phone || "").trim(),
    },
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
    isSuperAdmin: (seller as any).isSuperAdmin || false,
  });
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
