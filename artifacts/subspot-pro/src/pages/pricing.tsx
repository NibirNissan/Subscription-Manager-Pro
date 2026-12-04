import { useState } from "react";
import { useCurrency } from "@/contexts/currency-context";
import { useLocation } from "wouter";
import { useAuth, getAuthToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check, Zap, Star, Rocket, Crown, ArrowRight, LogOut,
  ShieldCheck, Sparkles, Lock, Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { clearAuthToken } from "@/lib/auth";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

const PLANS = [
  {
    id: "starter",
    name: "Starter",
    tagline: "Perfect for getting started",
    pricePerMonth: 1200,
    totalPrice: 1200,
    duration: "1 month",
    durationMonths: 1,
    badge: null,
    saveBadge: null,
    color: "border-slate-700 hover:border-indigo-500/50",
    headerColor: "bg-slate-800/60",
    icon: <Zap size={20} className="text-indigo-400" />,
    popular: false,
    features: [
      "Unlimited subscriptions",
      "Dashboard analytics",
      "Customer management",
      "Shared account manager",
      "Basic financial reports",
      "Customer portal",
    ],
  },
  {
    id: "standard",
    name: "Standard",
    tagline: "Most popular for growing businesses",
    pricePerMonth: 900,
    totalPrice: 5400,
    duration: "6 months",
    durationMonths: 6,
    badge: "POPULAR",
    saveBadge: "SAVE 25%",
    color: "border-indigo-500 ring-1 ring-indigo-500/30 hover:border-indigo-400",
    headerColor: "bg-indigo-500/10",
    icon: <Star size={20} className="text-indigo-300" />,
    popular: true,
    features: [
      "Everything in Starter",
      "Business Partner payouts",
      "Shop manager & portal",
      "Employee accounts (up to 5)",
      "AI-powered customer support",
      "Advanced financial analytics",
      "Priority email support",
    ],
  },
  {
    id: "yearly",
    name: "Best Value",
    tagline: "Maximum savings for serious sellers",
    pricePerMonth: 500,
    totalPrice: 6000,
    duration: "12 months",
    durationMonths: 12,
    badge: "BEST VALUE",
    saveBadge: "SAVE 58%",
    color: "border-violet-500/60 hover:border-violet-400",
    headerColor: "bg-violet-500/10",
    icon: <Rocket size={20} className="text-violet-400" />,
    popular: false,
    features: [
      "Everything in Standard",
      "Unlimited employee accounts",
      "Custom branding & domain",
      "Feature request priority",
      "Dedicated support",
      "Extended data retention",
      "API access",
    ],
  },
];

const CUSTOM_PLAN = {
  name: "Custom Setup",
  tagline: "Full setup + ongoing maintenance",
  price: 10000,
  features: [
    "Everything in Best Value",
    "One-time setup fee",
    "Dedicated onboarding call",
    "Custom feature development",
    "Monthly maintenance included",
    "White-label option",
    "SLA guarantee",
  ],
};

export default function Pricing() {
  const { symbol, formatPrice, convert } = useCurrency();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [loading, setLoading] = useState<string | null>(null);
  const isActive = user?.planStatus === "active";

  const isExpired = user?.planStatus === "expired";
  const isTrial = user?.planStatus === "trial";
  const daysLeft = user?.planEndsAt
    ? Math.max(0, Math.ceil((new Date(user.planEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  function handleSelectPlan(planId: string) {
    setLoading(planId);
    // Brief delay so the loading state is visible, then navigate
    setTimeout(() => setLocation(`/payment?plan=${planId}`), 200);
  }

  function handleLogout() {
    clearAuthToken();
    qc.clear();
    window.location.href = "/login";
  }

  return (
    <div className="min-h-screen bg-[var(--color-slate-950)] px-4 py-10">
      <div className="max-w-6xl mx-auto space-y-10">

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="text-center flex-1">
            <div className="flex items-center justify-center gap-2 mb-3">
              <Crown size={22} className="text-amber-400" />
              <span className="text-amber-400 text-sm font-semibold tracking-wide uppercase">The Subspot Pro</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white mb-2">
              {isExpired ? "Your plan has expired" : isTrial ? "Upgrade Your Plan" : isActive ? "Upgrade or Renew Your Plan" : "Choose Your Plan"}
            </h1>
            {isExpired && (
              <p className="text-red-400 text-sm max-w-md mx-auto">
                Your plan has expired and your dashboard is locked. Select a plan below to restore full access.
              </p>
            )}
            {isTrial && daysLeft > 0 && (
              <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/25 rounded-full px-4 py-1.5 mt-1">
                <Clock size={13} className="text-amber-400" />
                <p className="text-amber-300 text-sm font-medium">
                  {daysLeft} day{daysLeft !== 1 ? "s" : ""} remaining in your free trial
                </p>
              </div>
            )}
            {!isExpired && !isTrial && !isActive && (
              <p className="text-slate-400 text-sm">Simple, transparent pricing — no hidden fees.</p>
            )}
            {isActive && (
              <p className="text-slate-400 text-sm mt-1">
                Select a plan below to renew or extend your subscription.
              </p>
            )}
          </div>
          <div className="shrink-0 flex items-center gap-2">
            {(isTrial && daysLeft > 0) || isActive ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation("/")}
                className="text-slate-400 hover:text-slate-200 text-xs"
              >
                ← Dashboard
              </Button>
            ) : null}
            {user && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="text-slate-500 hover:text-red-400 gap-1.5 text-xs"
              >
                <LogOut size={13} /> Logout
              </Button>
            )}
          </div>
        </div>

        {/* Pricing cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`relative rounded-2xl border bg-slate-900/70 backdrop-blur-sm flex flex-col transition-all duration-200 ${plan.color}`}
            >
              {plan.badge && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge
                    className={`text-[10px] font-bold px-3 py-0.5 rounded-full border-0 ${
                      plan.id === "standard"
                        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/30"
                        : "bg-violet-600 text-white shadow-lg shadow-violet-600/30"
                    }`}
                  >
                    {plan.badge}
                  </Badge>
                </div>
              )}

              <div className={`p-5 rounded-t-2xl ${plan.headerColor} border-b border-white/5`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-black/20 flex items-center justify-center">
                      {plan.icon}
                    </div>
                    <div>
                      <p className="text-white font-bold text-sm">{plan.name}</p>
                      <p className="text-slate-400 text-[11px]">{plan.tagline}</p>
                    </div>
                  </div>
                  {plan.saveBadge && (
                    <Badge className="bg-green-500/20 text-green-400 border-green-500/30 text-[10px] font-bold border shrink-0">
                      {plan.saveBadge}
                    </Badge>
                  )}
                </div>
                <div className="mt-2">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-white">{formatPrice(plan.pricePerMonth, 0)}</span>
                    <span className="text-slate-400 text-sm">/mo</span>
                  </div>
                  <p className="text-slate-500 text-xs mt-0.5">
                    {formatPrice(plan.totalPrice, 0)} billed for {plan.duration}
                  </p>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col gap-4">
                <ul className="space-y-2 flex-1">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs text-slate-300">
                      <Check size={13} className={`mt-0.5 shrink-0 ${plan.popular ? "text-indigo-400" : "text-green-400"}`} />
                      {feat}
                    </li>
                  ))}
                </ul>
                <Button
                  onClick={() => handleSelectPlan(plan.id)}
                  disabled={loading === plan.id}
                  className={`w-full gap-2 font-semibold ${
                    plan.popular
                      ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/20"
                      : plan.id === "yearly"
                      ? "bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-600/20"
                      : "bg-slate-700 hover:bg-slate-600 text-white"
                  }`}
                >
                  {loading === plan.id ? (
                    <span className="animate-pulse">Redirecting…</span>
                  ) : isActive ? (
                    <>Renew / Upgrade <ArrowRight size={14} /></>
                  ) : (
                    <>Get Started <ArrowRight size={14} /></>
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Custom plan */}
        <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/5 to-orange-500/5 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
                <Crown size={20} className="text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-white font-bold">{CUSTOM_PLAN.name}</p>
                  <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-[10px] font-bold border">ONE-TIME</Badge>
                </div>
                <p className="text-slate-400 text-sm">{CUSTOM_PLAN.tagline}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
                  {CUSTOM_PLAN.features.map((f) => (
                    <span key={f} className="flex items-center gap-1 text-xs text-slate-400">
                      <Check size={11} className="text-amber-400 shrink-0" />{f}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-2xl font-extrabold text-white mb-1">{formatPrice(CUSTOM_PLAN.price, 0)}</p>
              <p className="text-slate-500 text-xs mb-2">One-time payment</p>
              <Button
                onClick={() => handleSelectPlan("custom")}
                disabled={loading === "custom"}
                className="bg-amber-500 hover:bg-amber-600 text-black font-bold gap-2"
              >
                {loading === "custom" ? <span className="animate-pulse">Redirecting…</span> : <><Sparkles size={14} /> Contact Us</>}
              </Button>
            </div>
          </div>
        </div>

        {/* Trust badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[
            { icon: <ShieldCheck size={16} className="text-green-400" />, text: "Secure & Private" },
            { icon: <Zap size={16} className="text-indigo-400" />, text: "Instant Activation" },
            { icon: <Star size={16} className="text-amber-400" />, text: "5-Star Support" },
            { icon: <Lock size={16} className="text-violet-400" />, text: "Bangladesh-based" },
          ].map(({ icon, text }) => (
            <div key={text} className="rounded-xl border border-slate-800 bg-slate-900/40 p-3 flex items-center gap-2">
              {icon}
              <span className="text-slate-300 text-xs font-medium">{text}</span>
            </div>
          ))}
        </div>

        <p className="text-center text-slate-600 text-xs pb-4">
          &copy; {new Date().getFullYear()} The Subspot Pro · All plans renew automatically unless cancelled · Payments via bKash / Bank Transfer
        </p>
      </div>
    </div>
  );
}
