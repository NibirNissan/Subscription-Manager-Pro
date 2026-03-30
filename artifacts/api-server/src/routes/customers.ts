import { Router, type IRouter } from "express";
import { db, customersTable } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.get("/customers", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const customers = await db
    .select()
    .from(customersTable)
    .orderBy(customersTable.firstSeen);

  res.json(
    customers.map((c) => ({
      id: c.id,
      name: c.name,
      whatsappNumber: c.whatsappNumber,
      firstSeen: c.firstSeen.toISOString(),
      isActive: c.isActive,
    }))
  );
});

export default router;
