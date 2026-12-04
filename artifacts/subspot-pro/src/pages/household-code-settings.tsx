import { useEffect, useState, useCallback } from "react";
import { format } from "date-fns";
import { KeyRound, Loader2, RefreshCw, PlugZap, Save, ShieldOff, CheckCircle2, AlertTriangle, Search, Copy, Check, ExternalLink } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Layout } from "@/components/layout";
import { useAuth, getAuthToken } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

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
  mailboxConfigured: boolean;
  mailboxUser: string;
}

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
      setBlockedText(d.blockedPhones.join("\n"));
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
      setBlockedText(d.blockedPhones.join("\n"));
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

  if (!user?.isSuperAdmin) {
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

        <CodeFinder mailboxReady={Boolean(s?.mailboxConfigured)} />
        <ForwardingStatus mailboxReady={Boolean(s?.mailboxConfigured)} />

        {!s ? (
          <Loader2 className="animate-spin text-indigo-400" />
        ) : (
          <>
            {/* Status + mailbox */}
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
                      : <><AlertTriangle size={16} className="text-amber-400" /> Mailbox not set. Add CODE_MAILBOX_USER and CODE_MAILBOX_APP_PASSWORD in Render → Environment.</>}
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

            {/* Rules */}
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
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">Allow TV devices</p>
                    <p className="text-sm text-muted-foreground">Off: customers whose device is TV must message you.</p>
                  </div>
                  <Switch checked={s.allowTv} onCheckedChange={v => setS({ ...s, allowTv: v })} />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">Give household links to customers</p>
                    <p className="text-sm text-muted-foreground">
                      Off (recommended until tested): customers choosing "Household" are told to message you on WhatsApp, and you open the link from "Find code" above.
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
          </>
        )}

        {/* Log */}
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
interface Mail { uid: number; receivedAt: string; account: string; subject: string; kind: string; code: string | null; links: { label: string; url: string }[] }

const KIND_LABEL: Record<string, string> = {
  sign_in_code: "Sign-in code",
  temporary_access: "Temporary access / travel",
  household: "Household",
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
              <div key={m.uid} className="rounded-xl border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm truncate">{m.account || "unknown account"}</p>
                    <p className="text-xs text-muted-foreground truncate">{m.subject}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">{KIND_LABEL[m.kind] || m.kind}</Badge>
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
interface FwdRow { account: string; count: number; lastAt: string; inSubscriptions: boolean; customers: number }
interface MissingRow { gmail: string; customers: number; active: number }

function ForwardingStatus({ mailboxReady }: { mailboxReady: boolean }) {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<{ totalMails: number; forwarding: FwdRow[]; missing: MissingRow[]; netflixAccountsTotal: number } | null>(null);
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
                Forwarding ({data.forwarding.filter(f => f.inSubscriptions).length}{data.forwarding.some(f => !f.inSubscriptions) ? ` + ${data.forwarding.filter(f => !f.inSubscriptions).length} other` : ""})
              </Button>
              <Button size="sm" variant={tab === "missing" ? "default" : "outline"} onClick={() => setTab("missing")}>
                No mail yet ({data.missing.length})
              </Button>
            </div>
            <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800 divide-y divide-slate-800">
              {tab === "forwarding" && [...data.forwarding].sort((a, b) => Number(b.inSubscriptions) - Number(a.inSubscriptions)).map(f => (
                <div key={f.account} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-mono truncate">{f.account}</p>
                    <p className="text-xs text-muted-foreground">
                      {f.inSubscriptions ? `${f.customers} active customer(s)` : "Other: not a Netflix account in your subscriptions"}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground whitespace-nowrap">
                    <p>{f.count} mail(s)</p>
                    {f.lastAt && <p>last {formatDistanceToNow(new Date(f.lastAt), { addSuffix: true })}</p>}
                  </div>
                </div>
              ))}
              {tab === "missing" && data.missing.map(m => (
                <div key={m.gmail} className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
                  <p className="font-mono truncate">{m.gmail}</p>
                  <p className="text-xs text-muted-foreground whitespace-nowrap">{m.active} active / {m.customers} customer(s)</p>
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
