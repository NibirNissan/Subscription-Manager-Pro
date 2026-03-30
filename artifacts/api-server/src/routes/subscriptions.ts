import { Router, type IRouter } from "express";
import { db, subscriptionsTable, financeRecordsTable, customersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

function calcDaysLeft(startDate: Date): number {
  const expiryDate = new Date(startDate);
  expiryDate.setDate(expiryDate.getDate() + 30);
  const now = new Date();
  const diff = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

function formatSubscription(sub: any) {
  const startDate = new Date(sub.startDate);
  const expiryDate = new Date(startDate);
  expiryDate.setDate(expiryDate.getDate() + 30);
  const daysLeft = calcDaysLeft(startDate);
  return {
    id: sub.id,
    gmail: sub.gmail,
    profileName: sub.profileName,
    customerName: sub.customerName,
    whatsappNumber: sub.whatsappNumber,
    startDate: startDate.toISOString(),
    expiryDate: expiryDate.toISOString(),
    daysLeft: Math.max(daysLeft, 0),
    isExpired: daysLeft <= 0,
    price: sub.price,
  };
}

router.get("/subscriptions", requireAuth, async (req, res): Promise<void> => {
  const subs = await db.select().from(subscriptionsTable).orderBy(subscriptionsTable.gmail);

  const grouped: Record<string, any[]> = {};
  for (const sub of subs) {
    if (!grouped[sub.gmail]) grouped[sub.gmail] = [];
    grouped[sub.gmail].push(formatSubscription(sub));
  }

  const result = Object.entries(grouped).map(([gmail, profiles]) => ({
    gmail,
    profiles,
    totalSlots: 5,
    usedSlots: profiles.length,
  }));

  res.json(result);
});

router.post("/subscriptions", requireAuth, async (req, res): Promise<void> => {
  const { gmail, profileName, customerName, whatsappNumber, startDate, price } = req.body;

  if (!gmail || !profileName || !customerName || !whatsappNumber || !startDate) {
    res.status(400).json({ error: "All fields are required" });
    return;
  }

  const existingForGmail = await db
    .select()
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.gmail, gmail));

  if (existingForGmail.length >= 5) {
    res.status(400).json({ error: "This Gmail account already has 5 profiles (maximum reached)" });
    return;
  }

  const [sub] = await db
    .insert(subscriptionsTable)
    .values({
      gmail,
      profileName,
      customerName,
      whatsappNumber,
      startDate: new Date(startDate),
      price: price || 0,
    })
    .returning();

  await db
    .insert(financeRecordsTable)
    .values({
      customerName,
      gmail,
      profileName,
      price: price || 0,
      type: "new",
      date: new Date(),
    });

  const existingCustomer = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.whatsappNumber, whatsappNumber));

  if (existingCustomer.length === 0) {
    await db.insert(customersTable).values({
      name: customerName,
      whatsappNumber,
      isActive: true,
    });
  } else {
    await db
      .update(customersTable)
      .set({ isActive: true, name: customerName })
      .where(eq(customersTable.whatsappNumber, whatsappNumber));
  }

  res.status(201).json(formatSubscription(sub));
});

router.put("/subscriptions/:id", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid subscription id" });
    return;
  }

  const { profileName, customerName, whatsappNumber, startDate, price } = req.body;

  const updateData: any = {};
  if (profileName !== undefined) updateData.profileName = profileName;
  if (customerName !== undefined) updateData.customerName = customerName;
  if (whatsappNumber !== undefined) updateData.whatsappNumber = whatsappNumber;
  if (startDate !== undefined) updateData.startDate = new Date(startDate);
  if (price !== undefined) updateData.price = price;

  const [sub] = await db
    .update(subscriptionsTable)
    .set(updateData)
    .where(eq(subscriptionsTable.id, id))
    .returning();

  if (!sub) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }

  res.json(formatSubscription(sub));
});

router.delete("/subscriptions/:id", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid subscription id" });
    return;
  }

  const [sub] = await db
    .delete(subscriptionsTable)
    .where(eq(subscriptionsTable.id, id))
    .returning();

  if (!sub) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }

  res.json({ message: "Subscription deleted successfully" });
});

router.post("/subscriptions/:id/renew", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid subscription id" });
    return;
  }

  const { price } = req.body;
  if (price === undefined || price === null) {
    res.status(400).json({ error: "Price is required for renewal" });
    return;
  }

  const [existing] = await db
    .select()
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.id, id));

  if (!existing) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }

  const [sub] = await db
    .update(subscriptionsTable)
    .set({
      startDate: new Date(),
      price: price,
    })
    .where(eq(subscriptionsTable.id, id))
    .returning();

  await db.insert(financeRecordsTable).values({
    customerName: existing.customerName,
    gmail: existing.gmail,
    profileName: existing.profileName,
    price: price,
    type: "renewal",
    date: new Date(),
  });

  res.json(formatSubscription(sub));
});

export default router;
