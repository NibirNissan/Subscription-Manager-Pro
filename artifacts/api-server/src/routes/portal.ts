import { Router, type IRouter } from "express";
import { Seller } from "../models/Seller";
import { getTenantConnection, getSubscriptionModel, getPriceListModel, getProductModel, getKnowledgeBaseModel, inventoryPasswordsFor, accountKey } from "../lib/tenantDb";
import { lookupHit, corePhoneDigits, phoneEndRegex, createLimiter, clientIp } from "../lib/rateLimit";
import { getCodeSettings, HouseholdCodeLog, TvHouseholdUpdate } from "../models/HouseholdCode";
import { tvUpdateWarnings, updateLink, expireOldPending, PENDING_MINUTES } from "../lib/tvHousehold";
import { findLatest, mailboxConfigured, type CodeKind } from "../lib/codeMailbox";
import { customerPaymentHistory } from "../lib/customerPayments";
import { portalAuth, pinRequired, sessionPhone } from "../lib/portalPin";
import { portalPaymentData } from "./customer-payments";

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
  const sellerUsername = String(req.params.sellerUsername);

  const result = await getSellerDb(sellerUsername);
  if (!result) {
    res.status(404).json({ error: "Seller not found" });
    return;
  }

  // A logged-in customer sees their own number without using up the lookup limit.
  const loggedIn = await sessionPhone(result.db, req);
  const phone = loggedIn || ((req.query.phone as string) || "").replace(/\s+/g, "");
  if (!loggedIn) {
    const hit = lookupHit(req);
    if (!hit.allowed) {
      const minutes = Math.ceil(hit.resetInMs / 60000);
      res.status(429).json({ error: `Too many attempts. Please try again in ${minutes} minute(s).`, retryInMinutes: minutes });
      return;
    }
  }

  if (!phone || phone.length < 6) {
    res.status(400).json({ error: "Please provide a valid WhatsApp number" });
    return;
  }

  const Sub = getSubscriptionModel(result.db);

  const digits = corePhoneDigits(phone);

  // Require a full local number (10 core digits for BD) so partial
  // numbers cannot be used to sweep other customers' accounts.
  if (digits.length < 10) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const pinCheck = await portalAuth(result.db, digits, req);
  if (!pinCheck.ok) { res.status(pinCheck.status).json({ error: pinCheck.error }); return; }

  const regex = phoneEndRegex(digits);

  // Cancelled subscriptions are not shown: the account was removed from the
  // customer, so it should not appear in the portal at all (nor count toward
  // "next expiry" or "pay all"). Nothing is deleted; admin still sees them.
  const subs = await Sub.find({
    whatsappNumber: { $regex: regex },
    isDeleted: { $ne: true },
    isCancelled: { $ne: true },
  });

  if (subs.length === 0) {
    res.json({ found: false, subscriptions: [] });
    return;
  }

  const [history, extra, accountPasswords] = await Promise.all([
    customerPaymentHistory(result.db, subs),
    portalPaymentData(result.db, subs, digits),
    // The shared account's current password (same one admin shows). A
    // subscription's own accountPassword can be stale after a password change.
    inventoryPasswordsFor(result.db, subs as any[]),
  ]);

  const subscriptions = subs.map((sub: any) => {
    const id = String(sub._id);
    const price = extra.perSub.get(id);
    const expiryDate = new Date(sub.expiryDate);
    const isOneTime = Boolean(sub.isOneTime);
    const daysLeft = isOneTime ? 99999 : calcDaysLeft(expiryDate);
    const deviceName = sub.deviceName || "";
    const isTvDevice = /tv/i.test(deviceName) || sub.deviceType === "TV" || sub.deviceType === "TV+All";
    const isCancelled = Boolean(sub.isCancelled);
    // Expired or cancelled: password and profile PIN are never sent.
    const locked = isCancelled || (!isOneTime && daysLeft <= 0);
    return {
      id,
      monthlyPrice: price?.monthlyPrice || 0,
      priceSource: price?.priceSource || "none",
      priceOptions: price?.priceOptions || [],
      device: price?.device || "mobile",
      product: sub.product || "Unknown",
      profileName: sub.profileName || "",
      customerName: sub.customerName,
      gmail: sub.gmail || "",
      accountPassword: locked ? "" : accountPasswords.get(accountKey(sub.product, sub.gmail)) || sub.accountPassword || "",
      pin: locked ? "" : sub.pin || "",
      locked,
      deviceName,
      isTvDevice,
      isCancelled,
      isOneTime,
      startDate: new Date(sub.startDate).toISOString(),
      expiryDate: expiryDate.toISOString(),
      daysLeft,
      isExpired: isOneTime ? false : daysLeft <= 0,
    };
  });

  res.json({ found: true, phone: digits, subscriptions, history: history.all, payment: extra.payment, payments: extra.payments });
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
      imageUrl: item.imageUrl || "",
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
    portalTheme: (seller as any).portalTheme || "indigo",
    pinRequired: await getTenantConnection((seller as any).tenantMongoUri).then(pinRequired).catch(() => false),
    primaryCurrency: (seller as any).primaryCurrency || "BDT",
    secondaryCurrency: (seller as any).secondaryCurrency || "USD",
    exchangeRate: (seller as any).exchangeRate || 120,
  });
});

