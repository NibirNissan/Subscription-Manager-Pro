import { createBotJob } from "./bot";
import { limitsFor } from "../lib/platform";
import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { Subscription } from "../models/Subscription";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/requireAuth";
import { phoneLookupLimit, corePhoneDigits, phoneEndRegex } from "../lib/rateLimit";
import { getSubscriptionModel, getCustomerModel, getFinanceRecordModel, getAccountInventoryModel } from "../lib/tenantDb";
import { Seller } from "../models/Seller";
import { sendInvoiceEmail, portalUrlForSeller } from "../lib/mailer";
import { renewSubscription, upsertCustomer } from "../lib/customerPayments";

const router: IRouter = Router();

function isValidId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

function normalizePhoneNumber(raw: string): string {
  let phone = raw.trim();
  if (!phone) return phone;

  // "+880 1711-439846" -> "+8801711439846" (no spaces or dashes inside)
  if (phone.startsWith("+")) return "+" + phone.replace(/\D/g, "");

  const digits = phone.replace(/\D/g, "");

  if (digits.startsWith("880") && digits.length >= 13) {
    const inner = digits.slice(3);
    if (!inner.startsWith("1")) {
      return "+" + inner;
    }
    return "+" + digits;
  }

  if (digits.startsWith("01") && digits.length === 11) {
    return "+880" + digits.slice(1);
  }

  if (digits.startsWith("880") && digits.length >= 10) {
    return "+" + digits;
  }

  return phone;
}

interface SellerCategory {
  name: string;
  type: string;
  slotCount: number;
  isShared: boolean;
  fields: string[];
}

const DEFAULT_FIELDS_BY_TYPE: Record<string, string[]> = {
  shared: ["phone", "email", "password", "profileName", "deviceName", "expiryDate"],
  individual: ["phone", "email", "password", "deviceName", "expiryDate"],
  direct: ["phone", "email", "profileName"],
};

async function getSellerCategories(sellerId: string): Promise<SellerCategory[]> {
  const seller = await Seller.findById(sellerId).lean();
  if (!seller) return [];
  return ((seller as any).categories || []).map((c: any) => {
    const type: string = c.type || (c.isShared ? "shared" : "individual");
    return {
      name: c.name,
      type,
      slotCount: c.slotCount ?? 1,
      isShared: type === "shared",
      fields: (c.fields && c.fields.length > 0) ? c.fields : (DEFAULT_FIELDS_BY_TYPE[type] || DEFAULT_FIELDS_BY_TYPE.individual),
    };
  }) as SellerCategory[];
}

function getCategoryForProduct(categories: SellerCategory[], product: string): SellerCategory | undefined {
  return categories.find(c => c.name.toLowerCase() === product.toLowerCase());
}

function isSharedProduct(categories: SellerCategory[], product: string): boolean {
  const cat = getCategoryForProduct(categories, product);
  return cat ? cat.isShared : false;
}

function getMaxSlots(categories: SellerCategory[], product: string): number {
  const cat = getCategoryForProduct(categories, product);
  return cat ? cat.slotCount : 1;
}

function hasField(categories: SellerCategory[], product: string, field: string): boolean {
  const cat = getCategoryForProduct(categories, product);
  if (!cat) return true;
  return cat.fields.includes(field);
}

