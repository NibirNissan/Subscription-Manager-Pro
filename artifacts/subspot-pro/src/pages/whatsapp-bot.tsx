import { useEffect, useState, useCallback, useRef } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Bot, Loader2, RefreshCw, Send, Square, Copy, Check, KeyRound, QrCode, CircleCheck, CircleAlert, ListChecks, MessageSquareReply, CalendarDays, Repeat, Timer } from "lucide-react";
import { Layout } from "@/components/layout";
import { getAuthToken } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// WhatsApp bot control: the bot runs on the owner's PC and takes its work from here.

interface Agent { hasToken: boolean; online: boolean; lastSeen: string | null; waState: string; waCheckedAt: string | null; busy: boolean; version: string; pace?: { gapMin: number; gapMax: number; dailyCap: number } }
interface PlanCustomer { name: string; phone: string; products?: { product: string; expiry: string; left: number }[]; sentDay?: string }
interface Plan { generatedAt?: string; send?: PlanCustomer[]; followups?: PlanCustomer[]; skipped?: { name: string; phone?: string; product?: string; reason: string }[]; cap?: number; sentToday?: number }
interface Job {
  id: string; kind: string; status: string; createdAt: string; startedAt: string | null; finishedAt: string | null;
  cancelRequested: boolean; needsQr: boolean; plan: Plan | null; progress: { done: number; total: number; current: string };
  items: { name: string; phone: string; result: string; detail: string; at: string }[]; summary: string; error: string;
}
interface Ev { at: string; day: string; type: string; name: string; phone: string; products: string[]; replyKind: string; detail: string }
interface Overview {
  agent: Agent; activeJobs: Job[]; recentJobs: Job[]; preview: Job | null;
  perDay: { day: string; counts: Record<string, number> }[]; day: string; dayEvents: Ev[]; replies: Ev[]; queuedCount: number;
}

