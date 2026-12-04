import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useLocation } from "wouter";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import {
  ArrowRight,
  BarChart3,
  Bell,
  CheckCircle2,
  Clapperboard,
  KeyRound,
  LayoutGrid,
  LogIn,
  Menu,
  Music2,
  Phone,
  PlayCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tv,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Public front page for The Subspot Pro.
// Two colour themes are built in and follow the whole-system theme picked in
// Settings (<html data-theme="orange"> plus the "system-theme" event, set by
// lib/theme.ts). Preview any theme with ?theme=orange / ?theme=blue in the URL.
// ─────────────────────────────────────────────────────────────────────────────
type ThemeName = "blue" | "orange";
const LANDING_THEME: ThemeName = "blue";

const THEMES: Record<ThemeName, Record<string, string>> = {
  blue: {
    "--bg": "#060814",
    "--bg2": "#0b0d24",
    "--c1": "#6366f1", // indigo
    "--c2": "#8b5cf6", // violet
    "--c3": "#06b6d4", // cyan
    "--c1-rgb": "99,102,241",
    "--c2-rgb": "139,92,246",
    "--c3-rgb": "6,182,212",
    "--soft": "#a5b4fc",
  },
  orange: {
    "--bg": "#0d0704",
    "--bg2": "#1a0c05",
    "--c1": "#f97316", // orange
    "--c2": "#f43f5e", // rose
    "--c3": "#fbbf24", // amber
    "--c1-rgb": "249,115,22",
    "--c2-rgb": "244,63,94",
    "--c3-rgb": "251,191,36",
    "--soft": "#fdba74",
  },
};

function urlTheme(): ThemeName | null {
  try {
    const q = new URLSearchParams(window.location.search).get("theme");
    if (q === "blue" || q === "orange") return q;
  } catch {
    /* ignore */
  }
  return null;
}

function systemTheme(): ThemeName {
  try {
    if (document.documentElement.dataset.theme === "orange") return "orange";
  } catch {
    /* ignore */
  }
  return LANDING_THEME;
}

// Products come from the main seller's public portal endpoints.
const DEFAULT_SLUG = import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot";

interface ShopProduct {
  id: string;
  productName: string;
  description?: string;
  price: number;
  category?: string;
}

const BRAND_COLORS: Array<[string[], string]> = [
  [["netflix"], "#E50914"],
  [["prime", "amazon"], "#00A8E1"],
  [["spotify"], "#1DB954"],
  [["youtube"], "#FF0000"],
  [["hbo", "max"], "#9B5CFF"],
  [["disney", "hotstar"], "#3B82F6"],
  [["chatgpt", "gpt", "openai"], "#10A37F"],
  [["canva"], "#00C4CC"],
  [["vpn"], "#22C55E"],
];

function brandColor(name: string) {
  const n = name.toLowerCase();
  for (const [keys, c] of BRAND_COLORS) if (keys.some((k) => n.includes(k))) return c;
  return "var(--c1)";
}

function normalizeWa(phone: string): string {
  const d = (phone || "").replace(/\D/g, "");
  if (d.startsWith("01") && d.length === 11) return "88" + d;
  return d;
}

const taka = (n: number) => `৳${Number(n || 0).toLocaleString("en-US")}`;

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const CSS = `
.lp { background: radial-gradient(1200px 700px at 80% -10%, rgba(var(--c2-rgb),.22), transparent 60%),
                  radial-gradient(900px 600px at -10% 30%, rgba(var(--c3-rgb),.12), transparent 60%),
                  linear-gradient(180deg, var(--bg) 0%, var(--bg2) 50%, var(--bg) 100%); color:#e2e8f0; }
.lp-grid { background-image: linear-gradient(rgba(var(--c1-rgb),.06) 1px,transparent 1px),
                             linear-gradient(90deg,rgba(var(--c1-rgb),.06) 1px,transparent 1px);
           background-size:56px 56px; mask-image: radial-gradient(ellipse at 50% 20%, #000 30%, transparent 75%); }
.lp-grad-text { background: linear-gradient(100deg, var(--c3) 0%, var(--c1) 40%, var(--c2) 100%);
                -webkit-background-clip:text; background-clip:text; color:transparent; }
.lp-btn { background: linear-gradient(135deg, var(--c1), var(--c2)); color:#fff;
          box-shadow: 0 10px 30px -8px rgba(var(--c1-rgb),.7), inset 0 1px 0 rgba(255,255,255,.25);
          transition: transform .2s, box-shadow .2s; }
.lp-btn:hover { transform: translateY(-2px); box-shadow: 0 16px 40px -8px rgba(var(--c2-rgb),.8), inset 0 1px 0 rgba(255,255,255,.3); }
.lp-ghost { background: rgba(255,255,255,.04); border:1px solid rgba(var(--c1-rgb),.35); color: var(--soft);
            backdrop-filter: blur(12px); transition: all .2s; }
.lp-ghost:hover { background: rgba(var(--c1-rgb),.12); border-color: rgba(var(--c2-rgb),.6); color:#fff; transform: translateY(-2px); }
.lp-glass { background: linear-gradient(145deg, rgba(255,255,255,.06), rgba(255,255,255,.015));
            border:1px solid rgba(255,255,255,.08); backdrop-filter: blur(18px);
            box-shadow: 0 30px 60px -30px rgba(0,0,0,.8), inset 0 1px 0 rgba(255,255,255,.06); }
.lp-card { transition: transform .25s ease, box-shadow .25s ease, border-color .25s; transform-style: preserve-3d; }
.lp-card:hover { border-color: rgba(var(--c1-rgb),.45);
                 box-shadow: 0 30px 60px -25px rgba(var(--c1-rgb),.55), inset 0 1px 0 rgba(255,255,255,.08); }
.lp-icon { background: linear-gradient(135deg, rgba(var(--c1-rgb),.25), rgba(var(--c2-rgb),.25));
           border:1px solid rgba(var(--c1-rgb),.4); color: var(--soft);
           box-shadow: 0 8px 24px -8px rgba(var(--c1-rgb),.6); transform: translateZ(30px); }
.lp-orb { position:absolute; border-radius:9999px; filter: blur(60px); pointer-events:none; }
@keyframes lp-float { 0%,100% { transform: translateY(0) rotate(var(--r,0deg)); } 50% { transform: translateY(-14px) rotate(var(--r,0deg)); } }
@keyframes lp-spin { to { transform: rotate(360deg); } }
@keyframes lp-pulse { 0%,100% { opacity:.55 } 50% { opacity:1 } }
@keyframes lp-up { from { opacity:0; transform: translateY(24px) } to { opacity:1; transform:none } }
.lp-float { animation: lp-float 6s ease-in-out infinite; }
.lp-reveal { opacity:0; }
.lp-reveal.in { animation: lp-up .7s cubic-bezier(.2,.7,.2,1) forwards; }
.lp-ring { background: conic-gradient(from 0deg, transparent, rgba(var(--c1-rgb),.7), transparent 40%);
           animation: lp-spin 8s linear infinite; }
@media (prefers-reduced-motion: reduce) { .lp-float, .lp-ring { animation:none } .lp-reveal { opacity:1 } .lp-reveal.in { animation:none } }
`;

// Fade sections in as they scroll into view.
function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`lp-reveal ${inView ? "in" : ""} ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

// Card that tilts in 3D toward the mouse.
function TiltCard({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg) translateY(-6px)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = "";
  };
  return (
    <div ref={ref} onMouseMove={onMove} onMouseLeave={onLeave} className={`lp-glass lp-card rounded-2xl ${className}`} style={style}>
      {children}
    </div>
  );
}

const FEATURES = [
  { icon: LayoutGrid, title: "Shared account manager", desc: "Fill Netflix and Prime Video profiles slot by slot. See which accounts have space at a glance." },
  { icon: Bell, title: "Renewal tracking", desc: "Know who expires today, this week and who still needs a reminder. Never miss a renewal again." },
  { icon: KeyRound, title: "Sign-in & household codes", desc: "Find the latest Netflix code or household link for any account in seconds, without opening every inbox." },
  { icon: BarChart3, title: "Live finance dashboard", desc: "Income, cost and profit for every month, with clear charts and six months of history." },
  { icon: Users, title: "Customer portal", desc: "Customers type their phone number to see their plan, expiry date and get their code themselves." },
  { icon: ShieldCheck, title: "Safe by default", desc: "Every seller's data is kept separate, and deleted items can be restored from Trash." },
];

const SERVICES = [
  { icon: Tv, name: "Netflix", tint: "#e50914" },
  { icon: PlayCircle, name: "Prime Video", tint: "#00a8e1" },
  { icon: Clapperboard, name: "HBO Max", tint: "#9b5cff" },
  { icon: Music2, name: "Spotify", tint: "#1db954" },
  { icon: ShieldCheck, name: "VPN", tint: "#22c55e" },
];

export default function Landing() {
  const [, setLocation] = useLocation();
  const [theme, setTheme] = useState<ThemeName>(() => urlTheme() ?? systemTheme());

  // Follow the system theme when it is applied or changed.
  useEffect(() => {
    if (urlTheme()) return;
    const sync = () => setTheme(systemTheme());
    sync();
    window.addEventListener("system-theme", sync);
    return () => window.removeEventListener("system-theme", sync);
  }, []);
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [wa, setWa] = useState("");
  const [category, setCategory] = useState("all");

  useEffect(() => {
    let alive = true;
    const get = (path: string) =>
      fetch(`${BASE}/api/portal/${DEFAULT_SLUG}/${path}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([get("info"), get("products")]).then(([info, prods]) => {
      if (!alive) return;
      if (info) {
        setWa(normalizeWa(info.phone || ""));
      }
      setProducts(Array.isArray(prods) ? prods : []);
    });
    return () => {
      alive = false;
    };
  }, []);

  const categories = [...new Set((products ?? []).map((p) => p.category).filter(Boolean))] as string[];
  const shown = (products ?? []).filter((p) => category === "all" || p.category === category);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const goSignIn = () => setLocation("/login");
  const customerHref = `${BASE}/customer`;
  const jump = (id: string) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="lp min-h-screen relative overflow-x-hidden" style={THEMES[theme] as CSSProperties}>
      <style>{CSS}</style>
      <div className="lp-grid absolute inset-x-0 top-0 h-[1100px] pointer-events-none" />

      {/* ── Nav ── */}
      <header
        className="fixed top-0 inset-x-0 z-50 transition-all"
        style={{
          background: scrolled ? "rgba(8,8,20,.72)" : "transparent",
          backdropFilter: scrolled ? "blur(16px)" : "none",
          borderBottom: scrolled ? "1px solid rgba(255,255,255,.06)" : "1px solid transparent",
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="flex items-center gap-2.5 min-w-0">
            <img src={logoImg} alt="" className="w-9 h-9 rounded-xl object-contain shrink-0" style={{ boxShadow: "0 0 24px rgba(var(--c1-rgb),.5)" }} />
            <span className="font-extrabold tracking-tight text-white truncate">
              The Subspot <span className="lp-grad-text">Pro</span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-400">
            <button onClick={() => jump("features")} className="hover:text-white transition-colors">Features</button>
            <button onClick={() => jump("how")} className="hover:text-white transition-colors">How it works</button>
            <button onClick={() => jump("shop")} className="hover:text-white transition-colors">Products</button>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <a href={customerHref} className="lp-ghost rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-2">
              <Phone size={14} /> Are you a customer?
            </a>
            <button onClick={goSignIn} className="lp-btn rounded-xl px-5 py-2 text-sm font-bold flex items-center gap-2">
              <LogIn size={15} /> Sign In
            </button>
          </div>

          <button className="md:hidden lp-ghost rounded-lg p-2" onClick={() => setMenuOpen((v) => !v)} aria-label="Menu">
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden px-4 pb-4 pt-1 space-y-2" style={{ background: "rgba(8,8,20,.95)" }}>
            <button onClick={() => jump("features")} className="block w-full text-left py-2 text-slate-300">Features</button>
            <button onClick={() => jump("how")} className="block w-full text-left py-2 text-slate-300">How it works</button>
            <button onClick={() => jump("shop")} className="block w-full text-left py-2 text-slate-300">Products</button>
            <a href={customerHref} className="lp-ghost rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2">
              <Phone size={14} /> Are you a customer?
            </a>
            <button onClick={goSignIn} className="lp-btn w-full rounded-xl px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2">
              <LogIn size={15} /> Sign In
            </button>
          </div>
        )}
      </header>

      {/* ── Hero ── */}
      <section className="relative pt-32 sm:pt-36 pb-20 px-4 sm:px-6">
        <div className="lp-orb w-[420px] h-[420px] -top-20 right-[-120px]" style={{ background: "rgba(var(--c2-rgb),.35)" }} />
        <div className="lp-orb w-[360px] h-[360px] top-[380px] left-[-160px]" style={{ background: "rgba(var(--c3-rgb),.22)" }} />

        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-14 items-center relative">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold tracking-wide lp-ghost">
                <Sparkles size={12} /> Subscription business, on autopilot
              </span>
            </Reveal>
            <Reveal delay={80}>
              <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05] text-white">
                Run every <span className="lp-grad-text">shared subscription</span> from one place.
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="mt-5 text-base sm:text-lg text-slate-400 max-w-xl leading-relaxed">
                Track customers, fill account slots, catch renewals and pull Netflix codes in seconds.
                Built for subscription sellers in Bangladesh.
              </p>
            </Reveal>
            <Reveal delay={240}>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <button onClick={goSignIn} className="lp-btn rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                  Sign In <ArrowRight size={17} />
                </button>
                <a href={customerHref} className="lp-ghost rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                  <Phone size={16} /> I'm a customer
                </a>
              </div>
            </Reveal>
            <Reveal delay={320}>
              <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-400">
                {["Netflix & Prime slots", "Renewal reminders", "Customer self-service"].map((t) => (
                  <span key={t} className="flex items-center gap-1.5">
                    <CheckCircle2 size={15} style={{ color: "var(--c3)" }} /> {t}
                  </span>
                ))}
              </div>
            </Reveal>
          </div>

          {/* 3D dashboard mock with floating icons */}
          <Reveal delay={200} className="relative">
            <HeroVisual />
          </Reveal>
        </div>
      </section>

      {/* ── Services strip ── */}
      <section className="px-4 sm:px-6 pb-8">
        <div className="max-w-5xl mx-auto lp-glass rounded-2xl px-6 py-5 flex flex-wrap justify-center gap-x-10 gap-y-4">
          {SERVICES.map((s) => (
            <div key={s.name} className="flex items-center gap-2.5 text-slate-300 font-semibold text-sm">
              <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${s.tint}22`, color: s.tint, border: `1px solid ${s.tint}55` }}>
                <s.icon size={16} />
              </span>
              {s.name}
            </div>
          ))}
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="px-4 sm:px-6 py-24 scroll-mt-16">
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <SectionHead kicker="Features" title={<>Everything a seller needs, <span className="lp-grad-text">nothing extra</span></>}
              sub="The tools you use every day to keep customers happy and accounts organised." />
          </Reveal>
          <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 70}>
                <TiltCard className="p-6 h-full">
                  <div className="lp-icon w-12 h-12 rounded-xl flex items-center justify-center">
                    <f.icon size={22} />
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-white">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{f.desc}</p>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how" className="px-4 sm:px-6 py-24 scroll-mt-16 relative">
        <div className="lp-orb w-[380px] h-[380px] top-10 right-[-140px]" style={{ background: "rgba(var(--c1-rgb),.2)" }} />
        <div className="max-w-6xl mx-auto relative">
          <Reveal>
            <SectionHead kicker="How it works" title={<>From sale to renewal in <span className="lp-grad-text">three steps</span></>} />
          </Reveal>
          <div className="mt-14 grid md:grid-cols-3 gap-5">
            {[
              { n: "01", icon: Users, t: "Add the customer", d: "Pick the service and account, and the next free slot is filled for you." },
              { n: "02", icon: Bell, t: "Get renewal alerts", d: "The dashboard lists who is due, so you can message them before they expire." },
              { n: "03", icon: Zap, t: "Solve codes fast", d: "Search by email or phone and get the sign-in code or household link at once." },
            ].map((s, i) => (
              <Reveal key={s.n} delay={i * 90}>
                <TiltCard className="p-7 h-full relative overflow-hidden">
                  <span className="absolute -top-3 right-4 text-7xl font-black lp-grad-text opacity-20 select-none">{s.n}</span>
                  <div className="lp-icon w-11 h-11 rounded-xl flex items-center justify-center"><s.icon size={20} /></div>
                  <h3 className="mt-5 text-lg font-bold text-white">{s.t}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{s.d}</p>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Customer CTA ── */}
      <section className="px-4 sm:px-6 py-16">
        <Reveal>
          <div className="max-w-5xl mx-auto relative rounded-3xl p-[1px] overflow-hidden">
            <div className="lp-ring absolute -inset-[60%]" />
            <div className="relative rounded-3xl px-6 sm:px-12 py-12 grid md:grid-cols-[1.3fr_1fr] gap-8 items-center" style={{ background: "linear-gradient(135deg, var(--bg2), var(--bg))" }}>
              <div>
                <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "var(--c3)" }}>For customers</span>
                <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Already subscribed with us?</h2>
                <p className="mt-3 text-slate-400 leading-relaxed">
                  Open the customer portal, type the phone number you bought with, and see your plan, expiry date and sign-in code.
                </p>
                <a href={customerHref} className="lp-btn inline-flex mt-7 rounded-2xl px-7 py-3.5 font-bold items-center gap-2">
                  <Phone size={16} /> Go to customer portal <ArrowRight size={16} />
                </a>
              </div>
              <div className="lp-glass rounded-2xl p-5 lp-float" style={{ ["--r" as string]: "-2deg" }}>
                <p className="text-xs text-slate-500 font-semibold">Phone number</p>
                <div className="mt-2 rounded-xl px-4 py-3 text-slate-300 font-mono text-sm" style={{ background: "rgba(0,0,0,.35)", border: "1px solid rgba(var(--c1-rgb),.3)" }}>
                  01XXXXXXXXX
                </div>
                <div className="mt-4 rounded-xl p-4" style={{ background: "rgba(var(--c1-rgb),.12)", border: "1px solid rgba(var(--c1-rgb),.3)" }}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-white flex items-center gap-2"><Tv size={15} style={{ color: "#e50914" }} /> Netflix Premium</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(34,197,94,.15)", color: "#4ade80" }}>Active</span>
                  </div>
                  <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-2/3 rounded-full" style={{ background: "linear-gradient(90deg, var(--c3), var(--c1))" }} />
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">18 days left</p>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Products (live from Shop Manager) ── */}
      <section id="shop" className="px-4 sm:px-6 py-24 scroll-mt-16">
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <SectionHead kicker="Products" title={<>Pick your <span className="lp-grad-text">plan</span></>}
              sub="Choose a package and order on WhatsApp. Already a customer? Check your subscription in the customer portal." />
          </Reveal>

          {products && products.length > 0 ? (
            <>
              {categories.length > 1 && (
                <div className="mt-10 flex gap-2 overflow-x-auto pb-1 justify-start sm:justify-center">
                  {["all", ...categories].map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategory(c)}
                      className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${category === c ? "lp-btn" : "lp-ghost"}`}
                    >
                      {c === "all" ? "All" : c}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {shown.map((p, i) => {
                  const c = brandColor(p.productName);
                  return (
                    <Reveal key={p.id} delay={Math.min(i, 6) * 60}>
                      <TiltCard className="p-6 h-full flex flex-col">
                        <div className="flex items-start gap-3">
                          <div
                            className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-white font-black text-lg"
                            style={{ background: c, boxShadow: `0 12px 28px -10px ${c}`, transform: "translateZ(30px)" }}
                          >
                            {p.productName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-white leading-snug">{p.productName}</h3>
                            {p.category && <p className="text-xs text-slate-500 mt-0.5">{p.category}</p>}
                          </div>
                        </div>
                        {p.description && (
                          <p className="mt-4 text-sm text-slate-400 leading-relaxed whitespace-pre-line line-clamp-4">{p.description}</p>
                        )}
                        <div className="mt-auto pt-5 flex items-center justify-between gap-3">
                          <span className="text-2xl font-extrabold lp-grad-text">{taka(p.price)}</span>
                          {wa ? (
                            <a
                              href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hello, I want to order ${p.productName} (${taka(p.price)}).`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="lp-btn rounded-xl px-4 py-2 text-sm font-bold flex items-center gap-1.5"
                            >
                              <ShoppingBag size={14} /> Order
                            </a>
                          ) : (
                            <a href={customerHref} className="lp-ghost rounded-xl px-4 py-2 text-sm font-bold">Details</a>
                          )}
                        </div>
                      </TiltCard>
                    </Reveal>
                  );
                })}
              </div>
            </>
          ) : (
          <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SERVICES.slice(0, 4).map((s, i) => (
              <Reveal key={s.name} delay={i * 70}>
                <TiltCard className="p-6 h-full">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: `${s.tint}22`, color: s.tint, border: `1px solid ${s.tint}55`, transform: "translateZ(30px)" }}>
                    <s.icon size={22} />
                  </div>
                  <h3 className="mt-5 font-bold text-white">{s.name}</h3>
                  <div className="mt-3 space-y-2">
                    <div className="h-2.5 rounded-full bg-white/10 w-3/4" />
                    <div className="h-2.5 rounded-full bg-white/5 w-1/2" />
                  </div>
                  <div className="mt-5 flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--soft)" }}>
                    <ShoppingBag size={13} /> {products === null ? "Loading…" : "Coming soon"}
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
          )}
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section className="px-4 sm:px-6 pb-24">
        <Reveal>
          <div className="max-w-4xl mx-auto text-center lp-glass rounded-3xl px-6 py-14 relative overflow-hidden">
            <div className="lp-orb w-[300px] h-[300px] -top-24 left-1/2 -translate-x-1/2" style={{ background: "rgba(var(--c2-rgb),.35)" }} />
            <h2 className="relative text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Ready to manage smarter?</h2>
            <p className="relative mt-3 text-slate-400">Sign in to your panel, or create a new seller account in a minute.</p>
            <div className="relative mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <button onClick={goSignIn} className="lp-btn rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                <LogIn size={16} /> Sign In
              </button>
              <button onClick={() => setLocation("/register")} className="lp-ghost rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                Create a new account <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-white/5 px-4 sm:px-6 py-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} The Subspot Pro · Powered by Nibir Nissan</span>
          <div className="flex gap-5">
            <a href={customerHref} className="hover:text-slate-300">Customer portal</a>
            <button onClick={goSignIn} className="hover:text-slate-300">Sign In</button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SectionHead({ kicker, title, sub }: { kicker: string; title: ReactNode; sub?: string }) {
  return (
    <div className="text-center max-w-2xl mx-auto">
      <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "var(--c3)" }}>{kicker}</span>
      <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-white tracking-tight">{title}</h2>
      {sub && <p className="mt-4 text-slate-400">{sub}</p>}
    </div>
  );
}

function HeroVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${(10 - y * 8).toFixed(2)}deg) rotateY(${(-14 + x * 10).toFixed(2)}deg)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  const bars = [38, 52, 46, 64, 58, 82];
  const floaters: { icon: typeof Tv; color: string; style: CSSProperties; delay: string }[] = [
    { icon: Tv, color: "#e50914", style: { top: "-6%", left: "-4%" }, delay: "0s" },
    { icon: PlayCircle, color: "#00a8e1", style: { top: "12%", right: "-6%" }, delay: "1.2s" },
    { icon: Music2, color: "#1db954", style: { bottom: "4%", left: "-8%" }, delay: "2.1s" },
    { icon: KeyRound, color: "var(--c3)", style: { bottom: "-8%", right: "10%" }, delay: "0.6s" },
    { icon: Wallet, color: "var(--c2)", style: { top: "44%", left: "-12%" }, delay: "1.6s" },
  ];

  return (
    <div className="relative mx-auto max-w-[520px]" style={{ perspective: "1400px" }} onMouseMove={onMove} onMouseLeave={onLeave}>
      <div
        ref={ref}
        className="relative transition-transform duration-300 ease-out"
        style={{ transformStyle: "preserve-3d", transform: "rotateX(10deg) rotateY(-14deg)" }}
      >
        {/* Main dashboard card */}
        <div className="lp-glass rounded-3xl p-5 sm:p-6" style={{ boxShadow: "0 60px 100px -40px rgba(var(--c1-rgb),.6), 0 0 0 1px rgba(var(--c1-rgb),.25), inset 0 1px 0 rgba(255,255,255,.08)" }}>
          <div className="flex items-center justify-between">
            <div className="flex gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-400/70" />
            </div>
            <span className="text-[11px] text-slate-500 font-semibold">Dashboard</span>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3" style={{ transform: "translateZ(40px)" }}>
            {[
              { l: "Active", v: "99", c: "var(--c3)" },
              { l: "Due soon", v: "12", c: "var(--c2)" },
              { l: "Revenue", v: "৳48k", c: "var(--c1)" },
            ].map((s) => (
              <div key={s.l} className="rounded-xl p-3" style={{ background: "rgba(0,0,0,.3)", border: "1px solid rgba(255,255,255,.06)" }}>
                <p className="text-[10px] text-slate-500 font-semibold">{s.l}</p>
                <p className="text-xl font-extrabold mt-0.5" style={{ color: s.c }}>{s.v}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl p-4" style={{ background: "rgba(0,0,0,.3)", border: "1px solid rgba(255,255,255,.06)", transform: "translateZ(25px)" }}>
            <div className="flex items-center gap-2">
              <p className="text-[11px] text-slate-400 font-semibold">Last 6 months</p>
              <span className="text-[10px] font-bold" style={{ color: "#4ade80" }}>+18%</span>
            </div>
            <div className="mt-3 flex items-end gap-2 h-24">
              {bars.map((h, i) => (
                <div key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%`, background: "linear-gradient(180deg, var(--c2), var(--c1))", opacity: 0.55 + i * 0.08 }} />
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2" style={{ transform: "translateZ(15px)" }}>
            {[
              { n: "Netflix · Profile 3", s: "Expires in 2 days", c: "#f59e0b" },
              { n: "Prime Video · Slot 1", s: "Renewed", c: "#4ade80" },
            ].map((r) => (
              <div key={r.n} className="flex items-center justify-between rounded-lg px-3 py-2.5" style={{ background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.05)" }}>
                <span className="text-xs text-slate-300 font-semibold">{r.n}</span>
                <span className="text-[10px] font-bold" style={{ color: r.c }}>{r.s}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Floating code card */}
        <div
          className="absolute -right-4 sm:-right-10 top-[38%] lp-glass rounded-2xl px-4 py-3 lp-float"
          style={{ transform: "translateZ(90px)", ["--r" as string]: "4deg", animationDelay: ".8s", boxShadow: "0 25px 50px -20px rgba(var(--c2-rgb),.7)" } as CSSProperties}
        >
          <p className="text-[10px] text-slate-500 font-semibold flex items-center gap-1"><KeyRound size={10} /> Sign-in code</p>
          <p className="text-xl font-black tracking-[0.25em] lp-grad-text">4827</p>
        </div>
      </div>

      {/* Floating service icons */}
      {floaters.map((f, i) => (
        <div
          key={i}
          className="absolute lp-float w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center lp-glass"
          style={{ ...f.style, animationDelay: f.delay, color: f.color, boxShadow: `0 18px 40px -14px ${f.color}`, ["--r" as string]: `${(i % 2 ? 1 : -1) * 8}deg` } as CSSProperties}
        >
          <f.icon size={22} />
        </div>
      ))}
    </div>
  );
}