function calcDaysLeft(expiryDate: Date): number {
  const now = new Date();
  return Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function formatSubscription(sub: any) {
  const expiryDate = new Date(sub.expiryDate);
  const isOneTime = Boolean(sub.isOneTime);
  const daysLeft = isOneTime ? 99999 : calcDaysLeft(expiryDate);
  return {
    id: sub._id,
    product: sub.product || "General",
    gmail: sub.gmail || "",
    profileName: sub.profileName || "",
    deviceName: sub.deviceName || "",
    deviceType: sub.deviceType || "Mobile/PC",
    accountPassword: sub.accountPassword || "",
    pin: sub.pin || "",
    customerName: sub.customerName,
    whatsappNumber: sub.whatsappNumber || "",
    startDate: new Date(sub.startDate).toISOString(),
    expiryDate: expiryDate.toISOString(),
    daysLeft,
    isExpired: daysLeft <= 0,
    isOneTime,
    followUpStatus: sub.followUpStatus || "Pending",
    reminderNote: sub.reminderNote || "",
    botQueuedAt: sub.botQueuedAt ? new Date(sub.botQueuedAt).toISOString() : null,
    customerEmail: sub.customerEmail || "",
    price: sub.price,
    durationMonths: sub.durationMonths || 1,
    monthlyPrice: sub.monthlyPrice || 0,
  };
}


router.get("/subscriptions/check-status", phoneLookupLimit, async (req, res): Promise<void> => {
  const phone = corePhoneDigits(String(req.query.phone || ""));
  if (phone.length < 10) {
    res.status(400).json({ error: "Please provide a valid WhatsApp number" });
    return;
  }

  const subs = await Subscription.find({ whatsappNumber: { $regex: phoneEndRegex(phone) } });
  if (subs.length === 0) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const results = subs.map((sub: any) => {
    const expiryDate = new Date(sub.expiryDate);
    const daysLeft = calcDaysLeft(expiryDate);
    const deviceName = sub.deviceName || "";
    const isTvDevice = /tv/i.test(deviceName);
    return {
      subscriptionId: sub._id?.toString() || "",
      product: sub.product || "Netflix",
      profileName: sub.profileName || "",
      customerName: sub.customerName,
      gmail: sub.gmail || "",
      deviceName,
      isTvDevice,
      isCancelled: sub.isCancelled || false,
      startDate: new Date(sub.startDate).toISOString(),
      expiryDate: expiryDate.toISOString(),
      daysLeft,
      isExpired: daysLeft <= 0,
    };
  });

  res.json({ found: true, subscriptions: results });
});

router.get("/subscriptions", requireAuth, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.sellerId;
  const categories = await getSellerCategories(sellerId);
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const subs = await Sub.find({ isDeleted: { $ne: true }, isCancelled: { $ne: true } }).sort({ gmail: 1 });

  const sharedGrouped: Record<string, Record<string, any[]>> = {};
  const generalSubs: any[] = [];

  for (const sub of subs) {
    const formatted = formatSubscription(sub);
    const product = formatted.product;

    if (isSharedProduct(categories, product)) {
      if (!sharedGrouped[product]) sharedGrouped[product] = {};
      const gmail = formatted.gmail;
      if (!sharedGrouped[product][gmail]) sharedGrouped[product][gmail] = [];
      sharedGrouped[product][gmail].push(formatted);
    } else {
      generalSubs.push(formatted);
    }
  }

  const Inventory = getAccountInventoryModel((req as any).tenantDb);
  const allInventory = await Inventory.find({}).lean();
  const deadKeys = new Set<string>();
  const inventoryPasswordMap = new Map<string, string>();
  for (const acc of allInventory) {
    const key = `${((acc as any).product || "").trim().toLowerCase()}::${((acc as any).loginEmail || "").trim().toLowerCase()}`;
    if ((acc as any).isDead) deadKeys.add(key);
    if ((acc as any).password !== undefined) inventoryPasswordMap.set(key, (acc as any).password || "");
  }

  const sharedAccounts: any[] = [];
  for (const [product, gmailMap] of Object.entries(sharedGrouped)) {
    const maxSlots = getMaxSlots(categories, product);
    for (const [gmail, profiles] of Object.entries(gmailMap)) {
      const key = `${product.trim().toLowerCase()}::${(gmail || "").trim().toLowerCase()}`;
      const enrichedProfiles = inventoryPasswordMap.has(key)
        ? profiles.map((p: any) => ({ ...p, accountPassword: inventoryPasswordMap.get(key) }))
        : profiles;
      sharedAccounts.push({
        product,
        gmail,
        profiles: enrichedProfiles,
        totalSlots: maxSlots,
        usedSlots: profiles.length,
        isDead: deadKeys.has(key),
      });
    }
  }

  res.json({
    sharedAccounts,
    generalSubscriptions: generalSubs,
  });
});

