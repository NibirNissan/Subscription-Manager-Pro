import { useState, useEffect, useCallback } from "react";
import { useParams } from "wouter";
import { format } from "date-fns";
import {
  Loader2, Phone, ArrowRight, Copy, Check, Eye, EyeOff, RefreshCw,
  KeyRound, ShoppingBag, ChevronDown, LogOut, Tv, AlertCircle, HelpCircle,
} from "lucide-react";
import { useCurrency } from "@/contexts/currency-context";
import { PortalChatWidget } from "@/components/portal-chat-widget";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";

// ---------------------------------------------------------------------------
// Customer portal (minimal). Customers type the phone number they bought
// with and see every subscription under it, plus products from Shop Manager.
// Served at /customer, /portal and /portal/<default slug>.
// ---------------------------------------------------------------------------

const DEFAULT_SLUG = import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot";
const API = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Sub {
  product: string;
  profileName: string;
  customerName: string;
  gmail: string;
  accountPassword: string;
  pin: string;
  deviceName: string;
  isTvDevice: boolean;
  isCancelled: boolean;
  isOneTime: boolean;
  startDate: string;
  expiryDate: string;
  daysLeft: number;
  isExpired: boolean;
}

interface SellerInfo {
  businessName: string;
  displayName: string;
  phone: string;
  logoUrl?: string;
  publicBrandName?: string;
  primaryCurrency?: string;
  secondaryCurrency?: string;
  exchangeRate?: number;
}

interface ShopProduct { id: string; productName: string; description: string; price: number; category: string }
interface PriceItem { id: string; productName: string; price: number; details: string }
interface KbEntry { id: string; topic: string; question: string; answer: string }

type CodeKind = "sign_in" | "household";

