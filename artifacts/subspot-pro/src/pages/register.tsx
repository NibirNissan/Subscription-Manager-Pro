import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCurrency } from "@/contexts/currency-context";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Loader2, Building2, Database, User, Phone, Lock, Users, Mail,
  Rocket, Check, Star, Zap, Crown, Sparkles, ArrowLeft, ChevronRight,
} from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { setAuthToken } from "@/lib/auth";
import { FeatureShowcase, FeatureShowcaseMobile } from "@/components/feature-showcase";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

const FIELD_CLASS =
  "bg-slate-900/60 border-slate-700/70 text-white placeholder:text-slate-600 rounded-xl h-10 text-sm focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30";

const LABEL_CLASS = "text-slate-400 text-[10px] uppercase tracking-wider font-semibold mb-1.5 block";

type PlanId = "trial" | "starter" | "standard" | "yearly" | "custom";

interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  priceBdt: number;
  totalBdt?: number;
  period: string;
  badge?: string;
  badgeColor?: string;
  features: string[];
  cta: string;
  icon: React.ReactNode;
  highlight?: boolean;
  glowColor?: string;
}

const PLANS: Plan[] = [
  {
    id: "trial",
    name: "Free Trial",
    tagline: "30 Days",
    priceBdt: 0,
    period: "free",
    badge: "Get Started",
    badgeColor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    features: ["All core features", "Up to 100 customers", "Dashboard & Finance", "Public customer portal"],
    cta: "Start Free Trial",
    icon: <Sparkles size={18} className="text-emerald-400" />,
    glowColor: "rgba(16,185,129,0.15)",
  },
  {
    id: "starter",
    name: "Monthly Starter",
    tagline: "Most Flexible",
    priceBdt: 1200,
    period: "/month",
    badge: "No Commitment",
    badgeColor: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    features: ["Everything in Trial", "Unlimited customers", "Business Partners", "Employee accounts (3)"],
    cta: "Select Plan",
    icon: <Zap size={18} className="text-blue-400" />,
    glowColor: "rgba(59,130,246,0.12)",
  },
  {
    id: "standard",
    name: "Standard",
    tagline: "6 Months",
    priceBdt: 900,
    totalBdt: 5400,
    period: "/month",
    badge: "Save 25%",
    badgeColor: "bg-violet-500/15 text-violet-400 border-violet-500/30",
    features: ["Everything in Starter", "Priority support", "Employee accounts (5)", "Advanced analytics"],
    cta: "Select Plan",
    icon: <Star size={18} className="text-violet-400" />,
    glowColor: "color-mix(in oklab, var(--color-violet-500) 15%, transparent)",
  },
  {
    id: "yearly",
    name: "Enterprise",
    tagline: "12 Months",
    priceBdt: 500,
    totalBdt: 6000,
    period: "/month",
    badge: "Best Value",
    badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    features: ["Everything in Standard", "Save 58% vs monthly", "Feature request priority", "Dedicated setup help"],
    cta: "Select Plan",
    icon: <Crown size={18} className="text-amber-400" />,
    highlight: true,
    glowColor: "rgba(245,158,11,0.2)",
  },
  {
    id: "custom",
    name: "Custom Setup",
    tagline: "One-time",
    priceBdt: 10000,
    period: "one-time",
    badge: "White-Glove",
    badgeColor: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    features: ["Full custom onboarding", "Custom domain setup", "Team training session", "6-month priority support"],
    cta: "Select Plan",
    icon: <Rocket size={18} className="text-rose-400" />,
    glowColor: "rgba(244,63,94,0.12)",
  },
];