router.post("/subscriptions", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const sellerId = (req as any).currentUser.sellerId;
  const categories = await getSellerCategories(sellerId);
  const Sub = getSubscriptionModel(db);
  const Finance = getFinanceRecordModel(db);

  const { product, gmail, profileName, deviceName, deviceType, accountPassword, pin, customerName, whatsappNumber, customerEmail, startDate, price, durationMonths } = req.body;

  if (!customerName) {
    res.status(400).json({ error: "Customer name is required" });
    return;
  }

  // Plan limit set on SaaS Network > Platform (0 = no limit).
  const { maxCustomers } = await limitsFor(await Seller.findById(sellerId).select("isSuperAdmin planType").lean());
  if (maxCustomers > 0) {
    const current = await Sub.countDocuments({ isDeleted: { $ne: true }, isCancelled: { $ne: true } });
    if (current >= maxCustomers) {
      res.status(402).json({ error: `Your plan allows ${maxCustomers} active subscriptions. Upgrade your plan to add more.`, requiresUpgrade: true });
      return;
    }
  }

  const productName = product || "General";
  const cat = getCategoryForProduct(categories, productName);
  const tracksExpiry = !cat || cat.fields.includes("expiryDate");
  const isOneTime = !tracksExpiry;
  const requiresPhone = !cat || cat.fields.includes("phone");

  if (requiresPhone && !whatsappNumber) {
    res.status(400).json({ error: "WhatsApp number is required for this category" });
    return;
  }

  let start: Date;
  let expiry: Date;
  let months: number;

  if (tracksExpiry) {
    if (!startDate) {
      res.status(400).json({ error: "Start date is required for this category" });
      return;
    }
    start = new Date(startDate);
    months = durationMonths || 1;
    expiry = new Date(start);
    expiry.setDate(expiry.getDate() + (months * 30));
  } else {
    start = new Date();
    months = 0;
    expiry = new Date("2099-12-31");
  }

  if (isSharedProduct(categories, productName)) {
    if (!gmail) {
      res.status(400).json({ error: "Gmail account is required for shared products" });
      return;
    }
    // Only count active (non-deleted, non-cancelled) profiles — same logic as GET /subscriptions usedSlots
    const existingForGmail = await Sub.find({ gmail, product: productName, isDeleted: { $ne: true }, isCancelled: { $ne: true } });
    const maxSlots = getMaxSlots(categories, productName);
    if (existingForGmail.length >= maxSlots) {
      res.status(400).json({ error: `This Gmail account already has ${maxSlots} profiles (maximum for ${productName})` });
      return;
    }
  }

  const cleanEmail = (customerEmail || "").trim().toLowerCase();

  const sub = await Sub.create({
    product: productName,
    gmail: gmail || "",
    profileName: profileName || "",
    deviceName: deviceName || "",
    deviceType: deviceType || "Mobile/PC",
    accountPassword: accountPassword || "",
    pin: pin || "",
    customerName,
    whatsappNumber: normalizePhoneNumber(whatsappNumber || ""),
    customerEmail: cleanEmail,
    startDate: start,
    expiryDate: expiry,
    durationMonths: months,
    price: price || 0,
    isOneTime,
  });

  await Finance.create({
    customerName,
    gmail: gmail || "",
    profileName: profileName || "",
    product: productName,
    price: price || 0,
    type: "new",
    date: new Date(),
    customerEmail: cleanEmail,
  });

  if (whatsappNumber) {
    await upsertCustomer(db, normalizePhoneNumber(whatsappNumber), customerName, productName, cleanEmail || undefined);
  }

  if (cleanEmail) {
    try {
      const seller = await Seller.findById(sellerId);
      await sendInvoiceEmail(cleanEmail, {
        customerName,
        product: productName,
        profileName: profileName || "",
        expiryDate: expiry.toISOString(),
        price: price || 0,
        businessName: (seller as any)?.businessName || "The Subspot Pro",
        logoUrl: (seller as any)?.logoUrl || "",
        accountEmail: gmail || "",
        accountPassword: accountPassword || "",
        isNewCustomer: true,
        portalUrl: portalUrlForSeller(seller),
      });
      console.log(`[Invoice] ✅ Welcome invoice queued for ${cleanEmail}`);
    } catch (err) {
      console.error("[Invoice] ❌ Failed to send welcome invoice:", err);
    }
  }

  res.status(201).json(formatSubscription(sub));
});

router.put("/subscriptions/update-account", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const { product, oldGmail, newGmail, newAccountPassword } = req.body;
  if (!product || !oldGmail) { res.status(400).json({ error: "product and oldGmail are required" }); return; }

  const updateData: any = {};
  if (newGmail !== undefined) updateData.gmail = newGmail;
  if (newAccountPassword !== undefined) updateData.accountPassword = newAccountPassword;

  if (Object.keys(updateData).length === 0) { res.status(400).json({ error: "Nothing to update" }); return; }

  // Match every subscription on this account even if its email or product was
  // saved with different capitals or stray spaces; otherwise some customers
  // keep an old password while the account list shows the new one.
  const esc = (v: string) => String(v).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const result = await Sub.updateMany(
    {
      product: { $regex: new RegExp(`^\\s*${esc(product)}\\s*$`, "i") },
      gmail: { $regex: new RegExp(`^\\s*${esc(oldGmail)}\\s*$`, "i") },
    },
    { $set: updateData }
  );

  // Sync updated password to AccountInventory
  if (newAccountPassword !== undefined) {
    const Inv = getAccountInventoryModel(db);
    const gmailForLookup = (newGmail || oldGmail).trim().toLowerCase();
    const escaped = gmailForLookup.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await Inv.updateOne(
      { product, loginEmail: { $regex: new RegExp(`^${escaped}$`, "i") } },
      { $set: { password: newAccountPassword.trim() } }
    );
  }

  res.json({ updated: result.modifiedCount, gmail: newGmail || oldGmail, accountPassword: newAccountPassword });
});

