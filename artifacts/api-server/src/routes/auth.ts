import { getPlatform, isPastGrace, clearPlatformCache } from "../lib/platform";
import { PlatformSettings } from "../models/PlatformSettings";
import { Router, type IRouter } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { ActivityLog } from "../models/ActivityLog";
import { createToken, deleteToken, getSessionFromToken } from "../lib/tokens";
import { getTenantConnection } from "../lib/tenantDb";
import { sendOtpEmail } from "../lib/mailer";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const seller = await Seller.findOne({ username });
  const sellerPasswordMatch = seller && await (async () => {
    const stored = (seller as any).password as string;
    if (stored.startsWith("$2a$") || stored.startsWith("$2b$")) {
      return bcrypt.compare(password, stored);
    }
    return stored === password;
  })();
  if (sellerPasswordMatch) {
    const approval = (seller as any).approvalStatus || "approved";
    if (approval === "pending") {
      res.status(403).json({ error: "Your account is waiting for approval. You will be able to sign in once it is approved.", approvalStatus: "pending" });
      return;
    }
    if (approval === "rejected") {
      res.status(403).json({ error: "Your registration was not approved. Please contact support.", approvalStatus: "rejected" });
      return;
    }
    Seller.updateOne({ _id: seller._id }, { $set: { lastLoginAt: new Date() } }).catch(() => {});
    const token = await createToken(seller._id.toString(), "seller");
    res.json({
      user: {
        id: seller._id,
        username: (seller as any).username,
        role: "admin",
        displayName: (seller as any).displayName,
        businessName: (seller as any).businessName || "",
        logoUrl: (seller as any).logoUrl || "",
        phone: (seller as any).phone || "",
        isSuperAdmin: (seller as any).isSuperAdmin || false,
      },
      token,
      message: "Login successful",
    });
    return;
  }

  const employee = await Employee.findOne({ username });
  if (employee && (employee as any).password === password) {
    const token = await createToken(employee._id.toString(), "employee");

    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || (req as any).socket?.remoteAddress || "";
    const ua = req.headers["user-agent"] || "";
    const device = /mobile|android|iphone|ipad|tablet/i.test(ua) ? "Mobile" : "Desktop";
    ActivityLog.create({
      sellerId: (employee as any).sellerId,
      employeeId: employee._id.toString(),
      employeeName: (employee as any).displayName || (employee as any).username,
      role: "employee",
      action: "Login",
      details: `${device} • ${ip || "Unknown IP"}`,
      ip,
      device,
    }).catch(() => {});

    res.json({
      user: {
        id: employee._id,
        username: (employee as any).username,
        role: "employee",
        displayName: (employee as any).displayName,
        businessName: "",
        logoUrl: "",
        phone: "",
        isSuperAdmin: false,
        permissions: Array.isArray((employee as any).permissions) ? (employee as any).permissions : [],
        isViewOnly: (employee as any).isViewOnly || false,
      },
      token,
      message: "Login successful",
    });
    return;
  }

  res.status(401).json({ error: "Invalid username or password" });
});

