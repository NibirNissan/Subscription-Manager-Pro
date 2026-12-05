import { useState, useEffect, useRef, useCallback } from "react";
import { useCurrency } from "@/contexts/currency-context";
import { CurrencyToggle } from "@/components/currency-toggle";
import { useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  Loader2, XCircle, Clock, Phone, ShoppingBag,
  Search, ShieldCheck, Sparkles, AlertCircle, Flame,
  MessageCircle, RefreshCw, Copy, Check, HelpCircle,
  X, LogOut, Eye, EyeOff, BookOpen,
  KeyRound, Tv, Timer, Info,
} from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { PortalChatWidget } from "@/components/portal-chat-widget";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

interface SubInfo {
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

interface OtpState {
  loading: boolean;
  code: string | null;
  error: string | null;
  secondsLeft: number;
  showInstructions: boolean;
}

interface KbEntry {
  id: string;
  topic: string;
  question: string;
  answer: string;
}

interface SellerInfo {
  username: string;
  businessName: string;
  displayName: string;
  phone: string;
  logoUrl?: string;
  publicBrandName?: string;
  brandSlug?: string;
  primaryCurrency?: string;
  secondaryCurrency?: string;
  exchangeRate?: number;
}

interface PriceItem {
  id: string;
  productName: string;
  price: number;
  details: string;
}

interface ShopProduct {
  id: string;
  productName: string;
  description: string;
  price: number;
  category: string;
}

interface ServiceBrand { label: string; bg: string; fg: string; ring: string; }

const SERVICE_MAP: Array<{ keys: string[]; brand: ServiceBrand }> = [
  { keys: ["netflix"], brand: { label: "N", bg: "#E50914", fg: "#fff", ring: "#E50914" } },
  { keys: ["spotify"], brand: { label: "♪", bg: "#1DB954", fg: "#fff", ring: "#1DB954" } },
  { keys: ["youtube", "yt premium", "youtube premium"], brand: { label: "▶", bg: "#FF0000", fg: "#fff", ring: "#FF0000" } },
  { keys: ["disney", "disney+", "hotstar"], brand: { label: "D+", bg: "#003DA5", fg: "#fff", ring: "#003DA5" } },
  { keys: ["amazon", "prime video", "prime"], brand: { label: "a", bg: "#00A8E0", fg: "#fff", ring: "#00A8E0" } },
  { keys: ["canva"], brand: { label: "C", bg: "#00C4CC", fg: "#fff", ring: "#00C4CC" } },
  { keys: ["chatgpt", "openai", "gpt"], brand: { label: "AI", bg: "#10A37F", fg: "#fff", ring: "#10A37F" } },
  { keys: ["grammarly"], brand: { label: "G", bg: "#15C39A", fg: "#fff", ring: "#15C39A" } },
  { keys: ["adobe", "photoshop", "illustrator", "premiere"], brand: { label: "Ai", bg: "#FF0000", fg: "#fff", ring: "#FF0000" } },
  { keys: ["figma"], brand: { label: "Fi", bg: "#F24E1E", fg: "#fff", ring: "#F24E1E" } },
  { keys: ["notion"], brand: { label: "N", bg: "#FFFFFF", fg: "#000", ring: "#d1d5db" } },
  { keys: ["github", "copilot"], brand: { label: "GH", bg: "#24292F", fg: "#fff", ring: "#4B5563" } },
  { keys: ["microsoft", "office", "ms365", "m365"], brand: { label: "MS", bg: "#D83B01", fg: "#fff", ring: "#D83B01" } },
  { keys: ["hbo", "max"], brand: { label: "HBO", bg: "#5822A9", fg: "#fff", ring: "#5822A9" } },
  { keys: ["hulu"], brand: { label: "Hu", bg: "#1CE783", fg: "#000", ring: "#1CE783" } },
  { keys: ["apple", "apple tv", "apple one"], brand: { label: "TV", bg: "#000000", fg: "#fff", ring: "#4B5563" } },
  { keys: ["google", "google one", "google drive"], brand: { label: "G", bg: "#4285F4", fg: "#fff", ring: "#4285F4" } },
  { keys: ["telegram", "tg premium"], brand: { label: "TG", bg: "#2CA5E0", fg: "#fff", ring: "#2CA5E0" } },
  { keys: ["nord", "nordvpn", "vpn"], brand: { label: "VPN", bg: "#4687FF", fg: "#fff", ring: "#4687FF" } },
  { keys: ["capcut"], brand: { label: "CC", bg: "#000000", fg: "#fff", ring: "#374151" } },
  { keys: ["envato", "elements"], brand: { label: "EE", bg: "#82B541", fg: "#fff", ring: "#82B541" } },
  { keys: ["duolingo"], brand: { label: "Du", bg: "#58CC02", fg: "#fff", ring: "#58CC02" } },
  { keys: ["coursera"], brand: { label: "Co", bg: "#0056D2", fg: "#fff", ring: "#0056D2" } },
  { keys: ["udemy"], brand: { label: "Ud", bg: "#A435F0", fg: "#fff", ring: "#A435F0" } },
  { keys: ["linkedin", "linkedin premium"], brand: { label: "in", bg: "#0077B5", fg: "#fff", ring: "#0077B5" } },
];

function getServiceBrand(name: string): ServiceBrand {
  const lower = name.toLowerCase();
  for (const { keys, brand } of SERVICE_MAP) {
    if (keys.some((k) => lower.includes(k))) return brand;
  }
  const colors = ["var(--color-indigo-500)","var(--color-violet-500)","#EC4899","#F59E0B","#10B981","#3B82F6","#EF4444","#14B8A6"];
  const idx = name.charCodeAt(0) % colors.length;
  return { label: name.charAt(0).toUpperCase(), bg: colors[idx], fg: "#fff", ring: colors[idx] };
}

function getDaysLeftBadge(days: number, isOneTime = false) {
  if (isOneTime)
    return <Badge className="bg-indigo-500/15 text-indigo-400 border-indigo-500/30 font-mono text-xs">Active</Badge>;
  if (days <= 0)
    return <Badge className="bg-red-500/15 text-red-400 border-red-500/30 font-mono text-xs">Expired {Math.abs(days)}d ago</Badge>;
  if (days <= 7)
    return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono text-xs">{days}d left</Badge>;
  return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono text-xs">{days}d left</Badge>;
}

function normalizePhone(phone: string): string {
  const clean = phone.replace(/\s+/g, "");
  if (clean.startsWith("+")) return clean.slice(1);
  const digits = clean.replace(/\D/g, "");
  if (digits.startsWith("01") && digits.length === 11) return "880" + digits.slice(1);
  if (digits.startsWith("880") && digits.length >= 13) {
    const inner = digits.slice(3);
    if (!inner.startsWith("1")) return inner;
  }
  if (digits.startsWith("880")) return digits;
  return digits;
}

export default function DynamicPortal() {
  const { symbol, formatPrice, setConfig } = useCurrency();
  const params = useParams<{ brandSlug?: string }>();
  // Fall back to "subspot" so the portal works at /portal (no slug in URL)
  const brandSlug = params.brandSlug || import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot";

  const [phone, setPhone] = useState(sessionStorage.getItem(`portal_phone_${brandSlug}`) || "");
  const [searching, setSearching] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [error, setError] = useState("");
  const [subscriptions, setSubscriptions] = useState<SubInfo[] | null>(null);
  const [sellerInfo, setSellerInfo] = useState<SellerInfo | null>(null);
  const [priceList, setPriceList] = useState<PriceItem[]>([]);
  const [shopProducts, setShopProducts] = useState<ShopProduct[]>([]);
  const [kbEntries, setKbEntries] = useState<KbEntry[]>([]);
  const [kbModal, setKbModal] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showPassFor, setShowPassFor] = useState<Set<number>>(new Set());
  const [mounted, setMounted] = useState(false);