router.put("/subscriptions/:id", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const Cust = getCustomerModel(db);

  const id = req.params.id;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { profileName, deviceName, deviceType, accountPassword, pin, customerName, whatsappNumber, customerEmail, startDate, expiryDate, price, durationMonths, gmail, product } = req.body;

  const existing = await Sub.findById(id);
  if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

  const updateData: any = {};
  if (profileName !== undefined) updateData.profileName = profileName;
  if (deviceName !== undefined) updateData.deviceName = deviceName;
  if (deviceType !== undefined) updateData.deviceType = deviceType;
  if (customerName !== undefined) updateData.customerName = customerName;
  if (whatsappNumber !== undefined) updateData.whatsappNumber = normalizePhoneNumber(whatsappNumber);
  if (customerEmail !== undefined) updateData.customerEmail = customerEmail.trim().toLowerCase();
  if (price !== undefined) updateData.price = price;
  if (gmail !== undefined) updateData.gmail = gmail;
  if (product !== undefined) updateData.product = product;
  if (accountPassword !== undefined) updateData.accountPassword = accountPassword;
  if (pin !== undefined) updateData.pin = pin;

  if (expiryDate !== undefined) {
    const parsedExpiry = new Date(expiryDate);
    if (isNaN(parsedExpiry.getTime())) {
      res.status(400).json({ error: "Invalid expiry date format." });
      return;
    }
    updateData.expiryDate = parsedExpiry;
  } else if (startDate !== undefined || durationMonths !== undefined) {
    const newStart = startDate ? new Date(startDate) : (existing as any).startDate;
    const months = durationMonths || (existing as any).durationMonths || 1;
    const newExpiry = new Date(newStart);
    newExpiry.setDate(newExpiry.getDate() + (months * 30));
    updateData.startDate = newStart;
    updateData.expiryDate = newExpiry;
    updateData.durationMonths = months;
  }

  const sub = await Sub.findByIdAndUpdate(id, { $set: updateData }, { new: true });

  // Sync updated password to AccountInventory so Shop Manager stays in sync
  if (accountPassword !== undefined) {
    const Inv = getAccountInventoryModel(db);
    const gmailForLookup = ((gmail !== undefined ? gmail : (existing as any).gmail) || "").trim().toLowerCase();
    if (gmailForLookup) {
      const escaped = gmailForLookup.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Only the account of THIS product: the same email can be used for
      // Netflix and Prime Video with different passwords.
      const productForLookup = ((product !== undefined ? product : (existing as any).product) || "").trim();
      const escapedProduct = productForLookup.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      await Inv.updateOne(
        {
          loginEmail: { $regex: new RegExp(`^${escaped}$`, "i") },
          product: { $regex: new RegExp(`^\\s*${escapedProduct}\\s*$`, "i") },
        },
        { $set: { password: accountPassword.trim() } }
      );
    }
  }

  const resolvedPhone = whatsappNumber || (existing as any).whatsappNumber;
  const resolvedName = customerName || (existing as any).customerName;
  const resolvedEmail = customerEmail !== undefined ? customerEmail.trim().toLowerCase() : ((existing as any).customerEmail || "");

  if (whatsappNumber && whatsappNumber !== (existing as any).whatsappNumber) {
    const existingCust = await Cust.findOne({ whatsappNumber });
    if (!existingCust) {
      await Cust.create({ name: resolvedName, whatsappNumber, email: resolvedEmail, isActive: true, status: "active", lastSeen: new Date(), lastProduct: (existing as any).product });
    } else {
      await Cust.updateOne({ whatsappNumber }, { isActive: true, name: resolvedName, ...(resolvedEmail ? { email: resolvedEmail } : {}), status: "active", lastSeen: new Date() });
    }
  } else {
    const custUpdate: any = { lastSeen: new Date() };
    if (customerName) custUpdate.name = resolvedName;
    if (resolvedEmail) custUpdate.email = resolvedEmail;
    if (Object.keys(custUpdate).length > 1) {
      await Cust.updateOne({ whatsappNumber: resolvedPhone }, custUpdate);
    }
  }

  res.json(formatSubscription(sub));
});

router.delete("/subscriptions/:id", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);

  const id = req.params.id;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const sub = await Sub.findByIdAndUpdate(id, { $set: { isCancelled: true, cancelledAt: new Date() } }, { new: true });
  if (!sub) { res.status(404).json({ error: "Subscription not found" }); return; }

  res.json({ message: "Subscription cancelled" });
});

router.patch("/subscriptions/:id/follow-up-status", requireAuth, async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const id = req.params.id;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { followUpStatus } = req.body;
  const allowed = ["Pending", "Messaged", "Will Renew", "Cancelled"];
  if (!followUpStatus || !allowed.includes(followUpStatus)) {
    res.status(400).json({ error: `followUpStatus must be one of: ${allowed.join(", ")}` });
    return;
  }

  const sub = await Sub.findByIdAndUpdate(id, { $set: { followUpStatus } }, { new: true });
  if (!sub) { res.status(404).json({ error: "Subscription not found" }); return; }

  res.json(formatSubscription(sub));
});