function api(path: string, init?: RequestInit) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const token = getAuthToken();
  return fetch(`${base}/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) },
  });
}

const KIND_LABEL: Record<string, string> = {
  queue: "Picked in reminder list", daily: "Today's renewal list", followup: "Follow-ups", preview: "Making today's list", check: "WhatsApp check", promo: "Promo message (Customers page)",
};
const STATUS_CLS: Record<string, string> = {
  queued: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  running: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  done: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  failed: "bg-red-500/15 text-red-300 border-red-500/30",
  cancelled: "bg-slate-500/15 text-slate-300 border-slate-500/30",
};
const RESULT: Record<string, { text: string; cls: string }> = {
  sent: { text: "Sent", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  followup: { text: "Follow-up sent", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  "paid-sign": { text: "Payment sign, not sent", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  reply: { text: "Replied, not sent", cls: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
  "no-chat": { text: "Not on WhatsApp", cls: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
  skipped: { text: "Skipped", cls: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
  failed: { text: "Failed", cls: "bg-red-500/15 text-red-300 border-red-500/30" },
  promo: { text: "Promo sent", cls: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30" },
  marked: { text: "Marked in portal", cls: "bg-blue-500/15 text-blue-300 border-blue-500/30" },
};
const REPLY: Record<string, { text: string; cls: string }> = {
  paid: { text: "Says paid", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  promise: { text: "Will renew", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  other: { text: "Other reply, read it", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  none: { text: "No reply", cls: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
  unseen: { text: "Old message not found", cls: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
};
const DAY_COLS: [string, string][] = [["sent", "Renewal sent"], ["followup", "Follow-up sent"], ["reply", "Replies"], ["promo", "Promo sent"], ["paid-sign", "Payment signs"], ["no-chat", "Not on WhatsApp"], ["failed", "Failed"]];

const fmtDay = (d: string) => format(new Date(d + "T00:00:00"), "EEE, d MMM");
const ago = (d: string | null) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : "never");
const leftText = (left: number) => (left >= 0 ? `${left}d left` : `expired ${-left}d ago`);

function ResultBadge({ r }: { r: string }) {
  const x = RESULT[r] || { text: r, cls: "bg-slate-500/15 text-slate-300 border-slate-500/30" };
  return <Badge variant="outline" className={`text-[10px] ${x.cls}`}>{x.text}</Badge>;
}

function ConfirmSend({ label, count, disabled, onConfirm, what }: { label: string; count: number; disabled: boolean; onConfirm: () => void; what: string }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" disabled={disabled || count === 0} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
          <Send size={14} /> {label} ({count})
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Send {what} to {count} customer(s)?</AlertDialogTitle>
          <AlertDialogDescription>
            The bot on your PC starts right away: one by one, 30-90 seconds apart, and it skips anyone whose chat shows payment.
            Sent ones are marked Messaged. Automated sending can get the WhatsApp number banned.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={onConfirm}>Send now</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function WhatsAppBot() {
  const { toast } = useToast();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState<string>("");
  const [token, setToken] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  const [pace, setPace] = useState<{ gapMin: string; gapMax: string; dailyCap: string } | null>(null);
  const [savingPace, setSavingPace] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api(`/bot/overview${day ? `?day=${day}` : ""}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not load");
      setData(await res.json());
    } catch (e: any) {
      toast({ title: "Bot page", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [day, toast]);

  useEffect(() => { load(); }, [load]);

  // Refresh often while the bot is working, slowly otherwise.
  const working = Boolean(data?.activeJobs?.length);
  useEffect(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => { if (!document.hidden) load(); }, working ? 4000 : 20000);
    return () => { if (timer.current) window.clearInterval(timer.current); };
  }, [load, working]);

  const startJob = async (kind: string) => {
    setBusy(true);
    try {
      const res = await api("/bot/jobs", { method: "POST", body: JSON.stringify({ kind }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Failed");
      toast({ title: out.created ? `${KIND_LABEL[kind]}: sent to the bot` : "The bot already has this job waiting" });
      load();
    } catch (e: any) {
      toast({ title: "Could not start", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const cancelJob = async (id: string) => {
    await api(`/bot/jobs/${id}/cancel`, { method: "POST" });
    toast({ title: "Stopping. The bot stops before the next customer." });
    load();
  };

  // Fill the pace form once from the server; after that it holds what the owner types.
  useEffect(() => {
    const p = data?.agent?.pace;
    if (p && !pace) setPace({ gapMin: String(p.gapMin), gapMax: String(p.gapMax), dailyCap: String(p.dailyCap) });
  }, [data, pace]);

  const savePace = async () => {
    if (!pace) return;
    setSavingPace(true);
    try {
      const res = await api("/bot/settings", { method: "POST", body: JSON.stringify({ gapMin: Number(pace.gapMin), gapMax: Number(pace.gapMax), dailyCap: Number(pace.dailyCap) }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Failed");
      setPace({ gapMin: String(out.pace.gapMin), gapMax: String(out.pace.gapMax), dailyCap: String(out.pace.dailyCap) });
      toast({ title: "Saved", description: `${out.pace.gapMin}-${out.pace.gapMax} seconds between messages, at most ${out.pace.dailyCap} a day. Used from the next run.` });
      load();
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSavingPace(false);
    }
  };

  const makeToken = async () => {
    const res = await api("/bot/token", { method: "POST" });
    const out = await res.json().catch(() => ({}));
    if (res.ok) setToken(out.token);
    else toast({ title: "Could not make a token", variant: "destructive" });
  };

  if (loading && !data) {
    return <Layout><div className="flex justify-center py-20"><Loader2 className="animate-spin text-muted-foreground" /></div></Layout>;
  }
  const a = data?.agent;
  const active = data?.activeJobs || [];
  const sendActive = active.find((j) => ["queue", "daily", "followup"].includes(j.kind));
  const previewActive = active.find((j) => j.kind === "preview");
  const preview = data?.preview?.plan;
  const canSend = Boolean(a?.online) && !sendActive;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2"><Bot size={22} /> WhatsApp Bot</h1>
            <p className="text-sm text-muted-foreground">The bot runs on your PC. Everything it does shows up here.</p>
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={load}><RefreshCw size={14} /> Refresh</Button>
        </div>

        {/* Status */}
        <Card>
          <CardContent className="p-4 sm:p-6 flex flex-col md:flex-row md:items-center gap-4 justify-between">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${a?.online ? "bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400/60" : "bg-slate-500"}`} />
                <span className="font-semibold">{a?.online ? (a.busy ? "Bot online, working" : "Bot online") : "Bot offline"}</span>
              </div>
              <span className="text-xs text-muted-foreground">Last seen {ago(a?.lastSeen ?? null)}{a?.version ? ` · v${a.version}` : ""}</span>
              {a?.online && (
                a.waState === "ready" ? <Badge variant="outline" className="gap-1 bg-emerald-500/10 text-emerald-300 border-emerald-500/30"><CircleCheck size={12} /> WhatsApp logged in</Badge>
                : a.waState === "qr" ? <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-300 border-amber-500/30"><QrCode size={12} /> Scan the QR on your PC</Badge>
                : <Badge variant="outline" className="text-muted-foreground">WhatsApp not checked {a.waCheckedAt ? `since ${ago(a.waCheckedAt)}` : "yet"}</Badge>
              )}
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" className="gap-2" disabled={!a?.online || busy} onClick={() => startJob("check")}><QrCode size={14} /> Check WhatsApp</Button>
              <Button size="sm" variant="ghost" className="gap-2" onClick={makeToken}><KeyRound size={14} /> {a?.hasToken ? "New bot token" : "Connect bot"}</Button>
            </div>
          </CardContent>
          {!a?.online && (
            <div className="px-4 sm:px-6 pb-4 text-xs text-muted-foreground">
              {a?.hasToken
                ? "Turn on the PC. The bot starts with Windows. If it still shows offline, double-click start-bot.cmd in E:\\subspot_automation."
                : "Press Connect bot, copy the token, and paste it when setup-bot.cmd in E:\\subspot_automation asks for it."}
            </div>
          )}
          {token && (
            <div className="mx-4 sm:mx-6 mb-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <p className="text-xs text-amber-300">Copy this now, it is shown only once. Paste it into setup-bot.cmd on your PC. Making a new token disconnects the old one.</p>
              <div className="flex gap-2 items-center">
                <code className="text-xs break-all flex-1 bg-black/30 rounded px-2 py-1">{token}</code>
                <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(token); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Sending pace */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Timer size={16} /> Sending speed</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-muted-foreground space-y-1">
                <span>Wait at least (seconds)</span>
                <Input type="number" min={15} max={600} className="w-28" value={pace?.gapMin ?? ""} onChange={(e) => setPace((p) => p && { ...p, gapMin: e.target.value })} />
              </label>
              <label className="text-xs text-muted-foreground space-y-1">
                <span>Wait at most (seconds)</span>
                <Input type="number" min={15} max={600} className="w-28" value={pace?.gapMax ?? ""} onChange={(e) => setPace((p) => p && { ...p, gapMax: e.target.value })} />
              </label>
              <label className="text-xs text-muted-foreground space-y-1">
                <span>Most messages a day</span>
                <Input type="number" min={1} max={100} className="w-28" value={pace?.dailyCap ?? ""} onChange={(e) => setPace((p) => p && { ...p, dailyCap: e.target.value })} />
              </label>
              <Button size="sm" onClick={savePace} disabled={!pace || savingPace}>{savingPace ? <Loader2 size={14} className="animate-spin" /> : "Save"}</Button>
            </div>
            <p className="text-xs text-muted-foreground">
              The bot waits a random time between these two numbers before each message, so it looks less like a machine. Shorter waits or more
              messages a day raise the risk of a WhatsApp ban. Smallest wait allowed: 15 seconds. Default: 30-90 seconds, 40 a day.
            </p>
          </CardContent>
        </Card>

        {/* Running work */}
        {active.map((j) => {
          const pct = j.progress.total ? Math.round((j.progress.done / j.progress.total) * 100) : 0;
          return (
            <Card key={j.id} className="border-sky-500/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                  <Loader2 size={16} className={j.status === "running" ? "animate-spin" : ""} />
                  {KIND_LABEL[j.kind] || j.kind}
                  <Badge variant="outline" className={`text-[10px] ${STATUS_CLS[j.status]}`}>{j.status === "queued" ? (a?.online ? "starting" : "waiting for the bot") : j.cancelRequested ? "stopping" : "running"}</Badge>
                  <span className="text-xs font-normal text-muted-foreground">started {ago(j.startedAt || j.createdAt)}</span>
                  <Button size="sm" variant="outline" className="ml-auto gap-1 h-7" onClick={() => cancelJob(j.id)} disabled={j.cancelRequested}><Square size={12} /> Stop</Button>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {j.needsQr && <p className="text-sm text-amber-300 flex items-center gap-2"><QrCode size={14} /> WhatsApp needs a QR scan. Open the bot's Chrome window on the PC and scan it with your phone.</p>}
                {j.progress.total > 0 && (
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>{j.progress.done} of {j.progress.total}{j.progress.current ? ` · now: ${j.progress.current}` : ""}</span><span>{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} /></div>
                  </div>
                )}
                {j.plan?.send && j.plan.send.length > 0 && (
                  <div className="grid gap-1 text-sm">
                    {j.plan.send.map((c, i) => {
                      const item = [...j.items].reverse().find((x) => x.phone === c.phone);
                      return (
                        <div key={i} className="flex items-center gap-2 flex-wrap border-b border-border/40 py-1">
                          <span className="w-6 text-xs text-muted-foreground">{i + 1}.</span>
                          <span className="font-medium">{c.name}</span>
                          <span className="text-xs text-muted-foreground">{c.phone}</span>
                          <span className="text-xs text-muted-foreground">{c.products?.map((p) => p.product).join(", ")}</span>
                          <span className="ml-auto">{item ? <ResultBadge r={item.result} /> : <Badge variant="outline" className="text-[10px] text-muted-foreground">waiting</Badge>}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {j.plan?.skipped && j.plan.skipped.length > 0 && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Not sending to {j.plan.skipped.length}</summary>
                    <ul className="mt-1 space-y-0.5">{j.plan.skipped.map((s, i) => <li key={i}>{s.name}{s.product ? ` · ${s.product}` : ""}: {s.reason}</li>)}</ul>
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })}

        {/* Today's lists */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 flex-wrap">
              <ListChecks size={16} /> Who needs a message today
              {data?.preview?.finishedAt && <span className="text-xs font-normal text-muted-foreground">made {ago(data.preview.finishedAt)}</span>}
              <Button size="sm" variant="outline" className="ml-auto gap-2 h-8" disabled={!a?.online || Boolean(previewActive) || busy} onClick={() => startJob("preview")}>
                {previewActive ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Make today's list
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {(data?.queuedCount ?? 0) > 0 && !sendActive && (
              <div className="flex items-center gap-3 flex-wrap rounded-lg border border-violet-500/30 bg-violet-500/5 p-3">
                <span className="text-sm">{data!.queuedCount} picked in the reminder list are waiting for the bot.</span>
                <ConfirmSend label="Send picked" what="the picked reminders" count={data!.queuedCount} disabled={!canSend || busy} onConfirm={() => startJob("queue")} />
              </div>
            )}
            {!preview ? (
              <p className="text-sm text-muted-foreground">Press "Make today's list" and the bot reads the database and works out who is due, the same rules as the daily run. Nothing is sent.</p>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-sm">Renewal messages ({preview.send?.length || 0})</h3>
                    {typeof preview.sentToday === "number" && <span className="text-xs text-muted-foreground">{preview.sentToday} sent today, daily limit {preview.cap}</span>}
                    <span className="ml-auto"><ConfirmSend label="Send renewal messages" what="renewal messages" count={preview.send?.length || 0} disabled={!canSend || busy} onConfirm={() => startJob("daily")} /></span>
                  </div>
                  <div className="grid gap-1 text-sm">
                    {(preview.send || []).map((c, i) => (
                      <div key={i} className="flex items-center gap-2 flex-wrap border-b border-border/40 py-1">
                        <span className="font-medium">{c.name}</span>
                        <span className="text-xs text-muted-foreground">{c.phone}</span>
                        <span className="text-xs text-muted-foreground ml-auto">{c.products?.map((p) => `${p.product} (${leftText(p.left)})`).join(", ")}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-sm flex items-center gap-1"><Repeat size={14} /> Follow-ups ({preview.followups?.length || 0})</h3>
                    <span className="text-xs text-muted-foreground">Messaged a day ago, no answer yet. The bot reads the chat first; if they replied it does not send and shows the reply below.</span>
                    <span className="ml-auto"><ConfirmSend label="Send follow-ups" what="follow-ups" count={preview.followups?.length || 0} disabled={!canSend || busy} onConfirm={() => startJob("followup")} /></span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {(preview.followups || []).map((c, i) => <Badge key={i} variant="secondary">{c.name} · {c.sentDay}</Badge>)}
                  </div>
                </div>
                {preview.skipped && preview.skipped.length > 0 && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Needs renewal but the bot will not send ({preview.skipped.length})</summary>
                    <ul className="mt-1 space-y-0.5">{preview.skipped.map((s, i) => <li key={i}>{s.name}{s.phone ? ` · ${s.phone}` : ""}{s.product ? ` · ${s.product}` : ""}: {s.reason}</li>)}</ul>
                  </details>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* By date */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><CalendarDays size={16} /> By date (last 14 days)</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            {(data?.perDay || []).length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-muted-foreground text-left"><th className="py-1 pr-3">Day</th>{DAY_COLS.map(([, l]) => <th key={l} className="py-1 pr-3 font-medium">{l}</th>)}</tr></thead>
                <tbody>
                  {data!.perDay.map((r) => (
                    <tr key={r.day} onClick={() => setDay(r.day)} className={`cursor-pointer border-t border-border/40 hover:bg-muted/30 ${r.day === data!.day ? "bg-muted/40" : ""}`}>
                      <td className="py-1.5 pr-3 font-medium whitespace-nowrap">{fmtDay(r.day)}</td>
                      {DAY_COLS.map(([k]) => <td key={k} className="py-1.5 pr-3 tabular-nums">{r.counts[k] || 0}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">What the bot did on {data?.day ? fmtDay(data.day) : "today"}</CardTitle></CardHeader>
            <CardContent className="space-y-1 max-h-[480px] overflow-y-auto">
              {(data?.dayEvents || []).length === 0 ? <p className="text-sm text-muted-foreground">Nothing on this day.</p> : data!.dayEvents.map((e, i) => (
                <div key={i} className="flex items-start gap-2 text-sm border-b border-border/40 py-1.5">
                  <span className="text-xs text-muted-foreground w-14 shrink-0">{format(new Date(e.at), "h:mm a")}</span>
                  <div className="min-w-0 flex-1">
                    <span className="font-medium">{e.name}</span> <span className="text-xs text-muted-foreground">{e.phone}</span>
                    {e.products?.length > 0 && <span className="text-xs text-muted-foreground"> · {e.products.join(", ")}</span>}
                    {e.detail && <p className="text-xs text-muted-foreground truncate" title={e.detail}>{e.detail}</p>}
                  </div>
                  {e.type === "reply" ? <Badge variant="outline" className={`text-[10px] ${(REPLY[e.replyKind] || REPLY.other).cls}`}>{(REPLY[e.replyKind] || REPLY.other).text}</Badge> : <ResultBadge r={e.type} />}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><MessageSquareReply size={16} /> Replies (last 14 days)</CardTitle></CardHeader>
            <CardContent className="space-y-1 max-h-[480px] overflow-y-auto">
              {(data?.replies || []).length === 0 ? <p className="text-sm text-muted-foreground">No replies seen yet. Replies are read when a follow-up is due.</p> : data!.replies.map((e, i) => {
                const k = REPLY[e.replyKind] || REPLY.other;
                return (
                  <div key={i} className="text-sm border-b border-border/40 py-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{e.name}</span><span className="text-xs text-muted-foreground">{e.phone}</span>
                      <Badge variant="outline" className={`text-[10px] ${k.cls}`}>{k.text}</Badge>
                      <span className="text-xs text-muted-foreground ml-auto">{fmtDay(e.day)}</span>
                    </div>
                    {e.detail && <p className="text-xs text-muted-foreground mt-0.5">"{e.detail}"</p>}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Past runs */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Past runs</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {(data?.recentJobs || []).filter((j) => !["queued", "running"].includes(j.status)).map((j) => (
              <details key={j.id} className="border-b border-border/40 py-1.5 text-sm">
                <summary className="cursor-pointer flex items-center gap-2 flex-wrap">
                  <span className="font-medium">{KIND_LABEL[j.kind] || j.kind}</span>
                  <Badge variant="outline" className={`text-[10px] ${STATUS_CLS[j.status]}`}>{j.status}</Badge>
                  <span className="text-xs text-muted-foreground">{format(new Date(j.createdAt), "d MMM, h:mm a")}</span>
                  {j.progress.total > 0 && <span className="text-xs text-muted-foreground">{j.progress.done}/{j.progress.total}</span>}
                  {j.error && <span className="text-xs text-red-300 flex items-center gap-1"><CircleAlert size={12} /> {j.error}</span>}
                </summary>
                {j.summary && <pre className="whitespace-pre-wrap text-xs text-muted-foreground mt-1 font-sans">{j.summary}</pre>}
                {j.items.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {j.items.map((x, i) => <li key={i} className="flex items-center gap-2 text-xs"><ResultBadge r={x.result} /> {x.name} <span className="text-muted-foreground">{x.phone}</span> {x.detail && <span className="text-muted-foreground truncate">{x.detail}</span>}</li>)}
                  </ul>
                )}
              </details>
            ))}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
