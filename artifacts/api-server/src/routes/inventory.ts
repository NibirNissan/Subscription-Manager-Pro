import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { getAccountInventoryModel, getSubscriptionModel } from "../lib/tenantDb";
import { Seller } from "../models/Seller";

const router: IRouter = Router();

function isValidId(id: string) {
  return mongoose.Types.ObjectId.isValid(id);
}

async function enrichWithSlots(accounts: any[], Sub: any) {
  if (accounts.length === 0) return [];

  // Pre-filter by the set of unique emails to reduce pipeline input
  const targetEmails = [...new Set(accounts.map(a => a.loginEmail.trim().toLowerCase()))];

  // Aggregate by composite key (email + product) so the same email used across
  // multiple products (e.g. Netflix vs Prime Video) gets separate slot counts.
  // Also counts TV vs Mobile/PC devices within each account in a single pass.
  const usageCounts: { _id: { email: string; product: string }; count: number; tvCount: number }[] =
    await Sub.aggregate([
      {
        $match: {
          isDeleted: { $ne: true },
          isCancelled: { $ne: true },
        },
      },
      {
        $addFields: {
          normalizedGmail: {
            $toLower: { $trim: { input: { $ifNull: ["$gmail", ""] } } },
          },
          normalizedProduct: {
            $toLower: { $trim: { input: { $ifNull: ["$product", ""] } } },
          },
        },
      },
      {
        // Pre-filter: only emails that appear in inventory
        $match: { normalizedGmail: { $in: targetEmails } },
      },
      {
        $group: {
          _id: { email: "$normalizedGmail", product: "$normalizedProduct" },
          count: { $sum: 1 },
          tvCount: {
            $sum: {
              $cond: {
                if: {
                  $or: [
                    { $in: ["$deviceType", ["TV", "TV+All"]] },
                    {
                      $regexMatch: {
                        input: { $ifNull: ["$deviceName", ""] },
                        regex: "tv",
                        options: "i",
                      },
                    },
                  ],
                },
                then: 1,
                else: 0,
              },
            },
          },
        },
      },
    ]);

  // Build composite key map: "email::product" → { count, tvCount }
  const countMap = new Map<string, { count: number; tvCount: number }>();
  for (const row of usageCounts) {
    countMap.set(`${row._id.email}::${row._id.product}`, {
      count: row.count,
      tvCount: row.tvCount,
    });
  }

  return accounts.map(acc => {
    const email = acc.loginEmail.trim().toLowerCase();
    const product = acc.product.trim().toLowerCase();
    const entry = countMap.get(`${email}::${product}`) ?? { count: 0, tvCount: 0 };
    const usedSlots = entry.count;
    const tvCount = entry.tvCount;
    const mobilePcCount = usedSlots - tvCount;
    const total = acc.totalSlots ?? 1;
    const available = Math.max(0, total - usedSlots); // safety-locked at 0
    return {
      id: acc._id,
      product: acc.product,
      loginEmail: acc.loginEmail,
      password: acc.password,
      totalSlots: total,
      usedSlots,
      availableSlots: available,
      tvCount,
      mobilePcCount,
      status: usedSlots >= total ? "Full" : "Available",
      notes: acc.notes || "",
      isDead: (acc as any).isDead ?? false,
      createdAt: acc.createdAt,
    };
  });
}

router.get("/inventory", requireAuth, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);

  const { product, q } = req.query as { product?: string; q?: string };
  const filter: any = {};
  if (product) filter.product = product;
  if (q) filter.loginEmail = { $regex: q, $options: "i" };

  const accounts = await Inv.find(filter).sort({ product: 1, loginEmail: 1 }).lean();
  const enriched = await enrichWithSlots(accounts, Sub);
  res.json(enriched);
});

router.get("/inventory/suggest", requireAuth, async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);

  const { product, q } = req.query as { product?: string; q?: string };
  if (!product) { res.json([]); return; }

  const filter: any = { product };
  if (q && q.length > 0) {
    filter.loginEmail = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  }

  // Exclude dead accounts from suggestions
  filter.isDead = { $ne: true };

  const accounts = await Inv.find(filter).sort({ loginEmail: 1 }).limit(20).lean();
  const enriched = await enrichWithSlots(accounts, Sub);

  // Only return accounts that have at least one available slot — never show Full accounts
  const available = enriched.filter(a => a.status === "Available");
  res.json(available);
});