router.patch("/subscriptions/:id/reminder-note", requireAuth, async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const id = req.params.id;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { reminderNote } = req.body;
  if (typeof reminderNote !== "string") {
    res.status(400).json({ error: "reminderNote must be a string" });
    return;
  }

  const sub = await Sub.findByIdAndUpdate(
    id,
    { $set: { reminderNote: reminderNote.trim().slice(0, 500) } },
    { new: true }
  );
  if (!sub) { res.status(404).json({ error: "Subscription not found" }); return; }

  res.json(formatSubscription(sub));
});

router.post("/subscriptions/:id/renew", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const id = String(req.params.id);
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { price, durationMonths } = req.body;
  if (price === undefined || price === null) { res.status(400).json({ error: "Price is required for renewal" }); return; }

  const result = await renewSubscription(db, (req as any).currentUser.sellerId, id, { price, months: durationMonths || 1 });
  if (!result) { res.status(404).json({ error: "Subscription not found" }); return; }
  res.json(formatSubscription(result.after));
});

router.post("/subscriptions/:id/add-days", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const Sub = getSubscriptionModel((req as any).tenantDb);
  const id = req.params.id;
  if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

  const { days } = req.body;
  if (!days || days <= 0) { res.status(400).json({ error: "Days must be a positive number" }); return; }

  const existing = await Sub.findById(id);
  if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

  const currentExpiry = new Date((existing as any).expiryDate);
  const now = new Date();
  const baseDate = currentExpiry > now ? currentExpiry : now;
  const newExpiry = new Date(baseDate);
  newExpiry.setDate(newExpiry.getDate() + days);

  const sub = await Sub.findByIdAndUpdate(id, { $set: { expiryDate: newExpiry } }, { new: true });
  res.json(formatSubscription(sub));
});

router.post("/subscriptions/:id/shift", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  try {
    const db = (req as any).tenantDb;
    const Sub = getSubscriptionModel(db);
    const id = req.params.id;
    if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

    const { newGmail, newProfileName } = req.body;
    if (!newGmail?.trim()) { res.status(400).json({ error: "New Gmail account is required" }); return; }

    const existing = await Sub.findById(id);
    if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

    const product = (existing as any).product as string;
    const sellerId = (req as any).currentUser?.sellerId;

    // Load categories with correct function signature
    const categories = await getSellerCategories(sellerId);

    if (!isSharedProduct(categories, product)) {
      res.status(400).json({ error: `Shift is only available for shared-account products (e.g. Netflix, Prime). "${product}" is not configured as a shared product.` });
      return;
    }

    const maxSlots = getMaxSlots(categories, product);
    const normalizedNew = newGmail.trim().toLowerCase();
    const normalizedOld = ((existing as any).gmail || "").trim().toLowerCase();

    // Prevent no-op shift
    if (normalizedOld === normalizedNew) {
      res.status(400).json({ error: "The target account is the same as the current account." });
      return;
    }

    // Check if target account exists — either via active subscriptions or in the AccountInventory
    // Only count non-deleted, non-cancelled subscriptions — matching the same logic used by GET /subscriptions
    const escapedNew = normalizedNew.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const existingInTarget = await Sub.find({
      gmail: { $regex: new RegExp(`^${escapedNew}$`, "i") },
      product,
      isDeleted: { $ne: true },
      isCancelled: { $ne: true },
    });

    if (existingInTarget.length === 0) {
      // Fall back to checking AccountInventory so freshly-added accounts (0 subs) are accepted
      const Inv = getAccountInventoryModel(db);
      const invEntry = await Inv.findOne({
        product,
        loginEmail: { $regex: new RegExp(`^${escapedNew}$`, "i") },
      });
      if (!invEntry) {
        res.status(400).json({
          error: `Target account "${newGmail.trim()}" was not found in inventory for ${product}. Add it to the Account Inventory first.`,
        });
        return;
      }
    }

    // Capacity check — exclude the current subscription itself from the target count
    const slotsOccupied = existingInTarget.filter(
      (s: any) => s._id.toString() !== id
    ).length;

    if (slotsOccupied >= maxSlots) {
      res.status(400).json({
        error: `Target account is already full (${slotsOccupied}/${maxSlots} profiles). Choose a different account, free up a slot, or use Swap to exchange places with a customer there.`,
      });
      return;
    }

    // Perform the shift — updating gmail automatically decrements old account and increments new one
    const updateData: any = { gmail: newGmail.trim() };
    if (newProfileName?.trim()) updateData.profileName = newProfileName.trim();

    const updated = await Sub.findByIdAndUpdate(id, { $set: updateData }, { new: true });
    console.log(`[Shift] ${product} — moved "${(existing as any).customerName}" from "${normalizedOld}" → "${normalizedNew}" (${slotsOccupied + 1}/${maxSlots} slots after shift)`);
    res.json(formatSubscription(updated));
  } catch (err: any) {
    console.error("[Shift] Unexpected error:", err?.message, err?.stack);
    res.status(500).json({ error: `Server error during shift: ${err?.message || "Unknown error"}` });
  }
});

