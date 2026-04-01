import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { Product } from "../models/Product";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.get("/products", async (_req, res): Promise<void> => {
  const items = await Product.find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      description: item.description,
      price: item.price,
      category: item.category,
      createdAt: item.createdAt.toISOString(),
    })),
  );
});

router.post("/products", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { productName, description, price, category } = req.body;
  if (!productName || price === undefined || price === null) {
    res.status(400).json({ error: "productName and price are required" });
    return;
  }
  const item = await Product.create({
    productName,
    description: description || "",
    price,
    category: category || "General",
  });
  res.status(201).json({
    id: item._id,
    productName: item.productName,
    description: item.description,
    price: item.price,
    category: item.category,
    createdAt: item.createdAt.toISOString(),
  });
});

router.put("/products/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { productName, description, price, category } = req.body;
  const item = await Product.findByIdAndUpdate(
    id,
    { productName, description, price, category },
    { new: true, runValidators: true },
  );
  if (!item) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json({
    id: item._id,
    productName: item.productName,
    description: item.description,
    price: item.price,
    category: item.category,
    createdAt: item.createdAt.toISOString(),
  });
});

router.delete("/products/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const item = await Product.findByIdAndDelete(id);
  if (!item) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json({ message: "Deleted successfully" });
});

export default router;
