import { Router, type IRouter, type Request } from "express";
import type mongoose from "mongoose";
import { Seller } from "../models/Seller";
import { requireAuth, requirePermission } from "../middlewares/requireAuth";
import {
  getTenantConnection, getSubscriptionModel, getCustomerProfileModel, getPortalPinModel, getCustomerSessionModel,
} from "../lib/tenantDb";
import { createLimiter, clientIp, corePhoneDigits, phoneEndRegex, looseNameRegex } from "../lib/rateLimit";
import {
  verifyPin, setPin, unlockPin, createSession, sessionPhone, endSession, endAllSessions, pinRequired,
} from "../lib/portalPin";
import { customerList } from "./customer-payments";

// Customer portal login (number + PIN, 30 day session cookie) and the
// customer's own profile. Only the main portal (super admin seller) has this.

const router: IRouter = Router();

// Preset avatar ids drawn by the portal (components/portal-avatars.tsx).
const AVATARS = new Set(Array.from({ length: 16 }, (_, i) => `a${i + 1}`));
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Login tries per device: 10 per 15 minutes. Each number also locks after 5 wrong PINs.
const loginIpLimiter = createLimiter(10, 15 * 60 * 1000);
// Profile saves and PIN changes per device.
const writeIpLimiter = createLimiter(20, 15 * 60 * 1000);

async function mainPortalDb(slug: string): Promise<mongoose.Connection | null> {
  let seller = await Seller.findOne({ brandSlug: slug });
  if (!seller) seller = await Seller.findOne({ username: slug });
  if (!seller || !(seller as any).isSuperAdmin) return null;
  return getTenantConnection((seller as any).tenantMongoUri);
}

/** Name and email already on the customer's subscriptions, newest first. */
async function knownDetails(db: mongoose.Connection, phone: string) {
  const subs = (await getSubscriptionModel(db)
    .find({ whatsappNumber: { $regex: phoneEndRegex(phone) }, isDeleted: { $ne: true } })
    .select("customerName customerEmail whatsappNumber expiryDate isCancelled")
    .sort({ expiryDate: -1 })
    .lean()) as any[];
  const live = subs.filter(s => !s.isCancelled);
  const pick = live.length ? live : subs;
  return {
    hasSubscriptions: live.length > 0,
    name: String(pick.find(s => s.customerName)?.customerName || "").trim(),
    email: String(pick.find(s => s.customerEmail)?.customerEmail || "").trim().toLowerCase(),
    whatsappNumber: String(pick[0]?.whatsappNumber || ""),
  };
}

function publicProfile(p: any, phone: string) {
  return {
    phone,
    name: p?.name || "",
    email: p?.email || "",
    altPhone: p?.altPhone || "",
    avatar: p?.avatar || "",
    consentMarketing: Boolean(p?.consentMarketing),
    completed: Boolean(p?.completedAt),
    lastLoginAt: p?.lastLoginAt ? new Date(p.lastLoginAt).toISOString() : null,
  };
}

/** Makes sure a profile exists, filled from the subscriptions the first time. */
async function ensureProfile(db: mongoose.Connection, phone: string) {
  const Profile = getCustomerProfileModel(db);
  let p = (await Profile.findOne({ phone }).lean()) as any;
  if (!p) {
    const known = await knownDetails(db, phone);
    await Profile.updateOne(
      { phone },
      { $setOnInsert: { phone, name: known.name, email: EMAIL_RX.test(known.email) ? known.email : "", createdAt: new Date(), updatedAt: new Date() } },
      { upsert: true },
    );
    p = await Profile.findOne({ phone }).lean();
  }
  return p;
}

const ipOk = (limiter: ReturnType<typeof createLimiter>, key: string, req: Request) => limiter(`${key}::${clientIp(req)}`).allowed;