router.post("/auth/register", async (req, res): Promise<void> => {
  const { username, password, email, displayName, businessName, phone, estimatedCustomers, tenantMongoUri, inviteCode, referralCode } = req.body;

  // Registration rules from SaaS Network > Platform.
  const platform = await getPlatform(true);
  const reg = platform.registration;
  if (!reg.open) {
    res.status(403).json({ error: "New registrations are closed right now. Please contact us." });
    return;
  }
  const invite = String(inviteCode || "").trim().toUpperCase();
  let inviteOk = false;
  if (invite) {
    const inv = (platform.invites || []).find((i: any) => i.code === invite);
    inviteOk = Boolean(inv) && (!inv.maxUses || (inv.usedCount || 0) < inv.maxUses);
    if (!inviteOk) { res.status(400).json({ error: "This invite code is not valid." }); return; }
  }
  if (reg.inviteOnly && !inviteOk) {
    res.status(403).json({ error: "Registration is by invite only. Please enter your invite code." });
    return;
  }
  const referrer: any = platform.referral?.enabled && referralCode
    ? await Seller.findOne({ referralCode: String(referralCode).trim().toUpperCase() }).select("_id").lean()
    : null;

  if (!username || !password || !businessName || !tenantMongoUri) {
    res.status(400).json({ error: "username, password, businessName, and tenantMongoUri are required" });
    return;
  }

  if (!email || !email.trim()) {
    res.status(400).json({ error: "Email address is required" });
    return;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const normalizedEmail = email.trim().toLowerCase();
  if (!emailRegex.test(normalizedEmail)) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }

  const existing = await Seller.findOne({ username });
  if (existing) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }

  const emailTaken = await Seller.findOne({ email: normalizedEmail });
  if (emailTaken) {
    res.status(400).json({ error: "An account with this email already exists" });
    return;
  }

  try {
    await getTenantConnection(tenantMongoUri);
  } catch {
    res.status(400).json({ error: "Could not connect to the provided MongoDB URI. Please verify it and try again." });
    return;
  }

  const trialDays = Math.max(1, Number(reg.trialDays) || 30);
  const trialEndsAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);
  const seller = await Seller.create({
    username,
    password,
    email: normalizedEmail,
    displayName: displayName || businessName,
    businessName,
    phone: phone || "",
    estimatedCustomers: estimatedCustomers || 0,
    tenantMongoUri,
    isSuperAdmin: false,
    planStatus: "trial",
    planType: "trial",
    trialEndsAt,
    planEndsAt: trialEndsAt,
    approvalStatus: reg.requireApproval && !inviteOk ? "pending" : "approved",
    referredBy: referrer ? referrer._id : null,
  });
  if (inviteOk) {
    await PlatformSettings.updateOne({ key: "main", "invites.code": invite }, { $inc: { "invites.$.usedCount": 1 } });
    clearPlatformCache();
  }
  if ((seller as any).approvalStatus === "pending") {
    res.status(201).json({ pendingApproval: true, message: "Registration received. You can sign in once the admin approves your account." });
    return;
  }

  const token = await createToken(seller._id.toString(), "seller");
  res.status(201).json({
    user: {
      id: seller._id,
      username: (seller as any).username,
      role: "admin",
      displayName: (seller as any).displayName,
      isSuperAdmin: false,
    },
    token,
    message: "Registration successful",
  });
});

router.post("/auth/forgot-password", async (req, res): Promise<void> => {
  const { email } = req.body;
  if (!email) { res.status(400).json({ error: "Email is required." }); return; }

  const seller = await Seller.findOne({ email: email.trim().toLowerCase() });
  if (!seller) { res.status(404).json({ error: "No account found with this email address." }); return; }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiry = new Date(Date.now() + 10 * 60 * 1000);

  await Seller.updateOne(
    { _id: seller._id },
    { otpCode: otp, otpExpiry: expiry, otpUsed: false }
  );

  try {
    await sendOtpEmail(email.trim().toLowerCase(), otp, (seller as any).businessName);
  } catch (err) {
    console.error("RESEND_ERROR (caught in forgot-password route):", err);
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: `Failed to send OTP email: ${message}` });
    return;
  }

  res.json({ message: "OTP sent successfully." });
});

router.post("/auth/verify-otp", async (req, res): Promise<void> => {
  const { email, otp } = req.body;
  if (!email || !otp) { res.status(400).json({ error: "Email and OTP are required." }); return; }

  const seller = await Seller.findOne({ email: email.trim().toLowerCase() });
  if (!seller) { res.status(404).json({ error: "Account not found." }); return; }

  const s = seller as any;

  if (!s.otpCode || s.otpUsed) { res.status(400).json({ error: "OTP has already been used or does not exist." }); return; }
  if (new Date() > new Date(s.otpExpiry)) { res.status(400).json({ error: "OTP has expired. Please request a new one." }); return; }
  if (s.otpCode !== otp.trim()) { res.status(400).json({ error: "Invalid OTP. Please double-check and try again." }); return; }

  const resetToken = crypto.randomBytes(32).toString("hex");
  await Seller.updateOne(
    { _id: seller._id },
    { otpUsed: true, otpCode: resetToken }
  );

  res.json({ message: "OTP verified.", resetToken });
});

