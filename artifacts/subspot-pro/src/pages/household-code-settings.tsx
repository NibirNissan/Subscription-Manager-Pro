import { useEffect, useState, useCallback } from "react";
import { format } from "date-fns";
import { KeyRound, Loader2, RefreshCw, PlugZap, Save, ShieldOff, CheckCircle2, AlertTriangle, Search, Copy, Check, ExternalLink, Activity, MailPlus, Users, Inbox, ScrollText, Tv, XCircle, ArrowRightLeft } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Layout } from "@/components/layout";
import { useAuth, getAuthToken } from "@/lib/auth";
import { canView } from "@/lib/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useWheelScrollX } from "@/hooks/use-wheel-scroll-x";

// Super-admin page: turn the portal "get Netflix code" feature on/off,
// set limits, block numbers, test the mailbox, and see every request.

interface Settings {
  enabled: boolean;
  maxPerHour: number;
  maxPerDay: number;
  lookbackMinutes: number;
  allowTv: boolean;
  shareHouseholdLinks: boolean;
  blockedPhones: string[];
  tvUpdateEnabled: boolean;
  tvUpdateMode: "approval" | "direct";
  tvUpdateMaxPerAccountPerDay: number;
  tvUpdateCooldownDays: number;
  tvLoopDays: number;
  tvLoopUsers: number;
  mailboxConfigured: boolean;
  mailboxUser: string;
  masters?: MasterInfo[];
  mailboxSource?: "portal" | "render" | "";
  renderMailboxSet?: boolean;
}

interface MasterInfo { id: string; label: string; user: string; source: "portal" | "render" | "extra"; enabled: boolean }

interface LogRow {
  id: string;
  createdAt: string;
  phone: string;
  customerName: string;
  product: string;
  profileName: string;
  accountEmail: string;
  kind?: string;
  result: string;
  code: string;
  detail: string;
}