router.post("/inventory", requireAuth, requirePermission("shop"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);

  const { product, loginEmail, password, totalSlots, notes } = req.body;
  if (!product || !loginEmail) {
    res.status(400).json({ error: "Product and login email are required" });
    return;
  }

  const existing = await Inv.findOne({ product, loginEmail: { $regex: new RegExp(`^${loginEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } });
  if (existing) {
    res.status(409).json({ error: "An account with this email and product already exists in inventory" });
    return;
  }

  const acc = await Inv.create({
    product: product.trim(),
    loginEmail: loginEmail.trim().toLowerCase(),
    password: (password || "").trim(),
    totalSlots: totalSlots || 1,
    notes: (notes || "").trim(),
  });

  const enriched = await enrichWithSlots([acc.toObject()], Sub);
  res.status(201).json(enriched[0]);
});

router.put("/inventory/:id", requireAuth, requirePermission("shop"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);

  const { id } = req.params;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { product, loginEmail, password, totalSlots, notes, isDead } = req.body;

  const oldAcc = await Inv.findById(id).lean();
  if (!oldAcc) { res.status(404).json({ error: "Account not found" }); return; }

  const update: any = { updatedAt: new Date() };
  if (product !== undefined) update.product = product.trim();
  if (loginEmail !== undefined) update.loginEmail = loginEmail.trim().toLowerCase();
  if (password !== undefined) update.password = password.trim();
  if (totalSlots !== undefined) update.totalSlots = totalSlots;
  if (notes !== undefined) update.notes = notes.trim();
  if (isDead !== undefined) update.isDead = Boolean(isDead);

  const acc = await Inv.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
  if (!acc) { res.status(404).json({ error: "Account not found" }); return; }

  if (update.password !== undefined) {
    const syncEmail = (oldAcc as any).loginEmail || "";
    const syncProduct = (oldAcc as any).product || "";
    if (syncEmail) {
      await Sub.updateMany(
        { gmail: { $regex: new RegExp(`^${syncEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }, product: { $regex: new RegExp(`^${syncProduct.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }, isDeleted: { $ne: true }, isCancelled: { $ne: true } },
        { $set: { accountPassword: update.password } }
      );
    }
  }

  const enriched = await enrichWithSlots([acc], Sub);
  res.json(enriched[0]);
});

router.patch("/inventory/:id/toggle-dead", requireAuth, requirePermission("shop"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);

  const { id } = req.params;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const acc = await Inv.findById(id).lean();
  if (!acc) { res.status(404).json({ error: "Account not found" }); return; }

  const newIsDead = !((acc as any).isDead ?? false);
  const updated = await Inv.findByIdAndUpdate(id, { $set: { isDead: newIsDead, updatedAt: new Date() } }, { new: true }).lean();
  const enriched = await enrichWithSlots([updated], Sub);
  res.json(enriched[0]);
});

router.delete("/inventory/:id", requireAuth, requirePermission("shop"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);

  const { id } = req.params;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await Inv.findByIdAndDelete(id);
  res.json({ message: "Deleted" });
});

router.post("/inventory/recalculate", requireAuth, requirePermission("shop"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);

  const accounts = await Inv.find({}).lean();
  const enriched = await enrichWithSlots(accounts, Sub);

  // Return all raw gmail+product combos found in active subscriptions for comparison
  const rawPairs = await Sub.aggregate([
    { $match: { isDeleted: { $ne: true }, isCancelled: { $ne: true }, gmail: { $exists: true, $ne: "" } } },
    {
      $addFields: {
        normalizedGmail: { $toLower: { $trim: { input: { $ifNull: ["$gmail", ""] } } } },
        normalizedProduct: { $toLower: { $trim: { input: { $ifNull: ["$product", ""] } } } },
      },
    },
    {
      $group: {
        _id: { gmail: "$gmail", product: "$product", normEmail: "$normalizedGmail", normProduct: "$normalizedProduct" },
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        rawGmail: "$_id.gmail",
        rawProduct: "$_id.product",
        normalizedGmail: "$_id.normEmail",
        normalizedProduct: "$_id.normProduct",
        count: "$count",
      },
    },
  ]);

  res.json({
    accounts: enriched.map(a => ({
      loginEmail: a.loginEmail,
      product: a.product,
      compositeKey: `${a.loginEmail.trim().toLowerCase()}::${a.product.trim().toLowerCase()}`,
      usedSlots: a.usedSlots,
      totalSlots: a.totalSlots,
      availableSlots: a.availableSlots,
      status: a.status,
    })),
    subscriptionPairs: rawPairs,
  });
});

router.post("/inventory/sync", requireAuth, requirePermission("shop"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Inv = getAccountInventoryModel(db);
  const Sub = getSubscriptionModel(db);
  const sellerId = (req as any).currentUser.sellerId;

  const seller = await Seller.findById(sellerId).lean();
  const categories: any[] = (seller as any)?.categories || [];

  const sharedCategories = new Map<string, number>();
  for (const cat of categories) {
    const type = cat.type || (cat.isShared ? "shared" : "individual");
    if (type === "shared") {
      sharedCategories.set(cat.name.toLowerCase(), cat.slotCount ?? 5);
    }
  }

  const subs = await Sub.find({ isDeleted: { $ne: true }, isCancelled: { $ne: true } }).lean();

  const grouped = new Map<string, { product: string; gmail: string; password: string }>();
  for (const sub of subs) {
    const product = (sub as any).product as string;
    const gmail = ((sub as any).gmail || "").trim().toLowerCase();
    const isShared = sharedCategories.has(product.toLowerCase());
    if (!isShared || !gmail) continue;
    const key = `${product.toLowerCase()}::${gmail}`;
    if (!grouped.has(key)) {
      grouped.set(key, { product, gmail, password: (sub as any).accountPassword || "" });
    } else {
      const existing = grouped.get(key)!;
      if (!existing.password && (sub as any).accountPassword) {
        existing.password = (sub as any).accountPassword;
      }
    }
  }

  let imported = 0;
  let synced = 0;
  let skipped = 0;

  for (const { product, gmail, password } of grouped.values()) {
    const escaped = gmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const already = await Inv.findOne({
      product,
      loginEmail: { $regex: new RegExp(`^${escaped}$`, "i") },
    });

    if (already) {
      // Update password if subscription has one and inventory is missing it or it differs
      if (password && (already as any).password !== password) {
        await Inv.updateOne({ _id: (already as any)._id }, { $set: { password } });
        synced++;
      } else {
        skipped++;
      }
      continue;
    }

    const totalSlots = sharedCategories.get(product.toLowerCase()) ?? 5;
    await Inv.create({ product, loginEmail: gmail, password, totalSlots });
    imported++;
  }

  res.json({
    imported,
    synced,
    skipped,
    message: `Imported ${imported} new account(s), synced passwords for ${synced}, skipped ${skipped} already up-to-date.`,
  });
});

export default router;
