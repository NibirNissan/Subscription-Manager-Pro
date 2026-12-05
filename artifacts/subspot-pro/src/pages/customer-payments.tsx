import { useEffect, useMemo, useState, useCallback } from "react";
import { format, formatDistanceToNow } from "date-fns";
import {
  Wallet, Loader2, Search, Check, Copy, X, CheckCircle2, AlertTriangle, Settings2, Tags, Plus, Trash2,
  MessageCircle, RefreshCw, Inbox, Tv, Smartphone, Save, KeyRound, Lock, Users, Download, Unlock, Mail,
} from "lucide-react";
import { AvatarSvg } from "@/components/portal-avatars";
import { useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import { getAuthToken } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useWheelScrollX } from "@/hooks/use-wheel-scroll-x";

// Admin page for payments customers submit from the portal (manual bKash /
// Nagad send money). Approve renews the subscriptions automatically.

function api(path: string, init: RequestInit = {}) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const token = getAuthToken();
  return fetch(`${base}/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}

const tk = (n: number) => `৳${Math.round(n || 0).toLocaleString("en-IN")}`;

interface PriceOpt { months: number; amount: number }
interface Item {
  subscriptionId: string; product: string; profileName: string; gmail: string; isTv: boolean;
  months: number; expectedAmount: number; approvedMonths: number; approvedAmount: number;
  expiryBefore: string | null; expiryAfter: string | null; exists: boolean; currentExpiry: string | null;
  monthlyPrice: number; priceOptions: PriceOpt[];
}
interface Payment {
  id: string; createdAt: string; status: "pending" | "processing" | "approved" | "rejected";
  phone: string; customerName: string; whatsappNumber: string; method: string; paidTo: string;
  senderNumber: string; trxId: string; amountSent: number; methodLabel?: string; senderName?: string; customerNote?: string; hasReceipt?: boolean; expectedTotal: number; approvedTotal: number;
  rejectReason: string; adminNote: string; reviewedBy: string; reviewedAt: string | null; items: Item[];
}
interface Summary { pending: number; today: { total: number; count: number }; month: { total: number; count: number } }
interface Method { type: string; number: string; accountType: string; note: string; label?: string; bankName?: string; accountName?: string; branch?: string; details?: string }
interface PriceRow { product: string; device: "any" | "mobile" | "tv" | "tvall"; months: number; price: number }
interface PaySettings { pinRequired?: boolean; enabled: boolean; methods: Method[]; instructions: string; maxMonths: number; prices: PriceRow[] }

const METHOD_LABEL: Record<string, string> = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket", upay: "Upay", bank: "Bank transfer", other: "Other (Taptap Send, Wise...)" };
const WALLETS = ["bkash", "nagad", "rocket", "upay"];
const methodUsable = (m: Method) => Boolean(m.number.trim() || (m.type === "other" && (m.label || "").trim()));
const METHOD_CLS: Record<string, string> = {
  bkash: "bg-pink-500/15 text-pink-300 border-pink-500/30",
  nagad: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  rocket: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  upay: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  bank: "bg-teal-500/15 text-teal-300 border-teal-500/30",
  other: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
};

const TABS = [
  { id: "payments", label: "Payments", icon: Wallet },
  { id: "settings", label: "Payment settings", icon: Settings2 },
  { id: "prices", label: "Customer prices", icon: Tags },
  { id: "pins", label: "Portal PIN", icon: KeyRound },
  { id: "profiles", label: "Customer profiles", icon: Users },
] as const;
type TabId = (typeof TABS)[number]["id"];

function waNumber(raw: string) {
  let d = (raw || "").replace(/\D/g, "");
  if (d.startsWith("880")) return d;
  if (d.startsWith("0")) d = d.slice(1);
  return d.length === 10 ? `880${d}` : d;
}

function ReceiptButton({ id }: { id: string }) {
  const [src, setSrc] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function load() {
    setBusy(true); setErr("");
    try {
      const r = await api(`/customer-payments/${id}/receipt`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load");
      setSrc(d.dataUrl);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  if (src) return (
    <div>
      <a href={src} target="_blank" rel="noopener noreferrer" title="Open full size">
        <img src={src} alt="Receipt" className="max-h-80 rounded-lg border border-slate-700" />
      </a>
      <button type="button" onClick={() => setSrc("")} className="mt-1 text-xs text-muted-foreground hover:text-white">Hide receipt</button>
    </div>
  );
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" onClick={load} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : "📎"} View receipt / invoice</Button>
      {err && <span className="text-xs text-red-400">{err}</span>}
    </div>
  );
}

function CopyChip({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard?.writeText(value).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1200); }}
      className="inline-flex items-center gap-1.5 font-mono text-sm px-2 py-0.5 rounded-md bg-slate-800/70 hover:bg-slate-700/70 border border-slate-700"
      title="Copy"
    >
      {label ?? value} {done ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} className="text-muted-foreground" />}
    </button>
  );
}

export default function CustomerPayments() {
  const tabRowRef = useWheelScrollX<HTMLDivElement>();
  const [tab, setTabState] = useState<TabId>(() => {
    const h = (typeof window !== "undefined" ? window.location.hash.slice(1) : "") as TabId;
    return TABS.some(t => t.id === h) ? h : "payments";
  });
  const setTab = (t: TabId) => {
    setTabState(t);
    try { history.replaceState(null, "", `#${t}`); } catch { /* ignore */ }
  };

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 pb-24">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Wallet className="text-indigo-400" /> Customer Payments
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Payments customers send from the portal by bKash or Nagad. Check the TrxID in your app, adjust months if needed, and approve. Approving renews the subscriptions and adds them to Finance.
          </p>
        </div>

        <div className="sticky top-0 z-20 -mx-4 sm:mx-0 px-4 sm:px-0 py-2 bg-background/85 backdrop-blur border-b border-slate-800 sm:border-0 sm:bg-transparent sm:backdrop-blur-0">
          <div ref={tabRowRef} className="flex gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible rounded-xl sm:border sm:border-slate-800 sm:bg-slate-900/60 sm:p-1 no-scrollbar">
            {TABS.map(t => {
              const Icon = t.icon;
              const active = t.id === tab;
              return (
                <button key={t.id} type="button" onClick={() => setTab(t.id)}
                  className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${active ? "bg-indigo-600 text-white shadow" : "text-muted-foreground hover:text-foreground hover:bg-slate-800/70"}`}>
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "payments" && <PaymentsTab goSettings={() => setTab("settings")} />}
        {tab === "settings" && <SettingsTab />}
        {tab === "prices" && <PricesTab />}
        {tab === "pins" && <PinsTab />}
        {tab === "profiles" && <ProfilesTab />}
      </div>
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Payments list
// ---------------------------------------------------------------------------
function PaymentsTab({ goSettings }: { goSettings: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("pending");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Payment[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([
        api(`/customer-payments?status=${status}&q=${encodeURIComponent(query)}`),
        api("/customer-payments/summary"),
      ]);
      if (r.ok) setRows(await r.json());
      if (s.ok) setSummary(await s.json());
      qc.invalidateQueries({ queryKey: ["customer-payments-summary"] });
    } finally {
      setLoading(false);
    }
  }, [status, query, qc]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api("/customer-payments/settings").then(r => r.ok ? r.json() : null).then(d => setEnabled(d ? Boolean(d.enabled && d.methods?.length) : null));
  }, []);

  return (
    <div className="space-y-5">
      {enabled === false && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <AlertTriangle className="text-amber-400 shrink-0" size={20} />
          <div className="flex-1 text-sm">
            <p className="font-medium text-amber-200">Portal payments are off</p>
            <p className="text-amber-200/70">Add your bKash or Nagad number and prices, then turn it on. Until then customers see the WhatsApp renew button as before.</p>
          </div>
          <Button size="sm" onClick={goSettings}>Set up</Button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <StatBox label="Waiting" value={summary ? String(summary.pending) : "–"} tone={summary?.pending ? "warn" : undefined} />
        <StatBox label="Approved today" value={summary ? tk(summary.today.total) : "–"} sub={summary ? `${summary.today.count} payments` : ""} />
        <StatBox label="This month" value={summary ? tk(summary.month.total) : "–"} sub={summary ? `${summary.month.count} payments` : ""} />
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
          {(["pending", "approved", "rejected"] as const).map(s => (
            <button key={s} type="button" onClick={() => setStatus(s)}
              className={`px-3 py-1.5 rounded-md text-sm capitalize ${status === s ? "bg-slate-700 text-white" : "text-muted-foreground hover:text-foreground"}`}>
              {s === "pending" ? "Waiting" : s}
            </button>
          ))}
        </div>
        <form className="flex-1 flex gap-2" onSubmit={e => { e.preventDefault(); setQuery(q.trim()); }}>
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="TrxID, number, name or Gmail" className="pl-9" />
          </div>
          <Button type="submit" variant="secondary">Search</Button>
          <Button type="button" variant="ghost" size="icon" onClick={load} title="Refresh">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </Button>
        </form>
      </div>

      {rows === null ? (
        <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground">
          <Inbox className="mx-auto mb-3 opacity-60" size={32} />
          {status === "pending" ? "No payments waiting." : "Nothing here yet."}
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map(p => <PaymentCard key={p.id} p={p} onDone={load} />)}
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "warn" }) {
  return (
    <div className={`rounded-xl border p-3 sm:p-4 ${tone === "warn" ? "border-amber-500/30 bg-amber-500/10" : "border-slate-800 bg-slate-900/50"}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg sm:text-2xl font-bold mt-0.5 ${tone === "warn" ? "text-amber-300" : ""}`}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

interface Edit { months: number; amount: number; touched: boolean }

function confirmMessage(p: Payment, items: Array<{ product: string; profileName: string; months: number; expiryAfter: string | null }>, total: number) {
  const lines = items.filter(i => i.months > 0).map(i =>
    `• ${i.product}${i.profileName ? ` (${i.profileName})` : ""}: ${i.months} মাস${i.expiryAfter ? `, মেয়াদ ${format(new Date(i.expiryAfter), "dd MMM yyyy")} পর্যন্ত` : ""}`);
  return `আসসালামু আলাইকুম ${p.customerName},\nআপনার ${tk(total)} পেমেন্ট${p.trxId.startsWith("NOREF-") ? "" : ` (${WALLETS.includes(p.method) ? "TrxID" : "Ref"} ${p.trxId})`} পেয়েছি, ধন্যবাদ।\n${lines.join("\n")}`;
}

function PaymentCard({ p, onDone }: { p: Payment; onDone: () => void }) {
  const { toast } = useToast();
  const pending = p.status === "pending" || p.status === "processing";
  const [edits, setEdits] = useState<Record<string, Edit>>(() =>
    Object.fromEntries(p.items.map(i => [i.subscriptionId, { months: i.months, amount: i.expectedAmount, touched: false }])));
  const [busy, setBusy] = useState<"" | "approve" | "reject">("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<{ total: number; items: Array<{ product: string; profileName: string; months: number; expiryAfter: string | null }> } | null>(null);

  const itemsTotal = useMemo(() => Object.values(edits).reduce((a, e) => a + (e.months > 0 ? e.amount : 0), 0), [edits]);
  const diff = p.amountSent - (pending ? itemsTotal : p.approvedTotal || p.expectedTotal);

  function setMonths(i: Item, months: number) {
    const opt = i.priceOptions.find(o => o.months === months);
    setEdits(e => ({
      ...e,
      [i.subscriptionId]: {
        months,
        amount: months === 0 ? 0 : opt?.amount || (i.monthlyPrice ? i.monthlyPrice * months : e[i.subscriptionId].amount),
        touched: false,
      },
    }));
  }

  // When there is only one account and the customer sent a different amount,
  // the usual fix is to charge what was actually sent.
  function useSentAmount() {
    const active = p.items.filter(i => edits[i.subscriptionId].months > 0);
    if (active.length !== 1) return;
    setEdits(e => ({ ...e, [active[0].subscriptionId]: { ...e[active[0].subscriptionId], amount: p.amountSent, touched: true } }));
  }

  async function approve() {
    setBusy("approve");
    try {
      const r = await api(`/customer-payments/${p.id}/approve`, {
        method: "POST",
        body: JSON.stringify({ adminNote: note, items: p.items.map(i => ({ subscriptionId: i.subscriptionId, months: edits[i.subscriptionId].months, amount: edits[i.subscriptionId].amount })) }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Approve failed");
      setResult({ total: d.approvedTotal, items: d.items });
      toast({ title: "Approved and renewed", description: d.failed?.length ? `Not renewed: ${d.failed.join(", ")}` : undefined });
    } catch (e: any) {
      toast({ title: "Could not approve", description: e.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  }

  async function reject() {
    setBusy("reject");
    try {
      const r = await api(`/customer-payments/${p.id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Reject failed");
      toast({ title: "Payment rejected" });
      onDone();
    } catch (e: any) {
      toast({ title: "Could not reject", description: e.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  }

  const wa = waNumber(p.whatsappNumber || p.phone);
  const approvedItems = result?.items || p.items.filter(i => i.approvedMonths > 0).map(i => ({ product: i.product, profileName: i.profileName, months: i.approvedMonths, expiryAfter: i.expiryAfter }));
  const showConfirm = Boolean(result) || p.status === "approved";
  const waText = showConfirm ? confirmMessage(p, approvedItems, result?.total ?? p.approvedTotal) : "";

  return (
    <Card className={`overflow-hidden ${result ? "border-emerald-500/40" : ""}`}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-base sm:text-lg flex items-center gap-2 flex-wrap">
              {p.customerName || "Customer"}
              <Badge variant="outline" className={METHOD_CLS[p.method] || ""}>{p.methodLabel || METHOD_LABEL[p.method] || p.method}</Badge>
              {p.status === "approved" && <Badge variant="outline" className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30">Approved</Badge>}
              {p.status === "rejected" && <Badge variant="outline" className="bg-red-500/15 text-red-300 border-red-500/30">Rejected</Badge>}
              {result && <Badge variant="outline" className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30">Approved just now</Badge>}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              WhatsApp {p.whatsappNumber || `0${p.phone}`} · {formatDistanceToNow(new Date(p.createdAt), { addSuffix: true })} · {format(new Date(p.createdAt), "dd MMM, h:mm a")}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Customer sent</p>
            <p className="text-2xl font-bold">{tk(p.amountSent)}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 text-sm">
          <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-3">
            <p className="text-xs text-muted-foreground mb-1">{WALLETS.includes(p.method) ? "TrxID" : "Reference"}</p>
            {p.trxId.startsWith("NOREF-") ? <span className="text-sm text-muted-foreground">None (see receipt)</span> : <CopyChip value={p.trxId} />}
          </div>
          <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-3">
            <p className="text-xs text-muted-foreground mb-1">Sent from</p>
            {p.senderName && <p className="font-medium break-all">{p.senderName}</p>}
            {p.senderNumber ? <CopyChip value={`0${p.senderNumber}`} /> : !p.senderName && <span>–</span>}
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg bg-slate-900/60 border border-slate-800 p-3">
            <p className="text-xs text-muted-foreground mb-1">Sent to</p>
            <span className="font-mono break-all">{p.paidTo || "–"}</span>
          </div>
        </div>
        {(p.customerNote || p.hasReceipt) && (
          <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-3 text-sm space-y-2">
            {p.customerNote && <p><span className="text-xs text-muted-foreground">Customer note: </span>{p.customerNote}</p>}
            {p.hasReceipt && <ReceiptButton id={p.id} />}
          </div>
        )}

        <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
          {p.items.map(i => {
            const e = edits[i.subscriptionId];
            return (
              <div key={i.subscriptionId} className="p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium flex items-center gap-2">
                    {i.isTv ? <Tv size={14} className="text-muted-foreground" /> : <Smartphone size={14} className="text-muted-foreground" />}
                    {i.product}{i.profileName ? ` · ${i.profileName}` : ""}
                    {!i.exists && <Badge variant="outline" className="text-red-300 border-red-500/30">Deleted</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{i.gmail}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Asked for {i.months} month{i.months > 1 ? "s" : ""} ({tk(i.expectedAmount)})
                    {pending && i.currentExpiry && <> · expires {format(new Date(i.currentExpiry), "dd MMM yyyy")}</>}
                    {!pending && i.expiryAfter && <> · renewed to {format(new Date(i.expiryAfter), "dd MMM yyyy")}</>}
                  </p>
                </div>
                {pending && !result ? (
                  <div className="flex items-center gap-2">
                    <select
                      value={e.months}
                      onChange={ev => setMonths(i, Number(ev.target.value))}
                      className="h-9 rounded-md border border-slate-700 bg-slate-900 px-2 text-sm"
                    >
                      <option value={0}>Skip</option>
                      {Array.from({ length: 12 }, (_, k) => k + 1).map(m => <option key={m} value={m}>{m} month{m > 1 ? "s" : ""}</option>)}
                    </select>
                    <div className="relative w-28">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">৳</span>
                      <Input type="number" min={0} value={e.amount} disabled={e.months === 0}
                        onChange={ev => setEdits(x => ({ ...x, [i.subscriptionId]: { ...x[i.subscriptionId], amount: Number(ev.target.value) || 0, touched: true } }))}
                        className="pl-6 h-9" />
                    </div>
                  </div>
                ) : (
                  <div className="text-right text-sm">
                    {result ? (
                      e.months ? <span>{e.months} mo · {tk(e.amount)}</span> : <span className="text-muted-foreground">Skipped</span>
                    ) : p.status === "approved" ? (
                      i.approvedMonths ? <span>{i.approvedMonths} mo · {tk(i.approvedAmount)}</span> : <span className="text-muted-foreground">Skipped</span>
                    ) : (
                      <span className="text-muted-foreground">{i.months} mo · {tk(i.expectedAmount)}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {pending && !result && (
          <div className={`rounded-lg px-3 py-2.5 text-sm flex flex-wrap items-center gap-2 ${diff === 0 ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20" : "bg-red-500/10 text-red-300 border border-red-500/30"}`}>
            {diff === 0 ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {diff === 0
              ? <>Amount matches: {tk(itemsTotal)}</>
              : <>Sent {tk(p.amountSent)} but the selected months come to {tk(itemsTotal)} ({diff > 0 ? `${tk(diff)} extra` : `${tk(-diff)} short`}). Change the months or amount before approving.</>}
            {diff !== 0 && p.items.filter(i => edits[i.subscriptionId].months > 0).length === 1 && (
              <button type="button" onClick={useSentAmount} className="underline underline-offset-2 ml-auto">Charge {tk(p.amountSent)}</button>
            )}
          </div>
        )}

        {p.status === "rejected" && (
          <p className="text-sm text-red-300">Rejected{p.reviewedBy ? ` by ${p.reviewedBy}` : ""}{p.rejectReason ? `: ${p.rejectReason}` : ""}</p>
        )}
        {p.status === "approved" && (
          <p className="text-xs text-muted-foreground">Approved {tk(p.approvedTotal)}{p.reviewedBy ? ` by ${p.reviewedBy}` : ""}{p.reviewedAt ? `, ${format(new Date(p.reviewedAt), "dd MMM, h:mm a")}` : ""}{p.adminNote ? ` · ${p.adminNote}` : ""}</p>
        )}

        {pending && !result && (
          rejecting ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <Input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason the customer will see, e.g. TrxID not found" autoFocus />
              <div className="flex gap-2">
                <Button variant="destructive" onClick={reject} disabled={busy !== ""}>
                  {busy === "reject" ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />} Reject
                </Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <Input value={note} onChange={e => setNote(e.target.value)} placeholder="Private note (optional)" className="sm:flex-1" />
              <div className="flex gap-2">
                <Button onClick={approve} disabled={busy !== "" || itemsTotal === 0} className="bg-emerald-600 hover:bg-emerald-500 text-white flex-1 sm:flex-none">
                  {busy === "approve" ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Approve & renew
                </Button>
                <Button variant="outline" onClick={() => setRejecting(true)} disabled={busy !== ""}>Reject</Button>
              </div>
            </div>
          )
        )}

        {showConfirm && wa && (
          <div className="flex flex-wrap gap-2">
            <a href={`https://wa.me/${wa}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer">
              <Button variant="outline" className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10">
                <MessageCircle size={15} /> Send confirmation on WhatsApp
              </Button>
            </a>
            {result && <Button variant="ghost" onClick={onDone}>Done</Button>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Settings: methods, instructions, price table
// ---------------------------------------------------------------------------
interface GridRow { product: string; device: "any" | "mobile" | "tv" | "tvall"; prices: Record<number, string> }

function toGrid(rows: PriceRow[]): GridRow[] {
  const map = new Map<string, GridRow>();
  for (const r of rows) {
    const k = `${r.product.toLowerCase()}|${r.device}`;
    if (!map.has(k)) map.set(k, { product: r.product, device: r.device, prices: {} });
    map.get(k)!.prices[r.months] = String(r.price);
  }
  return [...map.values()];
}

function fromGrid(grid: GridRow[]): PriceRow[] {
  return grid.flatMap(g => Object.entries(g.prices)
    .filter(([, v]) => Number(v) > 0 && g.product.trim())
    .map(([m, v]) => ({ product: g.product.trim(), device: g.device, months: Number(m), price: Math.round(Number(v)) })));
}

function SettingsTab() {
  const { toast } = useToast();
  const [s, setS] = useState<PaySettings | null>(null);
  const [grid, setGrid] = useState<GridRow[]>([]);
  const [products, setProducts] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api("/customer-payments/settings").then(r => r.ok ? r.json() : null).then((d: PaySettings | null) => {
      if (!d) return;
      setS({ ...d, methods: d.methods.length ? d.methods : [{ type: "bkash", number: "", accountType: "personal", note: "" }] });
      setGrid(toGrid(d.prices));
    });
    api("/sellers/categories").then(r => r.ok ? r.json() : []).then((c: any[]) => setProducts((c || []).map(x => x.name).filter(Boolean)));
  }, []);

  if (!s) return <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>;

  const months = Array.from({ length: s.maxMonths }, (_, i) => i + 1);
  const hasNumber = s.methods.some(methodUsable);

  async function save(patch: Partial<PaySettings> = {}) {
    if (!s) return;
    setSaving(true);
    try {
      const body = { ...s, ...patch, prices: fromGrid(grid) };
      const r = await api("/customer-payments/settings", { method: "PUT", body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Save failed");
      setS({ ...d, methods: d.methods.length ? d.methods : [{ type: "bkash", number: "", accountType: "personal", note: "" }] });
      setGrid(toGrid(d.prices));
      toast({ title: "Saved" });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  const setMethod = (i: number, patch: Partial<Method>) => setS({ ...s, methods: s.methods.map((m, k) => k === i ? { ...m, ...patch } : m) });

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Payments in the client portal</p>
            <p className="text-sm text-muted-foreground">When on, customers see a Pay / Renew button with your numbers and prices. When off, they see the WhatsApp renew button.</p>
            {!hasNumber && <p className="text-xs text-amber-300 mt-1">Add at least one payment method below first.</p>}
          </div>
          <Switch checked={s.enabled} disabled={!hasNumber || saving} onCheckedChange={v => { setS({ ...s, enabled: v }); save({ enabled: v }); }} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Where customers send money</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {s.methods.map((m, i) => {
            const wallet = WALLETS.includes(m.type);
            return (
            <div key={i} className="rounded-lg border border-slate-800 p-3 grid grid-cols-2 sm:grid-cols-[150px_1fr_160px_auto] gap-2 items-center">
              <select value={m.type} onChange={e => setMethod(i, { type: e.target.value })} className="h-9 rounded-md border border-slate-700 bg-slate-900 px-2 text-sm">
                {Object.entries(METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {wallet ? (
                <>
                  <Input value={m.number} onChange={e => setMethod(i, { number: e.target.value })} placeholder="01XXXXXXXXX" inputMode="tel" className="font-mono" />
                  <select value={m.accountType} onChange={e => setMethod(i, { accountType: e.target.value })} className="h-9 rounded-md border border-slate-700 bg-slate-900 px-2 text-sm">
                    <option value="personal">Personal (Send Money)</option>
                    <option value="agent">Agent (Cash Out)</option>
                    <option value="merchant">Merchant (Payment)</option>
                  </select>
                </>
              ) : (
                <>
                  <Input value={m.label || ""} onChange={e => setMethod(i, { label: e.target.value })} placeholder={m.type === "bank" ? "Button name, e.g. City Bank" : "Name, e.g. Taptap Send"} />
                  <Input value={m.number} onChange={e => setMethod(i, { number: e.target.value })} placeholder={m.type === "bank" ? "Account number" : "Receiver number / ID (optional)"} className="font-mono" />
                </>
              )}
              <Button variant="ghost" size="icon" onClick={() => setS({ ...s, methods: s.methods.filter((_, k) => k !== i) })} title="Remove">
                <Trash2 size={15} />
              </Button>
              {m.type === "bank" && (
                <div className="col-span-2 sm:col-span-4 grid sm:grid-cols-3 gap-2">
                  <Input value={m.bankName || ""} onChange={e => setMethod(i, { bankName: e.target.value })} placeholder="Bank name" />
                  <Input value={m.accountName || ""} onChange={e => setMethod(i, { accountName: e.target.value })} placeholder="Account name" />
                  <Input value={m.branch || ""} onChange={e => setMethod(i, { branch: e.target.value })} placeholder="Branch / routing (optional)" />
                </div>
              )}
              {!wallet && (
                <Textarea value={m.details || ""} onChange={e => setMethod(i, { details: e.target.value })} rows={2} className="col-span-2 sm:col-span-4"
                  placeholder={m.type === "bank" ? "How to pay (optional), e.g. Write your WhatsApp number in the reference." : "How to pay, e.g. Taptap Send এ Bangladesh > bKash > 01XXXXXXXXX বেছে পাঠান। পাঠানোর পর রিসিটের স্ক্রিনশট দিন।"} />
              )}
              <Input value={m.note} onChange={e => setMethod(i, { note: e.target.value })} placeholder="Short note for customers (optional), e.g. Reference: your WhatsApp number" className="col-span-2 sm:col-span-4" />
            </div>
            );
          })}
          <p className="text-xs text-muted-foreground">Bank and other methods ask the customer for sender name, reference number and a receipt / invoice photo. You see them in the Payments tab.</p>
          {s.methods.length < 10 && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setS({ ...s, methods: [...s.methods, { type: "nagad", number: "", accountType: "personal", note: "" }] })}>
                <Plus size={14} /> bKash / Nagad number
              </Button>
              <Button variant="outline" size="sm" onClick={() => setS({ ...s, methods: [...s.methods, { type: "bank", number: "", accountType: "personal", note: "", label: "", bankName: "", accountName: "", branch: "", details: "Reference এ আপনার WhatsApp নাম্বার লিখুন। পাঠানোর পর রিসিটের ছবি দিন।" }] })}>
                <Plus size={14} /> Bank transfer
              </Button>
              <Button variant="outline" size="sm" onClick={() => setS({ ...s, methods: [...s.methods, { type: "other", number: "", accountType: "personal", note: "", label: "Taptap Send", details: "Taptap Send অ্যাপে Bangladesh বেছে নিন, তারপর bKash / ব্যাংকে আমাদের নাম্বারে পাঠান। পাঠানোর পর রিসিটের স্ক্রিনশট দিন।" }] })}>
                <Plus size={14} /> Taptap Send
              </Button>
              <Button variant="outline" size="sm" onClick={() => setS({ ...s, methods: [...s.methods, { type: "other", number: "", accountType: "personal", note: "", label: "", details: "" }] })}>
                <Plus size={14} /> Other method
              </Button>
            </div>
          )}
          {s.methods.some(m => !methodUsable(m)) && (
            <p className="text-xs text-amber-300">A method without a number (bank: account number, other: a name) is not saved and not shown to clients.</p>
          )}
          <p className="text-xs text-muted-foreground">New methods show in the client portal only after you press <b>Save settings</b> at the bottom of this page.</p>
          <div className="pt-2">
            <label className="text-sm font-medium">Instructions shown to customers</label>
            <Textarea
              value={s.instructions}
              onChange={e => setS({ ...s, instructions: e.target.value })}
              placeholder={"যেমন: Send Money করে TrxID দিন। Cash Out বা Payment করবেন না। ভুল নাম্বারে টাকা পাঠালে দায়ী নই।"}
              rows={3}
              className="mt-1.5"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Standard prices</CardTitle>
          <p className="text-sm text-muted-foreground">The price for 1, 2 or 3 months by product and device. Product names must match the product on the subscription. A blank cell uses the 1-month price times the months. Customers with their own price (Customer prices tab) pay that instead.</p>
          <p className="text-sm text-muted-foreground mt-1"><b className="text-foreground">Combo:</b> write the product as <span className="font-mono">Netflix + Prime Video</span>. When a customer renews both together for the same months, the pair costs the combo price. The device is taken from the TV-most account in the pair.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Customers can pay for up to</span>
            <select value={s.maxMonths} onChange={e => setS({ ...s, maxMonths: Number(e.target.value) })} className="h-8 rounded-md border border-slate-700 bg-slate-900 px-2">
              {[1, 2, 3, 4, 6, 12].map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <span className="text-muted-foreground">months at once</span>
          </div>
          <datalist id="pay-products">{products.map(p => <option key={p} value={p} />)}</datalist>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[520px]">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2 pr-2 font-medium">Product</th>
                  <th className="py-2 pr-2 font-medium">Device</th>
                  {months.map(m => <th key={m} className="py-2 pr-2 font-medium">{m} mo</th>)}
                  <th />
                </tr>
              </thead>
              <tbody>
                {grid.map((g, i) => (
                  <tr key={i} className="border-t border-slate-800">
                    <td className="py-2 pr-2"><Input list="pay-products" value={g.product} onChange={e => setGrid(grid.map((x, k) => k === i ? { ...x, product: e.target.value } : x))} placeholder="Netflix" className="h-9 min-w-[120px]" /></td>
                    <td className="py-2 pr-2">
                      <select value={g.device} onChange={e => setGrid(grid.map((x, k) => k === i ? { ...x, device: e.target.value as GridRow["device"] } : x))} className="h-9 rounded-md border border-slate-700 bg-slate-900 px-2">
                        <option value="any">Any</option>
                        <option value="mobile">Mobile/PC</option>
                        <option value="tv">TV only</option>
                        <option value="tvall">TV + All devices</option>
                      </select>
                    </td>
                    {months.map(m => (
                      <td key={m} className="py-2 pr-2">
                        <Input type="number" min={0} value={g.prices[m] || ""} placeholder={m > 1 && g.prices[1] ? String(Number(g.prices[1]) * m) : "৳"}
                          onChange={e => setGrid(grid.map((x, k) => k === i ? { ...x, prices: { ...x.prices, [m]: e.target.value } } : x))} className="h-9 w-24" />
                      </td>
                    ))}
                    <td className="py-2"><Button variant="ghost" size="icon" onClick={() => setGrid(grid.filter((_, k) => k !== i))}><Trash2 size={15} /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button variant="outline" size="sm" onClick={() => setGrid([...grid, { product: products[0] || "", device: "any", prices: {} }])}>
            <Plus size={14} /> Add price row
          </Button>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => save()} disabled={saving}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save settings
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Customer-specific prices
// ---------------------------------------------------------------------------
interface PriceSub {
  id: string; customerName: string; whatsappNumber: string; product: string; profileName: string; gmail: string;
  isTv: boolean; expiryDate: string; monthlyPrice: number; standardPrice: number; standardSource: string;
}

function PricesTab() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<PriceSub[] | null>(null);
  const [mode, setMode] = useState<"custom" | "search">("custom");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const r = await api(`/customer-payments/customer-prices?${query ? `q=${encodeURIComponent(query)}` : "custom=1"}`);
      setRows(r.ok ? await r.json() : []);
      setMode(query ? "search" : "custom");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(""); }, [load]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Give a customer their own monthly price, for example ৳300 instead of ৳400. The portal shows them this price and works out the total with it. Leave it at 0 to use the standard price.
      </p>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); load(q.trim()); }}>
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search customer by name, number or Gmail" className="pl-9" />
        </div>
        <Button type="submit" variant="secondary" disabled={loading}>{loading ? <Loader2 size={15} className="animate-spin" /> : "Search"}</Button>
      </form>
      <p className="text-xs text-muted-foreground">{mode === "custom" ? "Customers who already have their own price:" : "Search results:"}</p>
      {rows === null ? (
        <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">{mode === "custom" ? "No custom prices yet. Search a customer to set one." : "No match."}</p>
      ) : (
        <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
          {rows.map(r => <PriceRowEditor key={r.id} r={r} />)}
        </div>
      )}
    </div>
  );
}

function PriceRowEditor({ r }: { r: PriceSub }) {
  const { toast } = useToast();
  const [v, setV] = useState(String(r.monthlyPrice || ""));
  const [saved, setSaved] = useState(r.monthlyPrice || 0);
  const [busy, setBusy] = useState(false);
  const dirty = (Number(v) || 0) !== saved;

  async function save() {
    setBusy(true);
    try {
      const res = await api(`/customer-payments/customer-prices/${r.id}`, { method: "PATCH", body: JSON.stringify({ monthlyPrice: Number(v) || 0 }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Save failed");
      setSaved(d.monthlyPrice);
      toast({ title: d.monthlyPrice ? `${r.customerName}: ${tk(d.monthlyPrice)}/month` : `${r.customerName}: standard price` });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-3 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="font-medium flex items-center gap-2">
          {r.customerName}
          <span className="text-xs text-muted-foreground font-normal">{r.whatsappNumber}</span>
        </p>
        <p className="text-xs text-muted-foreground truncate">
          {r.isTv ? "TV · " : ""}{r.product}{r.profileName ? ` · ${r.profileName}` : ""} · {r.gmail} · expires {format(new Date(r.expiryDate), "dd MMM")}
        </p>
        <p className="text-xs text-muted-foreground">Standard: {r.standardPrice ? `${tk(r.standardPrice)}/month` : "not set"}{r.standardSource === "last" ? " (from last renewal)" : ""}</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative w-28">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">৳</span>
          <Input type="number" min={0} value={v} onChange={e => setV(e.target.value)} placeholder="0" className="pl-6 h-9" />
        </div>
        <span className="text-xs text-muted-foreground">/month</span>
        <Button size="sm" onClick={save} disabled={!dirty || busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : "Save"}</Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Portal PIN: number + PIN login for the client portal
// ---------------------------------------------------------------------------
interface PinRow { phone: string; whatsappNumber: string; customerName: string; products: string[]; active: boolean; pin: string | null }
interface PinList { total: number; withPin: number; missing: number; products?: string[]; shown?: number; rows: PinRow[] }

function PinsTab() {
  const chipRowRef = useWheelScrollX<HTMLDivElement>();
  const { toast } = useToast();
  const [settings, setSettings] = useState<PaySettings | null>(null);
  const [data, setData] = useState<PinList | null>(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [product, setProduct] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api(`/customer-payments/pins?q=${encodeURIComponent(query)}${missingOnly ? "&missing=1" : ""}${product ? `&product=${encodeURIComponent(product)}` : ""}`);
    if (r.ok) setData(await r.json());
  }, [query, missingOnly, product]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api("/customer-payments/settings").then(r => r.ok ? r.json() : null).then(setSettings); }, []);

  async function toggle(v: boolean) {
    if (!settings) return;
    setBusy(true);
    try {
      const r = await api("/customer-payments/settings", { method: "PUT", body: JSON.stringify({ pinRequired: v }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Save failed");
      setSettings(d);
      toast({ title: v ? "Login is now required in the portal" : "Login required turned off" });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function generateMissing() {
    setBusy(true);
    try {
      const r = await api("/customer-payments/pins-generate-missing", { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      toast({ title: `Created ${d.created} PINs` });
      load();
    } catch (e: any) {
      toast({ title: "Could not create PINs", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const on = Boolean(settings?.pinRequired);

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold flex items-center gap-2"><Lock size={16} /> Customers must log in to the portal</p>
            <p className="text-sm text-muted-foreground">
              When on, the portal opens with a login screen (number + PIN) and number search is off. Customers stay logged in for 30 days and get a profile page. When off, number search works as before and customers with a PIN can still log in. Send everyone their PIN before turning this on.
            </p>
            {data && !on && data.missing > 0 && (
              <p className="text-xs text-amber-300 mt-1">{data.missing} of {data.total} customers have no PIN yet.</p>
            )}
            {data && on && data.missing > 0 && (
              <p className="text-xs text-red-300 mt-1">{data.missing} customers have no PIN and cannot open the portal.</p>
            )}
          </div>
          <Switch checked={on} disabled={busy || !settings} onCheckedChange={toggle} />
        </CardContent>
      </Card>

      {data && (
        <div className="grid grid-cols-3 gap-3">
          <StatBox label="Customers" value={String(data.total)} />
          <StatBox label="Have a PIN" value={String(data.withPin)} />
          <StatBox label="No PIN yet" value={String(data.missing)} tone={data.missing ? "warn" : undefined} />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <form className="flex-1 flex gap-2" onSubmit={e => { e.preventDefault(); setQuery(q.trim()); }}>
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or number" className="pl-9" />
          </div>
          <Button type="submit" variant="secondary">Search</Button>
        </form>
        <div className="flex gap-2">
          <Button variant={missingOnly ? "default" : "outline"} onClick={() => setMissingOnly(v => !v)}>No PIN only</Button>
          {data && data.missing > 0 && (
            <Button onClick={generateMissing} disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Create PINs for all ({data.missing})
            </Button>
          )}
        </div>
      </div>

      {data?.products && data.products.length > 1 && (
        <div ref={chipRowRef} className="flex gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible no-scrollbar">
          {["", ...data.products].map(p => (
            <button key={p || "all"} type="button" onClick={() => setProduct(p)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm border transition-colors ${product === p ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-700 text-muted-foreground hover:text-foreground"}`}>
              {p || "All products"}
            </button>
          ))}
          {data.shown !== undefined && <span className="shrink-0 self-center text-xs text-muted-foreground ml-2">{data.shown} customers</span>}
        </div>
      )}

      {data === null ? (
        <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>
      ) : data.rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No customers found.</p>
      ) : (
        <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
          {data.rows.map(r => <PinRowEditor key={r.phone} r={r} />)}
        </div>
      )}
      {data && data.rows.length >= 100 && <p className="text-xs text-muted-foreground">Showing the first 100. Search to find others.</p>}
    </div>
  );
}

function PinRowEditor({ r }: { r: PinRow }) {
  const { toast } = useToast();
  const [pin, setPin] = useState(r.pin);
  const [edit, setEdit] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(value: string) {
    setBusy(true);
    try {
      const res = await api(`/customer-payments/pins/${r.phone}`, { method: "POST", body: JSON.stringify({ pin: value }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Save failed");
      setPin(d.pin);
      setEdit("");
    } catch (e: any) {
      toast({ title: "Could not save PIN", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const portal = `${window.location.origin}/customer`;
  const msg = pin
    ? `আসসালামু আলাইকুম ${r.customerName},\nআপনার কাস্টমার পোর্টালের PIN: ${pin}\n${portal} এ গিয়ে আপনার WhatsApp নাম্বার আর এই PIN দিলে একাউন্ট, মেয়াদ আর পেমেন্ট দেখতে পাবেন। PIN কাউকে দেবেন না।`
    : "";

  return (
    <div className="p-3 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="font-medium flex items-center gap-2">
          {r.customerName}
          {!r.active && <Badge variant="outline" className="text-[10px] text-muted-foreground">expired</Badge>}
        </p>
        <p className="text-xs text-muted-foreground truncate">0{r.phone} · {r.products.join(", ")}</p>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {pin ? <CopyChip value={pin} /> : <span className="text-xs text-amber-300">No PIN</span>}
        <Input value={edit} onChange={e => setEdit(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="New PIN" className="h-9 w-24" inputMode="numeric" />
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => save(edit)} title={edit ? "Save this PIN" : "Make a random PIN"}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : edit ? "Save" : pin ? "New random" : "Create"}
        </Button>
        {pin && (
          <a href={`https://wa.me/${waNumber(r.whatsappNumber || r.phone)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline" className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10">
              <MessageCircle size={14} /> Send
            </Button>
          </a>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Customer profiles (portal logins)
// ---------------------------------------------------------------------------
interface ProfileRow {
  phone: string; whatsappNumber: string; subscriptionName: string; products: string[]; active: boolean;
  name: string; email: string; altPhone: string; avatar: string; consentMarketing: boolean; completed: boolean;
  firstLoginAt: string | null; lastLoginAt: string | null; loginCount: number;
  hasPin: boolean; locked: boolean; hardLocked: boolean;
}
interface ProfileList {
  loginRequired: boolean; shown: number; rows: ProfileRow[];
  counts: { total: number; loggedIn: number; neverLoggedIn: number; noEmail: number; consent: number; locked: number; noPin: number };
}
const PROFILE_FILTERS = [
  { id: "", label: "All" },
  { id: "loggedIn", label: "Logged in" },
  { id: "neverLoggedIn", label: "Never logged in" },
  { id: "noEmail", label: "No email" },
  { id: "consent", label: "Wants offers" },
  { id: "locked", label: "Locked" },
] as const;

function csvCell(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function ProfilesTab() {
  const { toast } = useToast();
  const chipRowRef = useWheelScrollX<HTMLDivElement>();
  const [data, setData] = useState<ProfileList | null>(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    const r = await api(`/customer-profiles?q=${encodeURIComponent(query)}&filter=${filter}`);
    if (r.ok) setData(await r.json());
    else toast({ title: "Could not load profiles", variant: "destructive" });
  }, [query, filter, toast]);
  useEffect(() => { load(); }, [load]);

  async function exportCsv() {
    setExporting(true);
    try {
      const r = await api(`/customer-profiles?q=${encodeURIComponent(query)}&filter=${filter}&all=1`);
      const d: ProfileList = await r.json();
      const head = ["Phone", "Name (profile)", "Name (subscription)", "Email", "Alt phone", "Wants offers", "Products", "Active", "Logins", "Last login"];
      const lines = d.rows.map(r => [
        `0${r.phone}`, r.name, r.subscriptionName, r.email, r.altPhone, r.consentMarketing ? "yes" : "no",
        r.products.join(" | "), r.active ? "yes" : "no", r.loginCount, r.lastLoginAt ? format(new Date(r.lastLoginAt), "yyyy-MM-dd HH:mm") : "",
      ].map(csvCell).join(","));
      const blob = new Blob(["\ufeff" + [head.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `customer-profiles-${format(new Date(), "yyyy-MM-dd")}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  }

  const c = data?.counts;
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Customers who log in to the portal with their number and PIN. Their profile (name, email, avatar) is filled from their subscriptions the first time, and they can change it. Editing a profile does not change your subscriptions.
        {data && !data.loginRequired && <> Login is optional right now; turn on <span className="text-foreground">Customers must log in</span> in the Portal PIN tab when everyone has their PIN.</>}
      </p>

      {c && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatBox label="Customers" value={String(c.total)} />
          <StatBox label="Logged in at least once" value={String(c.loggedIn)} sub={c.total ? `${Math.round((c.loggedIn / c.total) * 100)}%` : undefined} />
          <StatBox label="No email yet" value={String(c.noEmail)} tone={c.noEmail ? "warn" : undefined} />
          <StatBox label="Want offers" value={String(c.consent)} />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <form className="flex-1 flex gap-2" onSubmit={e => { e.preventDefault(); setQuery(q.trim()); }}>
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, number or email" className="pl-9" />
          </div>
          <Button type="submit" variant="secondary">Search</Button>
        </form>
        <Button variant="outline" onClick={exportCsv} disabled={exporting || !data}>
          {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Export CSV
        </Button>
      </div>

      <div ref={chipRowRef} className="flex gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible no-scrollbar">
        {PROFILE_FILTERS.map(f => {
          const n = !c ? undefined : f.id === "" ? c.total : f.id === "loggedIn" ? c.loggedIn : f.id === "neverLoggedIn" ? c.neverLoggedIn : f.id === "noEmail" ? c.noEmail : f.id === "consent" ? c.consent : c.locked;
          return (
            <button key={f.id || "all"} type="button" onClick={() => setFilter(f.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm border transition-colors ${filter === f.id ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-700 text-muted-foreground hover:text-foreground"}`}>
              {f.label}{n !== undefined && <span className="ml-1.5 opacity-70">{n}</span>}
            </button>
          );
        })}
      </div>

      {data === null ? (
        <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>
      ) : data.rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No customers found.</p>
      ) : (
        <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
          {data.rows.map(r => <ProfileRowView key={r.phone} r={r} onChanged={load} />)}
        </div>
      )}
      {data && data.shown > data.rows.length && <p className="text-xs text-muted-foreground">Showing {data.rows.length} of {data.shown}. Search or export to see all.</p>}
    </div>
  );
}

function ProfileRowView({ r, onChanged }: { r: ProfileRow; onChanged: () => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function unlock() {
    setBusy(true);
    try {
      const res = await api(`/customer-profiles/${r.phone}/unlock`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Failed");
      toast({ title: "Unlocked", description: `0${r.phone} can log in again.` });
      onChanged();
    } catch (e: any) {
      toast({ title: "Could not unlock", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const displayName = r.name || r.subscriptionName;
  const nameDiffers = r.name && r.subscriptionName && r.name.trim().toLowerCase() !== r.subscriptionName.trim().toLowerCase();
  return (
    <div className="p-3 flex items-start gap-3">
      <AvatarSvg id={r.avatar} size={40} className="rounded-xl shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="font-medium flex items-center gap-2 flex-wrap">
          <span className="truncate">{displayName}</span>
          {nameDiffers && <span className="text-xs text-muted-foreground font-normal">(subscription: {r.subscriptionName})</span>}
          {!r.active && <Badge variant="outline" className="text-[10px] text-muted-foreground">expired</Badge>}
          {r.hardLocked ? <Badge variant="outline" className="text-[10px] border-red-500/40 text-red-300">locked by security</Badge>
            : r.locked ? <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-300">locked 30 min</Badge> : null}
          {r.consentMarketing && <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300">wants offers</Badge>}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
          <span>0{r.phone}{r.altPhone ? ` · alt ${r.altPhone}` : ""}</span>
          {r.email ? <span className="flex items-center gap-1"><Mail size={11} /> {r.email}</span> : <span className="text-amber-300/80">no email</span>}
          <span className="truncate">{r.products.join(", ")}</span>
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {r.lastLoginAt
            ? <>Last login {formatDistanceToNow(new Date(r.lastLoginAt), { addSuffix: true })} · {r.loginCount} login{r.loginCount === 1 ? "" : "s"}{!r.completed && " · profile not saved yet"}</>
            : r.hasPin ? "Never logged in" : <span className="text-amber-300/80">No PIN yet (create one in the Portal PIN tab)</span>}
        </p>
      </div>
      {r.locked && (
        <Button size="sm" variant="outline" onClick={unlock} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Unlock size={14} />} Unlock
        </Button>
      )}
    </div>
  );
}
