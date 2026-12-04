import { useState, useEffect, useRef } from "react";
import { useCurrency } from "@/contexts/currency-context";
import { useLocation } from "wouter";
import { useAuth, getAuthToken, clearAuthToken } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import {
  CheckCircle2, Clock, Copy, Check, Loader2, AlertTriangle,
  ArrowLeft, Send, RefreshCw, LogOut, Smartphone, Zap, Star, Crown, Rocket,
  RotateCcw,
} from "lucide-react";

const API_BASE = () => import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, opts?: RequestInit) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE()}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts?.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { data });
  return data;
}

const PLAN_INFO: Record<string, { name: string; priceBdt: number; monthlyBdt?: number; period: string; color: string; icon: any }> = {
  starter: { name: "Monthly Starter", priceBdt: 1200, period: "per month", color: "#3b82f6", icon: Zap },
  standard: { name: "Standard 6-Month", priceBdt: 5400, monthlyBdt: 900, period: "6 months", color: "var(--color-violet-500)", icon: Star },
  yearly: { name: "Enterprise 12-Month", priceBdt: 6000, monthlyBdt: 500, period: "12 months", color: "#f59e0b", icon: Crown },
  custom: { name: "Custom Setup", priceBdt: 10000, period: "one-time", color: "#f43f5e", icon: Rocket },
};

function Countdown({ submittedAt }: { submittedAt: string }) {
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    const deadline = new Date(submittedAt).getTime() + 24 * 60 * 60 * 1000;
    const tick = () => {
      const diff = deadline - Date.now();
      if (diff <= 0) { setTimeLeft("Expired"); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [submittedAt]);

  return <span className="font-mono text-2xl font-bold text-indigo-300">{timeLeft || "…"}</span>;
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
      style={{
        background: copied ? "rgba(16,185,129,0.15)" : "rgba(255,255,255,0.07)",
        color: copied ? "#34d399" : "#94a3b8",
        border: `1px solid ${copied ? "rgba(16,185,129,0.3)" : "rgba(255,255,255,0.1)"}`,
      }}
    >
      {copied ? <><Check size={12} /> Copied!</> : <><Copy size={12} /> Copy</>}
    </button>
  );
}

