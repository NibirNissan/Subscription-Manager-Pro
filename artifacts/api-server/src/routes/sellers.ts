import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { requireAuth, requireSuperAdmin, requireSuperPermission, hasAccess } from "../middlewares/requireAuth";
import { encrypt, decrypt, maskKey } from "../lib/crypto";
import { createToken } from "../lib/tokens";
import { Session } from "../models/Session";

const router: IRouter = Router();

router.patch("/sellers/branding", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (!hasAccess(req, "settings")) {
    res.status(403).json({ error: "Only admin accounts can update branding" });
    return;
  }

  const { businessName, logoUrl, phone, email, publicBrandName, autoInvoiceEnabled, primaryCurrency, secondaryCurrency, exchangeRate } = req.body;
  if (!businessName || businessName.trim() === "") {
    res.status(400).json({ error: "Business name is required" });
    return;
  }

  if (email !== undefined && email.trim()) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailRegex.test(normalizedEmail)) {
      res.status(400).json({ error: "Please enter a valid email address" });
      return;
    }
    const taken = await Seller.findOne({ email: normalizedEmail, _id: { $ne: currentUser.sellerId } });
    if (taken) {
      res.status(400).json({ error: "This email is already used by another account" });
      return;
    }
  }

  // Logo: a web link, or a small picture saved right in the database
  // (Render has no file storage, so uploads are stored as data URLs).
  const logo = typeof logoUrl === "string" ? logoUrl.trim() : "";
  if (logo && !/^https?:\/\//i.test(logo) && !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(logo)) {
    res.status(400).json({ error: "Logo must be an image link or an uploaded image" });
    return;
  }
  if (logo.length > 300_000) {
    res.status(400).json({ error: "Logo image is too large. Please use a smaller picture." });
    return;
  }

  const updateData: Record<string, any> = {
    businessName: businessName.trim(),
    logoUrl: logo,
    phone: (phone || "").trim(),
  };
  if (email !== undefined) updateData.email = email.trim().toLowerCase();
  if (autoInvoiceEnabled !== undefined) updateData.autoInvoiceEnabled = Boolean(autoInvoiceEnabled);
  if (primaryCurrency !== undefined || secondaryCurrency !== undefined) {
    const pc = primaryCurrency !== undefined ? String(primaryCurrency).trim().toUpperCase() : undefined;
    const sc = secondaryCurrency !== undefined ? String(secondaryCurrency).trim().toUpperCase() : undefined;
    if (pc !== undefined && !/^[A-Z]{3}$/.test(pc)) {
      res.status(400).json({ error: "Primary currency must be a 3-letter code (e.g. BDT, USD)" });
      return;
    }
    if (sc !== undefined && !/^[A-Z]{3}$/.test(sc)) {
      res.status(400).json({ error: "Secondary currency must be a 3-letter code (e.g. USD, EUR)" });
      return;
    }
    const existingSeller = await Seller.findById(currentUser.sellerId).lean() as any;
    const effectivePc = pc || existingSeller?.primaryCurrency || "BDT";
    const effectiveSc = sc || existingSeller?.secondaryCurrency || "USD";
    if (effectivePc === effectiveSc) {
      res.status(400).json({ error: "Primary and secondary currencies must be different" });
      return;
    }
    if (pc) updateData.primaryCurrency = pc;
    if (sc) updateData.secondaryCurrency = sc;
  }
  if (exchangeRate !== undefined) {
    const rate = Number(exchangeRate);
    if (isNaN(rate) || rate <= 0) {
      res.status(400).json({ error: "Exchange rate must be a positive number" });
      return;
    }
    updateData.exchangeRate = rate;
  }

  if (publicBrandName !== undefined) {
    const trimmedBrandName = (publicBrandName || "").trim();
    const generatedSlug = trimmedBrandName.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (trimmedBrandName && generatedSlug) {
      const slugTaken = await Seller.findOne({ brandSlug: generatedSlug, _id: { $ne: currentUser.sellerId } });
      if (slugTaken) {
        res.status(409).json({ error: `This brand name is already taken. Please choose a different public brand name.` });
        return;
      }
      updateData.publicBrandName = trimmedBrandName;
      updateData.brandSlug = generatedSlug;
    } else {
      updateData.publicBrandName = "";
      updateData.brandSlug = "";
    }
  }

  const seller = await Seller.findByIdAndUpdate(
    currentUser.sellerId,
    updateData,
    { new: true }
  );

  if (!seller) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  res.json({
    id: (seller as any)._id,
    username: (seller as any).username,
    role: "admin",
    displayName: (seller as any).displayName,
    businessName: (seller as any).businessName,
    logoUrl: (seller as any).logoUrl || "",
    phone: (seller as any).phone || "",
    email: (seller as any).email || "",
    isSuperAdmin: (seller as any).isSuperAdmin || false,
    publicBrandName: (seller as any).publicBrandName || "",
    brandSlug: (seller as any).brandSlug || "",
    autoInvoiceEnabled: (seller as any).autoInvoiceEnabled || false,
  });
});