export default function Register() {
  const { symbol, formatPrice, convert } = useCurrency();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<"plan" | "form">("plan");
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [transitioning, setTransitioning] = useState(false);

  const [urlParams] = useState(() => new URLSearchParams(window.location.search));
  const [inviteCode, setInviteCode] = useState(() => (urlParams.get("invite") || "").toUpperCase());
  const referralCode = (urlParams.get("ref") || "").toUpperCase();
  const [pendingApproval, setPendingApproval] = useState(false);

  // Sign-up rules and plan prices from SaaS Network > Plans & Rules.
  const { data: regRules } = useQuery<{ open: boolean; inviteOnly: boolean; requireApproval: boolean; trialDays: number; referralEnabled: boolean; newSellerDays: number }>({
    queryKey: ["public-registration"],
    queryFn: async () => { const r = await fetch(`${getApiBase()}/api/public/registration`); return r.ok ? r.json() : null; },
  });
  const { data: livePlans } = useQuery<any[]>({
    queryKey: ["public-plans"],
    queryFn: async () => { const r = await fetch(`${getApiBase()}/api/public/plans`); return r.ok ? r.json() : null; },
  });
  const plans: Plan[] = PLANS.filter((p) => p.id === "trial" || !livePlans || livePlans.some((l) => l.id === p.id)).map((p) => {
    if (p.id === "trial") return regRules ? { ...p, tagline: `${regRules.trialDays} Days` } : p;
    const l = livePlans?.find((x) => x.id === p.id);
    if (!l) return p;
    const months = Math.max(1, Math.round(l.days / 30));
    return p.id === "custom"
      ? { ...p, name: l.name, priceBdt: l.price }
      : { ...p, name: l.name, priceBdt: Math.round(l.price / months), totalBdt: l.price };
  });

  const [form, setForm] = useState({
    username: "",
    password: "",
    email: "",
    displayName: "",
    businessName: "",
    phone: "",
    estimatedCustomers: "",
    tenantMongoUri: "",
  });

  function update(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleSelectPlan(plan: Plan) {
    setSelectedPlan(plan);
    setTransitioning(true);
    setTimeout(() => {
      setStep("form");
      setTransitioning(false);
    }, 320);
  }

  function handleBackToPlan() {
    setTransitioning(true);
    setTimeout(() => {
      setStep("plan");
      setTransitioning(false);
    }, 320);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.username,
          password: form.password,
          email: form.email.trim().toLowerCase(),
          displayName: form.displayName || form.businessName,
          businessName: form.businessName,
          phone: form.phone,
          estimatedCustomers: parseInt(form.estimatedCustomers) || 0,
          tenantMongoUri: form.tenantMongoUri,
          selectedPlan: selectedPlan?.id || "trial",
          inviteCode: inviteCode || undefined,
          referralCode: referralCode || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Registration failed"); return; }
      if (data.pendingApproval) { setPendingApproval(true); return; }
      setAuthToken(data.token);
      const plan = selectedPlan?.id || "trial";
      if (plan !== "trial") {
        window.location.href = `/payment?plan=${plan}`;
      } else {
        window.location.href = "/";
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const slideOut = step === "plan" ? "translate-x-0" : "-translate-x-full";
  const slideIn = step === "form" ? "translate-x-0" : "translate-x-full";

  return (
    <div className="min-h-screen flex" style={{ background: "var(--color-slate-950)" }}>
      <div
        className={`
          flex flex-col items-center px-5 sm:px-10 py-10 relative overflow-hidden min-h-screen scrollbar-dark
          ${step === "plan" ? "w-full" : "lg:w-[65%]"}
          transition-all duration-500
        `}
        style={{ flexShrink: 0, width: step === "form" ? undefined : "100%" }}
      >
        {/* Background blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/6 rounded-full blur-3xl" />
          <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-violet-600/5 rounded-full blur-3xl" />
          <div className="absolute top-3/4 left-1/4 w-64 h-64 bg-amber-500/4 rounded-full blur-3xl" />
        </div>

        <div
          className="w-full relative z-10 transition-all duration-500"
          style={{ maxWidth: step === "plan" ? "900px" : "384px" }}
        >
          {/* Logo */}
          <div className="flex flex-col items-center mb-8 pt-2">
            <div
              className="w-14 h-14 rounded-2xl mb-4 flex items-center justify-center overflow-hidden"
              style={{ boxShadow: "0 0 32px 0 color-mix(in oklab, var(--color-indigo-500) 35%, transparent)" }}
            >
              <img src={logoImg} alt="The Subspot Pro" className="w-14 h-14 object-contain" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white text-center">
              {step === "plan" ? "Choose Your Plan" : "Create Your Business"}
            </h1>
            <p className="text-slate-500 text-sm mt-1 text-center">
              {step === "plan"
                ? "Select the plan that fits your business. You can always upgrade later."
                : "One more step — fill in your business details."}
            </p>
          </div>

          {/* ── STEP 1: Plan Selector ── */}
          <div
            className="transition-all duration-300"
            style={{
              opacity: step === "plan" && !transitioning ? 1 : 0,
              transform: step === "plan" && !transitioning ? "translateX(0)" : "translateX(-32px)",
              display: step === "form" ? "none" : "block",
              pointerEvents: step === "plan" ? "auto" : "none",
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="relative rounded-2xl p-5 flex flex-col gap-3 cursor-pointer group transition-all duration-200 hover:scale-[1.02]"
                  style={{
                    background: plan.highlight
                      ? "linear-gradient(135deg, rgba(20,16,40,0.95), rgba(30,20,60,0.95))"
                      : "color-mix(in oklab, var(--color-slate-950) 75%, transparent)",
                    border: plan.highlight
                      ? "1.5px solid rgba(245,158,11,0.5)"
                      : "1px solid color-mix(in oklab, var(--color-indigo-500) 15%, transparent)",
                    backdropFilter: "blur(16px)",
                    boxShadow: plan.highlight
                      ? "0 0 40px -8px rgba(245,158,11,0.4), 0 0 0 1px rgba(245,158,11,0.1) inset, 0 4px 24px -4px rgba(0,0,0,0.5)"
                      : `0 0 30px -8px ${plan.glowColor}, 0 4px 20px -4px rgba(0,0,0,0.4)`,
                  }}
                >
                  {/* Neon glow ring for highlight */}
                  {plan.highlight && (
                    <div
                      className="absolute inset-0 rounded-2xl pointer-events-none"
                      style={{
                        boxShadow: "0 0 0 1px rgba(245,158,11,0.3), 0 0 24px -4px rgba(245,158,11,0.35)",
                        animation: "pulse 2s cubic-bezier(0.4,0,0.6,1) infinite",
                      }}
                    />
                  )}

                  {/* Header row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{ background: plan.highlight ? "rgba(245,158,11,0.12)" : `${plan.glowColor}` }}
                      >
                        {plan.icon}
                      </div>
                      <div>
                        <p className="text-white font-semibold text-sm leading-tight">{plan.name}</p>
                        <p className="text-slate-500 text-[10px] leading-tight">{plan.tagline}</p>
                      </div>
                    </div>
                    {plan.badge && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${plan.badgeColor} shrink-0`}>
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  {/* Price */}
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-bold text-white">{formatPrice(plan.priceBdt, 0)}</span>
                      <span className="text-slate-500 text-xs">{plan.period}</span>
                    </div>
                    {plan.totalBdt && (
                      <p className="text-[10px] text-slate-500 mt-0.5">{formatPrice(plan.totalBdt, 0)} total · billed upfront</p>
                    )}
                    {plan.id === "yearly" && (
                      <p className="text-[10px] text-amber-400 font-semibold mt-0.5">Save 58% vs monthly billing</p>
                    )}
                    {plan.id === "standard" && (
                      <p className="text-[10px] text-violet-400 font-semibold mt-0.5">Save 25% vs monthly billing</p>
                    )}
                  </div>

                  {/* Features */}
                  <ul className="space-y-1.5 flex-1">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5 text-[11px] text-slate-400">
                        <Check size={10} className={`mt-0.5 shrink-0 ${plan.highlight ? "text-amber-400" : "text-indigo-400"}`} />
                        {f}
                      </li>
                    ))}
                  </ul>

                  {/* CTA */}
                  <button
                    onClick={() => handleSelectPlan(plan)}
                    className="w-full h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 group-hover:brightness-110"
                    style={
                      plan.highlight
                        ? {
                            background: "linear-gradient(135deg, #f59e0b, #d97706)",
                            boxShadow: "0 0 20px -4px rgba(245,158,11,0.5)",
                            color: "#000",
                          }
                        : plan.id === "trial"
                        ? {
                            background: "linear-gradient(135deg, #059669, #047857)",
                            boxShadow: "0 0 16px -4px rgba(16,185,129,0.4)",
                            color: "#fff",
                          }
                        : {
                            background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))",
                            boxShadow: "0 0 16px -4px color-mix(in oklab, var(--color-indigo-500) 40%, transparent)",
                            color: "#fff",
                          }
                    }
                  >
                    {plan.cta} <ChevronRight size={12} />
                  </button>
                </div>
              ))}
            </div>

            <p className="text-center text-slate-600 text-xs pb-4">
              Already have an account?{" "}
              <button onClick={() => setLocation("/login")} className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors">
                Sign In →
              </button>
            </p>

            <p className="text-center text-[10px] text-slate-700 pb-4">
              &copy; {new Date().getFullYear()} The Subspot Pro &middot; Powered by Nibir Nissan
            </p>
          </div>

          {/* ── STEP 2: Registration Form ── */}
          <div
            className="transition-all duration-300"
            style={{
              opacity: step === "form" && !transitioning ? 1 : 0,
              transform: step === "form" && !transitioning ? "translateX(0)" : "translateX(32px)",
              display: step === "plan" ? "none" : "block",
              pointerEvents: step === "form" ? "auto" : "none",
            }}
          >
            {/* Selected plan badge */}
            {selectedPlan && (
              <div
                className="mb-4 p-3 rounded-xl flex items-center justify-between gap-3"
                style={{
                  background: "color-mix(in oklab, var(--color-indigo-500) 8%, transparent)",
                  border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)",
                }}
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-indigo-500/15 flex items-center justify-center shrink-0">
                    {selectedPlan.icon}
                  </div>
                  <div>
                    <p className="text-white text-xs font-semibold leading-tight">{selectedPlan.name} — {formatPrice(selectedPlan.priceBdt, 0)}{selectedPlan.period !== "free" && selectedPlan.period !== "one-time" ? selectedPlan.period : ""}</p>
                    <p className="text-slate-500 text-[10px]">Selected plan</p>
                  </div>
                </div>
                <button
                  onClick={handleBackToPlan}
                  className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 shrink-0 font-medium transition-colors"
                >
                  <ArrowLeft size={10} /> Change
                </button>
              </div>
            )}

            {/* Form card */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: "color-mix(in oklab, var(--color-slate-950) 70%, transparent)",
                border: "1px solid color-mix(in oklab, var(--color-indigo-500) 18%, transparent)",
                backdropFilter: "blur(16px)",
                boxShadow: "0 0 60px -12px color-mix(in oklab, var(--color-indigo-500) 20%, transparent)",
              }}
            >
              <div className="flex items-center gap-2.5 mb-5">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
                  <Rocket size={13} className="text-indigo-400" />
                </div>
                <p className="text-white font-semibold text-sm">New Seller Account</p>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                  {error}
                </div>
              )}

              {regRules && !regRules.open && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                  New seller registration is closed right now. Please contact the admin.
                </div>
              )}

              {pendingApproval ? (
                <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
                  <p className="text-emerald-300 font-semibold text-sm">Account created, waiting for approval</p>
                  <p className="text-slate-400 text-xs">The admin will review your account. You can log in once it is approved.</p>
                  <Button type="button" onClick={() => setLocation("/login")} className="w-full">Go to login</Button>
                </div>
              ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {(regRules?.inviteOnly || inviteCode) && (
                  <div>
                    <Label className={LABEL_CLASS}>Invite Code{regRules?.inviteOnly ? " *" : ""}</Label>
                    <Input value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="INVITE CODE" required={!!regRules?.inviteOnly} className={FIELD_CLASS} />
                  </div>
                )}
                <div>
                  <Label className={LABEL_CLASS}>
                    <Mail size={10} className="inline mr-1.5" />Email Address *
                  </Label>
                  <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)}
                    placeholder="your@email.com" required className={FIELD_CLASS} />
                  <p className="text-slate-600 text-[10px] mt-1">Used for password recovery</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className={LABEL_CLASS}><User size={10} className="inline mr-1.5" />Username *</Label>
                    <Input value={form.username} onChange={(e) => update("username", e.target.value)}
                      placeholder="your_username" required className={FIELD_CLASS} />
                  </div>
                  <div>
                    <Label className={LABEL_CLASS}><Lock size={10} className="inline mr-1.5" />Password *</Label>
                    <Input type="password" value={form.password} onChange={(e) => update("password", e.target.value)}
                      placeholder="••••••••" required className={FIELD_CLASS} />
                  </div>
                </div>

                <div>
                  <Label className={LABEL_CLASS}><Building2 size={10} className="inline mr-1.5" />Business Name *</Label>
                  <Input value={form.businessName} onChange={(e) => update("businessName", e.target.value)}
                    placeholder="My Subscription Shop" required className={FIELD_CLASS} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className={LABEL_CLASS}><User size={10} className="inline mr-1.5" />Your Name</Label>
                    <Input value={form.displayName} onChange={(e) => update("displayName", e.target.value)}
                      placeholder="Full name" className={FIELD_CLASS} />
                  </div>
                  <div>
                    <Label className={LABEL_CLASS}><Phone size={10} className="inline mr-1.5" />WhatsApp</Label>
                    <Input value={form.phone} onChange={(e) => update("phone", e.target.value)}
                      placeholder="+880..." className={FIELD_CLASS} />
                  </div>
                </div>

                <div>
                  <Label className={LABEL_CLASS}><Users size={10} className="inline mr-1.5" />Estimated Customers</Label>
                  <Input type="number" value={form.estimatedCustomers} onChange={(e) => update("estimatedCustomers", e.target.value)}
                    placeholder="100" className={FIELD_CLASS} />
                </div>

                <div>
                  <Label className={LABEL_CLASS}><Database size={10} className="inline mr-1.5" />MongoDB Atlas URI *</Label>
                  <Input value={form.tenantMongoUri} onChange={(e) => update("tenantMongoUri", e.target.value)}
                    placeholder="mongodb+srv://user:pass@cluster..." required
                    className={`${FIELD_CLASS} font-mono text-[11px]`} />
                  <p className="text-slate-600 text-[10px] mt-1">Your own Atlas database — keeps your data isolated</p>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 font-semibold text-sm rounded-xl mt-1 gap-2"
                  style={{
                    background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))",
                    boxShadow: "0 0 24px -4px color-mix(in oklab, var(--color-indigo-500) 50%, transparent)",
                  }}
                >
                  {loading ? (
                    <><Loader2 size={15} className="animate-spin" />Creating Account...</>
                  ) : (
                    <><Rocket size={15} />Create Seller Account</>
                  )}
                </Button>
              </form>
              )}

              <p className="text-center text-slate-600 text-xs mt-5 pt-4 border-t border-slate-800/60">
                Already have an account?{" "}
                <button onClick={() => setLocation("/login")} className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors">
                  Sign In →
                </button>
              </p>
            </div>

            <FeatureShowcaseMobile />

            <p className="text-center text-[10px] text-slate-700 mt-6 mb-4">
              &copy; {new Date().getFullYear()} The Subspot Pro &middot; Powered by Nibir Nissan
            </p>
          </div>
        </div>
      </div>

      {/* ── Right: Feature Showcase — only visible on form step ── */}
      <div
        className={`hidden lg:block lg:w-[35%] transition-all duration-500 ${step === "form" ? "opacity-100" : "opacity-0 w-0 overflow-hidden"}`}
        style={{ flexShrink: 0 }}
      >
        <FeatureShowcase />
      </div>
    </div>
  );
}
