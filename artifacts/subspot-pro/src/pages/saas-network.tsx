import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Loader2, Building2, Users, Database, Globe, Crown, Mail,
  Pencil, Trash2, LogIn, Ban, CheckCircle2, Plus, Eye, EyeOff,
  ShieldAlert, Lock, Unlock, ServerIcon, Zap, Star, Calendar, Clock,
  MessageSquarePlus, ChevronDown, Sparkles, Search, AlertCircle, RotateCcw,
  CreditCard, Check, X, Smartphone, TrendingUp, Receipt, XCircle, ArrowUpRight,
  Filter, Gift, SlidersHorizontal, BarChart3,
} from "lucide-react";
import { PlatformPanel, ReportsPanel, SellerProfileDialog } from "@/components/saas-platform";
import { SaasOffersPanel } from "@/components/saas-offers";
import { getAuthToken, setAuthToken } from "@/lib/auth";
import { useState } from "react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

async function apiFetch(path: string, opts?: RequestInit) {
  const token = getAuthToken();
  const res = await fetch(`${getApiBase()}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(opts?.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

interface Seller {
  id: string;
  username: string;
  displayName: string;
  businessName: string;
  email: string;
  phone: string;
  estimatedCustomers: number;
  isSuperAdmin: boolean;
  suspended: boolean;
  dbType: "shared" | "private";
  employeeCount: number;
  planStatus: "trial" | "active" | "expired";
  planType: "trial" | "starter" | "standard" | "yearly" | "custom";
  trialEndsAt: string | null;
  planEndsAt: string | null;
  createdAt: string;
}

type PlanId = "trial" | "starter" | "standard" | "yearly" | "custom";

interface FeatureRequestItem {
  id: string;
  sellerId: string;
  sellerBusinessName: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "reviewing" | "completed" | "rejected";
  adminNote: string;
  isReadByAdmin: boolean;
  createdAt: string;
}

const FR_PRIORITY_CFG = {
  low: { label: "Low", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/25" },
  medium: { label: "Medium", color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/25" },
  high: { label: "High", color: "text-rose-400", bg: "bg-rose-500/10", border: "border-rose-500/25" },
};

const FR_STATUS_CFG = {
  pending: { label: "Pending", color: "text-slate-400" },
  reviewing: { label: "Reviewing", color: "text-blue-400" },
  completed: { label: "Completed", color: "text-emerald-400" },
  rejected: { label: "Rejected", color: "text-red-400" },
};

const PLAN_OPTIONS: Array<{
  id: PlanId;
  label: string;
  sublabel?: string;
  priceBdt: number;
  days: number | null;
  color: string;
  border: string;
  activeBorder: string;
  activeBg: string;
}> = [
  {
    id: "trial",
    label: "Free Trial",
    sublabel: "30 Days",
    priceBdt: 0,
    days: 30,
    color: "text-emerald-300",
    border: "border-slate-700",
    activeBorder: "border-emerald-500",
    activeBg: "bg-emerald-500/10",
  },
  {
    id: "starter",
    label: "Monthly",
    priceBdt: 1200,
    days: 30,
    color: "text-blue-300",
    border: "border-slate-700",
    activeBorder: "border-blue-500",
    activeBg: "bg-blue-500/10",
  },
  {
    id: "standard",
    label: "Standard",
    priceBdt: 5400,
    days: 180,
    color: "text-violet-300",
    border: "border-slate-700",
    activeBorder: "border-violet-500",
    activeBg: "bg-violet-500/10",
  },
  {
    id: "yearly",
    label: "Enterprise",
    priceBdt: 6000,
    days: 365,
    color: "text-amber-300",
    border: "border-slate-700",
    activeBorder: "border-amber-500",
    activeBg: "bg-amber-500/10",
  },
  {
    id: "custom",
    label: "Custom Setup",
    sublabel: "One-time Setup",
    priceBdt: 10000,
    days: null,
    color: "text-rose-300",
    border: "border-slate-700",
    activeBorder: "border-rose-500",
    activeBg: "bg-rose-500/10",
  },
];

function computeExpiry(planId: PlanId, customExpiry: string): string | null {
  const plan = PLAN_OPTIONS.find(p => p.id === planId);
  if (!plan) return null;
  if (planId === "custom") {
    return customExpiry || null;
  }
  if (plan.days) {
    const d = new Date(Date.now() + plan.days * 24 * 60 * 60 * 1000);
    return d.toISOString().split("T")[0];
  }
  return null;
}

const EMPTY_ADD = {
  username: "", password: "", businessName: "", displayName: "",
  email: "", phone: "", dbType: "shared" as "shared" | "private", customMongoUri: "",
  planType: "trial" as PlanId, customExpiry: "",
};

const EMPTY_EDIT = {
  businessName: "", displayName: "", email: "", phone: "",
};

export default function SaasNetwork() {
  const { symbol, formatPrice } = useCurrency();
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_ADD);
  const [addShowPw, setAddShowPw] = useState(false);
  const [addShowUri, setAddShowUri] = useState(false);

  const [editSeller, setEditSeller] = useState<Seller | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_EDIT);

  const [deleteSeller, setDeleteSeller] = useState<Seller | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");

  const [impersonating, setImpersonating] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"sellers" | "offers" | "platform" | "reports" | "feature-requests" | "payments" | "transactions" | "settings">("sellers")
  const [profileId, setProfileId] = useState<string | null>(null);
  const [txStatusFilter, setTxStatusFilter] = useState<"" | "pending" | "approved" | "denied">("");
  const [frNotes, setFrNotes] = useState<Record<string, string>>({});
  const [frSaving, setFrSaving] = useState<Record<string, boolean>>({});
  const [denyModalOpen, setDenyModalOpen] = useState(false);
  const [denyTargetId, setDenyTargetId] = useState<string | null>(null);
  const [denyReason, setDenyReason] = useState("");
  const [settingsBkash, setSettingsBkash] = useState("");
  const [settingsNagad, setSettingsNagad] = useState("");
  const [settingsSaving, setSettingsSaving] = useState(false);

  const { data: sellers = [], isLoading, error } = useQuery<Seller[]>({
    queryKey: ["saas-sellers"],
    queryFn: () => apiFetch("/api/saas/sellers"),
  });

  const { data: featureRequests = [], isLoading: frLoading, refetch: refetchFR } = useQuery<FeatureRequestItem[]>({
    queryKey: ["saas-feature-requests"],
    queryFn: () => apiFetch("/api/saas/feature-requests"),
    enabled: activeTab === "feature-requests",
    refetchOnWindowFocus: false,
  });

  const { data: unreadData } = useQuery<{ count: number }>({
    queryKey: ["fr-unread-count"],
    queryFn: () => apiFetch("/api/saas/feature-requests/unread-count"),
    refetchInterval: 30000,
  });

  const { data: paymentRequests = [], isLoading: prLoading, refetch: refetchPR } = useQuery<any[]>({
    queryKey: ["saas-payment-requests"],
    queryFn: () => apiFetch("/api/saas/payment-requests"),
    enabled: activeTab === "payments",
    refetchOnWindowFocus: false,
  });

  const { data: prCountData } = useQuery<{ count: number }>({
    queryKey: ["pr-count"],
    queryFn: () => apiFetch("/api/saas/payment-requests/count"),
    refetchInterval: 30000,
  });
  const pendingPaymentCount = prCountData?.count ?? 0;

  const { data: profitData } = useQuery<{
    totalRevenue: number; totalApproved: number;
    thisMonthRevenue: number; thisMonthCount: number;
    thisWeekRevenue: number; thisWeekCount: number;
    lastMonthRevenue: number; lastMonthCount: number;
    pendingCount: number; deniedCount: number;
  }>({
    queryKey: ["saas-profit-overview"],
    queryFn: () => apiFetch("/api/saas/profit-overview"),
    refetchInterval: 60000,
  });

  const { data: txData, isLoading: txLoading } = useQuery<{
    transactions: any[]; total: number; page: number; pages: number;
  }>({
    queryKey: ["saas-transactions", txStatusFilter],
    queryFn: () => apiFetch(`/api/saas/transactions?status=${txStatusFilter}&limit=100`),
    enabled: activeTab === "transactions",
    refetchOnWindowFocus: false,
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/saas/payment-requests/${id}/approve`, { method: "PATCH" }),
    onSuccess: (data: any) => {
      const expiryDate = data?.planEndsAt
        ? new Date(data.planEndsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
        : "";
      const description = data?.wasExtended
        ? `Plan extended — new expiry: ${expiryDate}`
        : `Plan activated — expires: ${expiryDate}`;
      toast({ title: "Payment approved!", description });
      refetchPR();
      qc.invalidateQueries({ queryKey: ["pr-count"] });
      qc.invalidateQueries({ queryKey: ["saas-sellers"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const denyMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiFetch(`/api/saas/payment-requests/${id}/deny`, { method: "PATCH", body: JSON.stringify({ reason }) }),
    onSuccess: () => {
      toast({ title: "Payment denied.", description: "The seller has been notified." });
      setDenyModalOpen(false);
      setDenyTargetId(null);
      setDenyReason("");
      refetchPR();
      qc.invalidateQueries({ queryKey: ["pr-count"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const { data: currentPaymentNumbers } = useQuery<{ bkashNumber: string; nagadNumber: string }>({
    queryKey: ["saas-payment-numbers"],
    queryFn: () => apiFetch("/api/saas/settings/payment-numbers"),
    enabled: activeTab === "settings",
  });

  async function savePaymentNumbers() {
    setSettingsSaving(true);
    try {
      await apiFetch("/api/saas/settings/payment-numbers", {
        method: "PATCH",
        body: JSON.stringify({ bkashNumber: settingsBkash.trim(), nagadNumber: settingsNagad.trim() }),
      });
      qc.invalidateQueries({ queryKey: ["payment-numbers"] });
      qc.invalidateQueries({ queryKey: ["saas-payment-numbers"] });
      toast({ title: "Payment numbers saved!", description: "Sellers will now see the updated numbers." });
    } catch (e: any) {
      toast({ title: "Error saving", description: e.message, variant: "destructive" });
    } finally {
      setSettingsSaving(false);
    }
  }

  const totalSellers = sellers.length;
  const totalEmployees = sellers.reduce((s, x) => s + x.employeeCount, 0);
  const totalEstimated = sellers.reduce((s, x) => s + (x.estimatedCustomers || 0), 0);
  const suspendedCount = sellers.filter(s => s.suspended).length;

  const addMutation = useMutation({
    mutationFn: (body: typeof EMPTY_ADD) => apiFetch("/api/saas/sellers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["saas-sellers"] });
      setAddOpen(false);
      setAddForm(EMPTY_ADD);
      toast({ title: "Seller created", description: "The new seller account is ready." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: typeof EMPTY_EDIT }) =>
      apiFetch(`/api/saas/sellers/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["saas-sellers"] });
      setEditSeller(null);
      toast({ title: "Seller updated", description: "Changes saved successfully." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const suspendMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/saas/sellers/${id}/suspend`, { method: "PATCH" }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["saas-sellers"] });
      toast({
        title: data.suspended ? "Seller suspended" : "Seller reinstated",
        description: data.suspended
          ? `${data.businessName} has been suspended.`
          : `${data.businessName} is now active.`,
      });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/saas/sellers/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["saas-sellers"] });
      setDeleteSeller(null);
      setDeleteStep(1);
      setDeleteConfirmName("");
      toast({ title: "Seller deleted", description: "The seller and all their data have been removed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const impersonateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/saas/sellers/${id}/impersonate`, { method: "POST" }),
    onSuccess: (data, id) => {
      setImpersonating(id);
      const adminToken = getAuthToken()!;
      localStorage.setItem("saas_admin_token", adminToken);
      setAuthToken(data.token);
      toast({ title: `Entering as ${data.sellerName}`, description: "Redirecting to their dashboard…" });
      setTimeout(() => {
        qc.clear();
        setLocation("/dashboard");
      }, 800);
    },
    onError: (e: any) => {
      setImpersonating(null);
      toast({ title: "Error", description: e.message, variant: "destructive" });
    },
  });

  function openEdit(s: Seller) {
    setEditSeller(s);
    setEditForm({ businessName: s.businessName, displayName: s.displayName, email: s.email, phone: s.phone });
  }

  function openDelete(s: Seller) {
    setDeleteSeller(s);
    setDeleteStep(1);
    setDeleteConfirmName("");
  }

  function handleAddSubmit() {
    if (!addForm.username.trim() || !addForm.password.trim() || !addForm.businessName.trim()) {
      toast({ title: "Required fields missing", variant: "destructive" });
      return;
    }
    addMutation.mutate(addForm);
  }

  function handleEditSubmit() {
    if (!editSeller) return;
    editMutation.mutate({ id: editSeller.id, body: editForm });
  }

  function handleDeleteConfirm() {
    if (!deleteSeller) return;
    if (deleteStep === 1) { setDeleteStep(2); return; }
    if (deleteConfirmName.trim() !== deleteSeller.businessName.trim()) {
      toast({ title: "Name doesn't match", description: "Type the exact business name to confirm.", variant: "destructive" });
      return;
    }
    deleteMutation.mutate(deleteSeller.id);
  }

  async function handleFrUpdate(frId: string, status: string, note: string) {
    setFrSaving(s => ({ ...s, [frId]: true }));
    try {
      await apiFetch(`/api/saas/feature-requests/${frId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, adminNote: note }),
      });
      qc.invalidateQueries({ queryKey: ["saas-feature-requests"] });
      toast({ title: "Request updated", description: "Status and note saved." });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setFrSaving(s => ({ ...s, [frId]: false }));
    }
  }

  const unreadCount = unreadData?.count ?? 0;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
              <Globe size={20} className="text-violet-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">SaaS Network</h1>
              <p className="text-slate-400 text-sm">Master control panel for all platform sellers</p>
            </div>
          </div>
          <Button
            onClick={() => { setAddForm(EMPTY_ADD); setAddOpen(true); }}
            className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
          >
            <Plus size={15} /> Add New Seller
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total Sellers", value: totalSellers, icon: <Building2 size={15} className="text-indigo-400" />, color: "bg-indigo-500/15" },
            { label: "Total Employees", value: totalEmployees, icon: <Users size={15} className="text-green-400" />, color: "bg-green-500/15" },
            { label: "Est. Customers", value: totalEstimated.toLocaleString(), icon: <Database size={15} className="text-amber-400" />, color: "bg-amber-500/15" },
            { label: "Suspended", value: suspendedCount, icon: <ShieldAlert size={15} className="text-red-400" />, color: "bg-red-500/15" },
          ].map(({ label, value, icon, color }) => (
            <Card key={label} className="bg-slate-900/60 border-slate-800">
              <CardContent className="p-3 sm:p-4">
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg ${color} flex items-center justify-center shrink-0`}>{icon}</div>
                  <div>
                    <p className="text-slate-400 text-[11px]">{label}</p>
                    <p className="text-white text-xl font-bold leading-tight">{value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Profit Overview */}
        <div className="rounded-xl p-4 sm:p-5 space-y-4" style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--color-indigo-500) 8%, transparent), color-mix(in oklab, var(--color-violet-500) 5%, transparent))", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
          <div className="flex items-center gap-2">
            <TrendingUp size={15} className="text-indigo-400" />
            <span className="text-white font-semibold text-sm">Profit Overview</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "All-Time Revenue", value: formatPrice(profitData?.totalRevenue ?? 0, 0), sub: `${profitData?.totalApproved ?? 0} payments`, color: "text-emerald-400", icon: <ArrowUpRight size={13} className="text-emerald-400" /> },
              { label: "This Month", value: formatPrice(profitData?.thisMonthRevenue ?? 0, 0), sub: `${profitData?.thisMonthCount ?? 0} approved`, color: "text-indigo-300", icon: <TrendingUp size={13} className="text-indigo-300" /> },
              { label: "This Week", value: formatPrice(profitData?.thisWeekRevenue ?? 0, 0), sub: `${profitData?.thisWeekCount ?? 0} approved`, color: "text-violet-300", icon: <TrendingUp size={13} className="text-violet-300" /> },
              { label: "Last Month", value: formatPrice(profitData?.lastMonthRevenue ?? 0, 0), sub: `${profitData?.lastMonthCount ?? 0} approved`, color: "text-slate-300", icon: <TrendingUp size={13} className="text-slate-300" /> },
            ].map(({ label, value, sub, color, icon }) => (
              <div key={label} className="rounded-lg p-3" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-slate-500 text-[11px] uppercase tracking-wide">{label}</p>
                  {icon}
                </div>
                <p className={`font-bold text-lg leading-tight ${color}`}>{value}</p>
                <p className="text-slate-600 text-[11px] mt-0.5">{sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex flex-wrap gap-1 p-1 rounded-xl w-fit" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <button
            onClick={() => setActiveTab("sellers")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={activeTab === "sellers"
              ? { background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))", color: "#fff", boxShadow: "0 0 20px -4px color-mix(in oklab, var(--color-indigo-500) 50%, transparent)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <Building2 size={14} /> Registered Sellers
          </button>
          <button
            onClick={() => setActiveTab("offers")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={activeTab === "offers"
              ? { background: "linear-gradient(135deg, #d97706, #b45309)", color: "#fff", boxShadow: "0 0 20px -4px rgba(245,158,11,0.5)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <Gift size={14} /> Offers
          </button>
          <button
            onClick={() => setActiveTab("platform")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={activeTab === "platform"
              ? { background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))", color: "#fff", boxShadow: "0 0 20px -4px color-mix(in oklab, var(--color-indigo-500) 50%, transparent)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <SlidersHorizontal size={14} /> Plans & Rules
          </button>
          <button
            onClick={() => setActiveTab("reports")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={activeTab === "reports"
              ? { background: "linear-gradient(135deg, #0891b2, #0e7490)", color: "#fff", boxShadow: "0 0 20px -4px rgba(8,145,178,0.5)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <BarChart3 size={14} /> Reports
          </button>
          <button
            onClick={() => { setActiveTab("feature-requests"); qc.invalidateQueries({ queryKey: ["fr-unread-count"] }); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all relative"
            style={activeTab === "feature-requests"
              ? { background: "linear-gradient(135deg, #d97706, #b45309)", color: "#fff", boxShadow: "0 0 20px -4px rgba(245,158,11,0.5)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <MessageSquarePlus size={14} /> Feature Requests
            {unreadCount > 0 && activeTab !== "feature-requests" && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ background: "#ef4444" }}>
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("payments")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all relative"
            style={activeTab === "payments"
              ? { background: "linear-gradient(135deg, #059669, #047857)", color: "#fff", boxShadow: "0 0 20px -4px rgba(5,150,105,0.5)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <CreditCard size={14} /> Pending Payments
            {pendingPaymentCount > 0 && activeTab !== "payments" && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ background: "#ef4444" }}>
                {pendingPaymentCount > 9 ? "9+" : pendingPaymentCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("transactions")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={activeTab === "transactions"
              ? { background: "linear-gradient(135deg, var(--color-violet-600), #6d28d9)", color: "#fff", boxShadow: "0 0 20px -4px color-mix(in oklab, var(--color-violet-600) 50%, transparent)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <Receipt size={14} /> All Transactions
          </button>
          <button
            onClick={() => {
              setActiveTab("settings");
              setSettingsBkash("");
              setSettingsNagad("");
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={activeTab === "settings"
              ? { background: "linear-gradient(135deg, #374151, #1f2937)", color: "#fff", boxShadow: "0 0 20px -4px rgba(55,65,81,0.6)", border: "1px solid rgba(107,114,128,0.4)" }
              : { color: "rgba(148,163,184,0.8)" }}
          >
            <ServerIcon size={14} /> Settings
          </button>
        </div>

        {activeTab === "offers" && <SaasOffersPanel />}
        {activeTab === "platform" && <PlatformPanel />}
        {activeTab === "reports" && <ReportsPanel />}
        <SellerProfileDialog sellerId={profileId} onClose={() => setProfileId(null)} />

        {activeTab === "sellers" && (
        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3 px-4 sm:px-6">
            <CardTitle className="text-white text-base">Registered Sellers</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 size={24} className="animate-spin text-indigo-400" />
              </div>
            ) : error ? (
              <div className="text-center py-10 text-red-400 text-sm px-4">
                Access denied or error loading sellers.
              </div>
            ) : sellers.length === 0 ? (
              <div className="text-center py-12 text-slate-500 px-4">
                <Building2 size={32} className="mx-auto mb-2 opacity-30" />
                <p>No sellers registered yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                      <th className="text-left pb-2.5 pt-1 px-4 sm:px-6 font-semibold">Business</th>
                      <th className="text-left pb-2.5 pt-1 px-2 font-semibold">Contact</th>
                      <th className="text-left pb-2.5 pt-1 px-2 font-semibold hidden md:table-cell">DB</th>
                      <th className="text-left pb-2.5 pt-1 px-2 font-semibold hidden lg:table-cell">Plan</th>
                      <th className="text-right pb-2.5 pt-1 px-2 font-semibold hidden sm:table-cell">Staff</th>
                      <th className="text-right pb-2.5 pt-1 px-2 font-semibold hidden lg:table-cell">Joined</th>
                      <th className="text-right pb-2.5 pt-1 px-4 sm:px-6 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {sellers.map((seller) => (
                      <tr
                        key={seller.id}
                        className={`hover:bg-slate-800/30 transition-colors ${seller.suspended ? "opacity-60" : ""}`}
                      >
                        <td className="py-3 px-4 sm:px-6">
                          <div className="flex items-center gap-2">
                            {seller.isSuperAdmin && <Crown size={12} className="text-amber-400 shrink-0" />}
                            {seller.suspended && <Ban size={12} className="text-red-400 shrink-0" />}
                            <div>
                              <button type="button" onClick={() => setProfileId(seller.id)} className="text-white font-semibold text-[13px] leading-tight hover:text-indigo-300 hover:underline text-left" title="Open seller profile">
                                {seller.businessName || seller.displayName}
                              </button>
                              <p className="text-slate-500 text-[11px]">@{seller.username}</p>
                            </div>
                            {seller.suspended && (
                              <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-[10px] px-1.5 py-0 border">
                                Suspended
                              </Badge>
                            )}
                            {(seller as any).usesMainDb && (
                              <Badge title="This seller uses your main database, so it can see your customers. Move it to its own database." className="bg-red-500/15 text-red-300 border-red-500/40 text-[10px] px-1.5 py-0 border">Uses your main database</Badge>
                            )}
                            {(seller as any).approvalStatus === "pending" && (
                              <button type="button" onClick={() => setProfileId(seller.id)}>
                                <Badge className="bg-amber-500/15 text-amber-300 border-amber-500/30 text-[10px] px-1.5 py-0 border">Needs approval</Badge>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2">
                          {seller.email ? (
                            <p className="text-slate-400 text-xs truncate max-w-[160px]">{seller.email}</p>
                          ) : (
                            <span className="text-slate-600 text-xs">—</span>
                          )}
                          {seller.phone && <p className="text-slate-500 text-[11px]">{seller.phone}</p>}
                        </td>
                        <td className="py-3 px-2 hidden md:table-cell">
                          <Badge
                            className={`text-[10px] px-1.5 py-0 border ${
                              seller.dbType === "private"
                                ? "bg-violet-500/15 text-violet-400 border-violet-500/30"
                                : "bg-slate-700/50 text-slate-400 border-slate-600/40"
                            }`}
                          >
                            {seller.dbType === "private" ? (
                              <><ServerIcon size={9} className="mr-1" />Private</>
                            ) : (
                              "Shared"
                            )}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 hidden lg:table-cell">
                          <div className="flex flex-col gap-0.5">
                            <Badge
                              className={`text-[10px] px-1.5 py-0 border w-fit ${
                                seller.planStatus === "active"
                                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                  : seller.planStatus === "trial"
                                  ? "bg-blue-500/15 text-blue-400 border-blue-500/30"
                                  : "bg-red-500/15 text-red-400 border-red-500/30"
                              }`}
                            >
                              {seller.planStatus === "active" ? (
                                <><CheckCircle2 size={8} className="mr-1" />Active</>
                              ) : seller.planStatus === "trial" ? (
                                <><Clock size={8} className="mr-1" />Trial</>
                              ) : (
                                <><Ban size={8} className="mr-1" />Expired</>
                              )}
                            </Badge>
                            <span className="text-[10px] text-slate-500 capitalize">
                              {seller.planType === "trial" ? "Free Trial" :
                               seller.planType === "starter" ? "Monthly" :
                               seller.planType === "standard" ? "Standard 6M" :
                               seller.planType === "yearly" ? "Enterprise 12M" :
                               "Custom"}
                            </span>
                            {seller.planEndsAt && (
                              <span className="text-[10px] text-slate-600">
                                Until {format(new Date(seller.planEndsAt), "MMM d, yy")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right hidden sm:table-cell">
                          <span className="text-slate-300 text-xs">{seller.employeeCount}</span>
                        </td>
                        <td className="py-3 px-2 text-right hidden lg:table-cell">
                          <span className="text-slate-500 text-xs">
                            {format(new Date(seller.createdAt), "MMM d, yyyy")}
                          </span>
                        </td>
                        <td className="py-3 px-4 sm:px-6">
                          <div className="flex items-center justify-end gap-1">
                            {!seller.isSuperAdmin && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-500 hover:text-indigo-400 hover:bg-indigo-500/10"
                                title={`Login as ${seller.businessName}`}
                                disabled={!!impersonating || seller.suspended}
                                onClick={() => impersonateMutation.mutate(seller.id)}
                              >
                                {impersonating === seller.id
                                  ? <Loader2 size={13} className="animate-spin" />
                                  : <LogIn size={13} />}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-slate-500 hover:text-amber-400 hover:bg-amber-500/10"
                              title="Edit seller"
                              onClick={() => openEdit(seller)}
                            >
                              <Pencil size={13} />
                            </Button>
                            {!seller.isSuperAdmin && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className={`h-7 w-7 ${seller.suspended
                                  ? "text-green-400 hover:text-green-300 hover:bg-green-500/10"
                                  : "text-slate-500 hover:text-orange-400 hover:bg-orange-500/10"
                                }`}
                                title={seller.suspended ? "Unsuspend seller" : "Suspend seller"}
                                disabled={suspendMutation.isPending}
                                onClick={() => suspendMutation.mutate(seller.id)}
                              >
                                {seller.suspended ? <Unlock size={13} /> : <Lock size={13} />}
                              </Button>
                            )}
                            {!seller.isSuperAdmin && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-500 hover:text-red-400 hover:bg-red-500/10"
                                title="Delete seller"
                                onClick={() => openDelete(seller)}
                              >
                                <Trash2 size={13} />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        )}

        {activeTab === "feature-requests" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400 flex items-center gap-2">
              <MessageSquarePlus size={14} />
              {frLoading ? "Loading…" : `${featureRequests.length} request${featureRequests.length !== 1 ? "s" : ""}`}
            </p>
            <button onClick={() => refetchFR()} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors">
              <RotateCcw size={12} /> Refresh
            </button>
          </div>

          {frLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
              <Loader2 size={18} className="animate-spin" /> Loading feature requests…
            </div>
          ) : featureRequests.length === 0 ? (
            <Card style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.08)" }}>
              <CardContent className="flex flex-col items-center justify-center py-14 gap-3">
                <MessageSquarePlus size={28} className="text-slate-600" />
                <p className="text-slate-500 text-sm">No feature requests submitted yet.</p>
              </CardContent>
            </Card>
          ) : (
            featureRequests.map((fr) => {
              const priCfg = FR_PRIORITY_CFG[fr.priority];
              const localNote = frNotes[fr.id] ?? fr.adminNote;
              const isSaving = frSaving[fr.id] ?? false;
              return (
                <Card key={fr.id} style={{ background: "rgba(255,255,255,0.025)", border: fr.isReadByAdmin ? "1px solid rgba(255,255,255,0.07)" : "1px solid color-mix(in oklab, var(--color-indigo-500) 35%, transparent)" }}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-white text-sm">{fr.title}</p>
                          {!fr.isReadByAdmin && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)", color: "var(--color-indigo-400)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 40%, transparent)" }}>New</span>
                          )}
                        </div>
                        <p className="text-xs text-amber-400 mt-0.5 font-medium">{fr.sellerBusinessName}</p>
                        {fr.description && (
                          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{fr.description}</p>
                        )}
                        <p className="text-[11px] text-slate-600 mt-1.5">{format(new Date(fr.createdAt), "MMM d, yyyy 'at' h:mm a")}</p>
                      </div>
                      <div className="shrink-0">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${priCfg.bg} ${priCfg.color} ${priCfg.border}`}>
                          {priCfg.label}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Status</label>
                        <Select
                          value={fr.status}
                          onValueChange={(val) => handleFrUpdate(fr.id, val, localNote)}
                        >
                          <SelectTrigger className="bg-slate-800/70 border-slate-700 text-white text-sm h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-slate-900 border-slate-700">
                            {(Object.entries(FR_STATUS_CFG) as [string, { label: string; color: string }][]).map(([k, v]) => (
                              <SelectItem key={k} value={k} className={`${v.color} text-sm focus:bg-slate-800`}>{v.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Admin Note</label>
                        <div className="flex gap-2">
                          <Textarea
                            value={localNote}
                            onChange={e => setFrNotes(n => ({ ...n, [fr.id]: e.target.value }))}
                            placeholder="Leave a note for the seller…"
                            className="bg-slate-800/70 border-slate-700 text-white text-xs resize-none h-9 min-h-0 py-2"
                            rows={1}
                          />
                          <Button
                            size="sm"
                            onClick={() => handleFrUpdate(fr.id, fr.status, localNote)}
                            disabled={isSaving}
                            className="shrink-0 h-9 px-3 bg-indigo-600 hover:bg-indigo-700 text-white"
                          >
                            {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
        )}

        {activeTab === "payments" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400 flex items-center gap-2">
              <CreditCard size={14} />
              {prLoading ? "Loading…" : `${paymentRequests.length} pending payment${paymentRequests.length !== 1 ? "s" : ""}`}
            </p>
            <button onClick={() => refetchPR()} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors">
              <RotateCcw size={12} /> Refresh
            </button>
          </div>

          {prLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
              <Loader2 size={18} className="animate-spin" /> Loading payment requests…
            </div>
          ) : paymentRequests.length === 0 ? (
            <Card style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.08)" }}>
              <CardContent className="flex flex-col items-center justify-center py-14 gap-3">
                <CreditCard size={28} className="text-slate-600" />
                <p className="text-slate-500 text-sm">No pending payment requests.</p>
              </CardContent>
            </Card>
          ) : (
            paymentRequests.map((pr: any) => (
              <Card key={pr.id} style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(5,150,105,0.25)" }}>
                <CardContent className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-white text-sm">{pr.businessName}</span>
                        <Badge className="text-[10px] capitalize" style={{ background: pr.method === "bkash" ? "rgba(226,19,110,0.15)" : "rgba(242,101,34,0.15)", color: pr.method === "bkash" ? "#E2136E" : "#F26522", border: `1px solid ${pr.method === "bkash" ? "rgba(226,19,110,0.3)" : "rgba(242,101,34,0.3)"}` }}>
                          <Smartphone size={9} className="mr-1" />{pr.method}
                        </Badge>
                        <Badge className="text-[10px] capitalize bg-indigo-500/10 text-indigo-300 border border-indigo-500/25">
                          {pr.offerTitle ? `${pr.offerTitle} (offer, ${pr.durationDays} days)` : `${pr.planType} plan`}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs text-slate-400">
                        <span className="flex items-center gap-1"><Smartphone size={11} /> {pr.senderNumber}</span>
                        <span className="flex items-center gap-1 font-mono font-medium text-slate-300">TrxID: {pr.trxId}</span>
                        <span className="flex items-center gap-1"><Clock size={11} /> {new Date(pr.submittedAt).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" })}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        disabled={approveMutation.isPending}
                        onClick={() => approveMutation.mutate(pr.id)}
                        className="gap-1.5 font-semibold text-xs h-8"
                        style={{ background: "linear-gradient(135deg,#059669,#047857)", color: "#fff" }}
                      >
                        {approveMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setDenyTargetId(pr.id); setDenyReason(""); setDenyModalOpen(true); }}
                        className="gap-1.5 font-semibold text-xs h-8 border-red-500/40 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                      >
                        <X size={12} /> Deny
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
        )}

        {activeTab === "transactions" && (
        <div className="space-y-4">
          {/* Filter bar */}
          <div className="flex items-center gap-2 flex-wrap">
            <Filter size={14} className="text-slate-500" />
            {(["", "approved", "pending", "denied"] as const).map((s) => {
              const label = s === "" ? "All" : s === "approved" ? "Approved" : s === "pending" ? "Pending" : "Denied";
              const active = txStatusFilter === s;
              return (
                <button
                  key={s}
                  onClick={() => setTxStatusFilter(s)}
                  className="px-3 py-1 rounded-lg text-xs font-semibold transition-all"
                  style={active
                    ? { background: s === "approved" ? "rgba(5,150,105,0.2)" : s === "pending" ? "rgba(245,158,11,0.2)" : s === "denied" ? "rgba(239,68,68,0.2)" : "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)", color: s === "approved" ? "#10b981" : s === "pending" ? "#f59e0b" : s === "denied" ? "#ef4444" : "var(--color-indigo-400)", border: `1px solid ${s === "approved" ? "rgba(5,150,105,0.4)" : s === "pending" ? "rgba(245,158,11,0.4)" : s === "denied" ? "rgba(239,68,68,0.4)" : "color-mix(in oklab, var(--color-indigo-500) 40%, transparent)"}` }
                    : { color: "rgba(148,163,184,0.7)", border: "1px solid rgba(255,255,255,0.06)" }
                  }
                >
                  {label}
                </button>
              );
            })}
            <span className="ml-auto text-xs text-slate-500">{txData?.total ?? 0} records</span>
          </div>

          {txLoading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
              <Loader2 size={18} className="animate-spin" /> Loading transactions…
            </div>
          ) : !txData?.transactions.length ? (
            <Card style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.08)" }}>
              <CardContent className="flex flex-col items-center justify-center py-14 gap-3">
                <Receipt size={28} className="text-slate-600" />
                <p className="text-slate-500 text-sm">No transactions found.</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-slate-900/60 border-slate-800">
              <CardContent className="px-0 pb-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                        <th className="text-left pb-2.5 pt-3 px-4 sm:px-6 font-semibold">Date</th>
                        <th className="text-left pb-2.5 pt-3 px-2 font-semibold">Seller</th>
                        <th className="text-left pb-2.5 pt-3 px-2 font-semibold hidden sm:table-cell">Plan</th>
                        <th className="text-right pb-2.5 pt-3 px-2 font-semibold">Amount</th>
                        <th className="text-left pb-2.5 pt-3 px-2 font-semibold hidden md:table-cell">Method</th>
                        <th className="text-left pb-2.5 pt-3 px-2 font-semibold hidden lg:table-cell">TrxID</th>
                        <th className="text-right pb-2.5 pt-3 px-4 sm:px-6 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {txData.transactions.map((tx: any) => {
                        const stColors = {
                          approved: { bg: "rgba(5,150,105,0.12)", color: "#10b981", border: "rgba(5,150,105,0.3)", icon: <CheckCircle2 size={10} /> },
                          pending:  { bg: "rgba(245,158,11,0.12)", color: "#f59e0b", border: "rgba(245,158,11,0.3)", icon: <Clock size={10} /> },
                          denied:   { bg: "rgba(239,68,68,0.12)", color: "#ef4444", border: "rgba(239,68,68,0.3)", icon: <XCircle size={10} /> },
                        };
                        const stCfg = stColors[tx.status as keyof typeof stColors] ?? stColors.pending;
                        const mColor = tx.method === "bkash" ? { color: "#E2136E", bg: "rgba(226,19,110,0.1)", border: "rgba(226,19,110,0.3)" } : { color: "#F26522", bg: "rgba(242,101,34,0.1)", border: "rgba(242,101,34,0.3)" };
                        return (
                          <tr key={tx.id} className="hover:bg-slate-800/25 transition-colors">
                            <td className="py-3 px-4 sm:px-6 whitespace-nowrap">
                              <p className="text-slate-200 text-xs font-medium">{format(new Date(tx.submittedAt), "dd MMM yyyy")}</p>
                              <p className="text-slate-600 text-[11px]">{format(new Date(tx.submittedAt), "h:mm a")}</p>
                            </td>
                            <td className="py-3 px-2">
                              <span className="text-slate-200 text-xs font-medium">{tx.businessName}</span>
                            </td>
                            <td className="py-3 px-2 hidden sm:table-cell">
                              <span className="text-slate-400 text-xs capitalize">{tx.planType}</span>
                            </td>
                            <td className="py-3 px-2 text-right">
                              <span className="text-white font-bold text-sm font-mono">{formatPrice(tx.amount ?? 0, 0)}</span>
                            </td>
                            <td className="py-3 px-2 hidden md:table-cell">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize" style={{ background: mColor.bg, color: mColor.color, border: `1px solid ${mColor.border}` }}>
                                <Smartphone size={9} /> {tx.method}
                              </span>
                            </td>
                            <td className="py-3 px-2 hidden lg:table-cell">
                              <span className="font-mono text-xs text-slate-500">{tx.trxId}</span>
                            </td>
                            <td className="py-3 px-4 sm:px-6 text-right">
                              <div className="flex flex-col items-end gap-1">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize whitespace-nowrap" style={{ background: stCfg.bg, color: stCfg.color, border: `1px solid ${stCfg.border}` }}>
                                  {stCfg.icon} {tx.status}
                                </span>
                                {tx.status === "denied" && tx.denialReason && (
                                  <span className="text-[10px] text-red-400 max-w-[140px] text-right leading-tight">{tx.denialReason}</span>
                                )}
                                {tx.status === "approved" && tx.approvedAt && (
                                  <span className="text-[10px] text-slate-600">{format(new Date(tx.approvedAt), "dd MMM yyyy")}</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
        )}

        {activeTab === "settings" && (
        <div className="space-y-5 max-w-2xl">
          <div>
            <h2 className="text-white font-bold text-lg mb-1">Payment Settings</h2>
            <p className="text-slate-400 text-sm">Configure bKash and Nagad numbers. Sellers will see these dynamically on their payment page.</p>
          </div>

          <Card style={{ background: "color-mix(in oklab, var(--color-slate-950) 70%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
            <CardContent className="p-5 space-y-5">
              {/* bKash */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0" style={{ background: "#E2136E", color: "#fff" }}>bK</div>
                  <div>
                    <p className="text-white font-semibold text-sm">bKash Number</p>
                    <p className="text-slate-500 text-xs">Personal account sellers send payment to</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Input
                    placeholder="e.g. 01712345678"
                    value={settingsBkash !== "" ? settingsBkash : (currentPaymentNumbers?.bkashNumber || "")}
                    onChange={e => setSettingsBkash(e.target.value)}
                    onFocus={() => { if (!settingsBkash) setSettingsBkash(currentPaymentNumbers?.bkashNumber || ""); }}
                    className="bg-slate-800/60 border-slate-700 text-white text-sm h-11 rounded-xl font-mono focus:border-pink-500/60 flex-1"
                    maxLength={20}
                  />
                  {currentPaymentNumbers?.bkashNumber && (
                    <span className="text-[11px] text-slate-500 shrink-0 whitespace-nowrap">
                      Current: <span className="font-mono text-slate-400">{currentPaymentNumbers.bkashNumber}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-800" />

              {/* Nagad */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0" style={{ background: "#F26522", color: "#fff" }}>Ng</div>
                  <div>
                    <p className="text-white font-semibold text-sm">Nagad Number</p>
                    <p className="text-slate-500 text-xs">Personal account sellers send payment to</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Input
                    placeholder="e.g. 01812345678"
                    value={settingsNagad !== "" ? settingsNagad : (currentPaymentNumbers?.nagadNumber || "")}
                    onChange={e => setSettingsNagad(e.target.value)}
                    onFocus={() => { if (!settingsNagad) setSettingsNagad(currentPaymentNumbers?.nagadNumber || ""); }}
                    className="bg-slate-800/60 border-slate-700 text-white text-sm h-11 rounded-xl font-mono focus:border-orange-500/60 flex-1"
                    maxLength={20}
                  />
                  {currentPaymentNumbers?.nagadNumber && (
                    <span className="text-[11px] text-slate-500 shrink-0 whitespace-nowrap">
                      Current: <span className="font-mono text-slate-400">{currentPaymentNumbers.nagadNumber}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-1">
                <Button
                  onClick={savePaymentNumbers}
                  disabled={settingsSaving}
                  className="gap-2 font-semibold"
                  style={{ background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))", color: "#fff", boxShadow: "0 0 20px -4px color-mix(in oklab, var(--color-indigo-500) 45%, transparent)" }}
                >
                  {settingsSaving ? (
                    <><Loader2 size={14} className="animate-spin" /> Saving…</>
                  ) : (
                    <><CheckCircle2 size={14} /> Save Payment Numbers</>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="rounded-xl p-4 flex items-start gap-3" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 6%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 15%, transparent)" }}>
            <AlertCircle size={15} className="text-indigo-400 mt-0.5 shrink-0" />
            <p className="text-slate-400 text-xs leading-relaxed">
              Changes take effect immediately. Sellers on the payment page will see the updated numbers the next time they load or refresh. Make sure both numbers are correct before saving.
            </p>
          </div>
        </div>
        )}
      </div>

      {/* ── DENY PAYMENT MODAL ── */}
      <Dialog open={denyModalOpen} onOpenChange={setDenyModalOpen}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2 text-base">
              <X size={16} className="text-red-400" /> Deny Payment
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <p className="text-slate-400 text-sm">Provide a reason so the seller knows what to fix before re-submitting.</p>
            <div className="space-y-1.5">
              <Label className="text-slate-300 text-xs">Denial Reason *</Label>
              <Input
                placeholder="e.g. Wrong TrxID, amount mismatch, unrecognised number…"
                value={denyReason}
                onChange={e => setDenyReason(e.target.value)}
                className="bg-slate-800 border-slate-700 text-white text-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setDenyModalOpen(false)} className="text-slate-400 hover:text-white">Cancel</Button>
            <Button
              disabled={!denyReason.trim() || denyMutation.isPending}
              onClick={() => { if (denyTargetId && denyReason.trim()) denyMutation.mutate({ id: denyTargetId, reason: denyReason.trim() }); }}
              className="gap-1.5 bg-red-600 hover:bg-red-700 text-white"
            >
              {denyMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
              Confirm Denial
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── ADD SELLER MODAL ── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Plus size={16} className="text-indigo-400" /> Add New Seller
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Username *</Label>
                <Input
                  placeholder="e.g. johnseller"
                  value={addForm.username}
                  onChange={e => setAddForm(f => ({ ...f, username: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Password *</Label>
                <div className="relative">
                  <Input
                    type={addShowPw ? "text" : "password"}
                    placeholder="Min. 6 characters"
                    value={addForm.password}
                    onChange={e => setAddForm(f => ({ ...f, password: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-white text-sm pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setAddShowPw(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  >
                    {addShowPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Business Name *</Label>
                <Input
                  placeholder="e.g. John's Shop"
                  value={addForm.businessName}
                  onChange={e => setAddForm(f => ({ ...f, businessName: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Display Name</Label>
                <Input
                  placeholder="Defaults to business name"
                  value={addForm.displayName}
                  onChange={e => setAddForm(f => ({ ...f, displayName: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Email</Label>
                <Input
                  type="email"
                  placeholder="seller@email.com"
                  value={addForm.email}
                  onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Phone</Label>
                <Input
                  placeholder="+880..."
                  value={addForm.phone}
                  onChange={e => setAddForm(f => ({ ...f, phone: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-xs">Database Type</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAddForm(f => ({ ...f, dbType: "shared" }))}
                  className={`rounded-lg border p-3 text-left transition-all ${
                    addForm.dbType === "shared"
                      ? "border-indigo-500 bg-indigo-500/10"
                      : "border-slate-700 bg-slate-800/50 hover:border-slate-600"
                  }`}
                >
                  <p className={`text-xs font-semibold ${addForm.dbType === "shared" ? "text-indigo-300" : "text-slate-300"}`}>
                    Shared (Default)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Uses your main system database</p>
                </button>
                <button
                  type="button"
                  onClick={() => setAddForm(f => ({ ...f, dbType: "private" }))}
                  className={`rounded-lg border p-3 text-left transition-all ${
                    addForm.dbType === "private"
                      ? "border-violet-500 bg-violet-500/10"
                      : "border-slate-700 bg-slate-800/50 hover:border-slate-600"
                  }`}
                >
                  <p className={`text-xs font-semibold ${addForm.dbType === "private" ? "text-violet-300" : "text-slate-300"}`}>
                    Private (Isolated)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Seller provides their own MongoDB URI</p>
                </button>
              </div>
            </div>

            {addForm.dbType === "private" && (
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">MongoDB URI *</Label>
                <div className="relative">
                  <Input
                    type={addShowUri ? "text" : "password"}
                    placeholder="mongodb+srv://..."
                    value={addForm.customMongoUri}
                    onChange={e => setAddForm(f => ({ ...f, customMongoUri: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-white text-sm font-mono pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setAddShowUri(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  >
                    {addShowUri ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">The seller's isolated MongoDB Atlas cluster URI.</p>
              </div>
            )}

            {/* ── Assign Plan ── */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-xs flex items-center gap-1.5">
                <Zap size={11} className="text-indigo-400" /> Assign Plan
              </Label>
              <div className="grid grid-cols-1 gap-1.5">
                {PLAN_OPTIONS.map((plan) => {
                  const active = addForm.planType === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setAddForm(f => ({ ...f, planType: plan.id, customExpiry: "" }))}
                      className={`rounded-lg border p-2.5 text-left transition-all flex items-center justify-between gap-2 ${
                        active
                          ? `${plan.activeBorder} ${plan.activeBg}`
                          : "border-slate-700 bg-slate-800/50 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ background: active ? "currentColor" : "rgba(148,163,184,0.3)" }}
                        />
                        <p className={`text-xs font-semibold truncate ${active ? plan.color : "text-slate-300"}`}>
                          {plan.label}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{plan.sublabel || formatPrice(plan.priceBdt, 0)}</p>
                      </div>
                      {active && (
                        <span className={`text-[10px] font-bold shrink-0 ${plan.color}`}>✓ Selected</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Custom expiry date picker */}
              {addForm.planType === "custom" && (
                <div className="space-y-1.5 mt-1">
                  <Label className="text-slate-300 text-xs flex items-center gap-1.5">
                    <Calendar size={11} /> Custom Expiry Date
                    <span className="text-slate-500">(leave blank for lifetime)</span>
                  </Label>
                  <Input
                    type="date"
                    value={addForm.customExpiry}
                    min={new Date().toISOString().split("T")[0]}
                    onChange={e => setAddForm(f => ({ ...f, customExpiry: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-white text-sm"
                  />
                </div>
              )}

              {/* Computed expiry preview */}
              {addForm.planType !== "custom" && (
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-800/40 border border-slate-700/50">
                  <Clock size={11} className="text-slate-500 shrink-0" />
                  <p className="text-[11px] text-slate-400">
                    Plan expires:{" "}
                    <span className="text-slate-200 font-semibold">
                      {(() => {
                        const expiry = computeExpiry(addForm.planType, addForm.customExpiry);
                        if (!expiry) return "—";
                        return format(new Date(expiry), "MMM d, yyyy");
                      })()}
                    </span>
                    {addForm.planType === "trial" && (
                      <span className="text-slate-500"> · Free trial</span>
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAddOpen(false)} className="border-slate-700 text-slate-300">
              Cancel
            </Button>
            <Button
              onClick={handleAddSubmit}
              disabled={addMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2"
            >
              {addMutation.isPending && <Loader2 size={14} className="animate-spin" />}
              Create Seller
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── EDIT SELLER MODAL ── */}
      <Dialog open={!!editSeller} onOpenChange={v => !v && setEditSeller(null)}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Pencil size={15} className="text-amber-400" /> Edit Seller
            </DialogTitle>
          </DialogHeader>
          {editSeller && (
            <div className="space-y-3 py-1">
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Business Name</Label>
                <Input
                  value={editForm.businessName}
                  onChange={e => setEditForm(f => ({ ...f, businessName: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Display Name</Label>
                <Input
                  value={editForm.displayName}
                  onChange={e => setEditForm(f => ({ ...f, displayName: e.target.value }))}
                  className="bg-slate-800 border-slate-700 text-white text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-slate-300 text-xs">Email</Label>
                  <Input
                    type="email"
                    value={editForm.email}
                    onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-white text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300 text-xs">Phone</Label>
                  <Input
                    value={editForm.phone}
                    onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))}
                    className="bg-slate-800 border-slate-700 text-white text-sm"
                  />
                </div>
              </div>
              <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-3">
                <p className="text-[11px] text-slate-500">
                  <span className="text-slate-400 font-medium">Username:</span> @{editSeller.username} &nbsp;·&nbsp;
                  <span className="text-slate-400 font-medium">DB:</span>{" "}
                  {editSeller.dbType === "private" ? "Private (Isolated)" : "Shared"}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Username and database type cannot be changed after creation.
                </p>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditSeller(null)} className="border-slate-700 text-slate-300">
              Cancel
            </Button>
            <Button
              onClick={handleEditSubmit}
              disabled={editMutation.isPending}
              className="bg-amber-600 hover:bg-amber-700 text-white gap-2"
            >
              {editMutation.isPending && <Loader2 size={14} className="animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DELETE SELLER MODAL ── */}
      <Dialog open={!!deleteSeller} onOpenChange={v => !v && (setDeleteSeller(null), setDeleteStep(1), setDeleteConfirmName(""))}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Trash2 size={15} className="text-red-400" />
              {deleteStep === 1 ? "Delete Seller" : "Final Confirmation"}
            </DialogTitle>
          </DialogHeader>
          {deleteSeller && (
            <div className="space-y-4 py-1">
              {deleteStep === 1 ? (
                <>
                  <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 space-y-2">
                    <p className="text-white font-semibold text-sm">
                      You are about to permanently delete:
                    </p>
                    <p className="text-red-300 font-bold">{deleteSeller.businessName}</p>
                    <p className="text-slate-400 text-xs">@{deleteSeller.username} · {deleteSeller.employeeCount} employees</p>
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-400">
                    <p className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-red-400" /> All subscriptions and customer data will be wiped</p>
                    <p className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-red-400" /> All employee accounts will be deleted</p>
                    <p className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-red-400" /> This action <strong className="text-red-400">cannot be undone</strong></p>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-400 text-sm">
                    Type the seller's business name to confirm permanent deletion:
                  </p>
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500">
                      Type: <strong className="text-white font-mono">{deleteSeller.businessName}</strong>
                    </p>
                    <Input
                      placeholder="Type the exact business name…"
                      value={deleteConfirmName}
                      onChange={e => setDeleteConfirmName(e.target.value)}
                      className="bg-slate-800 border-red-500/40 text-white text-sm"
                      autoFocus
                    />
                  </div>
                </>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => { setDeleteSeller(null); setDeleteStep(1); setDeleteConfirmName(""); }}
              className="border-slate-700 text-slate-300"
            >
              Cancel
            </Button>
            <Button
              onClick={handleDeleteConfirm}
              disabled={deleteMutation.isPending || (deleteStep === 2 && deleteConfirmName.trim() !== deleteSeller?.businessName.trim())}
              className="bg-red-600 hover:bg-red-700 text-white gap-2"
            >
              {deleteMutation.isPending && <Loader2 size={14} className="animate-spin" />}
              {deleteStep === 1 ? "Continue →" : "Delete Permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