async function sellerPasswordMatches(seller: any, password: string): Promise<boolean> {
  const stored = String(seller?.password || "");
  if (!stored || typeof password !== "string") return false;
  if (stored.startsWith("$2a$") || stored.startsWith("$2b$")) return bcrypt.compare(password, stored);
  return stored === password;
}

function currentToken(req: any): string {
  const h = req.headers?.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

// Change the main admin's own login details (username, email, password).
// Always requires the current password. Signs out other devices when the password changes.
router.patch("/sellers/account", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Only admin accounts can change login details" });
    return;
  }

  const { currentPassword, username, email, newPassword, confirmPassword } = req.body || {};
  if (!currentPassword) {
    res.status(400).json({ error: "Enter your current password to save changes" });
    return;
  }

  const seller = await Seller.findById(currentUser.id);
  if (!seller) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }
  if (!(await sellerPasswordMatches(seller, currentPassword))) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }

  const update: Record<string, any> = {};
  const s = seller as any;

  if (typeof username === "string" && username.trim() && username.trim() !== s.username) {
    const u = username.trim();
    if (!/^[A-Za-z0-9_.@-]{3,50}$/.test(u)) {
      res.status(400).json({ error: "Username must be 3-50 characters: letters, numbers, _ . @ - (no spaces)" });
      return;
    }
    const [sellerTaken, employeeTaken] = await Promise.all([
      Seller.findOne({ username: u, _id: { $ne: seller._id } }).lean(),
      Employee.findOne({ username: u }).lean(),
    ]);
    if (sellerTaken || employeeTaken) {
      res.status(400).json({ error: "This username is already taken" });
      return;
    }
    update.username = u;
  }

  if (typeof email === "string" && email.trim().toLowerCase() !== (s.email || "")) {
    const e = email.trim().toLowerCase();
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      res.status(400).json({ error: "Please enter a valid email address" });
      return;
    }
    if (e) {
      const taken = await Seller.findOne({ email: e, _id: { $ne: seller._id } }).lean();
      if (taken) {
        res.status(400).json({ error: "This email is already used by another account" });
        return;
      }
    }
    update.email = e;
  }

  let passwordChanged = false;
  if (newPassword || confirmPassword) {
    if (typeof newPassword !== "string" || newPassword.length < 6) {
      res.status(400).json({ error: "New password must be at least 6 characters" });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: "New passwords do not match" });
      return;
    }
    update.password = await bcrypt.hash(newPassword, 12);
    passwordChanged = true;
  }

  if (Object.keys(update).length === 0) {
    res.status(400).json({ error: "Nothing to change" });
    return;
  }

  await Seller.updateOne({ _id: seller._id }, { $set: update });

  if (passwordChanged) {
    const token = currentToken(req);
    await Session.deleteMany({ userId: seller._id.toString(), userType: "seller", ...(token ? { token: { $ne: token } } : {}) });
  }

  res.json({
    message: "Login details updated",
    username: update.username ?? s.username,
    email: update.email ?? (s.email || ""),
    passwordChanged,
  });
});

const PORTAL_THEMES = ["indigo", "orange", "green", "crimson"];

router.get("/sellers/portal-theme", requireAuth, async (req, res): Promise<void> => {
  const cu = (req as any).currentUser;
  const seller: any = await Seller.findById(cu.sellerId || cu.id).select("portalTheme adminTheme landingTheme").lean();
  res.json({ portalTheme: seller?.portalTheme || "crimson", adminTheme: seller?.adminTheme || "crimson", landingTheme: seller?.landingTheme || "" });
});

