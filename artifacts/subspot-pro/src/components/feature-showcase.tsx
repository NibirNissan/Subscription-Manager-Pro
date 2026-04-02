import {
  Globe, Bot, Server, BarChart3, LayoutGrid, Layers, ShieldCheck,
} from "lucide-react";

const FEATURES = [
  {
    icon: Globe,
    floatClass: "float-a",
    gradient: "from-indigo-500/20 to-violet-600/20",
    border: "border-indigo-500/30",
    glow: "rgba(99,102,241,0.45)",
    iconColor: "text-indigo-400",
    title: "Custom Brand Portal",
    desc: "Professional public URLs with your own Brand Slug — e.g. /portal/yourbrand — shared directly with customers.",
    delay: "0s",
  },
  {
    icon: Bot,
    floatClass: "float-b",
    gradient: "from-emerald-500/20 to-teal-600/20",
    border: "border-emerald-500/30",
    glow: "rgba(16,185,129,0.45)",
    iconColor: "text-emerald-400",
    title: "AI Support Center",
    desc: "Train your own Gemini-powered AI Chatbot with a custom Knowledge Base for instant 24/7 customer support.",
    delay: "0.1s",
  },
  {
    icon: Server,
    floatClass: "float-c",
    gradient: "from-violet-500/20 to-purple-600/20",
    border: "border-violet-500/30",
    glow: "rgba(139,92,246,0.45)",
    iconColor: "text-violet-400",
    title: "SaaS Multi-Tenancy",
    desc: "Every seller gets a fully isolated dashboard, database, and API settings — complete data privacy by design.",
    delay: "0.15s",
  },
  {
    icon: BarChart3,
    floatClass: "float-d",
    gradient: "from-amber-500/20 to-orange-600/20",
    border: "border-amber-500/30",
    glow: "rgba(245,158,11,0.45)",
    iconColor: "text-amber-400",
    title: "Finance Analytics",
    desc: "Live Profit/Loss tracking, revenue charts, expense management, and exportable reports — all in real time.",
    delay: "0.2s",
  },
  {
    icon: LayoutGrid,
    floatClass: "float-e",
    gradient: "from-cyan-500/20 to-blue-600/20",
    border: "border-cyan-500/30",
    glow: "rgba(6,182,212,0.45)",
    iconColor: "text-cyan-400",
    title: "Smart Slot Management",
    desc: "Automated 5/5 or 6/6 slot tracking for Netflix, Prime & more. Full subscription lifecycle with expiry alerts.",
    delay: "0.25s",
  },
  {
    icon: Layers,
    floatClass: "float-f",
    gradient: "from-pink-500/20 to-rose-600/20",
    border: "border-pink-500/30",
    glow: "rgba(236,72,153,0.45)",
    iconColor: "text-pink-400",
    title: "Premium Customer Portal",
    desc: "Glassmorphism UI, copy-to-clipboard credentials, progress bars, and a built-in AI chatbot — all for your customers.",
    delay: "0.3s",
  },
  {
    icon: ShieldCheck,
    floatClass: "float-g",
    gradient: "from-slate-400/15 to-slate-600/15",
    border: "border-slate-600/40",
    glow: "rgba(148,163,184,0.35)",
    iconColor: "text-slate-300",
    title: "Security & Backup",
    desc: "Trash recovery for deleted subscriptions, employee role management, and OTP-secured account access.",
    delay: "0.35s",
  },
];

export function FeatureShowcase() {
  return (
    <div
      className="hidden lg:flex flex-col h-screen sticky top-0 overflow-hidden relative"
      style={{
        background: "linear-gradient(135deg, #060818 0%, #0c0e28 30%, #120b2e 60%, #0e0820 100%)",
      }}
    >
      {/* Background grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04]"
        style={{
          backgroundImage: "linear-gradient(rgba(99,102,241,1) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,1) 1px,transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Glow blobs */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/3 right-1/4 w-64 h-64 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-2/3 left-1/3 w-56 h-56 bg-emerald-600/6 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 px-8 pt-10 pb-6 shrink-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-semibold uppercase tracking-widest">
            Platform Features
          </span>
        </div>
        <h2 className="text-2xl font-bold text-white leading-tight mt-3">
          Everything you need to run<br />
          <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
            a subscription business.
          </span>
        </h2>
        <p className="text-slate-500 text-sm mt-2 leading-relaxed">
          The Subspot Pro packs enterprise-grade tools into one clean, dark dashboard.
        </p>
      </div>

      {/* Feature cards — scrollable */}
      <div className="relative z-10 flex-1 overflow-y-auto px-8 pb-8 space-y-3 scrollbar-dark">
        {FEATURES.map((f, i) => {
          const Icon = f.icon;
          return (
            <div
              key={i}
              className={`feat-card flex items-start gap-4 p-4 rounded-2xl border bg-gradient-to-br ${f.gradient} ${f.border} backdrop-blur-sm`}
              style={{ animationDelay: f.delay }}
            >
              {/* Floating icon */}
              <div
                className={`${f.floatClass} shrink-0 w-10 h-10 rounded-xl flex items-center justify-center`}
                style={{
                  background: `radial-gradient(circle, ${f.glow.replace("0.45", "0.15")} 0%, transparent 70%)`,
                  border: `1px solid ${f.glow.replace("0.45", "0.3")}`,
                  boxShadow: `0 0 16px -2px ${f.glow}`,
                }}
              >
                <Icon size={18} className={f.iconColor} />
              </div>
              <div className="min-w-0">
                <p className="text-white text-sm font-semibold leading-tight">{f.title}</p>
                <p className="text-slate-500 text-xs leading-relaxed mt-0.5">{f.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="relative z-10 px-8 py-5 border-t border-slate-800/50 shrink-0">
        <p className="text-[10px] text-slate-600 text-center">
          The Subspot Pro &copy; {new Date().getFullYear()} &middot; Powered by Nibir Nissan
        </p>
      </div>
    </div>
  );
}

export function FeatureShowcaseMobile() {
  return (
    <div className="lg:hidden mt-10 mb-6">
      <div className="text-center mb-5">
        <span className="px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 text-[10px] font-semibold uppercase tracking-widest">
          Why Choose Us?
        </span>
        <h3 className="text-lg font-bold text-white mt-3">
          Built for Subscription Sellers
        </h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FEATURES.map((f, i) => {
          const Icon = f.icon;
          return (
            <div
              key={i}
              className={`feat-card flex items-start gap-3 p-3.5 rounded-xl border bg-gradient-to-br ${f.gradient} ${f.border}`}
              style={{ animationDelay: `${i * 0.07}s` }}
            >
              <div
                className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ border: `1px solid ${f.glow.replace("0.45", "0.3")}` }}
              >
                <Icon size={14} className={f.iconColor} />
              </div>
              <div className="min-w-0">
                <p className="text-white text-xs font-semibold">{f.title}</p>
                <p className="text-slate-500 text-[11px] leading-relaxed mt-0.5 line-clamp-2">{f.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
