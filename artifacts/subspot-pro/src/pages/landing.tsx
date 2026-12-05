import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useLocation } from "wouter";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  Clapperboard,
  KeyRound,
  LayoutGrid,
  LogIn,
  Menu,
  Music2,
  Phone,
  PlayCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Tv,
  Users,
  X,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Public front page for The Subspot Pro.
// Four colour themes are built in. Only the super admin picks the front-page
// theme (Settings → System Theme → Front page theme); GET /api/public/theme
// returns it as landingTheme, or "" to follow the super admin's panel theme.
// A visitor's own panel theme never changes this page.
// Preview any theme with ?theme=blue|orange|green|crimson in the URL.
// ─────────────────────────────────────────────────────────────────────────────
type ThemeName = "blue" | "orange" | "green" | "crimson";
const THEME_NAMES: ThemeName[] = ["blue", "orange", "green", "crimson"];
const LANDING_THEME: ThemeName = "blue";

const THEMES: Record<ThemeName, Record<string, string>> = {
  blue: {
    "--bg": "#060814",
    "--bg2": "#0b0d24",
    "--c1": "#6366f1",
    "--c2": "#8b5cf6",
    "--c3": "#06b6d4",
    "--c1-rgb": "99,102,241",
    "--c2-rgb": "139,92,246",
    "--c3-rgb": "6,182,212",
    "--soft": "#a5b4fc",
    "--surface-a": "rgba(24,26,48,.97)",
    "--surface-b": "rgba(12,13,28,.97)",
    "--header": "rgba(8,8,20,.72)",
    "--menu": "rgba(8,8,20,.96)",
  },
  // 60/30/10: warm brown-black base (60), warm copper surfaces (30),
  // orange → amber accent (10). No blue left anywhere.
  orange: {
    "--bg": "#130904",
    "--bg2": "#211007",
    "--c1": "#f97316",
    "--c2": "#ea580c",
    "--c3": "#fbbf24",
    "--c1-rgb": "249,115,22",
    "--c2-rgb": "234,88,12",
    "--c3-rgb": "251,191,36",
    "--soft": "#fdba74",
    "--surface-a": "rgba(52,27,13,.97)",
    "--surface-b": "rgba(27,13,6,.97)",
    "--header": "rgba(22,11,5,.78)",
    "--menu": "rgba(22,11,5,.97)",
  },
  // Neon green (reference video): green-black base (60), deep green glass
  // surfaces (30), lime accent (10).
  green: {
    "--bg": "#030a04",
    "--bg2": "#06140a",
    "--c1": "#9dff3a",
    "--c2": "#16a34a",
    "--c3": "#d9ff66",
    "--c1-rgb": "157,255,58",
    "--c2-rgb": "22,163,74",
    "--c3-rgb": "217,255,102",
    "--soft": "#c6f68d",
    "--surface-a": "rgba(14,30,16,.97)",
    "--surface-b": "rgba(5,14,7,.97)",
    "--header": "rgba(3,10,4,.78)",
    "--menu": "rgba(3,10,4,.97)",
  },
  // Crimson Noir: #02060E blue-black base, dark glass surfaces, #C50337 crimson.
  crimson: {
    "--bg": "#02060e",
    "--bg2": "#0b0610",
    "--c1": "#e0103f",
    "--c2": "#c50337",
    "--c3": "#ff4d6d",
    "--c1-rgb": "224,16,63",
    "--c2-rgb": "197,3,55",
    "--c3-rgb": "255,77,109",
    "--soft": "#fda4af",
    "--surface-a": "rgba(22,10,18,.97)",
    "--surface-b": "rgba(6,6,12,.97)",
    "--header": "rgba(2,6,14,.8)",
    "--menu": "rgba(2,6,14,.97)",
  },
};

// Dot colours of the 3D particle cloud, per theme.
const PARTICLE_COLORS: Record<ThemeName, [string, string]> = {
  blue: ["#818cf8", "#22d3ee"],
  orange: ["#fb923c", "#fde047"],
  green: ["#9dff3a", "#e2ff8a"],
  crimson: ["#ff2d55", "#ff9aae"],
};

// Server names ("indigo" for blue) → front-page theme.
function toThemeName(t: unknown): ThemeName | null {
  if (t === "indigo" || t === "blue") return "blue";
  return THEME_NAMES.includes(t as ThemeName) ? (t as ThemeName) : null;
}
const THEME_CACHE = "landing_theme";

function urlTheme(): ThemeName | null {
  try {
    const q = new URLSearchParams(window.location.search).get("theme");
    if (q && THEME_NAMES.includes(q as ThemeName)) return q as ThemeName;
  } catch {
    /* ignore */
  }
  return null;
}

// Last front-page theme seen, so a repeat visit has no colour flash.
function cachedTheme(): ThemeName {
  try {
    return toThemeName(localStorage.getItem(THEME_CACHE)) ?? LANDING_THEME;
  } catch {
    return LANDING_THEME;
  }
}

// Products come from the main seller's public portal endpoints.
const DEFAULT_SLUG = import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot";
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface ShopProduct {
  id: string;
  productName: string;
  description?: string;
  price: number;
  category?: string;
  imageUrl?: string;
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
  return "#8b5cf6";
}

function normalizeWa(phone: string): string {
  const d = (phone || "").replace(/\D/g, "");
  if (d.startsWith("01") && d.length === 11) return "88" + d;
  return d;
}

const taka = (n: number) => `৳${Number(n || 0).toLocaleString("en-US")}`;

const reducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

