import { Router, type IRouter } from "express";
import { db, subscriptionsTable, financeRecordsTable, customersTable } from "@workspace/db";
import { eq, sql, and } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";

const router: IRouter = Router();

const SHARED_PRODUCTS: Record<string, number> = {
  "Netflix": 5,
  "Prime Video": 6,
};

function isSharedProduct(product: string): boolean {
  return product in SHARED_PRODUCTS;
}

function getMaxSlots(product: string): number {
  return SHARED_PRODUCTS[product] || 1;
}

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function formatSubscription(sub: any) {
  const expiryDate = new Date(sub.expiryDate);
  const daysLeft = calcDaysLeft(expiryDate);
  return {
    id: sub.id,
    product: sub.product || "Netflix",
    gmail: sub.gmail || "",
    profileName: sub.profileName || "",
    deviceName: sub.deviceName || "",
    accountPassword: sub.accountPassword || "",
    customerName: sub.customerName,
    whatsappNumber: sub.whatsappNumber,
    startDate: new Date(sub.startDate).toISOString(),
    expiryDate: expiryDate.toISOString(),
    daysLeft,
    isExpired: daysLeft <= 0,
    price: sub.price,
    durationMonths: sub.durationMonths || 1,
  };
}

async function upsertCustomer(whatsappNumber: string, customerName: string, product: string) {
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
      purchaseCount: 1,
      lastProduct: product,
    });
  } else {
    await db
      .update(customersTable)
      .set({
        isActive: true,
        name: customerName,
        status: "active",
        lastSeen: new Date(),
        purchaseCount: existingCustomer[0].purchaseCount + 1,
        lastProduct: product,
      })
      .where(eq(customersTable.whatsappNumber, whatsappNumber));
  }
}

router.get("/subscriptions", requireAuth, async (req, res): Promise<void> => {
  const subs = await db.select().from(subscriptionsTable).orderBy(subscriptionsTable.gmail);

  const sharedGrouped: Record<string, Record<string, any[]>> = {};
  const generalSubs: any[] = [];

  for (const sub of subs) {
    const formatted = formatSubscription(sub);
    const product = formatted.product;

    if (isSharedProduct(product)) {
      if (!sharedGrouped[product]) sharedGrouped[product] = {};
      const gmail = formatted.gmail;
      if (!sharedGrouped[product][gmail]) sharedGrouped[product][gmail] = [];
      sharedGrouped[product][gmail].push(formatted);
    } else {
      generalSubs.push(formatted);
    }
  }

  const sharedAccounts: any[] = [];
  for (const [product, gmailMap] of Object.entries(sharedGrouped)) {
    const maxSlots = getMaxSlots(product);
    for (const [gmail, profiles] of Object.entries(gmailMap)) {
      sharedAccounts.push({
        product,
        gmail,
        profiles,
        totalSlots: maxSlots,
        usedSlots: profiles.length,
      });
    }
  }

  res.json({
    sharedAccounts,
    generalSubscriptions: generalSubs,
  });
});

router.post("/subscriptions", requireAuth, async (req, res): Promise<void> => {
  const { product, gmail, profileName, deviceName, accountPassword, customerName, whatsappNumber, startDate, price, durationMonths } = req.body;

  if (!customerName || !whatsappNumber || !startDate) {
    res.status(400).json({ error: "Customer name, WhatsApp number, and start date are required" });
    return;
  }

  const productName = product || "Netflix";
  const months = durationMonths || 1;
  const start = new Date(startDate);
  const expiry = new Date(start);
  expiry.setDate(expiry.getDate() + (months * 30));

  if (isSharedProduct(productName)) {
    if (!gmail) {
      res.status(400).json({ error: "Gmail account is required for shared products" });
      return;
    }
    const existingForGmail = await db
      .select()
      .from(subscriptionsTable)
      .where(and(eq(subscriptionsTable.gmail, gmail), eq(subscriptionsTable.product, productName)));

    const maxSlots = getMaxSlots(productName);
    if (existingForGmail.length >= maxSlots) {
      res.status(400).json({ error: `This Gmail account already has ${maxSlots} profiles (maximum for ${productName})` });
      return;
    }
  }

  const [sub] = await db
    .insert(subscriptionsTable)
    .values({
      product: productName,
      gmail: gmail || "",
      profileName: profileName || "",
      deviceName: deviceName || "",
      accountPassword: accountPassword || "",
      customerName,
      whatsappNumber,
      startDate: start,
      expiryDate: expiry,
      durationMonths: months,
      price: price || 0,
    })
    .returning();

  await db.insert(financeRecordsTable).values({
    customerName,
    gmail: gmail || "",
    profileName: profileName || "",
    product: productName,
    price: price || 0,
    type: "new",
    date: new Date(),
  });

  await upsertCustomer(whatsappNumber, customerName, productName);

  res.status(201).json(formatSubscription(sub));
});

router.put("/subscriptions/update-account", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { product, oldGmail, newGmail, newAccountPassword } = req.body;
  if (!product || !oldGmail) { res.status(400).json({ error: "product and oldGmail are required" }); return; }

  const updateData: any = {};
  if (newGmail !== undefined) updateData.gmail = newGmail;
  if (newAccountPassword !== undefined) updateData.accountPassword = newAccountPassword;

  if (Object.keys(updateData).length === 0) { res.status(400).json({ error: "Nothing to update" }); return; }

  const updated = await db.update(subscriptionsTable)
    .set(updateData)
    .where(and(eq(subscriptionsTable.product, product), eq(subscriptionsTable.gmail, oldGmail)))
    .returning();

  res.json({ updated: updated.length, gmail: newGmail || oldGmail, accountPassword: newAccountPassword });
});