// ---------------------------------------------------------------------------
// Customer side
// ---------------------------------------------------------------------------
router.post("/portal/:slug/login", async (req, res): Promise<void> => {
  if (!ipOk(loginIpLimiter, "login", req)) {
    res.status(429).json({ error: "TOO_MANY", message: "এই ডিভাইস থেকে অনেকবার চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।" });
    return;
  }
  const db = await mainPortalDb(String(req.params.slug));
  if (!db) { res.status(404).json({ error: "NOT_FOUND" }); return; }
  const phone = corePhoneDigits(String(req.body?.phone || ""));
  const pin = String(req.body?.pin || "").replace(/\D/g, "").slice(0, 8);
  if (phone.length < 10) { res.status(400).json({ error: "BAD_PHONE" }); return; }

  const check = await verifyPin(db, phone, pin);
  if (!check.ok) { res.status(check.status).json({ error: check.error }); return; }

  await createSession(db, req, res, phone);
  await ensureProfile(db, phone);
  const now = new Date();
  const Profile = getCustomerProfileModel(db);
  await Profile.updateOne({ phone, firstLoginAt: null }, { $set: { firstLoginAt: now } });
  const p = await Profile.findOneAndUpdate({ phone }, { $set: { lastLoginAt: now }, $inc: { loginCount: 1 } }, { new: true }).lean();
  res.json({ ok: true, profile: publicProfile(p, phone) });
});

router.get("/portal/:slug/me", async (req, res): Promise<void> => {
  const db = await mainPortalDb(String(req.params.slug));
  if (!db) { res.json({ loggedIn: false }); return; }
  const phone = await sessionPhone(db, req);
  if (!phone) { res.json({ loggedIn: false }); return; }
  const p = await ensureProfile(db, phone);
  res.json({ loggedIn: true, profile: publicProfile(p, phone) });
});

router.post("/portal/:slug/logout", async (req, res): Promise<void> => {
  const db = await mainPortalDb(String(req.params.slug));
  if (db) await endSession(db, req, res);
  res.json({ ok: true });
});

router.put("/portal/:slug/profile", async (req, res): Promise<void> => {
  if (!ipOk(writeIpLimiter, "profile", req)) { res.status(429).json({ error: "TOO_MANY" }); return; }
  const db = await mainPortalDb(String(req.params.slug));
  if (!db) { res.status(404).json({ error: "NOT_FOUND" }); return; }
  const phone = await sessionPhone(db, req);
  if (!phone) { res.status(401).json({ error: "LOGIN_REQUIRED" }); return; }

  const b = req.body || {};
  const name = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120);
  const altRaw = String(b.altPhone || "").trim();
  const altPhone = altRaw ? corePhoneDigits(altRaw) : "";
  const avatar = String(b.avatar || "");
  if (name.length < 2) { res.status(400).json({ error: "নাম লিখুন।" }); return; }
  if (email && !EMAIL_RX.test(email)) { res.status(400).json({ error: "ইমেইল ঠিক নেই। যেমন name@gmail.com" }); return; }
  if (altPhone && altPhone.length !== 10) { res.status(400).json({ error: "বিকল্প নাম্বারটি পুরো দিন (যেমন 01712345678)।" }); return; }
  if (avatar && !AVATARS.has(avatar)) { res.status(400).json({ error: "অবতার বেছে নিন।" }); return; }

  const Profile = getCustomerProfileModel(db);
  const cur = (await ensureProfile(db, phone)) as any;
  const consent = Boolean(b.consentMarketing);
  const now = new Date();
  const p = await Profile.findOneAndUpdate(
    { phone },
    {
      $set: {
        name, email, altPhone: altPhone ? `0${altPhone}` : "", avatar,
        consentMarketing: consent,
        consentAt: consent !== Boolean(cur?.consentMarketing) ? now : cur?.consentAt || null,
        completedAt: cur?.completedAt || now,
        updatedAt: now,
      },
    },
    { new: true },
  ).lean();
  res.json({ ok: true, profile: publicProfile(p, phone) });
});

