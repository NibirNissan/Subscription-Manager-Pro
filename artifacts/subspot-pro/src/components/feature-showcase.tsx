import {
  Bot, BookOpen, LayoutGrid, BarChart3, Layers, Server, ShieldCheck,
} from "lucide-react";

const FEATURES = [
  {
    icon: Bot,
    floatClass: "float-a",
    gradient: "from-emerald-500/15 to-teal-600/15",
    border: "border-emerald-500/25",
    glow: "rgba(16,185,129,0.5)",
    iconColor: "text-emerald-400",
    badge: "AI Powered",
    title: "Smart AI Chatbot",
    titleSub: "Gemini Powered",
    desc: "আপনার কাস্টমারদের সব টেকনিক্যাল সমস্যার সমাধান দিতে এখন থাকছে নিজস্ব বুদ্ধিমতী চ্যাটবট।",
    delay: "0s",
  },
  {
    icon: BookOpen,
    floatClass: "float-b",
    gradient: "from-indigo-500/15 to-violet-600/15",
    border: "border-indigo-500/25",
    glow: "rgba(99,102,241,0.5)",
    iconColor: "text-indigo-400",
    badge: "Automation",
    title: "Knowledge Base",
    titleSub: "& Troubleshooting",
    desc: "কমন সমস্যাগুলোর সমাধান একবার লিখে দিন, চ্যাটবট তা দিয়েই কাস্টমারকে গাইড করবে।",
    delay: "0.08s",
  },
  {
    icon: LayoutGrid,
    floatClass: "float-c",
    gradient: "from-cyan-500/15 to-blue-600/15",
    border: "border-cyan-500/25",
    glow: "rgba(6,182,212,0.5)",
    iconColor: "text-cyan-400",
    badge: "Netflix & Prime",
    title: "Shared Account Manager",
    titleSub: "5/5 Slots",
    desc: "নেটফ্লিক্স বা প্রাইম ভিডিওর স্লট ম্যানেজমেন্ট এখন পানির মতো সহজ, অটো-ফুল লজিকসহ।",
    delay: "0.16s",
  },
  {
    icon: BarChart3,
    floatClass: "float-d",
    gradient: "from-amber-500/15 to-orange-600/15",
    border: "border-amber-500/25",
    glow: "rgba(245,158,11,0.5)",
    iconColor: "text-amber-400",
    badge: "Live Data",
    title: "Financial Analytics",
    titleSub: "Dashboard",
    desc: "আপনার ব্যবসার লাইভ ইনকাম, লাভ এবং খরচের হিসাব এখন এক পলকেই দেখে নিন আকর্ষণীয় চার্টে।",
    delay: "0.24s",
  },
  {
    icon: Layers,
    floatClass: "float-e",
    gradient: "from-pink-500/15 to-rose-600/15",
    border: "border-pink-500/25",
    glow: "rgba(236,72,153,0.5)",
    iconColor: "text-pink-400",
    badge: "Glassmorphism",
    title: "Premium Customer Portal",
    titleSub: "",
    desc: "কাস্টমারদের জন্য গ্লাসমরফিজম ডিজাইন, ওয়ান-ক্লিক কপি এবং প্রগ্রেস বার সমৃদ্ধ এক্সক্লুসিভ পোর্টাল।",
    delay: "0.32s",
  },
  {
    icon: Server,
    floatClass: "float-f",
    gradient: "from-violet-500/15 to-purple-600/15",
    border: "border-violet-500/25",
    glow: "rgba(139,92,246,0.5)",
    iconColor: "text-violet-400",
    badge: "Isolated DB",
    title: "Multi-Tenant SaaS",
    titleSub: "Architecture",
    desc: "প্রতিটি সেলারের জন্য আলাদা ড্যাশবোর্ড এবং নিজস্ব API সেটিংস ব্যবহারের ফুল কন্ট্রোল।",
    delay: "0.40s",
  },
  {
    icon: ShieldCheck,
    floatClass: "float-g",
    gradient: "from-slate-400/10 to-slate-500/10",
    border: "border-slate-500/25",
    glow: "rgba(148,163,184,0.4)",
    iconColor: "text-slate-300",
    badge: "Safe & Secure",
    title: "Security & Trash Recovery",
    titleSub: "",
    desc: "ভুল করে কিছু ডিলিট করলেও ট্রাশ (Trash) থেকে ফিরে পাওয়ার নিশ্চয়তা এবং ফুল ডাটা ব্যাকআপ।",
    delay: "0.48s",
  },
];