// Front page colour theme (super admin only): "" follows the system theme.
const LANDING_THEMES = ["", "indigo", "orange", "green", "crimson"];
const ADMIN_THEMES = ["indigo", "orange", "green", "crimson"];
router.patch("/sellers/landing-theme", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (!hasAccess(req, "settings") || !(currentUser.isSuperAdmin || currentUser.sellerIsSuperAdmin)) {
    res.status(403).json({ error: "Only the main admin can change the front page theme" });
    return;
  }
  const theme = String(req.body?.theme ?? "");
  if (!LANDING_THEMES.includes(theme)) {
    res.status(400).json({ error: "Unknown theme" });
    return;
  }
  await Seller.updateOne({ _id: currentUser.sellerId }, { $set: { landingTheme: theme } });
  res.json({ landingTheme: theme });
});

// Admin panel colour theme (admin only). The super admin's choice is also
// used on public pages (front page, login).
router.patch("/sellers/admin-theme", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (!hasAccess(req, "settings")) {
    res.status(403).json({ error: "Only admin accounts can change the theme" });
    return;
  }
  const theme = String(req.body?.theme || "");
  if (!ADMIN_THEMES.includes(theme)) {
    res.status(400).json({ error: "Unknown theme" });
    return;
  }
  await Seller.updateOne({ _id: currentUser.sellerId }, { $set: { adminTheme: theme } });
  res.json({ adminTheme: theme });
});

// Public: theme for pages without login (front page, sign in).
router.get("/public/theme", async (_req, res): Promise<void> => {
  // The main business account ("admin") decides the public pages' theme.
  const sa: any = (await Seller.findOne({ username: "admin", isSuperAdmin: true }).select("adminTheme landingTheme").lean())
    || (await Seller.findOne({ isSuperAdmin: true, adminTheme: "orange" }).select("adminTheme landingTheme").lean())
    || (await Seller.findOne({ isSuperAdmin: true }).select("adminTheme landingTheme").lean());
  res.set("Cache-Control", "public, max-age=60");
  res.json({ theme: sa?.adminTheme || "crimson", landingTheme: sa?.landingTheme || "" });
});

// Customer portal colour theme (admin only).
router.patch("/sellers/portal-theme", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (!hasAccess(req, "settings")) {
    res.status(403).json({ error: "Only admin accounts can change the portal theme" });
    return;
  }
  const theme = String(req.body?.theme || "");
  if (!PORTAL_THEMES.includes(theme)) {
    res.status(400).json({ error: "Unknown theme" });
    return;
  }
  await Seller.updateOne({ _id: currentUser.sellerId }, { $set: { portalTheme: theme } });
  res.json({ portalTheme: theme });
});

router.patch("/sellers/password", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") {
    res.status(403).json({ error: "Only admin accounts can change password" });
    return;
  }

  const { currentPassword, newPassword, confirmPassword } = req.body;
  if (!currentPassword || !newPassword || !confirmPassword) {
    res.status(400).json({ error: "Current password and both new password fields are required" });
    return;
  }
  const existing = await Seller.findById(currentUser.id);
  if (!existing || !(await sellerPasswordMatches(existing, currentPassword))) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: "Passwords do not match" });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const hashed = await bcrypt.hash(newPassword, 12);
  const seller = await Seller.findByIdAndUpdate(
    currentUser.id,
    { password: hashed },
    { new: true }
  );

  if (!seller) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  res.json({ message: "Password updated successfully" });
});

const VALID_TYPES = ["shared", "individual", "direct"] as const;
const ALL_FIELDS = ["phone", "email", "password", "profileName", "pin", "deviceName", "expiryDate"];

function getDefaultFields(type: string): string[] {
  if (type === "shared") return ["phone", "email", "password", "profileName", "deviceName", "expiryDate"];
  if (type === "direct") return ["phone", "email", "profileName"];
  return ["phone", "email", "password", "deviceName", "expiryDate"];
}

function serializeCategory(c: any) {
  const type: string = c.type || (c.isShared ? "shared" : "individual");
  const fields: string[] = (c.fields && c.fields.length > 0) ? c.fields : getDefaultFields(type);
  return {
    id: c._id.toString(),
    name: c.name,
    type,
    slotCount: c.slotCount ?? 1,
    isShared: type === "shared",
    fields,
    order: c.order ?? 0,
  };
}

