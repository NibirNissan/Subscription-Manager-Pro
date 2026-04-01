import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { PriceList } from "../models/PriceList";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.get("/pricelist", async (_req, res): Promise<void> => {
  const items = await PriceList.find().sort({ createdAt: 1 });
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

router.post("/pricelist", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { productName, price, details } = req.body;
  if (!productName || price === undefined || price === null) {
    res.status(400).json({ error: "productName and price are required" });
    return;
  }
  const item = await PriceList.create({ productName, price, details: details || "" });
  res.status(201).json({
    id: item._id,
    productName: item.productName,
    price: item.price,
    details: item.details,
    createdAt: item.createdAt.toISOString(),
  });
});

router.put("/pricelist/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { productName, price, details } = req.body;
  const item = await PriceList.findByIdAndUpdate(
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
    productName: item.productName,
    price: item.price,
    details: item.details,
    createdAt: item.createdAt.toISOString(),
  });
});

router.delete("/pricelist/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const item = await PriceList.findByIdAndDelete(id);
  if (!item) {
    res.status(404).json({ error: "Price list item not found" });
    return;
  }
  res.json({ message: "Deleted successfully" });
});

export default router;
