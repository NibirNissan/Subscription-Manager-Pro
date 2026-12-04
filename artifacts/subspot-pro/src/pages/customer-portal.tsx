import { useState, useEffect, useRef, useCallback } from "react";
import { useCurrency } from "@/contexts/currency-context";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import {
  LogOut, ShieldCheck, Tag, Sparkles, AlertCircle,
  Clock, Loader2, ShoppingBag, MessageCircle, Zap, Flame, RefreshCw,
  KeyRound, Tv, Timer, Info,
} from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { PWAInstallBanner } from "@/components/pwa-install-banner";

interface SubResult {
  subscriptionId: string;
  product: string;
  profileName: string;
  customerName: string;
  gmail: string;
  deviceName: string;
  isTvDevice: boolean;
  isCancelled: boolean;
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

const WHATSAPP_NUMBER = "8801334241515";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function buildWhatsAppUrl(productName: string, price: number): string {
  const msg = `Hello Bhai, I am interested in buying ${productName} for ${price} BDT. Please guide me with the payment.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function buildRenewUrl(sub: SubResult): string {
  const lines = [
    "Hello Bhai, I want to renew my subscription.",
    "",
    "Details:",
    `- Product: ${sub.product}`,
    sub.profileName ? `- Profile: ${sub.profileName}` : null,
    sub.gmail ? `- Account/Gmail: ${sub.gmail}` : null,
    sub.deviceName ? `- Device: ${sub.deviceName}` : null,
    "",
    "Please provide payment instructions.",
  ].filter((l) => l !== null).join("\n");
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines)}`;
}

interface ServiceBrand {
  label: string;
  bg: string;
  fg: string;
  ring: string;
}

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

function getServiceBrand(productName: string): ServiceBrand {
  const lower = productName.toLowerCase();
  for (const { keys, brand } of SERVICE_MAP) {
    if (keys.some((k) => lower.includes(k))) return brand;
  }
  const colors = ["var(--color-indigo-500)","var(--color-violet-500)","#EC4899","#F59E0B","#10B981","#3B82F6","#EF4444","#14B8A6"];
  const idx = productName.charCodeAt(0) % colors.length;
  return { label: productName.charAt(0).toUpperCase(), bg: colors[idx], fg: "#fff", ring: colors[idx] };
}

const AVATAR_COLORS = [
  "var(--color-indigo-500)","var(--color-violet-500)","#EC4899","#F59E0B","#10B981","#3B82F6","#0EA5E9","#14B8A6",
];

function avatarColor(name: string): string {
  if (!name) return AVATAR_COLORS[0];
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

export default function CustomerPortal() {
  const { symbol, formatPrice } = useCurrency();
  const [, setLocation] = useLocation();
  const [subscriptions, setSubscriptions] = useState<SubResult[]>([]);
  const [priceList, setPriceList] = useState<PriceItem[]>([]);
  const [shopProducts, setShopProducts] = useState<ShopProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [customerName, setCustomerName] = useState("");

  const phone = sessionStorage.getItem("customer_phone");
  const storedName = sessionStorage.getItem("customer_name");

  // Per-subscription OTP state, keyed by index
  const [otpStates, setOtpStates] = useState<Record<number, OtpState>>({});
  const countdownRef = useRef<NodeJS.Timeout | null>(null);

  // Countdown tick: decrement secondsLeft for any active OTP code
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

  const requestOtp = useCallback(async (idx: number, sub: SubResult) => {
    if (!phone) return;
    // Toggle instructions visible before first fetch
    setOtpStates(prev => ({
      ...prev,
      [idx]: { loading: false, code: null, error: null, secondsLeft: 0, showInstructions: true, ...prev[idx] },
    }));
  }, [phone]);

  const fetchOtp = useCallback(async (idx: number, sub: SubResult) => {
    if (!phone) return;
    setOtpStates(prev => ({ ...prev, [idx]: { ...(prev[idx] || { showInstructions: true }), loading: true, error: null } }));
    try {
      const res = await fetch(`${getApiBase()}/api/subscriptions/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, product: sub.product }),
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
  }, [phone]);

  useEffect(() => {
    if (!phone) {
      setLocation("/login");
      return;
    }
    setCustomerName(storedName || "");

    const base = getApiBase();

    Promise.all([
      fetch(`${base}/api/subscriptions/check-status?phone=${encodeURIComponent(phone)}`).then(r => r.json()),
      fetch(`${base}/api/pricelist`).then(r => r.json()),
      fetch(`${base}/api/products`).then(r => r.json()),
    ])
      .then(([subData, priceData, productData]) => {
        if (subData.found) setSubscriptions(subData.subscriptions || []);
        setPriceList(Array.isArray(priceData) ? priceData : []);
        setShopProducts(Array.isArray(productData) ? productData : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [phone]);

  const handleExit = () => {
    sessionStorage.removeItem("customer_phone");
    sessionStorage.removeItem("customer_name");
    setLocation("/login");
  };

  const getDaysLeftBadge = (days: number) => {
    if (days <= 0)
      return <Badge className="bg-red-500/15 text-red-400 border-red-500/30 font-mono text-xs">Expired {Math.abs(days)}d ago</Badge>;
    if (days <= 7)
      return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono text-xs">{days}d left</Badge>;
    return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono text-xs">{days}d left</Badge>;
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/8 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-violet-600/6 rounded-full blur-3xl" />
        <div className="absolute top-2/3 left-1/5 w-64 h-64 bg-emerald-600/4 rounded-full blur-3xl" />
      </div>

      {/* Top bar */}
      <header className="relative z-10 border-b border-slate-800/50 bg-slate-900/70 backdrop-blur-md sticky top-0">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src={logoImg} alt="The Subspot Pro" className="w-8 h-8 rounded-lg object-contain" />
            <span className="font-bold text-white tracking-tight hidden sm:inline">The Subspot Pro</span>
          </div>
          <div className="flex items-center gap-3">
            {customerName && (
              <div className="flex items-center gap-2">
                {/* Profile avatar */}
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ring-2 ring-offset-1 ring-offset-slate-900"
                  style={{
                    background: `linear-gradient(135deg, ${avatarColor(customerName)}, ${avatarColor(customerName)}99)`,
                    ringColor: avatarColor(customerName),
                    boxShadow: `0 0 10px 0 ${avatarColor(customerName)}55`,
                  }}
                >
                  <span style={{ color: "#fff" }}>{customerName.charAt(0).toUpperCase()}</span>
                </div>
                <span className="text-slate-400 text-sm hidden sm:inline">
                  Hi, <span className="text-white font-medium">{customerName}</span>
                </span>
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/5"
              onClick={handleExit}
            >
              <LogOut size={14} /> Exit
            </Button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-10">

        {/* Welcome */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              {customerName ? `Welcome, ${customerName}` : "My Subscriptions"}
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm">Your subscription portal</p>
          </div>
        </div>

        {/* Subscriptions */}
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 size={28} className="animate-spin text-indigo-400" />
          </div>
        ) : subscriptions.length === 0 ? (
          <Card className="border-slate-800">
            <CardContent className="p-10 text-center">
              <AlertCircle size={32} className="mx-auto text-slate-600 mb-3" />
              <p className="text-slate-400">No active subscriptions found.</p>
              <p className="text-slate-600 text-xs mt-1">Contact support if you believe this is an error.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold px-1">
              My Active Subscriptions ({subscriptions.length})
            </p>
            {subscriptions.map((sub, i) => (
              <Card
                key={i}
                className={`border-slate-800 transition-colors ${sub.isExpired ? "border-red-500/40 bg-red-500/5" : "border-indigo-500/25 bg-indigo-500/5"}`}
              >
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Service brand icon */}
                      {(() => {
                        const brand = getServiceBrand(sub.product);
                        return (
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-black shrink-0 shadow-md"
                            style={{
                              background: brand.bg,
                              color: brand.fg,
                              boxShadow: `0 0 14px 0 ${brand.ring}55`,
                              border: `1px solid ${brand.ring}44`,
                              letterSpacing: "-0.02em",
                            }}
                          >
                            {brand.label}
                          </div>
                        );
                      })()}
                      <div className="min-w-0">
                        <p className="font-semibold text-white text-sm leading-tight truncate">{sub.product}</p>
                        {sub.profileName && (
                          <p className="text-slate-400 text-xs truncate mt-0.5">{sub.profileName}</p>
                        )}
                      </div>
                    </div>
                    {getDaysLeftBadge(sub.daysLeft)}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Start Date</p>
                      <p className="text-sm text-slate-300">{format(new Date(sub.startDate), "MMM d, yyyy")}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Expiry Date</p>
                      <p className={`text-sm font-semibold ${sub.isExpired ? "text-red-400" : "text-white"}`}>
                        {format(new Date(sub.expiryDate), "MMM d, yyyy")}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Status</p>
                      <div className="flex items-center gap-1.5">
                        {sub.daysLeft > 0 ? (
                          <>
                            <Clock size={12} className="text-emerald-400" />
                            <span className="text-emerald-400 text-sm font-medium">{sub.daysLeft}d remaining</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle size={12} className="text-red-400" />
                            <span className="text-red-400 text-sm font-medium">Expired</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Renew button */}
                  <div className="pt-3 border-t border-slate-800/60">
                    <a
                      href={buildRenewUrl(sub)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        className={`w-full gap-2 font-semibold text-xs transition-all duration-200 ${
                          sub.isExpired
                            ? "border-red-500/40 text-red-400 hover:bg-red-500/10 hover:border-red-400/60"
                            : "border-amber-500/35 text-amber-400 hover:bg-amber-500/10 hover:border-amber-400/55"
                        }`}
                      >
                        <RefreshCw size={13} />
                        {sub.isExpired ? "Renew Subscription" : "Renew Now"}
                      </Button>
                    </a>
                  </div>

                  {/* ── Household OTP — Netflix only, active, non-TV ── */}
                  {sub.product.toLowerCase().includes("netflix") && !sub.isExpired && !sub.isCancelled && (() => {
                    const otp = otpStates[i];
                    return (
                      <div className="pt-3 border-t border-slate-800/60 mt-1 space-y-2">
                        {sub.isTvDevice ? (
                          /* TV device — no OTP, show manual message */
                          <div className="flex items-start gap-2 rounded-lg bg-amber-500/8 border border-amber-500/20 px-3 py-2.5">
                            <Tv size={13} className="text-amber-400 shrink-0 mt-0.5" />
                            <p className="text-amber-300 text-[11px] leading-relaxed">
                              For TV Household issues, please contact Admin manually.
                            </p>
                          </div>
                        ) : (
                          <>
                            {/* Instructions panel — shown after first click */}
                            {otp?.showInstructions && (
                              <div className="rounded-lg bg-indigo-500/8 border border-indigo-500/20 px-3 py-2.5 space-y-1">
                                <p className="text-indigo-300 text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                                  <Info size={10} /> How to get your code
                                </p>
                                <ol className="text-slate-400 text-[11px] leading-relaxed space-y-0.5 list-none">
                                  <li><span className="text-indigo-400 font-bold">Step 1:</span> Open Netflix → click <span className="text-white font-medium">"I'm Traveling"</span> or <span className="text-white font-medium">"Watch Temporarily"</span></li>
                                  <li><span className="text-indigo-400 font-bold">Step 2:</span> Choose <span className="text-white font-medium">"Send Email"</span> to get the code by email</li>
                                  <li><span className="text-indigo-400 font-bold">Step 3:</span> Wait a few seconds, then click <span className="text-white font-medium">"Fetch Code"</span> below</li>
                                </ol>
                              </div>
                            )}

                            {/* Code display */}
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

                            {/* Error */}
                            {otp?.error && (
                              <div className="rounded-lg bg-red-500/8 border border-red-500/20 px-3 py-2 flex items-start gap-2">
                                <AlertCircle size={12} className="text-red-400 shrink-0 mt-0.5" />
                                <p className="text-red-300 text-[11px] leading-relaxed">{otp.error}</p>
                              </div>
                            )}

                            {/* Action buttons */}
                            {!otp?.showInstructions ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full gap-2 border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-400/55 text-xs font-semibold transition-all"
                                onClick={() => requestOtp(i, sub)}
                              >
                                <KeyRound size={13} />
                                Get Household OTP
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full gap-2 border-indigo-500/35 text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-400/55 text-xs font-semibold transition-all disabled:opacity-50"
                                onClick={() => fetchOtp(i, sub)}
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
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* ── Services & Pricing ── */}
        {!loading && priceList.length > 0 && (
          <div>
            {/* Section heading */}
            <div className="flex items-center gap-3 mb-1">
              <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                <Sparkles size={16} className="text-indigo-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white leading-tight">Our Services &amp; Pricing</h2>
                <p className="text-slate-500 text-xs">Standard subscription rates — for reference only</p>
              </div>
            </div>
            <p className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold px-0.5 mb-3 mt-2">
              Regular Plans
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {priceList.map((item) => (
                <div
                  key={item.id}
                  className="relative rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition-colors hover:border-slate-700"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                        <Tag size={13} className="text-slate-400" />
                      </div>
                      <h3 className="font-semibold text-slate-200 text-sm truncate">{item.productName}</h3>
                    </div>
                    <span className="text-lg font-bold text-white font-mono shrink-0">
                      {symbol}<span className="text-slate-300">{item.price}</span>
                    </span>
                  </div>
                  {item.details && (
                    <p className="text-slate-600 text-xs leading-relaxed pl-9">{item.details}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Divider between sections */}
        {!loading && priceList.length > 0 && shopProducts.length > 0 && (
          <div className="relative flex items-center gap-4 py-2">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
            <span className="text-[10px] uppercase tracking-widest text-slate-600 font-semibold shrink-0">
              Special Deals Below
            </span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
          </div>
        )}

        {/* ── Available Offers ── */}
        {!loading && shopProducts.length > 0 && (
          <div>
            {/* Section heading */}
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
                    className="relative rounded-2xl overflow-hidden group transition-all duration-300"
                    style={{
                      border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)",
                      boxShadow: "0 0 18px -4px color-mix(in oklab, var(--color-indigo-500) 12%, transparent)",
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.boxShadow =
                        "0 0 28px -4px color-mix(in oklab, var(--color-indigo-500) 35%, transparent), 0 0 14px -6px rgba(16,185,129,0.2)";
                      (e.currentTarget as HTMLElement).style.borderColor = "color-mix(in oklab, var(--color-indigo-500) 55%, transparent)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.boxShadow =
                        "0 0 18px -4px color-mix(in oklab, var(--color-indigo-500) 12%, transparent)";
                      (e.currentTarget as HTMLElement).style.borderColor = "color-mix(in oklab, var(--color-indigo-500) 25%, transparent)";
                    }}
                  >
                    {/* Animated background gradient */}
                    <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/80 via-slate-900/90 to-emerald-950/60 pointer-events-none" />
                    {/* Top shimmer bar */}
                    <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 via-emerald-400 to-violet-500 opacity-70" />
                    {/* Corner glow */}
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

                    <div className="relative p-5">
                      {/* Top row: category + deal badge */}
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <Badge className="bg-slate-800/80 text-slate-400 border-slate-700 text-[10px] px-2">
                          {product.category}
                        </Badge>
                        <Badge className={`text-[10px] px-2 font-semibold border ${dealClass}`}>
                          {dealLabel}
                        </Badge>
                      </div>

                      {/* Product name + price */}
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <h3 className="font-bold text-white text-sm leading-snug flex-1">{product.productName}</h3>
                        <div className="text-right shrink-0">
                          <p className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold leading-none mb-0.5">price</p>
                          <p className="text-xl font-bold font-mono leading-none">
                            <span className="text-indigo-400">{symbol}</span>
                            <span className="text-white">{product.price}</span>
                          </p>
                        </div>
                      </div>

                      {/* Description */}
                      {product.description && (
                        <p className="text-slate-500 text-xs leading-relaxed mb-4 line-clamp-2">{product.description}</p>
                      )}

                      {/* WhatsApp Order Button */}
                      <a
                        href={buildWhatsAppUrl(product.productName, product.price)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button
                          className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white border-0 font-semibold transition-all duration-200 shadow-md shadow-emerald-900/50 hover:shadow-lg hover:shadow-emerald-700/40"
                          size="sm"
                        >
                          <MessageCircle size={14} />
                          Order via WhatsApp
                        </Button>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-center text-[10px] text-slate-600 pt-2">
          &copy; 2026 The Subspot Pro | Powered by Nibir Nissan
        </p>
      </main>

      <PWAInstallBanner />

      {/* Floating WhatsApp Support Button */}
      <a
        href={`https://wa.me/8801334241515?text=${encodeURIComponent("Hi The Subspot Pro, I need help with my current subscription.")}`}
        target="_blank"
        rel="noopener noreferrer"
        title="Chat with us on WhatsApp"
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-transform duration-200 hover:scale-110 active:scale-95"
        style={{ background: "#25D366", boxShadow: "0 4px 24px 0 rgba(37,211,102,0.45)" }}
      >
        <svg viewBox="0 0 32 32" width="30" height="30" fill="white" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 2C8.268 2 2 8.268 2 16c0 2.478.677 4.797 1.854 6.785L2 30l7.405-1.824A13.94 13.94 0 0 0 16 30c7.732 0 14-6.268 14-14S23.732 2 16 2zm0 25.6a11.54 11.54 0 0 1-5.88-1.607l-.42-.25-4.394 1.082 1.115-4.28-.273-.44A11.558 11.558 0 0 1 4.4 16C4.4 9.593 9.593 4.4 16 4.4S27.6 9.593 27.6 16 22.407 27.6 16 27.6zm6.34-8.62c-.347-.174-2.055-1.014-2.374-1.13-.319-.115-.551-.174-.783.174-.232.347-.899 1.13-1.102 1.362-.203.231-.405.26-.752.086-.347-.174-1.465-.54-2.79-1.72-1.031-.918-1.727-2.051-1.93-2.398-.202-.347-.021-.535.152-.707.156-.156.347-.405.52-.608.174-.202.232-.347.347-.579.116-.232.058-.434-.029-.608-.087-.174-.783-1.89-1.073-2.587-.282-.678-.57-.587-.783-.597l-.666-.012a1.277 1.277 0 0 0-.926.434c-.318.347-1.217 1.189-1.217 2.9 0 1.71 1.246 3.362 1.42 3.594.174.231 2.453 3.745 5.944 5.252.831.359 1.48.573 1.986.733.834.265 1.594.228 2.194.138.669-.1 2.055-.84 2.345-1.652.29-.812.29-1.508.203-1.652-.086-.145-.318-.232-.666-.405z" />
        </svg>
      </a>
    </div>
  );
}