router.get("/sellers/categories", requireAuth, async (req, res): Promise<void> => {
  const sellerId = (req as any).currentUser.sellerId;
  const seller = await Seller.findById(sellerId);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  const categories = ((seller as any).categories || [])
    .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
    .map(serializeCategory);
  res.json(categories);
});

router.put("/sellers/categories", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (!hasAccess(req, "categories")) {
    res.status(403).json({ error: "Only admin accounts can manage categories" });
    return;
  }

  const { categories } = req.body;
  if (!Array.isArray(categories)) {
    res.status(400).json({ error: "categories must be an array" });
    return;
  }

  for (const cat of categories) {
    if (!cat.name || typeof cat.name !== "string" || cat.name.trim() === "") {
      res.status(400).json({ error: "Each category must have a non-empty name" });
      return;
    }
    const type = cat.type || (cat.isShared ? "shared" : "individual");
    if (!VALID_TYPES.includes(type as any)) {
      res.status(400).json({ error: `Invalid type "${type}" for category "${cat.name}"` });
      return;
    }
    if (type === "shared" && cat.slotCount !== undefined && (isNaN(cat.slotCount) || cat.slotCount < 1 || cat.slotCount > 100)) {
      res.status(400).json({ error: `Slot count for "${cat.name}" must be between 1 and 100` });
      return;
    }
    if (cat.fields !== undefined && !Array.isArray(cat.fields)) {
      res.status(400).json({ error: `Fields for "${cat.name}" must be an array` });
      return;
    }
    if (Array.isArray(cat.fields)) {
      const invalidFields = cat.fields.filter((f: string) => !ALL_FIELDS.includes(f));
      if (invalidFields.length > 0) {
        res.status(400).json({ error: `Unknown fields for "${cat.name}": ${invalidFields.join(", ")}` });
        return;
      }
    }
  }

  const names = categories.map((c: any) => c.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) {
    res.status(400).json({ error: "Category names must be unique" });
    return;
  }

  const normalized = categories.map((c: any, i: number) => {
    const type = c.type || (c.isShared ? "shared" : "individual");
    const fields: string[] = Array.isArray(c.fields) ? c.fields.filter((f: string) => ALL_FIELDS.includes(f)) : getDefaultFields(type);
    return {
      name: c.name.trim(),
      type,
      slotCount: type === "shared" ? (Number(c.slotCount) || 5) : 1,
      fields,
      order: i,
    };
  });

  const seller = await Seller.findByIdAndUpdate(
    currentUser.sellerId,
    { $set: { categories: normalized } },
    { new: true }
  );

  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  res.json(((seller as any).categories || []).map(serializeCategory));
});

const SHARED_MONGO_URI = process.env.MONGO_URI || "";

/** Same MongoDB server, different database: swaps the "/dbname" part of a connection link. */
function withDatabaseName(uri: string, dbName: string): string {
  const m = /^(mongodb(?:\+srv)?:\/\/[^/?]+)(\/[^?]*)?(\?.*)?$/i.exec(uri);
  if (!m) return uri;
  return `${m[1]}/${dbName}${m[3] || ""}`;
}

function serializeSeller(s: any, employeeCount: number) {
  const hostOf = (u: string) => (/^mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?([^/?]+)/i.exec(u || "")?.[1] || "").toLowerCase();
  const usesMainDb = !s.isSuperAdmin && Boolean(SHARED_MONGO_URI) && s.tenantMongoUri === SHARED_MONGO_URI;
  const dbType = usesMainDb || (SHARED_MONGO_URI && hostOf(s.tenantMongoUri) === hostOf(SHARED_MONGO_URI)) ? "shared" : "private";
  let planStatus = s.planStatus || "trial";
  if (planStatus !== "expired" && s.planEndsAt && new Date() > new Date(s.planEndsAt)) {
    planStatus = "expired";
  }
  return {
    usesMainDb,
    id: s._id.toString(),
    username: s.username,
    displayName: s.displayName,
    businessName: s.businessName,
    email: s.email || "",
    phone: s.phone || "",
    estimatedCustomers: s.estimatedCustomers || 0,
    isSuperAdmin: s.isSuperAdmin || false,
    suspended: s.suspended || false,
    dbType,
    employeeCount,
    planStatus,
    planType: s.planType || "trial",
    trialEndsAt: s.trialEndsAt ? new Date(s.trialEndsAt).toISOString() : null,
    planEndsAt: s.planEndsAt ? new Date(s.planEndsAt).toISOString() : null,
    createdAt: s.createdAt.toISOString(),
    approvalStatus: s.approvalStatus || "approved",
    lastLoginAt: s.lastLoginAt ? new Date(s.lastLoginAt).toISOString() : null,
    adminNote: s.adminNote || "",
  };
}

