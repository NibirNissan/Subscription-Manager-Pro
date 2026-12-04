import { Router, type IRouter, Request, Response } from "express";
import mongoose from "mongoose";
import { Product } from "../models/Product";
import { requireAuth, requireAdmin, requirePermission, optionalAuth } from "../middlewares/requireAuth";
import { getProductModel } from "../lib/tenantDb";

const router: IRouter = Router();

// Product image: an http(s) URL, or empty for none.
function cleanImageUrl(v: unknown): string | null {
  if (v === undefined || v === null) return "";
  const s = String(v).trim();
  if (!s) return "";
  if (s.length > 2000 || !/^https?:\/\/\S+$/i.test(s)) return null;
  return s;
}

function getProd(req: Request) {
  const db = (req as any).tenantDb;
  return db ? getProductModel(db) : Product;
}

router.get("/products", optionalAuth, async (req, res): Promise<void> => {
  const items = await getProd(req).find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      description: item.description,
      price: item.price,
      category: item.category,
      imageUrl: item.imageUrl || "",
      createdAt: item.createdAt.toISOString(),
    })),
  );
});

router.post("/products", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { productName, description, price, category } = req.body;
  if (!productName || price === undefined || price === null) {
    res.status(400).json({ error: "productName and price are required" });
    return;
  }
  const imageUrl = cleanImageUrl(req.body.imageUrl);
  if (imageUrl === null) {
    res.status(400).json({ error: "Image URL must start with http:// or https://" });
    return;
  }
  const item = await getProd(req).create({
    productName,
    description: description || "",
    price,
    category: category || "General",
    imageUrl,
  });
  res.status(201).json({
    id: item._id,
    productName: (item as any).productName,
    description: (item as any).description,
    price: (item as any).price,
    category: (item as any).category,
    imageUrl: (item as any).imageUrl || "",
    createdAt: (item as any).createdAt.toISOString(),
  });
});

router.put("/products/:id", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const { productName, description, price, category } = req.body;
  const update: Record<string, unknown> = { productName, description, price, category };
  if (req.body.imageUrl !== undefined) {
    const imageUrl = cleanImageUrl(req.body.imageUrl);
    if (imageUrl === null) {
      res.status(400).json({ error: "Image URL must start with http:// or https://" });
      return;
    }
    update.imageUrl = imageUrl;
  }
  const item = await getProd(req).findByIdAndUpdate(
    id,
    update,
    { new: true, runValidators: true },
  );
  if (!item) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json({
    id: item._id,
    productName: (item as any).productName,
    description: (item as any).description,
    price: (item as any).price,
    category: (item as any).category,
    imageUrl: (item as any).imageUrl || "",
    createdAt: (item as any).createdAt.toISOString(),
  });
});

router.delete("/products/:id", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const item = await getProd(req).findByIdAndDelete(id);
  if (!item) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json({ message: "Deleted successfully" });
});

router.post("/products/bulk-action", requireAuth, requirePermission("pricing"), async (req, res): Promise<void> => {
  const { action, ids } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: "ids required" });
    return;
  }

  const validIds = ids.filter((id: string) => mongoose.Types.ObjectId.isValid(id));

  if (validIds.length === 0) {
    res.status(400).json({ error: "No valid ids" });
    return;
  }

  if (action === "delete") {
    await getProd(req).deleteMany({ _id: { $in: validIds.map((id: string) => new mongoose.Types.ObjectId(id)) } });
    res.json({ deleted: validIds.length });
  } else {
    res.status(400).json({ error: "Invalid action" });
  }
});

export default router;
