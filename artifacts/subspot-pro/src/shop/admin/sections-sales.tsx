// CMS: Overview, Orders, Payments
import { useCallback, useEffect, useState } from "react";
import { ApiError, adminApi } from "../api";
import { taka } from "../products";
import { Drawer, Empty, Field, PageHead, Pill, ago, fmtDate, toast } from "./kit";
import type { SectionProps } from "./ShopAdmin";

const errMsg = (x: unknown) => (x instanceof ApiError ? x.message : "Network problem");

export function useLoad<T>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await adminApi.get<T>(path)); setErr(""); } catch (x) { setErr(errMsg(x)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => { reload(); }, [reload]);
  return { data, err, reload, setData };
}

export async function act(fn: () => Promise<any>, ok?: string) {
  try { const r = await fn(); if (ok) toast(ok); return r ?? true; } catch (x) { toast(errMsg(x), true); return null; }
}

// ── Overview ──────────────────────────────────────────────────────────────
type Dash = {
  today: { revenue: number; orders: number }; statuses: Record<string, number>;
  daily: { _id: string; revenue: number; orders: number }[]; unmatched: number;
  recent: OrderRow[]; top: { id: string; name: string; sold: number }[]; lowStock: { id: string; name: string; free: number }[];
  setup: { payNumber: boolean; sms: boolean; products: number };
};