router.get("/saas/sellers", requireAuth, requireSuperPermission("saas"), async (_req, res): Promise<void> => {
  const sellers = await Seller.find().sort({ createdAt: -1 });
  const result = await Promise.all(
    sellers.map(async (s: any) => {
      const employeeCount = await Employee.countDocuments({ sellerId: s._id });
      return serializeSeller(s, employeeCount);
    })
  );
  res.json(result);
});

router.post("/saas/sellers", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { username, password, businessName, displayName, email, phone, dbType, customMongoUri, planType, customExpiry } = req.body;

  if (!username?.trim() || !password?.trim() || !businessName?.trim()) {
    res.status(400).json({ error: "Username, password, and business name are required" });
    return;
  }
  if (username.trim().length < 3) {
    res.status(400).json({ error: "Username must be at least 3 characters" });
    return;
  }
  if (password.trim().length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const existing = await Seller.findOne({ username: username.trim().toLowerCase() });
  if (existing) {
    res.status(409).json({ error: "Username already taken" });
    return;
  }

  // "Shared" = same database server as the platform, but its own database
  // name. Before, shared sellers used the main database itself and could see
  // the main account's customers.
  let tenantMongoUri = withDatabaseName(SHARED_MONGO_URI, `tenant_${username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40)}`);
  if (dbType === "private") {
    if (!customMongoUri?.trim()) {
      res.status(400).json({ error: "A MongoDB URI is required for private database type" });
      return;
    }
    tenantMongoUri = customMongoUri.trim();
  }

  const VALID_PLAN_TYPES = ["trial", "starter", "standard", "yearly", "custom"];
  const resolvedPlanType = VALID_PLAN_TYPES.includes(planType) ? planType : "trial";

  const PLAN_DAYS: Record<string, number | null> = {
    trial: 30,
    starter: 30,
    standard: 180,
    yearly: 365,
    custom: null,
  };

  let resolvedPlanStatus = resolvedPlanType === "trial" ? "trial" : "active";
  let planEndsAt: Date | null = null;
  let trialEndsAt: Date | null = null;

  if (resolvedPlanType === "custom") {
    if (customExpiry?.trim()) {
      planEndsAt = new Date(customExpiry.trim());
      if (isNaN(planEndsAt.getTime())) planEndsAt = null;
    }
  } else {
    const days = PLAN_DAYS[resolvedPlanType] ?? 30;
    planEndsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  if (resolvedPlanType === "trial") {
    trialEndsAt = planEndsAt;
  }

  const hashed = await bcrypt.hash(password.trim(), 12);
  const seller = await Seller.create({
    username: username.trim().toLowerCase(),
    password: hashed,
    displayName: (displayName?.trim() || businessName.trim()),
    businessName: businessName.trim(),
    email: email?.trim().toLowerCase() || "",
    phone: phone?.trim() || "",
    tenantMongoUri,
    planStatus: resolvedPlanStatus,
    planType: resolvedPlanType,
    trialEndsAt,
    planEndsAt,
  });

  res.status(201).json(serializeSeller(seller as any, 0));
});

router.patch("/saas/sellers/:id", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { id } = req.params;
  const { businessName, displayName, email, phone } = req.body;

  const updates: Record<string, any> = {};
  if (businessName !== undefined) updates.businessName = businessName.trim();
  if (displayName !== undefined) updates.displayName = displayName.trim();
  if (email !== undefined) updates.email = email.trim().toLowerCase();
  if (phone !== undefined) updates.phone = phone.trim();

  if (updates.businessName === "") {
    res.status(400).json({ error: "Business name cannot be empty" });
    return;
  }

  const seller = await Seller.findByIdAndUpdate(id, updates, { new: true });
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const employeeCount = await Employee.countDocuments({ sellerId: (seller as any)._id });
  res.json(serializeSeller(seller as any, employeeCount));
});

