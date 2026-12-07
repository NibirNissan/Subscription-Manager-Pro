// /shop front page (design preview). A separate site from the subscription portal:
// no auth, no portal API calls. Products are demo data until the shop CMS lands.
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SHOP_PRODUCTS, SHOP_CATEGORIES, taka, type ShopProduct } from "./products";
import { createShopScene, type ShopScene } from "./shop-scene";

type CartLine = { id: string; months: number; qty: number };

const STAGES = [
  { a: "One membership.", b: "Every", em: "screen.", sub: "Netflix, Prime, Spotify, ChatGPT — বাংলাদেশি টাকায়, এক জায়গা থেকে।" },
  { a: "Pay the way", b: "Bangladesh", em: "pays.", sub: "bKash, Nagad, কার্ড বা ব্যাংক। পেমেন্ট সাথে সাথে ভেরিফাই হয়।" },
  { a: "Delivered in", b: "", em: "minutes.", sub: "অ্যাক্সেস আসে WhatsApp ও ইমেইলে। মেয়াদ শেষের আগেই রিমাইন্ডার।" },
];

const STAGE_MS = 5200;

const PRINCIPLES = [
  { n: "01", t: "Genuine access", b: "প্রতিটা অ্যাকাউন্ট আমরা নিজে সেটআপ করি, পুরো মেয়াদে দায়িত্ব নিই।" },
  { n: "02", t: "Priced in taka", b: "ডলার কার্ড লাগবে না। দাম টাকায়, পেমেন্ট আপনার পরিচিত মাধ্যমে।" },
  { n: "03", t: "People, not bots", b: "সমস্যা হলে WhatsApp-এ মানুষ উত্তর দেয়, সাধারণত কয়েক মিনিটে।" },
];

const FAQ = [
  { q: "অর্ডারের কতক্ষণ পর অ্যাক্সেস পাব?", a: "পেমেন্ট ভেরিফাই হওয়ার পর সাধারণত কয়েক মিনিটের মধ্যে WhatsApp ও ইমেইলে অ্যাক্সেস পাঠানো হয়।" },
  { q: "কোন কোন পেমেন্ট মেথড আছে?", a: "bKash, Nagad, কার্ড ও ব্যাংক ট্রান্সফার।" },
  { q: "মাঝপথে সমস্যা হলে?", a: "পুরো মেয়াদে সাপোর্ট পাবেন। WhatsApp-এ মেসেজ দিলেই টিম দেখে নেবে।" },
  { q: "রিনিউ কীভাবে করব?", a: "মেয়াদ শেষের আগে রিমাইন্ডার যাবে। একই অ্যাকাউন্টে এক ক্লিকে রিনিউ করা যাবে।" },
];

const CSS = `
.sx{--ink:#0c0b0d;--paper:#f3efe8;--red:#c50337;--red2:#e0103f;--mute:rgba(243,239,232,.58);--line:rgba(243,239,232,.12);background:var(--ink);color:var(--paper);font-family:'Inter Tight',Inter,system-ui,sans-serif;overflow-x:clip;-webkit-font-smoothing:antialiased}
.sx .bn{font-family:'Hind Siliguri','Inter Tight',sans-serif}
.sx .serif{font-family:'Instrument Serif',Georgia,serif;font-style:italic;font-weight:400;letter-spacing:-.01em}
.sx .num{font-variant-numeric:tabular-nums}
.sx .eyebrow{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);font-weight:500}
.sx .btn{display:inline-flex;align-items:center;gap:.6rem;height:48px;padding:0 22px;border-radius:999px;background:var(--paper);color:var(--ink);font-weight:600;font-size:15px;transition:background .25s,transform .25s}
.sx .btn:hover{background:#fff;transform:translateY(-1px)}
.sx .btn-red{background:var(--red);color:#fff}
.sx .btn-red:hover{background:var(--red2)}
.sx .link{position:relative;font-weight:500}
.sx .link::after{content:"";position:absolute;left:0;right:0;bottom:-3px;height:1px;background:currentColor;transform:scaleX(0);transform-origin:right;transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.sx .link:hover::after,.sx .link[data-on="true"]::after{transform:scaleX(1);transform-origin:left}
.sx .row{transition:background .3s}
.sx .row:hover{background:rgba(12,11,13,.035)}
.sx .seg button{transition:color .2s,background .2s}
.sx .seg button[data-on="true"]{background:var(--ink);color:var(--paper)}
.sx .marq{display:flex;width:max-content;animation:sxm 60s linear infinite}
@keyframes sxm{to{transform:translateX(-50%)}}
@keyframes sxbar{from{width:0}to{width:100%}}
@keyframes sxcue{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
.sx .sxcue{display:inline-block;animation:sxcue 1.6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.sx .sxcue{animation:none}}
@media (prefers-reduced-motion: reduce){.sx .marq{animation:none}}
`;

