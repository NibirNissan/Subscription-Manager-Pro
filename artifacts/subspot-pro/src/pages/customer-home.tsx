import { corePhone } from "@/lib/search";
import { useState, useEffect, useCallback, useRef, createContext, useContext } from "react";
import { useParams } from "wouter";
import { format } from "date-fns";
import {
  Loader2, Phone, ArrowRight, Copy, Check, Eye, EyeOff, RefreshCw,
  KeyRound, ShoppingBag, ChevronDown, LogOut, Tv, AlertCircle, HelpCircle,
  MessageCircle, Sparkles, ShieldCheck, Zap, Lock, CalendarDays,
  Wallet, History, X, CheckCircle2, Clock, XCircle, UserRound, Mail, Save,
} from "lucide-react";
import { useCurrency } from "@/contexts/currency-context";
import { InstallStrip } from "@/components/pwa-install";
import { PortalChatWidget } from "@/components/portal-chat-widget";
import { AvatarSvg, AVATARS } from "@/components/portal-avatars";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";

// ---------------------------------------------------------------------------
// Customer portal (minimal). Customers type the phone number they bought
// with and see every subscription under it, plus products from Shop Manager.
// Served at /customer, /portal and /portal/<default slug>.
// ---------------------------------------------------------------------------

const DEFAULT_SLUG = import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot";
const API = import.meta.env.BASE_URL.replace(/\/$/, "");

interface HistoryRow { id: string; date: string; amount: number; type: string; months: number; product: string; profileName: string }
interface Sub {
  id: string;
  monthlyPrice: number;
  priceSource: string;
  priceOptions: { months: number; amount: number }[];
  device?: DeviceKey;
  product: string;
  profileName: string;
  customerName: string;
  gmail: string;
  accountPassword: string;
  pin: string;
  deviceName: string;
  isTvDevice: boolean;
  isCancelled: boolean;
  /** Expired or cancelled: password and PIN are hidden by the server. */
  locked?: boolean;
  isOneTime: boolean;
  startDate: string;
  expiryDate: string;
  daysLeft: number;
  isExpired: boolean;
}

interface PayMethod { type: string; number: string; accountType: string; note: string; label?: string; bankName?: string; accountName?: string; branch?: string; details?: string }
type DeviceKey = "mobile" | "tv" | "tvall";
interface PriceRow { product: string; device: "any" | DeviceKey; months: number; price: number }
interface PayInfo { enabled: boolean; methods: PayMethod[]; instructions: string; maxMonths: number; combos?: PriceRow[] }
interface PortalPayment {
  id: string; createdAt: string; status: "pending" | "approved" | "rejected"; method: string; methodLabel?: string; trxId: string;
  amountSent: number; expectedTotal: number; approvedTotal: number; rejectReason: string;
  items: { subscriptionId: string; product: string; profileName: string; months: number; approvedMonths: number; expiryAfter: string | null }[];
}

interface SellerInfo {
  businessName: string;
  displayName: string;
  phone: string;
  logoUrl?: string;
  publicBrandName?: string;
  portalTheme?: string;
  pinRequired?: boolean;
  primaryCurrency?: string;
  secondaryCurrency?: string;
  exchangeRate?: number;
}

interface Profile {
  phone: string; name: string; email: string; altPhone: string; avatar: string;
  consentMarketing: boolean; completed: boolean; lastLoginAt: string | null;
}

interface ShopProduct { id: string; productName: string; description: string; price: number; category: string }
interface PriceItem { id: string; productName: string; price: number; details: string }
interface KbEntry { id: string; topic: string; question: string; answer: string }

type CodeKind = "sign_in" | "household";
// What the customer picked: sign-in code, temporary code (Watch temporarily /
// I'm travelling) or Update Household. The last two use the "household" request.
type CodeChoice = "sign_in" | "temporary" | "update";

type CodeState =
  | { stage: "choose" }
  | { stage: "steps" }
  | { stage: "links"; links: { label: string; url: string }[]; code: string | null }
  | { stage: "get_code_link"; links: { label: string; url: string }[] }
  | { stage: "tv_update_link"; links: { label: string; url: string }[] }
  | { stage: "tv_update_pending"; id: string }
  | { stage: "tv_update_done" }
  | { stage: "loading" }
  | { stage: "code"; code: string; secondsLeft: number; temporary?: boolean }
  | { stage: "not_ready" }
  | { stage: "error"; message: string };

const BRAND_COLORS: Array<[string[], string]> = [
  [["netflix"], "#E50914"],
  [["prime", "amazon"], "#00A8E1"],
  [["spotify"], "#1DB954"],
  [["youtube"], "#FF0000"],
  [["disney", "hotstar"], "#0E47A1"],
  [["chatgpt", "gpt", "openai"], "#10A37F"],
  [["canva"], "#00C4CC"],
];

function brandColor(name: string) {
  const n = name.toLowerCase();
  for (const [keys, c] of BRAND_COLORS) if (keys.some(k => n.includes(k))) return c;
  return "#4F46E5";
}

// Portal colour themes. Admin picks one in Settings (Seller.portalTheme);
// ?theme=orange in the URL previews a theme without saving.
const THEMES = {
  indigo: {
    heroBg: "#0b0b1a",
    glow: "radial-gradient(60rem 30rem at 10% -10%, rgba(99,102,241,.55), transparent 60%), radial-gradient(40rem 24rem at 100% 0%, rgba(229,9,20,.35), transparent 60%)",
    accent: "text-indigo-600",
    primary: "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-indigo-600/30",
    solid: "bg-indigo-600 hover:bg-indigo-700",
    groupSolid: "group-hover:bg-indigo-600",
    soft: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
    focus: "focus-within:border-indigo-500 focus-within:ring-indigo-100",
    formShadow: "shadow-indigo-950/40",
  },
  orange: {
    heroBg: "#170b04",
    glow: "radial-gradient(60rem 30rem at 10% -10%, rgba(249,115,22,.6), transparent 60%), radial-gradient(40rem 24rem at 100% 0%, rgba(244,63,94,.38), transparent 60%)",
    accent: "text-orange-600",
    primary: "bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 shadow-orange-500/30",
    solid: "bg-orange-500 hover:bg-orange-600",
    groupSolid: "group-hover:bg-orange-500",
    soft: "bg-orange-50 text-orange-700 hover:bg-orange-100",
    focus: "focus-within:border-orange-500 focus-within:ring-orange-100",
    formShadow: "shadow-orange-950/40",
  },
  green: {
    heroBg: "#04110b",
    glow: "radial-gradient(60rem 30rem at 10% -10%, rgba(16,185,129,.5), transparent 60%), radial-gradient(40rem 24rem at 100% 0%, rgba(20,184,166,.32), transparent 60%)",
    accent: "text-[#34d399]",
    primary: "bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-emerald-500/30",
    solid: "bg-emerald-600 hover:bg-emerald-700",
    groupSolid: "group-hover:bg-emerald-600",
    soft: "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25",
    focus: "focus-within:border-emerald-500 focus-within:ring-emerald-500/20",
    formShadow: "shadow-emerald-950/40",
  },
  crimson: {
    heroBg: "#02060E",
    glow: "radial-gradient(60rem 30rem at 50% -10%, rgba(197,3,55,.55), transparent 60%), radial-gradient(40rem 24rem at 100% 10%, rgba(197,3,55,.25), transparent 60%)",
    accent: "text-[#ff3b6b]",
    primary: "bg-gradient-to-r from-[#C50337] to-[#e11d48] hover:from-[#a5022e] hover:to-[#be123c] shadow-[#C50337]/30",
    solid: "bg-[#C50337] hover:bg-[#a5022e]",
    groupSolid: "group-hover:bg-[#C50337]",
    soft: "bg-[#C50337]/15 text-[#ff8fab] hover:bg-[#C50337]/25",
    focus: "focus-within:border-[#C50337] focus-within:ring-[#C50337]/20",
    formShadow: "shadow-black/50",
  },
} as const;
type ThemeKey = keyof typeof THEMES;
/** Picker order, names and swatch colours. */
const THEME_CHOICES: Array<{ key: ThemeKey; name: string; color: string }> = [
  { key: "indigo", name: "Blue", color: "#6366f1" },
  { key: "orange", name: "Orange", color: "#f97316" },
  { key: "green", name: "Green", color: "#10b981" },
  { key: "crimson", name: "Crimson Noir", color: "#C50337" },
];
const themeStoreKey = (slug: string, phone?: string) => `portal_theme_${slug}${phone ? `_${phone}` : ""}`;
function readThemeChoice(slug: string, phone?: string): ThemeKey | "" {
  try {
    const v = (phone && localStorage.getItem(themeStoreKey(slug, phone))) || localStorage.getItem(themeStoreKey(slug)) || "";
    return v in THEMES ? (v as ThemeKey) : "";
  } catch { return ""; }
}
function saveThemeChoice(slug: string, key: ThemeKey, phone?: string) {
  try {
    localStorage.setItem(themeStoreKey(slug), key);
    if (phone) localStorage.setItem(themeStoreKey(slug, phone), key);
  } catch { /* ignore */ }
}
type Theme = (typeof THEMES)[keyof typeof THEMES];
const ThemeCtx = createContext<Theme>(THEMES.indigo);
const useTheme = () => useContext(ThemeCtx);

// Order: ?theme= preview > the client's own pick (this browser) > seller default.
function themeKey(saved?: string, own?: string): ThemeKey {
  let preview = "";
  try { preview = new URLSearchParams(window.location.search).get("theme") || ""; } catch { /* ignore */ }
  for (const k of [preview, own, saved]) if (k && k in THEMES) return k as ThemeKey;
  return "indigo";
}

