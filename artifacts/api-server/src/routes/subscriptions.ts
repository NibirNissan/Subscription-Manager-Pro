import { Router, type IRouter } from "express";
import { db, subscriptionsTable, financeRecordsTable, customersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  const diff = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

function formatSubscription(sub: any) {
  const expiryDate = new Date(sub.expiryDate);
  const daysLeft = calcDaysLeft(expiryDate);
  return {
    id: sub.id,
    gmail: sub.gmail,
    profileName: sub.profileName,
    customerName: sub.customerName,
    whatsappNumber: sub.whatsappNumber,
    startDate: new Date(sub.startDate).toISOString(),
    expiryDate: expiryDate.toISOString(),
    daysLeft: Math.max(daysLeft, 0),
    isExpired: daysLeft <= 0,
    price: sub.price,
    durationMonths: sub.durationMonths || 1,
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
  const { gmail, profileName, customerName, whatsappNumber, startDate, price, durationMonths } = req.body;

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

  const months = durationMonths || 1;
  const start = new Date(startDate);
  const expiry = new Date(start);
  expiry.setDate(expiry.getDate() + (months * 30));

  const [sub] = await db
    .insert(subscriptionsTable)
    .values({
      gmail,
      profileName,
      customerName,
      whatsappNumber,
      startDate: start,
      expiryDate: expiry,
      durationMonths: months,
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
      status: "active",
      lastSeen: new Date(),
    });
  } else {
    await db
      .update(customersTable)
      .set({ isActive: true, name: customerName, status: "active", lastSeen: new Date() })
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

  const { profileName, customerName, whatsappNumber, startDate, price, durationMonths } = req.body;

  const [existing] = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Subscription not found" });
    return;
  }

  const updateData: any = {};
  if (profileName !== undefined) updateData.profileName = profileName;
  if (customerName !== undefined) updateData.customerName = customerName;
  if (whatsappNumber !== undefined) updateData.whatsappNumber = whatsappNumber;
  if (price !== undefined) updateData.price = price;

  if (startDate !== undefined || durationMonths !== undefined) {
    const newStart = startDate ? new Date(startDate) : existing.startDate;
    const months = durationMonths || existing.durationMonths || 1;
    const newExpiry = new Date(newStart);
    newExpiry.setDate(newExpiry.getDate() + (months * 30));
    updateData.startDate = newStart;
    updateData.expiryDate = newExpiry;
    updateData.durationMonths = months;
  }

  const [sub] = await db
    .update(subscriptionsTable)
    .set(updateData)
    .where(eq(subscriptionsTable.id, id))
    .returning();

  if (whatsappNumber && whatsappNumber !== existing.whatsappNumber) {
    const existingCustomer = await db
      .select()
      .from(customersTable)
      .where(eq(customersTable.whatsappNumber, whatsappNumber));

    if (existingCustomer.length === 0) {
      await db.insert(customersTable).values({
        name: customerName || existing.customerName,
        whatsappNumber,
        isActive: true,
        status: "active",
        lastSeen: new Date(),
      });
    } else {
      await db
        .update(customersTable)
        .set({ isActive: true, name: customerName || existing.customerName, status: "active", lastSeen: new Date() })
        .where(eq(customersTable.whatsappNumber, whatsappNumber));
    }
  } else if (customerName && customerName !== existing.customerName) {
    await db
      .update(customersTable)
      .set({ name: customerName, lastSeen: new Date() })
      .where(eq(customersTable.whatsappNumber, existing.whatsappNumber));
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

  const remainingSubs = await db
    .select()
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.whatsappNumber, sub.whatsappNumber));

  if (remainingSubs.length === 0) {
    await db
      .update(customersTable)
      .set({ isActive: false, status: "cancelled" })
      .where(eq(customersTable.whatsappNumber, sub.whatsappNumber));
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

  const { price, durationMonths } = req.body;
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

  const months = durationMonths || 1;
  const additionalDays = months * 30;

  const now = new Date();
  const currentExpiry = new Date(existing.expiryDate);
  const baseDate = currentExpiry > now ? currentExpiry : now;
  const newExpiry = new Date(baseDate);
  newExpiry.setDate(newExpiry.getDate() + additionalDays);

  const [sub] = await db
    .update(subscriptionsTable)
    .set({
      startDate: now,
      expiryDate: newExpiry,
      durationMonths: months,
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

  await db
    .update(customersTable)
    .set({ isActive: true, status: "active", lastSeen: new Date() })
    .where(eq(customersTable.whatsappNumber, existing.whatsappNumber));

  res.json(formatSubscription(sub));
});

export default router;