const RESULT_LABEL: Record<string, { text: string; cls: string }> = {
  success: { text: "Code sent", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  no_mail: { text: "No mail", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  no_code: { text: "Mail, no code", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  link_shared: { text: "Link given", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  link_only: { text: "Household (WhatsApp)", cls: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
  limit: { text: "Limit hit", cls: "bg-orange-500/15 text-orange-400 border-orange-500/30" },
  blocked: { text: "Blocked", cls: "bg-red-500/15 text-red-400 border-red-500/30" },
  expired: { text: "Expired", cls: "bg-slate-500/15 text-slate-400 border-slate-500/30" },
  tv: { text: "TV", cls: "bg-slate-500/15 text-slate-400 border-slate-500/30" },
  tv_pending: { text: "TV update asked", cls: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
  tv_blocked: { text: "TV update blocked", cls: "bg-orange-500/15 text-orange-400 border-orange-500/30" },
  not_found: { text: "Not found", cls: "bg-slate-500/15 text-slate-400 border-slate-500/30" },
  error: { text: "Error", cls: "bg-red-500/15 text-red-400 border-red-500/30" },
};

function api(path: string, init: RequestInit = {}) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const token = getAuthToken();
  return fetch(`${base}/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}

const TABS = [
  { id: "find", label: "Find code", icon: Search },
  { id: "forwarding", label: "Forwarding status", icon: Activity },
  { id: "add", label: "Add Gmail", icon: MailPlus },
  { id: "customers", label: "Customer access", icon: Users },
  { id: "tv", label: "TV Household", icon: Tv },
  { id: "mailbox", label: "Master mailbox", icon: Inbox },
  { id: "logs", label: "Request log", icon: ScrollText },
] as const;
type TabId = (typeof TABS)[number]["id"];

function TabBar({ tab, setTab }: { tab: TabId; setTab: (t: TabId) => void }) {
  const rowRef = useWheelScrollX<HTMLDivElement>();
  return (
    <div className="sticky top-0 z-20 -mx-4 sm:mx-0 px-4 sm:px-0 py-2 bg-background/85 backdrop-blur border-b border-slate-800 sm:border-0 sm:bg-transparent sm:backdrop-blur-0">
      <div ref={rowRef} className="flex gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible rounded-xl sm:border sm:border-slate-800 sm:bg-slate-900/60 sm:p-1 no-scrollbar">
        {TABS.map(t => {
          const Icon = t.icon;
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                active ? "bg-indigo-600 text-white shadow" : "text-muted-foreground hover:text-foreground hover:bg-slate-800/70"
              }`}
            >
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function HouseholdCodeSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [s, setS] = useState<Settings | null>(null);
  const [blockedText, setBlockedText] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; netflixMailsLast24h?: number; error?: string } | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [stats, setStats] = useState<{ last24h: number; last24hSuccess: number } | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [tab, setTabState] = useState<TabId>(() => {
    const h = (typeof window !== "undefined" ? window.location.hash.slice(1) : "") as TabId;
    return TABS.some(t => t.id === h) ? h : "find";
  });
  const setTab = (t: TabId) => {
    setTabState(t);
    try { history.replaceState(null, "", `#${t}`); } catch { /* ignore */ }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const r = await api("/admin/household-code/logs?limit=150");
      if (r.ok) {
        const d = await r.json();
        setLogs(d.logs || []);
        setStats(d.stats || null);
      }
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    api("/admin/household-code/settings").then(async r => {
      if (!r.ok) return;
      const d: Settings = await r.json();
      setS(d);
      if (!d.mailboxConfigured && !window.location.hash) setTabState("mailbox");
      setBlockedText((d.blockedPhones || []).join("\n"));
    });
    loadLogs();
  }, [loadLogs]);

  async function save(patch: Partial<Settings> = {}) {
    if (!s) return;
    setSaving(true);
    const body = {
      ...s,
      ...patch,
      blockedPhones: blockedText.split(/[\s,]+/).map(x => x.trim()).filter(Boolean),
    };
    try {
      const r = await api("/admin/household-code/settings", { method: "PUT", body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Save failed");
      setS(d);
      setBlockedText((d.blockedPhones || []).join("\n"));
      toast({ title: "Saved" });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const r = await api("/admin/household-code/test", { method: "POST" });
      setTestResult(await r.json());
    } catch {
      setTestResult({ ok: false, error: "Network error" });
    } finally {
      setTesting(false);
    }
  }

  const staffAllowed = user?.role === "employee" && Boolean((user as any)?.sellerIsSuperAdmin) && canView(user, "netflix_code");
  if (!user?.isSuperAdmin && !staffAllowed) {
    return (
      <Layout>
        <div className="p-8 text-muted-foreground">Only the main admin can open this page.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 pb-24">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <KeyRound className="text-indigo-400" /> Netflix Code
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Find Netflix codes and household links for any account yourself, and later let customers get them from the portal. Runs on your server, no AI, no extra cost.
          </p>
        </div>

        <TabBar tab={tab} setTab={setTab} />

        {tab === "find" && <CodeFinder mailboxReady={Boolean(s?.mailboxConfigured)} />}
        {tab === "forwarding" && <ForwardingStatus mailboxReady={Boolean(s?.mailboxConfigured)} masters={s?.masters || []} />}
        {tab === "add" && <AddAccount masters={(s?.masters || []).filter(m => m.enabled)} />}
        {tab === "tv" && (s ? <TvHouseholdTab s={s} setS={setS} save={save} saving={saving} /> : <Loader2 className="animate-spin text-indigo-400" />)}

        {(tab === "customers" || tab === "mailbox") && (!s ? (
          <Loader2 className="animate-spin text-indigo-400" />
        ) : (
          <>
            {tab === "customers" && (<>
            {/* Status */}
            <Card className="border-slate-800">
              <CardHeader><CardTitle className="text-base">Status</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">Code button for customers (portal)</p>
                    <p className="text-sm text-muted-foreground">
                      {s.enabled && s.mailboxConfigured
                        ? "ON. Customers can get codes from the portal."
                        : "OFF. Customers see \"coming soon, message us on WhatsApp\"."}
                    </p>
                  </div>
                  <Switch
                    checked={s.enabled}
                    disabled={saving || (!s.mailboxConfigured && !s.enabled)}
                    onCheckedChange={v => save({ enabled: v })}
                  />
                </div>

                <div className="rounded-lg border border-slate-800 p-3 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {s.mailboxConfigured
                      ? <><CheckCircle2 size={16} className="text-emerald-400" /> Mailbox: <span className="font-mono">{s.mailboxUser}</span></>
                      : <><AlertTriangle size={16} className="text-amber-400" /> Master mailbox not set. Set it in "Master mailbox" below.</>}
                  </div>
                  <Button size="sm" variant="outline" onClick={test} disabled={testing || !s.mailboxConfigured} className="gap-1.5">
                    {testing ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />} Test mailbox
                  </Button>
                </div>
                {testResult && (
                  <p className={`text-sm ${testResult.ok ? "text-emerald-400" : "text-red-400"}`}>
                    {testResult.ok
                      ? `Connected. ${testResult.netflixMailsLast24h} Netflix mail(s) in the last 24 hours.`
                      : `Failed: ${testResult.error}`}
                  </p>
                )}
              </CardContent>
            </Card>

            </>)}

            {tab === "mailbox" && <MasterMailbox s={s} onChange={d => setS(prev => prev ? { ...prev, ...d } : prev)} />}

            {tab === "customers" && (
            <Card className="border-slate-800">
              <CardHeader><CardTitle className="text-base">Rules</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Always on: only active (not expired, not cancelled) subscriptions, and only mail sent to that customer's own Netflix account.
                </p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <NumberField label="Max codes per hour (per customer)" value={s.maxPerHour} onChange={v => setS({ ...s, maxPerHour: v })} />
                  <NumberField label="Max codes per day (per customer)" value={s.maxPerDay} onChange={v => setS({ ...s, maxPerDay: v })} />
                  <NumberField label="Only mails from the last (minutes)" value={s.lookbackMinutes} onChange={v => setS({ ...s, lookbackMinutes: v })} />
                </div>
                <div className="rounded-lg border border-slate-800 px-3 py-2 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">TV customers</p>
                  TV customers now get sign-in codes and temporary access codes (Watch temporarily / I'm travelling) like everyone else.
                  Only the TV "Update Household" mail is not given out automatically: those customers are told to message you.
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">Give household links to customers</p>
                    <p className="text-sm text-muted-foreground">
                      Off (recommended until tested): customers choosing "Household" are told to message you on WhatsApp, and you open the link from the "Find code" tab.
                      On: the customer gets the Netflix button link (Yes, this was me / Get code) directly. First open one link in an incognito window and check it does not open Account settings.
                    </p>
                  </div>
                  <Switch checked={s.shareHouseholdLinks} onCheckedChange={v => setS({ ...s, shareHouseholdLinks: v })} />
                </div>
                <div>
                  <p className="font-medium flex items-center gap-2"><ShieldOff size={15} /> Blocked numbers</p>
                  <p className="text-sm text-muted-foreground mb-2">One phone number per line. These customers cannot get codes from the portal.</p>
                  <Textarea rows={4} value={blockedText} onChange={e => setBlockedText(e.target.value)} placeholder="01XXXXXXXXX" className="font-mono" />
                </div>
                <Button onClick={() => save()} disabled={saving} className="gap-1.5">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save rules
                </Button>
              </CardContent>
            </Card>
            )}
          </>
        ))}

        {/* Log */}
        {tab === "logs" && (
        <Card className="border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Code requests {stats && <span className="text-muted-foreground font-normal text-sm">· last 24h: {stats.last24h} ({stats.last24hSuccess} sent)</span>}
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={loadLogs} disabled={logsLoading}>
              <RefreshCw size={14} className={logsLoading ? "animate-spin" : ""} />
            </Button>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {logs.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No requests yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Code</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map(l => {
                    const r = RESULT_LABEL[l.result] || { text: l.result, cls: "" };
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap text-xs">{format(new Date(l.createdAt), "d MMM, h:mm a")}</TableCell>
                        <TableCell>
                          <div className="text-sm">{l.customerName || "—"}</div>
                          <div className="text-xs text-muted-foreground font-mono">{l.phone}</div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-mono">{l.accountEmail || "—"}</div>
                          <div className="text-xs text-muted-foreground">{[l.kind === "household" ? "Household" : "Sign-in", l.product, l.profileName].filter(Boolean).join(" · ")}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={r.cls} title={l.detail}>{r.text}</Badge>
                        </TableCell>
                        <TableCell className="font-mono">{l.code || ""}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        )}
      </div>
    </Layout>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Input type="number" min={1} value={value} onChange={e => onChange(Number(e.target.value))} className="mt-1" />
    </label>
  );
}

// ---------------------------------------------------------------------------
// Admin code finder: search by Netflix Gmail, phone or name, then fetch the
// latest Netflix mails for those accounts with code + original button links.
// ---------------------------------------------------------------------------

interface Match { customerName: string; phone: string; product: string; profileName: string; gmail: string; expiryDate: string; isCancelled: boolean }
interface Mail { uid: number; receivedAt: string; account: string; subject: string; kind: string; code: string | null; links: { label: string; url: string }[]; master?: string; masterId?: string }

const KIND_LABEL: Record<string, string> = {
  sign_in_code: "Sign-in code",
  temporary_access: "Temporary access code (Watch temporarily / Travelling)",
  household: "Update Household",
  password_reset: "Password reset",
  other: "Other",
};

function CopyBtn({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      className="gap-1.5"
      onClick={() => { navigator.clipboard?.writeText(value).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1500); }}
    >
      {done ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />} {label}
    </Button>
  );
}

// Temporary access mail: the 4-digit code is on the page behind "Get Code".
// The server opens that page and reads the code (if Netflix shows it).
function ReadPageCode({ url }: { url: string }) {
  const [state, setState] = useState<{ loading: boolean; code?: string | null; error?: string }>({ loading: false });
  async function read() {
    setState({ loading: true });
    try {
      const r = await api(`/admin/household-code/read-get-code`, { method: "POST", body: JSON.stringify({ url }) });
      const d = await r.json();
      setState({ loading: false, code: d.code || null, error: d.code ? undefined : d.error || "Code not found" });
    } catch (e: any) {
      setState({ loading: false, code: null, error: e.message });
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      {state.code ? (
        <>
          <span className="text-3xl font-black font-mono tracking-[0.2em] text-emerald-400">{state.code}</span>
          <CopyBtn value={state.code} label="Copy code" />
          <CopyBtn value={`আপনার Netflix টেম্পোরারি কোড: ${state.code}\nTV তে কোডটি দিন। ১৫ মিনিটের মধ্যে ব্যবহার করুন।`} label="Copy WhatsApp reply" />
        </>
      ) : (
        <Button size="sm" variant="outline" className="gap-1.5" disabled={state.loading} onClick={read}>
          {state.loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Read code from Get Code page
        </Button>
      )}
      {state.error && <span className="text-xs text-amber-400">Server could not read it ({state.error}). Open the Get Code link below instead.</span>}
    </div>
  );
}

function CodeFinder({ mailboxReady }: { mailboxReady: boolean }) {
  const [q, setQ] = useState("");
  const [hours, setHours] = useState(1);
  const [type, setType] = useState<"all" | "sign_in" | "household">("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [mails, setMails] = useState<Mail[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function run() {
    setLoading(true);
    setError("");
    setNote("");
    try {
      const r = await api(`/admin/household-code/mails?q=${encodeURIComponent(q.trim())}&hours=${hours}&type=${type}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Search failed");
      setMatches(d.matches || []);
      setMails(d.mails || []);
      if (d.note) setNote(d.note);
    } catch (e: any) {
      setError(e.message);
      setMails(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="border-indigo-500/30">
      <CardHeader><CardTitle className="text-base flex items-center gap-2"><Search size={16} /> Find code / household link</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <form className="flex flex-col sm:flex-row gap-2" onSubmit={e => { e.preventDefault(); run(); }}>
          <Input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Netflix Gmail, customer phone or name (empty = all accounts)"
            className="flex-1"
          />
          <select
            value={hours}
            onChange={e => setHours(Number(e.target.value))}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value={1}>Last 1 hour</option>
            <option value={6}>Last 6 hours</option>
            <option value={24}>Last 24 hours</option>
            <option value={72}>Last 3 days</option>
          </select>
          <Button type="submit" disabled={loading || !mailboxReady} className="gap-1.5">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Fetch
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {([["all", "All mails"], ["sign_in", "🔑 Sign-in code"], ["household", "🏠 Household"]] as const).map(([v, label]) => (
            <Button key={v} type="button" size="sm" variant={type === v ? "default" : "outline"} onClick={() => setType(v)}>
              {label}
            </Button>
          ))}
        </div>
        {!mailboxReady && <p className="text-sm text-amber-400">Set up the mailbox first (see Status below).</p>}
        {error && <p className="text-sm text-red-400">{error}</p>}
        {note && <p className="text-sm text-muted-foreground">{note}</p>}

        {matches.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {(showAll ? matches : matches.slice(0, 3)).map((m, i) => (
              <div key={i} className="rounded-lg border border-slate-800 px-3 py-2 text-xs">
                <span className="font-medium text-sm">{m.customerName}</span>
                {m.expiryDate && new Date(m.expiryDate).getTime() < Date.now() && (
                  <span className="ml-1 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-400">expired</span>
                )}
                <span className="text-muted-foreground"> · {m.product}{m.profileName ? ` · ${m.profileName}` : ""}</span>
                <div className="font-mono text-muted-foreground">{m.gmail || "no account"} · {m.phone}</div>
              </div>
            ))}
            {matches.length > 3 && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAll(v => !v)}>
                {showAll ? "Show less" : `+${matches.length - 3} more customer(s)`}
              </Button>
            )}
          </div>
        )}

        {mails && mails.length === 0 && !note && (
          <p className="text-sm text-muted-foreground">No Netflix mail in this time range. Ask the customer to press "Send Email" on Netflix, wait 30 seconds, then Fetch again.</p>
        )}

        {mails && mails.length > 0 && (
          <div className="space-y-3">
            {mails.map(m => (
              <div key={`${m.masterId || ""}-${m.uid}`} className="rounded-xl border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm truncate">{m.account || "unknown account"}</p>
                    <p className="text-xs text-muted-foreground truncate">{m.subject}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">{KIND_LABEL[m.kind] || m.kind}</Badge>
                    {m.master && <Badge variant="outline" className="border-indigo-500/40 text-indigo-300">{m.master}</Badge>}
                    {formatDistanceToNow(new Date(m.receivedAt), { addSuffix: true })}
                  </div>
                </div>
                {m.code && (
                  <div className="flex items-center gap-3">
                    <span className="text-3xl font-black font-mono tracking-[0.2em] text-emerald-400">{m.code}</span>
                    <CopyBtn value={m.code} label="Copy code" />
                    <CopyBtn value={`আপনার Netflix কোড: ${m.code}\nকয়েক মিনিটের মধ্যে ব্যবহার করুন।`} label="Copy WhatsApp reply" />
                  </div>
                )}
                {m.kind === "temporary_access" && !m.code && m.links.some(l => /get\s*code/i.test(l.label)) && (
                  <ReadPageCode url={m.links.find(l => /get\s*code/i.test(l.label))!.url} />
                )}
                {m.links.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {m.links.map((l, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <Button size="sm" className="gap-1.5" onClick={() => window.open(l.url, "_blank", "noopener,noreferrer")}>
                          <ExternalLink size={14} /> {l.label}
                        </Button>
                        <CopyBtn value={l.url} />
                        <CopyBtn value={`এই লিংকে ক্লিক করে Netflix পেজে "${l.label}" কনফার্ম করুন, তারপর TV/ডিভাইসে ফিরে যান:\n${l.url}`} label="Copy WhatsApp reply" />
                      </div>
                    ))}
                  </div>
                )}
                {!m.code && m.links.length === 0 && (
                  <p className="text-xs text-muted-foreground">No code or button found in this mail.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Which Netflix accounts forward into the mailbox, and which do not yet.
// ---------------------------------------------------------------------------
const OTHER_REASON: Record<string, string> = {
  dead: "Marked Dead in Shop Manager, no active customer",
  inventory: "In Shop Manager, no active customer yet",
  master: "The master mailbox itself",
  unknown: "Not in your subscriptions or Shop Manager",
};

interface FwdRow { account: string; count: number; lastAt: string; inSubscriptions: boolean; customers: number; otherReason?: string; masterId?: string; master?: string; masters?: string[]; manualMasterId?: string }
interface MissingRow { gmail: string; customers: number; active: number; manualMasterId?: string }
interface MasterSum { id: string; label: string; user: string; accounts: number; mails: number; yourAccounts: number; error?: string }
const MASTER_SOFT_LIMIT = 60;

function MasterPicker({ account, value, masters, onSaved }: { account: string; value: string; masters: MasterInfo[]; onSaved: () => void }) {
  const [v, setV] = useState(value);
  if (masters.length < 2) return null;
  return (
    <select value={v} title="Which master this Gmail forwards to (auto = learned from mail)"
      onChange={async e => {
        const next = e.target.value;
        setV(next);
        await api("/admin/household-code/account-master", { method: "PUT", body: JSON.stringify({ account, masterId: next }) });
        onSaved();
      }}
      className="h-7 rounded-md border border-input bg-background px-1.5 text-xs max-w-[9rem]">
      <option value="">auto</option>
      {masters.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
    </select>
  );
}

function ForwardingStatus({ mailboxReady, masters }: { mailboxReady: boolean; masters: MasterInfo[] }) {
  const [masterFilter, setMasterFilter] = useState("");
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<{ totalMails: number; masters?: MasterSum[]; forwarding: FwdRow[]; missing: MissingRow[]; netflixAccountsTotal: number } | null>(null);
  const [tab, setTab] = useState<"forwarding" | "missing">("forwarding");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await api(`/admin/household-code/accounts?days=${days}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setData(d);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="border-slate-800">
      <CardHeader className="flex flex-row items-center justify-between gap-3 flex-wrap">
        <CardTitle className="text-base">Forwarding status</CardTitle>
        <div className="flex items-center gap-2">
          <select value={days} onChange={e => setDays(Number(e.target.value))}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <Button size="sm" onClick={load} disabled={loading || !mailboxReady} className="gap-1.5">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Check
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!data && !error && (
          <p className="text-sm text-muted-foreground">
            See which Netflix accounts send mail to the code mailbox, and which accounts from your subscriptions have not sent anything yet (forwarding probably not set up).
          </p>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        {data && (
          <>
            {data.masters && data.masters.length > 1 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {data.masters.map(m => {
                  const full = m.yourAccounts >= MASTER_SOFT_LIMIT;
                  const active = masterFilter === m.id;
                  return (
                    <button key={m.id} type="button" onClick={() => setMasterFilter(active ? "" : m.id)}
                      className={`text-left rounded-lg border p-3 transition-colors ${active ? "border-indigo-500 bg-indigo-500/10" : "border-slate-800 hover:border-slate-600"}`}>
                      <p className="text-sm font-medium">{m.label}</p>
                      <p className="text-xs font-mono text-muted-foreground truncate">{m.user}</p>
                      {m.error
                        ? <p className="text-xs text-red-400 mt-1">Login failed: {m.error}</p>
                        : <p className={`text-xs mt-1 ${full ? "text-amber-400" : "text-muted-foreground"}`}>{m.yourAccounts} of your Netflix Gmails · {m.mails} mails{full ? " · nearly full, add new Gmails to another master" : ""}</p>}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-slate-800 p-3">
                <p className="text-2xl font-bold text-emerald-400">{data.forwarding.filter(f => f.inSubscriptions).length}</p>
                <p className="text-xs text-muted-foreground">Your accounts forwarding</p>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <p className="text-2xl font-bold text-amber-400">{data.missing.length}</p>
                <p className="text-xs text-muted-foreground">No mail yet</p>
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                <p className="text-2xl font-bold">{data.totalMails}</p>
                <p className="text-xs text-muted-foreground">Netflix mails</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant={tab === "forwarding" ? "default" : "outline"} onClick={() => setTab("forwarding")}>
                Forwarding ({data.forwarding.filter(f => f.inSubscriptions).length}{data.forwarding.some(f => !f.inSubscriptions) ? ` + ${data.forwarding.filter(f => !f.inSubscriptions).length} without customers` : ""})
              </Button>
              <Button size="sm" variant={tab === "missing" ? "default" : "outline"} onClick={() => setTab("missing")}>
                No mail yet ({data.missing.length})
              </Button>
            </div>
            <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800 divide-y divide-slate-800">
              {tab === "forwarding" && [...data.forwarding].filter(f => !masterFilter || f.masterId === masterFilter).sort((a, b) => Number(b.inSubscriptions) - Number(a.inSubscriptions)).map(f => (
                <div key={f.account} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-mono truncate">{f.account}</p>
                    <p className="text-xs text-muted-foreground">
                      {f.inSubscriptions ? `${f.customers} active customer(s)` : OTHER_REASON[f.otherReason || "unknown"] || OTHER_REASON.unknown}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground whitespace-nowrap flex items-center gap-3">
                    {masters.length > 1 && (
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-indigo-300">{(f.masters || [f.master]).filter(Boolean).join(" + ")}</span>
                        {f.inSubscriptions && <MasterPicker account={f.account} value={f.manualMasterId || ""} masters={masters} onSaved={() => {}} />}
                      </div>
                    )}
                    <div>
                    <p>{f.count} mail(s)</p>
                    {f.lastAt && <p>last {formatDistanceToNow(new Date(f.lastAt), { addSuffix: true })}</p>}
                    </div>
                  </div>
                </div>
              ))}
              {tab === "missing" && data.missing.map(m => (
                <div key={m.gmail} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
                  <p className="font-mono truncate">{m.gmail}</p>
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-muted-foreground whitespace-nowrap">{m.active} active / {m.customers} customer(s)</p>
                    <MasterPicker account={m.gmail} value={m.manualMasterId || ""} masters={masters} onSaved={() => {}} />
                  </div>
                </div>
              ))}
              {tab === "missing" && data.missing.length === 0 && <p className="p-3 text-sm text-emerald-400">Every Netflix account has sent mail. 🎉</p>}
              {tab === "forwarding" && data.forwarding.length === 0 && <p className="p-3 text-sm text-muted-foreground">No Netflix mail in this period.</p>}
            </div>
            <p className="text-xs text-muted-foreground">
              "No mail yet" means no Netflix mail arrived from that account in this period. Usually forwarding is not set up, or Netflix simply sent nothing.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Add a Netflix Gmail: guided forwarding setup. Gmail does not let an outside
// app turn on forwarding for a normal Gmail account, so the admin does two
// short steps inside that Gmail; the confirmation code is read here.
// ---------------------------------------------------------------------------
interface Confirmation { from: string; code: string; link: string; receivedAt: string }

function gmailLink(account: string, hash: string) {
  const a = account.trim();
  return `https://mail.google.com/mail/${a ? `?authuser=${encodeURIComponent(a)}` : "u/0/"}#${hash}`;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="h-6 w-6 shrink-0 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold flex items-center justify-center">{n}</div>
      <div className="space-y-2 min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <div className="text-sm text-muted-foreground space-y-2">{children}</div>
      </div>
    </div>
  );
}

function AddAccount({ masters }: { masters: MasterInfo[] }) {
  const [masterId, setMasterId] = useState("");
  const chosen = masters.find(m => m.id === masterId) || masters[0];
  const master = chosen?.user || "";
  const [account, setAccount] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [list, setList] = useState<Confirmation[] | null>(null);

  async function check() {
    setLoading(true);
    setError("");
    try {
      const r = await api(`/admin/household-code/forward-confirmations?days=7${chosen ? `&master=${chosen.id}` : ""}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setList(d.confirmations || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const want = account.trim().toLowerCase();
  const shown = list ? (want ? list.filter(c => c.from === want) : list) : null;

  return (
    <Card className="border-slate-800">
      <CardHeader><CardTitle className="text-base">Add a Netflix Gmail (forwarding)</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {!master ? (
          <p className="text-sm text-amber-400">Set the master mailbox first (below).</p>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input placeholder="Netflix Gmail to add, e.g. account@gmail.com" value={account} onChange={e => setAccount(e.target.value)} />
              {masters.length > 1 && (
                <select value={chosen?.id} onChange={e => { setMasterId(e.target.value); setList(null); }}
                        className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:w-72" title="Master mailbox to forward into">
                  {masters.map(m => <option key={m.id} value={m.id}>{m.label} · {m.user}</option>)}
                </select>
              )}
            </div>
            {masters.length > 1 && <p className="text-xs text-muted-foreground">Forwarding into <b>{chosen?.label}</b> ({master}). Pick the master with the fewest accounts in Forwarding status.</p>}
            <p className="text-xs text-muted-foreground">
              Gmail does not allow any app to switch on forwarding for a normal Gmail account, so two short steps happen inside that Gmail. The buttons open the exact page for the account you typed (it must be signed in in this browser). Only Netflix mail is forwarded.
            </p>

            <Step n={1} title="Add the master mailbox as a forwarding address">
              <p>Open forwarding settings → "Add a forwarding address" → paste the address → Next → Proceed.</p>
              <div className="flex flex-wrap gap-2">
                <CopyBtn value={master} label={master} />
                <Button size="sm" variant="outline" className="gap-1.5" asChild>
                  <a href={gmailLink(account, "settings/fwdandpop")} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open forwarding settings</a>
                </Button>
              </div>
            </Step>

            <Step n={2} title="Confirm it here">
              <p>Google sends a confirmation to the master mailbox. Press Check, then press Confirm (or type the code into "Verify" in that Gmail).</p>
              <Button size="sm" onClick={check} disabled={loading} className="gap-1.5">
                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Check confirmation
              </Button>
              {error && <p className="text-red-400">{error}</p>}
              {shown && shown.length === 0 && (
                <p>Nothing yet{want ? ` for ${want}` : ""}. Wait 30 seconds after step 1 and check again.</p>
              )}
              {shown && shown.map(c => (
                <div key={c.from} className="rounded-lg border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-foreground truncate">{c.from}</p>
                    <p className="text-xs">{formatDistanceToNow(new Date(c.receivedAt), { addSuffix: true })}{c.code ? ` · code ${c.code}` : ""}</p>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {c.code && <CopyBtn value={c.code} label="Copy code" />}
                    {c.link && (
                      <Button size="sm" className="gap-1.5" asChild>
                        <a href={c.link} target="_blank" rel="noreferrer"><CheckCircle2 size={14} /> Confirm</a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </Step>

            <Step n={3} title="Forward only Netflix mail (filter)">
              <p>
                Leave "Forward a copy of incoming mail" OFF. Instead open the filter page → it is pre-filled with from: netflix.com → "Create filter" → tick "Forward it to" → pick the master mailbox → "Create filter".
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" className="gap-1.5" asChild>
                  <a href={gmailLink(account, "create-filter/from=netflix.com")} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open filter page</a>
                </Button>
                <CopyBtn value="netflix.com" label="Copy: netflix.com" />
              </div>
            </Step>

            <Step n={4} title="Done. Check it">
              <p>The account shows in "Forwarding status" after its next Netflix mail. To test now, press "Send Email" on the Netflix sign-in page for that account, then use the Find code tab.</p>
            </Step>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Master mailbox: the one Gmail all Netflix accounts forward into.
// ---------------------------------------------------------------------------
function Guide({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="rounded-lg border border-slate-800 px-3 py-2 text-sm group">
      <summary className="cursor-pointer font-medium select-none">{title}</summary>
      <div className="mt-2 space-y-1.5 text-muted-foreground">{children}</div>
    </details>
  );
}

function MasterMailbox({ s, onChange }: { s: Settings; onChange: (d: Partial<Settings>) => void }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(!s.mailboxConfigured);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function saveMailbox() {
    setBusy(true);
    setError("");
    try {
      const r = await api("/admin/household-code/mailbox", { method: "PUT", body: JSON.stringify({ user, appPassword: pass }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      onChange(d);
      setPass("");
      setEditing(false);
      toast({ title: "Master mailbox saved", description: `Connected. ${d.netflixMailsLast24h ?? 0} Netflix mail(s) in the last 24 hours.` });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeSaved() {
    setBusy(true);
    try {
      const r = await api("/admin/household-code/mailbox", { method: "DELETE" });
      const d = await r.json();
      onChange(d);
      toast({ title: d.mailboxConfigured ? "Removed. Using the Render setting now." : "Removed" });
      if (!d.mailboxConfigured) setEditing(true);
    } finally {
      setBusy(false);
    }
  }

  const primary = (s.masters || []).find(m => m.id === "primary");
  return (
    <div className="space-y-6">
    <NewMasterGuide />
    <Card className="border-slate-800">
      <CardHeader><CardTitle className="text-base">{primary?.label || "Master 1"} <span className="text-muted-foreground font-normal text-sm">(main mailbox)</span></CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {s.mailboxConfigured && (
          <div className="rounded-lg border border-slate-800 p-3 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-mono">{s.mailboxUser}</p>
              <p className="text-xs text-muted-foreground">
                {s.mailboxSource === "portal" ? "Saved here in the portal" : "Set in Render → Environment"}
              </p>
            </div>
            <div className="flex gap-2">
              {!editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Change</Button>}
              {s.mailboxSource === "portal" && (
                <Button size="sm" variant="ghost" onClick={removeSaved} disabled={busy}>Remove</Button>
              )}
            </div>
          </div>
        )}

        {editing && (
          <div className="space-y-3 rounded-lg border border-indigo-500/30 p-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Gmail address</label>
                <Input value={user} onChange={e => setUser(e.target.value)} placeholder="newmaster@gmail.com" autoComplete="off" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">App password (16 letters)</label>
                <Input type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="abcd efgh ijkl mnop" autoComplete="new-password" />
              </div>
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <div className="flex gap-2">
              <Button size="sm" onClick={saveMailbox} disabled={busy || !user || !pass} className="gap-1.5">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />} Test & save
              </Button>
              {s.mailboxConfigured && <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setError(""); }}>Cancel</Button>}
            </div>
            <p className="text-xs text-muted-foreground">The login is tested first. Nothing is saved if Gmail refuses it. The password is stored encrypted and never shown again.</p>
          </div>
        )}

        <div className="space-y-2">
          <Guide title="How to get an app password">
            <p>1. Sign in to the master Gmail in a browser.</p>
            <p>2. Turn on 2-Step Verification: <a className="text-indigo-400 underline" href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noreferrer">myaccount.google.com → 2-Step Verification</a>.</p>
            <p>3. Open <a className="text-indigo-400 underline" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">myaccount.google.com/apppasswords</a>, type a name such as "Subspot", press Create.</p>
            <p>4. Copy the 16 letters and paste them above. Google shows them only once.</p>
            <p>If you change the Gmail password later, Google cancels app passwords. Make a new one and save it here again.</p>
          </Guide>
          <Guide title="Set it in Render instead (optional)">
            <p>1. Render dashboard → your API service → Environment.</p>
            <p>2. Add <code>CODE_MAILBOX_USER</code> = the Gmail address, and <code>CODE_MAILBOX_APP_PASSWORD</code> = the 16 letters.</p>
            <p>3. Save Changes. Render redeploys in 1 to 2 minutes.</p>
            <p>If a mailbox is also saved here in the portal, the portal one is used. Press Remove above to go back to the Render one.</p>
          </Guide>
          <Guide title="Switching to a new master mailbox">
            <p>1. Make the app password for the new Gmail and press "Test & save" above.</p>
            <p>2. Every Netflix Gmail must now forward to the new address. In each one, add the new address (Add a Netflix Gmail, step 1 to 3) and change its netflix.com filter to forward to the new address.</p>
            <p>3. Old mails stay in the old mailbox. Codes are only found for mails that arrive after forwarding points to the new one.</p>
            <p>4. Use "Forwarding status" to see which accounts are already sending to the new mailbox.</p>
          </Guide>
        </div>
      </CardContent>
    </Card>
    <ExtraMasters s={s} onChange={onChange} />
    </div>
  );
}

// The 6 steps for every new master mailbox, always visible here.
function NewMasterGuide() {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("new_master_guide") !== "closed"; } catch { return true; } });
  const toggle = () => { const n = !open; setOpen(n); try { localStorage.setItem("new_master_guide", n ? "open" : "closed"); } catch { /* ignore */ } };
  const link = (href: string, text: string) => <a className="text-indigo-400 underline" href={href} target="_blank" rel="noreferrer">{text}</a>;
  return (
    <Card className="border-indigo-500/30">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base flex items-center gap-2"><MailPlus size={16} /> Adding a new master mailbox: 6 steps</CardTitle>
        <Button size="sm" variant="ghost" onClick={toggle}>{open ? "Hide" : "Show"}</Button>
      </CardHeader>
      {open && (
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            One master can hold all your Netflix Gmails. More masters spread the risk: if Google locks one, only its Gmails stop getting codes. Keep about 40 to 60 Netflix Gmails per master. Costs nothing.
          </p>
          <Step n={1} title="Make a new Gmail just for codes">
            <p>{link("https://accounts.google.com/signup", "Create a Google account")}. Use it for nothing else, and do not share the password.</p>
          </Step>
          <Step n={2} title="Turn on 2-Step Verification">
            <p>Signed in as the new Gmail: {link("https://myaccount.google.com/signinoptions/twosv", "myaccount.google.com → 2-Step Verification")} → Turn on.</p>
          </Step>
          <Step n={3} title="Make an app password">
            <p>{link("https://myaccount.google.com/apppasswords", "myaccount.google.com/apppasswords")} → name it "Subspot" → Create → copy the 16 letters (shown only once).</p>
          </Step>
          <Step n={4} title="Add it below and press Test & add">
            <p>Under "More master mailboxes", enter a name (e.g. Master 2), the Gmail and the app password. It is tested before saving.</p>
          </Step>
          <Step n={5} title="Point Netflix Gmails at it">
            <p>Open the <b>Add Gmail</b> tab, pick this master, and follow its steps for each Netflix Gmail: add the forwarding address, then Confirm (the code shows right there).</p>
          </Step>
          <Step n={6} title="Forward only Netflix mail, and stop the old forwarding">
            <p>In each Netflix Gmail make the from:netflix.com filter forward to the new master (Add Gmail step 3). If the Gmail used to forward to another master, edit or delete that old filter. Then check <b>Forwarding status</b>: the Gmail shows under the new master after its next Netflix mail.</p>
          </Step>
        </CardContent>
      )}
    </Card>
  );
}

function ExtraMasters({ s, onChange }: { s: Settings; onChange: (d: Partial<Settings>) => void }) {
  const { toast } = useToast();
  const extras = (s.masters || []).filter(m => m.source === "extra");
  const [label, setLabel] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [tests, setTests] = useState<Record<string, string>>({});
  const [newPass, setNewPass] = useState<Record<string, string>>({});

  async function call(path: string, init: RequestInit, key: string, okMsg?: string) {
    setBusy(key);
    setError("");
    try {
      const r = await api(path, init);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      onChange(d);
      if (okMsg) toast({ title: okMsg });
      return d;
    } catch (e: any) {
      setError(e.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  async function add() {
    const d = await call("/admin/household-code/masters", { method: "POST", body: JSON.stringify({ label, user, appPassword: pass }) }, "add", "Master mailbox added");
    if (d) { setLabel(""); setUser(""); setPass(""); }
  }

  async function test(id: string) {
    setTests(t => ({ ...t, [id]: "…" }));
    const r = await api("/admin/household-code/test", { method: "POST", body: JSON.stringify({ masterId: id }) });
    const d = await r.json();
    setTests(t => ({ ...t, [id]: d.ok ? `Connected · ${d.netflixMailsLast24h ?? 0} Netflix mail(s) in 24h` : `Failed: ${d.error}` }));
  }

  return (
    <Card className="border-slate-800">
      <CardHeader><CardTitle className="text-base">More master mailboxes</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {!s.mailboxConfigured && <p className="text-sm text-amber-400">Set the main mailbox first (above).</p>}
        {extras.length === 0 && s.mailboxConfigured && <p className="text-sm text-muted-foreground">None yet. Follow the 6 steps above, then add it here.</p>}
        {extras.map(m => (
          <div key={m.id} className="rounded-lg border border-slate-800 p-3 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-sm">{m.label} {!m.enabled && <Badge variant="outline" className="ml-1 text-muted-foreground">off</Badge>}</p>
                <p className="font-mono text-xs text-muted-foreground truncate">{m.user}</p>
                {tests[m.id] && <p className={`text-xs mt-1 ${tests[m.id].startsWith("Failed") ? "text-red-400" : "text-emerald-400"}`}>{tests[m.id]}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Switch checked={m.enabled} disabled={Boolean(busy)}
                  onCheckedChange={v => call(`/admin/household-code/masters/${m.id}`, { method: "PATCH", body: JSON.stringify({ enabled: v }) }, m.id, v ? "Turned on" : "Turned off")} />
                <Button size="sm" variant="outline" onClick={() => test(m.id)} className="gap-1.5"><PlugZap size={14} /> Test</Button>
                <Button size="sm" variant="ghost" className="text-red-400" disabled={Boolean(busy)}
                  onClick={() => { if (window.confirm(`Remove ${m.user}? Codes for Gmails forwarding only to it will stop.`)) call(`/admin/household-code/masters/${m.id}`, { method: "DELETE" }, m.id, "Removed"); }}>
                  Remove
                </Button>
              </div>
            </div>
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Rename or new app password</summary>
              <div className="mt-2 flex flex-col sm:flex-row gap-2">
                <Input defaultValue={m.label} placeholder="Name" className="sm:w-40"
                  onBlur={e => { const v = e.target.value.trim(); if (v && v !== m.label) call(`/admin/household-code/masters/${m.id}`, { method: "PATCH", body: JSON.stringify({ label: v }) }, m.id, "Renamed"); }} />
                <Input type="password" placeholder="New app password" value={newPass[m.id] || ""} onChange={e => setNewPass(p => ({ ...p, [m.id]: e.target.value }))} autoComplete="new-password" />
                <Button size="sm" disabled={!newPass[m.id] || Boolean(busy)}
                  onClick={async () => { const d = await call(`/admin/household-code/masters/${m.id}`, { method: "PATCH", body: JSON.stringify({ appPassword: newPass[m.id] }) }, m.id, "App password updated"); if (d) setNewPass(p => ({ ...p, [m.id]: "" })); }}>
                  Save
                </Button>
              </div>
            </details>
          </div>
        ))}

        {s.mailboxConfigured && (
          <div className="space-y-3 rounded-lg border border-indigo-500/30 p-3">
            <p className="text-sm font-medium">Add a master mailbox</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <Input value={label} onChange={e => setLabel(e.target.value)} placeholder={`Name, e.g. Master ${(s.masters || []).length + 1}`} />
              <Input value={user} onChange={e => setUser(e.target.value)} placeholder="codes2@gmail.com" autoComplete="off" />
              <Input type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="App password (16 letters)" autoComplete="new-password" />
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <Button size="sm" onClick={add} disabled={busy === "add" || !user || !pass} className="gap-1.5">
              {busy === "add" ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />} Test & add
            </Button>
            <p className="text-xs text-muted-foreground">The login is tested first; nothing is saved if Gmail refuses it. Stored encrypted. Up to 6 masters.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// TV Update Household: only one TV per Netflix account can be in its
// household. Settings, requests waiting for approval, who updated when,
// and accounts where TV customers keep kicking each other out (loops).
// ---------------------------------------------------------------------------

interface TvWarning { kind: "limit" | "other_user"; text: string }
interface TvRow {
  id: string; accountEmail: string; product: string; phone: string; customerName: string; profileName: string;
  status: string; reason: string; source: string; linkUrl: string; linkLabel: string; createdAt: string; decidedAt: string; decidedBy: string;
  warnings?: TvWarning[];
  /** false = this customer has no TV on the account (Phone/PC): shown, not counted. */
  countsAsTv?: boolean;
}
interface TvLoop {
  accountEmail: string; product: string;
  users: { phone: string; customerName: string; profileName: string; updates: number; blocked: number; lastAt: string }[];
  suggestions: { loginEmail: string; usedSlots: number; totalSlots: number; tvUsers: number }[];
}

const TV_STATUS: Record<string, string> = {
  pending: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  done: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  rejected: "bg-red-500/15 text-red-400 border-red-500/30",
  blocked: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  expired: "bg-slate-500/15 text-slate-400 border-slate-500/30",
};

function TvHouseholdTab({ s, setS, save, saving }: { s: Settings; setS: (s: Settings) => void; save: (p?: Partial<Settings>) => Promise<void>; saving: boolean }) {
  const { toast } = useToast();
  const [data, setData] = useState<{ pending: TvRow[]; history: TvRow[]; loops: TvLoop[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [logPhone, setLogPhone] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api("/admin/household-code/tv-updates");
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load");
      setData(d);
    } catch (e: any) {
      toast({ title: "Could not load TV updates", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  // New requests show up without a refresh while the tab is open.
  useEffect(() => { const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);

  async function act(row: TvRow, action: "approve" | "done" | "reject") {
    if (action === "done" && row.linkUrl) window.open(row.linkUrl, "_blank", "noopener,noreferrer");
    setBusy(row.id + action);
    try {
      const r = await api(`/admin/household-code/tv-updates/${row.id}/${action}`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      toast({ title: action === "reject" ? "Rejected" : action === "done" ? "Marked as updated" : "Approved, customer gets the button" });
      load();
    } catch (e: any) {
      toast({ title: "Could not update", description: e.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  }

  async function logManual() {
    setBusy("log");
    try {
      const r = await api("/admin/household-code/tv-updates/log", { method: "POST", body: JSON.stringify({ phone: logPhone }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      toast({ title: `Logged for ${d.row.customerName || d.row.phone}`, description: d.warnings?.length ? d.warnings.map((w: TvWarning) => w.text).join(" ") : undefined });
      setLogPhone("");
      load();
    } catch (e: any) {
      toast({ title: "Could not log", description: e.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-slate-800">
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Tv size={16} /> TV Update Household from the portal</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Only for TV customers whose TV shows "Update Household" (no code). Codes for sign-in, Watch temporarily and I'm travelling are not affected.
            One Netflix account keeps only one TV in its household, so updating one TV kicks the other TV on that account out.
          </p>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Allow TV Update Household requests</p>
              <p className="text-sm text-muted-foreground">{s.tvUpdateEnabled ? "ON." : "OFF. TV customers are told to message you on WhatsApp."}</p>
            </div>
            <Switch checked={s.tvUpdateEnabled} disabled={saving} onCheckedChange={v => save({ tvUpdateEnabled: v })} />
          </div>
          <div>
            <p className="font-medium mb-2">Mode</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {([
                ["approval", "You approve each one (recommended)", "The customer's request waits here with any warnings. You approve, reject, or open the link yourself."],
                ["direct", "Customer updates directly", "The customer gets the Netflix button at once, unless a limit below blocks it."],
              ] as const).map(([v, title, text]) => (
                <button key={v} type="button" onClick={() => save({ tvUpdateMode: v })} disabled={saving}
                  className={`text-left rounded-lg border p-3 transition-colors ${s.tvUpdateMode === v ? "border-indigo-500 bg-indigo-500/10" : "border-slate-800 hover:border-slate-600"}`}>
                  <p className="font-medium text-sm">{title}</p>
                  <p className="text-xs text-muted-foreground mt-1">{text}</p>
                </button>
              ))}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <NumberField label="Max updates per account per day" value={s.tvUpdateMaxPerAccountPerDay} onChange={v => setS({ ...s, tvUpdateMaxPerAccountPerDay: v })} />
            <NumberField label="Block if another TV user updated in the last (days)" value={s.tvUpdateCooldownDays} onChange={v => setS({ ...s, tvUpdateCooldownDays: v })} />
            <NumberField label="Loop check window (days)" value={s.tvLoopDays} onChange={v => setS({ ...s, tvLoopDays: v })} />
            <NumberField label="Loop = different TV users on one account" value={s.tvLoopUsers} onChange={v => setS({ ...s, tvLoopUsers: v })} />
          </div>
          <p className="text-xs text-muted-foreground">In approval mode these rules show as warnings on the request. In direct mode they block the update, and the customer is told to use a temporary code and message you.</p>
          <Button onClick={() => save()} disabled={saving} className="gap-1.5">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save limits
          </Button>
        </CardContent>
      </Card>

      <Card className="border-sky-500/30">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Waiting for you {data && data.pending.length > 0 && <Badge className="ml-1">{data.pending.length}</Badge>}</CardTitle>
          <Button size="sm" variant="outline" onClick={load} disabled={loading} className="gap-1.5">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {data && data.pending.length === 0 && <p className="text-sm text-muted-foreground">No TV update requests right now. Requests expire after 30 minutes because Netflix links stop working.</p>}
          {data?.pending.map(r => (
            <div key={r.id} className="rounded-xl border border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{r.customerName || r.phone} {r.profileName && <span className="text-muted-foreground text-sm">· {r.profileName}</span>}</p>
                  <p className="text-xs text-muted-foreground font-mono">{r.accountEmail} · {r.phone}</p>
                </div>
                <span className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(r.createdAt), { addSuffix: true })}</span>
              </div>
              {(r.warnings || []).map((w, i) => (
                <p key={i} className="text-sm rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-300 px-3 py-2 flex gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {w.text}
                </p>
              ))}
              {!r.warnings?.length && <p className="text-sm text-emerald-400 flex items-center gap-1.5"><CheckCircle2 size={14} /> No other TV customer on this account updated recently.</p>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => act(r, "approve")} disabled={Boolean(busy)} className="gap-1.5">
                  <CheckCircle2 size={14} /> Approve (customer presses the button)
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(r, "done")} disabled={Boolean(busy) || !r.linkUrl} className="gap-1.5">
                  <ExternalLink size={14} /> Open link and update myself
                </Button>
                <Button size="sm" variant="ghost" onClick={() => act(r, "reject")} disabled={Boolean(busy)} className="gap-1.5 text-red-400">
                  <XCircle size={14} /> Reject
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {data && data.loops.length > 0 && (
        <Card className="border-red-500/40">
          <CardHeader><CardTitle className="text-base flex items-center gap-2 text-red-400"><AlertTriangle size={16} /> Loop: TV customers kicking each other out</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">These accounts had {s.tvLoopUsers}+ different TV customers updating household in the last {s.tvLoopDays} days. Move one of them to another account (Dashboard, Change category / Shift). Nothing is moved automatically.</p>
            {data.loops.map(l => (
              <div key={l.accountEmail} className="rounded-xl border border-slate-800 p-4 space-y-3">
                <p className="font-mono text-sm">{l.accountEmail} <span className="text-muted-foreground font-sans">· {l.product}</span></p>
                <div className="flex flex-wrap gap-2">
                  {l.users.map(u => (
                    <div key={u.phone} className="rounded-lg border border-slate-800 px-3 py-2 text-xs">
                      <span className="font-medium text-sm">{u.customerName || u.phone}</span>{u.profileName && <span className="text-muted-foreground"> · {u.profileName}</span>}
                      <div className="text-muted-foreground">{u.updates} update(s){u.blocked ? `, ${u.blocked} blocked` : ""} · last {formatDistanceToNow(new Date(u.lastAt), { addSuffix: true })}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="text-sm font-medium flex items-center gap-1.5"><ArrowRightLeft size={14} /> Suggested accounts to move one customer to</p>
                  {l.suggestions.length === 0 ? (
                    <p className="text-xs text-muted-foreground mt-1">No {l.product} account with a free slot found in Inventory.</p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {l.suggestions.map(x => (
                        <div key={x.loginEmail} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs">
                          <span className="font-mono">{x.loginEmail}</span>
                          <div className="text-muted-foreground">{x.tvUsers === 0 ? "no TV user" : `${x.tvUsers} TV user(s)`} · {x.usedSlots}/{x.totalSlots} slots used</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-800">
        <CardHeader><CardTitle className="text-base">Log an update you did yourself</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">Updated a TV household from WhatsApp? Log it here so the limits and loop warnings know. Only TV customers can be logged: Phone/PC household updates never log a TV out.</p>
          <form className="flex flex-col sm:flex-row gap-2" onSubmit={e => { e.preventDefault(); logManual(); }}>
            <Input value={logPhone} onChange={e => setLogPhone(e.target.value)} placeholder="Customer phone number" className="flex-1" />
            <Button type="submit" disabled={busy === "log" || logPhone.replace(/\D/g, "").length < 10} className="gap-1.5">
              {busy === "log" ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Log update
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-slate-800">
        <CardHeader><CardTitle className="text-base">Who updated when (last {s.tvLoopDays} days)</CardTitle></CardHeader>
        <CardContent>
          {!data || data.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.history.map(r => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-xs">{format(new Date(r.createdAt), "d MMM, h:mm a")}</TableCell>
                      <TableCell className="text-sm">{r.customerName || r.phone}<div className="text-xs text-muted-foreground">{r.phone}{r.profileName ? ` · ${r.profileName}` : ""}</div></TableCell>
                      <TableCell className="font-mono text-xs">{r.accountEmail}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={TV_STATUS[r.status] || ""}>{r.status}</Badge>
                        {r.countsAsTv === false && <div className="text-[10px] text-amber-300 mt-0.5" title="This customer has no TV profile on this account, so it does not count for TV limits or loop warnings.">Phone/PC · not counted</div>}
                        <div className="text-[10px] text-muted-foreground mt-0.5">{r.source === "admin" ? "logged by admin" : r.decidedBy && r.decidedBy !== "auto" ? `by ${r.decidedBy}` : r.decidedBy === "auto" ? "direct" : ""}</div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs">{r.reason && r.reason !== "direct" ? r.reason.replace(/(limit|other_user): /g, "") : ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
