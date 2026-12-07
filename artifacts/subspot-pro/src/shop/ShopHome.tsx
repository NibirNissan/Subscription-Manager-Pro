// /shop front page (phase 0 design preview). Separate from the subscription
// portal: no auth, no portal API calls. Products are demo data until the shop CMS lands.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingBag, Search, ArrowRight, Zap, ShieldCheck, Truck, MessageCircle, X, Plus, Minus, PackageSearch, Sparkles, Clock, CreditCard, Star, ChevronDown } from "lucide-react";
import { SHOP_PRODUCTS, SHOP_CATEGORIES, taka, type ShopProduct } from "./products";
import { createShopScene, type ShopScene } from "./shop-scene";

type CartLine = { id: string; months: number; qty: number };

const STEPS = [
  { k: "01", title: "পছন্দ করুন", en: "Choose", body: "স্ট্রিমিং, মিউজিক, AI, ডিজাইন — সব প্রিমিয়াম সাবস্ক্রিপশন এক জায়গায়, মাস ধরে প্ল্যান।", icon: Sparkles },
  { k: "02", title: "পে করুন", en: "Pay", body: "bKash, Nagad, কার্ড বা ব্যাংক। পেমেন্ট ভেরিফাই হয় সাথে সাথে, কোনো ঝামেলা নেই।", icon: CreditCard },
  { k: "03", title: "মিনিটেই চালু", en: "Stream", body: "অ্যাক্সেস চলে আসে WhatsApp ও ইমেইলে। রিনিউয়ের আগে রিমাইন্ডার, ২৪/৭ সাপোর্ট।", icon: Zap },
];

const FAQ = [
  { q: "অর্ডার করার কতক্ষণ পর অ্যাক্সেস পাব?", a: "পেমেন্ট ভেরিফাই হওয়ার পর সাধারণত কয়েক মিনিটের মধ্যে WhatsApp ও ইমেইলে অ্যাক্সেস পাঠানো হয়।" },
  { q: "কোন কোন পেমেন্ট মেথড আছে?", a: "bKash, Nagad, কার্ড ও ব্যাংক। ফিজিক্যাল প্রোডাক্টে ক্যাশ অন ডেলিভারিও থাকবে।" },
  { q: "মাঝপথে সমস্যা হলে?", a: "সাবস্ক্রিপশনের পুরো মেয়াদে সাপোর্ট পাবেন। WhatsApp-এ মেসেজ দিলেই টিম দেখে নেবে।" },
  { q: "অর্ডার ট্র্যাক করব কীভাবে?", a: "ফোন নম্বর আর অর্ডার নম্বর দিয়ে Track Order পেজে লাইভ স্ট্যাটাস দেখতে পারবেন।" },
];