router.post("/auth/reset-password", async (req, res): Promise<void> => {
  const { email, resetToken, newPassword } = req.body;
  if (!email || !resetToken || !newPassword) {
    res.status(400).json({ error: "Email, reset token, and new password are required." });
    return;
  }
  if (newPassword.length < 6) { res.status(400).json({ error: "Password must be at least 6 characters." }); return; }

  const seller = await Seller.findOne({ email: email.trim().toLowerCase() });
  if (!seller) { res.status(404).json({ error: "Account not found." }); return; }

  const s = seller as any;
  if (!s.otpUsed || s.otpCode !== resetToken) {
    res.status(400).json({ error: "Invalid or expired reset token. Please start over." });
    return;
  }

  await Seller.updateOne(
    { _id: seller._id },
    { password: await bcrypt.hash(newPassword, 12), otpCode: "", otpExpiry: null, otpUsed: false }
  );

  res.json({ message: "Password reset successfully." });
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    await deleteToken(authHeader.slice(7));
  }
  res.json({ message: "Logged out successfully" });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const session = await getSessionFromToken(authHeader.slice(7));
  if (!session) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  if (session.userType === "seller") {
    const seller = await Seller.findById(session.userId);
    if (!seller) { res.status(404).json({ error: "User not found" }); return; }
    const s = seller as any;

    let planStatus = s.planStatus || "trial";
    const planEndsAt = s.planEndsAt ? new Date(s.planEndsAt) : null;
    if (planStatus !== "expired" && planEndsAt && !s.isSuperAdmin && await isPastGrace(planEndsAt)) {
      planStatus = "expired";
      await Seller.findByIdAndUpdate(s._id, { planStatus: "expired" });
    }

    res.json({
      id: seller._id,
      username: s.username,
      role: "admin",
      displayName: s.displayName,
      businessName: s.businessName || "",
      logoUrl: s.logoUrl || "",
      phone: s.phone || "",
      email: s.email || "",
      isSuperAdmin: s.isSuperAdmin || false,
      publicBrandName: s.publicBrandName || "",
      brandSlug: s.brandSlug || "",
      portalTheme: s.portalTheme || "indigo",
      planStatus,
      planType: s.planType || "trial",
      trialEndsAt: s.trialEndsAt ? s.trialEndsAt.toISOString() : null,
      planEndsAt: planEndsAt ? planEndsAt.toISOString() : null,
      paymentStatus: s.paymentStatus || "none",
      paymentDenialReason: s.paymentDenialReason || "",
      autoInvoiceEnabled: s.autoInvoiceEnabled || false,
      primaryCurrency: s.primaryCurrency || "BDT",
      secondaryCurrency: s.secondaryCurrency || "USD",
      exchangeRate: s.exchangeRate || 120,
      referralCode: s.referralCode || "",
      // Days left of the grace period after planEndsAt (0 = none or not expired).
      inGracePeriod: Boolean(planEndsAt && new Date() > planEndsAt && planStatus !== "expired"),
    });
  } else {
    const employee = await Employee.findById(session.userId);
    if (!employee) { res.status(404).json({ error: "User not found" }); return; }
    const owner: any = await Seller.findById((employee as any).sellerId).select("isSuperAdmin businessName logoUrl brandSlug username").lean();
    res.json({
      id: employee._id,
      username: (employee as any).username,
      role: "employee",
      displayName: (employee as any).displayName,
      businessName: owner?.businessName || "",
      logoUrl: owner?.logoUrl || "",
      brandSlug: owner?.brandSlug || owner?.username || "",
      // The owner's staff can be given owner-only pages (Netflix Code, SaaS Network, Payments).
      sellerIsSuperAdmin: owner?.isSuperAdmin || false,
      phone: "",
      isSuperAdmin: false,
      permissions: Array.isArray((employee as any).permissions) ? (employee as any).permissions : [],
      isViewOnly: (employee as any).isViewOnly || false,
    });
  }
});

export default router;