function useFonts() {
  useEffect(() => {
    const id = "sx-fonts";
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap";
    document.head.appendChild(l);
  }, []);
}

function useCountdownToDhakaMidnight() {
  const calc = () => {
    const now = Date.now();
    const next = Math.ceil((now + 6 * 3600e3) / 864e5) * 864e5 - 6 * 3600e3; // Dhaka is UTC+6
    return Math.max(0, next - now);
  };
  const [ms, setMs] = useState(calc);
  useEffect(() => { const id = setInterval(() => setMs(calc()), 1000); return () => clearInterval(id); }, []);
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

function Wordmark() {
  return <span className="tracking-[-0.02em]"><span className="serif">The</span> <span className="font-semibold">Subspot</span></span>;
}

const EASE = [0.2, 0.7, 0.2, 1] as const;
const reveal = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-80px" }, transition: { duration: 0.8, ease: EASE } };

function CatalogueRow({ p, i, onAdd, onHover }: { p: ShopProduct; i: number; onAdd: (p: ShopProduct, months: number) => void; onHover: (p: ShopProduct | null) => void }) {
  const [plan, setPlan] = useState(0);
  const pl = p.plans[plan];
  return (
    <motion.li layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
      onPointerEnter={() => onHover(p)} onPointerLeave={() => onHover(null)}
      className="row border-t border-[rgba(12,11,13,.12)] grid grid-cols-[1fr_auto_auto] md:grid-cols-[48px_1.3fr_1fr_auto_100px_auto] items-center gap-x-4 md:gap-x-6 gap-y-3 py-5 md:py-6 px-1">
      <span className="num text-sm text-[rgba(12,11,13,.4)] hidden md:block">{String(i + 1).padStart(2, "0")}</span>
      <div className="min-w-0 col-span-3 md:col-span-1">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p.accent }} />
          <span className="text-[22px] md:text-2xl font-medium tracking-[-0.02em] truncate">{p.name}</span>
          {p.badge && <span className="text-[11px] uppercase tracking-[.12em] text-[var(--red)] font-semibold whitespace-nowrap">{p.badge}</span>}
        </div>
        <div className="bn text-sm text-[rgba(12,11,13,.55)] mt-0.5 md:hidden">{p.tagline}</div>
      </div>
      <div className="bn text-[15px] text-[rgba(12,11,13,.6)] hidden md:block">{p.tagline}</div>
      <div className="seg flex rounded-full border border-[rgba(12,11,13,.15)] p-0.5 text-[13px] justify-self-start">
        {p.plans.map((x, j) => (
          <button key={x.months} data-on={j === plan} onClick={() => setPlan(j)} className="rounded-full px-3 h-8 font-medium num">{x.months}M</button>
        ))}
      </div>
      <div className="text-right">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={pl.price} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.25 }} className="serif text-[28px] leading-none num">{taka(pl.price)}</motion.div>
        </AnimatePresence>
      </div>
      <button onClick={() => onAdd(p, pl.months)} className="h-10 px-4 rounded-full border border-[rgba(12,11,13,.2)] text-sm font-medium hover:bg-[var(--ink)] hover:text-[var(--paper)] hover:border-[var(--ink)] transition-colors">Add</button>
    </motion.li>
  );
}

