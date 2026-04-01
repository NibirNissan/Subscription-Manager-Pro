import { Router, type IRouter } from "express";
import { Employee } from "../models/Employee";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.get("/employees", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.id;
  const employees = await Employee.find({ sellerId }).sort({ createdAt: -1 });
  res.json(
    employees.map((e: any) => ({
      id: e._id,
      username: e.username,
      displayName: e.displayName,
      createdAt: e.createdAt.toISOString(),
    }))
  );
});

router.post("/employees", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.id;
  const { username, password, displayName } = req.body;

  if (!username || !password || !displayName) {
    res.status(400).json({ error: "username, password, and displayName are required" });
    return;
  }

  const existing = await Employee.findOne({ username });
  if (existing) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }

  const employee = await Employee.create({ username, password, displayName, sellerId });
  res.status(201).json({
    id: employee._id,
    username: (employee as any).username,
    displayName: (employee as any).displayName,
    createdAt: (employee as any).createdAt.toISOString(),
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