const CSS = `
.shop{--bg:#02060e;--c1:#e0103f;--c2:#c50337;--c3:#ff4d6d;--soft:#fda4af;background:var(--bg);color:#fff;font-family:Inter,'Hind Siliguri',system-ui,sans-serif;overflow-x:clip}
.shop .bn{font-family:'Hind Siliguri',Inter,sans-serif}
.shop-canvas{position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none;transition:opacity .4s}
.shop-vignette{position:fixed;inset:0;z-index:1;pointer-events:none;background:radial-gradient(120% 80% at 50% 40%,transparent 40%,rgba(2,6,14,.85) 100%)}
.shop-grain{position:fixed;inset:-50%;z-index:2;pointer-events:none;opacity:.05;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");animation:shopGrain 1.2s steps(4) infinite}
@keyframes shopGrain{0%{transform:translate(0,0)}25%{transform:translate(-3%,2%)}50%{transform:translate(2%,-3%)}75%{transform:translate(-2%,-1%)}100%{transform:translate(0,0)}}
.shop-layer{position:relative;z-index:3}
.shop-glass{background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.02));border:1px solid rgba(255,77,109,.18);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.shop-grad{background:linear-gradient(100deg,#fff 0%,#fda4af 35%,#ff4d6d 60%,#e0103f 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
.shop-btn{position:relative;display:inline-flex;align-items:center;gap:.5rem;border-radius:999px;padding:.9rem 1.5rem;font-weight:700;background:linear-gradient(135deg,var(--c1),var(--c2));box-shadow:0 10px 40px -10px rgba(224,16,63,.8),inset 0 1px 0 rgba(255,255,255,.25);transition:transform .2s,box-shadow .2s;overflow:hidden}
.shop-btn:hover{transform:translateY(-2px);box-shadow:0 18px 50px -10px rgba(224,16,63,.95),inset 0 1px 0 rgba(255,255,255,.3)}
.shop-btn::after{content:"";position:absolute;inset:0;background:linear-gradient(120deg,transparent 30%,rgba(255,255,255,.35) 50%,transparent 70%);transform:translateX(-120%);transition:transform .7s}
.shop-btn:hover::after{transform:translateX(120%)}
.shop-ghost{display:inline-flex;align-items:center;gap:.5rem;border-radius:999px;padding:.9rem 1.4rem;font-weight:600;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);transition:background .2s,border-color .2s}
.shop-ghost:hover{background:rgba(255,255,255,.08);border-color:rgba(255,77,109,.5)}
.shop-marquee{display:flex;width:max-content;animation:shopMarq 38s linear infinite}
.shop-marquee.rev{animation-direction:reverse;animation-duration:46s}
@keyframes shopMarq{to{transform:translateX(-50%)}}
.shop-tilt{transform-style:preserve-3d;transform:perspective(900px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .25s ease-out}
.shop-tilt .spot{position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(420px circle at var(--mx,50%) var(--my,50%),rgba(255,77,109,.18),transparent 45%)}
.shop-tilt:hover .spot{opacity:1}
.shop-tilt .pop{transform:translateZ(40px)}
.shop-orb{position:absolute;border-radius:999px;filter:blur(80px);pointer-events:none}
.shop-step{transition:opacity .45s,transform .45s,border-color .45s,background .45s}
.shop-num{font-variant-numeric:tabular-nums}
.shop-fly{position:fixed;z-index:80;width:14px;height:14px;border-radius:999px;background:radial-gradient(circle,#fff,#ff4d6d 60%,transparent 70%);pointer-events:none;box-shadow:0 0 20px #ff4d6d}
.shop-chip{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);transition:all .2s}
.shop-chip[data-on="true"]{background:linear-gradient(135deg,rgba(224,16,63,.9),rgba(197,3,55,.9));border-color:transparent;box-shadow:0 8px 24px -8px rgba(224,16,63,.9)}
.shop-scrollcue{animation:shopCue 1.8s ease-in-out infinite}
@keyframes shopCue{0%,100%{transform:translateY(0);opacity:.6}50%{transform:translateY(8px);opacity:1}}
.shop-progress{position:fixed;top:0;left:0;height:2px;z-index:60;background:linear-gradient(90deg,#c50337,#ff4d6d,#fda4af);transform-origin:0 50%}
@media (prefers-reduced-motion: reduce){.shop-marquee,.shop-grain,.shop-scrollcue{animation:none}}
`;

function useCountdownToDhakaMidnight() {
  const calc = () => {
    const now = Date.now();
    const dhaka = now + 6 * 3600e3; // UTC+6, no DST
    const next = Math.ceil(dhaka / 864e5) * 864e5 - 6 * 3600e3;
    return Math.max(0, next - now);
  };
  const [ms, setMs] = useState(calc);
  useEffect(() => { const id = setInterval(() => setMs(calc()), 1000); return () => clearInterval(id); }, []);
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0"));
}

function Counter({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / 1400);
        setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref} className="shop-num">{v.toLocaleString("en-IN")}{suffix}</span>;
}

