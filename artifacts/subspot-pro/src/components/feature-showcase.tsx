import { useState } from "react";
import {
  Bot, BookOpen, LayoutGrid, BarChart3, Layers, Server, ShieldCheck, Activity,
} from "lucide-react";

type Lang = "en" | "bn";

const FEATURES = [
  {
    icon: Bot,
    floatClass: "float-a",
    glow: "rgba(16,185,129,0.5)",
    iconColor: "text-emerald-400",
    badge: "AI Powered",
    title: "Smart AI Chatbot",
    titleSub: "Gemini Powered",
    descEn: "Your very own intelligent chatbot to instantly solve all technical issues your customers face — 24/7.",
    descBn: "আপনার কাস্টমারদের সব টেকনিক্যাল সমস্যার সমাধান দিতে এখন থাকছে নিজস্ব বুদ্ধিমতী চ্যাটবট।",
    delay: "0s",
  },
  {
    icon: BookOpen,
    floatClass: "float-b",
    glow: "rgba(99,102,241,0.5)",
    iconColor: "text-indigo-400",
    badge: "Automation",
    title: "Knowledge Base",
    titleSub: "& Troubleshooting",
    descEn: "Write solutions to common issues once, and the chatbot will use them to guide your customers automatically.",
    descBn: "কমন সমস্যাগুলোর সমাধান একবার লিখে দিন, চ্যাটবট তা দিয়েই কাস্টমারকে গাইড করবে।",
    delay: "0.07s",
  },
  {
    icon: LayoutGrid,
    floatClass: "float-c",
    glow: "rgba(6,182,212,0.5)",
    iconColor: "text-cyan-400",
    badge: "Netflix & Prime",
    title: "Shared Account Manager",
    titleSub: "5/5 Slots",
    descEn: "Netflix or Prime Video slot management is now effortless — with smart auto-fill logic built right in.",
    descBn: "নেটফ্লিক্স বা প্রাইম ভিডিওর স্লট ম্যানেজমেন্ট এখন পানির মতো সহজ, অটো-ফুল লজিকসহ।",
    delay: "0.14s",
  },
  {
    icon: BarChart3,
    floatClass: "float-d",
    glow: "rgba(245,158,11,0.5)",
    iconColor: "text-amber-400",
    badge: "Live Data",
    title: "Financial Analytics",
    titleSub: "Dashboard",
    descEn: "Track your live income, profit, and expenses at a glance — with beautiful real-time charts and reports.",
    descBn: "আপনার ব্যবসার লাইভ ইনকাম, লাভ এবং খরচের হিসাব এখন এক পলকেই দেখে নিন আকর্ষণীয় চার্টে।",
    delay: "0.21s",
  },
  {
    icon: Activity,
    floatClass: "float-e",
    glow: "rgba(59,130,246,0.5)",
    iconColor: "text-blue-400",
    badge: "6-Month Report",
    title: "Live Dashboard Analytics",
    titleSub: "",
    descEn: "View last 6 months of revenue reports, quick renewal actions, and active customer graphs — all at a glance.",
    descBn: "গত ৬ মাসের আয়ের রিপোর্ট, দ্রুত অ্যাকশন (Needs Renewal) এবং অ্যাক্টিভ কাস্টমার গ্রাফ দেখুন এক পলকে।",
    delay: "0.28s",
  },
  {
    icon: Layers,
    floatClass: "float-f",
    glow: "rgba(236,72,153,0.5)",
    iconColor: "text-pink-400",
    badge: "Glassmorphism",
    title: "Premium Customer Portal",
    titleSub: "",
    descEn: "An exclusive customer portal with glassmorphism design, one-click credential copy, and progress bars.",
    descBn: "কাস্টমারদের জন্য গ্লাসমরফিজম ডিজাইন, ওয়ান-ক্লিক কপি এবং প্রগ্রেস বার সমৃদ্ধ এক্সক্লুসিভ পোর্টাল।",
    delay: "0.35s",
  },
  {
    icon: Server,
    floatClass: "float-g",
    glow: "rgba(139,92,246,0.5)",
    iconColor: "text-violet-400",
    badge: "Isolated DB",
    title: "Multi-Tenant SaaS",
    titleSub: "Architecture",
    descEn: "Every seller gets their own isolated dashboard, database, and API settings — full control, full privacy.",
    descBn: "প্রতিটি সেলারের জন্য আলাদা ড্যাশবোর্ড এবং নিজস্ব API সেটিংস ব্যবহারের ফুল কন্ট্রোল।",
    delay: "0.42s",
  },
  {
    icon: ShieldCheck,
    floatClass: "float-a",
    glow: "rgba(148,163,184,0.4)",
    iconColor: "text-slate-300",
    badge: "Safe & Secure",
    title: "Security & Trash Recovery",
    titleSub: "",
    descEn: "Accidentally deleted something? Recover it from Trash anytime — with full encrypted data backup.",
    descBn: "ভুল করে কিছু ডিলিট করলেও ট্রাশ (Trash) থেকে ফিরে পাওয়ার নিশ্চয়তা এবং ফুল ডাটা ব্যাকআপ।",
    delay: "0.49s",
  },
];