// Swap two customers between two accounts of the same shared product.
// Used when the target account is full (e.g. 5/5) so a plain shift is impossible:
// customer A takes B's place on B's account and B takes A's place on A's account.
// Slot counts on both accounts stay the same. By default each customer keeps their
// own profile name and PIN; with swapProfiles=true the profile name and PIN stay with
// the slot (A gets B's old profile name/PIN and vice versa).
router.post("/subscriptions/:id/swap", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  try {
    const db = (req as any).tenantDb;
    const Sub = getSubscriptionModel(db);
    const id = req.params.id;
    const { targetId, swapProfiles } = req.body || {};
    if (!isValidId(id) || !isValidId(targetId)) { res.status(400).json({ error: "Invalid subscription id" }); return; }
    if (id === targetId) { res.status(400).json({ error: "Pick a different customer to swap with." }); return; }

    const [a, b]: any[] = await Promise.all([Sub.findById(id), Sub.findById(targetId)]);
    if (!a || !b || a.isDeleted || b.isDeleted) { res.status(404).json({ error: "Subscription not found" }); return; }
    if (a.isCancelled || b.isCancelled) { res.status(400).json({ error: "Cancelled subscriptions can't be swapped." }); return; }

    const product = a.product as string;
    if ((b.product || "") !== product) {
      res.status(400).json({ error: `Both customers must be on the same product (${product} vs ${b.product}).` });
      return;
    }
    const sellerId = (req as any).currentUser?.sellerId;
    const categories = await getSellerCategories(sellerId);
    if (!isSharedProduct(categories, product)) {
      res.status(400).json({ error: `Swap is only available for shared-account products. "${product}" is not configured as a shared product.` });
      return;
    }

    const gmailA = (a.gmail || "").trim();
    const gmailB = (b.gmail || "").trim();
    if (!gmailA || !gmailB) { res.status(400).json({ error: "Both customers must be on an account (Gmail) to swap." }); return; }
    if (gmailA.toLowerCase() === gmailB.toLowerCase()) {
      res.status(400).json({ error: "Both customers are already on the same account." });
      return;
    }

    // Each customer takes the other account's login. Password comes from inventory when known,
    // otherwise from the other subscription row.
    const Inv = getAccountInventoryModel(db);
    const esc = (s: string) => s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const [invA, invB]: any[] = await Promise.all([
      Inv.findOne({ product, loginEmail: { $regex: new RegExp(`^${esc(gmailA)}$`, "i") } }).lean(),
      Inv.findOne({ product, loginEmail: { $regex: new RegExp(`^${esc(gmailB)}$`, "i") } }).lean(),
    ]);
    const passA = invA?.password ?? a.accountPassword ?? "";
    const passB = invB?.password ?? b.accountPassword ?? "";

    const now = new Date();
    const setA: any = { gmail: gmailB, accountPassword: passB, updatedAt: now };
    const setB: any = { gmail: gmailA, accountPassword: passA, updatedAt: now };
    if (swapProfiles) {
      setA.profileName = b.profileName || "";
      setA.pin = b.pin || "";
      setB.profileName = a.profileName || "";
      setB.pin = a.pin || "";
    }

    const prevA = { gmail: a.gmail, accountPassword: a.accountPassword, profileName: a.profileName, pin: a.pin, updatedAt: a.updatedAt };
    const updatedA = await Sub.findByIdAndUpdate(id, { $set: setA }, { new: true });
    let updatedB;
    try {
      updatedB = await Sub.findByIdAndUpdate(targetId, { $set: setB }, { new: true });
      if (!updatedB) throw new Error("second customer disappeared");
    } catch (e) {
      // Roll back the first half so nobody ends up on both or neither account.
      await Sub.findByIdAndUpdate(id, { $set: prevA });
      throw e;
    }

    console.log(`[Swap] ${product} — "${a.customerName}" ${gmailA} → ${gmailB}, "${b.customerName}" ${gmailB} → ${gmailA}${swapProfiles ? " (profiles swapped)" : ""}`);
    res.json({ swapped: [formatSubscription(updatedA), formatSubscription(updatedB)] });
  } catch (err: any) {
    console.error("[Swap] Unexpected error:", err?.message, err?.stack);
    res.status(500).json({ error: `Server error during swap: ${err?.message || "Unknown error"}` });
  }
});