  // Per-subscription OTP state keyed by index
  const [otpStates, setOtpStates] = useState<Record<number, OtpState>>({});
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Decrement countdown every second for any active OTP code
  useEffect(() => {
    countdownRef.current = setInterval(() => {
      setOtpStates(prev => {
        let changed = false;
        const next = { ...prev };
        for (const key of Object.keys(next)) {
          const s = next[Number(key)];
          if (s.code && s.secondsLeft > 0) {
            next[Number(key)] = { ...s, secondsLeft: s.secondsLeft - 1 };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
  }, []);

  // Step 1: show instructions panel
  const showOtpInstructions = useCallback((idx: number) => {
    setOtpStates(prev => ({
      ...prev,
      [idx]: { loading: false, code: null, error: null, secondsLeft: 0, showInstructions: true, ...(prev[idx] || {}) },
    }));
  }, []);

  // Step 2: actually fetch the OTP from the API
  const fetchOtp = useCallback(async (idx: number, sub: SubInfo, currentPhone: string) => {
    setOtpStates(prev => ({
      ...prev,
      [idx]: { ...(prev[idx] || { showInstructions: true }), loading: true, error: null },
    }));
    try {
      const res = await fetch(`${getApiBase()}/api/portal/${brandSlug}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: currentPhone, product: sub.product }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpStates(prev => ({
          ...prev,
          [idx]: { ...(prev[idx] || { showInstructions: true }), loading: false, error: data.error || "Failed to retrieve OTP." },
        }));
      } else {
        setOtpStates(prev => ({
          ...prev,
          [idx]: { showInstructions: true, loading: false, code: data.code, error: null, secondsLeft: 120 },
        }));
      }
    } catch {
      setOtpStates(prev => ({
        ...prev,
        [idx]: { ...(prev[idx] || { showInstructions: true }), loading: false, error: "Network error. Please try again." },
      }));
    }
  }, [brandSlug]);

  useEffect(() => {
    async function loadAll() {
      const [infoResult, priceResult, productResult, kbResult] = await Promise.allSettled([
        fetch(`${getApiBase()}/api/portal/${brandSlug}/info`),
        fetch(`${getApiBase()}/api/portal/${brandSlug}/pricelist`),
        fetch(`${getApiBase()}/api/portal/${brandSlug}/products`),
        fetch(`${getApiBase()}/api/portal/${brandSlug}/kb`),
      ]);
      try {
        if (infoResult.status === "fulfilled" && infoResult.value.ok) {
          const info = await infoResult.value.json();
          setSellerInfo(info);
          if (info.primaryCurrency && info.secondaryCurrency && info.exchangeRate) {
            setConfig({
              primary: info.primaryCurrency,
              secondary: info.secondaryCurrency,
              exchangeRate: info.exchangeRate,
            });
          }
        }
      } catch {}
      try {
        if (priceResult.status === "fulfilled" && priceResult.value.ok) {
          const p = await priceResult.value.json();
          setPriceList(Array.isArray(p) ? p : []);
        }
      } catch {}
      try {
        if (productResult.status === "fulfilled" && productResult.value.ok) {
          const pr = await productResult.value.json();
          setShopProducts(Array.isArray(pr) ? pr : []);
        }
      } catch {}
      try {
        if (kbResult.status === "fulfilled" && kbResult.value.ok) {
          const kb = await kbResult.value.json();
          setKbEntries(Array.isArray(kb) ? kb : []);
        }
      } catch {}
      setPageLoading(false);
      setTimeout(() => setMounted(true), 60);
    }
    loadAll();
  }, [brandSlug]);

  useEffect(() => {
    const faviconUrl = sellerInfo?.logoUrl || null;
    const selectors = [
      "link[rel~='icon']",
      "link[rel='apple-touch-icon']",
    ];
    const originals: { el: HTMLLinkElement; href: string }[] = [];

    if (faviconUrl) {
      selectors.forEach((sel) => {
        document.querySelectorAll<HTMLLinkElement>(sel).forEach((el) => {
          originals.push({ el, href: el.href });
          el.href = faviconUrl;
        });
      });
      const title = sellerInfo?.publicBrandName || sellerInfo?.businessName || sellerInfo?.displayName;
      if (title) document.title = title;
    }

    return () => {
      originals.forEach(({ el, href }) => { el.href = href; });
      document.title = "The Subspot Pro";
    };
  }, [sellerInfo]);

  async function checkStatus() {
    const trimmed = phone.replace(/\s+/g, "");
    if (!trimmed || trimmed.length < 6) { setError("Please enter a valid WhatsApp number."); return; }
    setError("");
    setSearching(true);
    try {
      const res = await fetch(`${getApiBase()}/api/portal/${brandSlug}/check-status?phone=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong."); return; }
      // This older portal keeps hiding cancelled subscriptions.
      const list = (data.subscriptions || []).filter((s: any) => !s.isCancelled);
      if (!data.found || list.length === 0) {
        setError("No subscription found for this number. Contact your seller.");
        setSubscriptions([]);
      } else {
        setSubscriptions(list);
        sessionStorage.setItem(`portal_phone_${brandSlug}`, trimmed);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  function copyField(key: string, value: string) {
    const fallback = () => {
      const el = document.createElement("textarea");
      el.value = value; document.body.appendChild(el); el.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(el);
    };
    (navigator.clipboard?.writeText(value) ?? Promise.reject()).catch(fallback).finally(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    });
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  function togglePassFor(idx: number) {
    setShowPassFor((prev) => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  }

  function handleLogout() {
    sessionStorage.removeItem(`portal_phone_${brandSlug}`);
    setSubscriptions(null);
    setPhone("");
    setError("");
  }

  const businessName = sellerInfo?.publicBrandName || sellerInfo?.businessName || sellerInfo?.displayName || "Subscription Portal";
  const logoUrl = sellerInfo?.logoUrl || "";
  const waNumber = sellerInfo?.phone ? normalizePhone(sellerInfo.phone) : "";

  function buildRenewUrl(sub: SubInfo): string {
    const lines = [
      `Hello ${businessName}, I want to renew my subscription.`,
      "",
      "Details:",
      `- Product: ${sub.product}`,
      sub.profileName ? `- Profile: ${sub.profileName}` : null,
      sub.gmail ? `- Account/Gmail: ${sub.gmail}` : null,
      sub.deviceName ? `- Device: ${sub.deviceName}` : null,
      "",
      "Please provide payment instructions.",
    ].filter(Boolean).join("\n");
    return waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(lines)}` : "#";
  }

  function buildOrderUrl(productName: string, price: number): string {
    const msg = `Hello ${businessName}, I want to order ${productName} for ${formatPrice(price)}.`;
    return waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}` : "#";
  }

  if (pageLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-indigo-400" />
      </div>
    );
  }

  if (!sellerInfo) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <Card className="border-slate-800 max-w-sm w-full">
          <CardContent className="p-10 text-center">
            <XCircle size={36} className="mx-auto text-red-500 mb-3" />
            <p className="text-white font-semibold">Portal Not Found</p>
            <p className="text-slate-500 text-sm mt-1">This vendor portal does not exist.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/8 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-violet-600/6 rounded-full blur-3xl" />
        <div className="absolute top-2/3 left-1/5 w-64 h-64 bg-emerald-600/4 rounded-full blur-3xl" />
      </div>

      {/* Sticky Header */}
      <header className="relative z-10 border-b border-slate-800/60 bg-slate-900/80 backdrop-blur-xl sticky top-0">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={businessName}
                className="w-8 h-8 rounded-lg object-contain shrink-0"
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
              />
            ) : (
              <img src={logoImg} alt={businessName} className="w-8 h-8 rounded-lg object-contain shrink-0" />
            )}
            <span className="font-bold text-white tracking-tight truncate max-w-[140px] sm:max-w-xs text-sm">{businessName}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CurrencyToggle compact />
            <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 text-xs font-semibold">
              <ShieldCheck size={11} />
              Client Portal
            </span>
            <span className="flex sm:hidden items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 text-[11px] font-semibold">
              <ShieldCheck size={10} />
              Portal
            </span>
            {subscriptions && subscriptions.length > 0 && (
              <button
                onClick={handleLogout}
                title="Sign out"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-800 hover:bg-red-500/15 border border-slate-700 hover:border-red-500/40 text-slate-400 hover:text-red-400 text-xs font-medium transition-all duration-200"
              >
                <LogOut size={12} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Single scrollable page */}
      <main
        className="relative z-10 max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-10 transition-all duration-700 ease-out"
        style={{
          opacity: mounted ? 1 : 0,
          transform: mounted ? "translateY(0)" : "translateY(20px)",
        }}
      >

        {/* ── Welcome + Check Status ── */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
              <ShieldCheck size={20} className="text-indigo-400" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white">
                {subscriptions && subscriptions.length > 0
                  ? `Welcome, ${subscriptions[0].customerName}`
                  : `Welcome to ${businessName}`}
              </h1>
              <p className="text-slate-500 text-xs sm:text-sm">Your subscription portal</p>
            </div>
          </div>

          {/* Phone lookup card */}
          <Card className="bg-slate-900/60 border-slate-800">
            <CardContent className="p-4 space-y-3">
              <label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Phone size={13} className="text-indigo-400" /> Your WhatsApp Number
              </label>
              <div className="flex gap-2">
                <Input
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && checkStatus()}
                  placeholder="e.g. 01712345678"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 flex-1"
                />
                <Button
                  onClick={checkStatus}
                  disabled={searching}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-4"
                >
                  {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                </Button>
              </div>
              {error && (
                <div className="flex items-center gap-2 text-red-400 text-xs">
                  <AlertCircle size={12} /> {error}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── My Subscriptions ── */}
        {subscriptions && subscriptions.length > 0 && (
          <div className="space-y-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold px-1">
              My Active Subscriptions ({subscriptions.length})
            </p>
            {subscriptions.map((sub, i) => {
              const brand = getServiceBrand(sub.product);
              const totalDays = Math.max(1, Math.ceil((new Date(sub.expiryDate).getTime() - new Date(sub.startDate).getTime()) / 86400000));
              const pct = sub.isExpired ? 0 : Math.max(0, Math.min(100, Math.round((sub.daysLeft / totalDays) * 100)));
              const hasCredentials = sub.gmail || sub.accountPassword || sub.pin;
              const isPassShown = showPassFor.has(i);
              const kbAvailable = kbEntries.length > 0;
              return (
                <div
                  key={i}
                  className="rounded-2xl overflow-hidden"
                  style={{
                    background: "rgba(12, 18, 38, 0.55)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                    borderWidth: 1,
                    borderStyle: "solid",
                    borderColor: sub.isOneTime ? "color-mix(in oklab, var(--color-indigo-500) 40%, transparent)" : sub.isExpired ? "rgba(239,68,68,0.45)" : "rgba(16,185,129,0.35)",
                    boxShadow: sub.isOneTime
                      ? "0 0 28px -4px color-mix(in oklab, var(--color-indigo-500) 30%, transparent), inset 0 0 80px -30px color-mix(in oklab, var(--color-indigo-500) 7%, transparent)"
                      : sub.isExpired
                      ? "0 0 28px -4px rgba(239,68,68,0.4), inset 0 0 80px -30px rgba(239,68,68,0.07)"
                      : "0 0 28px -4px rgba(16,185,129,0.4), inset 0 0 80px -30px rgba(16,185,129,0.07)",
                  }}
                >
                  {/* top accent line */}
                  <div className="h-[2px] w-full" style={{ background: sub.isExpired ? "linear-gradient(90deg,#ef444400,#ef4444,#ef444400)" : "linear-gradient(90deg,#10b98100,#10b981,var(--color-indigo-500),#10b98100)" }} />

                  <div className="p-4 sm:p-5">
                    {/* Header row */}
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-xs font-black shrink-0"
                          style={{
                            background: brand.bg,
                            color: brand.fg,
                            boxShadow: `0 0 18px 0 ${brand.ring}55`,
                            border: `1px solid ${brand.ring}44`,
                            letterSpacing: "-0.02em",
                          }}
                        >
                          {brand.label}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-white text-sm leading-tight truncate">{sub.product}</p>
                          {sub.profileName && (
                            <p className="text-slate-400 text-xs truncate mt-0.5">{sub.profileName}</p>
                          )}
                          {sub.deviceName && (
                            <p className="text-slate-500 text-[10px] truncate mt-0.5">📱 {sub.deviceName}</p>
                          )}
                        </div>
                      </div>
                      {getDaysLeftBadge(sub.daysLeft, sub.isOneTime)}
                    </div>

                    {/* Credentials */}
                    {hasCredentials && (
                      <div className="mb-4 rounded-xl bg-slate-900/60 border border-slate-700/50 divide-y divide-slate-800/60 overflow-hidden">
                        {sub.gmail && (
                          <div className="flex items-center justify-between px-3 py-2 gap-2">
                            <div className="min-w-0">
                              <p className="text-[9px] uppercase tracking-widest text-slate-500 font-semibold mb-0.5">Account / Email</p>
                              <p className="text-slate-200 text-xs font-mono truncate">{sub.gmail}</p>
                            </div>
                            <button
                              onClick={() => copyField(`${i}-gmail`, sub.gmail)}
                              className="shrink-0 p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-500/20 border border-slate-700 hover:border-indigo-500/40 text-slate-400 hover:text-indigo-400 transition-all duration-150"
                              title="Copy email"
                            >
                              {copiedKey === `${i}-gmail` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            </button>
                          </div>
                        )}
                        {sub.accountPassword && (
                          <div className="flex items-center justify-between px-3 py-2 gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[9px] uppercase tracking-widest text-slate-500 font-semibold mb-0.5">Password</p>
                              <p className="text-slate-200 text-xs font-mono truncate">
                                {isPassShown ? sub.accountPassword : "•".repeat(Math.min(sub.accountPassword.length, 12))}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => togglePassFor(i)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 hover:text-slate-200 transition-all duration-150"
                                title={isPassShown ? "Hide" : "Show"}
                              >
                                {isPassShown ? <EyeOff size={12} /> : <Eye size={12} />}
                              </button>
                              <button
                                onClick={() => copyField(`${i}-pass`, sub.accountPassword)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-500/20 border border-slate-700 hover:border-indigo-500/40 text-slate-400 hover:text-indigo-400 transition-all duration-150"
                                title="Copy password"
                              >
                                {copiedKey === `${i}-pass` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                              </button>
                            </div>
                          </div>
                        )}
                        {sub.pin && (
                          <div className="flex items-center justify-between px-3 py-2 gap-2">
                            <div className="min-w-0">
                              <p className="text-[9px] uppercase tracking-widest text-slate-500 font-semibold mb-0.5">PIN</p>
                              <p className="text-slate-200 text-xs font-mono tracking-widest">{sub.pin}</p>
                            </div>
                            <button
                              onClick={() => copyField(`${i}-pin`, sub.pin)}
                              className="shrink-0 p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-500/20 border border-slate-700 hover:border-indigo-500/40 text-slate-400 hover:text-indigo-400 transition-all duration-150"
                              title="Copy PIN"
                            >
                              {copiedKey === `${i}-pin` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Dates — hidden for one-time/lifetime subs */}
                    {!sub.isOneTime && (
                      <>
                        <div className="grid grid-cols-2 gap-3 mb-3">
                          <div>
                            <p className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Start Date</p>
                            <p className="text-xs text-slate-300 font-medium">{format(new Date(sub.startDate), "MMM d, yyyy")}</p>
                          </div>
                          <div>
                            <p className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Expiry Date</p>
                            <p className={`text-xs font-bold ${sub.isExpired ? "text-red-400" : "text-white"}`}>
                              {format(new Date(sub.expiryDate), "MMM d, yyyy")}
                            </p>
                          </div>
                        </div>

                        {/* Progress bar */}
                        <div className="mb-4">
                          <div className="flex justify-between items-center mb-1.5">
                            <div className="flex items-center gap-1.5">
                              {sub.daysLeft > 0 ? (
                                <><Clock size={10} className="text-emerald-400" /><span className="text-emerald-400 text-[11px] font-semibold">{sub.daysLeft}d remaining</span></>
                              ) : (
                                <><AlertCircle size={10} className="text-red-400" /><span className="text-red-400 text-[11px] font-semibold">Expired</span></>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono">{pct}%</span>
                          </div>
                          <div className="h-1.5 bg-slate-800/80 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-1000"
                              style={{
                                width: `${Math.max(pct > 0 ? 2 : 0, pct)}%`,
                                background: sub.isExpired
                                  ? "#ef4444"
                                  : pct <= 20
                                  ? "linear-gradient(90deg,#f59e0b,#ef4444)"
                                  : "linear-gradient(90deg,#10b981,var(--color-indigo-500))",
                              }}
                            />
                          </div>
                        </div>
                      </>
                    )}
                    {sub.isOneTime && (
                      <div className="mb-4 py-2 px-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25">
                        <div className="flex items-center gap-1.5">
                          <Check size={12} className="text-indigo-400" />
                          <span className="text-indigo-300 text-xs font-semibold">Lifetime / One-Time Subscription</span>
                        </div>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2 pt-3 border-t border-slate-800/50">
                      <a href={buildRenewUrl(sub)} target="_blank" rel="noopener noreferrer" className="flex-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className={`w-full gap-2 font-semibold text-xs transition-all duration-200 ${
                            sub.isExpired
                              ? "border-red-500/40 text-red-400 hover:bg-red-500/10 hover:border-red-400/60"
                              : "border-amber-500/35 text-amber-400 hover:bg-amber-500/10 hover:border-amber-400/55"
                          }`}
                        >
                          <RefreshCw size={12} />
                          {sub.isExpired ? "Renew Subscription" : "Renew Now"}
                        </Button>
                      </a>
                      {kbAvailable && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setKbModal(sub.product)}
                          className="gap-1.5 border-slate-700 text-slate-400 hover:bg-indigo-500/10 hover:border-indigo-500/40 hover:text-indigo-300 text-xs font-medium transition-all duration-200 px-3"
                        >
                          <HelpCircle size={12} />
                          How to use?
                        </Button>
                      )}
                    </div>

                    {/* ── Household OTP — Netflix only, active, not cancelled ── */}
                    {sub.product.toLowerCase().includes("netflix") && !sub.isExpired && !sub.isCancelled && (() => {
                      const otp = otpStates[i];
                      const currentPhone = phone.replace(/\s+/g, "");
                      return (
                        <div className="mt-3 pt-3 border-t border-slate-800/50 space-y-2">
                          {sub.isTvDevice ? (
                            <div className="flex items-start gap-2 rounded-lg bg-amber-500/8 border border-amber-500/20 px-3 py-2.5">
                              <Tv size={13} className="text-amber-400 shrink-0 mt-0.5" />
                              <p className="text-amber-300 text-[11px] leading-relaxed">
                                For TV Household issues, please contact Admin manually.
                              </p>
                            </div>
                          ) : (
                            <>
                              {/* Step-by-step instructions — visible after first click */}
                              {otp?.showInstructions && (
                                <div className="rounded-lg bg-indigo-500/8 border border-indigo-500/20 px-3 py-2.5 space-y-1.5">
                                  <p className="text-indigo-300 text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                                    <Info size={10} /> How to get your code
                                  </p>
                                  <ol className="text-slate-400 text-[11px] leading-relaxed space-y-1 list-none">
                                    <li><span className="text-indigo-400 font-bold">Step 1:</span> Open Netflix → tap <span className="text-white font-medium">"I'm Traveling"</span> or <span className="text-white font-medium">"Watch Temporarily"</span></li>
                                    <li><span className="text-indigo-400 font-bold">Step 2:</span> Choose <span className="text-white font-medium">"Send Email"</span> to receive your code</li>
                                    <li><span className="text-indigo-400 font-bold">Step 3:</span> Wait ~30 seconds, then tap <span className="text-white font-medium">"Fetch Code"</span> below</li>
                                  </ol>
                                </div>
                              )}

                              {/* OTP code display with countdown */}
                              {otp?.code && (
                                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-center justify-between gap-3">
                                  <div>
                                    <p className="text-[9px] uppercase tracking-widest text-emerald-600 font-semibold mb-0.5">Your Code</p>
                                    <p className="text-3xl font-black font-mono tracking-[0.2em] text-emerald-400 leading-none">{otp.code}</p>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="flex items-center gap-1 justify-end">
                                      <Timer size={11} className={otp.secondsLeft <= 30 ? "text-red-400" : "text-slate-500"} />
                                      <span className={`text-xs font-mono font-bold ${otp.secondsLeft <= 30 ? "text-red-400" : "text-slate-400"}`}>
                                        {otp.secondsLeft > 0
                                          ? `${Math.floor(otp.secondsLeft / 60)}:${String(otp.secondsLeft % 60).padStart(2, "0")}`
                                          : "Expired"}
                                      </span>
                                    </div>
                                    <p className="text-[9px] text-slate-600 mt-0.5">expires in</p>
                                  </div>
                                </div>
                              )}

                              {/* Error message */}
                              {otp?.error && (
                                <div className="rounded-lg bg-red-500/8 border border-red-500/20 px-3 py-2 flex items-start gap-2">
                                  <AlertCircle size={12} className="text-red-400 shrink-0 mt-0.5" />
                                  <p className="text-red-300 text-[11px] leading-relaxed">{otp.error}</p>
                                </div>
                              )}

                              {/* Action button */}
                              {!otp?.showInstructions ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="w-full gap-2 border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-400/55 text-xs font-semibold transition-all"
                                  onClick={() => showOtpInstructions(i)}
                                >
                                  <KeyRound size={13} />
                                  Get Household OTP
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="w-full gap-2 border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-400/55 text-xs font-semibold transition-all disabled:opacity-50"
                                  onClick={() => fetchOtp(i, sub, currentPhone)}
                                  disabled={otp?.loading}
                                >
                                  {otp?.loading
                                    ? <><Loader2 size={13} className="animate-spin" /> Checking inbox…</>
                                    : otp?.code
                                    ? <><RefreshCw size={13} /> Refresh Code</>
                                    : <><KeyRound size={13} /> Fetch Code</>}
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {subscriptions && subscriptions.length === 0 && !error && (
          <Card className="border-slate-800">
            <CardContent className="p-10 text-center">
              <AlertCircle size={32} className="mx-auto text-slate-600 mb-3" />
              <p className="text-slate-400">No active subscriptions found.</p>
              <p className="text-slate-600 text-xs mt-1">Contact your seller if you believe this is an error.</p>
            </CardContent>
          </Card>
        )}

        {/* ── Our Services & Pricing ── */}
        {priceList.length > 0 && (
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                <Sparkles size={16} className="text-indigo-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white leading-tight">Our Services &amp; Pricing</h2>
                <p className="text-slate-500 text-xs">Standard subscription rates — order directly via WhatsApp</p>
              </div>
            </div>
            <p className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold px-0.5 mb-3 mt-2">
              Regular Plans
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {priceList.map((item) => {
                const brand = getServiceBrand(item.productName);
                return (
                  <div
                    key={item.id}
                    className="relative rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition-colors hover:border-slate-700 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0"
                          style={{
                            background: brand.bg,
                            color: brand.fg,
                            boxShadow: `0 0 10px 0 ${brand.ring}44`,
                            border: `1px solid ${brand.ring}33`,
                          }}
                        >
                          {brand.label}
                        </div>
                        <h3 className="font-semibold text-slate-200 text-sm truncate">{item.productName}</h3>
                      </div>
                      <span className="text-lg font-bold text-white font-mono shrink-0">
                        <span className="text-slate-300">{formatPrice(item.price)}</span>
                      </span>
                    </div>
                    {item.details && (
                      <p className="text-slate-600 text-xs leading-relaxed pl-[42px]">{item.details}</p>
                    )}
                    {waNumber && (
                      <a href={buildOrderUrl(item.productName, item.price)} target="_blank" rel="noopener noreferrer">
                        <Button
                          className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white border-0 font-semibold transition-all duration-200 shadow-md shadow-emerald-900/50"
                          size="sm"
                        >
                          <MessageCircle size={13} />
                          Order via WhatsApp
                        </Button>
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Divider ── */}
        {priceList.length > 0 && shopProducts.length > 0 && (
          <div className="relative flex items-center gap-4 py-2">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
            <span className="text-[10px] uppercase tracking-widest text-slate-600 font-semibold shrink-0">
              Special Deals Below
            </span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
          </div>
        )}

        {/* ── Available Offers ── */}
        {shopProducts.length > 0 && (
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/20 to-emerald-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                <Flame size={16} className="text-orange-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white leading-tight">Available Offers</h2>
                <p className="text-slate-500 text-xs">Exclusive deals — order directly via WhatsApp</p>
              </div>
            </div>
            <p className="text-[10px] uppercase tracking-wider text-emerald-600/80 font-semibold px-0.5 mb-3 mt-2">
              Limited Time Offers
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {shopProducts.map((product, idx) => {
                const isHot = idx % 2 === 0;
                const dealLabel = isHot ? "🔥 Hot Deal" : "⚡ Limited Time";
                const dealClass = isHot
                  ? "bg-orange-500/15 text-orange-400 border-orange-500/30"
                  : "bg-violet-500/15 text-violet-400 border-violet-500/30";

                return (
                  <div
                    key={product.id}
                    className="relative rounded-2xl overflow-hidden transition-all duration-300"
                    style={{
                      border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)",
                      boxShadow: "0 0 18px -4px color-mix(in oklab, var(--color-indigo-500) 12%, transparent)",
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.boxShadow = "0 0 28px -4px color-mix(in oklab, var(--color-indigo-500) 35%, transparent), 0 0 14px -6px rgba(16,185,129,0.2)";
                      (e.currentTarget as HTMLElement).style.borderColor = "color-mix(in oklab, var(--color-indigo-500) 55%, transparent)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.boxShadow = "0 0 18px -4px color-mix(in oklab, var(--color-indigo-500) 12%, transparent)";
                      (e.currentTarget as HTMLElement).style.borderColor = "color-mix(in oklab, var(--color-indigo-500) 25%, transparent)";
                    }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/80 via-slate-900/90 to-emerald-950/60 pointer-events-none" />
                    <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 via-emerald-400 to-violet-500 opacity-70" />
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

                    <div className="relative p-5">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <Badge className="bg-slate-800/80 text-slate-400 border-slate-700 text-[10px] px-2">
                          {product.category}
                        </Badge>
                        <Badge className={`text-[10px] px-2 font-semibold border ${dealClass}`}>
                          {dealLabel}
                        </Badge>
                      </div>

                      <div className="flex items-start justify-between gap-3 mb-2">
                        <h3 className="font-bold text-white text-sm leading-snug flex-1">{product.productName}</h3>
                        <div className="text-right shrink-0">
                          <p className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold leading-none mb-0.5">price</p>
                          <p className="text-xl font-bold font-mono leading-none">
                            <span className="text-white">{formatPrice(product.price)}</span>
                          </p>
                        </div>
                      </div>

                      {product.description && (
                        <p className="text-slate-500 text-xs leading-relaxed mb-4 line-clamp-2">{product.description}</p>
                      )}

                      {waNumber ? (
                        <a href={buildOrderUrl(product.productName, product.price)} target="_blank" rel="noopener noreferrer">
                          <Button
                            className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white border-0 font-semibold transition-all duration-200 shadow-md shadow-emerald-900/50 hover:shadow-lg hover:shadow-emerald-700/40"
                            size="sm"
                          >
                            <MessageCircle size={14} />
                            Order via WhatsApp
                          </Button>
                        </a>
                      ) : (
                        <Button className="w-full gap-2 bg-slate-700 text-slate-400 border-0 font-semibold cursor-not-allowed" size="sm" disabled>
                          <ShoppingBag size={14} />
                          Contact Seller to Order
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer */}
        <p className="text-center text-[10px] text-slate-600 pt-2">
          &copy; {new Date().getFullYear()} {businessName} | Powered by {businessName}
        </p>
      </main>

      {/* ── Knowledge Base Modal ── */}
      {kbModal && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setKbModal(null)}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

          {/* Panel */}
          <div
            className="relative w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col max-h-[85vh]"
            style={{
              background: "rgba(13, 18, 36, 0.97)",
              border: "1px solid color-mix(in oklab, var(--color-indigo-500) 30%, transparent)",
              boxShadow: "0 0 60px -8px color-mix(in oklab, var(--color-indigo-500) 35%, transparent)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Handle bar (mobile) */}
            <div className="flex justify-center pt-3 pb-1 sm:hidden">
              <div className="w-10 h-1 rounded-full bg-slate-700" />
            </div>

            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
                  <BookOpen size={15} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-white font-semibold text-sm">How to use?</p>
                  <p className="text-slate-500 text-[11px]">Troubleshooting guide for {kbModal}</p>
                </div>
              </div>
              <button
                onClick={() => setKbModal(null)}
                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-500 hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal body */}
            <div className="overflow-y-auto flex-1 p-5 space-y-4">
              {(() => {
                const matches = kbEntries.filter((e) => {
                  const prod = (kbModal || "").toLowerCase();
                  return e.topic.toLowerCase().includes(prod) || prod.includes(e.topic.toLowerCase().replace(/\s/g, "").slice(0, 4));
                });
                const entries = matches.length > 0 ? matches : kbEntries;
                if (entries.length === 0) {
                  return (
                    <div className="text-center py-10">
                      <HelpCircle size={32} className="mx-auto text-slate-700 mb-3" />
                      <p className="text-slate-500 text-sm">No troubleshooting guides available yet.</p>
                      <p className="text-slate-600 text-xs mt-1">Contact your seller directly for support.</p>
                    </div>
                  );
                }
                return entries.map((entry) => (
                  <div key={entry.id} className="rounded-xl border border-slate-800/80 overflow-hidden">
                    <div className="bg-slate-800/40 px-4 py-2.5">
                      <p className="text-indigo-300 text-xs font-semibold uppercase tracking-wider">{entry.topic}</p>
                      <p className="text-white text-sm font-medium mt-0.5">{entry.question}</p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-slate-400 text-sm leading-relaxed whitespace-pre-line">{entry.answer}</p>
                    </div>
                  </div>
                ));
              })()}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-slate-800/60">
              {waNumber && (
                <a
                  href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${businessName}, I need help with my ${kbModal} subscription.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm">
                    <MessageCircle size={14} />
                    Still need help? Chat on WhatsApp
                  </Button>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating WhatsApp Button — bottom on mobile, side-by-side on desktop */}
      {waNumber && (
        <a
          href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${businessName}, I need help with my subscription.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          title={`Chat with ${businessName} on WhatsApp`}
          className="fixed bottom-6 right-4 sm:right-24 z-50 w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-transform duration-200 hover:scale-110 active:scale-95"
          style={{ background: "#25D366", boxShadow: "0 4px 24px 0 rgba(37,211,102,0.45)" }}
        >
          <svg viewBox="0 0 32 32" width="30" height="30" fill="white" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 2C8.268 2 2 8.268 2 16c0 2.478.677 4.797 1.854 6.785L2 30l7.405-1.824A13.94 13.94 0 0 0 16 30c7.732 0 14-6.268 14-14S23.732 2 16 2zm0 25.6a11.54 11.54 0 0 1-5.88-1.607l-.42-.25-4.394 1.082 1.115-4.28-.273-.44A11.558 11.558 0 0 1 4.4 16C4.4 9.593 9.593 4.4 16 4.4S27.6 9.593 27.6 16 22.407 27.6 16 27.6zm6.34-8.62c-.347-.174-2.055-1.014-2.374-1.13-.319-.115-.551-.174-.783.174-.232.347-.899 1.13-1.102 1.362-.203.231-.405.26-.752.086-.347-.174-1.465-.54-2.79-1.72-1.031-.918-1.727-2.051-1.93-2.398-.202-.347-.021-.535.152-.707.156-.156.347-.405.52-.608.174-.202.232-.347.347-.579.116-.232.058-.434-.029-.608-.087-.174-.783-1.89-1.073-2.587-.282-.678-.57-.587-.783-.597l-.666-.012a1.277 1.277 0 0 0-.926.434c-.318.347-1.217 1.189-1.217 2.9 0 1.71 1.246 3.362 1.42 3.594.174.231 2.453 3.745 5.944 5.252.831.359 1.48.573 1.986.733.834.265 1.594.228 2.194.138.669-.1 2.055-.84 2.345-1.652.29-.812.29-1.508.203-1.652-.086-.145-.318-.232-.666-.405z" />
          </svg>
        </a>
      )}

      {/* AI Support Chat Widget */}
      <PortalChatWidget
        sellerUsername={brandSlug}
        sellerBusinessName={businessName}
        customerPhone={sessionStorage.getItem(`portal_phone_${brandSlug}`) || ""}
      />
    </div>
  );
}