function FeatureCard({ f, i, compact = false }: { f: typeof FEATURES[0]; i: number; compact?: boolean }) {
  const Icon = f.icon;
  return (
    <div
      className={`feat-card rounded-2xl border overflow-hidden ${f.border}`}
      style={{
        background: `linear-gradient(135deg, rgba(14,18,38,0.85) 0%, rgba(14,18,38,0.6) 100%)`,
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        boxShadow: `0 0 0 1px ${f.glow.replace("0.5","0.12")}, 0 4px 24px -8px ${f.glow.replace("0.5","0.2")}`,
        animationDelay: compact ? `${i * 0.06}s` : f.delay,
      }}
    >
      {/* top color line */}
      <div
        className="h-[2px] w-full"
        style={{
          background: `linear-gradient(90deg, transparent, ${f.glow.replace("0.5","0.8")}, transparent)`,
        }}
      />
      <div className={`flex items-start gap-3.5 ${compact ? "p-3.5" : "p-4"}`}>
        {/* Floating icon */}
        <div
          className={`${f.floatClass} shrink-0 ${compact ? "w-9 h-9 rounded-xl" : "w-11 h-11 rounded-2xl"} flex items-center justify-center`}
          style={{
            background: `radial-gradient(circle at 40% 40%, ${f.glow.replace("0.5","0.2")} 0%, ${f.glow.replace("0.5","0.05")} 70%)`,
            border: `1px solid ${f.glow.replace("0.5","0.35")}`,
            boxShadow: `0 0 20px -4px ${f.glow}`,
          }}
        >
          <Icon size={compact ? 15 : 18} className={f.iconColor} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <p className={`text-white font-bold leading-tight ${compact ? "text-xs" : "text-sm"}`}>
              {f.title}
              {f.titleSub && (
                <span className="text-slate-400 font-normal ml-1">{f.titleSub}</span>
              )}
            </p>
            {!compact && (
              <span
                className={`shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded-full uppercase tracking-wider ${f.iconColor}`}
                style={{
                  background: f.glow.replace("0.5","0.12"),
                  border: `1px solid ${f.glow.replace("0.5","0.3")}`,
                }}
              >
                {f.badge}
              </span>
            )}
          </div>
          <p
            className={`leading-relaxed text-slate-400 ${compact ? "text-[11px] line-clamp-2" : "text-[12.5px]"}`}
            style={{ fontFamily: "'Inter', 'Noto Sans Bengali', sans-serif" }}
          >
            {f.desc}
          </p>
        </div>
      </div>
    </div>
  );
}

export function FeatureShowcase() {
  return (
    <div
      className="hidden lg:flex flex-col h-screen sticky top-0 overflow-hidden relative"
      style={{
        background: "linear-gradient(160deg, #05070f 0%, #090b1e 25%, #0d0828 55%, #080520 80%, #060410 100%)",
      }}
    >
      {/* Grid overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(rgba(99,102,241,0.06) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,0.06) 1px,transparent 1px)",
          backgroundSize: "52px 52px",
        }}
      />

      {/* Ambient glow blobs */}
      <div className="absolute top-1/4 -left-12 w-72 h-72 bg-indigo-600/12 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-0 w-64 h-64 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 w-48 h-48 bg-emerald-600/7 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 px-7 pt-8 pb-5 shrink-0">
        <div className="flex items-center gap-2 mb-3">
          <div
            className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.15em]"
            style={{
              background: "linear-gradient(90deg, rgba(99,102,241,0.2), rgba(139,92,246,0.2))",
              border: "1px solid rgba(99,102,241,0.35)",
              color: "#a5b4fc",
            }}
          >
            ✦ Why Subspot Pro?
          </div>
        </div>
        <h2 className="text-[22px] font-extrabold text-white leading-snug">
          সাবস্ক্রিপশন ব্যবসা চালান<br />
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "linear-gradient(90deg, #818cf8, #c084fc, #34d399)" }}
          >
            আরও স্মার্টলি।
          </span>
        </h2>
        <p className="text-slate-500 text-xs mt-2 leading-relaxed">
          The Subspot Pro — built exclusively for subscription resellers in Bangladesh.
        </p>
      </div>

      {/* Scrollable cards */}
      <div className="relative z-10 flex-1 overflow-y-auto px-7 pb-7 space-y-2.5 scrollbar-dark">
        {FEATURES.map((f, i) => (
          <FeatureCard key={i} f={f} i={i} />
        ))}
      </div>

      {/* Footer */}
      <div className="relative z-10 px-7 py-4 border-t border-white/5 shrink-0 flex items-center justify-between">
        <p className="text-[10px] text-slate-700">
          &copy; {new Date().getFullYear()} The Subspot Pro
        </p>
        <p className="text-[10px] text-slate-700">Powered by Nibir Nissan</p>
      </div>
    </div>
  );
}

export function FeatureShowcaseMobile() {
  return (
    <div className="lg:hidden mt-10 mb-4">
      {/* Section header */}
      <div className="text-center mb-5">
        <div
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest mb-3"
          style={{
            background: "linear-gradient(90deg, rgba(99,102,241,0.15), rgba(139,92,246,0.15))",
            border: "1px solid rgba(99,102,241,0.3)",
            color: "#a5b4fc",
          }}
        >
          ✦ Why Subspot Pro?
        </div>
        <h3 className="text-base font-extrabold text-white">
          সাবস্ক্রিপশন ব্যবসার জন্য{" "}
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "linear-gradient(90deg, #818cf8, #34d399)" }}
          >
            সেরা প্ল্যাটফর্ম
          </span>
        </h3>
        <p className="text-slate-600 text-xs mt-1">Built exclusively for subscription resellers</p>
      </div>

      <div className="space-y-2.5">
        {FEATURES.map((f, i) => (
          <FeatureCard key={i} f={f} i={i} compact />
        ))}
      </div>
    </div>
  );
}
