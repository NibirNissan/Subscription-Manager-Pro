// /shop/order/:orderNo?t=token — the buyer's private order page: how to pay,
// TrxID box, live status, and the delivered keys/accounts.
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShopShell } from "./ShopCheckout";
import { ApiError, shopApi } from "./api";
import { taka } from "./products";
import { EASE } from "./ui";

type Goods = { name: string; planLabel: string; lines: { label: string; secret: string }[]; note: string };
type Order = {
  orderNo: string; status: "pending" | "review" | "paid" | "delivered" | "cancelled" | "refunded"; createdAt: string; name: string; phone: string;
  items: { name: string; planLabel: string; qty: number; unitPrice: number; delivered: boolean }[];
  subtotal: number; adjust: number; total: number; method: "bkash" | "nagad";
  pay: { number: string; type: string; amount: number; expiresAt: string } | null;
  trxId: string; goods: Goods[]; whatsapp: string; history: { at: string; status: string; note: string }[];
};

const METHOD = { bkash: "bKash", nagad: "Nagad" };
const STEPS = [
  { key: "pending", label: "Order placed" },
  { key: "review", label: "Payment sent" },
  { key: "paid", label: "Payment verified" },
  { key: "delivered", label: "Delivered" },
];
const rank = (s: string) => ({ pending: 0, review: 1, paid: 2, delivered: 3 } as any)[s] ?? -1;

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
      className="h-8 px-3 rounded-full border border-[rgba(12,11,13,.2)] text-[13px] font-medium hover:bg-[var(--ink)] hover:text-[var(--paper)] transition-colors shrink-0">
      {done ? "Copied" : label}
    </button>
  );
}