export default function ShopHome() {
  useFonts();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ShopScene | null>(null);
  const heroRef = useRef<HTMLElement>(null);
  const catalogueRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);
  const [paused, setPaused] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [onLight, setOnLight] = useState(false);
  const [cat, setCat] = useState<(typeof SHOP_CATEGORIES)[number]>("All");
  const [cart, setCart] = useState<CartLine[]>(() => { try { return JSON.parse(localStorage.getItem("subspot-shop-cart") || "[]"); } catch { return []; } });
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hover, setHover] = useState<ShopProduct | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [trackMsg, setTrackMsg] = useState("");
  const countdown = useCountdownToDhakaMidnight();

  useEffect(() => { document.title = "The Subspot — Premium subscriptions, priced in taka"; }, []);
  useEffect(() => { localStorage.setItem("subspot-shop-cart", JSON.stringify(cart)); }, [cart]);

  useEffect(() => {
    const c = canvasRef.current; if (!c) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: ShopScene | null = null;
    try { scene = createShopScene(c, SHOP_PRODUCTS.slice(0, 7), { reducedMotion: reduced }); } catch { scene = null; } // no WebGL: page still works
    sceneRef.current = scene;
    const onMove = (e: PointerEvent) => {
      scene?.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
      if (previewRef.current) previewRef.current.style.transform = `translate(${e.clientX + 28}px, ${e.clientY - 70}px)`;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); scene?.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY, vh = window.innerHeight;
      const h = heroRef.current;
      const height = h?.offsetHeight ?? vh;
      const p = Math.min(1, Math.max(0, y / height));
      sceneRef.current?.setProgress(p);
      sceneRef.current?.setActive(y < height);
      setScrolled(y > 10);
      const cs = catalogueRef.current;
      setOnLight(!!cs && y + 32 >= cs.offsetTop && y + 32 < cs.offsetTop + cs.offsetHeight);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  // the three hero lines take turns; the 3D card follows
  useEffect(() => { sceneRef.current?.setStage(stage); }, [stage]);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setStage((n) => (n + 1) % STAGES.length), STAGE_MS);
    return () => window.clearTimeout(id);
  }, [stage, paused]);

  const shown = useMemo(() => SHOP_PRODUCTS.filter((p) => cat === "All" || p.category === cat), [cat]);
  const lines = cart.map((l) => {
    const p = SHOP_PRODUCTS.find((x) => x.id === l.id);
    const plan = p?.plans.find((x) => x.months === l.months);
    return p && plan ? { ...l, p, plan, total: plan.price * l.qty } : null;
  }).filter(Boolean) as (CartLine & { p: ShopProduct; plan: ShopProduct["plans"][number]; total: number })[];
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  const addToCart = (p: ShopProduct, months: number) => {
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id && l.months === months);
      return i >= 0 ? c.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l)) : [...c, { id: p.id, months, qty: 1 }];
    });
    setToast(`${p.name} · ${months} month${months > 1 ? "s" : ""} added`);
    window.setTimeout(() => setToast(null), 2400);
  };
  const changeQty = (id: string, months: number, d: number) =>
    setCart((c) => c.map((l) => (l.id === id && l.months === months ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  const s = STAGES[stage];

  return (
    <div className="sx min-h-screen">
      <style>{CSS}</style>

      <header className={`fixed top-0 inset-x-0 z-50 transition-colors duration-300 ${scrolled ? (onLight ? "bg-[rgba(243,239,232,.9)] text-[#0c0b0d] border-b border-[rgba(12,11,13,.08)] backdrop-blur-md" : "bg-[rgba(12,11,13,.82)] border-b border-[var(--line)] backdrop-blur-md") : ""}`}>
        <div className="mx-auto max-w-[1320px] px-5 sm:px-8 h-16 flex items-center justify-between">
          <a href="/shop" className="text-[22px]"><Wordmark /></a>
          <nav className="hidden md:flex items-center gap-8 text-[14px] opacity-80">
            <button onClick={() => go("catalogue")} className="link">Catalogue</button>
            <button onClick={() => go("why")} className="link">Why us</button>
            <button onClick={() => go("help")} className="link">Help</button>
            <button onClick={() => go("track")} className="link">Track order</button>
          </nav>
          <button onClick={() => setCartOpen(true)} className="text-[14px] link">Cart (<span className="num">{count}</span>)</button>
        </div>
      </header>

      <main>
        {/* hero: one screen. Lines rotate on their own; the ticker and the catalogue sit right below */}
        <section ref={heroRef} className="relative h-[calc(100svh-124px)] min-h-[560px] max-h-[860px] overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0" style={{ background: "radial-gradient(55% 65% at 72% 45%, rgba(197,3,55,.22), transparent 62%)" }} />
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
          <div className="relative h-full mx-auto max-w-[1320px] px-5 sm:px-8 flex flex-col justify-end md:justify-center pb-10 md:pb-0 pointer-events-none">
            <div className="max-w-[640px] pointer-events-auto" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
              <div className="eyebrow flex items-center gap-3">
                {STAGES.map((_, i) => (
                  <button key={i} onClick={() => setStage(i)} aria-label={`Line ${i + 1}`} className="relative h-[3px] w-9 bg-[var(--line)] overflow-hidden rounded-full">
                    <span className="absolute inset-y-0 left-0 bg-[var(--paper)]" style={i < stage ? { width: "100%" } : i === stage ? { width: paused ? "100%" : undefined, animation: paused ? undefined : `sxbar ${STAGE_MS}ms linear forwards` } : { width: 0 }} key={i === stage ? `on-${stage}` : "off"} />
                  </button>
                ))}
                <span className="hidden sm:inline pl-2">Premium subscriptions · Bangladesh</span>
              </div>
              <div className="relative mt-6 h-[2.05em] text-[46px] sm:text-[68px] lg:text-[86px] leading-[0.98] tracking-[-0.04em] font-medium">
                <AnimatePresence mode="wait">
                  <motion.h1 key={stage} initial="i" animate="a" exit="e" className="absolute inset-x-0 top-0">
                    {[s.a, s.b].map((line, li) => (
                      <span key={li} className="block overflow-hidden pb-[0.08em]">
                        <motion.span className="block" variants={{ i: { y: "110%" }, a: { y: 0 }, e: { y: "-110%" } }} transition={{ duration: 0.7, delay: li * 0.07, ease: EASE }}>
                          {line}{li === 1 && <>{line ? " " : ""}<span className="serif text-[#ff5b78]">{s.em}</span></>}
                        </motion.span>
                      </span>
                    ))}
                  </motion.h1>
                </AnimatePresence>
              </div>
              <AnimatePresence mode="wait">
                <motion.p key={stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4 }} className="bn mt-5 max-w-[460px] min-h-[3.3em] text-[17px] leading-relaxed text-[var(--mute)]">{s.sub}</motion.p>
              </AnimatePresence>
              <div className="mt-9 flex items-center gap-6">
                <button onClick={() => go("catalogue")} className="btn">Browse plans <span aria-hidden>→</span></button>
                <button onClick={() => go("track")} className="link text-[15px] opacity-80">Track an order</button>
              </div>
            </div>
          </div>
          <button onClick={() => go("catalogue")} className="absolute bottom-6 right-5 sm:right-8 hidden md:flex items-center gap-3 eyebrow hover:text-[var(--paper)] transition-colors">
            <span>{SHOP_PRODUCTS.length} services below</span><span className="sxcue" aria-hidden>↓</span>
          </button>
        </section>

        {/* service ticker */}
        <div aria-hidden="true" className="border-y border-[var(--line)] py-5 overflow-hidden">
          <div className="marq">
            {[0, 1].map((k) => (
              <div key={k} className="flex shrink-0">
                {SHOP_PRODUCTS.map((p) => (
                  <span key={p.id + k} className="px-7 text-[22px] tracking-[-0.02em] text-[var(--mute)] whitespace-nowrap">{p.name}<span className="serif text-[var(--red2)] pl-7">/</span></span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* catalogue on paper */}
        <section id="catalogue" ref={catalogueRef} className="bg-[var(--paper)] text-[var(--ink)] py-24 md:py-32">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <motion.div {...reveal} className="flex flex-col md:flex-row md:items-end md:justify-between gap-8">
              <div>
                <div className="text-[12px] tracking-[.16em] uppercase text-[rgba(12,11,13,.5)] font-medium">The catalogue · <span className="num">{SHOP_PRODUCTS.length}</span> services</div>
                <h2 className="mt-4 text-[44px] sm:text-[64px] leading-[1] tracking-[-0.04em] font-medium">Choose a plan.<br /><span className="serif">Keep it simple.</span></h2>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
                {SHOP_CATEGORIES.map((c) => (
                  <button key={c} data-on={cat === c} onClick={() => setCat(c)} className={`link ${cat === c ? "" : "text-[rgba(12,11,13,.5)]"}`}>{c}</button>
                ))}
              </div>
            </motion.div>
            <ul className="mt-14 border-b border-[rgba(12,11,13,.12)]">
              <AnimatePresence initial={false}>
                {shown.map((p, i) => <CatalogueRow key={p.id} p={p} i={i} onAdd={addToCart} onHover={setHover} />)}
              </AnimatePresence>
            </ul>
            <p className="bn mt-6 text-sm text-[rgba(12,11,13,.5)]">দাম পুরো মেয়াদের। 3M ও 6M প্ল্যানে মাসে খরচ কম পড়ে।</p>
          </div>
        </section>

        {/* tonight's offer */}
        <section className="bg-[var(--red)] text-white">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8 py-10 md:py-12 grid md:grid-cols-[1fr_auto_auto] gap-6 md:gap-12 items-center">
            <div>
              <div className="text-[12px] tracking-[.16em] uppercase opacity-75 font-medium">Tonight only · ends 12:00 AM Dhaka</div>
              <p className="mt-2 text-[28px] sm:text-[40px] leading-[1.05] tracking-[-0.03em] font-medium">Netflix Premium, six months — <span className="serif">15% off.</span></p>
            </div>
            <div className="num text-[44px] sm:text-[56px] font-medium tracking-[-0.03em]">{countdown}</div>
            <button onClick={() => addToCart(SHOP_PRODUCTS[0], 6)} className="btn">Claim offer <span aria-hidden>→</span></button>
          </div>
        </section>

        {/* why us */}
        <section id="why" className="py-24 md:py-32">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <motion.h2 {...reveal} className="max-w-[920px] text-[40px] sm:text-[60px] leading-[1.02] tracking-[-0.04em] font-medium">
              Subscriptions should feel <span className="serif text-[#ff5b78]">effortless.</span> We make sure they do.
            </motion.h2>
            <div className="mt-16 grid md:grid-cols-3 gap-10 md:gap-8">
              {PRINCIPLES.map((x, i) => (
                <motion.div key={x.n} {...reveal} transition={{ ...reveal.transition, delay: i * 0.08 }} className="border-t border-[var(--line)] pt-6">
                  <div className="num text-sm text-[var(--mute)]">{x.n}</div>
                  <h3 className="mt-6 text-[26px] tracking-[-0.02em] font-medium">{x.t}</h3>
                  <p className="bn mt-3 text-[16px] leading-relaxed text-[var(--mute)] max-w-[360px]">{x.b}</p>
                </motion.div>
              ))}
            </div>
            <div className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-y-10 border-t border-[var(--line)] pt-10">
              {[["150+", "active members"], ["10", "services"], ["24/7", "WhatsApp support"], ["4", "ways to pay"]].map(([n, l]) => (
                <motion.div key={l} {...reveal}>
                  <div className="text-[48px] sm:text-[64px] leading-none tracking-[-0.04em] font-medium num">{n}</div>
                  <div className="mt-2 text-sm text-[var(--mute)]">{l}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* help + track */}
        <section id="help" className="border-t border-[var(--line)] py-24 md:py-32">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8 grid lg:grid-cols-[1fr_1.3fr] gap-14">
            <div>
              <h2 className="text-[40px] sm:text-[56px] leading-[1] tracking-[-0.04em] font-medium">Questions,<br /><span className="serif">answered.</span></h2>
              <div id="track" className="mt-14 max-w-[420px] scroll-mt-24">
                <div className="eyebrow">Track an order</div>
                <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setTrackMsg("অর্ডার ট্র্যাকিং শপ চালু হলে কাজ করবে।"); }}>
                  <input required inputMode="tel" placeholder="Phone (01XXXXXXXXX)" className="h-12 bg-transparent border-b border-[var(--line)] outline-none focus:border-[var(--paper)] transition-colors placeholder:text-[rgba(243,239,232,.35)]" />
                  <input required placeholder="Order number" className="h-12 bg-transparent border-b border-[var(--line)] outline-none focus:border-[var(--paper)] transition-colors placeholder:text-[rgba(243,239,232,.35)]" />
                  <button className="btn mt-4 self-start">Track <span aria-hidden>→</span></button>
                  {trackMsg && <p className="bn text-sm text-[#ff8da1]">{trackMsg}</p>}
                </form>
              </div>
            </div>
            <div className="border-t border-[var(--line)]">
              {FAQ.map((f, i) => (
                <div key={f.q} className="border-b border-[var(--line)]">
                  <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="w-full flex items-center justify-between gap-6 py-6 text-left">
                    <span className="bn text-[19px]">{f.q}</span>
                    <span className={`text-2xl font-light transition-transform duration-300 ${openFaq === i ? "rotate-45" : ""}`}>+</span>
                  </button>
                  <AnimatePresence initial={false}>
                    {openFaq === i && (
                      <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
                        <p className="bn pb-6 text-[16px] leading-relaxed text-[var(--mute)] max-w-[560px]">{f.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>
        </section>

        <footer className="border-t border-[var(--line)] pt-16 pb-8 overflow-hidden">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="flex flex-col md:flex-row justify-between gap-8 text-sm text-[var(--mute)]">
              <div className="bn max-w-[320px]">প্রিমিয়াম সাবস্ক্রিপশন, বাংলাদেশি টাকায়। ঢাকা থেকে পরিচালিত।</div>
              <div className="flex flex-wrap gap-x-8 gap-y-2"><span>bKash</span><span>Nagad</span><span>Visa</span><span>Mastercard</span><span>Bank</span></div>
              <div className="flex items-center gap-6">
                <a href="/client" className="link">Customer portal</a>
                <button onClick={() => go("track")} className="link">Track order</button>
              </div>
            </div>
            <div className="mt-14 text-[18vw] md:text-[15vw] leading-[0.85] whitespace-nowrap select-none" aria-hidden="true"><Wordmark /></div>
            <div className="mt-8 flex justify-between text-xs text-[var(--mute)]"><span>© {new Date().getFullYear()} The Subspot</span><span>Dhaka, Bangladesh</span></div>
          </div>
        </footer>
      </main>

      {/* pass preview that follows the cursor over the catalogue (desktop only) */}
      <div ref={previewRef} className="hidden md:block fixed left-0 top-0 z-40 pointer-events-none">
        <AnimatePresence>
          {hover && (
            <motion.div key={hover.id} initial={{ opacity: 0, scale: 0.9, rotate: -5 }} animate={{ opacity: 1, scale: 1, rotate: -2 }} exit={{ opacity: 0, scale: 0.92 }} transition={{ duration: 0.25 }}
              className="w-[230px] aspect-[1.586] rounded-[14px] p-4 flex flex-col justify-between text-[var(--paper)] shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)]"
              style={{ background: "linear-gradient(145deg,#2a272d,#0f0e11)" }}>
              <div className="flex items-center gap-2"><span className="h-4 w-[3px]" style={{ background: hover.accent }} /><span className="text-[15px] font-semibold tracking-[-0.01em]">{hover.name}</span></div>
              <div className="flex items-end justify-between"><span className="serif text-[26px] leading-none">{taka(hover.plans[0].price)}</span><span className="text-[9px] tracking-[.16em] opacity-50">THE SUBSPOT</span></div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
            className="fixed bottom-6 inset-x-0 mx-auto w-max max-w-[92vw] z-[60] rounded-full bg-[var(--paper)] text-[var(--ink)] pl-5 pr-1.5 h-12 flex items-center gap-4 text-sm font-medium shadow-[0_20px_40px_-15px_rgba(0,0,0,.6)]">
            <span className="truncate">{toast}</span>
            <button onClick={() => { setToast(null); setCartOpen(true); }} className="h-9 px-4 rounded-full bg-[var(--ink)] text-[var(--paper)] shrink-0">View cart</button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.div className="fixed inset-0 z-[70] bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCartOpen(false)} />
            <motion.aside role="dialog" aria-label="Cart" className="fixed right-0 top-0 bottom-0 z-[71] w-full sm:w-[440px] bg-[var(--paper)] text-[var(--ink)] flex flex-col"
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.5, ease: EASE }}>
              <div className="flex items-center justify-between px-6 h-16 border-b border-[rgba(12,11,13,.1)]">
                <div className="text-lg font-medium">Cart <span className="num text-[rgba(12,11,13,.45)]">({count})</span></div>
                <button onClick={() => setCartOpen(false)} className="link text-sm">Close</button>
              </div>
              <div className="flex-1 overflow-y-auto px-6">
                {lines.length === 0 && <p className="bn py-16 text-[rgba(12,11,13,.5)]">কার্ট খালি। ক্যাটালগ থেকে একটা প্ল্যান বেছে নিন।</p>}
                {lines.map((l) => (
                  <div key={l.id + l.months} className="py-5 border-b border-[rgba(12,11,13,.1)] flex items-center gap-4">
                    <span className="h-2 w-2 rounded-full" style={{ background: l.p.accent }} />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{l.p.name}</div>
                      <div className="text-sm text-[rgba(12,11,13,.5)] num">{l.months} month{l.months > 1 ? "s" : ""} · {taka(l.plan.price)}</div>
                    </div>
                    <div className="flex items-center gap-3 text-sm num">
                      <button onClick={() => changeQty(l.id, l.months, -1)} aria-label="Less" className="h-8 w-8 rounded-full border border-[rgba(12,11,13,.2)]">−</button>
                      {l.qty}
                      <button onClick={() => changeQty(l.id, l.months, 1)} aria-label="More" className="h-8 w-8 rounded-full border border-[rgba(12,11,13,.2)]">+</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-6 border-t border-[rgba(12,11,13,.1)]">
                <div className="flex items-baseline justify-between"><span className="text-sm text-[rgba(12,11,13,.55)]">Subtotal</span><span className="serif text-[32px] num">{taka(subtotal)}</span></div>
                <button disabled={!lines.length} className="btn btn-red w-full justify-center mt-5 disabled:opacity-40">Checkout <span aria-hidden>→</span></button>
                <p className="bn mt-3 text-xs text-center text-[rgba(12,11,13,.45)]">চেকআউট শপ চালু হলে কাজ করবে (ডিজাইন প্রিভিউ)।</p>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