// ---------------------------------------------------------------------------
// POST /api/portal/:sellerUsername/otp   Body: { phone, product }
// Public. Returns the Netflix code from the forwarded-mail inbox.
// Only for the main business (super admin) portal. Rules come from the
// HouseholdCodeSettings document edited in the admin panel.
// ---------------------------------------------------------------------------
const otpIpLimiter = createLimiter(15, 60 * 60 * 1000);

router.post("/portal/:sellerUsername/otp", async (req, res): Promise<void> => {
  const sellerUsername = String(req.params.sellerUsername);
  const ip = clientIp(req);
  const { phone: rawPhone, product, type, choice } = req.body as { phone?: string; product?: string; type?: string; choice?: string };
  const kind: CodeKind = type === "household" ? "household" : "sign_in";

  const settings = await getCodeSettings();
  const seller = await getSellerBySlug(sellerUsername);
  if (!seller || !(seller as any).isSuperAdmin || !settings.enabled || !(await mailboxConfigured())) {
    res.status(503).json({ error: "CODE_SERVICE_NOT_READY" });
    return;
  }

  if (!otpIpLimiter(`otp::${ip}`).allowed) {
    res.status(429).json({ error: "এই ডিভাইস থেকে অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।" });
    return;
  }

  const phone = corePhoneDigits(rawPhone || "");
  if (phone.length < 10 || !product) {
    res.status(400).json({ error: "Phone number and product are required." });
    return;
  }

  const log = (result: string, extra: Record<string, unknown> = {}) =>
    HouseholdCodeLog.create({ phone, product, ip, kind, result, ...extra }).catch(() => {});

  if (settings.blockedPhones.includes(phone)) {
    await log("blocked");
    res.status(403).json({ error: "আপনার জন্য অটো কোড বন্ধ আছে। WhatsApp এ যোগাযোগ করুন।" });
    return;
  }

  const db = await getTenantConnection((seller as any).tenantMongoUri);
  const pinCheck = await portalAuth(db, phone, req);
  if (!pinCheck.ok) { await log("pin"); res.status(pinCheck.status).json({ error: pinCheck.error }); return; }
  const Sub = getSubscriptionModel(db);
  const escapedProduct = product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const subs = await Sub.find({
    whatsappNumber: { $regex: phoneEndRegex(phone) },
    product: { $regex: new RegExp(`^${escapedProduct}$`, "i") },
    isDeleted: { $ne: true },
    isCancelled: { $ne: true },
  }).lean() as any[];

  // Prefer an active one if the customer has several of the same product.
  const active = subs.filter(s => s.isOneTime || new Date(s.expiryDate).getTime() > Date.now());
  const sub = active[0] || subs[0];
  if (!sub) {
    await log("not_found");
    res.status(404).json({ error: "এই নাম্বারে এই সাবস্ক্রিপশন পাওয়া যায়নি।" });
    return;
  }

  const base = {
    customerName: sub.customerName || "",
    profileName: sub.profileName || "",
    accountEmail: (sub.gmail || "").trim().toLowerCase(),
  };

  if (!active.length) {
    await log("expired", base);
    res.status(403).json({ error: "আপনার সাবস্ক্রিপশনের মেয়াদ শেষ। রিনিউ করলে কোড পাবেন।" });
    return;
  }

  // TV customers get codes too (sign-in, Watch temporarily, I'm travelling).
  // Only the "Update Household" mail (no code, just a button) stays with the
  // admin, see below.
  const isTv = /tv/i.test(sub.deviceName || "") || sub.deviceType === "TV" || sub.deviceType === "TV+All";

  if (!base.accountEmail) {
    await log("error", { ...base, detail: "no account email on subscription" });
    res.status(400).json({ error: "এই সাবস্ক্রিপশনে কোনো Netflix একাউন্ট যুক্ত নেই। WhatsApp এ যোগাযোগ করুন।" });
    return;
  }

  // Per-customer limits, counted from the log so they survive restarts.
  const counted = { phone, result: { $in: ["success", "link_shared", "no_mail", "no_code", "link_only"] } };
  const [lastHour, lastDay] = await Promise.all([
    HouseholdCodeLog.countDocuments({ ...counted, createdAt: { $gte: new Date(Date.now() - 3600_000) } }),
    HouseholdCodeLog.countDocuments({ ...counted, createdAt: { $gte: new Date(Date.now() - 86400_000) } }),
  ]);
  if (lastHour >= settings.maxPerHour || lastDay >= settings.maxPerDay) {
    await log("limit", base);
    res.status(429).json({
      error: lastHour >= settings.maxPerHour
        ? `ঘণ্টায় সর্বোচ্চ ${settings.maxPerHour} বার কোড নেওয়া যায়। একটু পর আবার চেষ্টা করুন।`
        : `দিনে সর্বোচ্চ ${settings.maxPerDay} বার কোড নেওয়া যায়। আগামীকাল আবার চেষ্টা করুন বা WhatsApp এ যোগাযোগ করুন।`,
    });
    return;
  }

  try {
    // A household mail does not stop us giving a code: phone/laptop customers
    // always get the code if one came in; TV customers too, unless they asked
    // for "Update Household" itself (that flow needs the mail's button).
    const preferCode = !isTv || choice !== "update";
    const r = await findLatest(base.accountEmail, settings.lookbackMinutes, kind, { preferCode });
    if (r.kind === "code") {
      await log("success", { ...base, code: r.code, detail: `${r.subject}${r.source === "page" ? " (read from Get Code page)" : ""}` });
      res.json({ type: "code", code: r.code, receivedAt: r.receivedAt, mailKind: r.mailKind, source: r.source });
      return;
    }
    if (r.kind === "links" && r.mailKind === "temporary_access" && r.links.length > 0) {
      // Temporary access code: the server could not read the code from the
      // Get Code page, so the customer opens the link and sees it there.
      await log("link_shared", { ...base, detail: `${r.subject} (Get Code link; page: ${r.pageError || "?"})` });
      res.json({ type: "get_code_link", links: r.links, receivedAt: r.receivedAt, mailKind: r.mailKind });
      return;
    }
    if (r.kind === "links") {
      if (r.mailKind === "household" && isTv) {
        // Update Household on a TV. One account can keep only one TV in its
        // household, so this is switched on/off in settings and limited.
        const link = updateLink(r.links);
        if (!settings.tvUpdateEnabled || !link) {
          await log("link_only", { ...base, detail: `${r.subject} (TV update household${link ? "" : ", no button"})` });
          res.status(404).json({ error: "TV_UPDATE_HOUSEHOLD" });
          return;
        }
        const row = {
          accountEmail: base.accountEmail, product: sub.product || "", phone,
          customerName: base.customerName, profileName: base.profileName,
          linkUrl: link.url, linkLabel: link.label, mailAt: new Date(r.receivedAt),
        };
        const warnings = await tvUpdateWarnings(settings, base.accountEmail, phone, db);
        if (settings.tvUpdateMode === "direct") {
          if (warnings.length) {
            await TvHouseholdUpdate.create({ ...row, linkUrl: "", status: "blocked", reason: warnings.map(w => `${w.kind}: ${w.text}`).join(" | ") });
            await log("tv_blocked", { ...base, detail: warnings.map(w => w.text).join(" | ").slice(0, 300) });
            res.status(409).json({ error: warnings.some(w => w.kind === "other_user") ? "TV_UPDATE_CONFLICT" : "TV_UPDATE_LIMIT" });
            return;
          }
          await TvHouseholdUpdate.create({ ...row, status: "done", reason: "direct", decidedAt: new Date(), decidedBy: "auto" });
          await log("link_shared", { ...base, detail: `${r.subject} (TV update household, direct)` });
          res.json({ type: "tv_update_link", links: [link], receivedAt: r.receivedAt });
          return;
        }
        // Approval mode: the admin sees the request (with warnings) and decides.
        await expireOldPending();
        const existing = (await TvHouseholdUpdate.findOne({ phone, accountEmail: base.accountEmail, status: "pending" }).sort({ createdAt: -1 })) as any;
        let id: string;
        if (existing) {
          existing.linkUrl = link.url; existing.linkLabel = link.label; existing.mailAt = row.mailAt;
          existing.reason = warnings.map(w => `${w.kind}: ${w.text}`).join(" | ");
          await existing.save();
          id = String(existing._id);
        } else {
          const created = await TvHouseholdUpdate.create({ ...row, status: "pending", reason: warnings.map(w => `${w.kind}: ${w.text}`).join(" | ") });
          id = String(created._id);
        }
        await log("tv_pending", { ...base, detail: `${r.subject} (TV update household, waiting for admin)` });
        res.json({ type: "tv_update_pending", requestId: id, minutes: PENDING_MINUTES });
        return;
      }
      if (settings.shareHouseholdLinks && r.links.length > 0) {
        await log("link_shared", { ...base, code: r.code || "", detail: r.subject });
        res.json({ type: "links", links: r.links, code: r.code, receivedAt: r.receivedAt });
      } else {
        // Only an "Update household" mail, no code mail in the window. Tell
        // the customer how to get a code instead of sending them to WhatsApp.
        await log("link_only", { ...base, detail: r.subject });
        res.status(404).json({ error: "HOUSEHOLD_NO_CODE" });
      }
      return;
    }
    await log("no_mail", base);
    res.status(404).json({
      error: kind === "sign_in"
        ? `গত ${settings.lookbackMinutes} মিনিটে আপনার একাউন্টে Netflix এর কোনো সাইন ইন কোড আসেনি। Netflix এ "Send sign-in code" / "Send Email" চেপে ৩০ সেকেন্ড পর আবার চেষ্টা করুন।`
        : `গত ${settings.lookbackMinutes} মিনিটে আপনার একাউন্টে Netflix এর কোনো হাউসহোল্ড / টেম্পোরারি কোডের মেইল আসেনি। TV/ডিভাইসে "Watch temporarily" বা "I'm travelling" চেপে "Send Email" দিন, ৩০ সেকেন্ড পর আবার চেষ্টা করুন।`,
    });
  } catch (err: any) {
    console.error("[code] mailbox error:", err?.message || err);
    await log("error", { ...base, detail: String(err?.message || err).slice(0, 300) });
    res.status(502).json({ error: "এই মুহূর্তে কোড আনা যাচ্ছে না। একটু পর চেষ্টা করুন বা WhatsApp এ যোগাযোগ করুন।" });
  }
});