type CodeState =
  | { stage: "choose" }
  | { stage: "steps" }
  | { stage: "links"; links: { label: string; url: string }[]; code: string | null }
  | { stage: "loading" }
  | { stage: "code"; code: string; secondsLeft: number }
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
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [subs, setSubs] = useState<Sub[] | null>(null);

  // ── Load seller info + shop ──
  useEffect(() => {
    let alive = true;
    (async () => {
      const get = (p: string) => fetch(`${API}/api/portal/${slug}/${p}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
      const [info, prod, pl, kbData] = await Promise.all([get("info"), get("products"), get("pricelist"), get("kb")]);
      if (!alive) return;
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
  }, [slug, setConfig]);

  const lookup = useCallback(async (raw: string) => {
    const value = raw.replace(/\s+/g, "");
    if (value.replace(/\D/g, "").length < 10) {
      setError("পুরো ফোন নাম্বারটি দিন (যেমন 01712345678)");
      return;
    }
    setError("");
    setSearching(true);
    try {
      const res = await fetch(`${API}/api/portal/${slug}/check-status?phone=${encodeURIComponent(value)}`);
      const data = await res.json().catch(() => ({}));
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
        Number(a.isExpired) - Number(b.isExpired) || a.daysLeft - b.daysLeft);
      setSubs(sorted);
      safeSet(phoneKey, value);
    } catch {
      setError("ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।");
    } finally {
      setSearching(false);
    }
  }, [slug, phoneKey]);

  // Returning visitor in the same tab: show their subscriptions again
  useEffect(() => {
    const saved = safeGet(phoneKey);
    if (saved) lookup(saved);
  }, [phoneKey, lookup]);

  function signOut() {
    safeSet(phoneKey, "");
    setSubs(null);
    setPhone("");
    setError("");
  }

  const name = seller?.publicBrandName || seller?.businessName || seller?.displayName || "Customer Portal";
  const wa = normalizeWa(seller?.phone || "");

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="animate-spin text-indigo-600" size={28} />
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
        <div>
          <AlertCircle className="mx-auto text-slate-400 mb-3" size={32} />
          <p className="text-slate-800 font-semibold">Portal not found</p>
          <p className="text-slate-500 text-sm mt-1">এই লিংকটি সঠিক নয়।</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900" style={{ colorScheme: "light" }}>
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-md mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={seller.logoUrl || logoImg}
              alt=""
              className="w-8 h-8 rounded-lg object-contain"
              onError={e => { (e.currentTarget as HTMLImageElement).src = logoImg; }}
            />
            <span className="font-bold truncate">{name}</span>
          </div>
          {subs ? (
            <button onClick={signOut} className="flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 px-2 py-1.5 rounded-lg hover:bg-slate-100">
              <LogOut size={15} /> অন্য নাম্বার
            </button>
          ) : wa ? (
            <a href={waLink(wa, `Hi ${name}, I need help.`)} target="_blank" rel="noopener noreferrer"
               className="text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg">
              সাহায্য
            </a>
          ) : null}
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 pb-28">
        {!subs ? (
          <LookupCard
            phone={phone}
            setPhone={setPhone}
            onSubmit={() => lookup(phone)}
            searching={searching}
            error={error}
          />
        ) : (
          <section className="pt-6">
            <p className="text-slate-500 text-sm">স্বাগতম</p>
            <h1 className="text-2xl font-bold">{subs[0]?.customerName || "আপনার সাবস্ক্রিপশন"}</h1>
            <p className="text-slate-500 text-sm mt-1">
              {subs.length}টি সাবস্ক্রিপশন পাওয়া গেছে
            </p>
            <div className="mt-5 space-y-4">
              {subs.map((s, i) => (
                <SubscriptionCard key={i} sub={s} slug={slug} phone={safeGet(phoneKey) || phone} wa={wa} shop={name} />
              ))}
            </div>
          </section>
        )}

        {/* Shop Manager products */}
        {products.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-bold flex items-center gap-2"><ShoppingBag size={18} className="text-indigo-600" /> আমাদের প্যাকেজ</h2>
            <div className="mt-3 space-y-3">
              {products.map(p => (
                <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-white font-bold"
                       style={{ background: brandColor(p.productName) }}>
                    {p.productName.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug">{p.productName}</p>
                      <p className="font-bold text-indigo-700 whitespace-nowrap">{formatPrice(p.price)}</p>
                    </div>
                    {p.description && <p className="text-sm text-slate-500 mt-1 whitespace-pre-line">{p.description}</p>}
                    {wa && (
                      <a href={waLink(wa, `Hello ${name}, I want to order ${p.productName} (${formatPrice(p.price)}).`)}
                         target="_blank" rel="noopener noreferrer"
                         className="inline-flex mt-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-xl">
                        অর্ডার করুন
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Price list */}
        {prices.length > 0 && (
          <section className="mt-8">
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
          <section className="mt-8">
            <h2 className="text-lg font-bold flex items-center gap-2"><HelpCircle size={18} className="text-indigo-600" /> সাধারণ প্রশ্ন</h2>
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

        <p className="text-center text-xs text-slate-400 mt-10">© {new Date().getFullYear()} {name}</p>
      </main>

      <PortalChatWidget sellerUsername={slug} sellerBusinessName={name} customerPhone={safeGet(phoneKey)} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function LookupCard({ phone, setPhone, onSubmit, searching, error }: {
  phone: string; setPhone: (v: string) => void; onSubmit: () => void; searching: boolean; error: string;
}) {
  return (
    <section className="pt-10">
      <h1 className="text-2xl font-bold leading-tight">আপনার সাবস্ক্রিপশন দেখুন</h1>
      <p className="text-slate-500 mt-2">যে ফোন নাম্বার দিয়ে কিনেছেন সেটা দিন। আপনার একাউন্ট, পাসওয়ার্ড আর মেয়াদ সব এখানে দেখতে পাবেন।</p>
      <form
        className="mt-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
        onSubmit={e => { e.preventDefault(); onSubmit(); }}
      >
        <label htmlFor="phone" className="text-sm font-medium text-slate-700">ফোন নাম্বার</label>
        <div className="mt-2 flex items-center gap-2 border border-slate-300 rounded-xl px-3 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
          <Phone size={18} className="text-slate-400 shrink-0" />
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="01XXXXXXXXX"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            className="w-full h-12 text-lg outline-none bg-transparent tracking-wide"
          />
        </div>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        <button
          type="submit"
          disabled={searching}
          className="mt-4 w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-2"
        >
          {searching ? <Loader2 size={18} className="animate-spin" /> : <>দেখুন <ArrowRight size={18} /></>}
        </button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------

function SubscriptionCard({ sub, slug, phone, wa, shop }: { sub: Sub; slug: string; phone: string; wa: string; shop: string }) {
  const [showPass, setShowPass] = useState(false);
  const [code, setCode] = useState<CodeState | null>(null);
  const [kind, setKind] = useState<CodeKind>("sign_in");
  const color = brandColor(sub.product);

  // countdown for a shown code
  useEffect(() => {
    if (code?.stage !== "code" || code.secondsLeft <= 0) return;
    const t = setTimeout(() => setCode(c => (c?.stage === "code" ? { ...c, secondsLeft: c.secondsLeft - 1 } : c)), 1000);
    return () => clearTimeout(t);
  }, [code]);

  const status = sub.isOneTime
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
    kind === "household" ? `Hello ${shop}, I need a Netflix household update.` : `Hello ${shop}, I need the Netflix sign-in code.`,
    sub.gmail && `Account: ${sub.gmail}`,
    sub.profileName && `Profile: ${sub.profileName}`,
  ].filter(Boolean).join("\n");

  const canGetCode = isNetflix(sub.product) && !sub.isExpired && !sub.isCancelled;

  async function fetchCode() {
    setCode({ stage: "loading" });
    try {
      const res = await fetch(`${API}/api/portal/${slug}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, product: sub.product, type: kind }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.type === "links") { setCode({ stage: "links", links: data.links || [], code: data.code || null }); return; }
      if (res.ok && data.code) { setCode({ stage: "code", code: data.code, secondsLeft: 15 * 60 }); return; }
      if (data.error === "HOUSEHOLD_VIA_WHATSAPP") { setCode({ stage: "error", message: "হাউসহোল্ড আপডেটের মেইল পেয়েছি। আমরা আপনার জন্য আপডেট করে দিচ্ছি, WhatsApp এ একটা মেসেজ দিন।" }); return; }
      if (data.error === "CODE_SERVICE_NOT_READY") { setCode({ stage: "not_ready" }); return; }
      if (data.error === "LINK_ONLY") { setCode({ stage: "error", message: "Netflix এই মেইলে কোডের বদলে একটা লিংক পাঠিয়েছে। কোডের জন্য WhatsApp এ মেসেজ দিন।" }); return; }
      if (data.error === "TV_DEVICE") { setCode({ stage: "error", message: "TV এর জন্য অটো কোড পাওয়া যায় না। WhatsApp এ মেসেজ দিন।" }); return; }
      setCode({ stage: "error", message: data.error || "কোড পাওয়া যায়নি। একটু পর আবার চেষ্টা করুন।" });
    } catch {
      setCode({ stage: "error", message: "ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।" });
    }
  }

  return (
    <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      <div className="h-1" style={{ background: color }} />
      <div className="p-4">
        {/* Title row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-black text-lg shrink-0" style={{ background: color }}>
              {sub.product.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-bold truncate">{sub.product}</p>
              {sub.profileName && <p className="text-sm text-slate-500 truncate">প্রোফাইল: {sub.profileName}</p>}
            </div>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${status.cls}`}>{status.text}</span>
        </div>

        {/* Expiry */}
        {!sub.isOneTime && (
          <p className="text-sm text-slate-600 mt-3">
            মেয়াদ {sub.isExpired ? "শেষ হয়েছে" : "শেষ হবে"}: <span className="font-semibold text-slate-900">{format(new Date(sub.expiryDate), "d MMM yyyy")}</span>
          </p>
        )}

        {/* Credentials */}
        {(sub.gmail || sub.accountPassword || sub.pin) && (
          <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 divide-y divide-slate-100">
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
          {wa && (
            <a href={waLink(wa, renewText)} target="_blank" rel="noopener noreferrer"
               className={`h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 ${sub.isExpired || sub.daysLeft <= 5 ? "bg-indigo-600 text-white hover:bg-indigo-700" : "bg-slate-100 text-slate-800 hover:bg-slate-200"}`}>
              <RefreshCw size={15} /> রিনিউ করুন
            </a>
          )}
          {canGetCode && (
            <button
              onClick={() => setCode(c => (c ? null : { stage: "choose" }))}
              className="h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-red-50 text-red-700 hover:bg-red-100"
            >
              <KeyRound size={15} /> কোড নিন
            </button>
          )}
        </div>

        {/* Household / sign-in code panel */}
        {canGetCode && code && (
          <div className="mt-3 rounded-xl border border-slate-200 p-4">
            {code.stage === "choose" && (
              <>
                <p className="font-semibold text-sm">আপনার কোন সমস্যা?</p>
                <div className="mt-3 grid gap-2">
                  <button onClick={() => { setKind("sign_in"); setCode({ stage: "steps" }); }}
                          className="text-left rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50 p-3">
                    <p className="font-semibold text-sm">🔑 সাইন ইন কোড</p>
                    <p className="text-xs text-slate-500 mt-0.5">লগইন করতে Netflix ৪ সংখ্যার কোড চাইছে</p>
                  </button>
                  <button onClick={() => { setKind("household"); setCode({ stage: "steps" }); }}
                          className="text-left rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50 p-3">
                    <p className="font-semibold text-sm">🏠 হাউসহোল্ড সমস্যা</p>
                    <p className="text-xs text-slate-500 mt-0.5">"Not part of household" / "Update household" / Travel কোড দেখাচ্ছে</p>
                  </button>
                </div>
              </>
            )}
            {code.stage === "steps" && (
              <>
                <p className="font-semibold text-sm">{kind === "sign_in" ? "সাইন ইন কোড কিভাবে নেবেন" : "হাউসহোল্ড কিভাবে ঠিক করবেন"}</p>
                <ol className="text-sm text-slate-600 mt-2 space-y-1.5 list-decimal pl-5">
                  {kind === "sign_in"
                    ? <li>Netflix লগইন স্ক্রিনে <b>"Use a sign-in code"</b> / <b>"Send code"</b> চাপুন (ইমেইলে পাঠাতে বলুন)।</li>
                    : <li>Netflix এর হাউসহোল্ড স্ক্রিনে <b>"Send Email"</b> চাপুন।</li>}
                  <li>৩০ সেকেন্ড অপেক্ষা করুন।</li>
                  <li>নিচের বাটনে চাপুন।</li>
                </ol>
                <button onClick={fetchCode} className="mt-4 w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm">
                  {kind === "sign_in" ? "কোড দেখান" : "চেক করুন"}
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
            {code.stage === "loading" && (
              <div className="flex items-center justify-center gap-2 py-4 text-slate-600 text-sm">
                <Loader2 size={18} className="animate-spin" /> খোঁজা হচ্ছে...
              </div>
            )}
            {code.stage === "code" && (
              <div className="text-center py-2">
                <p className="text-sm text-slate-500">আপনার কোড</p>
                <p className="text-4xl font-black tracking-[0.25em] font-mono mt-1">{code.code}</p>
                <CopyButton value={code.code} label="কোড কপি করুন" />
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
  return (
    <button
      onClick={() => { copyText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg"
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? "কপি হয়েছে" : label}
    </button>
  );
}