export default function Payment() {
  const { symbol, formatPrice } = useCurrency();
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [searchParams] = useState(() => new URLSearchParams(window.location.search));
  const offerFromUrl = searchParams.get("offer") || "";
  const { data: livePlans } = useQuery<any[]>({
    queryKey: ["public-plans"],
    queryFn: () => apiFetch("/api/public/plans"),
    staleTime: 60000,
  });
  const { data: offer, error: offerError } = useQuery<any>({
    queryKey: ["offer", offerFromUrl],
    queryFn: () => apiFetch(`/api/offers/${encodeURIComponent(offerFromUrl)}`),
    enabled: !!offerFromUrl,
    retry: false,
  });
  const planFromUrl = (offer?.planType as string) || searchParams.get("plan") || "starter";

  const [method, setMethod] = useState<"bkash" | "nagad" | null>(null);
  const [senderNumber, setSenderNumber] = useState("");
  const [trxId, setTrxId] = useState("");
  const [localPending, setLocalPending] = useState(false);
  const [localSubmittedAt, setLocalSubmittedAt] = useState<string | null>(null);
  const [localPlan, setLocalPlan] = useState(planFromUrl);
  const [showResubmitForm, setShowResubmitForm] = useState(false);

  const paymentStatus = (user as any)?.paymentStatus ?? "none";
  const paymentDenialReason = (user as any)?.paymentDenialReason ?? "";
  const isSuperAdmin = (user as any)?.isSuperAdmin ?? false;
  const planStatus = (user as any)?.planStatus ?? "trial";

  const isPendingState = paymentStatus === "pending" || localPending;
  const isDeniedState = paymentStatus === "denied" && !localPending && !showResubmitForm;

  // Fetch dynamic payment numbers from backend
  const { data: paymentNumbers, isLoading: numbersLoading } = useQuery({
    queryKey: ["payment-numbers"],
    queryFn: () => apiFetch("/api/settings/payment-numbers"),
    staleTime: 60000,
  });

  const bkashNumber = paymentNumbers?.bkashNumber || "";
  const nagadNumber = paymentNumbers?.nagadNumber || "";

  const { data: paymentData } = useQuery({
    queryKey: ["payment-status"],
    queryFn: () => apiFetch("/api/payment/status"),
    enabled: !!user && (isPendingState || isDeniedState),
    refetchInterval: isPendingState ? 5000 : false,
  });

  // Poll /me every 5 s while waiting so approval is caught within seconds
  useEffect(() => {
    if (!isPendingState) return;
    const id = setInterval(() => {
      qc.invalidateQueries({ queryKey: ["me"] });
    }, 5000);
    return () => clearInterval(id);
  }, [isPendingState, qc]);

  // Track previous paymentStatus to detect the pending→approved transition
  const prevPaymentStatus = useRef<string>(paymentStatus);
  useEffect(() => {
    const prev = prevPaymentStatus.current;
    prevPaymentStatus.current = paymentStatus;
    // Only redirect when payment was pending and just got approved (not on initial load)
    if (prev === "pending" && paymentStatus === "none" && planStatus === "active") {
      qc.invalidateQueries();
      setLocation("/");
    }
  }, [paymentStatus, planStatus, qc, setLocation]);

  const submitMutation = useMutation({
    mutationFn: (body: { planType: string; method: string; senderNumber: string; trxId: string; offerId?: string }) =>
      apiFetch("/api/payment/submit", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (data) => {
      setLocalPending(true);
      setLocalSubmittedAt(data.submittedAt);
      setLocalPlan(planFromUrl);
      setShowResubmitForm(false);
      qc.invalidateQueries({ queryKey: ["payment-status"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e: any) => toast({ title: "Submission failed", description: e.message, variant: "destructive" }),
  });

  function handleSubmit() {
    if (!method) { toast({ title: "Select a payment method", variant: "destructive" }); return; }
    if (!senderNumber.trim()) { toast({ title: "Enter your sender number", variant: "destructive" }); return; }
    if (!trxId.trim()) { toast({ title: "Enter the Transaction ID", variant: "destructive" }); return; }
    if (offerFromUrl && !offer) { toast({ title: "This offer is not available", description: (offerError as any)?.message, variant: "destructive" }); return; }
    submitMutation.mutate({ planType: planFromUrl, method, senderNumber: senderNumber.trim(), trxId: trxId.trim(), ...(offer ? { offerId: offer.id } : {}) });
  }

  function handleLogout() {
    clearAuthToken();
    window.location.href = "/login";
  }

  function startResubmit() {
    setSenderNumber("");
    setTrxId("");
    setMethod(null);
    setShowResubmitForm(true);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--color-slate-950)" }}>
        <Loader2 size={24} className="animate-spin text-indigo-400" />
      </div>
    );
  }

  if (!user) { setLocation("/login"); return null; }
  if (isSuperAdmin) { setLocation("/saas-network"); return null; }

  const planKey = (offer?.planType as string) || localPlan || planFromUrl;
  const livePlan = (livePlans || []).find((p: any) => p.id === planKey);
  const builtInPlan = PLAN_INFO[planKey] || PLAN_INFO.starter;
  // Price and name as set on SaaS Network > Plans & Rules.
  const basePlanInfo = livePlan
    ? (() => {
        const months = Math.max(1, Math.round(livePlan.days / 30));
        return { ...builtInPlan, name: livePlan.name, priceBdt: livePlan.price, monthlyBdt: months > 1 ? Math.round(livePlan.price / months) : undefined, period: months === 1 ? "per month" : `${months} months` };
      })()
    : builtInPlan;
  // Paying for an offer: show its name, price and length instead of the list plan.
  const planInfo = offer
    ? { ...basePlanInfo, name: offer.title, priceBdt: offer.price, monthlyBdt: undefined, period: `${offer.durationDays} days` }
    : basePlanInfo;
  const PlanIcon = planInfo.icon;
  const paymentNumber = method === "bkash" ? bkashNumber : nagadNumber;

  const submittedAtForCountdown = localSubmittedAt || paymentData?.submittedAt || null;
  const displayedPlanType = paymentData?.planType || planKey;
  const displayedPlanInfo = paymentData?.offerTitle
    ? { ...(PLAN_INFO[displayedPlanType] || basePlanInfo), name: paymentData.offerTitle, priceBdt: paymentData.amount, monthlyBdt: undefined, period: `${paymentData.durationDays} days` }
    : { ...(PLAN_INFO[displayedPlanType] || planInfo), ...(paymentData?.amount ? { priceBdt: paymentData.amount, monthlyBdt: undefined } : {}) };

  // ── WAITING SCREEN ────────────────────────────────────────────────────────
  if (isPendingState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12" style={{ background: "var(--color-slate-950)" }}>
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/5 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-violet-600/4 rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-md w-full text-center space-y-6">
          <img src={logoImg} alt="logo" className="w-14 h-14 rounded-2xl mx-auto" style={{ boxShadow: "0 0 32px color-mix(in oklab, var(--color-indigo-500) 35%, transparent)" }} />

          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-2 border-indigo-500/30 animate-ping" style={{ animationDuration: "2.5s" }} />
            <div className="absolute inset-2 rounded-full" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", border: "2px solid color-mix(in oklab, var(--color-indigo-500) 40%, transparent)" }} />
            <Clock size={32} className="text-indigo-400 relative z-10" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-white mb-2">Waiting for Approval</h1>
            <p className="text-slate-400 text-sm max-w-xs mx-auto leading-relaxed">
              Your payment has been submitted. Our team will verify and activate your account within 24 hours.
            </p>
          </div>

          <div className="rounded-2xl p-5 space-y-3 text-left" style={{ background: "color-mix(in oklab, var(--color-slate-950) 80%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
            <div>
              <p className="text-slate-500 text-xs mb-1">Plan requested</p>
              <p className="text-white font-semibold text-sm">{displayedPlanInfo.name}</p>
            </div>
            {paymentData && paymentData.status !== "none" && (
              <>
                <div>
                  <p className="text-slate-500 text-xs mb-1">Payment method</p>
                  <p className="text-white font-semibold text-sm capitalize">{paymentData.method}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs mb-1">Sender number</p>
                  <p className="text-slate-300 text-sm">{paymentData.senderNumber}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs mb-1">Transaction ID</p>
                  <div className="flex items-center gap-2">
                    <p className="text-indigo-300 font-mono text-sm">{paymentData.trxId}</p>
                    <CopyButton value={paymentData.trxId} />
                  </div>
                </div>
              </>
            )}
            {submittedAtForCountdown && (
              <div className="pt-3 border-t border-slate-800">
                <p className="text-slate-500 text-xs mb-2">Time remaining for approval</p>
                <Countdown submittedAt={submittedAtForCountdown} />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              onClick={() => qc.invalidateQueries({ queryKey: ["me"] })}
              className="flex items-center justify-center gap-2 text-sm text-slate-500 hover:text-slate-300 transition-colors"
            >
              <RefreshCw size={13} /> Check approval status
            </button>
            <button onClick={handleLogout} className="flex items-center justify-center gap-2 text-sm text-slate-600 hover:text-red-400 transition-colors">
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── DENIAL SCREEN ────────────────────────────────────────────────────────
  if (isDeniedState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12" style={{ background: "var(--color-slate-950)" }}>
        <div className="relative max-w-md w-full text-center space-y-6">
          <img src={logoImg} alt="logo" className="w-14 h-14 rounded-2xl mx-auto" style={{ boxShadow: "0 0 32px color-mix(in oklab, var(--color-indigo-500) 35%, transparent)" }} />

          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto" style={{ background: "rgba(239,68,68,0.12)", border: "2px solid rgba(239,68,68,0.35)" }}>
            <AlertTriangle size={30} className="text-red-400" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-white mb-2">Payment Denied</h1>
            <p className="text-slate-400 text-sm">Your payment submission was not approved.</p>
          </div>

          {paymentDenialReason && (
            <div className="rounded-xl p-4 text-left" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)" }}>
              <p className="text-red-400 text-xs font-semibold mb-1 uppercase tracking-wide">Reason from Admin</p>
              <p className="text-slate-300 text-sm">{paymentDenialReason}</p>
            </div>
          )}

          <p className="text-slate-400 text-sm">Please fix the issue and submit a new payment below.</p>

          <Button
            onClick={startResubmit}
            className="w-full gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
          >
            <RotateCcw size={15} /> Submit New Payment
          </Button>

          <button onClick={handleLogout} className="flex items-center justify-center gap-2 text-sm text-slate-600 hover:text-red-400 transition-colors w-full">
            <LogOut size={13} /> Sign out
          </button>
        </div>
      </div>
    );
  }

  // ── PAYMENT FORM ─────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col items-center justify-start px-4 py-10 sm:py-16" style={{ background: "var(--color-slate-950)" }}>
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/6 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-violet-600/5 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10 space-y-5">
        <div className="flex flex-col items-center mb-2">
          <img src={logoImg} alt="logo" className="w-12 h-12 rounded-2xl mb-4" style={{ boxShadow: "0 0 28px color-mix(in oklab, var(--color-indigo-500) 35%, transparent)" }} />
          <h1 className="text-2xl font-bold text-white">Complete Your Payment</h1>
          <p className="text-slate-500 text-sm mt-1">Send payment via bKash or Nagad to activate your plan</p>
          {showResubmitForm && (
            <div className="mt-2 px-3 py-1.5 rounded-full text-xs font-medium" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 12%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)", color: "var(--color-indigo-300)" }}>
              Re-submitting with a new transaction
            </div>
          )}
        </div>

        {offerFromUrl && offerError && (
          <div className="rounded-xl p-3 text-sm text-red-300 border border-red-500/30 bg-red-500/10">
            {(offerError as any)?.message || "This offer is not available."}{" "}
            <button className="underline" onClick={() => setLocation("/pricing")}>See plans</button>
          </div>
        )}

        {/* Plan info card */}
        <div className="rounded-2xl p-4 flex items-center gap-3" style={{ background: "color-mix(in oklab, var(--color-slate-950) 85%, transparent)", border: `1px solid ${planInfo.color}30` }}>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${planInfo.color}18` }}>
            <PlanIcon size={18} style={{ color: planInfo.color }} />
          </div>
          <div>
            <p className="text-white font-bold text-sm">{planInfo.name}</p>
            <p className="text-slate-400 text-xs">{formatPrice(planInfo.priceBdt, 0)} {planInfo.monthlyBdt ? `(${formatPrice(planInfo.monthlyBdt, 0)}/mo)` : ""} <span className="text-slate-600">{planInfo.period}</span></p>
          </div>
          {!showResubmitForm && (
            <button
              onClick={() => setLocation("/pricing")}
              className="ml-auto text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 shrink-0 font-medium"
            >
              <ArrowLeft size={10} /> Change plan
            </button>
          )}
        </div>

        {/* Step 1: Method Selection */}
        <div className="rounded-2xl p-5 space-y-4" style={{ background: "color-mix(in oklab, var(--color-slate-950) 70%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 18%, transparent)", backdropFilter: "blur(16px)" }}>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-5 h-5 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center">
              <span className="text-[10px] font-bold text-indigo-400">1</span>
            </div>
            <p className="text-white font-semibold text-sm">Choose Payment Method</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* bKash */}
            <button
              type="button"
              onClick={() => setMethod("bkash")}
              className="relative rounded-xl p-4 flex flex-col items-center gap-2 transition-all border-2"
              style={{
                background: method === "bkash" ? "rgba(226,19,110,0.12)" : "rgba(255,255,255,0.03)",
                borderColor: method === "bkash" ? "#E2136E" : "rgba(255,255,255,0.1)",
                boxShadow: method === "bkash" ? "0 0 20px -4px rgba(226,19,110,0.35)" : "none",
              }}
            >
              {method === "bkash" && (
                <div className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "#E2136E" }}>
                  <Check size={9} className="text-white" />
                </div>
              )}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm" style={{ background: "#E2136E", color: "#fff", letterSpacing: "-0.5px" }}>
                bK
              </div>
              <div className="text-center">
                <p className="font-bold text-white text-sm">bKash</p>
                <p className="text-[10px] text-slate-500">Personal</p>
              </div>
            </button>

            {/* Nagad */}
            <button
              type="button"
              onClick={() => setMethod("nagad")}
              className="relative rounded-xl p-4 flex flex-col items-center gap-2 transition-all border-2"
              style={{
                background: method === "nagad" ? "rgba(242,101,34,0.12)" : "rgba(255,255,255,0.03)",
                borderColor: method === "nagad" ? "#F26522" : "rgba(255,255,255,0.1)",
                boxShadow: method === "nagad" ? "0 0 20px -4px rgba(242,101,34,0.35)" : "none",
              }}
            >
              {method === "nagad" && (
                <div className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "#F26522" }}>
                  <Check size={9} className="text-white" />
                </div>
              )}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm" style={{ background: "#F26522", color: "#fff", letterSpacing: "-0.5px" }}>
                Ng
              </div>
              <div className="text-center">
                <p className="font-bold text-white text-sm">Nagad</p>
                <p className="text-[10px] text-slate-500">Personal</p>
              </div>
            </button>
          </div>

          {/* Instructions */}
          {method && (
            <div className="rounded-xl p-4 space-y-2" style={{ background: `${method === "bkash" ? "rgba(226,19,110,0.06)" : "rgba(242,101,34,0.06)"}`, border: `1px solid ${method === "bkash" ? "rgba(226,19,110,0.2)" : "rgba(242,101,34,0.2)"}` }}>
              <div className="flex items-center gap-2 mb-2">
                <Smartphone size={14} style={{ color: method === "bkash" ? "#E2136E" : "#F26522" }} />
                <p className="text-sm font-semibold text-white">Send Money Instructions</p>
              </div>
              {numbersLoading ? (
                <div className="flex items-center gap-2 text-slate-500 text-xs py-2">
                  <Loader2 size={12} className="animate-spin" /> Loading payment number…
                </div>
              ) : !paymentNumber ? (
                <div className="text-amber-400 text-xs py-2">Payment number not configured yet. Please contact support.</div>
              ) : (
                <>
                  <p className="text-slate-400 text-xs leading-relaxed">
                    Open your <span className="font-semibold text-white capitalize">{method}</span> app and send <span className="font-semibold" style={{ color: planInfo.color }}>{formatPrice(planInfo.priceBdt, 0)}</span> to the following number:
                  </p>
                  <div className="flex items-center justify-between p-3 rounded-lg" style={{ background: "rgba(0,0,0,0.3)" }}>
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase tracking-wide mb-0.5">Send to (Personal)</p>
                      <p className="font-mono text-lg font-bold text-white">{paymentNumber}</p>
                    </div>
                    <CopyButton value={paymentNumber} />
                  </div>
                  <p className="text-[11px] text-slate-500">After sending, note the <span className="text-white font-medium">Transaction ID (TrxID)</span> from the confirmation SMS.</p>
                </>
              )}
            </div>
          )}
        </div>

        {/* Step 2: Confirmation form */}
        <div className="rounded-2xl p-5 space-y-4" style={{ background: "color-mix(in oklab, var(--color-slate-950) 70%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 18%, transparent)", backdropFilter: "blur(16px)" }}>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-5 h-5 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center">
              <span className="text-[10px] font-bold text-indigo-400">2</span>
            </div>
            <p className="text-white font-semibold text-sm">Confirm Your Payment</p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-slate-400 text-[11px] uppercase tracking-wide font-semibold">Your Sender Number *</Label>
            <Input
              placeholder="The number you sent from (e.g. 01XXXXXXXXX)"
              value={senderNumber}
              onChange={e => setSenderNumber(e.target.value)}
              className="bg-slate-800/60 border-slate-700 text-white text-sm h-11 rounded-xl focus:border-indigo-500/60"
              maxLength={20}
            />
            <p className="text-slate-600 text-[10px]">The mobile number you used to send the money</p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-slate-400 text-[11px] uppercase tracking-wide font-semibold">Transaction ID (TrxID) *</Label>
            <Input
              placeholder="e.g. ABC123XYZ456 (from confirmation SMS)"
              value={trxId}
              onChange={e => setTrxId(e.target.value.trim())}
              className="bg-slate-800/60 border-slate-700 text-white text-sm h-11 rounded-xl font-mono focus:border-indigo-500/60"
              maxLength={40}
            />
            <p className="text-slate-600 text-[10px]">Found in the SMS confirmation from {method === "bkash" ? "bKash" : method === "nagad" ? "Nagad" : "your payment app"}</p>
          </div>

          <Button
            onClick={handleSubmit}
            disabled={submitMutation.isPending || !method}
            className="w-full h-11 gap-2 font-semibold text-sm rounded-xl mt-1"
            style={{ background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))", boxShadow: "0 0 24px -4px color-mix(in oklab, var(--color-indigo-500) 50%, transparent)" }}
          >
            {submitMutation.isPending ? (
              <><Loader2 size={15} className="animate-spin" /> Submitting…</>
            ) : (
              <><Send size={15} /> Submit Payment for Approval</>
            )}
          </Button>
        </div>

        <div className="flex items-start gap-3 rounded-xl p-3" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 6%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 15%, transparent)" }}>
          <Clock size={14} className="text-indigo-400 mt-0.5 shrink-0" />
          <p className="text-slate-500 text-xs leading-relaxed">
            Your account will be activated within <span className="text-slate-400 font-medium">24 hours</span> after payment verification. You'll receive access as soon as the admin approves.
          </p>
        </div>

        <button onClick={handleLogout} className="flex items-center justify-center gap-2 text-sm text-slate-600 hover:text-red-400 transition-colors w-full pt-2">
          <LogOut size={13} /> Sign out
        </button>
      </div>
    </div>
  );
}