function tiltHandlers() {
  return {
    onPointerMove: (e: RPointerEvent<HTMLElement>) => {
      const el = e.currentTarget; const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(x - 0.5) * 10}deg`);
      el.style.setProperty("--rx", `${(0.5 - y) * 10}deg`);
      el.style.setProperty("--mx", `${x * 100}%`);
      el.style.setProperty("--my", `${y * 100}%`);
    },
    onPointerLeave: (e: RPointerEvent<HTMLElement>) => {
      e.currentTarget.style.setProperty("--ry", "0deg");
      e.currentTarget.style.setProperty("--rx", "0deg");
    },
  };
}

function ProductCard({ p, onAdd }: { p: ShopProduct; onAdd: (p: ShopProduct, months: number, from: DOMRect) => void }) {
  const [plan, setPlan] = useState(0);
  const pl = p.plans[plan];
  const perMonth = Math.round(pl.price / pl.months);
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="shop-tilt shop-glass relative rounded-3xl p-5 flex flex-col"
      {...tiltHandlers()}
    >
      <div className="spot" />
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[.14em] uppercase text-white/55">
          <span className="h-2 w-2 rounded-full" style={{ background: p.accent, boxShadow: `0 0 12px ${p.accent}` }} />
          {p.category}
        </span>
        {p.badge && <span className="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-[rgba(224,16,63,.18)] text-[#fda4af] border border-[rgba(255,77,109,.35)]">{p.badge}</span>}
      </div>
      <div className="pop mt-6">
        <div className="h-14 w-14 rounded-2xl grid place-items-center text-xl font-black" style={{ background: `linear-gradient(135deg, ${p.accent}33, rgba(224,16,63,.25))`, border: `1px solid ${p.accent}55` }}>
          {p.name.charAt(0)}
        </div>
        <h3 className="mt-4 text-xl font-extrabold tracking-tight">{p.name}</h3>
        <p className="bn mt-1 text-sm text-white/55">{p.tagline}</p>
      </div>
      <div className="mt-5 flex gap-1.5">
        {p.plans.map((x, i) => (
          <button key={x.months} onClick={() => setPlan(i)} data-on={i === plan} className="shop-chip bn rounded-full px-3 py-1.5 text-xs font-semibold">{x.label}</button>
        ))}
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <AnimatePresence mode="popLayout">
            <motion.div key={pl.price} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} className="text-2xl font-black shop-num">{taka(pl.price)}</motion.div>
          </AnimatePresence>
          <div className="bn text-xs text-white/45">{pl.months > 1 ? `মাসে ${taka(perMonth)}` : "প্রতি মাস"}</div>
        </div>
        <button
          aria-label={`Add ${p.name} to cart`}
          onClick={(e) => onAdd(p, pl.months, e.currentTarget.getBoundingClientRect())}
          className="group h-11 w-11 shrink-0 rounded-full grid place-items-center bg-white text-[#02060e] hover:bg-[#ff4d6d] hover:text-white transition-colors"
        >
          <Plus className="h-5 w-5 transition-transform group-hover:rotate-90" />
        </button>
      </div>
    </motion.article>
  );
}

export default function ShopHome() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ShopScene | null>(null);
  const heroRef = useRef<HTMLElement>(null);
  const flowRef = useRef<HTMLElement>(null);
  const cartBtnRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [canvasOpacity, setCanvasOpacity] = useState(1);
  const [scrolled, setScrolled] = useState(false);
  const [cat, setCat] = useState<(typeof SHOP_CATEGORIES)[number]>("All");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>(() => {
    try { return JSON.parse(localStorage.getItem("subspot-shop-cart") || "[]"); } catch { return []; }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const [flyers, setFlyers] = useState<{ id: number; x: number; y: number; tx: number; ty: number }[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [trackMsg, setTrackMsg] = useState("");
  const [hh, mm, ss] = useCountdownToDhakaMidnight();

  useEffect(() => { document.title = "Subspot Shop — Premium subscriptions in Bangladesh"; }, []);
  useEffect(() => { localStorage.setItem("subspot-shop-cart", JSON.stringify(cart)); }, [cart]);

  // three.js scene
  useEffect(() => {
    const c = canvasRef.current; if (!c) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: ShopScene | null = null;
    try { scene = createShopScene(c, SHOP_PRODUCTS, { reducedMotion: reduced }); } catch { scene = null; } // no WebGL: page still works
    sceneRef.current = scene;
    const onMove = (e: PointerEvent) => scene?.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); scene?.dispose(); sceneRef.current = null; };
  }, []);

  // scroll -> scene progress, active step, header, progress bar
  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY, vh = window.innerHeight;
      const heroH = heroRef.current?.offsetHeight || vh;
      const fTop = flowRef.current?.offsetTop || heroH;
      const fH = flowRef.current?.offsetHeight || vh * 3;
      const hero = Math.min(1, Math.max(0, y / heroH));
      const flow = Math.min(1, Math.max(0, (y - fTop) / (fH - vh)));
      const after = Math.min(1, Math.max(0, (y - (fTop + fH - vh)) / (vh * 0.8)));
      sceneRef.current?.setProgress({ hero, flow, after });
      setStep(flow < 0.34 ? 0 : flow < 0.68 ? 1 : 2);
      setCanvasOpacity(1 - after * 0.72);
      setScrolled(y > 24);
      const docH = document.documentElement.scrollHeight - vh;
      if (barRef.current) barRef.current.style.transform = `scaleX(${docH > 0 ? y / docH : 0})`;
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  const shown = useMemo(() => SHOP_PRODUCTS.filter((p) =>
    (cat === "All" || p.category === cat) && (!query || p.name.toLowerCase().includes(query.toLowerCase()))), [cat, query]);

  const lines = cart.map((l) => {
    const p = SHOP_PRODUCTS.find((x) => x.id === l.id)!;
    const plan = p?.plans.find((x) => x.months === l.months);
    return p && plan ? { ...l, p, plan, total: plan.price * l.qty } : null;
  }).filter(Boolean) as (CartLine & { p: ShopProduct; plan: ShopProduct["plans"][number]; total: number })[];
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  const addToCart = (p: ShopProduct, months: number, from: DOMRect) => {
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id && l.months === months);
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      return [...c, { id: p.id, months, qty: 1 }];
    });
    const to = cartBtnRef.current?.getBoundingClientRect();
    if (to) {
      const id = Date.now() + Math.random();
      setFlyers((f) => [...f, { id, x: from.left + from.width / 2, y: from.top + from.height / 2, tx: to.left + to.width / 2, ty: to.top + to.height / 2 }]);
      setTimeout(() => { setFlyers((f) => f.filter((x) => x.id !== id)); setBump((b) => b + 1); }, 700);
    }
  };
  const changeQty = (id: string, months: number, d: number) =>
    setCart((c) => c.map((l) => (l.id === id && l.months === months ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));

  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="shop min-h-screen">
      <style>{CSS}</style>
      <div ref={barRef} className="shop-progress" style={{ transform: "scaleX(0)", width: "100%" }} />
      <canvas ref={canvasRef} className="shop-canvas" style={{ opacity: canvasOpacity }} aria-hidden="true" />
      <div className="shop-vignette" />
      <div className="shop-grain" />

      {/* header */}
      <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? "py-2" : "py-4"}`}>
        <div className={`mx-auto max-w-7xl px-4 sm:px-6`}>
          <div className={`flex items-center justify-between rounded-full px-4 sm:px-5 py-2.5 transition-all duration-300 ${scrolled ? "shop-glass shadow-[0_10px_40px_-15px_rgba(0,0,0,.8)]" : ""}`}>
            <a href="/shop" className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-xl grid place-items-center bg-gradient-to-br from-[#ff4d6d] to-[#c50337] shadow-[0_0_24px_rgba(224,16,63,.6)]"><ShoppingBag className="h-4 w-4" /></span>
              <span className="font-extrabold tracking-tight text-lg">Subspot<span className="text-[#ff4d6d]">.</span>shop</span>
            </a>
            <nav className="hidden md:flex items-center gap-7 text-sm text-white/70">
              <button onClick={() => go("products")} className="hover:text-white transition-colors">Shop</button>
              <button onClick={() => go("how")} className="hover:text-white transition-colors">How it works</button>
              <button onClick={() => go("deal")} className="hover:text-white transition-colors">Deals</button>
              <button onClick={() => go("track")} className="hover:text-white transition-colors">Track order</button>
            </nav>
            <div className="flex items-center gap-2">
              <button onClick={() => go("products")} aria-label="Search" className="h-10 w-10 rounded-full grid place-items-center hover:bg-white/10 transition-colors"><Search className="h-[18px] w-[18px]" /></button>
              <motion.button
                ref={cartBtnRef}
                key={bump}
                animate={bump ? { scale: [1, 1.25, 1] } : undefined}
                transition={{ duration: 0.35 }}
                onClick={() => setCartOpen(true)}
                aria-label="Open cart"
                className="relative h-10 w-10 rounded-full grid place-items-center bg-white/10 hover:bg-white/15 transition-colors"
              >
                <ShoppingBag className="h-[18px] w-[18px]" />
                {count > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#e0103f] text-[11px] font-bold grid place-items-center shop-num">{count}</span>}
              </motion.button>
            </div>
          </div>
        </div>
      </header>

      <main className="shop-layer">
        {/* hero */}
        <section ref={heroRef} className="relative min-h-[100svh] flex items-end md:items-center">
          <div aria-hidden="true" className="hidden md:block absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(90deg, rgba(2,6,14,.82) 0%, rgba(2,6,14,.45) 38%, transparent 58%)" }} />
          <div className="relative mx-auto max-w-7xl w-full px-5 sm:px-6 pb-16 md:pb-0 pt-28">
            <div className="max-w-xl">
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="inline-flex items-center gap-2 rounded-full shop-glass px-3 py-1.5 text-xs text-white/80">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ff4d6d] opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#ff4d6d]" /></span>
                <span className="bn">মিনিটে ডেলিভারি · bKash · Nagad</span>
              </motion.div>
              <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="mt-5 text-[2.7rem] leading-[1.02] sm:text-6xl lg:text-7xl font-black tracking-[-0.04em]">
                Every premium<br />subscription. <span className="shop-grad">One tap.</span>
              </motion.h1>
              <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.7 }} className="bn mt-5 text-base sm:text-lg text-white/65 leading-relaxed">
                Netflix, Prime, Spotify, ChatGPT — বাংলাদেশি টাকায়, বৈধ ও নিশ্চিন্ত। পে করুন, আর কয়েক মিনিটেই দেখা শুরু।
              </motion.p>
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="mt-8 flex flex-wrap gap-3">
                <button onClick={() => go("products")} className="shop-btn">Shop now <ArrowRight className="h-4 w-4" /></button>
                <button onClick={() => go("track")} className="shop-ghost"><PackageSearch className="h-4 w-4" /> Track order</button>
              </motion.div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-white/55">
                <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#ff4d6d]" /><span className="bn">পুরো মেয়াদে গ্যারান্টি</span></span>
                <span className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-[#ff4d6d]" /><span className="bn">২৪/৭ সাপোর্ট</span></span>
                <span className="inline-flex items-center gap-2"><Star className="h-4 w-4 text-[#ff4d6d]" /><span className="bn">১৫০+ নিয়মিত কাস্টমার</span></span>
              </motion.div>
            </div>
          </div>
          <button onClick={() => go("how")} className="hidden md:flex absolute bottom-8 left-1/2 -translate-x-1/2 flex-col items-center gap-2 text-[11px] uppercase tracking-[.25em] text-white/40">
            Scroll <ChevronDown className="h-4 w-4 shop-scrollcue" />
          </button>
        </section>

        {/* marquee */}
        <section aria-hidden="true" className="relative py-6 -rotate-2 my-6">
          <div className="absolute inset-0 bg-gradient-to-r from-[#c50337] via-[#e0103f] to-[#c50337] opacity-95" />
          <div className="relative overflow-hidden">
            <div className="shop-marquee">
              {[0, 1].map((k) => (
                <div key={k} className="flex shrink-0 items-center">
                  {SHOP_PRODUCTS.map((p) => (
                    <span key={p.id + k} className="mx-6 inline-flex items-center gap-6 text-xl sm:text-2xl font-black uppercase tracking-tight whitespace-nowrap">
                      {p.name}<Sparkles className="h-5 w-5 opacity-70" />
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* pinned scroll story; the 3D cards move through ring -> helix -> deck -> burst */}
        <section id="how" ref={flowRef} className="relative" style={{ height: "320vh" }}>
          <div className="sticky top-0 h-[100svh] flex items-end md:items-center pb-8 md:pb-0">
            <div className="mx-auto max-w-7xl w-full px-5 sm:px-6 grid md:grid-cols-2 gap-10 items-center">
              <div className="max-w-lg">
                <div className="text-xs uppercase tracking-[.3em] text-[#ff4d6d] font-semibold">How it works</div>
                <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-[-0.03em] leading-[1.05]">
                  Tap to stream in<br /><span className="shop-grad">three steps</span>
                </h2>
                <div className="mt-8 space-y-3">
                  {STEPS.map((s, i) => {
                    const Icon = s.icon; const on = i === step;
                    return (
                      <div key={s.k} className="shop-step rounded-2xl p-4 sm:p-5 flex gap-4 border"
                        style={{ opacity: on ? 1 : 0.38, transform: on ? "translateX(0)" : "translateX(-6px)", borderColor: on ? "rgba(255,77,109,.45)" : "rgba(255,255,255,.06)", background: on ? "linear-gradient(135deg,rgba(70,6,24,.82),rgba(8,6,14,.78))" : "rgba(2,6,14,.6)", backdropFilter: "blur(10px)" } as CSSProperties}>
                        <div className="h-11 w-11 shrink-0 rounded-xl grid place-items-center" style={{ background: on ? "linear-gradient(135deg,#ff4d6d,#c50337)" : "rgba(255,255,255,.06)" }}><Icon className="h-5 w-5" /></div>
                        <div>
                          <div className="flex items-baseline gap-2"><span className="text-xs font-bold text-white/40 shop-num">{s.k}</span><span className="bn text-lg font-bold">{s.title}</span><span className="text-xs text-white/40">{s.en}</span></div>
                          <p className={`bn text-sm text-white/60 leading-relaxed overflow-hidden transition-all duration-500 ${on ? "max-h-24 mt-1" : "max-h-0"}`}>{s.body}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="hidden md:block" />
            </div>
          </div>
        </section>

        {/* products */}
        <section id="products" className="relative py-24 sm:py-32">
          <div className="shop-orb h-96 w-96 bg-[#c50337]/30 -left-40 top-20" />
          <div className="mx-auto max-w-7xl px-5 sm:px-6 relative">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
              <div>
                <div className="text-xs uppercase tracking-[.3em] text-[#ff4d6d] font-semibold">The collection</div>
                <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-[-0.03em]">Pick your <span className="shop-grad">plan</span></h2>
              </div>
              <label className="shop-glass flex items-center gap-2 rounded-full px-4 py-2.5 w-full md:w-80">
                <Search className="h-4 w-4 text-white/40" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search subscriptions" className="bg-transparent outline-none text-sm w-full placeholder:text-white/35" />
              </label>
            </div>
            <div className="mt-8 flex gap-2 overflow-x-auto pb-2 -mx-5 px-5 sm:mx-0 sm:px-0 [scrollbar-width:none]">
              {SHOP_CATEGORIES.map((c) => (
                <button key={c} onClick={() => setCat(c)} data-on={cat === c} className="shop-chip shrink-0 rounded-full px-4 py-2 text-sm font-semibold">{c}</button>
              ))}
            </div>
            <motion.div layout className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <AnimatePresence>
                {shown.map((p) => <ProductCard key={p.id} p={p} onAdd={addToCart} />)}
              </AnimatePresence>
            </motion.div>
            {shown.length === 0 && <p className="bn mt-10 text-center text-white/50">কিছু পাওয়া যায়নি। অন্য নাম লিখে দেখুন।</p>}
          </div>
        </section>

        {/* flash deal */}
        <section id="deal" className="relative py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-6">
            <motion.div initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.6 }}
              className="relative overflow-hidden rounded-[2rem] p-8 sm:p-12 border border-[rgba(255,77,109,.3)]"
              style={{ background: "radial-gradient(120% 140% at 100% 0%, rgba(224,16,63,.55), rgba(40,6,18,.9) 45%, rgba(4,6,14,.95) 80%)" }}>
              <div className="absolute -right-24 -bottom-24 h-80 w-80 rounded-full border border-[rgba(255,77,109,.25)]" />
              <div className="absolute -right-10 -bottom-10 h-52 w-52 rounded-full border border-[rgba(255,77,109,.35)]" />
              <div className="relative grid md:grid-cols-[1.2fr_1fr] gap-8 items-center">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider"><Zap className="h-3.5 w-3.5 text-[#fda4af]" /> Flash deal</div>
                  <h3 className="mt-4 text-3xl sm:text-5xl font-black tracking-[-0.03em] leading-[1.05]">Netflix Premium<br /><span className="shop-grad">6 মাস, ১৫% কম</span></h3>
                  <p className="bn mt-4 text-white/65 max-w-md">আজ রাত ১২টা পর্যন্ত। কুপন অটো অ্যাপ্লাই হবে চেকআউটে।</p>
                  <button onClick={(e) => addToCart(SHOP_PRODUCTS[0], 6, e.currentTarget.getBoundingClientRect())} className="shop-btn mt-7">Grab the deal <ArrowRight className="h-4 w-4" /></button>
                </div>
                <div className="flex gap-3 sm:gap-4 md:justify-end">
                  {[[hh, "ঘণ্টা"], [mm, "মিনিট"], [ss, "সেকেন্ড"]].map(([v, l]) => (
                    <div key={l} className="shop-glass rounded-2xl w-24 sm:w-28 py-5 text-center">
                      <div className="text-4xl sm:text-5xl font-black shop-num">{v}</div>
                      <div className="bn mt-1 text-xs text-white/50">{l}</div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* why us bento */}
        <section className="relative py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-6">
            <div className="text-xs uppercase tracking-[.3em] text-[#ff4d6d] font-semibold">Why Subspot</div>
            <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-[-0.03em] max-w-2xl">Built for <span className="shop-grad">Bangladesh</span>, not just sold here</h2>
            <div className="mt-10 grid gap-4 md:grid-cols-6 md:grid-rows-2">
              {[
                { cls: "md:col-span-3 md:row-span-2", icon: CreditCard, t: "bKash · Nagad · Card", b: "যেটায় সুবিধা সেটায় পে করুন। পেমেন্ট ভেরিফাই হয় সাথে সাথে।", big: true },
                { cls: "md:col-span-3", icon: Zap, t: "মিনিটে ডেলিভারি", b: "পেমেন্টের পর অ্যাক্সেস WhatsApp ও ইমেইলে।" },
                { cls: "md:col-span-2", icon: MessageCircle, t: "রিনিউ রিমাইন্ডার", b: "মেয়াদ শেষের আগেই জানিয়ে দেই।" },
                { cls: "md:col-span-1", icon: Truck, t: "Track", b: "লাইভ স্ট্যাটাস" },
              ].map((x, i) => {
                const Icon = x.icon;
                return (
                  <motion.div key={x.t} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.55 }}
                    className={`shop-tilt shop-glass relative rounded-3xl p-6 overflow-hidden ${x.cls}`} {...tiltHandlers()}>
                    <div className="spot" />
                    <Icon className="h-6 w-6 text-[#ff4d6d]" />
                    <h3 className="bn mt-4 text-xl font-bold">{x.t}</h3>
                    <p className="bn mt-2 text-sm text-white/55">{x.b}</p>
                    {x.big && (
                      <div className="mt-10 grid grid-cols-3 gap-3">
                        {[[150, "+", "কাস্টমার"], [24, "/7", "সাপোর্ট"], [10, "+", "সার্ভিস"]].map(([n, s, l]) => (
                          <div key={String(l)} className="rounded-2xl bg-white/[.03] border border-white/10 p-4">
                            <div className="text-3xl font-black"><Counter to={Number(n)} suffix={String(s)} /></div>
                            <div className="bn text-xs text-white/45 mt-1">{l}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ + track */}
        <section id="track" className="relative py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-6 grid lg:grid-cols-2 gap-10">
            <div className="shop-glass rounded-[2rem] p-7 sm:p-10 h-fit">
              <PackageSearch className="h-7 w-7 text-[#ff4d6d]" />
              <h2 className="mt-4 text-3xl sm:text-4xl font-black tracking-[-0.03em]">Track your order</h2>
              <p className="bn mt-2 text-white/55">ফোন নম্বর আর অর্ডার নম্বর দিন।</p>
              <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); setTrackMsg("অর্ডার ট্র্যাকিং শপ চালু হলে (ফেজ ১) কাজ করবে।"); }}>
                <input required inputMode="tel" placeholder="01XXXXXXXXX" className="w-full rounded-2xl bg-white/[.04] border border-white/10 px-4 py-3.5 outline-none focus:border-[#ff4d6d] transition-colors" />
                <input required placeholder="Order no. (e.g. SS-10234)" className="w-full rounded-2xl bg-white/[.04] border border-white/10 px-4 py-3.5 outline-none focus:border-[#ff4d6d] transition-colors" />
                <button className="shop-btn w-full justify-center">Track <ArrowRight className="h-4 w-4" /></button>
                {trackMsg && <p className="bn text-sm text-[#fda4af]">{trackMsg}</p>}
              </form>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[.3em] text-[#ff4d6d] font-semibold">FAQ</div>
              <h2 className="mt-3 text-3xl sm:text-4xl font-black tracking-[-0.03em]">Questions, answered</h2>
              <div className="mt-6 divide-y divide-white/10 border-y border-white/10">
                {FAQ.map((f, i) => (
                  <div key={f.q}>
                    <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="w-full flex items-center justify-between gap-4 py-5 text-left">
                      <span className="bn font-semibold">{f.q}</span>
                      <Plus className={`h-5 w-5 shrink-0 text-[#ff4d6d] transition-transform duration-300 ${openFaq === i ? "rotate-45" : ""}`} />
                    </button>
                    <AnimatePresence initial={false}>
                      {openFaq === i && (
                        <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="bn overflow-hidden text-white/60 pb-5 text-sm leading-relaxed">{f.a}</motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* footer */}
        <footer className="relative mt-10 border-t border-white/10">
          <div className="overflow-hidden py-10 select-none" aria-hidden="true">
            <div className="shop-marquee rev">
              {[0, 1].map((k) => (
                <span key={k} className="pr-10 text-[16vw] md:text-[11vw] leading-none font-black tracking-[-0.05em] whitespace-nowrap" style={{ WebkitTextStroke: "1px rgba(255,77,109,.35)", color: "transparent" }}>
                  SUBSPOT SHOP · SUBSPOT SHOP ·
                </span>
              ))}
            </div>
          </div>
          <div className="mx-auto max-w-7xl px-5 sm:px-6 pb-10 flex flex-col md:flex-row gap-6 md:items-center md:justify-between text-sm text-white/45">
            <div className="flex flex-wrap gap-2">
              {["bKash", "Nagad", "Visa", "Mastercard", "Bank"].map((m) => <span key={m} className="rounded-lg border border-white/10 bg-white/[.03] px-3 py-1.5 text-xs font-semibold text-white/70">{m}</span>)}
            </div>
            <div className="flex gap-6">
              <a href="/client" className="hover:text-white">Customer portal</a>
              <button onClick={() => go("track")} className="hover:text-white">Track order</button>
              <span>© {new Date().getFullYear()} The Subspot</span>
            </div>
          </div>
        </footer>
      </main>

      {/* flying add-to-cart dots */}
      {flyers.map((f) => (
        <motion.div key={f.id} className="shop-fly" initial={{ x: f.x - 7, y: f.y - 7, scale: 1 }} animate={{ x: [f.x - 7, (f.x + f.tx) / 2 - 7, f.tx - 7], y: [f.y - 7, Math.min(f.y, f.ty) - 120, f.ty - 7], scale: [1, 1.4, 0.5] }} transition={{ duration: 0.7, ease: "easeInOut" }} style={{ left: 0, top: 0 }} />
      ))}

      {/* cart drawer */}
      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCartOpen(false)} />
            <motion.aside role="dialog" aria-label="Cart" className="fixed right-0 top-0 bottom-0 z-[71] w-full sm:w-[420px] flex flex-col border-l border-[rgba(255,77,109,.2)]"
              style={{ background: "linear-gradient(180deg,#0b0610,#02060e)" }}
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 300 }}>
              <div className="flex items-center justify-between p-5 border-b border-white/10">
                <div className="font-extrabold text-lg">Your cart <span className="text-white/40 font-semibold shop-num">({count})</span></div>
                <button onClick={() => setCartOpen(false)} aria-label="Close cart" className="h-9 w-9 rounded-full grid place-items-center hover:bg-white/10"><X className="h-5 w-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {lines.length === 0 && <div className="bn text-center text-white/45 py-16">কার্ট খালি। একটা প্ল্যান বেছে নিন।</div>}
                {lines.map((l) => (
                  <div key={l.id + l.months} className="shop-glass rounded-2xl p-4 flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl grid place-items-center font-black" style={{ background: `${l.p.accent}33` }}>{l.p.name.charAt(0)}</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold truncate">{l.p.name}</div>
                      <div className="bn text-xs text-white/50">{l.plan.label} · {taka(l.plan.price)}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => changeQty(l.id, l.months, -1)} aria-label="Less" className="h-7 w-7 rounded-full grid place-items-center bg-white/10"><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-5 text-center shop-num text-sm">{l.qty}</span>
                      <button onClick={() => changeQty(l.id, l.months, 1)} aria-label="More" className="h-7 w-7 rounded-full grid place-items-center bg-white/10"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-5 border-t border-white/10">
                <div className="flex justify-between text-white/60 text-sm"><span>Subtotal</span><span className="shop-num text-white font-bold text-lg">{taka(subtotal)}</span></div>
                <button disabled={!lines.length} className="shop-btn w-full justify-center mt-4 disabled:opacity-40 disabled:pointer-events-none">
                  Checkout <ArrowRight className="h-4 w-4" />
                </button>
                <p className="bn mt-2 text-center text-xs text-white/40">চেকআউট ফেজ ১-এ চালু হবে (ডিজাইন প্রিভিউ)।</p>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
