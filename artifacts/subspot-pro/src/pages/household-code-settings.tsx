import { useEffect, useState, useCallback } from "react";
import { format } from "date-fns";
import { KeyRound, Loader2, RefreshCw, PlugZap, Save, ShieldOff, CheckCircle2, AlertTriangle } from "lucide-react";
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
  result: string;
  code: string;
  detail: string;
}

const RESULT_LABEL: Record<string, { text: string; cls: string }> = {
  success: { text: "Code sent", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  no_mail: { text: "No mail", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  no_code: { text: "Mail, no code", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  link_only: { text: "Link only", cls: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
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
            Customers get their Netflix sign-in / household code from the portal. Runs on your server, no AI, no extra cost.
          </p>
        </div>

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
                    <p className="font-medium">Code button for customers</p>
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
                          <div className="text-xs text-muted-foreground">{[l.product, l.profileName].filter(Boolean).join(" · ")}</div>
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
