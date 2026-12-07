// /shop/checkout: name, phone, payment method. Creates the order, then the
// order page shows exactly how much to send and where.
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { CSS, Wordmark, useFonts } from "./ui";
import { ApiError, readCart, readUtm, shopApi, useCatalogue, writeCart, type CartLine } from "./api";
import { taka } from "./products";

const METHOD_NAME = { bkash: "bKash", nagad: "Nagad" } as const;

export function ShopShell({ children, back = { href: "/shop", label: "Back to shop" } }: { children: React.ReactNode; back?: { href: string; label: string } }) {
  useFonts();
  const [, navigate] = useLocation();
  return (
    <div className="sx min-h-screen">
      <style>{CSS}</style>
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto max-w-[1100px] px-5 sm:px-8 h-16 flex items-center justify-between">
          <a href="/shop" onClick={(e) => { e.preventDefault(); navigate("/shop"); }} className="text-[22px]"><Wordmark /></a>
          <a href={back.href} onClick={(e) => { e.preventDefault(); navigate(back.href); }} className="link text-sm opacity-80">{back.label}</a>
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] px-5 sm:px-8 py-10 md:py-16">{children}</main>
    </div>
  );
}

const field = "h-12 w-full bg-transparent border-b border-[var(--line)] outline-none focus:border-[var(--paper)] transition-colors placeholder:text-[rgba(243,239,232,.35)] text-[16px]";

export default function ShopCheckout() {
  const [, navigate] = useLocation();
  const { products, store, demo, loading } = useCatalogue();
  const [cart, setCart] = useState<CartLine[]>(readCart);
  const [method, setMethod] = useState<"bkash" | "nagad" | "">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { document.title = "Checkout — The Subspot"; }, []);
  useEffect(() => { if (!method && store.methods.length) setMethod(store.methods[0]); }, [store.methods, method]);

  const lines = useMemo(() => cart.map((l) => {
    const p = products.find((x) => x.id === l.productId);
    const plan = p?.plans.find((x) => x.id === l.planId);
    return p && plan ? { ...l, p, plan, total: plan.price * l.qty } : null;
  }).filter(Boolean) as any[], [cart, products]);
  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr("");
    try {
      const r = await shopApi.post<{ orderNo: string; token: string }>("/shop/checkout", {
        name: f.get("name"), phone: f.get("phone"), email: f.get("email"), method,
        items: lines.map((l) => ({ productId: l.productId, planId: l.planId, qty: l.qty })), utm: readUtm(),
      });
      writeCart([]); setCart([]);
      try { const mine = JSON.parse(localStorage.getItem("subspot-shop-orders") || "[]"); localStorage.setItem("subspot-shop-orders", JSON.stringify([{ orderNo: r.orderNo, token: r.token, at: Date.now() }, ...mine].slice(0, 10))); } catch { /* ignore */ }
      navigate(`/shop/order/${r.orderNo}?t=${r.token}`);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।");
      if (x instanceof ApiError && x.data?.stale) { writeCart([]); setCart([]); }
    }
    setBusy(false);
  };

  if (!loading && (!lines.length || demo)) {
    return (
      <ShopShell>
        <h1 className="text-[40px] sm:text-[56px] leading-[1] tracking-[-0.04em] font-medium">Your cart is <span className="serif">empty.</span></h1>
        <p className="bn mt-4 text-[var(--mute)]">{demo ? "শপ খুব শীঘ্রই চালু হচ্ছে।" : "ক্যাটালগ থেকে একটা প্ল্যান বেছে নিন।"}</p>
        <button onClick={() => navigate("/shop")} className="btn mt-8">Browse plans <span aria-hidden>→</span></button>
      </ShopShell>
    );
  }

  return (
    <ShopShell back={{ href: "/shop", label: "Keep shopping" }}>
      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-12 lg:gap-20">
        <div>
          <div className="eyebrow">Checkout</div>
          <h1 className="mt-4 text-[40px] sm:text-[56px] leading-[1] tracking-[-0.04em] font-medium">Almost <span className="serif text-[#ff5b78]">yours.</span></h1>
          <form onSubmit={submit} className="mt-10 flex flex-col gap-6">
            <label className="block"><span className="eyebrow">Your name</span><input name="name" required maxLength={80} autoComplete="name" className={field} placeholder="Full name" /></label>
            <label className="block"><span className="eyebrow">Mobile number</span><input name="phone" required inputMode="tel" autoComplete="tel" className={field} placeholder="01XXXXXXXXX" /></label>
            <label className="block"><span className="eyebrow">Email (optional)</span><input name="email" type="email" autoComplete="email" className={field} placeholder="you@example.com" /></label>
            <div>
              <div className="eyebrow">Pay with</div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {store.methods.map((m) => (
                  <button type="button" key={m} onClick={() => setMethod(m)} aria-pressed={method === m}
                    className={`h-14 rounded-2xl border text-[16px] font-medium transition-colors ${method === m ? "border-[var(--paper)] bg-[rgba(243,239,232,.06)]" : "border-[var(--line)] text-[var(--mute)] hover:border-[rgba(243,239,232,.3)]"}`}>
                    {METHOD_NAME[m]}
                  </button>
                ))}
              </div>
              {!store.methods.length && <p className="bn mt-3 text-sm text-[#ff8da1]">পেমেন্ট নম্বর এখনো সেট করা হয়নি। একটু পরে চেষ্টা করুন।</p>}
              <p className="bn mt-3 text-sm text-[var(--mute)]">পরের পেজে নম্বর আর ঠিক কত টাকা পাঠাবেন দেখাবে। Send Money করলেই পেমেন্ট নিজে থেকে মিলে যাবে।</p>
            </div>
            {err && <p className="bn text-[15px] text-[#ff8da1]">{err}</p>}
            <button disabled={busy || !method || !store.open} className="btn btn-red self-start mt-2 disabled:opacity-50">{busy ? "Placing order…" : `Place order · ${taka(subtotal)}`} <span aria-hidden>→</span></button>
          </form>
        </div>

        <aside className="lg:pt-24">
          <div className="rounded-[22px] bg-[var(--paper)] text-[var(--ink)] p-6 sm:p-8">
            <div className="text-[12px] tracking-[.16em] uppercase text-[rgba(12,11,13,.5)] font-medium">Order summary</div>
            <ul className="mt-4">
              {lines.map((l) => (
                <li key={l.productId + l.planId} className="py-4 border-b border-[rgba(12,11,13,.1)] flex items-center gap-3">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: l.p.accent }} />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{l.p.name}</div>
                    <div className="bn text-sm text-[rgba(12,11,13,.5)] num">{l.plan.label}{l.qty > 1 ? ` × ${l.qty}` : ""}</div>
                  </div>
                  <div className="num font-medium">{taka(l.total)}</div>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-baseline justify-between"><span className="text-sm text-[rgba(12,11,13,.55)]">Total</span><span className="serif text-[36px] num">{taka(subtotal)}</span></div>
            <p className="bn mt-2 text-xs text-[rgba(12,11,13,.5)]">অটো-ভেরিফাইয়ের জন্য মোট টাকার সাথে কয়েক টাকা যোগ হতে পারে, যাতে আপনার পেমেন্ট অন্য কারো সাথে না মেলে।</p>
          </div>
        </aside>
      </div>
    </ShopShell>
  );
}
