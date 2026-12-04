import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Gift, Plus, Pencil, Trash2, Loader2, Tag, CalendarClock, Users, Copy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAuthToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/contexts/currency-context";

export interface SaasOffer {
  id: string;
  title: string;
  description: string;
  planType: "starter" | "standard" | "yearly" | "custom";
  durationDays: number;
  price: number;
  originalPrice: number;
  badge: string;
  code: string;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  maxUses: number;
  usedCount: number;
  newSellersOnly: boolean;
}

const PLAN_LABEL: Record<string, string> = {
  starter: "Starter", standard: "Standard", yearly: "Best Value (Enterprise)", custom: "Custom",
};

// Quick-fill lengths for the duration field.
const DURATIONS = [
  { label: "1 month", days: 30 }, { label: "3 months", days: 90 }, { label: "6 months", days: 180 }, { label: "1 year", days: 365 },
];

async function api(path: string, opts?: RequestInit) {
  const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAuthToken()}`, ...(opts?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

type Form = {
  title: string; description: string; planType: string; durationDays: string; price: string; originalPrice: string;
  badge: string; code: string; startsAt: string; endsAt: string; isActive: boolean; maxUses: string; newSellersOnly: boolean;
};

const EMPTY: Form = {
  title: "", description: "", planType: "standard", durationDays: "180", price: "", originalPrice: "",
  badge: "", code: "", startsAt: "", endsAt: "", isActive: true, maxUses: "", newSellersOnly: false,
};

const toLocalInput = (iso: string | null) => (iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "");

function offerStatus(o: SaasOffer): { label: string; className: string } {
  const now = Date.now();
  if (!o.isActive) return { label: "Off", className: "bg-slate-700/40 text-slate-400 border-slate-600/40" };
  if (o.startsAt && new Date(o.startsAt).getTime() > now) return { label: "Scheduled", className: "bg-sky-500/15 text-sky-300 border-sky-500/30" };
  if (o.endsAt && new Date(o.endsAt).getTime() < now) return { label: "Ended", className: "bg-slate-700/40 text-slate-400 border-slate-600/40" };
  if (o.maxUses > 0 && o.usedCount >= o.maxUses) return { label: "Used up", className: "bg-amber-500/15 text-amber-300 border-amber-500/30" };
  return { label: "Live", className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" };
}

export function SaasOffersPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { formatPrice } = useCurrency();
  const [editing, setEditing] = useState<SaasOffer | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const set = (k: keyof Form, v: any) => setForm((f) => ({ ...f, [k]: v }));

  const { data: offers = [], isLoading } = useQuery<SaasOffer[]>({
    queryKey: ["saas-offers"],
    queryFn: () => api("/api/saas/offers"),
  });

  const save = useMutation({
    mutationFn: () => {
      const body = JSON.stringify({
        ...form,
        durationDays: Number(form.durationDays),
        price: Number(form.price),
        originalPrice: Number(form.originalPrice || 0),
        maxUses: Number(form.maxUses || 0),
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      });
      return editing
        ? api(`/api/saas/offers/${editing.id}`, { method: "PATCH", body })
        : api("/api/saas/offers", { method: "POST", body });
    },
    onSuccess: () => {
      toast({ title: editing ? "Offer updated" : "Offer created", description: form.isActive ? "Sellers can see it on their Pricing page." : "It is off until you turn it on." });
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["saas-offers"] });
    },
    onError: (e: any) => toast({ title: "Could not save", description: e.message, variant: "destructive" }),
  });

  const toggle = useMutation({
    mutationFn: (o: SaasOffer) => api(`/api/saas/offers/${o.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !o.isActive }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["saas-offers"] }),
    onError: (e: any) => toast({ title: "Could not change", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (o: SaasOffer) => api(`/api/saas/offers/${o.id}`, { method: "DELETE" }),
    onSuccess: () => { toast({ title: "Offer deleted" }); qc.invalidateQueries({ queryKey: ["saas-offers"] }); },
  });

  function openNew() {
    setEditing(null);
    setForm(EMPTY);
    setOpen(true);
  }
  function openEdit(o: SaasOffer) {
    setEditing(o);
    setForm({
      title: o.title, description: o.description, planType: o.planType, durationDays: String(o.durationDays),
      price: String(o.price), originalPrice: o.originalPrice ? String(o.originalPrice) : "", badge: o.badge, code: o.code,
      startsAt: toLocalInput(o.startsAt), endsAt: toLocalInput(o.endsAt), isActive: o.isActive,
      maxUses: o.maxUses ? String(o.maxUses) : "", newSellersOnly: o.newSellersOnly,
    });
    setOpen(true);
  }

  const discount = Number(form.originalPrice) > 0 && Number(form.price) >= 0 && Number(form.price) < Number(form.originalPrice)
    ? Math.round((1 - Number(form.price) / Number(form.originalPrice)) * 100)
    : 0;

  return (
    <Card className="bg-slate-900/60 border-slate-800">
      <CardHeader className="pb-3 px-4 sm:px-6 flex flex-row items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-white text-base flex items-center gap-2"><Gift size={16} className="text-amber-400" /> Offers</CardTitle>
          <p className="text-xs text-slate-500 mt-1">Special prices for seller plans. Live offers show on every seller's Pricing page; offers with a code stay hidden until the seller types the code.</p>
        </div>
        <Button onClick={openNew} className="gap-1.5 shrink-0"><Plus size={15} /> New offer</Button>
      </CardHeader>
      <CardContent className="px-4 sm:px-6">
        {isLoading ? (
          <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-slate-500" /></div>
        ) : offers.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No offers yet. Press <span className="text-slate-300">New offer</span> to make one, for example "Eid offer: 6 months for ৳4,000".
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {offers.map((o) => {
              const st = offerStatus(o);
              return (
                <div key={o.id} className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-white truncate">{o.title}</p>
                        <Badge variant="outline" className={`text-[10px] ${st.className}`}>{st.label}</Badge>
                        {o.badge && <Badge className="text-[10px] bg-amber-500/15 text-amber-300 border-amber-500/30 border">{o.badge}</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{PLAN_LABEL[o.planType]} plan · {o.durationDays} days</p>
                    </div>
                    <Switch checked={o.isActive} onCheckedChange={() => toggle.mutate(o)} aria-label="Offer on or off" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-white">{formatPrice(o.price, 0)}</span>
                    {o.originalPrice > o.price && <span className="text-sm text-slate-500 line-through">{formatPrice(o.originalPrice, 0)}</span>}
                  </div>
                  {o.description && <p className="text-xs text-slate-400">{o.description}</p>}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    {o.code && (
                      <button type="button" className="flex items-center gap-1 text-amber-300 hover:text-amber-200" onClick={() => { navigator.clipboard.writeText(o.code); toast({ title: "Code copied", description: o.code }); }}>
                        <Tag size={11} /> {o.code} <Copy size={10} />
                      </button>
                    )}
                    <span className="flex items-center gap-1"><Users size={11} /> {o.usedCount}{o.maxUses ? ` / ${o.maxUses}` : ""} used</span>
                    {(o.startsAt || o.endsAt) && (
                      <span className="flex items-center gap-1"><CalendarClock size={11} />
                        {o.startsAt ? format(new Date(o.startsAt), "d MMM") : "Now"} – {o.endsAt ? format(new Date(o.endsAt), "d MMM yyyy, h:mm a") : "no end"}
                      </span>
                    )}
                    {o.newSellersOnly && <span>New sellers only</span>}
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="outline" className="gap-1.5 h-8" onClick={() => openEdit(o)}><Pencil size={13} /> Edit</Button>
                    <Button
                      size="sm" variant="ghost" className="gap-1.5 h-8 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      onClick={() => { if (window.confirm(`Delete "${o.title}"? Payments already made with it are kept.`)) remove.mutate(o); }}
                    >
                      <Trash2 size={13} /> Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Edit offer" : "New offer"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Offer name</Label>
              <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Eid offer: 6 months" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Plan the seller gets</Label>
                <Select value={form.planType} onValueChange={(v) => set("planType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PLAN_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Length (days)</Label>
                <Input type="number" min={1} value={form.durationDays} onChange={(e) => set("durationDays", e.target.value)} />
                <div className="flex flex-wrap gap-1">
                  {DURATIONS.map((d) => (
                    <button key={d.days} type="button" onClick={() => set("durationDays", String(d.days))}
                      className={`text-[10px] px-1.5 py-0.5 rounded border ${form.durationDays === String(d.days) ? "border-primary/60 text-primary" : "border-slate-700 text-slate-400 hover:text-slate-200"}`}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Offer price (৳)</Label>
                <Input type="number" min={0} value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="4000" />
              </div>
              <div className="space-y-1.5">
                <Label>Normal price (optional)</Label>
                <Input type="number" min={0} value={form.originalPrice} onChange={(e) => set("originalPrice", e.target.value)} placeholder="5400" />
                {discount > 0 && <p className="text-[11px] text-emerald-400">{discount}% off, shown crossed out</p>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Short description (optional)</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="All Standard features. Only this week." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Badge (optional)</Label>
                <Input value={form.badge} onChange={(e) => set("badge", e.target.value)} placeholder="EID SPECIAL" maxLength={30} />
              </div>
              <div className="space-y-1.5">
                <Label>Code (optional)</Label>
                <Input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} placeholder="EID2026" />
                <p className="text-[10px] text-slate-500">With a code, only sellers who type it see the offer.</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Starts (optional)</Label>
                <Input type="datetime-local" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Ends (optional)</Label>
                <Input type="datetime-local" value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 items-end">
              <div className="space-y-1.5">
                <Label>Max uses (empty = no limit)</Label>
                <Input type="number" min={0} value={form.maxUses} onChange={(e) => set("maxUses", e.target.value)} placeholder="50" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-300 pb-2">
                <Switch checked={form.newSellersOnly} onCheckedChange={(v) => set("newSellersOnly", v)} /> New sellers only
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <Switch checked={form.isActive} onCheckedChange={(v) => set("isActive", v)} /> Offer is on
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !form.title.trim() || form.price === ""} className="gap-1.5">
              {save.isPending && <Loader2 size={14} className="animate-spin" />} {editing ? "Save changes" : "Create offer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