// Eased scroll used by the nav links, so jumps glide instead of snapping.
function glideTo(targetY: number) {
  const startY = window.scrollY;
  const dist = targetY - startY;
  if (reducedMotion() || Math.abs(dist) < 4) {
    window.scrollTo(0, targetY);
    return;
  }
  const dur = Math.min(1400, 550 + Math.abs(dist) * 0.22);
  const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
  const t0 = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / dur);
    window.scrollTo(0, startY + dist * ease(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Writes the element's scroll progress (0 → 1) into a CSS variable on it,
// without re-rendering React. "through": while it crosses the viewport.
// "leave": from its top at the viewport top until it has scrolled away.
// "enter": from its top at the viewport bottom until it is fully in view.
function useScrollVar<T extends HTMLElement>(name = "--p", mode: "through" | "leave" | "enter" = "through") {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p =
        mode === "leave"
          ? -r.top / Math.max(1, r.height)
          : mode === "enter"
            ? (vh - r.top) / Math.max(1, Math.min(r.height, vh))
            : (vh - r.top) / (vh + r.height);
      el.style.setProperty(name, Math.max(0, Math.min(1, p)).toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [name, mode]);
  return ref;
}

const CSS = `
.lp { background: radial-gradient(1100px 650px at 78% -6%, rgba(var(--c1-rgb),.16), transparent 62%),
                  linear-gradient(180deg, var(--bg) 0%, var(--bg2) 45%, var(--bg) 100%); color:#e2e8f0; }
.lp[data-tone="orange"] { color:#f3e7dc; }
.lp[data-tone="orange"] .text-slate-300 { color:#ead9c8; }
.lp[data-tone="orange"] .text-slate-400 { color:#c4ab95; }
.lp[data-tone="orange"] .text-slate-500 { color:#937a66; }
.lp[data-tone="orange"] .lp-ghost { background: rgba(var(--c1-rgb),.06); border-color: rgba(var(--c1-rgb),.22); color:#f3e7dc; }
.lp[data-tone="green"] { color:#e3f2e1; }
.lp[data-tone="green"] .text-slate-300 { color:#d5e8d4; }
.lp[data-tone="green"] .text-slate-400 { color:#9fb8a0; }
.lp[data-tone="green"] .text-slate-500 { color:#6f876f; }
.lp[data-tone="green"] .lp-ghost { background: rgba(var(--c1-rgb),.05); border-color: rgba(var(--c1-rgb),.2); color:#e3f2e1; }
.lp[data-tone="green"] .lp-btn,
.lp[data-tone="green"] .lp-on-accent,
.lp[data-tone="green"] .lp-on-accent * { color:#04130a !important; }
.lp[data-tone="crimson"] .text-slate-400 { color:#a7a9b4; }
.lp[data-tone="crimson"] .text-slate-500 { color:#767987; }
.lp[data-tone="crimson"] .lp-ghost { background: rgba(255,255,255,.03); border-color: rgba(var(--c1-rgb),.22); }
.lp ::selection { background: rgba(var(--c1-rgb),.45); }
.lp-grid { background-image: linear-gradient(rgba(var(--c1-rgb),.07) 1px,transparent 1px),
                             linear-gradient(90deg,rgba(var(--c1-rgb),.07) 1px,transparent 1px);
           background-size:64px 64px; mask-image: radial-gradient(ellipse 70% 60% at 50% 30%, #000 20%, transparent 75%); }
.lp-grad-text { background: linear-gradient(100deg, var(--c3) 0%, var(--c1) 45%, var(--c2) 100%);
                -webkit-background-clip:text; background-clip:text; color:transparent; }
.lp-btn { background: linear-gradient(135deg, var(--c1), var(--c2)); color:#fff;
          box-shadow: 0 10px 30px -10px rgba(var(--c1-rgb),.8), inset 0 1px 0 rgba(255,255,255,.25);
          transition: transform .25s cubic-bezier(.2,.8,.2,1), box-shadow .25s; }
.lp-btn:hover { transform: translateY(-2px); box-shadow: 0 18px 40px -10px rgba(var(--c2-rgb),.85), inset 0 1px 0 rgba(255,255,255,.3); }
.lp-ghost { background: rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.1); color:#e2e8f0;
            backdrop-filter: blur(12px); transition: background .25s, border-color .25s, transform .25s; }
.lp-ghost:hover { background: rgba(var(--c1-rgb),.12); border-color: rgba(var(--c1-rgb),.55); }
.lp-lift:hover { transform: translateY(-2px); }
.lp-glass { background: linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02));
            border:1px solid rgba(255,255,255,.09); backdrop-filter: blur(18px);
            box-shadow: 0 30px 60px -30px rgba(0,0,0,.85), inset 0 1px 0 rgba(255,255,255,.07); }
.lp-plate { background: linear-gradient(160deg, var(--surface-a), var(--surface-b)); border:1px solid rgba(255,255,255,.09);
            box-shadow: 0 40px 80px -30px rgba(0,0,0,.9), inset 0 1px 0 rgba(255,255,255,.07); }
.lp-orb { position:absolute; border-radius:9999px; filter: blur(70px); pointer-events:none; }
.lp-kicker { font-size:12px; font-weight:700; letter-spacing:.18em; text-transform:uppercase; color: var(--c3); }

.lp-progress { transform-origin: 0 50%; transform: scaleX(var(--sp,0)); background: linear-gradient(90deg, var(--c3), var(--c1), var(--c2)); }

.lp-reveal { opacity:0; transform: translateY(36px) scale(.98); filter: blur(8px);
             transition: opacity .9s cubic-bezier(.2,.7,.2,1), transform .9s cubic-bezier(.2,.7,.2,1), filter .9s; }
.lp-reveal.in { opacity:1; transform:none; filter:none; }

.lp-word { display:inline-grid; vertical-align: bottom; overflow:hidden; height:1.12em; }
.lp-word > span { grid-area:1/1; white-space:nowrap; transition: transform .7s cubic-bezier(.7,0,.2,1), opacity .7s; }
.lp-word > span.up { transform: translateY(-105%); opacity:0; }
.lp-word > span.down { transform: translateY(105%); opacity:0; }

.lp-hero-copy { transform: translateY(calc(var(--p,0) * 70px)); opacity: calc(1 - var(--p,0) * 1.3); }
.lp-stage { perspective: 1800px; }
.lp-stack { transform-style: preserve-3d;
            transform: rotateX(calc(46deg - var(--p,0) * 30deg)) rotateZ(calc(-22deg + var(--p,0) * 16deg)) translateY(calc(var(--p,0) * -30px)); }
.lp-layer { position:absolute; inset:0; border-radius: 22px; }
.lp-l2 { transform: translate3d(calc(26px - var(--p,0) * 20px), calc(-34px + var(--p,0) * 26px), calc(110px - var(--p,0) * 70px)); }
.lp-l3 { transform: translate3d(calc(52px - var(--p,0) * 40px), calc(-68px + var(--p,0) * 52px), calc(220px - var(--p,0) * 140px)); }

@keyframes lp-marquee { to { transform: translateX(-50%); } }
.lp-marquee { mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent); }
.lp-marquee-track { animation: lp-marquee 34s linear infinite; width:max-content; }

.lp-feat { transition: opacity .5s; }
.lp-feat .lp-feat-bar { transform: scaleY(0); transform-origin: top; transition: transform .6s cubic-bezier(.2,.7,.2,1); }
.lp-feat.on .lp-feat-bar { transform: scaleY(1); }
.lp-shot { transition: opacity .55s, transform .7s cubic-bezier(.2,.7,.2,1), filter .55s; }
.lp-shot.off { opacity:0; transform: translateY(30px) rotateX(12deg) scale(.95); filter: blur(6px); pointer-events:none; }

.lp-line-fill { transform-origin: 0 50%; transform: scaleX(clamp(0, calc(var(--p,0) * 2.2 - .55), 1)); }
@media (max-width: 767px) { .lp-line-fill { transform-origin: 50% 0; transform: scaleY(clamp(0, calc(var(--p,0) * 2.2 - .55), 1)); } }

.lp-ticket { transition: transform .35s cubic-bezier(.2,.7,.2,1), box-shadow .35s, border-color .35s; }
.lp-ticket:hover { transform: translateY(-6px); border-color: rgba(var(--c1-rgb),.45);
                   box-shadow: 0 30px 60px -30px rgba(var(--c1-rgb),.6); }
@keyframes lp-shimmer { to { background-position: -200% 0; } }
.lp-shimmer { background: linear-gradient(90deg, rgba(255,255,255,.05) 25%, rgba(255,255,255,.13) 50%, rgba(255,255,255,.05) 75%);
              background-size: 200% 100%; animation: lp-shimmer 2.2s linear infinite; }

@keyframes lp-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-10px) } }
.lp-float { animation: lp-float 6s ease-in-out infinite; }
@keyframes lp-blink { 0%,100% { opacity:.35 } 50% { opacity:1 } }
.lp-blink { animation: lp-blink 1.8s ease-in-out infinite; }
@keyframes lp-spin { to { transform: rotate(360deg); } }
.lp-ring { background: conic-gradient(from 0deg, transparent, rgba(var(--c1-rgb),.75), transparent 40%); animation: lp-spin 9s linear infinite; }

/* hero headline lines slide apart as the hero scrolls away */
.lp-split { display:block; will-change: transform; }
.lp-split-l { transform: translateX(calc(var(--p,0) * -34vw)); }
.lp-split-r { transform: translateX(calc(var(--p,0) * 22vw)); }

/* fixed 3D particle cloud behind every section */
.lp-particles { position: fixed; inset: 0; z-index: 0; pointer-events: none; transition: opacity .5s; }

/* pinned statement: words light up one by one while you scroll */
.lp-sw { opacity: clamp(.12, calc(var(--w,0) * 1.4 * var(--n) - var(--i)), 1); transition: opacity .15s linear; }
.lp-beam { position:relative; flex: 0 0 auto; margin-top: 2.5rem; width:min(80vw,760px); height:28vh; pointer-events:none;
           transform: scaleY(clamp(.15, calc(var(--w,0) * 1.5), 1)); transform-origin: 50% 0;
           background: radial-gradient(ellipse 55% 100% at 50% 100%, rgba(var(--c1-rgb),.32), transparent 72%);
           clip-path: polygon(48.5% 0, 51.5% 0, 100% 100%, 0 100%); }
.lp-beam::before { content:""; position:absolute; left:50%; top:0; height:100%; width:2px; transform: translateX(-50%);
                   background: linear-gradient(180deg, var(--c3), rgba(var(--c1-rgb),.0)); box-shadow: 0 0 22px 2px rgba(var(--c1-rgb),.75); }
.lp-beam::after { content:""; position:absolute; left:15%; right:15%; bottom:-30px; height:60px; border-radius:50%;
                  background: rgba(var(--c1-rgb),.35); filter: blur(30px); }
.lp-beam-line { width:2px; height:110px; margin:0 auto; background: linear-gradient(180deg, transparent, var(--c1));
                box-shadow: 0 0 18px 1px rgba(var(--c1-rgb),.7); transform-origin: 50% 0;
                transform: scaleY(clamp(0, calc(var(--p,0) * 3 - .6), 1)); }

/* closing brand word: letters rise in one after another */
.lp-brand { font-size: clamp(3.4rem, 16.5vw, 15rem); overflow: hidden; }
.lp-brand-ch { display:inline-block; background: linear-gradient(180deg, #fff 10%, rgba(var(--c1-rgb),.25) 100%);
               -webkit-background-clip:text; background-clip:text; color:transparent;
               transform: translateY(calc((1 - clamp(0, calc(var(--p,0) * 1.5 - var(--i) * .07), 1)) * 105%)); }

/* scroll-following 3D membership card */
.lp > section, .lp > footer { position: relative; z-index: 1; }
.lp-fly { position: fixed; left: 0; top: 0; z-index: 0; pointer-events: none; will-change: transform, opacity; opacity: 0; }
.lp-fly-card { width: 230px; height: 145px; position: relative; transform-style: preserve-3d; }
.lp-fly-face { position: absolute; inset: 0; border-radius: 16px; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; }
.lp-fly-front { background: linear-gradient(135deg, var(--c3) -10%, var(--c1) 45%, var(--c2) 110%);
                box-shadow: inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25); }
.lp-fly-front::after { content:""; position:absolute; inset:-40% -60%; background: linear-gradient(105deg, transparent 40%, rgba(255,255,255,.38) 50%, transparent 60%);
                       transform: translateX(var(--shine, -30%)); }
.lp-fly-back { transform: rotateY(180deg); background: linear-gradient(160deg, var(--surface-a, #1b1b2e), var(--surface-b, #0c0c18)); border: 1px solid rgba(var(--c1-rgb),.35); }
.lp-fly-edge { position: absolute; inset: 0; border-radius: 16px; background: rgba(var(--c2-rgb), .9); }
.lp-fly-shadow { position:absolute; left: 10%; right: 10%; top: 115%; height: 30px; border-radius: 50%; background: rgba(var(--c1-rgb),.45); filter: blur(22px); }
@media (max-width: 767px) { .lp-fly-card { width: 150px; height: 95px; } .lp-fly-face, .lp-fly-edge { border-radius: 11px; } }
@media (prefers-reduced-motion: reduce) { .lp-fly { display: none; } }

@media (prefers-reduced-motion: reduce) {
  .lp-reveal { opacity:1; transform:none; filter:none; transition:none; }
  .lp-marquee-track, .lp-float, .lp-blink, .lp-ring, .lp-shimmer { animation:none; }
  .lp-hero-copy { transform:none; opacity:1; }
  .lp-split-l, .lp-split-r, .lp-brand-ch, .lp-beam, .lp-beam-line { transform:none; }
  .lp-sw { opacity:1; }
  .lp-statement { height:auto !important; }
  .lp-statement > div { position:relative; height:auto; padding: 7rem 0 16rem; }
}
`;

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
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`lp-reveal ${inView ? "in" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

const SERVICES = [
  { icon: Tv, name: "Netflix", tint: "#e50914" },
  { icon: PlayCircle, name: "Prime Video", tint: "#00a8e1" },
  { icon: Clapperboard, name: "HBO Max", tint: "#9b5cff" },
  { icon: Music2, name: "Spotify", tint: "#1db954" },
  { icon: ShieldCheck, name: "VPN", tint: "#22c55e" },
];

const ROTATING = [
  { w: "Netflix", c: "#ff4d57" },
  { w: "Prime Video", c: "#38bdf8" },
  { w: "Spotify", c: "#34d399" },
  { w: "HBO Max", c: "#a78bfa" },
];

export default function Landing() {
  const [, setLocation] = useLocation();
  const [theme, setTheme] = useState<ThemeName>(() => urlTheme() ?? cachedTheme());
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");
  const [products, setProducts] = useState<ShopProduct[] | null>(null);
  const [wa, setWa] = useState("");
  const [category, setCategory] = useState("all");
  const rootRef = useRef<HTMLDivElement>(null);

  // The super admin's front-page theme (landingTheme), else their panel theme.
  useEffect(() => {
    if (urlTheme()) return;
    fetch(`${BASE}/api/public/theme`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const t = toThemeName(d?.landingTheme) ?? toThemeName(d?.theme);
        if (!t) return;
        setTheme(t);
        try {
          localStorage.setItem(THEME_CACHE, t);
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    const get = (path: string) =>
      fetch(`${BASE}/api/portal/${DEFAULT_SLUG}/${path}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([get("info"), get("products")]).then(([info, prods]) => {
      if (!alive) return;
      if (info) setWa(normalizeWa(info.phone || ""));
      setProducts(Array.isArray(prods) ? prods : []);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Header state + top progress bar.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      rootRef.current?.style.setProperty("--sp", String(max > 0 ? window.scrollY / max : 0));
      setScrolled(window.scrollY > 12);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Highlight the nav link of the section in view.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    ["top", "features", "how", "shop"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  const categories = [...new Set((products ?? []).map((p) => p.category).filter(Boolean))] as string[];
  const shown = (products ?? []).filter((p) => category === "all" || p.category === category);

  const goSignIn = () => setLocation("/login");
  const customerHref = `${BASE}/client`;
  const jump = (id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) glideTo(el.getBoundingClientRect().top + window.scrollY - 72);
  };
  const NAV = [
    { id: "features", label: "Features" },
    { id: "how", label: "How it works" },
    { id: "shop", label: "Products" },
  ];

  return (
    <div ref={rootRef} className="lp min-h-screen relative overflow-x-clip" data-tone={theme} style={THEMES[theme] as CSSProperties}>
      <style>{CSS}</style>
      <div className="fixed top-0 inset-x-0 h-[2px] z-[60] lp-progress" />
      <ParticleField theme={theme} />
      <ScrollCard />

      {/* ── Nav ── */}
      <header
        className="fixed top-0 inset-x-0 z-50 transition-all duration-300"
        style={{
          background: scrolled ? "var(--header)" : "transparent",
          backdropFilter: scrolled ? "blur(16px) saturate(140%)" : "none",
          borderBottom: scrolled ? "1px solid rgba(255,255,255,.06)" : "1px solid transparent",
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button onClick={() => glideTo(0)} className="flex items-center gap-2.5 min-w-0">
            <img src={logoImg} alt="" className="w-9 h-9 rounded-xl object-contain shrink-0" style={{ boxShadow: "0 0 24px rgba(var(--c1-rgb),.5)" }} />
            <span className="font-extrabold tracking-tight text-white truncate">
              The Subspot <span className="lp-grad-text">Pro</span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1 text-sm rounded-full p-1 lp-ghost">
            {NAV.map((n) => (
              <button
                key={n.id}
                onClick={() => jump(n.id)}
                className="px-4 py-1.5 rounded-full transition-colors duration-300"
                style={{ color: active === n.id ? "#fff" : "rgb(148,163,184)", background: active === n.id ? "rgba(var(--c1-rgb),.25)" : "transparent" }}
              >
                {n.label}
              </button>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <a href={customerHref} className="lp-ghost lp-lift rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-2">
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
          <div className="md:hidden px-4 pb-4 pt-1 space-y-2" style={{ background: "var(--menu)" }}>
            {NAV.map((n) => (
              <button key={n.id} onClick={() => jump(n.id)} className="block w-full text-left py-2 text-slate-300">{n.label}</button>
            ))}
            <a href={customerHref} className="lp-ghost rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2">
              <Phone size={14} /> Are you a customer?
            </a>
            <button onClick={goSignIn} className="lp-btn w-full rounded-xl px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2">
              <LogIn size={15} /> Sign In
            </button>
          </div>
        )}
      </header>

      <Hero onSignIn={goSignIn} customerHref={customerHref} />

      {/* ── Services marquee ── */}
      <section className="py-10 border-y border-white/5" style={{ background: "rgba(255,255,255,.015)" }}>
        <p className="text-center text-xs text-slate-500 font-semibold tracking-widest uppercase mb-6">Services we manage every day</p>
        <div className="lp-marquee overflow-hidden">
          <div className="lp-marquee-track flex gap-14 pr-14">
            {[...SERVICES, ...SERVICES, ...SERVICES, ...SERVICES].map((s, i) => (
              <div key={i} className="flex items-center gap-3 text-slate-300 font-semibold whitespace-nowrap">
                <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${s.tint}1f`, color: s.tint, border: `1px solid ${s.tint}44` }}>
                  <s.icon size={17} />
                </span>
                {s.name}
              </div>
            ))}
          </div>
        </div>
      </section>

      <Statement />

      <Features />

      <HowItWorks />

      {/* ── Customer CTA ── */}
      <section className="px-4 sm:px-6 py-16">
        <Reveal>
          <div className="max-w-5xl mx-auto relative rounded-3xl p-[1px] overflow-hidden">
            <div className="lp-ring absolute -inset-[60%]" />
            <div className="relative rounded-3xl px-6 sm:px-12 py-12 grid md:grid-cols-[1.3fr_1fr] gap-8 items-center" style={{ background: "linear-gradient(135deg, var(--bg2), var(--bg))" }}>
              <div>
                <span className="lp-kicker">For customers</span>
                <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Already subscribed with us?</h2>
                <p className="mt-3 text-slate-400 leading-relaxed">
                  Open the client portal, type the phone number you bought with, and see your plan, expiry date and sign-in code.
                </p>
                <a href={customerHref} className="lp-btn inline-flex mt-7 rounded-2xl px-7 py-3.5 font-bold items-center gap-2">
                  <Phone size={16} /> Go to client portal <ArrowRight size={16} />
                </a>
              </div>
              <div className="lp-glass rounded-2xl p-5 lp-float">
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
      <section id="shop" className="px-4 sm:px-6 py-24">
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
              <div className="max-w-xl">
                <span className="lp-kicker">Products</span>
                <h2 className="mt-3 text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.05]">
                  Pick a plan. <span className="lp-grad-text">Start today.</span>
                </h2>
                <p className="mt-4 text-slate-400">Choose a package and order on WhatsApp. Already a client? Check your subscription in the client portal.</p>
              </div>
              {categories.length > 1 && (
                <div className="flex gap-1 p-1 rounded-full lp-ghost overflow-x-auto max-w-full self-start md:self-auto">
                  {["all", ...categories].map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategory(c)}
                      className="shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors"
                      style={{ background: category === c ? "linear-gradient(135deg, var(--c1), var(--c2))" : "transparent", color: category === c ? "#fff" : "rgb(148,163,184)" }}
                    >
                      {c === "all" ? "All" : c}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Reveal>

          {products && products.length > 0 ? (
            <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {shown.map((p, i) => (
                <Reveal key={p.id} delay={Math.min(i, 5) * 70}>
                  <ProductCard p={p} wa={wa} customerHref={customerHref} />
                </Reveal>
              ))}
            </div>
          ) : (
            <ComingSoon loading={products === null} wa={wa} />
          )}
        </div>
      </section>

      {/* ── Final CTA ── */}
      <FinalBeam />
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
              <button onClick={() => setLocation("/register")} className="lp-ghost lp-lift rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                Create a new account <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </Reveal>
      </section>

      <BrandReveal />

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

// ─── 3D particle cloud ──────────────────────────────────────────────────────
// A field of glowing dots that forms a 3D shape and morphs into the next one
// as the page scrolls (brain-like cloud → ring → helix → wave → twin cores),
// scattering mid-way. Plain canvas 2D, no library. Fewer dots on phones,
// paused when the tab is hidden, a still frame with reduced motion.
type Vec3 = [number, number, number];
function makeShapes(n: number): Float32Array[] {
  const R = Math.random;
  const onSphere = (): Vec3 => {
    const th = R() * Math.PI * 2;
    const ph = Math.acos(2 * R() - 1);
    return [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
  };
  const gens: Array<(i: number) => Vec3> = [
    // folded, brain-like cloud
    () => {
      const [x, y, z] = onSphere();
      const th = Math.atan2(z, x);
      const ph = Math.acos(y);
      const r = (0.82 + R() * 0.18) * (1 + 0.09 * Math.sin(7 * th) * Math.sin(6 * ph) + 0.06 * Math.sin(13 * th + 3 * ph));
      let yy = y * r * 0.82;
      if (yy < -0.45) yy = -0.45 + (yy + 0.45) * 0.4;
      return [x * r * 1.22 + Math.sign(x) * 0.05, yy, z * r * 0.92];
    },
    // ring
    () => {
      const a = R() * Math.PI * 2;
      const b = R() * Math.PI * 2;
      const rr = 0.3 * Math.sqrt(R());
      return [(1 + rr * Math.cos(b)) * Math.cos(a), rr * Math.sin(b), (1 + rr * Math.cos(b)) * Math.sin(a)];
    },
    // double helix with rungs
    (i) => {
      const t = R() * 2 - 1;
      const ang = t * Math.PI * 3.2;
      if (i % 5 === 0) {
        const tr = Math.round(t * 14) / 14;
        const a2 = tr * Math.PI * 3.2;
        const m = R() * 2 - 1;
        return [0.5 * Math.cos(a2) * m, tr * 1.35, 0.5 * Math.sin(a2) * m];
      }
      const off = i % 2 ? Math.PI : 0;
      const j = () => (R() - 0.5) * 0.08;
      return [0.5 * Math.cos(ang + off) + j(), t * 1.35 + j(), 0.5 * Math.sin(ang + off) + j()];
    },
    // wave grid
    (i) => {
      const cols = Math.ceil(Math.sqrt(n * 1.6));
      const gx = (i % cols) / (cols - 1);
      const gz = Math.floor(i / cols) / Math.ceil(n / cols);
      const x = (gx * 2 - 1) * 1.7;
      const z = (gz * 2 - 1) * 1.05;
      return [x, 0.2 * Math.sin(x * 2.6) + 0.13 * Math.cos(z * 4.2), z];
    },
    // twin cores
    (i) => {
      const [x, y, z] = onSphere();
      const r = 0.5 * (0.75 + 0.25 * Math.abs(Math.sin(y * 18)));
      return [x * r + (i % 2 ? 0.7 : -0.7), y * r, z * r];
    },
  ];
  return gens.map((g) => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = g(i);
      a[i * 3] = x;
      a[i * 3 + 1] = y;
      a[i * 3 + 2] = z;
    }
    return a;
  });
}

function ParticleField({ theme }: { theme: ThemeName }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const reduce = reducedMotion();
    const mobile = window.innerWidth < 768;
    const N = mobile ? 650 : 1600;
    const shapes = makeShapes(N);
    const jit = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) jit[i] = (Math.random() * 2 - 1) * 1.2;
    const CX = mobile ? [0.5, 0.5, 0.5, 0.5, 0.5] : [0.73, 0.27, 0.74, 0.5, 0.5];
    const CY = mobile ? [0.7, 0.5, 0.5, 0.55, 0.5] : [0.52, 0.5, 0.5, 0.56, 0.48];
    let w = 0, h = 0, dpr = 1;
    let target = 0, cur = -1;
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    let raf = 0;
    const t0 = performance.now();
    const resize = () => {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    };
    const measure = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      target = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    };
    const draw = (now: number) => {
      raf = 0;
      cur = cur < 0 || reduce ? target : cur + (target - cur) * 0.07;
      mx += (tmx - mx) * 0.05;
      my += (tmy - my) * 0.05;
      const K = shapes.length - 1;
      const s = cur * K;
      const i0 = Math.min(K - 1, Math.floor(s));
      const f = Math.max(0, Math.min(1, (s - i0 - 0.2) / 0.6));
      const ft = f * f * (3 - 2 * f);
      const scatter = Math.sin(Math.PI * ft) * 0.55;
      const A = shapes[i0];
      const B = shapes[i0 + 1];
      const cx = (CX[i0] + (CX[i0 + 1] - CX[i0]) * ft) * w;
      const cy = (CY[i0] + (CY[i0 + 1] - CY[i0]) * ft) * h;
      const size = Math.min(w, h) * (mobile ? 0.36 : 0.33);
      const time = reduce ? 0 : (now - t0) / 1000;
      const ry = time * 0.14 + cur * 5 + mx * 0.6;
      const rx = 0.28 + my * 0.4 + Math.sin(time * 0.25) * 0.06;
      const cyR = Math.cos(ry), syR = Math.sin(ry), cxR = Math.cos(rx), sxR = Math.sin(rx);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const cols = PARTICLE_COLORS[themeRef.current];
      const dot = mobile ? 1.4 : 1.6;
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = cols[c];
        for (let i = c; i < N; i += 2) {
          const k = i * 3;
          const x0 = A[k] + (B[k] - A[k]) * ft + jit[k] * scatter;
          const y0 = A[k + 1] + (B[k + 1] - A[k + 1]) * ft + jit[k + 1] * scatter;
          const z0 = A[k + 2] + (B[k + 2] - A[k + 2]) * ft + jit[k + 2] * scatter;
          const x1 = x0 * cyR + z0 * syR;
          const z1 = -x0 * syR + z0 * cyR;
          const y2 = y0 * cxR - z1 * sxR;
          const z2 = y0 * sxR + z1 * cxR;
          const per = 3 / (3 + z2);
          const a = 0.2 + (1 - (z2 + 1.4) / 2.8) * 0.75;
          ctx.globalAlpha = a < 0.08 ? 0.08 : a > 1 ? 1 : a;
          const d = dot * per;
          ctx.fillRect(cx + x1 * size * per, cy + y2 * size * per, d, d);
        }
      }
      ctx.globalAlpha = 1;
      const heroOut = Math.min(1, window.scrollY / Math.max(1, h));
      cv.style.opacity = String((0.95 - heroOut * 0.5) * (mobile ? 0.75 : 1));
      if (!reduce && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const kick = () => {
      measure();
      if (!raf && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const onResize = () => {
      resize();
      kick();
    };
    const onMouse = (e: globalThis.MouseEvent) => {
      tmx = e.clientX / Math.max(1, w) - 0.5;
      tmy = e.clientY / Math.max(1, h) - 0.5;
    };
    resize();
    kick();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("lp-redraw", kick);
    document.addEventListener("visibilitychange", kick);
    if (!reduce && !mobile) window.addEventListener("mousemove", onMouse, { passive: true });
    return () => {
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("lp-redraw", kick);
      document.removeEventListener("visibilitychange", kick);
      window.removeEventListener("mousemove", onMouse);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Repaint once on a theme change (needed when the loop is paused).
  useEffect(() => {
    window.dispatchEvent(new Event("lp-redraw"));
  }, [theme]);

  return <canvas ref={ref} className="lp-particles" aria-hidden="true" />;
}

// ─── Pinned statement: the scene holds while its words light up ──────────────
const STATEMENT =
  "Every slot, every renewal, every sign-in code. One calm panel, so you spend less time chasing customers and more time selling.";

function Statement() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = -r.top / Math.max(1, r.height - window.innerHeight);
      el.style.setProperty("--w", Math.max(0, Math.min(1, p)).toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  const words = STATEMENT.split(" ");
  return (
    <section ref={ref} className="lp-statement" style={{ height: "230vh" }}>
      <div className="sticky top-0 h-screen flex flex-col items-center justify-center px-4 sm:px-6 overflow-hidden">
        <span className="lp-kicker relative z-[1]">Why sellers switch</span>
        <p
          className="relative z-[1] mt-6 max-w-4xl text-center text-[2rem] leading-[1.12] sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.03em] text-white"
          style={{ "--n": words.length } as CSSProperties}
        >
          {words.map((wd, i) => (
            <span key={i} className="lp-sw" style={{ "--i": i } as CSSProperties}>
              {wd}{" "}
            </span>
          ))}
        </p>
        <div className="lp-beam" />
      </div>
    </section>
  );
}

// ─── Light beam that drops onto the final call to action ───────────────────
function FinalBeam() {
  const ref = useScrollVar<HTMLDivElement>();
  return (
    <div ref={ref} className="relative z-[1] pt-4 pb-2" aria-hidden="true">
      <div className="lp-beam-line" />
    </div>
  );
}

// ─── Closing brand word ──────────────────────────────────────────────────────
function BrandReveal() {
  const ref = useScrollVar<HTMLElement>("--p", "enter");
  return (
    <section ref={ref} className="px-4 sm:px-6 pt-6 pb-4 overflow-hidden">
      <div className="max-w-6xl mx-auto">
        <p className="text-sm sm:text-base text-slate-500 font-semibold">
          <span className="lp-grad-text">The Subspot Pro</span> — subscriptions, sorted.
        </p>
        <div className="lp-brand mt-1 flex justify-between font-black leading-[0.82] tracking-[-0.05em] select-none" aria-hidden="true">
          {"SUBSPOT".split("").map((ch, i) => (
            <span key={i} className="lp-brand-ch" style={{ "--i": i } as CSSProperties}>
              {ch}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── 3D membership card that drifts top-right → bottom-left as you scroll ──
function ScrollCard() {
  const ref = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const card = cardRef.current;
    if (!el || !card || reducedMotion()) return;
    let target = 0;
    let cur = 0;
    let raf = 0;
    const measure = () => {
      const hero = document.getElementById("top");
      const start = hero ? hero.offsetHeight * 0.55 : window.innerHeight * 0.6;
      const end = document.documentElement.scrollHeight - window.innerHeight;
      target = Math.max(0, Math.min(1, (window.scrollY - start) / Math.max(1, end - start)));
    };
    const tick = () => {
      // ease toward the scroll position so the card glides with a little inertia
      cur += (target - cur) * 0.08;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const x = (vw - w - vw * 0.04) + (vw * 0.04 - (vw - w - vw * 0.08)) * cur; // right → left
      const y = vh * 0.14 + (vh * 0.86 - h - vh * 0.14) * cur; // top → bottom
      const arc = Math.sin(cur * Math.PI) * vw * 0.06; // slight curve so the path isn't a straight line
      const fade = Math.min(1, target * 12) * (vw < 768 ? 0.55 : 0.95);
      el.style.opacity = String(fade);
      el.style.transform = `translate3d(${(x - arc).toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      // sway in 3D but never turn edge-on, so it reads well wherever the scroll stops
      const sway = Math.sin(cur * Math.PI * 3);
      card.style.transform = `perspective(900px) rotateX(${(22 - cur * 14 + sway * 8).toFixed(2)}deg) rotateY(${(-28 + sway * 38).toFixed(2)}deg) rotateZ(${(-14 + cur * 26).toFixed(2)}deg)`;
      card.style.setProperty("--shine", `${(-60 + ((cur * 900) % 120)).toFixed(1)}%`);
      if (Math.abs(target - cur) > 0.0005) raf = requestAnimationFrame(tick);
      else raf = 0;
    };
    const kick = () => {
      measure();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    kick();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    return () => {
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} className="lp-fly" aria-hidden="true">
      <div ref={cardRef} className="lp-fly-card">
        {/* thickness */}
        {[1, 2, 3, 4, 5].map((z) => (
          <div key={z} className="lp-fly-edge" style={{ transform: `translateZ(${-z}px)` }} />
        ))}
        <div className="lp-on-accent lp-fly-face lp-fly-front p-4 md:p-5 flex flex-col text-white">
          <div className="flex items-center justify-between">
            <span className="text-[9px] md:text-[11px] font-black tracking-[0.25em]">PREMIUM</span>
            <PlayCircle className="w-4 h-4 md:w-5 md:h-5" />
          </div>
          <div className="mt-2 md:mt-3 w-7 h-5 md:w-9 md:h-7 rounded-md" style={{ background: "linear-gradient(135deg, #fde68a, #d97706)", boxShadow: "inset 0 0 0 1px rgba(0,0,0,.2)" }} />
          <p className="mt-auto font-mono text-[10px] md:text-sm tracking-[0.2em] opacity-95">•••• •••• 4827</p>
          <div className="flex items-center justify-between text-[8px] md:text-[10px] font-semibold opacity-90">
            <span>4K · 4 SCREENS</span>
            <span>30 DAYS</span>
          </div>
        </div>
        <div className="lp-fly-face lp-fly-back flex flex-col">
          <div className="mt-4 md:mt-5 h-6 md:h-8" style={{ background: "rgba(0,0,0,.55)" }} />
          <div className="px-4 md:px-5 mt-auto mb-3 md:mb-4 flex items-center justify-between">
            <span className="text-[9px] md:text-[11px] font-bold text-white/80">The Subspot <span style={{ color: "var(--c1)" }}>Pro</span></span>
            <span className="flex gap-1">
              <Tv className="w-3 h-3 md:w-3.5 md:h-3.5" style={{ color: "#e50914" }} />
              <PlayCircle className="w-3 h-3 md:w-3.5 md:h-3.5" style={{ color: "#00a8e1" }} />
              <Music2 className="w-3 h-3 md:w-3.5 md:h-3.5" style={{ color: "#1db954" }} />
            </span>
          </div>
        </div>
        <div className="lp-fly-shadow" />
      </div>
    </div>
  );
}

// ─── Hero ────────────────────────────────────────────────────────────────────
function Hero({ onSignIn, customerHref }: { onSignIn: () => void; customerHref: string }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % ROTATING.length), 2400);
    return () => clearInterval(t);
  }, []);

  const sectionRef = useScrollVar<HTMLElement>("--p", "leave");
  const tiltRef = useRef<HTMLDivElement>(null);
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = tiltRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateY(${(x * 12).toFixed(2)}deg) rotateX(${(-y * 10).toFixed(2)}deg)`;
  };
  const onLeave = () => {
    if (tiltRef.current) tiltRef.current.style.transform = "";
  };

  return (
    <section id="top" ref={sectionRef} className="relative pt-28 sm:pt-32 pb-12 lg:pb-20 px-4 sm:px-6 overflow-hidden">
      <div className="lp-grid absolute inset-0 pointer-events-none" />
      <div className="lp-orb w-[520px] h-[520px] -top-40 right-[-160px]" style={{ background: "rgba(var(--c2-rgb),.32)", transform: "translateY(calc(var(--p,0) * 140px))" }} />
      <div className="lp-orb w-[420px] h-[420px] top-[360px] left-[-200px]" style={{ background: "rgba(var(--c3-rgb),.2)", transform: "translateY(calc(var(--p,0) * -90px))" }} />

      <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.05fr_1fr] gap-6 items-center relative">
        <div className="lp-hero-copy">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full pl-1 pr-3 py-1 text-xs font-semibold lp-ghost">
              <span className="lp-on-accent rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: "linear-gradient(135deg, var(--c1), var(--c2))" }}>NEW</span>
              <Sparkles size={12} style={{ color: "var(--c3)" }} /> Netflix codes without opening every inbox
            </span>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="mt-6 text-[2.5rem] leading-[1.06] sm:text-6xl lg:text-[3.6rem] xl:text-[3.9rem] font-extrabold tracking-[-0.035em] text-white">
              <span className="lp-split lp-split-l">
              Sell{" "}
              <span className="lp-word">
                {ROTATING.map((r, i) => (
                  <span key={r.w} aria-hidden={i !== idx} className={i === idx ? "" : i === (idx - 1 + ROTATING.length) % ROTATING.length ? "up" : "down"} style={{ color: r.c }}>
                    {r.w}
                  </span>
                ))}
              </span>
              </span>
              <span className="lp-split lp-split-r">
                without the <span className="lp-grad-text">spreadsheet chaos.</span>
              </span>
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 text-base sm:text-lg text-slate-400 max-w-lg leading-relaxed">
              One panel for shared accounts, renewals, payments and sign-in codes. Built for subscription sellers in Bangladesh.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <button onClick={onSignIn} className="lp-btn rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                Sign In <ArrowRight size={17} />
              </button>
              <a href={customerHref} className="lp-ghost lp-lift rounded-2xl px-7 py-3.5 font-bold flex items-center justify-center gap-2">
                <Phone size={16} /> I'm a customer
              </a>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <dl className="mt-10 grid grid-cols-3 max-w-md divide-x divide-white/10 border-y border-white/10">
              {[
                { v: "5/5", l: "slots tracked" },
                { v: "24h", l: "renewal follow-up" },
                { v: "1 tap", l: "code lookup" },
              ].map((s) => (
                <div key={s.l} className="py-3 px-3 first:pl-0">
                  <dt className="text-xl font-extrabold text-white">{s.v}</dt>
                  <dd className="text-[11px] text-slate-500 mt-0.5">{s.l}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>

        {/* Exploded 3D stack: tilts with the mouse, folds together as you scroll */}
        <Reveal delay={150}>
          <div className="lp-stage relative mt-10 lg:mt-0 h-[380px] sm:h-[480px] lg:h-[540px]" onMouseMove={onMove} onMouseLeave={onLeave}>
            <div ref={tiltRef} className="absolute inset-0 transition-transform duration-300 ease-out" style={{ transformStyle: "preserve-3d" }}>
              <div className="lp-stack absolute left-1/2 top-1/2 w-[250px] h-[300px] sm:w-[320px] sm:h-[370px] -ml-[125px] -mt-[150px] sm:-ml-[160px] sm:-mt-[185px]">
                {/* bottom: customers */}
                <div className="lp-layer lp-plate p-4 sm:p-5">
                  <p className="text-[10px] sm:text-[11px] text-slate-500 font-bold uppercase tracking-widest">Customers</p>
                  <div className="mt-3 space-y-2">
                    {[
                      ["Rahim", "Netflix · P3", "#f59e0b", "2 days"],
                      ["Nusrat", "Prime · S1", "#4ade80", "Paid"],
                      ["Tanvir", "Netflix · P1", "#4ade80", "Paid"],
                      ["Sadia", "Spotify", "#f87171", "Today"],
                      ["Arif", "HBO Max", "#4ade80", "Paid"],
                    ].map(([n, s, c, b]) => (
                      <div key={n} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2" style={{ background: "rgba(255,255,255,.04)" }}>
                        <span className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center text-white" style={{ background: "rgba(var(--c1-rgb),.4)" }}>{n[0]}</span>
                        <span className="text-[11px] text-slate-300 font-semibold flex-1">{n}<span className="text-slate-500 font-normal"> · {s}</span></span>
                        <span className="text-[10px] font-bold" style={{ color: c }}>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {/* middle: revenue */}
                <div className="lp-layer lp-l2 lp-plate p-4 sm:p-5" style={{ boxShadow: "0 40px 80px -30px rgba(var(--c1-rgb),.6), inset 0 1px 0 rgba(255,255,255,.08)" }}>
                  <div className="flex items-baseline justify-between">
                    <p className="text-[10px] sm:text-[11px] text-slate-500 font-bold uppercase tracking-widest">Revenue</p>
                    <span className="text-[10px] font-bold text-emerald-400">+18%</span>
                  </div>
                  <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-white">৳48,250</p>
                  <div className="mt-4 flex items-end gap-1.5 h-24 sm:h-32">
                    {[34, 48, 42, 60, 55, 80, 72].map((h, i) => (
                      <div key={i} className="flex-1 rounded-md" style={{ height: `${h}%`, background: "linear-gradient(180deg, var(--c2), var(--c1))", opacity: 0.45 + i * 0.08 }} />
                    ))}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-lg p-2.5" style={{ background: "rgba(0,0,0,.3)" }}>
                      <p className="text-[9px] text-slate-500">Active</p>
                      <p className="text-lg font-extrabold" style={{ color: "var(--c3)" }}>99</p>
                    </div>
                    <div className="rounded-lg p-2.5" style={{ background: "rgba(0,0,0,.3)" }}>
                      <p className="text-[9px] text-slate-500">Due this week</p>
                      <p className="text-lg font-extrabold" style={{ color: "var(--c2)" }}>12</p>
                    </div>
                  </div>
                </div>
                {/* top: code */}
                <div className="lp-layer lp-l3" style={{ inset: "auto", left: "30%", right: "-14%", top: "64%" }}>
                  <div className="lp-on-accent rounded-2xl p-4 border border-white/20" style={{ background: "linear-gradient(160deg, var(--c1), var(--c2))", boxShadow: "0 30px 60px -20px rgba(var(--c2-rgb),.9), inset 0 1px 0 rgba(255,255,255,.3)" }}>
                    <p className="text-[10px] text-white/80 font-semibold flex items-center gap-1"><KeyRound size={11} /> Netflix sign-in code</p>
                    <p className="text-3xl font-black tracking-[0.3em] text-white mt-1">4827</p>
                    <p className="text-[10px] text-white/70 mt-1">netflix07@gmail.com · just now</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ─── Features: sticky preview + scrolling list ──────────────────────────────
const FEATURES = [
  { icon: LayoutGrid, title: "Shared account manager", desc: "Fill Netflix and Prime Video profiles slot by slot. See which accounts still have room before you sell." },
  { icon: Bell, title: "Renewal tracking", desc: "Know who expires today, this week, and who still needs a reminder. No more missed renewals." },
  { icon: KeyRound, title: "Sign-in & household codes", desc: "Search by email or phone and get the latest Netflix code or household link in seconds." },
  { icon: BarChart3, title: "Live finance", desc: "Income, cost and profit for every month, with six months of history in one view." },
  { icon: Users, title: "Customer portal", desc: "Customers type their phone number to see their plan, expiry date and code themselves." },
  { icon: ShieldCheck, title: "Safe by default", desc: "Every seller's data is kept separate, and anything deleted can be restored from Trash." },
];

function Features() {
  const [on, setOn] = useState(0);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setOn(Number((e.target as HTMLElement).dataset.i));
        }),
      { rootMargin: "-42% 0px -48% 0px" },
    );
    rows.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, []);

  return (
    <section id="features" className="px-4 sm:px-6 py-24 relative">
      <div className="max-w-6xl mx-auto">
        <Reveal>
          <div className="max-w-2xl">
            <span className="lp-kicker">Features</span>
            <h2 className="mt-3 text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.05]">
              The daily work of a seller, <span className="lp-grad-text">handled.</span>
            </h2>
          </div>
        </Reveal>

        <div className="mt-12 lg:grid lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div className="hidden lg:block">
            <div className="sticky top-28 h-[460px]" style={{ perspective: "1400px" }}>
              <div className="absolute inset-0 rounded-[28px]" style={{ background: "radial-gradient(70% 60% at 50% 45%, rgba(var(--c1-rgb),.25), transparent 70%)" }} />
              {FEATURES.map((_, i) => (
                <div key={i} className={`lp-shot absolute inset-4 ${on === i ? "" : "off"}`}>
                  <FeatureVisual i={i} />
                </div>
              ))}
            </div>
          </div>

          <div>
            {FEATURES.map((f, i) => (
              <div
                key={f.title}
                ref={(el) => {
                  rows.current[i] = el;
                }}
                data-i={i}
                className={`lp-feat relative border-t border-white/10 py-8 lg:py-16 pl-6 ${on === i ? "on" : "lg:opacity-35"}`}
              >
                <span className="lp-feat-bar absolute left-0 top-8 bottom-8 lg:top-16 lg:bottom-16 w-[3px] rounded-full" style={{ background: "linear-gradient(180deg, var(--c3), var(--c2))" }} />
                <div className="flex items-center gap-3 text-sm font-mono" style={{ color: "var(--soft)" }}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <span className="h-px w-8 bg-white/15" />
                  <f.icon size={16} />
                </div>
                <h3 className="mt-3 text-2xl sm:text-3xl font-bold text-white tracking-tight">{f.title}</h3>
                <p className="mt-3 text-slate-400 leading-relaxed max-w-md">{f.desc}</p>
                <div className="lg:hidden mt-6 h-[320px] relative">
                  <FeatureVisual i={i} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Panel({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="lp-plate rounded-3xl p-5 sm:p-6 h-full flex flex-col">
      <div className="flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
        <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
        <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
        <span className="ml-3 text-[11px] text-slate-500 font-semibold">{title}</span>
      </div>
      <div className="mt-5 flex-1 flex flex-col">{children}</div>
    </div>
  );
}

const gradBtn: CSSProperties = { background: "linear-gradient(135deg, var(--c1), var(--c2))" };
const row: CSSProperties = { background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.05)" };

function FeatureVisual({ i }: { i: number }) {
  if (i === 0)
    return (
      <Panel title="Accounts">
        {["netflix07@gmail.com", "netflix12@gmail.com"].map((acc, a) => (
          <div key={acc} className="mb-5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-2 min-w-0 truncate"><Tv size={14} style={{ color: "#e50914" }} /> {acc}</span>
              <span className="text-slate-500">{a ? "3/5" : "4/5"}</span>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {Array.from({ length: 5 }).map((_, s) => {
                const free = a ? s > 2 : s === 4;
                return (
                  <div key={s} className={`rounded-xl h-16 sm:h-20 flex flex-col items-center justify-center text-[10px] font-semibold ${free ? "lp-blink" : ""}`}
                    style={free ? { border: "1px dashed rgba(var(--c3-rgb),.6)", color: "var(--c3)" } : { background: "rgba(var(--c1-rgb),.22)", color: "#e2e8f0" }}>
                    <span className="text-base">{free ? "+" : ["R", "N", "T", "S"][s]}</span>
                    {free ? "Free" : `P${s + 1}`}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </Panel>
    );
  if (i === 1)
    return (
      <Panel title="Needs renewal">
        <div className="space-y-2.5">
          {[
            ["Sadia", "Spotify", "Today", "#f87171"],
            ["Rahim", "Netflix · P3", "2 days", "#f59e0b"],
            ["Imran", "Prime · S2", "5 days", "#facc15"],
            ["Mitu", "Netflix · P2", "6 days", "#facc15"],
          ].map(([n, s, d, c]) => (
            <div key={n} className="flex items-center gap-3 rounded-xl px-3 py-3" style={row}>
              <span className="w-8 h-8 shrink-0 rounded-full text-xs font-bold flex items-center justify-center text-white" style={{ background: "rgba(var(--c1-rgb),.4)" }}>{n[0]}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white font-semibold">{n}</p>
                <p className="text-[11px] text-slate-500 truncate">{s}</p>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ color: c, background: `${c}1f` }}>{d}</span>
              <span className="lp-on-accent text-[11px] font-bold rounded-lg px-2.5 py-1.5 text-white shrink-0" style={gradBtn}>Remind</span>
            </div>
          ))}
        </div>
      </Panel>
    );
  if (i === 2)
    return (
      <Panel title="Netflix codes">
        <div className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm" style={{ background: "rgba(0,0,0,.35)", border: "1px solid rgba(var(--c1-rgb),.35)" }}>
          <Search size={15} className="text-slate-500" />
          <span className="text-slate-300 truncate">netflix07@gmail.com</span>
          <span className="ml-auto w-px h-4 bg-white/60 lp-blink" />
        </div>
        <div className="mt-5 rounded-2xl p-5 text-center" style={{ background: "linear-gradient(160deg, rgba(var(--c1-rgb),.3), rgba(var(--c2-rgb),.18))", border: "1px solid rgba(var(--c1-rgb),.4)" }}>
          <p className="text-[11px] text-white/70 font-semibold">Sign-in code · 1 min ago</p>
          <p className="mt-2 text-5xl font-black tracking-[0.3em] text-white">4827</p>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl px-4 py-3 text-xs" style={row}>
          <span className="text-slate-300 font-semibold">Household update link</span>
          <span className="font-bold flex items-center gap-1" style={{ color: "var(--c3)" }}>Open <ArrowRight size={12} /></span>
        </div>
      </Panel>
    );
  if (i === 3)
    return (
      <Panel title="Finance · this month">
        <div className="grid grid-cols-3 gap-2">
          {[
            ["Income", "৳48,250", "var(--c3)"],
            ["Cost", "৳21,400", "#f87171"],
            ["Profit", "৳26,850", "#4ade80"],
          ].map(([l, v, c]) => (
            <div key={l} className="rounded-xl p-3" style={{ background: "rgba(0,0,0,.3)" }}>
              <p className="text-[10px] text-slate-500">{l}</p>
              <p className="text-sm sm:text-base font-extrabold mt-0.5" style={{ color: c }}>{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex-1 flex items-end gap-3 min-h-[120px]">
          {([["Jul", 40], ["Aug", 52], ["Sep", 47], ["Oct", 66], ["Nov", 61], ["Dec", 84]] as const).map(([m, h]) => (
            <div key={m} className="flex-1 h-full flex flex-col justify-end items-center gap-2">
              <div className="w-full rounded-lg" style={{ height: `${h}%`, background: "linear-gradient(180deg, var(--c2), var(--c1))" }} />
              <span className="text-[10px] text-slate-500">{m}</span>
            </div>
          ))}
        </div>
      </Panel>
    );
  if (i === 4)
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-[220px] h-[360px] max-h-full rounded-[34px] p-2.5 lp-plate">
          <div className="w-full h-full rounded-[26px] p-4 flex flex-col" style={{ background: "linear-gradient(180deg, rgba(var(--c1-rgb),.28), rgba(0,0,0,.2) 45%)" }}>
            <div className="mx-auto w-16 h-1.5 rounded-full bg-white/20" />
            <p className="mt-5 text-sm font-bold text-white">My subscriptions</p>
            <div className="mt-3 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-300" style={{ background: "rgba(0,0,0,.35)" }}>01XXXXXXXXX</div>
            <div className="mt-3 rounded-xl p-3" style={{ background: "rgba(255,255,255,.06)" }}>
              <p className="text-xs font-bold text-white flex items-center gap-1.5"><Tv size={12} style={{ color: "#e50914" }} /> Netflix · P3</p>
              <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full w-3/4 rounded-full" style={{ background: "linear-gradient(90deg, var(--c3), var(--c1))" }} /></div>
              <p className="mt-1.5 text-[10px] text-slate-400">22 days left</p>
            </div>
            <div className="lp-on-accent mt-auto rounded-xl py-2.5 text-center text-xs font-bold text-white" style={gradBtn}>Get my code</div>
          </div>
        </div>
      </div>
    );
  return (
    <Panel title="Trash">
      <div className="space-y-2.5">
        {[
          ["Rahim · Netflix P3", "Deleted 2 min ago"],
          ["Old Prime account", "Deleted yesterday"],
        ].map(([n, d], k) => (
          <div key={n} className="flex items-center gap-3 rounded-xl px-3 py-3" style={row}>
            <Trash2 size={15} className="text-slate-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white font-semibold truncate">{n}</p>
              <p className="text-[11px] text-slate-500">{d}</p>
            </div>
            <span className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 flex items-center gap-1 shrink-0 ${k ? "text-slate-300 bg-white/5" : "lp-on-accent text-white"}`} style={k ? undefined : gradBtn}>
              <RotateCcw size={11} /> Restore
            </span>
          </div>
        ))}
      </div>
      <div className="mt-auto pt-6">
        <div className="flex items-center gap-3 rounded-xl px-4 py-3" style={{ background: "rgba(34,197,94,.08)", border: "1px solid rgba(34,197,94,.25)" }}>
          <ShieldCheck size={18} className="text-emerald-400 shrink-0" />
          <p className="text-xs text-slate-300">Your data is kept apart from every other seller.</p>
        </div>
      </div>
    </Panel>
  );
}

// ─── How it works: timeline that draws as you scroll ────────────────────────
function HowItWorks() {
  const ref = useScrollVar<HTMLDivElement>();
  const steps = [
    { icon: Users, t: "Add the customer", d: "Pick the service and account, and the next free slot is filled for you." },
    { icon: Bell, t: "Get renewal alerts", d: "The dashboard lists who is due, so you can message them before they expire." },
    { icon: KeyRound, t: "Solve codes fast", d: "Search by email or phone and send the sign-in code or household link at once." },
  ];
  return (
    <section id="how" className="px-4 sm:px-6 py-24 relative">
      <div className="max-w-6xl mx-auto">
        <Reveal>
          <div className="text-center max-w-3xl mx-auto">
            <span className="lp-kicker">How it works</span>
            <h2 className="mt-3 text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.05]">
              From sale to renewal in <span className="lp-grad-text">three steps</span>
            </h2>
          </div>
        </Reveal>
        <div ref={ref} className="relative mt-16">
          <div className="absolute left-7 top-2 bottom-2 w-[2px] md:left-[16.66%] md:right-[16.66%] md:top-7 md:bottom-auto md:w-auto md:h-[2px] bg-white/10 rounded-full overflow-hidden">
            <div className="lp-line-fill absolute inset-0" style={{ background: "linear-gradient(90deg, var(--c3), var(--c1), var(--c2))" }} />
          </div>
          <div className="grid md:grid-cols-3 gap-10 md:gap-6">
            {steps.map((s, i) => (
              <Reveal key={s.t} delay={i * 140}>
                <div className="relative flex md:flex-col md:items-center md:text-center gap-5">
                  <div className="lp-on-accent relative z-10 shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center text-white"
                    style={{ ...gradBtn, boxShadow: "0 0 0 6px var(--bg2), 0 14px 30px -10px rgba(var(--c1-rgb),.9)" }}>
                    <s.icon size={22} />
                  </div>
                  <div>
                    <p className="text-xs font-mono" style={{ color: "var(--soft)" }}>Step {i + 1}</p>
                    <h3 className="mt-1 text-xl font-bold text-white">{s.t}</h3>
                    <p className="mt-2 text-sm text-slate-400 leading-relaxed md:max-w-[260px]">{s.d}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Products ────────────────────────────────────────────────────────────────
function Perforation() {
  return (
    <div className="relative mx-6">
      <div className="border-t border-dashed border-white/15" />
      <span className="absolute -left-9 -top-3 w-6 h-6 rounded-full" style={{ background: "var(--bg)" }} />
      <span className="absolute -right-9 -top-3 w-6 h-6 rounded-full" style={{ background: "var(--bg)" }} />
    </div>
  );
}

// E-commerce style product card: large image on top (Shop Manager → Image URL),
// or a coloured poster with the product name when no image is set.
function ProductCard({ p, wa, customerHref }: { p: ShopProduct; wa: string; customerHref: string }) {
  const c = brandColor(p.productName);
  const [imgOk, setImgOk] = useState(true);
  const hasImg = !!p.imageUrl && imgOk;
  const lines = (p.description || "").split(/\n|·|•/).map((s) => s.trim()).filter(Boolean).slice(0, 3);
  return (
    <div className="lp-ticket lp-plate group rounded-3xl overflow-hidden h-full flex flex-col">
      <div className="relative aspect-[4/3] overflow-hidden">
        {hasImg ? (
          <img
            src={p.imageUrl}
            alt={p.productName}
            loading="lazy"
            onError={() => setImgOk(false)}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          />
        ) : (
          <div
            className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.06]"
            style={{
              background: `radial-gradient(120% 90% at 85% 0%, ${c}, transparent 60%), linear-gradient(160deg, ${c}cc, #0b0b0f 85%)`,
            }}
          >
            <div className="absolute inset-0 opacity-[.12]" style={{ backgroundImage: "repeating-linear-gradient(135deg, #fff 0 1px, transparent 1px 14px)" }} />
            <p className="absolute left-5 right-5 bottom-4 text-white font-black text-2xl leading-tight tracking-tight drop-shadow-lg line-clamp-2">
              {p.productName}
            </p>
          </div>
        )}
        {hasImg && <div className="absolute inset-x-0 bottom-0 h-1/3 pointer-events-none" style={{ background: "linear-gradient(0deg, rgba(0,0,0,.45), transparent)" }} />}
        {p.category && (
          <span className="absolute left-3 top-3 text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full text-white backdrop-blur-md" style={{ background: "rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.15)" }}>
            {p.category}
          </span>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <h3 className="text-base font-bold text-white leading-snug line-clamp-2">{p.productName}</h3>
        {lines.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {lines.map((l) => (
              <li key={l} className="flex items-start gap-2 text-[13px] text-slate-400 leading-snug">
                <Check size={14} className="mt-0.5 shrink-0" style={{ color: "var(--c3)" }} /> {l}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto pt-5">
          <div className="flex items-end justify-between gap-2 mb-4">
            <p className="text-3xl font-extrabold text-white tracking-tight">{taka(p.price)}</p>
            <span className="text-[11px] text-slate-500 mb-1">BDT</span>
          </div>
          {wa ? (
            <a
              href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hello, I want to order ${p.productName} (${taka(p.price)}).`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-btn w-full rounded-xl px-4 py-3 text-sm font-bold flex items-center justify-center gap-2"
            >
              <ShoppingBag size={15} /> Order on WhatsApp
            </a>
          ) : (
            <a href={customerHref} className="lp-ghost w-full rounded-xl px-4 py-3 text-sm font-bold flex items-center justify-center gap-2">
              Details <ArrowRight size={15} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function ComingSoon({ loading, wa }: { loading: boolean; wa: string }) {
  return (
    <div className="mt-12">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {SERVICES.slice(0, 4).map((s, i) => (
          <Reveal key={s.name} delay={i * 80}>
            <div className="lp-ticket lp-plate rounded-3xl overflow-hidden h-full">
              <div className="relative px-6 pt-6 pb-5 overflow-hidden" style={{ background: `linear-gradient(135deg, ${s.tint}33, transparent 70%)` }}>
                <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${s.tint}26`, color: s.tint, border: `1px solid ${s.tint}55` }}>
                  <s.icon size={20} />
                </div>
                <h3 className="mt-4 font-bold text-white">{s.name}</h3>
                <div className="mt-3 h-8 w-24 rounded-lg lp-shimmer" />
              </div>
              <Perforation />
              <div className="px-6 py-5 space-y-2.5">
                <div className="h-2.5 rounded-full w-4/5 lp-shimmer" />
                <div className="h-2.5 rounded-full w-3/5 lp-shimmer" />
                <div className="pt-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ color: "var(--soft)", background: "rgba(var(--c1-rgb),.14)" }}>
                    <span className="w-1.5 h-1.5 rounded-full lp-blink" style={{ background: "var(--c3)" }} /> {loading ? "Loading…" : "Coming soon"}
                  </span>
                </div>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      {!loading && wa && (
        <Reveal>
          <p className="mt-8 text-center text-sm text-slate-400">
            Want a plan now?{" "}
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4" style={{ color: "var(--soft)" }}>
              Message us on WhatsApp
            </a>
          </p>
        </Reveal>
      )}
    </div>
  );
}