router.post("/subscriptions/:id/change-category", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  try {
    const db = (req as any).tenantDb;
    const Sub = getSubscriptionModel(db);
    const id = req.params.id;
    if (!isValidId(id)) { res.status(400).json({ error: "Invalid subscription id" }); return; }

    const { newProduct, newGmail, newProfileName } = req.body;
    if (!newProduct?.trim()) { res.status(400).json({ error: "New product category is required" }); return; }

    const existing = await Sub.findById(id);
    if (!existing) { res.status(404).json({ error: "Subscription not found" }); return; }

    const sellerId = (req as any).currentUser?.sellerId;
    const categories = await getSellerCategories(sellerId);

    const targetCat = getCategoryForProduct(categories, newProduct.trim());
    if (!targetCat) {
      res.status(400).json({ error: `Category "${newProduct}" not found.` });
      return;
    }

    const updateData: any = { product: newProduct.trim() };

    if (targetCat.isShared) {
      if (!newGmail?.trim()) {
        res.status(400).json({ error: "A Gmail account is required for shared categories." });
        return;
      }
      const normalizedNew = newGmail.trim().toLowerCase();
      const escapedNew = normalizedNew.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      // Count only active (non-deleted, non-cancelled) slots — same logic as GET /subscriptions
      const existingInTarget = await Sub.find({
        gmail: { $regex: new RegExp(`^${escapedNew}$`, "i") },
        product: newProduct.trim(),
        isDeleted: { $ne: true },
        isCancelled: { $ne: true },
      });

      const maxSlots = targetCat.slotCount;
      const slotsOccupied = existingInTarget.filter((s: any) => s._id.toString() !== id).length;
      if (slotsOccupied >= maxSlots) {
        res.status(400).json({
          error: `Target account "${newGmail.trim()}" is already full (${slotsOccupied}/${maxSlots} profiles). Choose a different account, free up a slot, or use Swap to exchange places with a customer there.`,
        });
        return;
      }

      updateData.gmail = newGmail.trim();
      if (newProfileName?.trim()) updateData.profileName = newProfileName.trim();
    } else {
      // Moving to non-shared category — clear shared account fields
      updateData.gmail = "";
      updateData.profileName = newProfileName?.trim() || "";
    }

    const updated = await Sub.findByIdAndUpdate(id, { $set: updateData }, { new: true });
    console.log(`[ChangeCategory] "${(existing as any).customerName}" moved from "${(existing as any).product}" → "${newProduct.trim()}"`);
    res.json(formatSubscription(updated));
  } catch (err: any) {
    console.error("[ChangeCategory] Error:", err?.message);
    res.status(500).json({ error: `Server error: ${err?.message || "Unknown error"}` });
  }
});

router.post("/subscriptions/bulk-import", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const Finance = getFinanceRecordModel(db);

  const { rows } = req.body;

  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: "No rows provided" });
    return;
  }

  const succeeded: number[] = [];
  const failed: Array<{ row: number; reason: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const whatsappNumber = (row.whatsappNumber || row.whatsapp_number || row.phone || "").toString().trim();
      const customerName = (row.customerName || row.customer_name || row.name || "").toString().trim();
      const product = (row.product || row.productName || row.product_name || "Netflix").toString().trim();
      const gmail = (row.gmail || row.accountEmail || row.account_email || row.email || "").toString().trim();
      const profileName = (row.profileName || row.profile_name || row.profile || "").toString().trim();
      const deviceName = (row.deviceName || row.device_name || row.device || "").toString().trim();
      const accountPassword = (row.accountPassword || row.account_password || row.password || "").toString().trim();
      const priceRaw = parseFloat(row.price || row.amount || "0");
      const price = isNaN(priceRaw) ? 0 : priceRaw;
      const durationMonths = parseInt(row.durationMonths || row.duration_months || row.duration || "1") || 1;

      if (!whatsappNumber || whatsappNumber.length < 6) {
        failed.push({ row: i + 1, reason: "Missing or invalid whatsappNumber" });
        continue;
      }
      if (!product) {
        failed.push({ row: i + 1, reason: "Missing product" });
        continue;
      }
      if (!customerName) {
        failed.push({ row: i + 1, reason: "Missing customerName" });
        continue;
      }

      let startDate: Date;
      let expiryDate: Date;

      if (row.startDate || row.start_date) {
        startDate = new Date(row.startDate || row.start_date);
        if (isNaN(startDate.getTime())) startDate = new Date();
      } else {
        startDate = new Date();
      }

      if (row.expiryDate || row.expiry_date || row.expiry) {
        expiryDate = new Date(row.expiryDate || row.expiry_date || row.expiry);
        if (isNaN(expiryDate.getTime())) {
          expiryDate = new Date(startDate);
          expiryDate.setDate(expiryDate.getDate() + durationMonths * 30);
        }
      } else {
        expiryDate = new Date(startDate);
        expiryDate.setDate(expiryDate.getDate() + durationMonths * 30);
      }

      await Sub.create({
        product,
        gmail,
        profileName,
        deviceName,
        accountPassword,
        customerName,
        whatsappNumber: normalizePhoneNumber(whatsappNumber),
        startDate,
        expiryDate,
        durationMonths,
        price,
      });

      await Finance.create({
        customerName,
        gmail,
        profileName,
        product,
        price,
        type: "new",
        date: startDate,
      });

      await upsertCustomer(db, normalizePhoneNumber(whatsappNumber), customerName, product);

      succeeded.push(i + 1);
    } catch (err: any) {
      failed.push({ row: i + 1, reason: err?.message || "Unknown error" });
    }
  }

  res.json({
    total: rows.length,
    succeeded: succeeded.length,
    failed: failed.length,
    errors: failed,
  });
});