router.put("/subscriptions/:id", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { profileName, deviceName, accountPassword, customerName, whatsappNumber, startDate, price, durationMonths, gmail, product } = req.body;

  const [existing] = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

  const updateData: any = {};
  if (profileName !== undefined) updateData.profileName = profileName;
  if (deviceName !== undefined) updateData.deviceName = deviceName;
  if (customerName !== undefined) updateData.customerName = customerName;
  if (whatsappNumber !== undefined) updateData.whatsappNumber = whatsappNumber;
  if (price !== undefined) updateData.price = price;
  if (gmail !== undefined) updateData.gmail = gmail;
  if (product !== undefined) updateData.product = product;
  if (accountPassword !== undefined) updateData.accountPassword = accountPassword;

  if (startDate !== undefined || durationMonths !== undefined) {
    const newStart = startDate ? new Date(startDate) : existing.startDate;
    const months = durationMonths || existing.durationMonths || 1;
    const newExpiry = new Date(newStart);
    newExpiry.setDate(newExpiry.getDate() + (months * 30));
    updateData.startDate = newStart;
    updateData.expiryDate = newExpiry;
    updateData.durationMonths = months;
  }

  const [sub] = await db.update(subscriptionsTable).set(updateData).where(eq(subscriptionsTable.id, id)).returning();

  if (whatsappNumber && whatsappNumber !== existing.whatsappNumber) {
    const existingCust = await db.select().from(customersTable).where(eq(customersTable.whatsappNumber, whatsappNumber));
    if (existingCust.length === 0) {
      await db.insert(customersTable).values({ name: customerName || existing.customerName, whatsappNumber, isActive: true, status: "active", lastSeen: new Date(), lastProduct: existing.product });
    } else {
      await db.update(customersTable).set({ isActive: true, name: customerName || existing.customerName, status: "active", lastSeen: new Date() }).where(eq(customersTable.whatsappNumber, whatsappNumber));
    }
  } else if (customerName && customerName !== existing.customerName) {
    await db.update(customersTable).set({ name: customerName, lastSeen: new Date() }).where(eq(customersTable.whatsappNumber, existing.whatsappNumber));
  }

  res.json(formatSubscription(sub));
});

router.delete("/subscriptions/:id", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const [sub] = await db.delete(subscriptionsTable).where(eq(subscriptionsTable.id, id)).returning();
  if (!sub) { res.status(404).json({ error: "Subscription not found" }); return; }

  const remainingSubs = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.whatsappNumber, sub.whatsappNumber));
  if (remainingSubs.length === 0) {
    await db.update(customersTable).set({ isActive: false, status: "cancelled" }).where(eq(customersTable.whatsappNumber, sub.whatsappNumber));
  }

  res.json({ message: "Subscription deleted successfully" });
});

router.post("/subscriptions/:id/renew", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { price, durationMonths } = req.body;
  if (price === undefined || price === null) { res.status(400).json({ error: "Price is required for renewal" }); return; }

  const [existing] = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

  const months = durationMonths || 1;
  const additionalDays = months * 30;

  const currentExpiry = new Date(existing.expiryDate);
  const newExpiry = new Date(currentExpiry);
  newExpiry.setDate(newExpiry.getDate() + additionalDays);

  const [sub] = await db
    .update(subscriptionsTable)
    .set({ expiryDate: newExpiry, durationMonths: months, price })
    .where(eq(subscriptionsTable.id, id))
    .returning();

  await db.insert(financeRecordsTable).values({
    customerName: existing.customerName,
    gmail: existing.gmail,
    profileName: existing.profileName,
    product: existing.product,
    price,
    type: "renewal",
    date: new Date(),
  });

  await upsertCustomer(existing.whatsappNumber, existing.customerName, existing.product);

  res.json(formatSubscription(sub));
});

router.post("/subscriptions/:id/add-days", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { days } = req.body;
  if (!days || days <= 0) { res.status(400).json({ error: "Days must be a positive number" }); return; }

  const [existing] = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

  const currentExpiry = new Date(existing.expiryDate);
  const now = new Date();
  const baseDate = currentExpiry > now ? currentExpiry : now;
  const newExpiry = new Date(baseDate);
  newExpiry.setDate(newExpiry.getDate() + days);

  const [sub] = await db
    .update(subscriptionsTable)
    .set({ expiryDate: newExpiry })
    .where(eq(subscriptionsTable.id, id))
    .returning();

  res.json(formatSubscription(sub));
});

router.post("/subscriptions/:id/shift", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { newGmail, newProfileName } = req.body;
  if (!newGmail) { res.status(400).json({ error: "New Gmail account is required" }); return; }

  const [existing] = await db.select().from(subscriptionsTable).where(eq(subscriptionsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

  if (!isSharedProduct(existing.product)) {
    res.status(400).json({ error: "Shift is only available for shared account products" });
    return;
  }

  const maxSlots = getMaxSlots(existing.product);
  const existingInTarget = await db
    .select()
    .from(subscriptionsTable)
    .where(and(eq(subscriptionsTable.gmail, newGmail), eq(subscriptionsTable.product, existing.product)));

  if (existingInTarget.length >= maxSlots) {
    res.status(400).json({ error: `Target Gmail already has ${maxSlots} profiles (maximum for ${existing.product})` });
    return;
  }

  const updateData: any = { gmail: newGmail };
  if (newProfileName) updateData.profileName = newProfileName;

  const [sub] = await db.update(subscriptionsTable).set(updateData).where(eq(subscriptionsTable.id, id)).returning();
  res.json(formatSubscription(sub));
});

export default router;