function LangSwitcher({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div
      className="flex items-center gap-0 rounded-lg overflow-hidden shrink-0"
      style={{ border: "1px solid rgba(99,102,241,0.3)", background: "rgba(14,18,38,0.8)" }}
    >
      {(["en", "bn"] as Lang[]).map((l, idx) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest transition-all duration-200 ${
            idx === 0 ? "" : "border-l border-indigo-500/25"
          }`}
          style={
            lang === l
              ? {
                  background: "linear-gradient(90deg, rgba(99,102,241,0.35), rgba(139,92,246,0.35))",
                  color: "#c7d2fe",
                }
              : { color: "#64748b" }
          }
        >
          {l === "en" ? "EN" : "বাং"}
        </button>
      ))}
    </div>
  );
}

function FeatureCard({
  f,
  i,
  lang,
  compact = false,
}: {
  f: (typeof FEATURES)[0];
  i: number;
  lang: Lang;
  compact?: boolean;
}) {
  const Icon = f.icon;
  const desc = lang === "bn" ? f.descBn : f.descEn;

  return (
    <div
      className={`feat-card rounded-xl border overflow-hidden`}
      style={{
        borderColor: f.glow.replace("0.5", "0.22").replace("0.4", "0.22"),
        background: "linear-gradient(135deg, rgba(14,18,38,0.88) 0%, rgba(10,13,30,0.75) 100%)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        boxShadow: `0 0 0 1px ${f.glow.replace("0.5", "0.09").replace("0.4", "0.09")}, 0 3px 18px -6px ${f.glow.replace("0.5", "0.2").replace("0.4", "0.16")}`,
        animationDelay: compact ? `${i * 0.05}s` : f.delay,
      }}
    >
      {/* Top accent line */}
      <div
        className="h-[2px] w-full"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${f.glow.replace("0.5", "0.9").replace("0.4", "0.7")} 50%, transparent 100%)`,
        }}
      />

      <div className={`flex items-start gap-3 ${compact ? "p-3" : "p-3.5"}`}>
        {/* Floating icon */}
        <div
          className={`${f.floatClass} shrink-0 ${compact ? "w-8 h-8 rounded-lg" : "w-10 h-10 rounded-xl"} flex items-center justify-center`}
          style={{
            background: `radial-gradient(circle at 38% 38%, ${f.glow.replace("0.5", "0.22").replace("0.4", "0.18")} 0%, ${f.glow.replace("0.5", "0.04").replace("0.4", "0.04")} 70%)`,
            border: `1px solid ${f.glow.replace("0.5", "0.38").replace("0.4", "0.32")}`,
            boxShadow: `0 0 22px -4px ${f.glow}`,
          }}
        >
          <Icon size={compact ? 13 : 16} className={f.iconColor} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <p className={`text-white font-bold leading-tight ${compact ? "text-[11px]" : "text-[13px]"}`}>
              {f.title}
              {f.titleSub && (
                <span className="text-slate-400 font-normal ml-1 text-[11px]">{f.titleSub}</span>
              )}
            </p>
            {!compact && (
              <span
                className={`shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider ${f.iconColor}`}
                style={{
                  background: f.glow.replace("0.5", "0.11").replace("0.4", "0.09"),
                  border: `1px solid ${f.glow.replace("0.5", "0.28").replace("0.4", "0.24")}`,
                }}
              >
                {f.badge}
              </span>
            )}
          </div>
          <p
            className={`leading-relaxed text-slate-400 transition-all ${compact ? "text-[10.5px] line-clamp-2" : "text-[11.5px]"}`}
            style={{
              fontFamily: lang === "bn" ? "'Noto Sans Bengali', 'Inter', sans-serif" : "'Inter', sans-serif",
            }}
          >
            {desc}
          </p>
        </div>
      </div>
    </div>
  );
}