function ThemePicker({ value, onPick }: { value: ThemeKey; onPick: (k: ThemeKey) => void }) {
  const [open, setOpen] = useState(false);
  const cur = THEME_CHOICES.find(c => c.key === value) || THEME_CHOICES[0];
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(v => !v)} title="কালার থিম" aria-label="কালার থিম বদলান"
        className="flex items-center justify-center w-9 h-9 rounded-full border border-white/15 hover:bg-white/10">
        <span className="w-4 h-4 rounded-full ring-2 ring-white/40" style={{ background: cur.color }} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 z-40 w-52 rounded-2xl border border-white/10 p-2 shadow-2xl" style={{ background: "var(--pd-surface-solid)" }}>
            <p className="px-2 pt-1 pb-2 text-xs text-white/60">আপনার পছন্দের কালার</p>
            {THEME_CHOICES.map(c => (
              <button key={c.key} type="button" onClick={() => { onPick(c.key); setOpen(false); }}
                className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-xl text-sm text-left hover:bg-white/10 ${c.key === value ? "bg-white/10" : ""}`}>
                <span className="w-5 h-5 rounded-full shrink-0" style={{ background: c.color }} />
                <span className="flex-1 text-white/90">{c.name}</span>
                {c.key === value && <Check size={15} className="text-white/80" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function waLink(number: string, text: string) {
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : "";
}

function normalizeWa(phone: string): string {
  const d = (phone || "").replace(/\D/g, "");
  if (d.startsWith("01") && d.length === 11) return "88" + d;
  return d;
}

function safeGet(key: string) { try { return sessionStorage.getItem(key) || ""; } catch { return ""; } }
function safeSet(key: string, v: string) { try { v ? sessionStorage.setItem(key, v) : sessionStorage.removeItem(key); } catch { /* ignore */ } }

const pinKeyFor = (slug: string) => `portal_pin_${slug}`;
function pinHeaders(slug: string): Record<string, string> {
  const pin = safeGet(pinKeyFor(slug));
  return pin ? { "x-portal-pin": pin } : {};
}
const PIN_ERRORS: Record<string, string> = {
  PIN_REQUIRED: "আপনার PIN দিন।",
  PIN_WRONG: "নাম্বার বা PIN ভুল হয়েছে। আবার চেষ্টা করুন।",
  PIN_NOT_SET: "আপনার PIN এখনো তৈরি হয়নি। WhatsApp এ মেসেজ দিয়ে PIN নিয়ে নিন।",
  PIN_LOCKED: "অনেকবার ভুল PIN দেওয়া হয়েছে। ৩০ মিনিট পর আবার চেষ্টা করুন।",
  PIN_HARD_LOCKED: "নিরাপত্তার জন্য এই নাম্বারের লগইন বন্ধ করা হয়েছে। খুলতে WhatsApp এ মেসেজ দিন।",
  BAD_PHONE: "পুরো ফোন নাম্বারটি দিন (যেমন 01712345678)",
};

function isNetflix(p: string) { return p.toLowerCase().includes("netflix"); }

export default function CustomerHome() {
  const params = useParams<{ brandSlug?: string }>();
  const slug = params.brandSlug || DEFAULT_SLUG;
  const phoneKey = `portal_phone_${slug}`;
  const { formatPrice, setConfig } = useCurrency();

  const [seller, setSeller] = useState<SellerInfo | null>(null);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [kb, setKb] = useState<KbEntry[]>([]);
  const [booting, setBooting] = useState(true);

  const [phone, setPhone] = useState(safeGet(phoneKey));
  const [ownTheme, setOwnTheme] = useState<ThemeKey | "">("");
  const pinKey = pinKeyFor(slug);
  const [pin, setPin] = useState(safeGet(pinKey));
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [payInfo, setPayInfo] = useState<PayInfo | null>(null);
  const [payments, setPayments] = useState<PortalPayment[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [payFor, setPayFor] = useState<string[] | null>(null);
  // Logged-in customer (number + PIN login with a 30 day session cookie).
  const [account, setAccount] = useState<Profile | null>(null);
  const [loginMode, setLoginMode] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // ── Load seller info + shop ──
  useEffect(() => {
    let alive = true;
    (async () => {
      const get = (p: string) => fetch(`${API}/api/portal/${slug}/${p}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
      const [info, prod, pl, kbData, me] = await Promise.all([get("info"), get("products"), get("pricelist"), get("kb"), get("me")]);
      if (!alive) return;
      if (me?.loggedIn && me.profile) {
        setAccount(me.profile);
        lookupSession();
      } else {
        const saved = safeGet(`portal_phone_${slug}`);
        if (saved) lookupRef.current(saved, safeGet(pinKeyFor(slug)));
      }
      if (info) {
        setSeller(info);
        if (info.primaryCurrency && info.secondaryCurrency && info.exchangeRate) {
          setConfig({ primary: info.primaryCurrency, secondary: info.secondaryCurrency, exchangeRate: info.exchangeRate });
        }
        const title = info.publicBrandName || info.businessName;
        if (title) document.title = title;
      }
      setProducts(Array.isArray(prod) ? prod : []);
      setPrices(Array.isArray(pl) ? pl : []);
      setKb(Array.isArray(kbData) ? kbData : []);
      setBooting(false);
    })();
    return () => { alive = false; document.title = "The Subspot Pro"; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, setConfig]);

  const lookup = useCallback(async (raw: string, rawPin = "") => {
    const value = raw.replace(/\s+/g, "");
    const pinValue = rawPin.replace(/\D/g, "");
    if (value.replace(/\D/g, "").length < 10) {
      setError("পুরো ফোন নাম্বারটি দিন (যেমন 01712345678)");
      return;
    }
    setError("");
    setSearching(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/check-status?phone=${encodeURIComponent(value)}`, {
        headers: pinValue ? { "x-portal-pin": pinValue } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (data.error && PIN_ERRORS[data.error]) {
        setError(PIN_ERRORS[data.error]);
        setSubs(null);
        safeSet(pinKey, "");
        return;
      }
      if (res.status === 429) {
        setError(`অনেকবার চেষ্টা করা হয়েছে। ${data.retryInMinutes || 15} মিনিট পর আবার চেষ্টা করুন।`);
        return;
      }
      if (!res.ok) { setError(data.error || "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।"); return; }
      if (!data.found || !data.subscriptions?.length) {
        setError("এই নাম্বারে কোনো সাবস্ক্রিপশন পাওয়া যায়নি। যে নাম্বার দিয়ে কিনেছেন সেটা দিন।");
        setSubs(null);
        return;
      }
      // Active first, then soonest expiry
      const sorted = [...data.subscriptions].sort((a: Sub, b: Sub) =>
        Number(a.isCancelled) - Number(b.isCancelled) || Number(a.isExpired) - Number(b.isExpired) || a.daysLeft - b.daysLeft);
      setSubs(sorted);
      safeSet(pinKey, pinValue);
      setPayInfo(data.payment || null);
      setPayments(Array.isArray(data.payments) ? data.payments : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
      safeSet(phoneKey, value);
    } catch {
      setError("ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।");
    } finally {
      setSearching(false);
    }
  }, [slug, phoneKey, pinKey]);

  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;

  // Logged in: the session cookie says whose subscriptions to show.
  async function lookupSession() {
    setSearching(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/check-status`, { credentials: "same-origin" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error && PIN_ERRORS[data.error] ? PIN_ERRORS[data.error] : "কিছু একটা সমস্যা হয়েছে। পেজ রিফ্রেশ করুন।"); return; }
      const list: Sub[] = Array.isArray(data.subscriptions) ? data.subscriptions : [];
      setSubs([...list].sort((a, b) => Number(a.isCancelled) - Number(b.isCancelled) || Number(a.isExpired) - Number(b.isExpired) || a.daysLeft - b.daysLeft));
      setPayInfo(data.payment || null);
      setPayments(Array.isArray(data.payments) ? data.payments : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      setError("ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।");
    } finally {
      setSearching(false);
    }
  }

  async function login(rawPhone: string, rawPin: string) {
    const digits = rawPhone.replace(/\D/g, "");
    const pinValue = rawPin.replace(/\D/g, "");
    if (digits.length < 10) { setError("পুরো ফোন নাম্বারটি দিন (যেমন 01712345678)"); return; }
    if (pinValue.length < 4) { setError("আপনার PIN দিন।"); return; }
    setError("");
    setSearching(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/login`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: rawPhone, pin: pinValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || PIN_ERRORS[data.error] || "লগইন হয়নি। আবার চেষ্টা করুন।");
        setSearching(false);
        return;
      }
      safeSet(phoneKey, "");
      safeSet(pinKey, "");
      setPin("");
      setAccount(data.profile);
      if (!data.profile?.completed) setProfileOpen(true);
      await lookupSession();
    } catch {
      setError("ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।");
      setSearching(false);
    }
  }

  function signOut() {
    if (account) {
      fetch(`${API}/api/portal/${slug}/logout`, { method: "POST", credentials: "same-origin" }).catch(() => {});
      setAccount(null);
      setProfileOpen(false);
    }
    safeSet(phoneKey, "");
    safeSet(pinKey, "");
    setPin("");
    setSubs(null);
    setPayments([]);
    setHistory([]);
    setPayFor(null);
    setPhone("");
    setError("");
  }

  const name = seller?.publicBrandName || seller?.businessName || seller?.displayName || "Client Portal";
  const wa = normalizeWa(seller?.phone || "");
  const [category, setCategory] = useState("all");
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  const shownProducts = category === "all" ? products : products.filter(p => p.category === category);

  if (booting) {
    return (
      <div className="min-h-screen portal-dark flex items-center justify-center">
        <Loader2 className="animate-spin text-orange-500" size={28} />
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="min-h-screen portal-dark flex items-center justify-center p-6 text-center">
        <div>
          <AlertCircle className="mx-auto text-slate-400 mb-3" size={32} />
          <p className="text-slate-800 font-semibold">Portal not found</p>
          <p className="text-slate-500 text-sm mt-1">এই লিংকটি সঠিক নয়।</p>
        </div>
      </div>
    );
  }

  const tk = themeKey(seller.portalTheme, ownTheme || readThemeChoice(slug, account?.phone || corePhone(safeGet(phoneKey))));
  const t = THEMES[tk];
  const active = subs ? subs.filter(s => !s.isExpired && !s.isCancelled) : [];
  const nextExpiry = active.filter(s => !s.isOneTime).sort((a, b) => a.daysLeft - b.daysLeft)[0];
  const activePhone = account ? `0${account.phone}` : (safeGet(phoneKey) || phone);
  const canPay = Boolean(payInfo?.enabled && subs?.some(s => !s.isOneTime));
  const pendingSubIds = new Set(payments.filter(p => p.status === "pending").flatMap(p => p.items.map(i => i.subscriptionId)));
  const openPay = canPay ? (ids: string[]) => setPayFor(ids) : undefined;

  return (
    <ThemeCtx.Provider value={t}>
    <div data-theme={tk} className="portal-dark min-h-screen antialiased" style={{ colorScheme: "dark", fontFamily: "'Hind Siliguri', Inter, system-ui, sans-serif" }}>
      {/* Hero */}
      <div className="relative overflow-hidden text-white" style={{ background: t.heroBg }}>
        <div aria-hidden className="absolute inset-0 opacity-90"
             style={{ background: t.glow }} />
        <div aria-hidden className="portal-hero-blob -top-40 -left-24" style={{ background: (THEME_CHOICES.find(c => c.key === tk) || THEME_CHOICES[0]).color }} />
        {/* fade the hero into the page background */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-32 pointer-events-none" style={{ background: "linear-gradient(to bottom, transparent, var(--pd-base))" }} />
        <header className="relative max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={seller.logoUrl || logoImg}
              alt=""
              className="w-9 h-9 rounded-xl object-contain bg-white/10 p-0.5"
              onError={e => { (e.currentTarget as HTMLImageElement).src = logoImg; }}
            />
            <span className="font-bold text-lg truncate">{name}</span>
          </div>
          <div className="flex items-center gap-2">
          <ThemePicker value={tk} onPick={k => { setOwnTheme(k); saveThemeChoice(slug, k, account?.phone || corePhone(safeGet(phoneKey)) || undefined); }} />
          {account ? (
            <div className="flex items-center gap-2">
              <button onClick={() => setProfileOpen(true)} title="আমার প্রোফাইল"
                className="flex items-center gap-2 text-sm text-white/90 hover:text-white pl-1 pr-3 py-1 rounded-full border border-white/15 hover:bg-white/10">
                <AvatarSvg id={account.avatar} size={28} className="rounded-full" />
                <span className="hidden sm:inline max-w-[9rem] truncate">{account.name || "প্রোফাইল"}</span>
                <span className="sm:hidden">প্রোফাইল</span>
              </button>
              <button onClick={signOut} title="লগআউট" aria-label="লগআউট"
                className="flex items-center justify-center w-9 h-9 text-white/80 hover:text-white rounded-full border border-white/15 hover:bg-white/10">
                <LogOut size={15} />
              </button>
            </div>
          ) : subs ? (
            <button onClick={signOut} className="flex items-center gap-1.5 text-sm text-white/80 hover:text-white px-3 py-1.5 rounded-full border border-white/15 hover:bg-white/10">
              <LogOut size={15} /> অন্য নাম্বার
            </button>
          ) : wa ? (
            <a href={waLink(wa, `Hi ${name}, I need help.`)} target="_blank" rel="noopener noreferrer"
               className="flex items-center gap-1.5 text-sm font-medium text-white bg-emerald-500/90 hover:bg-emerald-500 px-3.5 py-1.5 rounded-full">
              <MessageCircle size={15} /> সাহায্য
            </a>
          ) : null}
          </div>
        </header>
        <InstallStrip />

        <div className="relative max-w-5xl mx-auto px-4 pt-6 pb-24 sm:pt-12 sm:pb-28">
          {!subs ? (
            <div className="grid md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-white/10 border border-white/15 rounded-full px-3 py-1">
                  <Sparkles size={13} className="text-amber-300" /> ক্লায়েন্ট পোর্টাল
                </span>
                <h1 className="mt-4 text-3xl sm:text-4xl font-bold leading-tight">
                  আপনার সব সাবস্ক্রিপশন<br className="hidden sm:block" /> এক জায়গায়
                </h1>
                <p className="mt-3 text-white/70 text-base sm:text-lg max-w-md">
                  যে ফোন নাম্বার দিয়ে কিনেছেন সেটা দিন। একাউন্ট, পাসওয়ার্ড, মেয়াদ আর রিনিউ, সব এখানেই।
                </p>
                <div className="mt-6 hidden md:flex flex-wrap gap-2 text-sm text-white/80">
                  <Perk icon={<ShieldCheck size={15} />} text="নিরাপদ" />
                  <Perk icon={<Zap size={15} />} text="সাথে সাথে তথ্য" />
                  <Perk icon={<MessageCircle size={15} />} text="WhatsApp সাপোর্ট" />
                </div>
              </div>
              {account && searching ? (
                <div className="flex justify-center py-10"><Loader2 className="animate-spin text-white/70" size={28} /></div>
              ) : (
              <LookupCard
                phone={phone}
                setPhone={setPhone}
                onSubmit={() => {
                  if (seller.pinRequired || loginMode) { login(phone, pin); return; }
                  lookup(phone, pin);
                }}
                login={Boolean(seller.pinRequired) || loginMode}
                canSwitch={!seller.pinRequired}
                onSwitch={() => { setLoginMode(v => !v); setError(""); }}
                pin={pin}
                setPin={setPin}
                searching={searching}
                error={error}
                wa={wa}
              />
              )}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-5 md:gap-8 md:items-end">
              <div>
                <div className="flex items-center gap-3">
                  {account && (
                    <button type="button" onClick={() => setProfileOpen(true)} title="প্রোফাইল এডিট করুন" className="shrink-0 rounded-2xl ring-2 ring-white/20 hover:ring-white/50 transition">
                      <AvatarSvg id={account.avatar} size={56} className="rounded-2xl block" />
                    </button>
                  )}
                  <div className="min-w-0">
                    <p className="text-white/60 text-sm">স্বাগতম 👋</p>
                    <h1 className="text-3xl sm:text-4xl font-bold mt-1 break-words">{account?.name || subs[0]?.customerName || "আপনার সাবস্ক্রিপশন"}</h1>
                  </div>
                </div>
                {account && !account.email && (
                  <button type="button" onClick={() => setProfileOpen(true)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium bg-amber-400/15 text-amber-200 border border-amber-300/30 rounded-full px-3 py-1 hover:bg-amber-400/25">
                    <Mail size={13} /> প্রোফাইলে আপনার ইমেইল যোগ করুন
                  </button>
                )}
                <p className="text-white/60 text-sm mt-2">{active.length > 0 ? "আপনার একাউন্টের সব তথ্য নিচে আছে।" : "আপনার কোনো চালু সাবস্ক্রিপশন নেই। রিনিউ করতে নিচের বাটন চাপুন।"}</p>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <Stat label="মোট" value={String(subs.length)} />
                <Stat label="চালু আছে" value={String(active.length)} tone="good" />
                <Stat label="পরের মেয়াদ" value={nextExpiry ? `${nextExpiry.daysLeft} দিন` : "—"} tone={nextExpiry && nextExpiry.daysLeft <= 5 ? "warn" : undefined} />
              </div>
            </div>
          )}
        </div>
      </div>

      <main className="relative max-w-5xl mx-auto px-4 -mt-16 pb-28">
        {subs && payments.length > 0 && <PaymentStatusList payments={payments} wa={wa} shop={name} />}

        {subs && (
          <section className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
            <div className={`grid gap-4 items-start ${subs.length > 1 ? "md:grid-cols-2" : ""}`}>
              {subs.map((s, i) => (
                <SubscriptionCard key={i} index={i} sub={s} slug={slug} phone={activePhone} wa={wa} shop={name} onPay={openPay} paymentPending={pendingSubIds.has(s.id)} />
              ))}
            </div>
            <SideActions subs={subs} wa={wa} shop={name} hasShop={products.length > 0} hasFaq={kb.length > 0} onPay={openPay} />
          </section>
        )}

        {subs && history.length > 0 && <PaymentHistory rows={history} />}

        {!subs && (
          <section className="grid grid-cols-3 gap-2 sm:gap-3">
            <HowStep n={1} title="নাম্বার দিন" text="যে নাম্বার দিয়ে অর্ডার করেছিলেন" />
            <HowStep n={2} title="একাউন্ট দেখুন" text="ইমেইল, পাসওয়ার্ড, প্রোফাইল ও মেয়াদ" />
            <HowStep n={3} title="রিনিউ বা কোড" text="এক ক্লিকে রিনিউ, Netflix কোড সাহায্য" />
          </section>
        )}

        {/* Shop Manager products */}
        {products.length > 0 && (
          <section id="shop" className="mt-12 scroll-mt-6">
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2"><ShoppingBag size={20} className={t.accent} /> আমাদের প্যাকেজ</h2>
                <p className="text-slate-500 text-sm mt-1">পছন্দের প্যাকেজ বেছে WhatsApp এ অর্ডার করুন</p>
              </div>
            </div>
            {categories.length > 1 && (
              <div className="mt-4 flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                {["all", ...categories].map(c => (
                  <button key={c} onClick={() => setCategory(c)}
                          className={`shrink-0 text-sm px-3.5 py-1.5 rounded-full border transition-colors ${category === c ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"}`}>
                    {c === "all" ? "সব" : c}
                  </button>
                ))}
              </div>
            )}
            <div className={`mt-4 grid gap-3 ${shownProducts.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : shownProducts.length === 2 ? "sm:grid-cols-2" : ""}`}>
              {shownProducts.map(p => {
                const c = brandColor(p.productName);
                const wide = shownProducts.length === 1;
                return (
                  <div key={p.id} className={`group bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col hover:shadow-lg hover:-translate-y-0.5 transition-all ${wide ? "sm:flex-row sm:items-center sm:gap-6" : ""}`}>
                    <div className={`flex items-start gap-3 ${wide ? "sm:w-64 sm:shrink-0" : ""}`}>
                      <div className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center text-white font-black text-lg shadow-sm"
                           style={{ background: `linear-gradient(135deg, ${c}, ${c}bb)` }}>
                        {p.productName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-snug">{p.productName}</p>
                        {p.category && <p className="text-xs text-slate-400 mt-0.5">{p.category}</p>}
                      </div>
                    </div>
                    {p.description && <p className={`text-sm text-slate-600 mt-3 whitespace-pre-line line-clamp-4 ${wide ? "sm:mt-0 sm:flex-1" : ""}`}>{p.description}</p>}
                    <div className={`mt-auto pt-4 flex items-center justify-between gap-2 ${wide ? "sm:pt-0 sm:mt-0 sm:gap-5" : ""}`}>
                      <p className="text-xl font-bold">{formatPrice(p.price)}</p>
                      {wa && (
                        <a href={waLink(wa, `Hello ${name}, I want to order ${p.productName} (${formatPrice(p.price)}).`)}
                           target="_blank" rel="noopener noreferrer"
                           className={`inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-slate-900 ${t.groupSolid} px-4 py-2 rounded-xl transition-colors`}>
                          অর্ডার <ArrowRight size={15} />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className={`mt-12 grid gap-6 items-start ${prices.length > 0 && kb.length > 0 ? "md:grid-cols-2" : ""}`}>
          {/* Price list */}
          {prices.length > 0 && (
            <section>
              <h2 className="text-lg font-bold">প্রাইস লিস্ট</h2>
              <div className="mt-3 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {prices.map(p => (
                  <div key={p.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{p.productName}</p>
                      {p.details && <p className="text-sm text-slate-500 mt-0.5 whitespace-pre-line">{p.details}</p>}
                    </div>
                    <p className="font-semibold whitespace-nowrap">{formatPrice(p.price)}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* FAQ from Knowledge Base */}
          {kb.length > 0 && (
            <section id="faq" className="scroll-mt-6">
              <h2 className="text-lg font-bold flex items-center gap-2"><HelpCircle size={18} className={t.accent} /> সাধারণ প্রশ্ন</h2>
              <div className="mt-3 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {kb.slice(0, 12).map(k => (
                  <details key={k.id} className="group p-4">
                    <summary className="flex items-center justify-between gap-3 cursor-pointer list-none font-medium">
                      {k.question}
                      <ChevronDown size={16} className="shrink-0 text-slate-400 group-open:rotate-180 transition-transform" />
                    </summary>
                    <p className="text-sm text-slate-600 mt-2 whitespace-pre-line">{k.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Help banner */}
        {wa && (
          <section className="mt-12 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xl font-bold">কোনো সমস্যা? আমরা আছি।</p>
              <p className="text-white/85 text-sm mt-1">WhatsApp এ মেসেজ দিন, দ্রুত উত্তর পাবেন।</p>
            </div>
            <a href={waLink(wa, `Hi ${name}, I need help.`)} target="_blank" rel="noopener noreferrer"
               className="inline-flex items-center justify-center gap-2 bg-white text-emerald-700 font-semibold px-5 h-11 rounded-xl hover:bg-emerald-50">
              <MessageCircle size={17} /> WhatsApp করুন
            </a>
          </section>
        )}

        <p className="text-center text-xs text-slate-400 mt-10">© {new Date().getFullYear()} {name}</p>
      </main>

      {subs && payInfo && payFor && (
        <PayModal
          subs={subs.filter(x => !x.isOneTime)}
          initial={payFor}
          info={payInfo}
          slug={slug}
          phone={activePhone}
          onClose={() => setPayFor(null)}
          onSubmitted={p => setPayments(list => [p, ...list])}
        />
      )}
      {!payFor && <PortalChatWidget sellerUsername={slug} sellerBusinessName={name} customerPhone={account ? activePhone : safeGet(phoneKey)} />}
      {account && profileOpen && (
        <ProfileModal slug={slug} profile={account} onClose={() => setProfileOpen(false)} onSaved={p => setAccount(p)} />
      )}
    </div>
    </ThemeCtx.Provider>
  );
}

function SideActions({ subs, wa, shop, hasShop, hasFaq, onPay }: { subs: Sub[]; wa: string; shop: string; hasShop: boolean; hasFaq: boolean; onPay?: (ids: string[]) => void }) {
  const t = useTheme();
  const soon = subs.filter(s => !s.isOneTime && !s.isCancelled).sort((a, b) => a.daysLeft - b.daysLeft)[0];
  const renewAll = [
    `Hello ${shop}, I want to renew:`,
    ...subs.map(s => `- ${s.product}${s.profileName ? ` (${s.profileName})` : ""}${s.gmail ? ` ${s.gmail}` : ""}`),
  ].join("\n");
  return (
    <aside className="space-y-4 lg:sticky lg:top-4">
      {soon && (
        <div className={`bg-white border border-slate-200 rounded-3xl p-5 shadow-sm ${subs.length === 1 ? "hidden lg:block" : ""}`}>
          <p className="text-sm text-slate-500">{soon.isExpired ? "মেয়াদ শেষ হয়েছে" : "পরের মেয়াদ শেষ"}</p>
          <p className="mt-1 text-2xl font-bold">
            {soon.isExpired ? `${Math.abs(soon.daysLeft)} দিন আগে` : soon.daysLeft === 0 ? "আজ" : `${soon.daysLeft} দিন পর`}
          </p>
          <p className="text-sm text-slate-600 mt-0.5 truncate">{soon.product}{soon.profileName ? ` · ${soon.profileName}` : ""}</p>
          {onPay ? (
            <button type="button" onClick={() => onPay(subs.filter(s => !s.isOneTime && !s.isCancelled).map(s => s.id))}
               className={`mt-4 h-11 w-full rounded-2xl ${t.primary} text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg`}>
              <Wallet size={15} /> {subs.length > 1 ? "সব একসাথে পেমেন্ট" : "পেমেন্ট করুন"}
            </button>
          ) : wa && (
            <a href={waLink(wa, renewAll)} target="_blank" rel="noopener noreferrer"
               className={`mt-4 h-11 w-full rounded-2xl ${t.primary} text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg`}>
              <RefreshCw size={15} /> {subs.length > 1 ? "সব একসাথে রিনিউ" : "রিনিউ করুন"}
            </a>
          )}
          <p className="text-xs text-slate-400 mt-2">মেয়াদ শেষ হওয়ার আগেই রিনিউ করলে একাউন্ট বন্ধ হবে না।</p>
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-3xl p-2 shadow-sm">
        {wa && (
          <SideLink href={waLink(wa, `Hi ${shop}, I need help with my subscription.`)} icon={<MessageCircle size={17} />} title="সাহায্য দরকার?" text="WhatsApp এ মেসেজ দিন" />
        )}
        {hasShop && (
          <SideLink href="#shop" icon={<ShoppingBag size={17} />} title="নতুন প্যাকেজ" text="আমাদের সব প্যাকেজ দেখুন" internal />
        )}
        {hasFaq && <SideLink href="#faq" icon={<HelpCircle size={17} />} title="সাধারণ প্রশ্ন" text="কোড, রিনিউ, পাসওয়ার্ড" internal />}
      </div>
    </aside>
  );
}

function SideLink({ href, icon, title, text, internal }: { href: string; icon: React.ReactNode; title: string; text: string; internal?: boolean }) {
  const t = useTheme();
  const props = internal
    ? { onClick: (e: React.MouseEvent) => { e.preventDefault(); document.querySelector(href)?.scrollIntoView({ behavior: "smooth", block: "start" }); } }
    : { target: "_blank", rel: "noopener noreferrer" };
  return (
    <a href={href} {...props} className="flex items-center gap-3 p-3 rounded-2xl hover:bg-slate-50 transition-colors">
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${t.soft}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-sm">{title}</span>
        <span className="block text-xs text-slate-500">{text}</span>
      </span>
      <ArrowRight size={15} className="text-slate-300" />
    </a>
  );
}

function Perk({ icon, text }: { icon: React.ReactNode; text: string }) {
  return <span className="inline-flex items-center gap-1.5 bg-white/10 border border-white/10 rounded-full px-3 py-1.5">{icon}{text}</span>;
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
  const color = tone === "good" ? "text-emerald-300" : tone === "warn" ? "text-amber-300" : "text-white";
  return (
    <div className="rounded-2xl bg-white/10 border border-white/10 backdrop-blur px-3 py-3">
      <p className={`text-xl sm:text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-xs text-white/60 mt-0.5">{label}</p>
    </div>
  );
}

function HowStep({ n, title, text }: { n: number; title: string; text: string }) {
  const t = useTheme();
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-2 sm:gap-3">
      <div className={`w-8 h-8 rounded-full ${t.soft} font-bold text-sm flex items-center justify-center shrink-0`}>{n}</div>
      <div>
        <p className="font-semibold text-sm sm:text-base leading-tight">{title}</p>
        <p className="hidden sm:block text-sm text-slate-500 mt-0.5">{text}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function LookupCard({ phone, setPhone, onSubmit, searching, error, login, canSwitch, onSwitch, pin, setPin, wa }: {
  phone: string; setPhone: (v: string) => void; onSubmit: () => void; searching: boolean; error: string;
  login: boolean; canSwitch: boolean; onSwitch: () => void; pin: string; setPin: (v: string) => void; wa: string;
}) {
  const t = useTheme();
  return (
    <form
      className={`bg-white text-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl ${t.formShadow}`}
      onSubmit={e => { e.preventDefault(); onSubmit(); }}
    >
      <p className="font-bold text-lg">{login ? "লগইন করুন" : "সাবস্ক্রিপশন খুঁজুন"}</p>
      <label htmlFor="phone" className="block text-sm text-slate-500 mt-1">{login ? "যে WhatsApp নাম্বার দিয়ে কিনেছেন" : "ফোন নাম্বার"}</label>
      <div className={`mt-3 flex items-center gap-2 border-2 border-slate-200 rounded-2xl px-3 focus-within:ring-4 ${t.focus} transition`}>
        <Phone size={18} className="text-slate-400 shrink-0" />
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01XXXXXXXXX"
          value={phone}
          onChange={e => setPhone(e.target.value)}
          className="w-full h-12 text-lg outline-none bg-transparent tracking-wider font-medium"
          style={{ fontFamily: "Inter, system-ui, sans-serif" }}
        />
      </div>
      {login && (
        <>
          <label htmlFor="pin" className="block text-sm text-slate-500 mt-3">PIN</label>
          <div className={`mt-1.5 flex items-center gap-2 border-2 border-slate-200 rounded-2xl px-3 focus-within:ring-4 ${t.focus} transition`}>
            <Lock size={18} className="text-slate-400 shrink-0" />
            <input
              id="pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={8}
              placeholder="••••"
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, ""))}
              className="w-full h-12 text-lg outline-none bg-transparent tracking-[0.4em] font-medium"
              style={{ fontFamily: "Inter, system-ui, sans-serif" }}
            />
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            PIN জানা নেই বা ভুলে গেছেন?{" "}
            {wa
              ? <a href={waLink(wa, "আসসালামু আলাইকুম, আমার ক্লায়েন্ট পোর্টালের PIN দরকার।")} target="_blank" rel="noopener noreferrer" className={`font-medium underline ${t.accent}`}>WhatsApp এ মেসেজ দিন</a>
              : "WhatsApp এ মেসেজ দিন।"}
          </p>
        </>
      )}
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      <button
        type="submit"
        disabled={searching}
        className={`mt-4 w-full h-12 rounded-2xl ${t.primary} disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-2 shadow-lg`}
      >
        {searching ? <Loader2 size={18} className="animate-spin" /> : <>{login ? "লগইন" : "দেখুন"} <ArrowRight size={18} /></>}
      </button>
      {canSwitch ? (
        <button type="button" onClick={onSwitch} className="mt-3 w-full text-sm text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1.5">
          {login ? <>শুধু নাম্বার দিয়ে খুঁজুন</> : <><KeyRound size={14} /> PIN আছে? লগইন করে প্রোফাইল দেখুন</>}
        </button>
      ) : (
        <p className="text-xs text-slate-400 mt-3 flex items-center gap-1.5"><Lock size={12} /> একবার লগইন করলে এই ফোনে ৩০ দিন লগইন থাকবে</p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Profile (logged-in customers)
// ---------------------------------------------------------------------------
function ProfileModal({ slug, profile, onClose, onSaved }: { slug: string; profile: Profile; onClose: () => void; onSaved: (p: Profile) => void }) {
  const t = useTheme();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [altPhone, setAltPhone] = useState(profile.altPhone);
  const [avatar, setAvatar] = useState(profile.avatar || "");
  const [consent, setConsent] = useState(profile.consentMarketing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const firstTime = !profile.completed;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/profile`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, altPhone, avatar, consentMarketing: consent }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { setError("লগইনের মেয়াদ শেষ। পেজ রিফ্রেশ করে আবার লগইন করুন।"); return; }
      if (!res.ok) { setError(data.error && data.error !== "TOO_MANY" ? data.error : "সেভ হয়নি। একটু পর আবার চেষ্টা করুন।"); return; }
      onSaved(data.profile);
      setSaved(true);
      setTimeout(onClose, 700);
    } catch {
      setError("ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।");
    } finally {
      setSaving(false);
    }
  }

  const input = `w-full h-11 rounded-xl border-2 border-slate-200 px-3 outline-none focus:ring-4 ${t.focus.replace(/focus-within:/g, "focus:")} transition`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="আমার প্রোফাইল"
        className="bg-white text-slate-900 w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white/95 backdrop-blur px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-slate-100 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarSvg id={avatar} size={48} className="rounded-2xl shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-lg leading-tight">{firstTime ? "আপনার প্রোফাইল ঠিক আছে কি?" : "আমার প্রোফাইল"}</p>
              <p className="text-xs text-slate-500 mt-0.5">{firstTime ? "আমাদের কাছে থাকা তথ্য আগে থেকেই বসানো আছে। দেখে নিন, দরকার হলে বদলান।" : `লগইন নাম্বার 0${profile.phone}`}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="p-2 -m-1 rounded-full hover:bg-slate-100 text-slate-500"><X size={18} /></button>
        </div>

        <form onSubmit={save} className="px-5 py-4 space-y-4">
          <div>
            <p className="text-sm font-medium text-slate-700">অবতার বেছে নিন</p>
            <div className="mt-2 grid grid-cols-8 gap-2">
              {AVATARS.map(a => (
                <button key={a.id} type="button" onClick={() => setAvatar(a.id)} aria-label={`অবতার ${a.id.slice(1)}`} aria-pressed={avatar === a.id}
                  className={`rounded-xl transition ${avatar === a.id ? "ring-[3px] ring-offset-2 ring-slate-900 scale-105" : "opacity-85 hover:opacity-100 hover:scale-105"}`}>
                  <AvatarSvg id={a.id} size={40} className="rounded-xl block w-full h-auto" />
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><UserRound size={14} /> নাম</span>
            <input value={name} onChange={e => setName(e.target.value)} maxLength={60} required className={`mt-1 ${input}`} placeholder="আপনার নাম" />
          </label>

          <label className="block">
            <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><Mail size={14} /> ইমেইল <span className="text-slate-400 font-normal">(ঐচ্ছিক)</span></span>
            <input type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={120} className={`mt-1 ${input}`} placeholder="name@gmail.com" />
            <span className="text-xs text-slate-400 mt-1 block">রসিদ আর জরুরি খবর পাঠাতে। Netflix এর মেইল না, আপনার নিজের মেইল দিন।</span>
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><Phone size={14} /> লগইন নাম্বার</span>
              <div className="mt-1 h-11 rounded-xl bg-slate-100 px-3 flex items-center text-slate-600" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>0{profile.phone}</div>
            </div>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">বিকল্প নাম্বার <span className="text-slate-400 font-normal">(ঐচ্ছিক)</span></span>
              <input type="tel" inputMode="tel" value={altPhone} onChange={e => setAltPhone(e.target.value)} maxLength={16} className={`mt-1 ${input}`} placeholder="01XXXXXXXXX" style={{ fontFamily: "Inter, system-ui, sans-serif" }} />
            </label>
          </div>

          <label className="flex items-start gap-2.5 text-sm text-slate-600 cursor-pointer">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 w-4 h-4 accent-current" />
            <span>নতুন অফার আর রিনিউ রিমাইন্ডার WhatsApp বা ইমেইলে পেতে চাই</span>
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={saving || saved}
            className={`w-full h-12 rounded-2xl ${t.primary} disabled:opacity-70 text-white font-semibold flex items-center justify-center gap-2 shadow-lg`}>
            {saving ? <Loader2 size={18} className="animate-spin" /> : saved ? <><Check size={18} /> সেভ হয়েছে</> : <><Save size={17} /> সেভ করুন</>}
          </button>
        </form>

        <div className="px-5 pb-6">
          <button type="button" onClick={() => setPinOpen(v => !v)} className="w-full flex items-center justify-between text-sm font-medium text-slate-700 py-3 border-t border-slate-100">
            <span className="flex items-center gap-1.5"><KeyRound size={15} /> PIN বদলান</span>
            <ChevronDown size={16} className={`text-slate-400 transition-transform ${pinOpen ? "rotate-180" : ""}`} />
          </button>
          {pinOpen && <ChangePinForm slug={slug} />}
        </div>
      </div>
    </div>
  );
}

function ChangePinForm({ slug }: { slug: string }) {
  const t = useTheme();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (next.length !== 6) { setMsg({ ok: false, text: "নতুন PIN ৬ সংখ্যার দিন।" }); return; }
    if (next !== again) { setMsg({ ok: false, text: "দুইবার একই PIN দিন।" }); return; }
    setBusy(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/change-pin`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPin: current, newPin: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const text = data.error === "PIN_WRONG" ? "বর্তমান PIN ভুল হয়েছে।" : PIN_ERRORS[data.error] || (data.error !== "TOO_MANY" && data.error) || "PIN বদলানো যায়নি।";
        setMsg({ ok: false, text });
        return;
      }
      setCurrent(""); setNext(""); setAgain("");
      setMsg({ ok: true, text: "PIN বদলানো হয়েছে। অন্য সব ফোন থেকে লগআউট করা হয়েছে।" });
    } catch {
      setMsg({ ok: false, text: "ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।" });
    } finally {
      setBusy(false);
    }
  }

  const box = "w-full h-11 rounded-xl border-2 border-slate-200 px-3 outline-none tracking-[0.3em] focus:border-slate-400";
  const pinInput = (value: string, set: (v: string) => void, label: string, ac: string) => (
    <label className="block">
      <span className="text-xs text-slate-500">{label}</span>
      <input type="password" inputMode="numeric" autoComplete={ac} maxLength={8} value={value}
        onChange={e => set(e.target.value.replace(/\D/g, ""))} className={`mt-1 ${box}`} style={{ fontFamily: "Inter, system-ui, sans-serif" }} />
    </label>
  );
  return (
    <form onSubmit={submit} className="space-y-3 pt-1">
      {pinInput(current, setCurrent, "বর্তমান PIN", "current-password")}
      <div className="grid grid-cols-2 gap-3">
        {pinInput(next, v => setNext(v.slice(0, 6)), "নতুন PIN (৬ সংখ্যা)", "new-password")}
        {pinInput(again, v => setAgain(v.slice(0, 6)), "আবার দিন", "new-password")}
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</p>}
      <button type="submit" disabled={busy} className={`w-full h-11 rounded-xl ${t.solid} disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-2`}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : "PIN বদলান"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------

function SubscriptionCard({ sub, slug, phone, wa, shop, onPay, paymentPending, index = 0 }: { index?: number; sub: Sub; slug: string; phone: string; wa: string; shop: string; onPay?: (ids: string[]) => void; paymentPending?: boolean }) {
  const [showPass, setShowPass] = useState(false);
  const [code, setCode] = useState<CodeState | null>(null);
  const [kind, setKind] = useState<CodeKind>("sign_in");
  const [choice, setChoice] = useState<CodeChoice>("sign_in");
  const color = brandColor(sub.product);
  const t = useTheme();

  // TV Update Household waiting for the shop's approval: check every 8 seconds.
  useEffect(() => {
    if (code?.stage !== "tv_update_pending") return;
    const id = code.id;
    let stopped = false;
    const started = Date.now();
    const tick = async () => {
      if (stopped) return;
      try {
        const res = await fetch(`${API}/api/portal/${slug}/tv-update-status`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...pinHeaders(slug) },
          body: JSON.stringify({ phone, id }),
        });
        const d = await res.json().catch(() => ({}));
        if (stopped) return;
        if (d.status === "done") { setCode(d.links?.length ? { stage: "tv_update_link", links: d.links } : { stage: "tv_update_done" }); return; }
        if (d.status === "rejected") { setCode({ stage: "error", message: "এই মুহূর্তে আপডেট দেওয়া যাচ্ছে না। TV তে \"I'm travelling\" চেপে টেম্পোরারি কোড নিন, অথবা WhatsApp এ মেসেজ দিন।" }); return; }
        if (d.status === "expired" || Date.now() - started > 30 * 60_000) { setCode({ stage: "error", message: "সময় শেষ হয়ে গেছে। TV তে আবার \"Send Email\" চেপে নতুন করে চেষ্টা করুন, অথবা WhatsApp এ মেসেজ দিন।" }); return; }
      } catch { /* try again */ }
      timer = setTimeout(tick, 8000);
    };
    let timer = setTimeout(tick, 5000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [code, slug, phone]);

  // countdown for a shown code
  useEffect(() => {
    if (code?.stage !== "code" || code.secondsLeft <= 0) return;
    const t = setTimeout(() => setCode(c => (c?.stage === "code" ? { ...c, secondsLeft: c.secondsLeft - 1 } : c)), 1000);
    return () => clearTimeout(t);
  }, [code]);

  const locked = Boolean(sub.locked || sub.isCancelled || (!sub.isOneTime && sub.isExpired));
  const status = sub.isCancelled
    ? { text: "ক্যান্সেল", cls: "bg-red-50 text-red-700" }
    : sub.isOneTime
    ? { text: "চালু", cls: "bg-emerald-50 text-emerald-700" }
    : sub.isExpired
      ? { text: "মেয়াদ শেষ", cls: "bg-red-50 text-red-700" }
      : sub.daysLeft <= 5
        ? { text: `${sub.daysLeft} দিন বাকি`, cls: "bg-amber-50 text-amber-700" }
        : { text: `${sub.daysLeft} দিন বাকি`, cls: "bg-emerald-50 text-emerald-700" };

  const renewText = [
    `Hello ${shop}, I want to renew.`,
    `Product: ${sub.product}`,
    sub.profileName && `Profile: ${sub.profileName}`,
    sub.gmail && `Account: ${sub.gmail}`,
  ].filter(Boolean).join("\n");

  const codeHelpText = [
    choice === "update" ? `Hello ${shop}, I need a Netflix household update.` : choice === "temporary" ? `Hello ${shop}, I need the Netflix temporary access code.` : `Hello ${shop}, I need the Netflix sign-in code.`,
    sub.gmail && `Account: ${sub.gmail}`,
    sub.profileName && `Profile: ${sub.profileName}`,
  ].filter(Boolean).join("\n");

  const canGetCode = isNetflix(sub.product) && !sub.isExpired && !sub.isCancelled;

  async function fetchCode() {
    setCode({ stage: "loading" });
    try {
      const res = await fetch(`${API}/api/portal/${slug}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...pinHeaders(slug) },
        body: JSON.stringify({ phone, product: sub.product, type: kind, choice }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.type === "links") { setCode({ stage: "links", links: data.links || [], code: data.code || null }); return; }
      if (res.ok && data.type === "tv_update_link") { setCode({ stage: "tv_update_link", links: data.links || [] }); return; }
      if (res.ok && data.type === "tv_update_pending") { setCode({ stage: "tv_update_pending", id: data.requestId }); return; }
      if (data.error === "TV_UPDATE_CONFLICT") { setCode({ stage: "error", message: "এই একাউন্টের আরেকটি TV সম্প্রতি হাউসহোল্ড আপডেট করেছে। এখন আপডেট দিলে ওই TV বন্ধ হয়ে যাবে, তাই অটো আপডেট দেওয়া হয়নি। আপাতত TV তে \"I'm travelling\" চেপে টেম্পোরারি কোড নিন, আর WhatsApp এ মেসেজ দিন। আমরা স্থায়ী সমাধান করে দেব।" }); return; }
      if (data.error === "TV_UPDATE_LIMIT") { setCode({ stage: "error", message: "আজকে এই একাউন্টে হাউসহোল্ড আপডেটের লিমিট শেষ। আপাতত TV তে \"I'm travelling\" চেপে টেম্পোরারি কোড নিন, অথবা WhatsApp এ মেসেজ দিন।" }); return; }
      if (res.ok && data.type === "get_code_link") { setCode({ stage: "get_code_link", links: data.links || [] }); return; }
      if (res.ok && data.code) { setCode({ stage: "code", code: data.code, secondsLeft: 15 * 60, temporary: data.mailKind === "temporary_access" }); return; }
      if (data.error === "TV_UPDATE_HOUSEHOLD") { setCode({ stage: "error", message: "আপনার TV তে \"Update Household\" এসেছে। একই একাউন্টে অন্য TV থাকলে এটা তাদের সমস্যা করে, তাই এটা আমরা দেখে ঠিক করে দিই। WhatsApp এ একটা মেসেজ দিন। তাড়া থাকলে TV তে \"I'm travelling\" / \"Watch temporarily\" চেপে টেম্পোরারি কোড নিন।" }); return; }
      if (data.error === "HOUSEHOLD_NO_CODE") { setCode({ stage: "error", message: "Netflix শুধু হাউসহোল্ড আপডেটের মেইল পাঠিয়েছে, এতে কোনো কোড নেই। মোবাইল/ল্যাপটপে \"Watch temporarily\" চেপে \"Send Email\" দিন, অথবা লগইন স্ক্রিনে \"Send sign-in code\" চাপুন। ৩০ সেকেন্ড পর \"আবার চেষ্টা করুন\" চাপুন, কোড এখানেই দেখাবে।" }); return; }
      if (data.error === "HOUSEHOLD_VIA_WHATSAPP") { setCode({ stage: "error", message: "হাউসহোল্ড আপডেটের মেইল পেয়েছি। আমরা আপনার জন্য আপডেট করে দিচ্ছি, WhatsApp এ একটা মেসেজ দিন।" }); return; }
      if (data.error === "CODE_SERVICE_NOT_READY") { setCode({ stage: "not_ready" }); return; }
      if (PIN_ERRORS[data.error]) { setCode({ stage: "error", message: PIN_ERRORS[data.error] }); return; }
      if (data.error === "LINK_ONLY") { setCode({ stage: "error", message: "Netflix এই মেইলে কোডের বদলে একটা লিংক পাঠিয়েছে। কোডের জন্য WhatsApp এ মেসেজ দিন।" }); return; }
      setCode({ stage: "error", message: data.error || "কোড পাওয়া যায়নি। একটু পর আবার চেষ্টা করুন।" });
    } catch {
      setCode({ stage: "error", message: "ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।" });
    }
  }

  const totalDays = Math.max(1, Math.round((new Date(sub.expiryDate).getTime() - new Date(sub.startDate).getTime()) / 86400000));
  const pct = sub.isCancelled ? 0 : sub.isOneTime ? 100 : sub.isExpired ? 0 : Math.max(4, Math.min(100, Math.round((sub.daysLeft / totalDays) * 100)));
  const barColor = sub.isExpired ? "#ef4444" : sub.daysLeft <= 5 ? "#f59e0b" : "#10b981";

  return (
    <article className="portal-rise bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-shadow" style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}>
      <div className="p-4 pb-3" style={{ background: `linear-gradient(135deg, ${color}14, transparent 70%)` }}>
        {/* Title row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-black text-xl shrink-0 shadow-sm"
                 style={{ background: `linear-gradient(135deg, ${color}, ${color}bb)` }}>
              {sub.product.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-lg leading-tight truncate">{sub.product}</p>
              {sub.profileName && <p className="text-sm text-slate-500 truncate">প্রোফাইল: <span className="font-medium text-slate-700">{sub.profileName}</span></p>}
            </div>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${status.cls}`}>{status.text}</span>
        </div>

        {/* Expiry + progress */}
        {!sub.isOneTime && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 flex items-center gap-1.5"><CalendarDays size={14} /> মেয়াদ {sub.isExpired ? "শেষ হয়েছে" : "শেষ হবে"}</span>
              <span className="font-semibold">{format(new Date(sub.expiryDate), "d MMM yyyy")}</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: barColor }} />
            </div>
            {sub.monthlyPrice > 0 && (
              <div className="mt-3 flex items-center justify-between text-sm">
                <span className="text-slate-500">আপনার দাম</span>
                <span className="font-semibold">৳{sub.monthlyPrice.toLocaleString("en-IN")} <span className="font-normal text-slate-500">/ মাস</span></span>
              </div>
            )}
            {paymentPending && (
              <p className="mt-3 text-xs font-medium rounded-xl bg-amber-50 text-amber-800 px-3 py-2 flex items-center gap-1.5">
                <Clock size={13} /> আপনার পেমেন্ট যাচাই হচ্ছে
              </p>
            )}
          </div>
        )}
      </div>
      <div className="p-4 pt-1">
        {/* Expired / cancelled: password locked */}
        {locked && (
          <div className={`mt-3 rounded-2xl border px-3 py-2.5 text-sm flex gap-2 ${sub.isCancelled ? "bg-red-50 border-red-200 text-red-700" : "bg-amber-50 border-amber-200 text-amber-800"}`}>
            <Lock size={15} className="shrink-0 mt-0.5" />
            <p>
              {sub.isCancelled
                ? <>আপনার সাবস্ক্রিপশনটি <b>ক্যান্সেল</b> করা হয়েছে, তাই পাসওয়ার্ড লক করা আছে। আবার চালু করতে চাইলে প্রোভাইডারের সাথে যোগাযোগ করুন বা নিচের WhatsApp বাটনে চাপুন।</>
                : <>মেয়াদ শেষ হওয়ায় পাসওয়ার্ড লক করা হয়েছে। <b>রিনিউ করলে</b> আবার দেখতে পারবেন।</>}
            </p>
          </div>
        )}

        {/* Credentials */}
        {(sub.gmail || sub.accountPassword || sub.pin || locked) && (
          <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-100 divide-y divide-slate-100">
            {sub.gmail && <Field label="ইমেইল" value={sub.gmail} />}
            {sub.accountPassword && (
              <Field
                label="পাসওয়ার্ড"
                value={sub.accountPassword}
                display={showPass ? sub.accountPassword : "••••••••"}
                extra={
                  <button onClick={() => setShowPass(v => !v)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-200" aria-label="Show password">
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />
            )}
            {locked && (
              <div className="px-3 py-2.5">
                <p className="text-[11px] text-slate-400">পাসওয়ার্ড</p>
                <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-0.5"><Lock size={13} /> লক করা</p>
              </div>
            )}
            {sub.pin && <Field label="PIN" value={sub.pin} />}
            {sub.deviceName && (
              <div className="px-3 py-2.5 text-sm text-slate-600 flex items-center gap-2">
                <Tv size={14} className="text-slate-400" /> {sub.deviceName}
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: canGetCode ? "1fr 1fr" : "1fr" }}>
          {sub.isCancelled ? (wa && (
            <a href={waLink(wa, `Hello ${shop}, my subscription was cancelled. I want to start it again.\nProduct: ${sub.product}${sub.profileName ? `\nProfile: ${sub.profileName}` : ""}`)} target="_blank" rel="noopener noreferrer"
               className="h-11 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
              <MessageCircle size={15} /> WhatsApp এ যোগাযোগ করুন
            </a>
          )) : onPay && !sub.isOneTime ? (
            <button type="button" onClick={() => onPay([sub.id])}
               className={`h-11 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 ${sub.isExpired || sub.daysLeft <= 5 ? `${t.solid} text-white` : "bg-slate-100 text-slate-800 hover:bg-slate-200"}`}>
              <Wallet size={15} /> রিনিউ / পেমেন্ট
            </button>
          ) : wa && (
            <a href={waLink(wa, renewText)} target="_blank" rel="noopener noreferrer"
               className={`h-11 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 ${sub.isExpired || sub.daysLeft <= 5 ? `${t.solid} text-white` : "bg-slate-100 text-slate-800 hover:bg-slate-200"}`}>
              <RefreshCw size={15} /> রিনিউ করুন
            </a>
          )}
          {canGetCode && (
            <button
              onClick={() => setCode(c => (c ? null : { stage: "choose" }))}
              className="h-11 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 bg-red-50 text-red-700 hover:bg-red-100"
            >
              <KeyRound size={15} /> কোড নিন
            </button>
          )}
        </div>

        {/* Household / sign-in code panel */}
        {canGetCode && code && (
          <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            {code.stage === "choose" && (
              <>
                <p className="font-semibold text-sm">আপনার কোন সমস্যা?</p>
                {(() => {
                  const signIn = (
                    <button key="sign_in" onClick={() => { setKind("sign_in"); setChoice("sign_in"); setCode({ stage: "steps" }); }}
                            className="text-left rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50 p-3">
                      <p className="font-semibold text-sm">🔑 সাইন ইন কোড</p>
                      <p className="text-xs text-slate-500 mt-0.5">লগইন করতে Netflix ৪ সংখ্যার কোড চাইছে</p>
                    </button>
                  );
                  const temporary = sub.isTvDevice ? (
                    <button key="temporary" onClick={() => { setKind("household"); setChoice("temporary"); setCode({ stage: "steps" }); }}
                            className="relative text-left rounded-xl border-2 border-emerald-500/70 bg-emerald-50 hover:bg-emerald-100 p-3 shadow-[0_0_0_4px_rgba(16,185,129,0.12)]">
                      <span className="absolute -top-2.5 right-3 text-[10px] font-bold uppercase tracking-wide bg-emerald-500 text-white rounded-full px-2 py-0.5">⭐ সেরা অপশন</span>
                      <p className="font-semibold text-sm">✈️ I'm travelling কোড (TV এর জন্য সবচেয়ে ভালো)</p>
                      <p className="text-xs text-slate-600 mt-1">TV তে <b>"I'm travelling"</b> চেপে কোড নিন। এভাবে নিলে <b>১৪ দিন</b> আর হাউসহোল্ড সমস্যা আসবে না, আর একই একাউন্টের অন্য কারো TV বন্ধ হবে না।</p>
                    </button>
                  ) : (
                    <button key="temporary" onClick={() => { setKind("household"); setChoice("temporary"); setCode({ stage: "steps" }); }}
                            className="text-left rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50 p-3">
                      <p className="font-semibold text-sm">⏳ টেম্পোরারি কোড</p>
                      <p className="text-xs text-slate-500 mt-0.5">"Watch temporarily" বা TV তে "I'm travelling" চেপে কোড চাইছে</p>
                    </button>
                  );
                  const update = sub.isTvDevice ? (
                    <button key="update" onClick={() => { setKind("household"); setChoice("update"); setCode({ stage: "steps" }); }}
                            className="text-left rounded-xl border border-dashed border-slate-200 hover:bg-slate-50 px-3 py-2 opacity-80">
                      <p className="text-sm text-slate-600">🏠 Update Household</p>
                      <p className="text-xs text-slate-500 mt-0.5">শুধু "I'm travelling" কাজ না করলে এটা বেছে নিন।</p>
                    </button>
                  ) : (
                    <button key="update" onClick={() => { setKind("household"); setChoice("update"); setCode({ stage: "steps" }); }}
                            className="text-left rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50 p-3">
                      <p className="font-semibold text-sm">🏠 Update Household</p>
                      <p className="text-xs text-slate-500 mt-0.5">"Not part of household" / "Update household" দেখাচ্ছে, কোড চাইছে না</p>
                    </button>
                  );
                  return (
                    <div className="mt-3 grid gap-2.5">
                      {sub.isTvDevice ? [temporary, signIn, update] : [signIn, temporary]}
                    </div>
                  );
                })()}
              </>
            )}
            {code.stage === "steps" && (
              <>
                <p className="font-semibold text-sm">{choice === "sign_in" ? "সাইন ইন কোড কিভাবে নেবেন" : choice === "temporary" ? "টেম্পোরারি কোড কিভাবে নেবেন" : "হাউসহোল্ড কিভাবে ঠিক করবেন"}</p>
                <ol className="text-sm text-slate-600 mt-2 space-y-1.5 list-decimal pl-5">
                  {choice === "sign_in"
                    ? <li>Netflix লগইন স্ক্রিনে <b>"Use a sign-in code"</b> / <b>"Send code"</b> চাপুন (ইমেইলে পাঠাতে বলুন)।</li>
                    : choice === "temporary"
                      ? (sub.isTvDevice
                        ? <li>TV তে হাউসহোল্ডের স্ক্রিনে <b>"I'm travelling"</b> চাপুন (Update Household নয়), তারপর <b>"Send Email"</b> চাপুন।</li>
                        : <li>Netflix এর স্ক্রিনে <b>"Watch temporarily"</b> (মোবাইল) বা <b>"I'm travelling"</b> (TV) চাপুন, তারপর <b>"Send Email"</b> চাপুন।</li>)
                      : <li>Netflix এর হাউসহোল্ড স্ক্রিনে <b>"Send Email"</b> চাপুন।</li>}
                  <li>৩০ সেকেন্ড অপেক্ষা করুন।</li>
                  <li>নিচের বাটনে চাপুন।</li>
                </ol>
                {sub.isTvDevice && choice === "update" && (
                  <p className="mt-3 text-xs rounded-xl bg-amber-50 text-amber-800 px-3 py-2">
                    💡 আগে "I'm travelling" চেষ্টা করেছেন? ওভাবে কোড নিলে ১৪ দিন সমস্যা আসে না, আর একাউন্টের অন্য TV বন্ধ হয় না। Update Household শেষ উপায়।
                  </p>
                )}
                {sub.isTvDevice && choice === "temporary" && (
                  <p className="mt-3 text-xs rounded-xl bg-emerald-50 text-emerald-700 px-3 py-2">
                    ✅ "I'm travelling" দিয়ে কোড নিলে ১৪ দিন আর হাউসহোল্ড সমস্যা আসবে না।
                  </p>
                )}
                <button onClick={fetchCode} className="mt-4 w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm">
                  {choice === "update" ? "চেক করুন" : "কোড দেখান"}
                </button>
                <button onClick={() => setCode({ stage: "choose" })} className="mt-2 w-full h-9 text-sm text-slate-500 hover:text-slate-800">
                  ← ফিরে যান
                </button>
              </>
            )}
            {code.stage === "links" && (
              <div className="py-1">
                {code.code && (
                  <div className="text-center mb-3">
                    <p className="text-sm text-slate-500">আপনার কোড</p>
                    <p className="text-4xl font-black tracking-[0.25em] font-mono mt-1">{code.code}</p>
                    <CopyButton value={code.code} label="কোড কপি করুন" />
                  </div>
                )}
                {code.links.length > 0 && (
                  <>
                    <p className="text-sm text-slate-700">নিচের বাটনে চাপুন, Netflix এর পেজে গিয়ে কনফার্ম করুন। তারপর TV/ডিভাইসে ফিরে যান।</p>
                    <div className="mt-3 grid gap-2">
                      {code.links.map((l, i) => (
                        <a key={i} href={l.url} target="_blank" rel="noopener noreferrer"
                           className="h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center">
                          {l.label}
                        </a>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {code.stage === "tv_update_pending" && (
              <div className="py-1 text-center">
                <Loader2 size={22} className="animate-spin mx-auto text-slate-500" />
                <p className="font-semibold text-sm mt-2">আপনার রিকোয়েস্ট পাঠানো হয়েছে</p>
                <p className="text-sm text-slate-600 mt-1">একই একাউন্টের অন্য TV যেন বন্ধ না হয়, তাই আমরা একবার চেক করে অনুমতি দিই। এই পেজটা খোলা রাখুন, অনুমতি পেলেই এখানে বাটন চলে আসবে।</p>
                {wa && (
                  <a href={waLink(wa, codeHelpText)} target="_blank" rel="noopener noreferrer"
                     className="mt-3 w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center">
                    তাড়া থাকলে WhatsApp এ জানান
                  </a>
                )}
              </div>
            )}
            {code.stage === "tv_update_link" && (
              <div className="py-1">
                <p className="font-semibold text-sm">হাউসহোল্ড আপডেট করুন ✅</p>
                <ol className="text-sm text-slate-600 mt-2 space-y-1.5 list-decimal pl-5">
                  <li>নিচের লাল বাটনে চাপুন।</li>
                  <li>Netflix এর পেজে কনফার্ম করুন।</li>
                  <li>TV তে ফিরে গিয়ে Netflix আবার চালু করুন।</li>
                </ol>
                <div className="mt-3 grid gap-2">
                  {code.links.map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noopener noreferrer"
                       className="h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center">
                      {l.label || "Update Household"}
                    </a>
                  ))}
                </div>
              </div>
            )}
            {code.stage === "tv_update_done" && (
              <div className="py-2 text-center">
                <CheckCircle2 size={26} className="mx-auto text-emerald-600" />
                <p className="font-semibold text-sm mt-2">আপনার TV এর হাউসহোল্ড আপডেট হয়ে গেছে</p>
                <p className="text-sm text-slate-600 mt-1">TV তে Netflix বন্ধ করে আবার চালু করুন।</p>
              </div>
            )}
            {code.stage === "get_code_link" && (
              <div className="py-1">
                <p className="font-semibold text-sm">আপনার টেম্পোরারি কোড রেডি ✅</p>
                <ol className="text-sm text-slate-600 mt-2 space-y-1.5 list-decimal pl-5">
                  <li>নিচের লাল <b>Get Code</b> বাটনে চাপুন।</li>
                  <li>Netflix এর পেজে ৪ সংখ্যার কোড দেখাবে।</li>
                  <li>কোডটি TV/ডিভাইসে লিখুন। লিংক আর কোড ১৫ মিনিট কাজ করে।</li>
                </ol>
                <div className="mt-3 grid gap-2">
                  {code.links.map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noopener noreferrer"
                       className="h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center">
                      {l.label || "Get Code"}
                    </a>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-2">লিংক কাজ না করলে TV তে আবার "Send Email" চেপে নতুন কোড নিন।</p>
              </div>
            )}
            {code.stage === "loading" && (
              <div className="flex items-center justify-center gap-2 py-4 text-slate-600 text-sm">
                <Loader2 size={18} className="animate-spin" /> খোঁজা হচ্ছে...
              </div>
            )}
            {code.stage === "code" && (
              <div className="text-center py-2">
                <p className="text-sm text-slate-500">{code.temporary ? "আপনার টেম্পোরারি কোড" : "আপনার কোড"}</p>
                <p className="text-4xl font-black tracking-[0.25em] font-mono mt-1">{code.code}</p>
                <CopyButton value={code.code} label="কোড কপি করুন" />
                {code.temporary && <p className="text-xs text-slate-600 mt-2">কোডটি TV/ডিভাইসের স্ক্রিনে লিখুন।</p>}
                <p className="text-xs text-slate-500 mt-2">
                  {code.secondsLeft > 0
                    ? `${Math.floor(code.secondsLeft / 60)}:${String(code.secondsLeft % 60).padStart(2, "0")} এর মধ্যে ব্যবহার করুন`
                    : "কোডের মেয়াদ শেষ। নতুন কোড নিন।"}
                </p>
              </div>
            )}
            {(code.stage === "not_ready" || code.stage === "error") && (
              <>
                <p className="text-sm text-slate-700">
                  {code.stage === "not_ready"
                    ? "অটোমেটিক কোড সার্ভিস শীঘ্রই চালু হচ্ছে। এখন কোডের জন্য WhatsApp এ মেসেজ দিন, আমরা দ্রুত পাঠিয়ে দেব।"
                    : code.message}
                </p>
                {wa && (
                  <a href={waLink(wa, codeHelpText)} target="_blank" rel="noopener noreferrer"
                     className="mt-3 w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center">
                    WhatsApp এ মেসেজ দিন
                  </a>
                )}
                {code.stage === "error" && (
                  <button onClick={fetchCode} className="mt-2 w-full h-10 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100">
                    আবার চেষ্টা করুন
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function Field({ label, value, display, extra }: { label: string; value: string; display?: string; extra?: React.ReactNode }) {
  return (
    <div className="px-3 py-2 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
        <p className="font-mono text-sm break-all">{display ?? value}</p>
      </div>
      {extra}
      <CopyIcon value={value} />
    </div>
  );
}

function copyText(value: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value).catch(() => fallbackCopy(value));
  fallbackCopy(value);
  return Promise.resolve();
}

function fallbackCopy(value: string) {
  const el = document.createElement("textarea");
  el.value = value;
  document.body.appendChild(el);
  el.select();
  try { document.execCommand("copy"); } catch { /* ignore */ }
  document.body.removeChild(el);
}

function CopyIcon({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => { copyText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className="p-2 rounded-lg text-slate-500 hover:bg-slate-200"
      aria-label="Copy"
    >
      {done ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
    </button>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  const t = useTheme();
  return (
    <button
      onClick={() => { copyText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className={`mt-3 inline-flex items-center gap-1.5 text-sm font-medium ${t.soft} px-3 py-1.5 rounded-lg`}
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? "কপি হয়েছে" : label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Payments: status list + pay modal (manual bKash / Nagad send money)
// ---------------------------------------------------------------------------
const PAY_METHOD: Record<string, { label: string; color: string; ussd?: string }> = {
  bkash: { label: "বিকাশ", color: "#e2136e", ussd: "*247#" },
  nagad: { label: "নগদ", color: "#f7941d", ussd: "*167#" },
  rocket: { label: "রকেট", color: "#8c3494", ussd: "*322#" },
  upay: { label: "উপায়", color: "#0a5ea8", ussd: "*268#" },
  bank: { label: "ব্যাংক", color: "#0f766e" },
  other: { label: "অন্যান্য", color: "#6366f1" },
};
const isWallet = (type: string) => Boolean(PAY_METHOD[type]?.ussd);
const methodName = (m: PayMethod) => m.label || (m.type === "bank" && m.bankName) || PAY_METHOD[m.type]?.label || m.type;

/** Shrinks a photo to a small JPEG data URL so it fits in one request. */
function compressImage(file: File, maxSide = 1400, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      const scale = Math.min(1, maxSide / Math.max(width, height));
      width = Math.round(width * scale); height = Math.round(height * scale);
      const c = document.createElement("canvas");
      c.width = width; c.height = height;
      const ctx = c.getContext("2d");
      if (!ctx) { reject(new Error("canvas")); return; }
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      let q = quality;
      let out = c.toDataURL("image/jpeg", q);
      while (out.length > 850_000 && q > 0.35) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
      out.length > 880_000 ? reject(new Error("big")) : resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("load")); };
    img.src = url;
  });
}
const ACCOUNT_ACTION: Record<string, string> = { personal: "Send Money", agent: "Cash Out", merchant: "Payment" };
const taka = (n: number) => `৳${Math.round(n || 0).toLocaleString("en-IN")}`;

function PaymentHistory({ rows }: { rows: HistoryRow[] }) {
  const t = useTheme();
  const [showAll, setShowAll] = useState(false);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const nowKey = format(new Date(), "yyyy-MM");
  const thisMonth = rows.filter(r => format(new Date(r.date), "yyyy-MM") === nowKey).reduce((a, r) => a + r.amount, 0);

  const byProduct = new Map<string, number>();
  for (const r of rows) byProduct.set(r.product || "অন্যান্য", (byProduct.get(r.product || "অন্যান্য") || 0) + r.amount);
  const products = [...byProduct.entries()].sort((a, b) => b[1] - a[1]);

  const months: { key: string; label: string; total: number; rows: HistoryRow[] }[] = [];
  for (const r of rows) {
    const d = new Date(r.date);
    const key = format(d, "yyyy-MM");
    let g = months.find(m => m.key === key);
    if (!g) { g = { key, label: format(d, "MMMM yyyy"), total: 0, rows: [] }; months.push(g); }
    g.total += r.amount;
    g.rows.push(r);
  }
  const visible = showAll ? months : months.slice(0, 3);
  const taka = (n: number) => `৳${n.toLocaleString("en-IN")}`;

  return (
    <section id="payment-history" className="mt-8 scroll-mt-6 bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm">
      <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2"><History size={18} className={t.accent} /> পেমেন্ট হিস্ট্রি <span className="text-sm font-medium text-slate-400">({rows.length})</span></h2>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">
        <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
          <p className="text-xs text-slate-500">মোট পেমেন্ট</p>
          <p className="text-xl sm:text-2xl font-bold mt-0.5">{taka(total)}</p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
          <p className="text-xs text-slate-500">এই মাসে</p>
          <p className="text-xl sm:text-2xl font-bold mt-0.5">{taka(thisMonth)}</p>
        </div>
      </div>

      {products.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {products.map(([p, amt]) => (
            <span key={p} className="inline-flex items-center gap-1.5 text-xs sm:text-sm rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
              <span className="w-2 h-2 rounded-full" style={{ background: brandColor(p) }} />
              <span className="text-slate-600">{p}</span>
              <span className="font-semibold">{taka(amt)}</span>
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 space-y-4">
        {visible.map(g => (
          <div key={g.key}>
            <div className="flex items-center justify-between px-1 mb-1.5 text-sm">
              <span className="font-semibold text-slate-700">{g.label}</span>
              <span className="text-slate-500">মোট <span className="font-semibold text-slate-700">{taka(g.total)}</span></span>
            </div>
            <ul className="rounded-2xl border border-slate-100 bg-slate-50 divide-y divide-slate-100 text-sm">
              {g.rows.map(h => (
                <li key={h.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium text-slate-700 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: brandColor(h.product) }} />
                      {h.product}{h.profileName ? <span className="text-slate-400 font-normal truncate"> · {h.profileName}</span> : null}
                    </span>
                    <span className="block text-slate-500 text-xs mt-0.5">
                      {format(new Date(h.date), "d MMM yyyy")}
                      <span className="text-slate-400"> · {h.type === "renewal" ? "রিনিউ" : "নতুন"}{h.months ? ` ${h.months} মাস` : ""}</span>
                    </span>
                  </span>
                  <span className="font-semibold shrink-0">{taka(h.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {months.length > 3 && (
        <button type="button" onClick={() => setShowAll(v => !v)} className="mt-3 w-full flex items-center justify-center gap-1 text-sm text-slate-600 hover:text-slate-900 py-1.5">
          {showAll ? "কম দেখুন" : `আরো দেখুন (${months.length - 3} মাস)`}
          <ChevronDown size={15} className={`transition-transform ${showAll ? "rotate-180" : ""}`} />
        </button>
      )}
    </section>
  );
}

function PaymentStatusList({ payments, wa, shop }: { payments: PortalPayment[]; wa: string; shop: string }) {
  // Pending ones always; finished ones only for a week so the list stays short.
  const recent = payments.filter(p => p.status === "pending" || Date.now() - new Date(p.createdAt).getTime() < 7 * 86400_000).slice(0, 4);
  if (!recent.length) return null;
  return (
    <section className="mb-4 bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm relative z-10">
      <p className="font-semibold flex items-center gap-2"><Wallet size={16} /> আপনার পেমেন্ট</p>
      <ul className="mt-3 space-y-2">
        {recent.map(p => {
          const st = p.status === "approved"
            ? { icon: <CheckCircle2 size={16} />, text: "অনুমোদিত, রিনিউ হয়েছে", cls: "bg-emerald-50 text-emerald-700" }
            : p.status === "rejected"
              ? { icon: <XCircle size={16} />, text: "বাতিল হয়েছে", cls: "bg-red-50 text-red-700" }
              : { icon: <Clock size={16} />, text: "যাচাই হচ্ছে", cls: "bg-amber-50 text-amber-800" };
          return (
            <li key={p.id} className="rounded-2xl border border-slate-100 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">
                  {taka(p.status === "approved" ? p.approvedTotal || p.amountSent : p.amountSent)} · {p.methodLabel || PAY_METHOD[p.method]?.label || p.method}
                  <span className="text-slate-400 font-normal"> · {format(new Date(p.createdAt), "d MMM, h:mm a")}</span>
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {p.items.map(i => `${i.product}${i.profileName ? ` (${i.profileName})` : ""} ${(p.status === "approved" ? i.approvedMonths : i.months) || i.months} মাস`).join(", ")}{p.trxId.startsWith("NOREF-") ? " · রিসিট দিয়ে" : ` · ${p.trxId}`}
                </p>
                {p.status === "rejected" && p.rejectReason && <p className="text-xs text-red-600 mt-0.5">কারণ: {p.rejectReason}</p>}
              </div>
              <span className={`self-start sm:self-auto text-xs font-semibold rounded-full px-2.5 py-1 flex items-center gap-1 ${st.cls}`}>{st.icon} {st.text}</span>
              {p.status === "rejected" && wa && (
                <a href={waLink(wa, `Hi ${shop}, my payment (TrxID ${p.trxId}) was rejected. Please check.`)} target="_blank" rel="noopener noreferrer"
                   className="text-xs font-medium text-emerald-700 underline underline-offset-2">WhatsApp এ জানান</a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PayModal({ subs, initial, info, slug, phone, onClose, onSubmitted }: {
  subs: Sub[]; initial: string[]; info: PayInfo; slug: string; phone: string;
  onClose: () => void; onSubmitted: (p: PortalPayment) => void;
}) {
  const t = useTheme();
  const [months, setMonths] = useState<Record<string, number>>(() =>
    Object.fromEntries(subs.filter(s => initial.includes(s.id)).map(s => [s.id, 1])));
  const [step, setStep] = useState<"select" | "pay" | "done">("select");
  const [methodIdx, setMethodIdx] = useState(0);
  const [sender, setSender] = useState("");
  const [senderName, setSenderName] = useState("");
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState("");
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [trx, setTrx] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const chosen = subs.filter(s => months[s.id]);
  const priceFor = (s: Sub, m: number) => s.priceOptions.find(o => o.months === m)?.amount || 0;
  const priced = applyCombos(chosen.map(s => ({ id: s.id, product: s.product, device: s.device || "mobile", personal: s.priceSource === "personal", months: months[s.id], amount: priceFor(s, months[s.id]), combo: undefined as string | undefined })), info.combos || []);
  const total = priced.reduce((a, s) => a + s.amount, 0);
  const comboNote = [...new Set(priced.map(p => p.combo).filter(Boolean))] as string[];
  const single = chosen.reduce((a, s) => a + priceFor(s, months[s.id]), 0);
  const unknownPrice = chosen.some(s => !priceFor(s, months[s.id]));
  const m = info.methods[methodIdx] || info.methods[0];
  const wallet = m ? isWallet(m.type) : true;
  const method = m?.type || "bkash";
  const monthChoices = Array.from({ length: info.maxMonths }, (_, i) => i + 1);

  function toggle(id: string) {
    setMonths(cur => {
      const next = { ...cur };
      if (next[id]) delete next[id]; else next[id] = 1;
      return next;
    });
  }

  async function submit() {
    setErr("");
    const digits = sender.replace(/\D/g, "");
    if (wallet) {
      if (corePhone(digits).length < 10) { setErr("যে নাম্বার থেকে টাকা পাঠিয়েছেন সেটা ১১ সংখ্যায় দিন।"); return; }
      if (!/^[A-Za-z0-9]{6,20}$/.test(trx.trim())) { setErr("Transaction ID (TrxID) ঠিকভাবে দিন। মেসেজে যেমন আছে হুবহু।"); return; }
    } else {
      if (!senderName.trim()) { setErr("যার নামে / যে একাউন্ট থেকে টাকা পাঠিয়েছেন সেটা লিখুন।"); return; }
      if (!trx.trim() && !receipt) { setErr("রেফারেন্স নাম্বার দিন অথবা রিসিট / ইনভয়েসের ছবি দিন।"); return; }
    }
    if (!(Number(amount) > 0)) { setErr("কত টাকা পাঠিয়েছেন লিখুন।"); return; }
    setBusy(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...pinHeaders(slug) },
        body: JSON.stringify({
          phone, method, methodIndex: methodIdx, senderNumber: digits, trxId: trx.trim(), amountSent: Number(amount),
          ...(wallet ? {} : { senderName: senderName.trim(), note: note.trim(), receipt }),
          items: chosen.map(s => ({ subscriptionId: s.id, months: months[s.id] })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(data.error || "জমা দেওয়া যায়নি। আবার চেষ্টা করুন।"); return; }
      onSubmitted(data);
      setStep("done");
    } catch {
      setErr("ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl"
        style={{ fontFamily: "'Hind Siliguri', Inter, system-ui, sans-serif" }}
      >
        <div className="sticky top-0 bg-white/95 backdrop-blur px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between z-10">
          <div>
            <p className="font-bold text-lg">{step === "done" ? "পেমেন্ট জমা হয়েছে" : "রিনিউ / পেমেন্ট"}</p>
            {step !== "done" && (
              <p className="text-xs text-slate-500">ধাপ {step === "select" ? "১" : "২"}/২ · {step === "select" ? "কোনটা কত মাসের জন্য" : "টাকা পাঠিয়ে তথ্য দিন"}</p>
            )}
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center" aria-label="Close"><X size={18} /></button>
        </div>

        {step === "select" && (
          <div className="p-5 space-y-3">
            {subs.map(s => {
              const on = Boolean(months[s.id]);
              return (
                <div key={s.id} className={`rounded-2xl border p-3 transition-colors ${on ? "border-slate-900/20 bg-slate-50" : "border-slate-200"}`}>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={on} onChange={() => toggle(s.id)} className="mt-1 w-4 h-4 accent-current" />
                    <span className="flex-1 min-w-0">
                      <span className="font-semibold text-sm flex items-center gap-1.5">
                        {s.product}{s.profileName ? ` · ${s.profileName}` : ""}
                        {s.isTvDevice && <span className="text-[10px] font-semibold bg-slate-200 text-slate-700 rounded px-1.5 py-0.5">{s.device === "tvall" ? "TV + All" : "TV"}</span>}
                      </span>
                      <span className="block text-xs text-slate-500">
                        মেয়াদ {format(new Date(s.expiryDate), "d MMM yyyy")} {s.isExpired ? "(শেষ)" : ""}
                        {s.monthlyPrice > 0 && <> · আপনার দাম {taka(s.monthlyPrice)}/মাস</>}
                      </span>
                    </span>
                  </label>
                  {on && (
                    <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(monthChoices.length, 3)}, minmax(0, 1fr))` }}>
                      {monthChoices.map(mm => {
                        const price = priceFor(s, mm);
                        const sel = months[s.id] === mm;
                        return (
                          <button key={mm} type="button" onClick={() => setMonths(cur => ({ ...cur, [s.id]: mm }))}
                            className={`rounded-xl border px-2 py-2 text-center transition-colors ${sel ? `${t.solid} text-white border-transparent` : "border-slate-200 bg-white hover:border-slate-300"}`}>
                            <span className="block text-sm font-semibold">{mm} মাস</span>
                            <span className={`block text-xs ${sel ? "text-white/80" : "text-slate-500"}`}>{price ? taka(price) : "—"}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {comboNote.length > 0 && total < single && (
              <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2">🎉 কম্বো দাম ({comboNote.join(", ")}) প্রযোজ্য, আপনি বাঁচাচ্ছেন {taka(single - total)}</p>
            )}
            <div className="rounded-2xl bg-slate-900 text-white p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-white/60">মোট</p>
                <p className="text-2xl font-bold">{taka(total)}</p>
              </div>
              <p className="text-xs text-white/60 text-right">{chosen.length}টি সাবস্ক্রিপশন</p>
            </div>
            {unknownPrice && <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">কিছু সাবস্ক্রিপশনের দাম সেট করা নেই। যত টাকা পাঠাবেন সেটা পরের ধাপে লিখুন, আমরা যাচাই করে নেব।</p>}

            <button
              type="button"
              disabled={!chosen.length}
              onClick={() => { setAmount(total ? String(total) : ""); setStep("pay"); }}
              className={`w-full h-12 rounded-2xl ${t.primary} text-white font-semibold flex items-center justify-center gap-2 shadow-lg disabled:opacity-50`}
            >
              পরের ধাপ <ArrowRight size={16} />
            </button>
          </div>
        )}

        {step === "pay" && m && (
          <div className="p-5 space-y-4">
            {info.methods.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {info.methods.map((x, k) => (
                  <button key={k} type="button" onClick={() => { setMethodIdx(k); setErr(""); }}
                    className={`flex-1 min-w-[30%] h-11 px-3 rounded-xl border font-semibold text-sm ${methodIdx === k ? "text-white border-transparent" : "bg-white border-slate-200 text-slate-700"}`}
                    style={methodIdx === k ? { background: PAY_METHOD[x.type]?.color } : undefined}>
                    {methodName(x)}
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-2xl border p-4" style={{ background: `${PAY_METHOD[m.type]?.color || "#64748b"}1f`, borderColor: `${PAY_METHOD[m.type]?.color || "#64748b"}66` }}>
              {wallet ? (
                <>
                  <p className="text-sm text-slate-800">
                    নিচের {methodName(m)} নাম্বারে <b>{taka(total || Number(amount))}</b> <b>{ACCOUNT_ACTION[m.accountType] || "Send Money"}</b> করুন
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2.5 border border-slate-200">
                    <span className="font-mono text-xl font-bold tracking-wide" style={{ color: PAY_METHOD[m.type]?.color }}>{m.number}</span>
                    <CopyButton value={m.number} label="কপি" />
                  </div>
                  <ol className="mt-3 text-sm text-slate-700 space-y-1.5 list-decimal pl-4">
                    <li><b>{methodName(m)} অ্যাপ</b> খুলে <b>{ACCOUNT_ACTION[m.accountType] || "Send Money"}</b> চাপুন।</li>
                    <li>উপরের নাম্বারটা দিন (কপি করে পেস্ট করতে পারেন), টাকার পরিমাণ <b>{taka(total || Number(amount))}</b> লিখুন।</li>
                    <li>পিন দিয়ে পাঠান। কনফার্মেশন স্ক্রিন বা SMS এ যে <b>TrxID</b> আসবে সেটা নিচে লিখুন।</li>
                  </ol>
                  <p className="mt-2 text-xs text-slate-500">অ্যাপ না থাকলে {PAY_METHOD[m.type]?.ussd} ডায়াল করেও একইভাবে পাঠাতে পারেন।</p>
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-800">
                    {m.type === "bank" ? "নিচের ব্যাংক একাউন্টে" : `${methodName(m)} দিয়ে`} <b>{taka(total || Number(amount))}</b> পাঠান
                  </p>
                  {(m.bankName || m.accountName || m.number || m.branch) && <div className="mt-3 rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 text-sm">
                    {m.bankName && <PayInfoRow label="ব্যাংক" value={m.bankName} />}
                    {m.accountName && <PayInfoRow label="একাউন্টের নাম" value={m.accountName} copy />}
                    {m.number && <PayInfoRow label={m.type === "bank" ? "একাউন্ট নাম্বার" : "নাম্বার / আইডি"} value={m.number} copy mono />}
                    {m.branch && <PayInfoRow label="ব্রাঞ্চ" value={m.branch} />}
                  </div>}
                  {m.details && <p className="mt-3 text-sm text-slate-700 whitespace-pre-line">{m.details}</p>}
                  <p className="mt-2 text-xs text-slate-500">টাকা পাঠানোর পর নিচে আপনার নাম, রেফারেন্স নাম্বার আর রিসিট / ইনভয়েসের ছবি দিন।</p>
                </>
              )}
              {m.note && <p className="mt-2 text-xs text-slate-700">{m.note}</p>}
            </div>
            {info.instructions && <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 whitespace-pre-line">{info.instructions}</p>}

            <div className="space-y-3">
              {wallet ? (
                <>
                  <PayField label="যে নাম্বার থেকে পাঠিয়েছেন" value={sender} onChange={setSender} placeholder="01XXXXXXXXX" inputMode="tel" />
                  <PayField label="Transaction ID (TrxID)" value={trx} onChange={v => setTrx(v.toUpperCase())} placeholder="যেমন 9BX7K2LMQA" mono />
                </>
              ) : (
                <>
                  <PayField label={m.type === "bank" ? "যার নামে / যে একাউন্ট থেকে পাঠিয়েছেন" : "যার নামে পাঠিয়েছেন (Sender name)"} value={senderName} onChange={setSenderName} placeholder="যেমন Rahim Uddin" />
                  <PayField label="রেফারেন্স / ট্রানজেকশন নাম্বার (থাকলে)" value={trx} onChange={v => setTrx(v.toUpperCase())} placeholder={m.type === "bank" ? "যেমন FT26339ABC12" : "যেমন Transfer ID"} mono />
                  <div>
                    <span className="text-sm font-medium text-slate-700">রিসিট / ইনভয়েসের ছবি</span>
                    {receipt ? (
                      <div className="mt-1 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
                        <img src={receipt} alt="Receipt" className="w-16 h-16 object-cover rounded-lg" />
                        <span className="text-sm text-emerald-700 flex-1">ছবি যোগ হয়েছে</span>
                        <button type="button" onClick={() => setReceipt("")} className="text-sm text-slate-500 hover:text-red-600 px-2">সরান</button>
                      </div>
                    ) : (
                      <label className="mt-1 flex items-center justify-center gap-2 h-11 rounded-xl border border-dashed border-slate-300 bg-white text-sm text-slate-600 cursor-pointer hover:border-slate-400">
                        {receiptBusy && <Loader2 size={16} className="animate-spin" />}
                        {receiptBusy ? "ছবি তৈরি হচ্ছে..." : "📎 স্ক্রিনশট / ছবি দিন"}
                        <input type="file" accept="image/*" className="hidden" onChange={async e => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (!f) return;
                          setReceiptBusy(true); setErr("");
                          try { setReceipt(await compressImage(f)); }
                          catch { setErr("ছবিটা নেওয়া যায়নি। আরেকটা ছবি বা স্ক্রিনশট দিন।"); }
                          finally { setReceiptBusy(false); }
                        }} />
                      </label>
                    )}
                  </div>
                  <PayField label="অন্য কিছু জানাতে চাইলে (ঐচ্ছিক)" value={note} onChange={setNote} placeholder="যেমন কোন দেশ থেকে, কোন অ্যাপ দিয়ে" />
                </>
              )}
              <PayField label="কত টাকা পাঠিয়েছেন" value={amount} onChange={setAmount} placeholder="৳" inputMode="numeric" />
              {Number(amount) > 0 && total > 0 && Number(amount) !== total && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">মোট হওয়ার কথা {taka(total)}। ভিন্ন পরিমাণ পাঠালে আমরা যাচাই করে মাস ঠিক করে দেব।</p>
              )}
            </div>

            {err && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{err}</p>}

            <div className="flex gap-2">
              <button type="button" onClick={() => setStep("select")} className="h-12 px-4 rounded-2xl bg-slate-100 text-slate-700 font-semibold">পেছনে</button>
              <button type="button" onClick={submit} disabled={busy}
                className={`flex-1 h-12 rounded-2xl ${t.primary} text-white font-semibold flex items-center justify-center gap-2 shadow-lg disabled:opacity-60`}>
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Submit Payment
              </button>
            </div>
            <p className="text-[11px] text-slate-400 text-center">{wallet ? "আমরা TrxID মিলিয়ে দেখে" : "আমরা পেমেন্ট মিলিয়ে দেখে"} অনুমোদন দিলে মেয়াদ অটো বেড়ে যাবে।</p>
          </div>
        )}

        {step === "done" && (
          <div className="p-6 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center"><CheckCircle2 size={34} /></div>
            <p className="mt-4 font-bold text-lg">ধন্যবাদ! আপনার পেমেন্ট জমা হয়েছে</p>
            <p className="text-sm text-slate-600 mt-1">আমরা TrxID যাচাই করে অনুমোদন দিলেই মেয়াদ বেড়ে যাবে। এই পেজে স্ট্যাটাস দেখতে পাবেন।</p>
            <button type="button" onClick={onClose} className={`mt-5 w-full h-12 rounded-2xl ${t.primary} text-white font-semibold`}>ঠিক আছে</button>
          </div>
        )}
      </div>
    </div>
  );
}

function PayInfoRow({ label, value, copy, mono }: { label: string; value: string; copy?: boolean; mono?: boolean }) {
  return (
    <div className="px-3 py-2 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-slate-400">{label}</p>
        <p className={`text-sm font-semibold break-all ${mono ? "font-mono" : ""}`}>{value}</p>
      </div>
      {copy && <CopyIcon value={value} />}
    </div>
  );
}

function PayField({ label, value, onChange, placeholder, inputMode, mono }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
  inputMode?: "tel" | "numeric" | "text"; mono?: boolean;
}) {
  const t = useTheme();
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div className={`mt-1 rounded-xl border border-slate-200 bg-white focus-within:ring-4 ${t.focus}`}>
        <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} inputMode={inputMode}
          className={`w-full h-11 px-3 bg-transparent outline-none text-base ${mono ? "font-mono tracking-wider" : ""}`} />
      </div>
    </label>
  );
}

// Same rule as the server: a combo row like "Netflix + Prime Video" prices one
// subscription of each product together when both renew for the same months.
const RANK: Record<DeviceKey, number> = { mobile: 0, tv: 1, tvall: 2 };
const FALLBACK: Record<DeviceKey, string[]> = { tvall: ["tvall", "tv", "any"], tv: ["tv", "any"], mobile: ["mobile", "any"] };
const nrm = (s: string) => (s || "").trim().toLowerCase().replace(/\s*\+\s*/g, " + ").replace(/\s+/g, " ");
function comboPrice(rows: PriceRow[], name: string, device: DeviceKey, months: number): number | null {
  const find = (m: number) => {
    const list = rows.filter(r => nrm(r.product) === nrm(name) && r.months === m);
    for (const d of FALLBACK[device]) { const hit = list.find(r => r.device === d); if (hit) return hit.price; }
    return null;
  };
  const exact = find(months);
  if (exact !== null) return exact;
  const one = find(1);
  return one !== null ? one * months : null;
}
function applyCombos<T extends { product: string; device: DeviceKey; personal: boolean; months: number; amount: number; combo?: string }>(items: T[], rows: PriceRow[]): T[] {
  const out = items.map(i => ({ ...i }));
  for (const name of [...new Set(rows.map(r => r.product))]) {
    const parts = name.split("+").map(nrm).filter(Boolean);
    if (parts.length < 2) continue;
    for (;;) {
      const free = out.filter(i => !i.combo && !i.personal && i.months > 0);
      const first = free.find(i => nrm(i.product) === parts[0]);
      if (!first) break;
      const group: T[] = [first];
      for (const part of parts.slice(1)) {
        const m = free.find(i => !group.includes(i) && nrm(i.product) === part && i.months === first.months);
        if (m) group.push(m);
      }
      if (group.length !== parts.length) break;
      const device = group.reduce<DeviceKey>((d, i) => (RANK[i.device] > RANK[d] ? i.device : d), "mobile");
      const price = comboPrice(rows, name, device, first.months);
      if (price === null) break;
      const sum = group.reduce((a, i) => a + i.amount, 0);
      let left = price;
      group.forEach((i, k) => {
        const share = k === group.length - 1 ? left : Math.round(sum > 0 ? (price * i.amount) / sum : price / group.length);
        left -= share;
        i.amount = share;
        i.combo = name;
      });
    }
  }
  return out;
}