// Customer checks their TV Update Household request (approval mode).
router.post("/portal/:sellerUsername/tv-update-status", async (req, res): Promise<void> => {
  const seller = await getSellerBySlug(String(req.params.sellerUsername));
  if (!seller || !(seller as any).isSuperAdmin) { res.status(404).json({ error: "NOT_FOUND" }); return; }
  const phone = corePhoneDigits(String(req.body?.phone || ""));
  const id = String(req.body?.id || "");
  if (phone.length < 10 || !/^[a-f0-9]{24}$/i.test(id)) { res.status(400).json({ error: "BAD_REQUEST" }); return; }
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  const pinCheck = await portalAuth(db, phone, req);
  if (!pinCheck.ok) { res.status(pinCheck.status).json({ error: pinCheck.error }); return; }
  await expireOldPending();
  const r = (await TvHouseholdUpdate.findById(id).lean()) as any;
  if (!r || r.phone !== phone) { res.status(404).json({ error: "NOT_FOUND" }); return; }
  res.json({
    status: r.status,
    links: r.status === "done" && r.linkUrl ? [{ label: r.linkLabel || "Update Household", url: r.linkUrl }] : [],
    adminDone: r.status === "done" && r.decidedBy !== "auto" && !r.linkUrl,
  });
});

export default router;