export function FeatureShowcase() {
  const [lang, setLang] = useState<Lang>("en");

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
            "linear-gradient(rgba(99,102,241,0.055) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,0.055) 1px,transparent 1px)",
          backgroundSize: "52px 52px",
        }}
      />

      {/* Ambient glow blobs */}
      <div className="absolute top-1/4 -left-16 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-0 w-72 h-72 bg-violet-600/8 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/3 w-56 h-56 bg-emerald-600/6 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 px-6 pt-6 pb-3 shrink-0">
        {/* Top row: badge + lang switcher */}
        <div className="flex items-center justify-between mb-3">
          <div
            className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.14em]"
            style={{
              background: "linear-gradient(90deg, rgba(99,102,241,0.2), rgba(139,92,246,0.2))",
              border: "1px solid rgba(99,102,241,0.35)",
              color: "#a5b4fc",
            }}
          >
            ✦ Why Subspot Pro?
          </div>
          <LangSwitcher lang={lang} setLang={setLang} />
        </div>

        {/* Headline — switches with language */}
        {lang === "en" ? (
          <h2 className="text-[21px] font-extrabold text-white leading-snug">
            Run your subscription business{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(90deg, #818cf8, #c084fc, #34d399)" }}
            >
              smarter.
            </span>
          </h2>
        ) : (
          <h2 className="text-[21px] font-extrabold text-white leading-snug">
            সাবস্ক্রিপশন ব্যবসা চালান{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(90deg, #818cf8, #c084fc, #34d399)" }}
            >
              আরও স্মার্টলি।
            </span>
          </h2>
        )}
        <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">
          The Subspot Pro — built exclusively for subscription resellers in Bangladesh.
        </p>
      </div>

      {/* Scrollable feature cards — key={lang} triggers fade-in-up on switch */}
      <div className="relative z-10 flex-1 overflow-y-auto px-6 pb-5 scrollbar-dark">
        <div key={lang} className="space-y-2">
          {FEATURES.map((f, i) => (
            <FeatureCard key={i} f={f} i={i} lang={lang} />
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="relative z-10 px-6 py-3 border-t border-white/[0.04] shrink-0 flex items-center justify-between">
        <p className="text-[10px] text-slate-700">&copy; {new Date().getFullYear()} The Subspot Pro</p>
        <p className="text-[10px] text-slate-700">Powered by Nibir Nissan</p>
      </div>
    </div>
  );
}

export function FeatureShowcaseMobile() {
  const [lang, setLang] = useState<Lang>("en");

  return (
    <div className="lg:hidden mt-10 mb-4">
      {/* Section header */}
      <div className="flex items-center justify-center gap-3 mb-4">
        <div
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest"
          style={{
            background: "linear-gradient(90deg, rgba(99,102,241,0.15), rgba(139,92,246,0.15))",
            border: "1px solid rgba(99,102,241,0.3)",
            color: "#a5b4fc",
          }}
        >
          ✦ Why Subspot Pro?
        </div>
        <LangSwitcher lang={lang} setLang={setLang} />
      </div>

      <div className="text-center mb-5">
        {lang === "en" ? (
          <h3 className="text-base font-extrabold text-white">
            The smartest platform for{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(90deg, #818cf8, #34d399)" }}
            >
              subscription resellers
            </span>
          </h3>
        ) : (
          <h3 className="text-base font-extrabold text-white">
            সাবস্ক্রিপশন ব্যবসার জন্য{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(90deg, #818cf8, #34d399)" }}
            >
              সেরা প্ল্যাটফর্ম
            </span>
          </h3>
        )}
        <p className="text-slate-600 text-xs mt-1">Built exclusively for subscription resellers</p>
      </div>

      {/* key={lang} forces remount → triggers feat-card fade-in-up on every switch */}
      <div key={lang} className="space-y-2.5">
        {FEATURES.map((f, i) => (
          <FeatureCard key={i} f={f} i={i} lang={lang} compact />
        ))}
      </div>
    </div>
  );
}
