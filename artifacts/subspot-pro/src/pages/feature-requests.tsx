import { Layout } from "@/components/layout";
import { useAuth, getAuthToken } from "@/lib/auth";
import { canView } from "@/lib/permissions";
import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  MessageSquarePlus, Crown, Lock, Zap, CheckCircle2, Clock, Search,
  AlertCircle, RotateCcw, Send, Star, ChevronDown, Loader2, Sparkles,
} from "lucide-react";
import { format } from "date-fns";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const apiBase = () => import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, opts?: RequestInit) {
  const token = getAuthToken();
  const res = await fetch(`${apiBase()}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(opts?.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { data });
  return data;
}

type Priority = "low" | "medium" | "high";
type Status = "pending" | "reviewing" | "completed" | "rejected";

interface FeatureRequest {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: Status;
  adminNote: string;
  createdAt: string;
}

const PRIORITY_CONFIG: Record<Priority, { label: string; color: string; bg: string; border: string }> = {
  low: { label: "Low", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/25" },
  medium: { label: "Medium", color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/25" },
  high: { label: "High", color: "text-rose-400", bg: "bg-rose-500/10", border: "border-rose-500/25" },
};

const STATUS_CONFIG: Record<Status, { label: string; icon: any; color: string; bg: string; border: string }> = {
  pending: { label: "Pending", icon: Clock, color: "text-slate-400", bg: "bg-slate-700/40", border: "border-slate-600/30" },
  reviewing: { label: "Reviewing", icon: Search, color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/25" },
  completed: { label: "Completed", icon: CheckCircle2, color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/25" },
  rejected: { label: "Rejected", icon: AlertCircle, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/25" },
};

export default function FeatureRequests() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && user && !canView(user, "feature_requests")) setLocation("/");
  }, [user, isAuthLoading, setLocation]);

  const planType = (user as any)?.planType ?? "trial";
  const isSuperAdmin = (user as any)?.isSuperAdmin ?? false;
  const isEnterprise = planType === "yearly" || planType === "custom" || isSuperAdmin;

  const { data: requests = [], isLoading: requestsLoading } = useQuery<FeatureRequest[]>({
    queryKey: ["feature-requests"],
    queryFn: () => apiFetch("/api/feature-requests"),
    enabled: !!user && isEnterprise,
    refetchInterval: 30000,
  });

  const submitMutation = useMutation({
    mutationFn: (body: { title: string; description: string; priority: string }) =>
      apiFetch("/api/feature-requests", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["feature-requests"] });
      setTitle(""); setDescription(""); setPriority("medium");
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
      toast({ title: "Request submitted!", description: "We'll review your feature request soon." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  function handleSubmit() {
    if (!title.trim()) { toast({ title: "Please enter a feature title", variant: "destructive" }); return; }
    submitMutation.mutate({ title, description, priority });
  }

  if (isAuthLoading || !user) return null;

  if (!isEnterprise) {
    return (
      <Layout>
        <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto flex flex-col items-center justify-center min-h-[70vh] text-center">
          <div className="relative mb-8">
            <div className="absolute inset-0 rounded-full animate-ping" style={{ background: "rgba(245,158,11,0.18)", animationDuration: "2.8s", transform: "scale(1.7)" }} />
            <div className="relative w-24 h-24 rounded-full flex items-center justify-center" style={{ background: "linear-gradient(135deg, rgba(245,158,11,0.2), rgba(234,88,12,0.12))", border: "2px solid rgba(245,158,11,0.4)", boxShadow: "0 0 60px -10px rgba(245,158,11,0.5)" }}>
              <Crown size={36} className="text-amber-400" />
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest mb-4" style={{ background: "rgba(245,158,11,0.12)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.3)" }}>
            <Star size={10} /> Enterprise Feature
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">Feature Requests</h2>
          <p className="text-slate-400 text-sm sm:text-base max-w-md mb-8 leading-relaxed">
            Submit ideas and feature requests directly to the product team. Available exclusively on Enterprise and Custom plans.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-10 w-full text-left">
            {[
              { icon: MessageSquarePlus, label: "Submit ideas", desc: "Request features directly from your dashboard" },
              { icon: Clock, label: "Track status", desc: "See when we're reviewing or building your request" },
              { icon: Sparkles, label: "Priority support", desc: "High-priority requests get faster turnaround" },
              { icon: CheckCircle2, label: "Admin replies", desc: "Get notes and updates from the product team" },
            ].map(({ icon: Icon, label, desc }) => (
              <div key={label} className="flex items-start gap-3 p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: "rgba(245,158,11,0.15)" }}>
                  <Icon size={14} className="text-amber-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white leading-tight">{label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => setLocation("/pricing")}
            className="flex items-center gap-2.5 px-8 py-3.5 rounded-xl font-bold text-white text-base transition-all hover:scale-105 active:scale-95"
            style={{ background: "linear-gradient(135deg, #d97706, #b45309)", boxShadow: "0 0 40px -8px rgba(245,158,11,0.6), 0 8px 32px -8px rgba(0,0,0,0.4)" }}
          >
            <Crown size={18} />
            Upgrade to Enterprise Plan
          </button>
          <p className="text-xs text-slate-500 mt-4">Current plan: <span className="text-slate-400 font-medium capitalize">{planType === "yearly" ? "Enterprise" : planType === "starter" ? "Monthly" : planType === "standard" ? "Standard 6M" : planType === "trial" ? "Free Trial" : "Custom"}</span></p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6 pb-24">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(245,158,11,0.15)", border: "1px solid rgba(245,158,11,0.3)" }}>
            <MessageSquarePlus size={20} className="text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white">Feature Requests</h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider" style={{ background: "rgba(245,158,11,0.15)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.3)" }}>
                <Crown size={9} /> Enterprise
              </span>
            </div>
            <p className="text-slate-400 text-sm mt-0.5">Submit ideas and track their status from the product team.</p>
          </div>
        </div>

        {/* Submit Form */}
        <Card style={{ background: "rgba(245,158,11,0.04)", border: "1px solid rgba(245,158,11,0.18)" }}>
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={14} className="text-amber-400" />
              <h2 className="text-sm font-bold text-white">Submit a New Request</h2>
            </div>

            <div className="space-y-1.5">
              <Label className="text-slate-300 text-xs">Feature Title *</Label>
              <Input
                placeholder="e.g. Bulk SMS notifications for subscription renewal"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="bg-slate-800/60 border-slate-700 text-white text-sm"
                maxLength={120}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-slate-300 text-xs">Description <span className="text-slate-500">(optional)</span></Label>
              <Textarea
                placeholder="Describe the feature in detail. Include use-case, expected behaviour, and any examples..."
                value={description}
                onChange={e => setDescription(e.target.value)}
                className="bg-slate-800/60 border-slate-700 text-white text-sm resize-none"
                rows={3}
                maxLength={1000}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-xs">Priority</Label>
              <div className="flex gap-2">
                {(["low", "medium", "high"] as Priority[]).map((p) => {
                  const cfg = PRIORITY_CONFIG[p];
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`flex-1 py-2 rounded-lg border text-xs font-semibold transition-all ${active ? `${cfg.bg} ${cfg.border} ${cfg.color}` : "border-slate-700 bg-slate-800/40 text-slate-400 hover:border-slate-600"}`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              onClick={handleSubmit}
              disabled={submitMutation.isPending || submitted}
              className="w-full gap-2 font-semibold"
              style={{ background: submitted ? "rgba(16,185,129,0.2)" : "linear-gradient(135deg, #d97706, #b45309)", border: submitted ? "1px solid rgba(16,185,129,0.4)" : "none", color: submitted ? "#34d399" : "#fff" }}
            >
              {submitMutation.isPending ? (
                <><Loader2 size={15} className="animate-spin" /> Submitting…</>
              ) : submitted ? (
                <><CheckCircle2 size={15} /> Request Submitted!</>
              ) : (
                <><Send size={15} /> Submit Feature Request</>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Request History */}
        <div>
          <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
            <Clock size={14} className="text-slate-400" />
            Request History
            {requests.length > 0 && (
              <span className="text-[11px] font-normal text-slate-500">({requests.length} total)</span>
            )}
          </h2>

          {requestsLoading ? (
            <div className="flex items-center justify-center py-12 text-slate-500 text-sm gap-2">
              <Loader2 size={16} className="animate-spin" /> Loading requests…
            </div>
          ) : requests.length === 0 ? (
            <Card style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.08)" }}>
              <CardContent className="flex flex-col items-center justify-center py-14 gap-3">
                <MessageSquarePlus size={28} className="text-slate-600" />
                <p className="text-slate-500 text-sm">No feature requests yet. Submit your first one above!</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {requests.map((fr) => {
                const priCfg = PRIORITY_CONFIG[fr.priority];
                const staCfg = STATUS_CONFIG[fr.status];
                const StaIcon = staCfg.icon;
                return (
                  <Card key={fr.id} style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.07)" }}>
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-white text-sm leading-tight">{fr.title}</p>
                          {fr.description && (
                            <p className="text-xs text-slate-400 mt-1 line-clamp-2">{fr.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge className={`text-[10px] px-1.5 py-0 border ${priCfg.bg} ${priCfg.color} ${priCfg.border}`}>
                            {priCfg.label}
                          </Badge>
                          <Badge className={`text-[10px] px-2 py-0.5 border flex items-center gap-1 ${staCfg.bg} ${staCfg.color} ${staCfg.border}`}>
                            <StaIcon size={9} />{staCfg.label}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-600">{format(new Date(fr.createdAt), "MMM d, yyyy 'at' h:mm a")}</span>
                      </div>
                      {fr.adminNote && (
                        <div className="mt-1 p-3 rounded-lg" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 8%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
                          <p className="text-[11px] font-semibold text-indigo-400 mb-1 flex items-center gap-1.5">
                            <Sparkles size={10} /> Note from Product Team
                          </p>
                          <p className="text-xs text-slate-300 leading-relaxed">{fr.adminNote}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
