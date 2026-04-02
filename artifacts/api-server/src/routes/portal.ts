import { Router, type IRouter } from "express";
import { Seller } from "../models/Seller";
import { getTenantConnection, getSubscriptionModel, getPriceListModel, getProductModel, getKnowledgeBaseModel } from "../lib/tenantDb";

const router: IRouter = Router();

async function getSellerDb(slug: string) {
  let seller = await Seller.findOne({ brandSlug: slug });
  if (!seller) seller = await Seller.findOne({ username: slug });
  if (!seller) return null;
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  return { db, seller };
}

async function getSellerBySlug(slug: string) {
  let seller = await Seller.findOne({ brandSlug: slug });
  if (!seller) seller = await Seller.findOne({ username: slug });
  return seller;
}

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

router.get("/portal/:sellerUsername/check-status", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const phone = ((req.query.phone as string) || "").replace(/\s+/g, "");

  if (!phone || phone.length < 6) {
    res.status(400).json({ error: "Please provide a valid WhatsApp number" });
    return;
  }

  const result = await getSellerDb(sellerUsername);
  if (!result) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  const Sub = getSubscriptionModel(result.db);
  const subs = await Sub.find({
    whatsappNumber: { $regex: phone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") },
  });

  if (subs.length === 0) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const subscriptions = subs.map((sub: any) => {
    const expiryDate = new Date(sub.expiryDate);
    const daysLeft = calcDaysLeft(expiryDate);
    return {
      product: sub.product || "Unknown",
      profileName: sub.profileName || "",
      customerName: sub.customerName,
      gmail: sub.gmail || "",
      accountPassword: sub.accountPassword || "",
      pin: sub.pin || "",
      deviceName: sub.deviceName || "",
      startDate: new Date(sub.startDate).toISOString(),
      expiryDate: expiryDate.toISOString(),
      daysLeft,
      isExpired: daysLeft <= 0,
    };
  });

  res.json({ found: true, subscriptions });
});

router.get("/portal/:sellerUsername/pricelist", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }

  const PL = getPriceListModel(result.db);
  const items = await PL.find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      price: item.price,
      details: item.details,
      createdAt: item.createdAt.toISOString(),
    }))
  );
});

router.get("/portal/:sellerUsername/products", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }

  const Prod = getProductModel(result.db);
  const items = await Prod.find().sort({ createdAt: 1 });
  res.json(
    items.map((item: any) => ({
      id: item._id,
      productName: item.productName,
      description: item.description,
      price: item.price,
      category: item.category,
      createdAt: item.createdAt.toISOString(),
    }))
  );
});

router.get("/portal/:sellerUsername/kb", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }
  const KB = getKnowledgeBaseModel(result.db);
  const entries = await KB.find().sort({ topic: 1, createdAt: 1 });
  res.json(
    entries.map((e: any) => ({
      id: e._id.toString(),
      topic: e.topic,
      question: e.question,
      answer: e.answer,
    }))
  );
});

router.get("/portal/:sellerUsername/info", async (req, res): Promise<void> => {
  const { sellerUsername } = req.params;
  const seller = await getSellerBySlug(sellerUsername);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  res.json({
    username: (seller as any).username,
    businessName: (seller as any).businessName,
    displayName: (seller as any).displayName,
    phone: (seller as any).phone || "",
    logoUrl: (seller as any).logoUrl || "",
    publicBrandName: (seller as any).publicBrandName || "",
    brandSlug: (seller as any).brandSlug || "",
  });
});

export default router;