function Bars({ daily }: { daily: Dash["daily"] }) {
  const days: { d: string; v: number }[] = [];
  const map = new Map(daily.map((x) => [x._id, x.revenue]));
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() + 6 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
    days.push({ d, v: map.get(d) || 0 });
  }
  const max = Math.max(1, ...days.map((x) => x.v));
  const total = days.reduce((s, x) => s + x.v, 0);
  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between"><span className="eyebrow">Revenue · last 30 days</span><span className="serif text-[26px] num">{taka(total)}</span></div>
      <div className="mt-5 h-[140px] flex items-end gap-[3px]">
        {days.map((x) => (
          <div key={x.d} className="group relative flex-1 h-full flex items-end">
            <div className={`w-full rounded-t-[3px] ${x.v ? "bg-[var(--ink)] group-hover:bg-[var(--red)]" : "bg-[rgba(12,11,13,.08)]"}`} style={{ height: `${Math.max(2, (x.v / max) * 100)}%` }} />
            <div className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block whitespace-nowrap rounded-md bg-[var(--ink)] text-[var(--paper)] text-[11px] px-2 py-1 num">{x.d.slice(5)} · {taka(x.v)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Dashboard({ go }: SectionProps) {
  const { data: d, err } = useLoad<Dash>("/dashboard");
  if (err) return <p className="text-[var(--red)]">{err}</p>;
  if (!d) return <div className="h-40 animate-pulse rounded-2xl bg-[rgba(12,11,13,.04)]" />;
  const open = (d.statuses.pending || 0) + (d.statuses.review || 0);
  const kpis = [
    { l: "Revenue today", v: taka(d.today.revenue), go: "orders" },
    { l: "Paid orders today", v: String(d.today.orders), go: "orders" },
    { l: "Waiting for payment", v: String(open), go: "orders" },
    { l: "To deliver", v: String(d.statuses.paid || 0), go: "orders", hot: !!d.statuses.paid },
    { l: "Unmatched money", v: String(d.unmatched), go: "payments", hot: d.unmatched > 0 },
  ];
  const setup = [
    { ok: d.setup.payNumber, t: "bKash / Nagad নম্বর দিন", go: "settings" },
    { ok: d.setup.sms, t: "SMS ফরওয়ার্ডার চালু করুন (অটো-ভেরিফাই)", go: "settings" },
    { ok: d.setup.products > 0, t: "অন্তত একটা প্রোডাক্ট Active করুন", go: "products" },
  ];
  return (
    <>
      <PageHead title={<>Good to see you. <span className="serif">Here's the shop.</span></>} />
      {setup.some((s) => !s.ok) && (
        <div className="card p-5 mb-6 border-[rgba(197,3,55,.35)]">
          <div className="eyebrow text-[var(--red)]">Before you open</div>
          <ul className="mt-3 grid sm:grid-cols-3 gap-3">
            {setup.map((s) => (
              <li key={s.t}><button onClick={() => go(s.go)} className="bn w-full text-left flex items-center gap-2.5 text-[14px]">
                <span className={`h-5 w-5 rounded-full grid place-items-center text-[11px] shrink-0 ${s.ok ? "bg-[var(--ink)] text-[var(--paper)]" : "border border-[rgba(12,11,13,.25)]"}`}>{s.ok ? "✓" : ""}</span>
                <span className={s.ok ? "line-through text-[var(--mute)]" : "underline underline-offset-4 decoration-[rgba(12,11,13,.25)]"}>{s.t}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((k) => (
          <button key={k.l} onClick={() => go(k.go)} className="card p-4 text-left hover:border-[rgba(12,11,13,.25)] transition-colors">
            <div className="eyebrow">{k.l}</div>
            <div className={`mt-3 text-[30px] leading-none tracking-[-0.03em] font-medium num ${k.hot ? "text-[var(--red)]" : ""}`}>{k.v}</div>
          </button>
        ))}
      </div>
      <div className="mt-3 grid lg:grid-cols-[1.6fr_1fr] gap-3">
        <Bars daily={d.daily} />
        <div className="card p-5">
          <div className="eyebrow">Best sellers</div>
          {d.top.filter((t) => t.sold).length ? d.top.filter((t) => t.sold).map((t, i) => (
            <div key={t.id} className="flex items-center justify-between py-2.5 border-b border-[var(--line)] last:border-0"><span><span className="num text-[var(--mute)] mr-3">{i + 1}</span>{t.name}</span><span className="num font-medium">{t.sold}</span></div>
          )) : <p className="bn mt-4 text-[var(--mute)]">এখনো কোনো বিক্রি নেই।</p>}
          {d.lowStock.length > 0 && (
            <>
              <div className="eyebrow mt-6">Low stock</div>
              {d.lowStock.map((p) => <button key={p.id} onClick={() => go("stock")} className="w-full flex items-center justify-between py-2 text-left"><span>{p.name}</span><span className={`num font-semibold ${p.free === 0 ? "text-[var(--red)]" : ""}`}>{p.free} left</span></button>)}
            </>
          )}
        </div>
      </div>
      <div className="card mt-3 overflow-x-auto">
        <div className="px-5 pt-5 flex items-center justify-between"><span className="eyebrow">Latest orders</span><button onClick={() => go("orders")} className="b b-ghost">All orders →</button></div>
        <OrderTable rows={d.recent} onOpen={() => go("orders")} />
      </div>
    </>
  );
}

// ── Orders ────────────────────────────────────────────────────────────────
export type OrderRow = {
  id: string; orderNo: string; status: string; name: string; phone: string; email: string; total: number; adjust: number;
  method: string; trxId: string; payerNumber: string; createdAt: string; paidAt: string | null; deliveredAt: string | null;
  items: { name: string; planLabel: string; qty: number; unitPrice: number; delivered: boolean; productId: string }[];
};
type OrderFull = OrderRow & {
  subtotal: number; utm: Record<string, string>; ip: string; staffNote: string; token: string;
  history: { at: string; status: string; by: string; note: string }[];
  payment: null | { amount: number; trxId: string; sender: string; source: string; matchedBy: string; raw: string; receivedAt: string };
  goods: { index: number; name: string; planLabel: string; lines: { label: string; secret: string }[]; note: string }[];
};

function OrderTable({ rows, onOpen }: { rows: OrderRow[]; onOpen: (r: OrderRow) => void }) {
  if (!rows.length) return <Empty>কোনো অর্ডার নেই।</Empty>;
  return (
    <table>
      <thead><tr><th>Order</th><th>Customer</th><th className="hidden md:table-cell">Items</th><th>Total</th><th>Status</th><th className="hidden sm:table-cell">Placed</th></tr></thead>
      <tbody>
        {rows.map((o) => (
          <tr key={o.id} className="click" onClick={() => onOpen(o)}>
            <td className="font-semibold num whitespace-nowrap">{o.orderNo}</td>
            <td><div className="font-medium truncate max-w-[180px]">{o.name}</div><div className="text-[12px] text-[var(--mute)] num">{o.phone}</div></td>
            <td className="hidden md:table-cell text-[13px] text-[var(--mute)] max-w-[260px] truncate">{o.items.map((i) => `${i.name} (${i.planLabel})${i.qty > 1 ? ` ×${i.qty}` : ""}`).join(", ")}</td>
            <td className="num font-medium whitespace-nowrap">{taka(o.total)}<div className="text-[11px] text-[var(--mute)] uppercase">{o.method}</div></td>
            <td><Pill s={o.status} /></td>
            <td className="hidden sm:table-cell text-[13px] text-[var(--mute)] whitespace-nowrap">{ago(o.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ORDER_TABS = [
  { k: "open", l: "Awaiting payment" },
  { k: "paid", l: "To deliver" },
  { k: "delivered", l: "Delivered" },
  { k: "cancelled", l: "Cancelled" },
  { k: "", l: "All" },
];

export function Orders({ canEdit }: SectionProps) {
  const [tab, setTab] = useState("open");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const { data, reload } = useLoad<{ rows: OrderRow[]; total: number }>(`/orders?status=${tab}&q=${encodeURIComponent(query)}&page=${page}`);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => { setQuery(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const id = setInterval(() => { if (!document.hidden && !openId) reload(); }, 20000); return () => clearInterval(id); }, [reload, openId]);
  return (
    <>
      <PageHead title="Orders" sub="পেমেন্ট মিলে গেলে অর্ডার নিজে থেকে Paid হয়, স্টক থাকলে সাথে সাথে ডেলিভারি হয়ে যায়।">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order no, phone, name, TrxID" className="in w-[260px]" />
      </PageHead>
      <div className="seg mb-4 flex-wrap">{ORDER_TABS.map((t) => <button key={t.k} data-on={tab === t.k} onClick={() => { setTab(t.k); setPage(1); }}>{t.l}</button>)}</div>
      <div className="card overflow-x-auto">
        {data ? <OrderTable rows={data.rows} onOpen={(r) => setOpenId(r.id)} /> : <Empty>Loading…</Empty>}
      </div>
      {data && data.total > 50 && (
        <div className="mt-4 flex items-center gap-3 text-[13px]">
          <button className="b" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Newer</button>
          <span className="num text-[var(--mute)]">Page {page} of {Math.ceil(data.total / 50)}</span>
          <button className="b" disabled={page * 50 >= data.total} onClick={() => setPage(page + 1)}>Older →</button>
        </div>
      )}
      <OrderDrawer id={openId} onClose={() => setOpenId(null)} canEdit={canEdit} onChange={reload} />
    </>
  );
}

function OrderDrawer({ id, onClose, canEdit, onChange }: { id: string | null; onClose: () => void; canEdit: boolean; onChange: () => void }) {
  const { data: o, reload } = useLoad<OrderFull>(id ? `/orders/${id}` : null, [id]);
  const [trx, setTrx] = useState("");
  const [deliverText, setDeliverText] = useState<Record<number, string>>({});
  const [note, setNote] = useState("");
  useEffect(() => { setNote(o?.staffNote || ""); setTrx(o?.trxId || ""); }, [o?.id, o?.staffNote, o?.trxId]);
  const refresh = () => { reload(); onChange(); };
  const link = o ? `${window.location.origin}/shop/order/${o.orderNo}?t=${o.token}` : "";
  const isOpen = o && ["pending", "review", "cancelled"].includes(o.status);
  return (
    <Drawer open={!!id} onClose={onClose} title={o ? <span className="num">{o.orderNo}</span> : "Order"} width={620}>
      {!o ? <Empty>Loading…</Empty> : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3"><Pill s={o.status} /><span className="text-[13px] text-[var(--mute)]">Placed {fmtDate(o.createdAt)}{o.paidAt && ` · paid ${fmtDate(o.paidAt)}`}</span></div>

          <div className="grid grid-cols-2 gap-4">
            <div><div className="eyebrow">Customer</div><div className="mt-1 font-medium">{o.name}</div><div className="num text-[13px]">{o.phone}</div>{o.email && <div className="text-[13px] text-[var(--mute)]">{o.email}</div>}</div>
            <div><div className="eyebrow">Payment</div><div className="mt-1 font-medium num">{taka(o.total)} <span className="uppercase text-[12px] text-[var(--mute)]">{o.method}</span></div>
              {o.adjust > 0 && <div className="text-[12px] text-[var(--mute)] num">{taka(o.subtotal)} + {o.adjust} unique</div>}
              {o.trxId && <div className="text-[13px] num">TrxID {o.trxId}</div>}
              {o.payerNumber && <div className="text-[13px] num text-[var(--mute)]">from {o.payerNumber}</div>}
            </div>
          </div>

          {o.payment && (
            <div className="card p-4 text-[13px]">
              <div className="eyebrow">Matched money</div>
              <div className="mt-1 num">{taka(o.payment.amount)} · {o.payment.trxId} · {o.payment.sender || "unknown sender"} · {o.payment.source === "sms" ? "SMS" : o.payment.source} ({o.payment.matchedBy.replace("_", " ")})</div>
              {o.payment.raw && <pre className="mt-2 whitespace-pre-wrap text-[12px] text-[var(--mute)]">{o.payment.raw}</pre>}
            </div>
          )}

          {canEdit && isOpen && (
            <div className="card p-4">
              <div className="eyebrow">Confirm payment by hand</div>
              <p className="bn mt-1 text-[12px] text-[var(--mute)]">bKash অ্যাপে টাকা এসেছে দেখে নিশ্চিত হলে Paid করুন। TrxID দিলে সেটা আর অন্য অর্ডারে ব্যবহার করা যাবে না।</p>
              <div className="mt-3 flex gap-2"><input value={trx} onChange={(e) => setTrx(e.target.value.toUpperCase())} placeholder="TrxID (optional)" className="in num" />
                <button className="b b-ink" onClick={async () => { if (await act(() => adminApi.post(`/orders/${o.id}/mark-paid`, { trxId: trx }), "Marked paid")) refresh(); }}>Mark paid</button></div>
            </div>
          )}

          <div>
            <div className="eyebrow">Items</div>
            {o.items.map((it, i) => {
              const g = o.goods.find((x) => x.index === i);
              return (
                <div key={i} className="py-3 border-b border-[var(--line)]">
                  <div className="flex items-center justify-between gap-3">
                    <div><span className="font-medium">{it.name}</span> <span className="bn text-[13px] text-[var(--mute)]">{it.planLabel}{it.qty > 1 ? ` × ${it.qty}` : ""}</span></div>
                    <div className="flex items-center gap-2"><span className="num">{taka(it.unitPrice * it.qty)}</span>{it.delivered ? <Pill s="delivered" label="Sent" /> : o.status === "paid" ? <Pill s="review" label="Not sent" /> : null}</div>
                  </div>
                  {g && g.lines.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{g.lines.map((l, j) => <div key={j} className="rounded-lg bg-[rgba(12,11,13,.04)] px-3 py-2 text-[12px] font-mono break-all">{l.label && <span className="text-[var(--mute)]">{l.label} · </span>}{l.secret}</div>)}</div>}
                  {canEdit && o.status === "paid" && !it.delivered && (
                    <div className="mt-3 flex flex-col gap-2">
                      <textarea rows={3} value={deliverText[i] || ""} onChange={(e) => setDeliverText({ ...deliverText, [i]: e.target.value })} placeholder={"What the customer gets, e.g.\nEmail: …\nPassword: …\nProfile: 3"} className="in font-mono text-[13px]" />
                      <div className="flex gap-2">
                        <button className="b b-ink" disabled={!deliverText[i]?.trim()} onClick={async () => { if (await act(() => adminApi.post(`/orders/${o.id}/deliver`, { item: i, text: deliverText[i] }), "Delivered")) refresh(); }}>Deliver this item</button>
                        <button className="b" onClick={async () => { if (await act(() => adminApi.post(`/orders/${o.id}/auto-deliver`), "Tried stock")) refresh(); }}>Take from stock</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {canEdit && (
            <Field label="Staff note" hint="শুধু স্টাফরা দেখবে।">
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== o.staffNote && act(() => adminApi.put(`/orders/${o.id}/note`, { note }), "Note saved")} className="in" />
            </Field>
          )}

          {canEdit && link && (
            <div className="card p-4">
              <div className="eyebrow">Customer's order link</div>
              <p className="bn mt-1 text-[12px] text-[var(--mute)]">এই লিংকে কাস্টমার পেমেন্ট আর অ্যাক্সেস দেখে। শুধু কাস্টমারকেই পাঠান।</p>
              <div className="mt-2 flex gap-2"><input readOnly value={link} className="in text-[12px]" /><button className="b" onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Link copied"))}>Copy</button>
                <a className="b" target="_blank" rel="noreferrer" href={`https://wa.me/88${o.phone}?text=${encodeURIComponent(`আপনার অর্ডার ${o.orderNo}: ${link}`)}`}>WhatsApp</a></div>
            </div>
          )}

          <div>
            <div className="eyebrow">Timeline</div>
            <ol className="mt-2">
              {[...o.history].reverse().map((h, i) => (
                <li key={i} className="py-2 flex gap-3 text-[13px] border-b border-[var(--line)] last:border-0">
                  <span className="text-[var(--mute)] whitespace-nowrap num w-[110px] shrink-0">{fmtDate(h.at)}</span>
                  <span><span className="font-medium">{h.note || h.status}</span> <span className="text-[var(--mute)]">· {h.by}</span></span>
                </li>
              ))}
            </ol>
          </div>

          {Object.keys(o.utm || {}).length > 0 && <div className="text-[12px] text-[var(--mute)]">Source: {Object.entries(o.utm).map(([k, v]) => `${k}=${v}`).join(" · ")}</div>}

          {canEdit && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
              {["pending", "review"].includes(o.status) && <button className="b" onClick={async () => { if (window.confirm("Cancel this order?") && await act(() => adminApi.post(`/orders/${o.id}/status`, { status: "cancelled" }), "Cancelled")) refresh(); }}>Cancel order</button>}
              {["paid", "delivered"].includes(o.status) && <button className="b" onClick={async () => { if (window.confirm("Mark as refunded? Send the money back yourself first.") && await act(() => adminApi.post(`/orders/${o.id}/status`, { status: "refunded" }), "Refunded")) refresh(); }}>Mark refunded</button>}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

// ── Payments ──────────────────────────────────────────────────────────────
type Pay = { id: string; source: string; method: string; amount: number; trxId: string; sender: string; raw: string; status: string; matchedBy: string; orderNo: string; by: string; receivedAt: string };

export function Payments({ canEdit }: SectionProps) {
  const [tab, setTab] = useState("unmatched");
  const { data, reload } = useLoad<{ rows: Pay[]; smsLastAt: string | null }>(`/payments?status=${tab}`);
  const [adding, setAdding] = useState(false);
  const [matchFor, setMatchFor] = useState<Pay | null>(null);
  const [orderNo, setOrderNo] = useState("");
  useEffect(() => { const id = setInterval(() => { if (!document.hidden) reload(); }, 20000); return () => clearInterval(id); }, [reload]);
  return (
    <>
      <PageHead title="Payments" sub="bKash/Nagad-এ যত টাকা এসেছে (SMS থেকে) সব এখানে। যেগুলো কোনো অর্ডারের সাথে নিজে মেলেনি, সেগুলো হাতে মিলিয়ে দিন।">
        {canEdit && <button className="b b-ink" onClick={() => setAdding(true)}>Add payment</button>}
      </PageHead>
      <div className="flex flex-wrap items-center gap-4 mb-4">
        <div className="seg">{[["unmatched", "Needs a match"], ["matched", "Matched"], ["ignored", "Ignored"], ["", "All"]].map(([k, l]) => <button key={k} data-on={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
        {data && <span className="text-[13px] text-[var(--mute)]">Last SMS from the phone: <b className={data.smsLastAt && Date.now() - new Date(data.smsLastAt).getTime() < 864e5 ? "text-[#11643a]" : "text-[var(--red)]"}>{ago(data.smsLastAt)}</b></span>}
      </div>
      <div className="card overflow-x-auto">
        {!data ? <Empty>Loading…</Empty> : !data.rows.length ? <Empty>{tab === "unmatched" ? "সব টাকা অর্ডারের সাথে মিলে গেছে।" : "কিছু নেই।"}</Empty> : (
          <table>
            <thead><tr><th>Received</th><th>Amount</th><th>TrxID</th><th>From</th><th>Source</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.rows.map((p) => (
                <tr key={p.id}>
                  <td className="text-[13px] whitespace-nowrap">{fmtDate(p.receivedAt)}</td>
                  <td className="num font-semibold whitespace-nowrap">{taka(p.amount)} <span className="text-[11px] uppercase text-[var(--mute)] font-normal">{p.method}</span></td>
                  <td className="num">{p.trxId}</td>
                  <td className="num text-[13px]">{p.sender || "—"}</td>
                  <td className="text-[13px]" title={p.raw}>{p.source === "sms" ? "SMS" : p.source === "staff" ? `Staff (${p.by})` : p.source}</td>
                  <td><Pill s={p.status} />{p.orderNo && <div className="text-[12px] num mt-1">{p.orderNo}</div>}</td>
                  <td className="text-right whitespace-nowrap">
                    {canEdit && p.status !== "matched" && <>
                      <button className="b" onClick={() => { setMatchFor(p); setOrderNo(""); }}>Match</button>
                      {p.status === "unmatched" && <button className="b b-ghost" onClick={async () => { if (await act(() => adminApi.post(`/payments/${p.id}/ignore`), "Ignored")) reload(); }}>Ignore</button>}
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Drawer open={!!matchFor} onClose={() => setMatchFor(null)} title="Match to an order" width={440}>
        {matchFor && (
          <div className="flex flex-col gap-4">
            <div className="card p-4 num">{taka(matchFor.amount)} · {matchFor.trxId} · {matchFor.sender || "unknown"}</div>
            <Field label="Order number" hint="অর্ডারটা Paid হবে আর স্টক থাকলে ডেলিভারি হয়ে যাবে।"><input value={orderNo} onChange={(e) => setOrderNo(e.target.value.toUpperCase())} placeholder="SS-XXXXXX" className="in num" /></Field>
            <button className="b b-ink self-start" disabled={!orderNo} onClick={async () => { if (await act(() => adminApi.post(`/payments/${matchFor.id}/match`, { orderNo }), "Matched")) { setMatchFor(null); reload(); } }}>Match and mark paid</button>
          </div>
        )}
      </Drawer>

      <Drawer open={adding} onClose={() => setAdding(false)} title="Add a payment by hand" width={440}>
        <form className="flex flex-col gap-4" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          const r = await act(() => adminApi.post<{ matched: string | null }>("/payments", f));
          if (r) { toast(r.matched ? `Matched to ${r.matched}` : "Saved. No order matched yet."); setAdding(false); reload(); }
        }}>
          <p className="bn text-[13px] text-[var(--mute)]">SMS না এলে (ফোন বন্ধ ইত্যাদি) bKash অ্যাপের হিস্ট্রি দেখে এখানে লিখুন। মিলে গেলে অর্ডার নিজে থেকে Paid হবে।</p>
          <Field label="Method"><select name="method" className="in"><option value="bkash">bKash</option><option value="nagad">Nagad</option></select></Field>
          <Field label="Amount (taka)"><input name="amount" required inputMode="numeric" className="in num" /></Field>
          <Field label="TrxID"><input name="trxId" required className="in num uppercase" /></Field>
          <Field label="Sender number"><input name="sender" inputMode="tel" placeholder="01XXXXXXXXX" className="in num" /></Field>
          <button className="b b-ink self-start">Save payment</button>
        </form>
      </Drawer>
    </>
  );
}