export default function ShopOrder({ params }: { params: { orderNo: string } }) {
  const token = new URLSearchParams(window.location.search).get("t") || "";
  const [o, setO] = useState<Order | null>(null);
  const [err, setErr] = useState("");
  const [trx, setTrx] = useState("");
  const [payer, setPayer] = useState("");
  const [busy, setBusy] = useState(false);
  const [payErr, setPayErr] = useState("");

  const load = useCallback(async () => {
    try { setO(await shopApi.get<Order>(`/shop/orders/${encodeURIComponent(params.orderNo)}?t=${encodeURIComponent(token)}`)); }
    catch (x) { setErr(x instanceof ApiError ? x.message : "নেটওয়ার্ক সমস্যা।"); }
  }, [params.orderNo, token]);

  useEffect(() => { document.title = `Order ${params.orderNo} — The Subspot`; load(); }, [load, params.orderNo]);
  // live status while we wait for money or delivery
  useEffect(() => {
    if (!o || !["pending", "review", "paid"].includes(o.status)) return;
    const id = window.setInterval(() => { if (!document.hidden) load(); }, 8000);
    return () => window.clearInterval(id);
  }, [o, load]);

  const submitTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setPayErr("");
    try { setO(await shopApi.post<Order>(`/shop/orders/${encodeURIComponent(params.orderNo)}/pay`, { t: token, trxId: trx, payerNumber: payer })); }
    catch (x) { setPayErr(x instanceof ApiError ? x.message : "নেটওয়ার্ক সমস্যা।"); }
    setBusy(false);
  };

  if (err) return <ShopShell><h1 className="text-[40px] tracking-[-0.04em] font-medium">Order not <span className="serif">found.</span></h1><p className="bn mt-4 text-[var(--mute)]">{err} অর্ডার নম্বর আর মোবাইল নম্বর দিয়ে ট্র্যাক করুন।</p></ShopShell>;
  if (!o) return <ShopShell><div className="h-40 animate-pulse rounded-2xl bg-[rgba(243,239,232,.04)]" /></ShopShell>;

  const r = rank(o.status);
  const closed = o.status === "cancelled" || o.status === "refunded";
  const headline = closed ? (o.status === "cancelled" ? ["Order", "cancelled."] : ["Order", "refunded."])
    : o.status === "delivered" ? ["It's", "yours."]
    : o.status === "paid" ? ["Payment", "verified."]
    : o.status === "review" ? ["Checking your", "payment."]
    : ["One step", "left."];

  return (
    <ShopShell>
      <div className="flex flex-wrap items-center gap-3 eyebrow"><span className="num">{o.orderNo}</span><span className="h-px w-8 bg-[var(--line)]" /><span>{new Date(o.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span></div>
      <h1 className="mt-4 text-[44px] sm:text-[64px] leading-[1] tracking-[-0.04em] font-medium">{headline[0]} <span className="serif text-[#ff5b78]">{headline[1]}</span></h1>

      {!closed && (
        <ol className="mt-10 grid grid-cols-4 gap-2 max-w-[720px]">
          {STEPS.map((s, i) => (
            <li key={s.key}>
              <div className="h-[3px] rounded-full bg-[var(--line)] overflow-hidden"><motion.div className="h-full bg-[var(--paper)]" initial={false} animate={{ width: i <= r ? "100%" : "0%" }} transition={{ duration: 0.6, ease: EASE }} /></div>
              <div className={`mt-2 text-[12px] sm:text-[13px] ${i <= r ? "" : "text-[var(--mute)]"}`}>{s.label}</div>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-12 grid lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-16 items-start">
        <div>
          {/* how to pay */}
          {o.pay && (
            <section className="rounded-[22px] bg-[var(--paper)] text-[var(--ink)] p-6 sm:p-8">
              <div className="text-[12px] tracking-[.16em] uppercase text-[rgba(12,11,13,.5)] font-medium">Pay with {METHOD[o.method]} · Send Money</div>
              <div className="mt-5 grid sm:grid-cols-[auto_1fr] gap-6 sm:gap-10">
                <div>
                  <div className="text-sm text-[rgba(12,11,13,.55)]">Send exactly</div>
                  <div className="mt-1 flex items-center gap-3"><span className="serif text-[44px] leading-none num">{taka(o.pay.amount)}</span><Copy text={String(o.pay.amount)} /></div>
                  {o.adjust > 0 && <div className="bn mt-2 text-xs text-[rgba(12,11,13,.5)]">{taka(o.subtotal)} + {taka(o.adjust)} যাচাইয়ের জন্য</div>}
                </div>
                <div>
                  <div className="text-sm text-[rgba(12,11,13,.55)]">To {METHOD[o.method]} {o.pay.type}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-[24px] sm:text-[26px] leading-[44px] font-medium tracking-[-0.02em] num">{o.pay.number}</span><Copy text={o.pay.number} /></div>
                </div>
              </div>
              <ol className="bn mt-7 space-y-2 text-[15px] text-[rgba(12,11,13,.75)] list-decimal pl-5">
                <li>{METHOD[o.method]} অ্যাপে <b>Send Money</b> চাপুন, উপরের নম্বরটা দিন।</li>
                <li>ঠিক <b className="num">{taka(o.pay.amount)}</b> পাঠান। কম-বেশি হলে অটো-ভেরিফাই হবে না।</li>
                <li>পাঠানোর পর এই পেজ নিজে থেকে আপডেট হবে। না হলে নিচে TrxID দিন।</li>
              </ol>
              <form onSubmit={submitTrx} className="mt-7 border-t border-[rgba(12,11,13,.1)] pt-6 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                <label className="block"><span className="text-[12px] tracking-[.12em] uppercase text-[rgba(12,11,13,.5)] font-medium">TrxID</span>
                  <input value={trx} onChange={(e) => setTrx(e.target.value.toUpperCase())} required minLength={6} maxLength={14} placeholder="e.g. BHK7XYZ12A" className="mt-1 h-11 w-full bg-transparent border-b border-[rgba(12,11,13,.2)] outline-none focus:border-[var(--ink)] num" /></label>
                <label className="block"><span className="text-[12px] tracking-[.12em] uppercase text-[rgba(12,11,13,.5)] font-medium">Sent from (optional)</span>
                  <input value={payer} onChange={(e) => setPayer(e.target.value)} inputMode="tel" placeholder="01XXXXXXXXX" className="mt-1 h-11 w-full bg-transparent border-b border-[rgba(12,11,13,.2)] outline-none focus:border-[var(--ink)] num" /></label>
                <button disabled={busy} className="h-11 px-5 rounded-full bg-[var(--ink)] text-[var(--paper)] text-sm font-semibold disabled:opacity-50">{busy ? "Checking…" : "I've paid"}</button>
              </form>
              {payErr && <p className="bn mt-3 text-sm text-[var(--red)]">{payErr}</p>}
              {o.status === "review" && <p className="bn mt-4 text-sm text-[rgba(12,11,13,.65)]">TrxID <b className="num">{o.trxId}</b> পেয়েছি। পেমেন্ট মিলে গেলেই এখানে দেখাবে, সাধারণত কয়েক মিনিট।</p>}
            </section>
          )}

          {/* delivered goods */}
          <AnimatePresence>
            {o.goods.length > 0 && (
              <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }} className="rounded-[22px] bg-[var(--paper)] text-[var(--ink)] p-6 sm:p-8">
                <div className="text-[12px] tracking-[.16em] uppercase text-[rgba(12,11,13,.5)] font-medium">Your access</div>
                {o.goods.map((g, i) => (
                  <div key={i} className="mt-5 pt-5 border-t border-[rgba(12,11,13,.1)] first:border-0 first:pt-0">
                    <div className="font-medium text-lg">{g.name} <span className="bn text-sm text-[rgba(12,11,13,.5)]">· {g.planLabel}</span></div>
                    {g.lines.map((l, j) => (
                      <div key={j} className="mt-3 rounded-xl bg-[rgba(12,11,13,.05)] p-4 flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          {l.label && <div className="text-xs text-[rgba(12,11,13,.5)]">{l.label}</div>}
                          <pre className="whitespace-pre-wrap break-all font-mono text-[14px] leading-relaxed">{l.secret}</pre>
                        </div>
                        <Copy text={l.secret} />
                      </div>
                    ))}
                    {g.note && <p className="bn mt-3 whitespace-pre-line text-sm text-[rgba(12,11,13,.65)]">{g.note}</p>}
                  </div>
                ))}
                <p className="bn mt-6 text-xs text-[rgba(12,11,13,.5)]">এই লিংক কাউকে দেবেন না। পরে দেখতে চাইলে অর্ডার নম্বর আর মোবাইল নম্বর দিয়ে ট্র্যাক করুন।</p>
              </motion.section>
            )}
          </AnimatePresence>

          {o.status === "paid" && !o.goods.some((g) => g.lines.length) && (
            <p className="bn text-[17px] text-[var(--mute)]">পেমেন্ট পেয়েছি। আপনার অ্যাক্সেস তৈরি হচ্ছে, কয়েক মিনিটের মধ্যে এই পেজে চলে আসবে।</p>
          )}
          {closed && <p className="bn text-[17px] text-[var(--mute)]">কোনো প্রশ্ন থাকলে WhatsApp-এ অর্ডার নম্বরসহ মেসেজ দিন।</p>}
        </div>

        <aside className="border-t border-[var(--line)]">
          {o.items.map((it, i) => (
            <div key={i} className="py-4 border-b border-[var(--line)] flex items-center gap-3">
              <div className="flex-1 min-w-0"><div className="font-medium truncate">{it.name}</div><div className="bn text-sm text-[var(--mute)]">{it.planLabel}{it.qty > 1 ? ` × ${it.qty}` : ""}</div></div>
              <div className="num">{taka(it.unitPrice * it.qty)}</div>
            </div>
          ))}
          <div className="py-4 flex items-baseline justify-between"><span className="text-sm text-[var(--mute)]">Total</span><span className="serif text-[32px] num">{taka(o.total)}</span></div>
          {o.whatsapp && <a href={`https://wa.me/${o.whatsapp}?text=${encodeURIComponent(`Order ${o.orderNo}`)}`} target="_blank" rel="noreferrer" className="btn mt-4">Help on WhatsApp <span aria-hidden>→</span></a>}
        </aside>
      </div>
    </ShopShell>
  );
}
