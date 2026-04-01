import { Router, type IRouter } from "express";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { requireAuth, requireSuperAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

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