router.post("/portal/:slug/change-pin", async (req, res): Promise<void> => {
  if (!ipOk(writeIpLimiter, "pin", req)) { res.status(429).json({ error: "TOO_MANY" }); return; }
  const db = await mainPortalDb(String(req.params.slug));
  if (!db) { res.status(404).json({ error: "NOT_FOUND" }); return; }
  const phone = await sessionPhone(db, req);
  if (!phone) { res.status(401).json({ error: "LOGIN_REQUIRED" }); return; }

  const current = String(req.body?.currentPin || "").replace(/\D/g, "");
  const next = String(req.body?.newPin || "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(next)) { res.status(400).json({ error: "নতুন PIN ৬ সংখ্যার হতে হবে।" }); return; }
  if (/^(\d)\1{5}$/.test(next) || "0123456789".includes(next) || "9876543210".includes(next)) {
    res.status(400).json({ error: "এত সহজ PIN দেবেন না (যেমন 111111 বা 123456)।" });
    return;
  }
  const check = await verifyPin(db, phone, current);
  if (!check.ok) { res.status(check.status).json({ error: check.error }); return; }

  await setPin(db, phone, next);
  // Log out every other device, then give this one a fresh session.
  await endAllSessions(db, phone);
  await createSession(db, req, res, phone);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Admin: customer profiles
// ---------------------------------------------------------------------------
router.get("/customer-profiles", requireAuth, requirePermission("customers"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb as mongoose.Connection;
  const [customers, profiles, pins, loginOn] = await Promise.all([
    customerList(db),
    getCustomerProfileModel(db).find({}).lean() as Promise<any[]>,
    getPortalPinModel(db).find({}).select("phone lockedUntil hardLocked").lean() as Promise<any[]>,
    pinRequired(db),
  ]);
  const byPhone = new Map(profiles.map(p => [p.phone, p]));
  const pinBy = new Map(pins.map(p => [p.phone, p]));
  const now = Date.now();

  const all = customers.map(c => {
    const p = byPhone.get(c.phone);
    const pin = pinBy.get(c.phone);
    return {
      phone: c.phone,
      whatsappNumber: c.whatsappNumber,
      subscriptionName: c.customerName,
      products: c.products,
      active: c.latestExpiry > now,
      name: p?.name || "",
      email: p?.email || "",
      altPhone: p?.altPhone || "",
      avatar: p?.avatar || "",
      consentMarketing: Boolean(p?.consentMarketing),
      completed: Boolean(p?.completedAt),
      firstLoginAt: p?.firstLoginAt || null,
      lastLoginAt: p?.lastLoginAt || null,
      loginCount: p?.loginCount || 0,
      hasPin: Boolean(pin),
      locked: Boolean(pin && (pin.hardLocked || (pin.lockedUntil && new Date(pin.lockedUntil).getTime() > now))),
      hardLocked: Boolean(pin?.hardLocked),
    };
  });

  const counts = {
    total: all.length,
    loggedIn: all.filter(r => r.lastLoginAt).length,
    neverLoggedIn: all.filter(r => !r.lastLoginAt).length,
    noEmail: all.filter(r => !r.email).length,
    consent: all.filter(r => r.consentMarketing).length,
    locked: all.filter(r => r.locked).length,
    noPin: all.filter(r => !r.hasPin).length,
  };

  let list = all;
  const q = String(req.query.q || "").trim();
  if (q) {
    const digits = corePhoneDigits(q);
    const nameRx = looseNameRegex(q);
    const ql = q.toLowerCase();
    list = list.filter(r => nameRx.test(r.name) || nameRx.test(r.subscriptionName) || (r.email && r.email.includes(ql)) ||
      (digits.length >= 4 && (r.phone.includes(digits) || r.altPhone.includes(digits))));
  }
  switch (String(req.query.filter || "")) {
    case "loggedIn": list = list.filter(r => r.lastLoginAt); break;
    case "neverLoggedIn": list = list.filter(r => !r.lastLoginAt); break;
    case "noEmail": list = list.filter(r => !r.email); break;
    case "consent": list = list.filter(r => r.consentMarketing); break;
    case "locked": list = list.filter(r => r.locked); break;
  }
  list.sort((a, b) => (b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0) - (a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0)
    || a.subscriptionName.localeCompare(b.subscriptionName));

  const all_ = req.query.all === "1";
  res.json({ loginRequired: loginOn, counts, shown: list.length, rows: all_ ? list : list.slice(0, 200) });
});

router.post("/customer-profiles/:phone/unlock", requireAuth, requirePermission("customers"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb as mongoose.Connection;
  const phone = corePhoneDigits(String(req.params.phone));
  if (phone.length < 10) { res.status(400).json({ error: "Invalid number" }); return; }
  await unlockPin(db, phone);
  res.json({ ok: true });
});

router.post("/customer-profiles/:phone/logout", requireAuth, requirePermission("customers"), async (req, res): Promise<void> => {
  const db = (req as any).tenantDb as mongoose.Connection;
  const phone = corePhoneDigits(String(req.params.phone));
  if (phone.length < 10) { res.status(400).json({ error: "Invalid number" }); return; }
  const r = await getCustomerSessionModel(db).deleteMany({ phone });
  res.json({ ok: true, ended: r.deletedCount || 0 });
});

export default router;
