import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import {
  Loader2, Save, Plus, Trash2, Copy, Megaphone, UserPlus, BellRing, Gift, Layers, Ticket, Check, X,
  CalendarPlus, StickyNote, Users, Wallet, BarChart3,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAuthToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/contexts/currency-context";

async function api(path: string, opts?: RequestInit) {
  const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAuthToken()}`, ...(opts?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

interface Plan { id: string; name: string; tagline: string; price: number; days: number; features: string[]; badge: string; visible: boolean; maxEmployees: number; maxCustomers: number }
interface Invite { code: string; note: string; maxUses: number; usedCount: number }
interface Announcement { id: string; title: string; message: string; level: string; active: boolean; endsAt: string | null; createdAt: string }
interface Platform {
  plans: Plan[];
  trialLimits: { maxEmployees: number; maxCustomers: number };
  registration: { open: boolean; requireApproval: boolean; trialDays: number; inviteOnly: boolean };
  invites: Invite[];
  reminders: { enabled: boolean; daysBefore: number[]; graceDays: number };
  referral: { enabled: boolean; referrerDays: number; newSellerDays: number };
  announcements: Announcement[];
}

function Section({ icon, title, desc, children, action }: { icon: React.ReactNode; title: string; desc: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="bg-slate-900/60 border-slate-800">
      <CardHeader className="pb-3 px-4 sm:px-6 flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-white text-base flex items-center gap-2">{icon} {title}</CardTitle>
          <p className="text-xs text-slate-500 mt-1">{desc}</p>
        </div>
        {action}
      </CardHeader>
      <CardContent className="px-4 sm:px-6 space-y-4">{children}</CardContent>
    </Card>
  );
}

function NumField({ label, value, onChange, hint, min = 0 }: { label: string; value: number; onChange: (n: number) => void; hint?: string; min?: number }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-slate-400">{label}</Label>
      <Input type="number" min={min} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(Number(e.target.value))} className="h-9" />
      {hint && <p className="text-[10px] text-slate-500">{hint}</p>}
    </div>
  );
}

function Toggle({ label, desc, checked, onChange }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 p-3 cursor-pointer">
      <div>
        <p className="text-sm text-slate-200 font-medium">{label}</p>
        {desc && <p className="text-[11px] text-slate-500 mt-0.5">{desc}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

// ── SaaS Network > Platform ──────────────────────────────────────────────────
export function PlatformPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { formatPrice } = useCurrency();
  const { data, isLoading } = useQuery<Platform>({ queryKey: ["saas-platform"], queryFn: () => api("/api/saas/platform") });
  const [draft, setDraft] = useState<Platform | null>(null);
  useEffect(() => { if (data) setDraft(structuredClone(data)); }, [data]);

  const save = useMutation({
    mutationFn: (part: Partial<Platform>) => api("/api/saas/platform", { method: "PATCH", body: JSON.stringify(part) }),
    onSuccess: (d) => { qc.setQueryData(["saas-platform"], d); toast({ title: "Saved" }); },
    onError: (e: any) => toast({ title: "Could not save", description: e.message, variant: "destructive" }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["saas-platform"] });

  const [inviteNote, setInviteNote] = useState("");
  const [inviteUses, setInviteUses] = useState(1);
  const addInvite = useMutation({
    mutationFn: () => api("/api/saas/platform/invites", { method: "POST", body: JSON.stringify({ note: inviteNote, maxUses: inviteUses }) }),
    onSuccess: (inv) => { navigator.clipboard.writeText(inv.link).catch(() => {}); toast({ title: `Invite ${inv.code} made`, description: "Link copied: " + inv.link }); setInviteNote(""); refresh(); },
    onError: (e: any) => toast({ title: "Could not make invite", description: e.message, variant: "destructive" }),
  });
  const delInvite = useMutation({ mutationFn: (code: string) => api(`/api/saas/platform/invites/${encodeURIComponent(code)}`, { method: "DELETE" }), onSuccess: refresh });

  const [ann, setAnn] = useState({ title: "", message: "", level: "info", endsAt: "" });
  const addAnn = useMutation({
    mutationFn: () => api("/api/saas/platform/announcements", { method: "POST", body: JSON.stringify({ ...ann, endsAt: ann.endsAt ? new Date(ann.endsAt).toISOString() : null }) }),
    onSuccess: () => { toast({ title: "Announcement is live", description: "Every seller sees it at the top of their panel." }); setAnn({ title: "", message: "", level: "info", endsAt: "" }); refresh(); },
    onError: (e: any) => toast({ title: "Could not post", description: e.message, variant: "destructive" }),
  });
  const patchAnn = useMutation({ mutationFn: ({ id, body }: { id: string; body: any }) => api(`/api/saas/platform/announcements/${id}`, { method: "PATCH", body: JSON.stringify(body) }), onSuccess: refresh });
  const delAnn = useMutation({ mutationFn: (id: string) => api(`/api/saas/platform/announcements/${id}`, { method: "DELETE" }), onSuccess: refresh });
  const runReminders = useMutation({
    mutationFn: () => api("/api/saas/platform/reminders/run", { method: "POST" }),
    onSuccess: (r) => toast({ title: `${r.sent} reminder email(s) sent` }),
    onError: (e: any) => toast({ title: "Could not send", description: e.message, variant: "destructive" }),
  });

  if (isLoading || !draft) return <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-slate-500" /></div>;
  const setPlan = (i: number, patch: Partial<Plan>) => setDraft({ ...draft, plans: draft.plans.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const saveBtn = (part: Partial<Platform>) => (
    <Button size="sm" onClick={() => save.mutate(part)} disabled={save.isPending} className="gap-1.5 shrink-0">
      {save.isPending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save
    </Button>
  );

  return (
    <div className="space-y-5">
      {/* 1. Plans & prices, 6. Limits */}
      <Section icon={<Layers size={16} className="text-indigo-400" />} title="Plans & prices"
        desc="What sellers see on the Pricing page and pay. Price changes apply to new payments; limits apply right away (0 = no limit)."
        action={saveBtn({ plans: draft.plans, trialLimits: draft.trialLimits })}>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {draft.plans.map((p, i) => (
            <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" className="uppercase text-[10px]">{p.id}</Badge>
                <label className="flex items-center gap-2 text-xs text-slate-400">Show on Pricing <Switch checked={p.visible} onCheckedChange={(v) => setPlan(i, { visible: v })} /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs text-slate-400">Name</Label><Input className="h-9" value={p.name} onChange={(e) => setPlan(i, { name: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs text-slate-400">Badge</Label><Input className="h-9" value={p.badge} onChange={(e) => setPlan(i, { badge: e.target.value })} placeholder="POPULAR" /></div>
              </div>
              <div className="space-y-1"><Label className="text-xs text-slate-400">Tagline</Label><Input className="h-9" value={p.tagline} onChange={(e) => setPlan(i, { tagline: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <NumField label="Price (৳, total)" value={p.price} onChange={(n) => setPlan(i, { price: n })} hint={p.days >= 60 ? `${formatPrice(Math.round(p.price / Math.max(1, Math.round(p.days / 30))), 0)} per month` : undefined} />
                <NumField label="Length (days)" value={p.days} min={1} onChange={(n) => setPlan(i, { days: n })} />
                <NumField label="Max employees" value={p.maxEmployees} onChange={(n) => setPlan(i, { maxEmployees: n })} hint="0 = no limit" />
                <NumField label="Max active subscriptions" value={p.maxCustomers} onChange={(n) => setPlan(i, { maxCustomers: n })} hint="0 = no limit" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-slate-400">Features (one per line)</Label>
                <Textarea rows={4} value={p.features.join("\n")} onChange={(e) => setPlan(i, { features: e.target.value.split("\n") })} className="text-xs" />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <p className="text-sm text-slate-200 font-medium mb-2">Free trial limits</p>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <NumField label="Max employees" value={draft.trialLimits.maxEmployees} onChange={(n) => setDraft({ ...draft, trialLimits: { ...draft.trialLimits, maxEmployees: n } })} hint="0 = no limit" />
            <NumField label="Max active subscriptions" value={draft.trialLimits.maxCustomers} onChange={(n) => setDraft({ ...draft, trialLimits: { ...draft.trialLimits, maxCustomers: n } })} hint="0 = no limit" />
          </div>
        </div>
      </Section>

      {/* 2. Registration */}
      <Section icon={<UserPlus size={16} className="text-emerald-400" />} title="Seller registration"
        desc="Who can sign up on the Register page, and how long the free trial is."
        action={saveBtn({ registration: draft.registration })}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Toggle label="Registration open" desc="Off: nobody can sign up." checked={draft.registration.open} onChange={(v) => setDraft({ ...draft, registration: { ...draft.registration, open: v } })} />
          <Toggle label="Approve new sellers first" desc="New sign-ups wait in Registered Sellers until you approve them. Invite links skip this." checked={draft.registration.requireApproval} onChange={(v) => setDraft({ ...draft, registration: { ...draft.registration, requireApproval: v } })} />
          <Toggle label="Invite only" desc="Sign-up needs an invite code from below." checked={draft.registration.inviteOnly} onChange={(v) => setDraft({ ...draft, registration: { ...draft.registration, inviteOnly: v } })} />
          <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3">
            <NumField label="Free trial (days)" value={draft.registration.trialDays} min={1} onChange={(n) => setDraft({ ...draft, registration: { ...draft.registration, trialDays: n } })} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-3">
          <p className="text-sm text-slate-200 font-medium flex items-center gap-2"><Ticket size={14} className="text-amber-400" /> Invite links</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input className="h-9" placeholder="Who is it for? (optional)" value={inviteNote} onChange={(e) => setInviteNote(e.target.value)} />
            <Input className="h-9 sm:w-32" type="number" min={0} value={inviteUses} onChange={(e) => setInviteUses(Number(e.target.value))} title="How many sellers can use it (0 = no limit)" />
            <Button size="sm" className="gap-1.5 h-9" onClick={() => addInvite.mutate()} disabled={addInvite.isPending}><Plus size={13} /> Make invite</Button>
          </div>
          {draft.invites.length === 0 ? <p className="text-xs text-slate-500">No invites yet.</p> : (
            <div className="divide-y divide-slate-800">
              {draft.invites.map((inv) => {
                const link = `${window.location.origin}/register?invite=${inv.code}`;
                return (
                  <div key={inv.code} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono text-amber-300">{inv.code}</p>
                      <p className="text-slate-500 truncate">{inv.note || "—"} · used {inv.usedCount}{inv.maxUses ? ` / ${inv.maxUses}` : ""}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="sm" variant="ghost" className="h-7 gap-1" onClick={() => { navigator.clipboard.writeText(link); toast({ title: "Link copied", description: link }); }}><Copy size={12} /> Link</Button>
                      <Button size="sm" variant="ghost" className="h-7 text-red-400" onClick={() => delInvite.mutate(inv.code)} aria-label="Delete invite"><Trash2 size={12} /></Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Section>

      {/* 4. Reminders & lock */}
      <Section icon={<BellRing size={16} className="text-amber-400" />} title="Plan reminders & lock"
        desc="Email sellers before their plan or trial ends. Grace days keep the panel open after the end date before it locks."
        action={saveBtn({ reminders: draft.reminders })}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Toggle label="Send reminder emails" checked={draft.reminders.enabled} onChange={(v) => setDraft({ ...draft, reminders: { ...draft.reminders, enabled: v } })} />
          <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 space-y-1">
            <Label className="text-xs text-slate-400">Days before the end</Label>
            <Input className="h-9" value={draft.reminders.daysBefore.join(", ")} onChange={(e) => setDraft({ ...draft, reminders: { ...draft.reminders, daysBefore: e.target.value.split(/[ ,]+/).map(Number).filter((n) => n > 0) } })} placeholder="7, 3, 1" />
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3">
            <NumField label="Grace days after the end" value={draft.reminders.graceDays} onChange={(n) => setDraft({ ...draft, reminders: { ...draft.reminders, graceDays: n } })} hint="0 = lock on the end date" />
          </div>
        </div>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => runReminders.mutate()} disabled={runReminders.isPending}>
          {runReminders.isPending && <Loader2 size={13} className="animate-spin" />} Send due reminders now
        </Button>
      </Section>

      {/* 7. Referral */}
      <Section icon={<Gift size={16} className="text-pink-400" />} title="Referral"
        desc="Each seller gets a link in Settings. When someone they bring makes a first paid plan, both get free days."
        action={saveBtn({ referral: draft.referral })}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Toggle label="Referral on" checked={draft.referral.enabled} onChange={(v) => setDraft({ ...draft, referral: { ...draft.referral, enabled: v } })} />
          <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3"><NumField label="Days for the seller who referred" value={draft.referral.referrerDays} onChange={(n) => setDraft({ ...draft, referral: { ...draft.referral, referrerDays: n } })} /></div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3"><NumField label="Extra days for the new seller" value={draft.referral.newSellerDays} onChange={(n) => setDraft({ ...draft, referral: { ...draft.referral, newSellerDays: n } })} /></div>
        </div>
      </Section>

      {/* 5. Announcements */}
      <Section icon={<Megaphone size={16} className="text-sky-400" />} title="Announcements"
        desc="A message at the top of every seller's panel: new features, maintenance, offers.">
        <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input className="h-9 sm:col-span-2" placeholder="Title (optional)" value={ann.title} onChange={(e) => setAnn({ ...ann, title: e.target.value })} />
            <Select value={ann.level} onValueChange={(v) => setAnn({ ...ann, level: v })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="info">Info (blue)</SelectItem><SelectItem value="success">Good news (green)</SelectItem><SelectItem value="warning">Warning (amber)</SelectItem></SelectContent>
            </Select>
          </div>
          <Textarea rows={2} placeholder="Message" value={ann.message} onChange={(e) => setAnn({ ...ann, message: e.target.value })} />
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-1"><Label className="text-xs text-slate-400">Hide after (optional)</Label><Input type="datetime-local" className="h-9" value={ann.endsAt} onChange={(e) => setAnn({ ...ann, endsAt: e.target.value })} /></div>
            <Button size="sm" className="gap-1.5 h-9" onClick={() => addAnn.mutate()} disabled={!ann.message.trim() || addAnn.isPending}><Megaphone size={13} /> Post</Button>
          </div>
        </div>
        {draft.announcements.length > 0 && (
          <div className="divide-y divide-slate-800">
            {draft.announcements.map((a) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-slate-200">{a.title && <b>{a.title}: </b>}{a.message}</p>
                  <p className="text-[11px] text-slate-500">{a.level} · posted {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}{a.endsAt ? ` · hides ${format(new Date(a.endsAt), "d MMM, h:mm a")}` : ""}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Switch checked={a.active} onCheckedChange={(v) => patchAnn.mutate({ id: a.id, body: { active: v } })} aria-label="Show or hide" />
                  <Button size="sm" variant="ghost" className="h-7 text-red-400" onClick={() => delAnn.mutate(a.id)} aria-label="Delete"><Trash2 size={12} /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

// ── SaaS Network > Reports ───────────────────────────────────────────────────
interface Report {
  months: { month: string; revenue: number; payments: number; newSellers: number; firstPayments: number; renewals: number; churned: number }[];
  totals: { sellers: number; paying: number; trial: number; expired: number; pendingApproval: number; referred: number; revenueAllTime: number };
}

export function ReportsPanel() {
  const { formatPrice } = useCurrency();
  const { data, isLoading } = useQuery<Report>({ queryKey: ["saas-reports"], queryFn: () => api("/api/saas/reports") });
  if (isLoading || !data) return <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-slate-500" /></div>;
  const max = Math.max(1, ...data.months.map((m) => m.revenue));
  const t = data.totals;
  const tiles = [
    { label: "Paying sellers", value: t.paying, color: "text-emerald-400" },
    { label: "On free trial", value: t.trial, color: "text-sky-400" },
    { label: "Expired", value: t.expired, color: "text-red-400" },
    { label: "Waiting approval", value: t.pendingApproval, color: "text-amber-400" },
    { label: "Came by referral", value: t.referred, color: "text-pink-400" },
    { label: "All-time revenue", value: formatPrice(t.revenueAllTime, 0), color: "text-white" },
  ];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <p className="text-[11px] text-slate-500">{x.label}</p>
            <p className={`text-xl font-bold mt-1 ${x.color}`}>{x.value}</p>
          </div>
        ))}
      </div>
      <Card className="bg-slate-900/60 border-slate-800">
        <CardHeader className="pb-2 px-4 sm:px-6"><CardTitle className="text-white text-base flex items-center gap-2"><BarChart3 size={16} className="text-indigo-400" /> Last 12 months</CardTitle></CardHeader>
        <CardContent className="px-4 sm:px-6">
          <div className="flex items-end gap-1.5 h-40 border-b border-slate-800 pb-1">
            {data.months.map((m) => (
              <div key={m.month} className="flex-1 flex flex-col items-center justify-end h-full group" title={`${m.month}: ${formatPrice(m.revenue, 0)}`}>
                <span className="text-[9px] text-slate-500 opacity-0 group-hover:opacity-100 mb-1 whitespace-nowrap">{formatPrice(m.revenue, 0)}</span>
                <div className="w-full rounded-t bg-primary/70 group-hover:bg-primary" style={{ height: `${Math.max(2, (m.revenue / max) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 mt-1">{data.months.map((m) => <span key={m.month} className="flex-1 text-center text-[9px] text-slate-500">{m.month}</span>)}</div>
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-xs">
              <thead><tr className="text-slate-500 border-b border-slate-800">
                <th className="text-left py-2 font-medium">Month</th><th className="text-right font-medium">Revenue</th><th className="text-right font-medium">New sellers</th>
                <th className="text-right font-medium">First payments</th><th className="text-right font-medium">Renewals</th><th className="text-right font-medium">Did not renew</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-800/60">
                {[...data.months].reverse().map((m) => (
                  <tr key={m.month} className="text-slate-300">
                    <td className="py-2">{m.month}</td><td className="text-right">{formatPrice(m.revenue, 0)}</td><td className="text-right">{m.newSellers}</td>
                    <td className="text-right">{m.firstPayments}</td><td className="text-right">{m.renewals}</td><td className="text-right text-red-300">{m.churned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Seller profile (click a seller on Registered Sellers) ────────────────────
export function SellerProfileDialog({ sellerId, onClose }: { sellerId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { formatPrice } = useCurrency();
  const { data: p, isLoading } = useQuery<any>({
    queryKey: ["seller-profile", sellerId], queryFn: () => api(`/api/saas/sellers/${sellerId}/profile`), enabled: !!sellerId,
  });
  const [note, setNote] = useState("");
  const [days, setDays] = useState(30);
  useEffect(() => { if (p) setNote(p.adminNote || ""); }, [p]);
  const done = () => { qc.invalidateQueries({ queryKey: ["seller-profile", sellerId] }); qc.invalidateQueries({ queryKey: ["saas-sellers"] }); };
  const saveNote = useMutation({ mutationFn: () => api(`/api/saas/sellers/${sellerId}/note`, { method: "PATCH", body: JSON.stringify({ note }) }), onSuccess: () => { toast({ title: "Note saved" }); done(); } });
  const addDays = useMutation({
    mutationFn: (d: number) => api(`/api/saas/sellers/${sellerId}/add-days`, { method: "POST", body: JSON.stringify({ days: d }) }),
    onSuccess: (r) => { toast({ title: "Plan updated", description: `Now ends ${format(new Date(r.planEndsAt), "d MMM yyyy")}` }); done(); },
    onError: (e: any) => toast({ title: "Could not change", description: e.message, variant: "destructive" }),
  });
  const approval = useMutation({
    mutationFn: (status: string) => api(`/api/saas/sellers/${sellerId}/approval`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: (_r, status) => { toast({ title: status === "approved" ? "Seller approved" : "Seller rejected" }); done(); },
  });

  return (
    <Dialog open={!!sellerId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{p?.businessName || "Seller"}</DialogTitle></DialogHeader>
        {isLoading || !p ? <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-slate-500" /></div> : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">@{p.username}</Badge>
              <Badge variant="outline" className="capitalize">{p.planType} · {p.planStatus}</Badge>
              {p.approvalStatus !== "approved" && <Badge className="bg-amber-500/15 text-amber-300 border border-amber-500/30 capitalize">{p.approvalStatus}</Badge>}
              {p.suspended && <Badge className="bg-red-500/15 text-red-300 border border-red-500/30">Suspended</Badge>}
              {p.referredBy && <Badge variant="outline">Referred by {p.referredBy}</Badge>}
            </div>
            {p.approvalStatus === "pending" && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 flex items-center justify-between gap-3">
                <p className="text-sm text-amber-200">Waiting for your approval. Their trial starts when you approve.</p>
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" className="gap-1 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => approval.mutate("approved")}><Check size={13} /> Approve</Button>
                  <Button size="sm" variant="outline" className="gap-1 text-red-300" onClick={() => approval.mutate("rejected")}><X size={13} /> Reject</Button>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { icon: <CalendarPlus size={13} />, label: "Plan ends", value: p.planEndsAt ? format(new Date(p.planEndsAt), "d MMM yyyy") : "—" },
                { icon: <Users size={13} />, label: "Active subscriptions", value: p.activeSubscriptions ?? "—" },
                { icon: <Users size={13} />, label: "Employees", value: p.employees },
                { icon: <Wallet size={13} />, label: "Paid in total", value: formatPrice(p.totalPaid, 0) },
              ].map((x) => (
                <div key={x.label} className="rounded-lg border border-slate-800 bg-slate-950/40 p-2.5">
                  <p className="text-[10px] text-slate-500 flex items-center gap-1">{x.icon} {x.label}</p>
                  <p className="text-sm font-semibold text-white mt-0.5">{x.value}</p>
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-400 grid grid-cols-1 sm:grid-cols-2 gap-1">
              <p>Email: <span className="text-slate-200">{p.email || "—"}</span></p>
              <p>Phone: <span className="text-slate-200">{p.phone || "—"}</span></p>
              <p>Joined: <span className="text-slate-200">{p.createdAt ? format(new Date(p.createdAt), "d MMM yyyy") : "—"}</span></p>
              <p>Last sign-in: <span className="text-slate-200">{p.lastLoginAt ? formatDistanceToNow(new Date(p.lastLoginAt), { addSuffix: true }) : "not recorded yet"}</span></p>
              <p>Sellers they referred: <span className="text-slate-200">{p.referredCount}</span></p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 space-y-2">
              <p className="text-sm text-slate-200 font-medium flex items-center gap-1.5"><CalendarPlus size={14} /> Give free days</p>
              <div className="flex flex-wrap gap-2 items-center">
                {[7, 30, 90].map((d) => <Button key={d} size="sm" variant="outline" className="h-8" onClick={() => addDays.mutate(d)} disabled={addDays.isPending}>+{d} days</Button>)}
                <Input type="number" className="h-8 w-24" value={days} onChange={(e) => setDays(Number(e.target.value))} />
                <Button size="sm" className="h-8" onClick={() => addDays.mutate(days)} disabled={!days || addDays.isPending}>Apply</Button>
                <span className="text-[10px] text-slate-500">A negative number takes days away.</span>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-slate-200 font-medium flex items-center gap-1.5"><StickyNote size={14} /> Private note</p>
              <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only you see this." />
              <Button size="sm" variant="outline" onClick={() => saveNote.mutate()} disabled={saveNote.isPending}>Save note</Button>
            </div>
            <div>
              <p className="text-sm text-slate-200 font-medium mb-1.5">Payments</p>
              {p.payments.length === 0 ? <p className="text-xs text-slate-500">No payments yet.</p> : (
                <div className="divide-y divide-slate-800 text-xs">
                  {p.payments.map((x: any) => (
                    <div key={x.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="text-slate-300">{x.submittedAt ? format(new Date(x.submittedAt), "d MMM yyyy") : "—"} · {x.offerTitle || x.planType} · {x.method}</span>
                      <span className="flex items-center gap-2"><span className="text-white">{formatPrice(x.amount, 0)}</span>
                        <Badge variant="outline" className={`text-[10px] capitalize ${x.status === "approved" ? "text-emerald-300" : x.status === "denied" ? "text-red-300" : "text-amber-300"}`}>{x.status}</Badge></span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Referral card (seller Settings) ─────────────────────────────────────────
export function ReferralCard() {
  const { toast } = useToast();
  const { data } = useQuery<{ enabled: boolean; code: string; link: string; referred: number; rewarded: number; referrerDays: number; newSellerDays: number }>({
    queryKey: ["/api/sellers/referral"],
    queryFn: () => api("/api/sellers/referral"),
    retry: false,
  });
  if (!data?.enabled) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(data.link); toast({ title: "Referral link copied" }); }
    catch { toast({ title: "Copy failed", description: data.link }); }
  };
  return (
    <Card className="border-slate-800">
      <CardHeader className="pb-3">
        <CardTitle className="text-white text-base">Refer a seller</CardTitle>
        <p className="text-slate-400 text-xs">
          Share your link. When the new seller pays for a plan, you get {data.referrerDays} free days and they get {data.newSellerDays} extra days.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input readOnly value={data.link} className="bg-slate-950 border-slate-800 text-slate-200 text-xs" />
          <Button type="button" onClick={copy} className="shrink-0">Copy</Button>
        </div>
        <div className="flex gap-4 text-xs text-slate-400">
          <span>Code: <b className="text-white font-mono">{data.code}</b></span>
          <span>Joined: <b className="text-white">{data.referred}</b></span>
          <span>Rewarded: <b className="text-white">{data.rewarded}</b></span>
        </div>
      </CardContent>
    </Card>
  );
}