router.post("/subscriptions/bulk-action", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const { action, ids, durationMonths } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: "ids required" });
    return;
  }

  const validIds = ids
    .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
    .map((id: string) => new mongoose.Types.ObjectId(id));

  if (validIds.length === 0) {
    res.status(400).json({ error: "No valid ids" });
    return;
  }

  switch (action) {
    case "delete": {
      await Sub.updateMany({ _id: { $in: validIds } }, { $set: { isDeleted: true, deletedAt: new Date() } });
      res.json({ affected: validIds.length });
      break;
    }
    case "update-expiry": {
      const months = Math.max(1, Number(durationMonths) || 1);
      const now = new Date();
      const subs = await Sub.find({ _id: { $in: validIds } });
      for (const sub of subs) {
        const base = new Date(sub.expiryDate) > now ? new Date(sub.expiryDate) : now;
        const newExpiry = new Date(base);
        newExpiry.setDate(newExpiry.getDate() + months * 30);
        await Sub.updateOne({ _id: sub._id }, { $set: { expiryDate: newExpiry } });
      }
      res.json({ affected: validIds.length });
      break;
    }
    case "mark-messaged": {
      await Sub.updateMany({ _id: { $in: validIds } }, { $set: { followUpStatus: "Messaged", botQueuedAt: null } });
      res.json({ affected: validIds.length });
      break;
    }
    case "hide": {
      await Sub.updateMany({ _id: { $in: validIds } }, { $set: { followUpStatus: "Cancelled", botQueuedAt: null } });
      res.json({ affected: validIds.length });
      break;
    }
    case "queue-bot": {
      // Only live, Pending, recurring subscriptions go to the WhatsApp bot queue.
      const r = await Sub.updateMany(
        { _id: { $in: validIds }, isDeleted: { $ne: true }, isCancelled: { $ne: true }, isOneTime: { $ne: true }, followUpStatus: { $in: ["Pending", null] } },
        { $set: { botQueuedAt: new Date() } },
      );
      // The click is the go-ahead: the bot on the PC picks this job up and starts sending.
      const { job } = await createBotJob(db, "queue", (req as any).currentUser?.username || "");
      res.json({ affected: r.modifiedCount ?? 0, skipped: validIds.length - (r.matchedCount ?? 0), jobId: String((job as any)._id), jobStatus: (job as any).status });
      break;
    }
    case "unqueue-bot": {
      const r = await Sub.updateMany({ _id: { $in: validIds } }, { $set: { botQueuedAt: null } });
      res.json({ affected: r.modifiedCount ?? 0 });
      break;
    }
    default:
      res.status(400).json({ error: "Invalid action" });
  }
});

// Backfill endpoint: stamps deviceType="TV" on all active subscriptions
// where deviceName contains "tv" (case-insensitive) and deviceType is not already "TV".
// Safe to call multiple times — only updates records that need it.
router.post("/subscriptions/backfill-device-types", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);

  const result = await Sub.updateMany(
    {
      isDeleted: { $ne: true },
      isCancelled: { $ne: true },
      deviceType: { $nin: ["TV", "TV+All"] },
      deviceName: { $regex: /tv/i },
    },
    { $set: { deviceType: "TV", updatedAt: new Date() } }
  );

  res.json({
    updated: result.modifiedCount,
    message: `Backfill complete — ${result.modifiedCount} subscription(s) updated to deviceType="TV".`,
  });
});

router.post("/subscriptions/fix-phone-numbers", requireAuth, requirePermission("subscriptions"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb;
  const Sub = getSubscriptionModel(db);
  const Cust = getCustomerModel(db);

  let subFixed = 0;
  let custFixed = 0;

  const subs = await Sub.find({ isDeleted: { $ne: true } });
  for (const sub of subs) {
    const raw = (sub as any).whatsappNumber || "";
    const normalized = normalizePhoneNumber(raw);
    if (normalized !== raw) {
      await Sub.updateOne({ _id: sub._id }, { $set: { whatsappNumber: normalized } });
      subFixed++;
    }
  }

  const custs = await Cust.find({});
  for (const c of custs) {
    const raw = (c as any).whatsappNumber || "";
    const normalized = normalizePhoneNumber(raw);
    if (normalized !== raw) {
      await Cust.updateOne({ _id: c._id }, { $set: { whatsappNumber: normalized } });
      custFixed++;
    }
  }

  res.json({
    subscriptionsFixed: subFixed,
    customersFixed: custFixed,
    message: `Fixed ${subFixed} subscription(s) and ${custFixed} customer(s) phone numbers.`,
  });
});

export default router;