router.patch("/saas/sellers/:id/suspend", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { id } = req.params;
  const seller = await Seller.findById(id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const newSuspended = !(seller as any).suspended;
  const updated = await Seller.findByIdAndUpdate(id, { suspended: newSuspended }, { new: true });
  const employeeCount = await Employee.countDocuments({ sellerId: id });
  res.json(serializeSeller(updated as any, employeeCount));
});

router.post("/saas/sellers/:id/impersonate", requireAuth, requireSuperAdmin, async (req, res): Promise<void> => {
  const { id } = req.params;
  const seller = await Seller.findById(id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  if ((seller as any).isSuperAdmin) {
    res.status(403).json({ error: "Cannot impersonate a super admin account" });
    return;
  }

  const token = await createToken(id, "seller");
  res.json({ token, sellerName: (seller as any).businessName || (seller as any).displayName });
});

router.patch("/saas/sellers/:id/plan", requireAuth, requireSuperPermission("saas"), async (req, res): Promise<void> => {
  const { id } = req.params;
  const { planType, durationMonths } = req.body;

  const VALID_PLAN_TYPES = ["trial", "starter", "standard", "yearly", "custom"];
  if (!planType || !VALID_PLAN_TYPES.includes(planType)) {
    res.status(400).json({ error: "Invalid plan type" });
    return;
  }

  const seller = await Seller.findById(id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  let planEndsAt: Date | null = null;
  let planStatus: string = "active";

  if (planType === "trial") {
    planEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    planStatus = "trial";
  } else {
    const months = Number(durationMonths) || (planType === "starter" ? 1 : planType === "standard" ? 6 : 12);
    planEndsAt = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000);
    planStatus = "active";
  }

  const updated = await Seller.findByIdAndUpdate(
    id,
    { planType, planStatus, planEndsAt, ...(planType === "trial" ? { trialEndsAt: planEndsAt } : {}) },
    { new: true }
  );
  const employeeCount = await Employee.countDocuments({ sellerId: id });
  res.json(serializeSeller(updated as any, employeeCount));
});

router.delete("/saas/sellers/:id", requireAuth, requireSuperAdmin, async (req, res): Promise<void> => {
  const { id } = req.params;
  const currentUser = (req as any).currentUser;

  if (id === currentUser.id) {
    res.status(400).json({ error: "You cannot delete your own account" });
    return;
  }

  const seller = await Seller.findById(id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }
  if ((seller as any).isSuperAdmin) {
    res.status(403).json({ error: "Cannot delete a super admin account" });
    return;
  }

  await Employee.deleteMany({ sellerId: id });
  await Seller.findByIdAndDelete(id);

  res.json({ message: "Seller and all associated data deleted successfully" });
});

router.get("/sellers/gemini-key", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") { res.status(403).json({ error: "Admins only" }); return; }
  const seller = await Seller.findById(currentUser.id);
  if (!seller || !(seller as any).geminiApiKey) {
    res.json({ configured: false, maskedKey: "" });
    return;
  }
  try {
    const raw = decrypt((seller as any).geminiApiKey);
    res.json({ configured: true, maskedKey: maskKey(raw) });
  } catch {
    res.json({ configured: false, maskedKey: "" });
  }
});

router.put("/sellers/gemini-key", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") { res.status(403).json({ error: "Admins only" }); return; }
  const { apiKey } = req.body;
  if (!apiKey?.trim()) { res.status(400).json({ error: "API key is required" }); return; }
  if (!apiKey.trim().startsWith("AIza")) {
    res.status(400).json({ error: "This does not look like a valid Google API key (should start with 'AIza')" });
    return;
  }
  const encrypted = encrypt(apiKey.trim());
  await Seller.findByIdAndUpdate(currentUser.id, { geminiApiKey: encrypted });
  console.log(`[Gemini Key] Saved new key for sellerId="${currentUser.id}"`);
  res.json({ success: true, maskedKey: maskKey(apiKey.trim()) });
});

router.delete("/sellers/gemini-key", requireAuth, async (req, res): Promise<void> => {
  const currentUser = (req as any).currentUser;
  if (currentUser.role !== "admin") { res.status(403).json({ error: "Admins only" }); return; }
  await Seller.findByIdAndUpdate(currentUser.id, { geminiApiKey: "" });
  res.json({ success: true });
});

export default router;
