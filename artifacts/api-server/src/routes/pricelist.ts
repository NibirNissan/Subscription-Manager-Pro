import { Router, type IRouter, Request, Response } from "express";
import mongoose from "mongoose";
import { PriceList } from "../models/PriceList";
import { requireAuth, requireAdmin, requirePermission, optionalAuth } from "../middlewares/requireAuth";
import { getPriceListModel } from "../lib/tenantDb";

const router: IRouter = Router();

function getPL(req: Request) {
  const db = (req as any).tenantDb;
  return db ? getPriceListModel(db) : PriceList;
}

router.get("/pricelist", optionalAuth, async (req, res): Promise<void> => {
  const items = await getPL(req).find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      price: item.price,
      details: item.details,
      createdAt: item.createdAt.toISOString(),
    })),
  );
});

router.post("/pricelist", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { productName, price, details } = req.body;
  if (!productName || price === undefined || price === null) {
    res.status(400).json({ error: "productName and price are required" });
    return;
  }
  const item = await getPL(req).create({ productName, price, details: details || "" });
  res.status(201).json({
    id: item._id,
    productName: (item as any).productName,
    price: (item as any).price,
    details: (item as any).details,
    createdAt: (item as any).createdAt.toISOString(),
  });
});

router.put("/pricelist/:id", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { productName, price, details } = req.body;
  const item = await getPL(req).findByIdAndUpdate(
    id,
    { productName, price, details },
    { new: true, runValidators: true },
  );
  if (!item) {
    res.status(404).json({ error: "Price list item not found" });
    return;
  }
  res.json({
    id: item._id,
    productName: (item as any).productName,
    price: (item as any).price,
    details: (item as any).details,
    createdAt: (item as any).createdAt.toISOString(),
  });
});

router.delete("/pricelist/:id", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const item = await getPL(req).findByIdAndDelete(id);
  if (!item) {
    res.status(404).json({ error: "Price list item not found" });
    return;
  }
  res.json({ message: "Deleted successfully" });
});

export default router;
