import { LoadError } from "@/components/load-error";
import { recordMatches } from "@/lib/search";
import { useGetFinanceRecords, getGetFinanceRecordsQueryKey, useCreateExpense, useDeleteExpense, useDeleteFinanceRecord } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useCurrency } from "@/contexts/currency-context";
import { useLocation } from "wouter";
import { useEffect, useState, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { format, startOfMonth, subMonths } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ArrowUpRight, RefreshCcw, TrendingUp, TrendingDown, DollarSign, Plus, Trash2, Search, Download, ChevronLeft, ChevronRight, Calculator, X, Delete, Users, Phone, Edit2, Eye, Handshake, Banknote, Receipt, History, ShieldCheck, CreditCard, CheckCircle2, AlertTriangle, ImageDown, Lock, Zap, Crown, CircleDollarSign, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { getAuthToken } from "@/lib/auth";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
  LineChart, Line, AreaChart, Area,
} from "recharts";

const RECORDS_PER_PAGE = 20;

type PartnerData = {
  id: string;
  name: string;
  contact: string;
  productShares: Record<string, number>;
  createdAt: string;
};

type PartnerReport = {
  partner: { id: string; name: string; contact: string; productShares: Record<string, number> };
  totalRevenue: number;
  totalPartnerShare: number;
  transactions: Array<{ id: string; date: string; customerName: string; product: string; revenue: number; sharePercent: number; partnerShare: number; partnerShareSettled?: boolean; customerPaymentStatus?: "Paid" | "Unpaid" }>;
};

type PayoutPartner = {
  id: string; name: string; contact: string;
  productShares: Record<string, number>;
  earnedAllTime: number; earnedThisMonth: number;
  settledAllTime?: number; pendingAllTime?: number; paidAllTime: number; balance: number;
};

type PartnerPayment = {
  id: string; amount: number; note: string; method: string; date: string; createdAt: string;
};

type IntegrityViolation = {
  recordId: string; date: string; customerName: string; product: string;
  revenue: number; totalPartnerSharePct: number; totalPartnerShareAmt: number;
  adminProfit: number; errorTypes: string[];
};
type ProductWarning = {
  product: string; totalSharePct: number; breakdown: Array<{ partnerName: string; pct: number }>;
  errorType: "over_allocated";
};
type IntegrityCheckData = {
  hasIssues: boolean; totalRecords: number; totalViolations: number; isBalanced: boolean;
  grandTotalRevenue: number; grandTotalPartnerShare: number; grandTotalAdminProfit: number;
  sumOfIndividualBalances: number; globalBalance: number; balancesCoherent: boolean;
  productWarnings: ProductWarning[]; violations: IntegrityViolation[];
};

const PAYMENT_METHODS = ["Cash", "bKash", "Nagad", "Rocket", "Bank Transfer", "Other"];

const CHART_COLORS = ["#3b82f6", "#60a5fa", "var(--color-violet-500)", "#06b6d4", "#10b981", "#ec4899", "#f59e0b", "#84cc16"];

const CATEGORY_LABELS: Record<string, string> = {
  ad_cost: "Ad Cost",
  account_buying: "Account Buying",
  tools: "Tools & Software",
  other: "Other",
};

function FinanceCalculator() {
  const [open, setOpen] = useState(false);
  const [display, setDisplay] = useState("0");
  const [expr, setExpr] = useState("");
  const [fresh, setFresh] = useState(false);

  function press(btn: string) {
    if (btn === "C") { setDisplay("0"); setExpr(""); setFresh(false); return; }
    if (btn === "←") { setDisplay(d => d.length <= 1 ? "0" : d.slice(0, -1)); return; }
    if (btn === "=") {
      const full = expr + display;
      try {
        // eslint-disable-next-line no-new-func
        const result = Function(`"use strict"; return (${full.replace(/×/g, "*").replace(/÷/g, "/")})`)();
        const rounded = +parseFloat(String(result)).toFixed(10);
        setDisplay(String(rounded));
        setExpr("");
        setFresh(true);
      } catch { setDisplay("Error"); setExpr(""); setFresh(true); }
      return;
    }
    if (["+", "-", "×", "÷"].includes(btn)) {
      setExpr(expr + display + btn);
      setDisplay("0");
      setFresh(false);
      return;
    }
    if (btn === "%") {
      setDisplay(d => String(parseFloat(d) / 100));
      return;
    }
    if (fresh) {
      setDisplay(btn === "." ? "0." : btn);
      setFresh(false);
      return;
    }
    if (btn === "." && display.includes(".")) return;
    setDisplay(d => (d === "0" && btn !== ".") ? btn : d + btn);
  }

  const BUTTON_ROWS = [
    ["C", "←", "%", "÷"],
    ["7", "8", "9", "×"],
    ["4", "5", "6", "-"],
    ["1", "2", "3", "+"],
    [".", "0", "="],
  ];

  const isOp = (b: string) => ["÷", "×", "-", "+"].includes(b);
  const isEq = (b: string) => b === "=";
  const isClear = (b: string) => b === "C";

  return (
    <div className="fixed bottom-6 right-5 z-50 flex flex-col items-end gap-2">
      {open && (
        <div
          className="rounded-2xl overflow-hidden shadow-2xl"
          style={{
            width: 256,
            background: "color-mix(in oklab, var(--color-slate-950) 97%, transparent)",
            border: "1px solid color-mix(in oklab, var(--color-indigo-500) 35%, transparent)",
            backdropFilter: "blur(20px)",
            boxShadow: "0 0 60px -10px color-mix(in oklab, var(--color-indigo-500) 40%, transparent), 0 20px 60px -20px rgba(0,0,0,0.8)",
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-indigo-500/15">
            <div className="flex items-center gap-1.5">
              <Calculator size={13} className="text-indigo-400" />
              <span className="text-xs font-bold text-white">Calculator</span>
            </div>
            <button onClick={() => setOpen(false)} className="text-slate-500 hover:text-slate-300 transition-colors">
              <X size={14} />
            </button>
          </div>
          {/* Display */}
          <div className="px-4 py-3 text-right">
            <p className="text-slate-600 text-[10px] h-4 truncate">{expr}</p>
            <p className="text-white text-2xl font-bold tracking-tight truncate">{display}</p>
          </div>
          {/* Buttons */}
          <div className="px-3 pb-3 space-y-1.5">
            {BUTTON_ROWS.map((row, ri) => (
              <div key={ri} className={`grid gap-1.5 ${row.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
                {row.map(btn => (
                  <button
                    key={btn}
                    onClick={() => press(btn)}
                    className={`rounded-xl py-2.5 text-sm font-bold transition-all active:scale-95 ${
                      isEq(btn) ? "text-white" : isOp(btn) ? "text-indigo-300" : isClear(btn) ? "text-rose-400" : btn === "←" ? "text-amber-400" : "text-slate-200"
                    }`}
                    style={{
                      background: isEq(btn) ? "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))" : isOp(btn) ? "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" : isClear(btn) ? "rgba(239,68,68,0.15)" : btn === "←" ? "rgba(245,158,11,0.15)" : "rgba(255,255,255,0.06)",
                      boxShadow: isEq(btn) ? "0 0 16px -4px color-mix(in oklab, var(--color-indigo-500) 60%, transparent)" : undefined,
                    }}
                  >
                    {btn === "←" ? <Delete size={14} className="mx-auto" /> : btn}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-2xl transition-all active:scale-95 hover:scale-105"
        style={{
          background: open ? "color-mix(in oklab, var(--color-slate-950) 95%, transparent)" : "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))",
          border: "1px solid color-mix(in oklab, var(--color-indigo-500) 40%, transparent)",
          boxShadow: "0 0 32px -6px color-mix(in oklab, var(--color-indigo-500) 60%, transparent)",
        }}
      >
        {open ? <X size={18} className="text-indigo-400" /> : <Calculator size={18} className="text-white" />}
      </button>
    </div>
  );
}

function exportCSV(records: any[], filename: string) {
  if (!records.length) return;
  const headers = Object.keys(records[0]);
  const csv = [headers.join(","), ...records.map(r => headers.map(h => {
    const val = String(r[h] ?? "");
    return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
  }).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

const BDTTooltip = ({ active, payload, label, formatPrice: fp }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass-card rounded-xl shadow-2xl p-3 border border-slate-700/60">
        <p className="text-sm font-medium text-slate-300">{label}</p>
        <p className="text-sm text-indigo-400 font-bold">{fp ? fp(payload[0].value) : payload[0].value.toFixed(2)}</p>
      </div>
    );
  }
  return null;
};

const PieTooltip = ({ active, payload, formatPrice: fp }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass-card rounded-xl shadow-2xl p-3 border border-slate-700/60">
        <p className="text-sm font-medium text-slate-300">{payload[0].name}</p>
        <p className="text-sm font-bold" style={{ color: payload[0].payload.fill }}>{fp ? fp(payload[0].value) : payload[0].value.toFixed(2)}</p>
      </div>
    );
  }
  return null;
};

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function parseImportCSV(text: string): { rows: any[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return { rows: [], errors: ["CSV must have at least a header row and one data row."] };
  const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9]/g, ""));
  const rows: any[] = [];
  const errors: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    const vals: string[] = [];
    let inQuote = false, cur = "";
    for (let c = 0; c < raw.length; c++) {
      const ch = raw[c];
      if (ch === '"') { inQuote = !inQuote; }
      else if (ch === "," && !inQuote) { vals.push(cur.trim()); cur = ""; }
      else { cur += ch; }
    }
    vals.push(cur.trim());
    const row: any = {};
    headers.forEach((h, idx) => { row[h] = (vals[idx] || "").replace(/^"|"$/g, "").trim(); });
    row.date = row.date || row.saledate || row.transactiondate || row.invoicedate || "";
    row.customerName = row.customername || row.customer || row.name || row.clientname || "";
    row.amount = row.amount || row.saleamount || row.price || row.revenue || row.total || "";
    row.product = row.product || row.productname || row.service || row.item || "Netflix";
    row.whatsappNumber = row.whatsappnumber || row.whatsapp || row.phone || row.mobile || row.phonenumber || "";
    row.facebookId = row.facebookid || row.facebook || row.fbid || row.facebooklink || row.fblink || row.fb || "";
    if (!row.date) { errors.push(`Row ${i + 1}: missing date`); continue; }
    if (!row.customerName) { errors.push(`Row ${i + 1}: missing customer name`); continue; }
    if (!row.amount || isNaN(parseFloat(row.amount))) { errors.push(`Row ${i + 1}: invalid amount "${row.amount}"`); continue; }
    rows.push(row);
  }
  return { rows, errors };
}

export default function Finance() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { symbol, convert, formatPrice, currency } = useCurrency();
  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [expenseDesc, setExpenseDesc] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("other");
  const [expenseDate, setExpenseDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [activeTab, setActiveTab] = useState<"overview" | "partners">("overview");
  const [partners, setPartners] = useState<PartnerData[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(false);
  const [isPartnerFormOpen, setIsPartnerFormOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<PartnerData | null>(null);
  const [partnerName, setPartnerName] = useState("");
  const [partnerContact, setPartnerContact] = useState("");
  const [partnerShares, setPartnerShares] = useState<Record<string, string>>({});
  const [partnerReport, setPartnerReport] = useState<PartnerReport | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [categoryNames, setCategoryNames] = useState<string[]>([]);

  const [integrityData, setIntegrityData]           = useState<IntegrityCheckData | null>(null);
  const [integrityLoading, setIntegrityLoading]     = useState(false);
  const [integrityExpanded, setIntegrityExpanded]   = useState(false);

  const [isPayoutsOpen, setIsPayoutsOpen]           = useState(false);
  const [payoutsSummary, setPayoutsSummary]         = useState<{
    totalDue: number; totalEarnedThisMonth?: number;
    partners: PayoutPartner[];
    currentMonth?: { revenue: number; expenses: number; netProfit: number };
    allTime?: { revenue: number; expenses: number; netProfit: number };
  } | null>(null);
  const [payoutsLoading, setPayoutsLoading]         = useState(false);

  const [selectedPayPartner, setSelectedPayPartner] = useState<PayoutPartner | null>(null);
  const [isPaymentOpen, setIsPaymentOpen]           = useState(false);
  const [payAmount, setPayAmount]                   = useState("");
  const [payNote, setPayNote]                       = useState("");
  const [payMethod, setPayMethod]                   = useState("Cash");
  const [payConfirmStep, setPayConfirmStep]         = useState(false);
  const [paymentSaving, setPaymentSaving]           = useState(false);

  const [isHistoryOpen, setIsHistoryOpen]           = useState(false);
  const [historyPartner, setHistoryPartner]         = useState<PayoutPartner | null>(null);
  const [paymentHistory, setPaymentHistory]         = useState<PartnerPayment[]>([]);
  const [historyLoading, setHistoryLoading]         = useState(false);

  const invoiceRef                                  = useRef<HTMLDivElement>(null);
  const [invoiceData, setInvoiceData]               = useState<{
    payment: PartnerPayment; partnerName: string; balance: number;
  } | null>(null);
  const [invoiceDownloading, setInvoiceDownloading] = useState(false);

  const [syncLoading, setSyncLoading]               = useState(false);

  const [filterYear, setFilterYear]                 = useState("all");
  const [filterMonth, setFilterMonth]               = useState("all");

  const [isImportOpen, setIsImportOpen]             = useState(false);
  const [importCsvText, setImportCsvText]           = useState("");
  const [importParsed, setImportParsed]             = useState<any[]>([]);
  const [importErrors, setImportErrors]             = useState<string[]>([]);
  const [importLoading, setImportLoading]           = useState(false);
  const [settleHistoricalShares, setSettleHistoricalShares] = useState(true);
  const [settledCutoffDate, setSettledCutoffDate]   = useState(() => new Date().toISOString().split("T")[0]);
  const [retroactiveLoading, setRetroactiveLoading]   = useState(false);
  const [retroactivePreviewLoading, setRetroactivePreviewLoading] = useState(false);
  const [retroactiveResult, setRetroactiveResult]     = useState<{ marked: number; skipped?: number; message: string } | null>(null);
  const [retroactivePreview, setRetroactivePreview]   = useState<{ wouldSettle: number; wouldSkip: number } | null>(null);
  const [retroactiveCutoff, setRetroactiveCutoff]     = useState("2025-12-31");

  const apiBase = import.meta.env.BASE_URL.replace(/\/$/, "");

  useEffect(() => {
    const token = getAuthToken();
    fetch(`${apiBase}/api/sellers/categories`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : [])
      .then((cats: any[]) => setCategoryNames(cats.map((c: any) => c.name as string)))
      .catch(() => {});
  }, []);

  const fetchIntegrityCheck = async () => {
    if (user?.role !== "admin") return;
    setIntegrityLoading(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/api/finance/integrity-check`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setIntegrityData(await res.json());
    } catch { /* silent — non-blocking */ }
    finally { setIntegrityLoading(false); }
  };

  const fetchPartners = async () => {
    setPartnersLoading(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/api/finance/partners`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setPartners(await res.json());
    } finally { setPartnersLoading(false); }
  };

  useEffect(() => {
    if (activeTab === "partners" && user?.role === "admin") fetchPartners();
  }, [activeTab, user]);

  useEffect(() => {
    if (!invoiceData) return;
    const timer = setTimeout(async () => {
      const el = invoiceRef.current;
      if (!el) return;
      setInvoiceDownloading(true);
      try {
        const { default: html2canvas } = await import("html2canvas");
        const canvas = await html2canvas(el, {
          scale: 2.5,
          useCORS: true,
          backgroundColor: null,
          logging: false,
          allowTaint: true,
        });
        const id = invoiceData.payment.id.slice(-8).toUpperCase();
        const link = document.createElement("a");
        link.download = `receipt-${id}.png`;
        link.href = canvas.toDataURL("image/png");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } finally {
        setInvoiceData(null);
        setInvoiceDownloading(false);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [invoiceData]);

  const fetchPayoutsSummary = async () => {
    setPayoutsLoading(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/api/finance/partners/payouts-summary?_t=${Date.now()}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (res.ok) setPayoutsSummary(await res.json());
    } finally { setPayoutsLoading(false); }
  };

  const openPayoutsSheet = () => {
    setIsPayoutsOpen(true);
    fetchPayoutsSummary();
  };

  const fetchPaymentHistory = async (partner: PayoutPartner) => {
    setHistoryPartner(partner);
    setHistoryLoading(true);
    setIsHistoryOpen(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/api/finance/partners/${partner.id}/payments`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setPaymentHistory(await res.json());
    } finally { setHistoryLoading(false); }
  };

  const openPaymentDialog = (partner: PayoutPartner) => {
    setSelectedPayPartner(partner);
    setPayAmount(partner.balance > 0 ? partner.balance.toFixed(2) : "");
    setPayNote(""); setPayMethod("Cash"); setPayConfirmStep(false);
    setIsPaymentOpen(true);
  };

  const handleRecordPayment = async () => {
    if (!selectedPayPartner) return;
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) { toast({ title: "Enter a valid amount", variant: "destructive" }); return; }
    setPaymentSaving(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/api/finance/partners/${selectedPayPartner.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount, note: payNote, method: payMethod }),
      });
      if (!res.ok) { toast({ title: "Failed to record payment", variant: "destructive" }); return; }
      toast({ title: `Payment recorded`, description: `${formatPrice(amount)} paid to ${selectedPayPartner.name} via ${payMethod}` });
      setIsPaymentOpen(false);
      fetchPayoutsSummary();
      fetchIntegrityCheck();
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch { toast({ title: "Network error", variant: "destructive" }); }
    finally { setPaymentSaving(false); }
  };

  function downloadInvoiceImage(payment: PartnerPayment, partnerName: string, balance: number) {
    setInvoiceData({ payment, partnerName, balance });
  }

  const openAddPartner = () => {
    setEditingPartner(null);
    setPartnerName(""); setPartnerContact(""); setPartnerShares({});
    setIsPartnerFormOpen(true);
  };

  const openEditPartner = (p: PartnerData) => {
    setEditingPartner(p);
    setPartnerName(p.name); setPartnerContact(p.contact);
    const s: Record<string, string> = {};
    Object.entries(p.productShares).forEach(([k, v]) => { s[k] = String(v); });
    setPartnerShares(s);
    setIsPartnerFormOpen(true);
  };

  const handleSavePartner = async () => {
    if (!partnerName.trim()) { toast({ title: "Partner name is required", variant: "destructive" }); return; }
    const productShares: Record<string, number> = {};
    Object.entries(partnerShares).forEach(([k, v]) => {
      const n = parseFloat(v); if (!isNaN(n) && n > 0) productShares[k] = n;
    });
    const token = getAuthToken();
    try {
      if (editingPartner) {
        await fetch(`${apiBase}/api/finance/partners/${editingPartner.id}`, {
          method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ name: partnerName.trim(), contact: partnerContact, productShares }),
        });
        toast({ title: "Partner updated" });
      } else {
        await fetch(`${apiBase}/api/finance/partners`, {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ name: partnerName.trim(), contact: partnerContact, productShares }),
        });
        toast({ title: "Partner added" });
      }
      setIsPartnerFormOpen(false);
      fetchPartners();
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch { toast({ title: "Failed to save partner", variant: "destructive" }); }
  };

  const handleDeletePartner = async (id: string, name: string) => {
    if (!window.confirm(`Delete partner "${name}"? All their payout records will also be permanently removed.`)) return;
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/partners/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const json = res.ok ? await res.json() : null;
      const removed = json?.payoutRecordsRemoved ?? 0;
      toast({
        title: "Partner deleted",
        description: removed > 0 ? `${removed} payout record${removed > 1 ? "s" : ""} also removed — balances are now accurate.` : "No orphaned payout records found.",
      });
      fetchPartners();
      fetchPayoutsSummary();
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch { toast({ title: "Failed to delete partner", variant: "destructive" }); }
  };

  const handleSyncBalances = async () => {
    setSyncLoading(true);
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/sync-balances`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      const { removedCount, newBalance, activePartners, netProfit, totalRevenue: syncRev, totalExpenses: syncExp } = json;
      const profitStr = (netProfit !== undefined)
        ? ` · Net Profit: ${formatPrice(Number(netProfit))} (${formatPrice(Number(syncRev))} − ${formatPrice(Number(syncExp))})`
        : "";
      toast({
        title: removedCount > 0 ? `Sync complete — ${removedCount} ghost record${removedCount > 1 ? "s" : ""} removed` : "Balances synced from Net Profit",
        description: `${activePartners} active partner${activePartners !== 1 ? "s" : ""} · Balance Due: ${formatPrice(Number(newBalance))}${profitStr}`,
      });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
      fetchPayoutsSummary();
    } catch {
      toast({ title: "Sync failed", variant: "destructive" });
    } finally {
      setSyncLoading(false);
    }
  };

  const handleImportCSV = async () => {
    if (importParsed.length === 0) return;
    setImportLoading(true);
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/import-history`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          records: importParsed,
          settleHistoricalShares,
          settledCutoffDate: settleHistoricalShares ? settledCutoffDate : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Import failed", description: json.error, variant: "destructive" });
        return;
      }
      toast({
        title: `${json.imported} record${json.imported !== 1 ? "s" : ""} imported`,
        description: json.skipped > 0 ? `${json.skipped} rows skipped (bad format). Existing records unchanged.` : "All records saved as historical data. Dashboard updated.",
      });
      setIsImportOpen(false);
      setImportCsvText("");
      setImportParsed([]);
      setImportErrors([]);
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch {
      toast({ title: "Import failed", variant: "destructive" });
    } finally {
      setImportLoading(false);
    }
  };

  const handleViewReport = async (id: string) => {
    setIsReportOpen(true); setReportLoading(true); setPartnerReport(null);
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/partners/${id}/report`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setPartnerReport(await res.json());
    } finally { setReportLoading(false); }
  };

  const handleRetroactivePreview = async () => {
    setRetroactivePreviewLoading(true);
    setRetroactivePreview(null);
    setRetroactiveResult(null);
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/mark-historical-settled`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cutoffDate: retroactiveCutoff, dryRun: true }),
      });
      const json = await res.json();
      if (res.ok) setRetroactivePreview(json);
      else toast({ title: "Preview failed", description: json.error, variant: "destructive" });
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setRetroactivePreviewLoading(false);
    }
  };

  const handleRetroactiveFix = async () => {
    setRetroactiveLoading(true);
    setRetroactiveResult(null);
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/mark-historical-settled`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cutoffDate: retroactiveCutoff }),
      });
      const json = await res.json();
      if (res.ok) {
        setRetroactiveResult(json);
        setRetroactivePreview(null);
        fetchPayoutsSummary();
        toast({ title: "Retroactive fix applied", description: json.message });
      } else {
        toast({ title: "Fix failed", description: json.error, variant: "destructive" });
      }
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setRetroactiveLoading(false);
    }
  };

  const handleMarkCustomerPaid = async (recordId: string) => {
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/records/${recordId}/payment-status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ customerPaymentStatus: "Paid" }),
      });
      if (res.ok) {
        // Refresh the partner report and payouts summary
        if (partnerReport) handleViewReport(partnerReport.partner.id);
        fetchPayoutsSummary();
        toast({ title: "Marked as Paid", description: "Partner share now counts toward Balance Due." });
      } else {
        const json = await res.json();
        toast({ title: "Update failed", description: json.error, variant: "destructive" });
      }
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    }
  };

  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);
  const hasFinanceAccess = user?.role === "admin" || (user?.role === "employee" && (isViewOnly || (user?.permissions || []).includes("finance")));

  useEffect(() => {
    if (!isAuthLoading && user && user.role !== "admin" && !hasFinanceAccess) setLocation("/");
  }, [user, isAuthLoading, setLocation, hasFinanceAccess]);

  const { data, isLoading, error: financeError, refetch: refetchFinance } = useGetFinanceRecords({
    query: { enabled: !!user && hasFinanceAccess, queryKey: getGetFinanceRecordsQueryKey() }
  });

  // Run whenever finance data refreshes — data is declared above, so no temporal dead zone
  useEffect(() => {
    fetchIntegrityCheck();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, user]);

  const createExpenseMutation = useCreateExpense();
  const deleteExpenseMutation = useDeleteExpense();
  const deleteRecordMutation = useDeleteFinanceRecord();

  const handleDeleteRecord = async (id: string) => {
    if (!window.confirm("Delete this transaction? Monthly Revenue will recalculate.")) return;
    try {
      await deleteRecordMutation.mutateAsync({ id });
      toast({ title: "Transaction deleted" });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch { toast({ title: "Failed to delete transaction", variant: "destructive" }); }
  };

  const handleAddExpense = async () => {
    const amount = parseFloat(expenseAmount);
    if (!expenseDesc || isNaN(amount) || amount <= 0) {
      toast({ title: "Please enter a valid description and amount", variant: "destructive" }); return;
    }
    try {
      await createExpenseMutation.mutateAsync({ data: { description: expenseDesc, category: expenseCategory, amount, date: expenseDate } });
      toast({ title: "Expense added" });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
      setIsExpenseOpen(false); setExpenseDesc(""); setExpenseAmount(""); setExpenseCategory("other"); setExpenseDate(format(new Date(), "yyyy-MM-dd"));
    } catch (error: any) {
      toast({ title: "Failed to add expense", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!window.confirm("Delete this expense?")) return;
    try {
      await deleteExpenseMutation.mutateAsync({ id });
      toast({ title: "Expense deleted" });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch { toast({ title: "Failed to delete expense", variant: "destructive" }); }
  };

  const products = useMemo(() => {
    if (!data?.records) return [];
    const set = new Set(data.records.map((r: any) => r.product || "Netflix"));
    return Array.from(set).sort() as string[];
  }, [data?.records]);

  const filteredRecords = useMemo(() => {
    if (!data?.records) return [];
    const now = new Date();
    const thisMonthStart = startOfMonth(now);
    const lastMonthStart = startOfMonth(subMonths(now, 1));
    const lastMonthEnd = thisMonthStart;

    return data.records.filter((r: any) => {
      const rDate = new Date(r.date);
      if (dateFilter === "this_month" && rDate < thisMonthStart) return false;
      if (dateFilter === "last_month" && (rDate < lastMonthStart || rDate >= lastMonthEnd)) return false;
      if (productFilter !== "all" && (r.product || "Netflix") !== productFilter) return false;
      if (searchQuery) {
        return recordMatches(searchQuery, { name: r.customerName, phone: r.whatsappNumber, other: [r.gmail, r.product] });
      }
      return true;
    });
  }, [data?.records, searchQuery, dateFilter, productFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / RECORDS_PER_PAGE));
  const paginatedRecords = filteredRecords.slice((page - 1) * RECORDS_PER_PAGE, page * RECORDS_PER_PAGE);

  useEffect(() => { setPage(1); }, [searchQuery, dateFilter, productFilter]);

  const financeSelection = useBulkSelection(paginatedRecords.map((r: any) => r.id));

  useEffect(() => { financeSelection.clear(); }, [page]);

  const handleBulkDeleteRecords = async () => {
    const ids = [...financeSelection.selectedIds];
    setBulkDeleting(true);
    try {
      const token = getAuthToken();
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      const res = await fetch(`${base}/api/finance/records/bulk-action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: "delete", ids }),
      });
      if (!res.ok) throw new Error();
      toast({ title: `${ids.length} transaction(s) deleted` });
      financeSelection.clear();
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch {
      toast({ title: "Bulk delete failed", variant: "destructive" });
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleExportCSV = () => {
    const rows: any[] = filteredRecords.map((r: any) => ({
      Date: format(new Date(r.date), "yyyy-MM-dd"),
      Customer: r.customerName,
      Gmail: r.gmail,
      Product: r.product || "Netflix",
      Profile: r.profileName,
      Type: r.type,
      "Amount (BDT)": r.price,
    }));

    if (monthlyRevenueByProduct.length > 0) {
      rows.push({});
      rows.push({ Date: "--- Revenue by Product (This Month) ---", Customer: "", Gmail: "", Product: "", Profile: "", Type: "", "Amount (BDT)": "" });
      monthlyRevenueByProduct.forEach(([product, amount]) => {
        rows.push({ Date: product, Customer: "", Gmail: "", Product: "", Profile: "", Type: "", "Amount (BDT)": (amount as number).toFixed(2) });
      });
    }

    if (monthlyExpensesByCategory.length > 0) {
      rows.push({});
      rows.push({ Date: "--- Expenses by Category (This Month) ---", Customer: "", Gmail: "", Product: "", Profile: "", Type: "", "Amount (BDT)": "" });
      monthlyExpensesByCategory.forEach(([cat, amount]) => {
        rows.push({ Date: CATEGORY_LABELS[cat] || cat, Customer: "", Gmail: "", Product: "", Profile: "", Type: "", "Amount (BDT)": (amount as number).toFixed(2) });
      });
    }

    exportCSV(rows, `finance-records-${format(new Date(), "yyyy-MM-dd")}.csv`);
    toast({ title: "CSV exported with product breakdown" });
  };

  const knownProducts = useMemo(() => {
    if (categoryNames.length > 0) return categoryNames;
    return Array.from(new Set(((data as any)?.productRevenueChart || []).map((x: any) => x.product as string)));
  }, [data, categoryNames]);

  // ── All-records analytics (computed client-side for instant filter response) ──
  const allRecords = useMemo(() => (data as any)?.records || [], [data]);
  const allExpenses = useMemo(() => (data as any)?.expenses || [], [data]);

  const isFilterActive = filterYear !== "all" || filterMonth !== "all";

  const periodRecords = useMemo(() => {
    if (!isFilterActive) return allRecords;
    return allRecords.filter((r: any) => {
      const d = new Date(r.date);
      if (filterYear !== "all" && d.getFullYear() !== parseInt(filterYear)) return false;
      if (filterMonth !== "all" && (d.getMonth() + 1) !== parseInt(filterMonth)) return false;
      return true;
    });
  }, [allRecords, filterYear, filterMonth, isFilterActive]);

  const periodExpenses = useMemo(() => {
    if (!isFilterActive) return allExpenses;
    return allExpenses.filter((e: any) => {
      const d = new Date(e.date);
      if (filterYear !== "all" && d.getFullYear() !== parseInt(filterYear)) return false;
      if (filterMonth !== "all" && (d.getMonth() + 1) !== parseInt(filterMonth)) return false;
      return true;
    });
  }, [allExpenses, filterYear, filterMonth, isFilterActive]);

  const filteredRevenue = useMemo(() => periodRecords.reduce((s: number, r: any) => s + r.price, 0), [periodRecords]);
  const filteredExpensesTotal = useMemo(() => periodExpenses.reduce((s: number, e: any) => s + e.amount, 0), [periodExpenses]);

  const allTimeGrossRevenue = useMemo(() => allRecords.reduce((s: number, r: any) => s + r.price, 0), [allRecords]);

  // 24-month revenue line chart
  const lineChartData = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 24 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (23 - i), 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
      const revenue = allRecords
        .filter((r: any) => { const rd = new Date(r.date); return rd.getFullYear() === y && rd.getMonth() === m; })
        .reduce((s: number, r: any) => s + r.price, 0);
      return { month: label, revenue };
    });
  }, [allRecords]);

  // Year-over-Year: current month vs same month last year
  const yoyNow = new Date();
  const yoyYear = yoyNow.getFullYear();
  const yoyMonth = yoyNow.getMonth() + 1;
  const yoyCurrentRevenue = useMemo(() =>
    allRecords.filter((r: any) => { const d = new Date(r.date); return d.getFullYear() === yoyYear && (d.getMonth() + 1) === yoyMonth; })
      .reduce((s: number, r: any) => s + r.price, 0),
  [allRecords, yoyYear, yoyMonth]);
  const yoyPrevRevenue = useMemo(() =>
    allRecords.filter((r: any) => { const d = new Date(r.date); return d.getFullYear() === (yoyYear - 1) && (d.getMonth() + 1) === yoyMonth; })
      .reduce((s: number, r: any) => s + r.price, 0),
  [allRecords, yoyYear, yoyMonth]);
  const yoyGrowthPct = yoyPrevRevenue > 0 ? ((yoyCurrentRevenue - yoyPrevRevenue) / yoyPrevRevenue) * 100 : null;

  // All-time product revenue (for 2-year pie chart)
  const allTimeProductRevenue = useMemo(() => {
    const byProduct: Record<string, number> = {};
    for (const r of allRecords) {
      const p = r.product || "Netflix";
      byProduct[p] = (byProduct[p] || 0) + r.price;
    }
    return Object.entries(byProduct)
      .map(([product, revenue], i) => ({ product, revenue, fill: CHART_COLORS[i % CHART_COLORS.length] }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [allRecords]);

  // Available years in the dataset for the filter dropdown
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const r of allRecords) years.add(String(new Date(r.date).getFullYear()));
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [allRecords]);

  if (isAuthLoading) return null;
  if (user && user.role === "employee" && !hasFinanceAccess) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <CircleDollarSign size={28} className="text-red-400" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Access Denied</h2>
            <p className="text-slate-400 text-sm max-w-xs">You don't have permission to view Finance data. Ask your admin to enable <strong className="text-slate-300">Finance Access</strong> for your account.</p>
          </div>
        </div>
      </Layout>
    );
  }
  if (user && user.role !== "admin" && !hasFinanceAccess) return null;

  const isPro = (user as any)?.planStatus === "active" || (user as any)?.isSuperAdmin;
  const planStatus = (user as any)?.planStatus ?? "trial";

  const netProfit = data?.monthlyNetProfit ?? 0;
  const totalNetProfit = data?.totalNetProfit ?? 0;
  const monthlyRevenueChart = (data as any)?.monthlyRevenueChart || [];
  const productRevenueChart = ((data as any)?.productRevenueChart || []).map((item: any, i: number) => ({
    ...item,
    fill: CHART_COLORS[i % CHART_COLORS.length],
  }));

  const monthlyRevenueByProduct: [string, number][] = Object.entries(
    (data as any)?.monthlyRevenueByProduct || {}
  ).filter(([, v]) => (v as number) > 0).sort(([, a], [, b]) => (b as number) - (a as number)) as [string, number][];

  const monthlyExpensesByCategory: [string, number][] = Object.entries(
    (data as any)?.monthlyExpensesByCategory || {}
  ).filter(([, v]) => (v as number) > 0).sort(([, a], [, b]) => (b as number) - (a as number)) as [string, number][];

  const partnerPayoutsThisMonth: number = (data as any)?.partnerPayoutsThisMonth ?? 0;
  // All-time partner balance due = total earned across ALL records - total paid all-time
  // This matches the Partners ledger tab exactly (same formula as /payouts-summary)
  const allTimePartnerBalance: number = (data as any)?.allTimePartnerBalance ?? 0;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6 pb-24">
        <LoadError error={financeError} what="finance records" onRetry={() => refetchFinance()} />
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Finance</h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base">Revenue, expenses, and profit tracking in {symbol} {currency}.</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto flex-wrap">
            {activeTab === "overview" && (
              <>
                <Button variant="outline" className="gap-2 flex-1 sm:flex-none" onClick={handleExportCSV}>
                  <Download size={16} /> Export CSV
                </Button>
                <Button
                  variant="outline"
                  className="gap-2 flex-1 sm:flex-none"
                  onClick={() => setIsImportOpen(true)}
                  style={{ borderColor: "color-mix(in oklab, var(--color-indigo-500) 40%, transparent)", color: "var(--color-indigo-300)" }}
                >
                  <ArrowUpRight size={16} /> Import History
                </Button>
              </>
            )}
            {activeTab === "partners" && (
              <Button
                className="gap-2 flex-1 sm:flex-none"
                onClick={isPro ? openAddPartner : undefined}
                disabled={!isPro}
                title={!isPro ? "Upgrade to Pro to add partners" : undefined}
                style={!isPro ? { opacity: 0.45, cursor: "not-allowed", pointerEvents: "all" } : {}}
              >
                {!isPro ? <Lock size={14} /> : <Plus size={16} />}
                {isPro ? "Add Partner" : "Pro Feature"}
              </Button>
            )}
            <Dialog open={isExpenseOpen} onOpenChange={setIsExpenseOpen}>
              {!isViewOnly && (
                <DialogTrigger asChild>
                  <Button variant="outline" className="gap-2 flex-1 sm:flex-none"><Plus size={16} /> Add Expense</Button>
                </DialogTrigger>
              )}
              <DialogContent className="max-w-sm">
                <DialogHeader><DialogTitle>Add Expense</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Description</Label>
                    <Input placeholder="e.g. Ad campaign cost" value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Select value={expenseCategory} onValueChange={setExpenseCategory}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ad_cost">Ad Cost</SelectItem>
                        <SelectItem value="account_buying">Account Buying</SelectItem>
                        <SelectItem value="tools">Tools & Software</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Amount ({symbol})</Label>
                      <Input type="number" step="0.01" placeholder="0.00" value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Date</Label>
                      <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
                    </div>
                  </div>
                  <Button onClick={handleAddExpense} className="w-full" disabled={createExpenseMutation.isPending}>
                    {createExpenseMutation.isPending ? "Adding..." : "Add Expense"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Tab switcher + Date filter */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex gap-1 p-1 rounded-xl w-fit" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
            {(["overview", "partners"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
                style={activeTab === tab
                  ? { background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))", color: "#fff", boxShadow: "0 0 20px -4px color-mix(in oklab, var(--color-indigo-500) 50%, transparent)" }
                  : { color: "rgba(148,163,184,0.8)" }}
              >
                {tab === "overview" ? <TrendingUp size={14} /> : <Users size={14} />}
                {tab === "overview" ? "Overview" : "Business Partners"}
                {tab === "partners" && !isPro && <Lock size={11} className="opacity-60" />}
              </button>
            ))}
          </div>

          {activeTab === "overview" && (
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={filterYear} onValueChange={(v) => { setFilterYear(v); if (v === "all") setFilterMonth("all"); }}>
                <SelectTrigger className="h-8 text-xs w-[110px]" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}>
                  <SelectValue placeholder="All Years" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Years</SelectItem>
                  {availableYears.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterMonth} onValueChange={setFilterMonth} disabled={filterYear === "all"}>
                <SelectTrigger className="h-8 text-xs w-[120px]" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}>
                  <SelectValue placeholder="All Months" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Months</SelectItem>
                  {MONTH_NAMES.map((m, i) => <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
              {isFilterActive && (
                <button
                  onClick={() => { setFilterYear("all"); setFilterMonth("all"); }}
                  className="flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white transition-colors"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
                >
                  <X size={11} /> Clear
                </button>
              )}
              {isFilterActive && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
                  {filterYear !== "all" ? filterYear : ""}{filterMonth !== "all" ? ` ${MONTH_NAMES[parseInt(filterMonth) - 1]}` : " (full year)"} · {formatPrice(filteredRevenue)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Revenue card — shows filtered period when filter active */}
          <Card className="bg-primary text-primary-foreground border-none shadow-lg shadow-primary/20">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp size={14} className="text-primary-foreground/80 shrink-0" />
                <p className="text-primary-foreground/80 font-medium text-xs sm:text-sm">
                  {isFilterActive ? "Period Revenue" : "Monthly Revenue"}
                </p>
              </div>
              <h2 className="text-lg min-[400px]:text-xl sm:text-3xl font-bold tabular-nums break-all">{isFilterActive ? formatPrice(filteredRevenue) : formatPrice(data?.monthlyRevenue ?? 0)}</h2>
              {isFilterActive ? (
                <p className="text-[10px] text-primary-foreground/60 mt-1">{periodRecords.length} records in selected period</p>
              ) : monthlyRevenueByProduct.length > 0 && (
                <div className="mt-2.5 border-t border-white/10 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1 overflow-y-auto" style={{ maxHeight: 160, scrollbarWidth: "thin", scrollbarColor: "color-mix(in oklab, var(--color-indigo-500) 40%, transparent) transparent" }}>
                    {monthlyRevenueByProduct.map(([product, amount]) => (
                      <div key={product} className="flex items-center justify-between gap-1 min-w-0">
                        <span className="text-[10px] text-primary-foreground/65 truncate leading-tight">{product}</span>
                        <span className="text-[10px] font-bold text-primary-foreground/95 shrink-0 tabular-nums">{formatPrice(amount as number, 0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Expenses card — filter-aware */}
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingDown size={14} className="text-destructive shrink-0" />
                <p className="text-muted-foreground font-medium text-xs sm:text-sm">
                  {isFilterActive ? "Period Expenses" : "Monthly Expenses"}
                </p>
              </div>
              <h2 className="text-lg min-[400px]:text-xl sm:text-3xl font-bold tabular-nums break-all text-destructive">{isFilterActive ? formatPrice(filteredExpensesTotal) : formatPrice(data?.monthlyExpenses ?? 0)}</h2>
              {!isFilterActive && monthlyExpensesByCategory.length > 0 && (
                <div className="mt-2.5 border-t border-border pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1 overflow-y-auto" style={{ maxHeight: 160, scrollbarWidth: "thin", scrollbarColor: "rgba(239,68,68,0.35) transparent" }}>
                    {monthlyExpensesByCategory.map(([cat, amount]) => (
                      <div key={cat} className="flex items-center justify-between gap-1 min-w-0">
                        <span className="text-[10px] text-muted-foreground truncate leading-tight">{CATEGORY_LABELS[cat] || cat}</span>
                        <span className="text-[10px] font-bold text-destructive shrink-0 tabular-nums">{formatPrice(amount as number, 0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Net Profit — filter-aware */}
          {(() => {
            const displayProfit = isFilterActive ? (filteredRevenue - filteredExpensesTotal) : netProfit;
            return (
              <Card className={`border-2 ${displayProfit >= 0 ? 'border-emerald-200 bg-emerald-50/50' : 'border-destructive/20 bg-destructive/5'}`}>
                <CardContent className="p-4 sm:p-6">
                  <div className="flex items-center gap-1.5 mb-1">
                    <DollarSign size={14} className={`shrink-0 ${displayProfit >= 0 ? 'text-emerald-600' : 'text-destructive'}`} />
                    <p className="text-muted-foreground font-medium text-xs sm:text-sm">{isFilterActive ? "Period Net Profit" : "Monthly Net Profit"}</p>
                  </div>
                  <h2 className={`text-lg min-[400px]:text-xl sm:text-3xl font-bold tabular-nums break-all ${displayProfit >= 0 ? 'text-emerald-700' : 'text-destructive'}`}>{formatPrice(displayProfit)}</h2>
                </CardContent>
              </Card>
            );
          })()}

          {/* All-Time Net Profit */}
          <Card>
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-1.5 mb-1">
                <DollarSign size={14} className="text-muted-foreground shrink-0" />
                <p className="text-muted-foreground font-medium text-xs sm:text-sm">All-Time Net Profit</p>
              </div>
              <h2 className={`text-lg min-[400px]:text-xl sm:text-3xl font-bold tabular-nums break-all ${totalNetProfit >= 0 ? 'text-foreground' : 'text-destructive'}`}>{formatPrice(totalNetProfit)}</h2>
              <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">Rev: {formatPrice(data?.totalRevenue ?? 0)} − Exp: {formatPrice(data?.totalExpenses ?? 0)}</p>
            </CardContent>
          </Card>

          {/* All-Time Gross Revenue (historical + current) */}
          <Card
            className="col-span-2 lg:col-span-2"
            style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(5,150,105,0.07) 100%)", border: "1px solid rgba(16,185,129,0.25)" }}
          >
            <CardContent className="p-4 sm:p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(16,185,129,0.18)", border: "1px solid rgba(16,185,129,0.3)" }}>
                <TrendingUp size={20} className="text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-emerald-400/80">All-Time Gross Revenue</p>
                <h2 className="text-2xl sm:text-3xl font-black text-emerald-300 tabular-nums">{formatPrice(allTimeGrossRevenue)}</h2>
                <p className="text-[10px] text-emerald-400/50 mt-0.5">Historical + current · {allRecords.length} total records</p>
              </div>
            </CardContent>
          </Card>

          {/* Year-over-Year comparison */}
          <Card
            className="col-span-2 lg:col-span-2"
            style={{ background: "linear-gradient(135deg, rgba(245,158,11,0.1) 0%, rgba(234,179,8,0.06) 100%)", border: "1px solid rgba(245,158,11,0.2)" }}
          >
            <CardContent className="p-4 sm:p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(245,158,11,0.15)", border: "1px solid rgba(245,158,11,0.25)" }}>
                <ArrowUpRight size={20} className={yoyGrowthPct !== null && yoyGrowthPct >= 0 ? "text-amber-400" : "text-rose-400"} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-amber-400/80">Year-over-Year · {MONTH_NAMES[yoyMonth - 1]}</p>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <h2 className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums">{formatPrice(yoyCurrentRevenue, 0)}</h2>
                  {yoyGrowthPct !== null ? (
                    <span className={`text-sm font-bold px-2 py-0.5 rounded-lg ${yoyGrowthPct >= 0 ? "text-emerald-300" : "text-rose-300"}`}
                      style={{ background: yoyGrowthPct >= 0 ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.12)" }}>
                      {yoyGrowthPct >= 0 ? "+" : ""}{yoyGrowthPct.toFixed(1)}% YoY
                    </span>
                  ) : (
                    <span className="text-xs text-amber-400/50">No {yoyYear - 1} data</span>
                  )}
                </div>
                <p className="text-[10px] text-amber-400/50 mt-0.5">{MONTH_NAMES[yoyMonth - 1]} {yoyYear} vs {MONTH_NAMES[yoyMonth - 1]} {yoyYear - 1} ({formatPrice(yoyPrevRevenue, 0)})</p>
              </div>
            </CardContent>
          </Card>
          <Card
            className={`col-span-2 lg:col-span-4 transition-all ${isPro ? "cursor-pointer hover:opacity-90 active:scale-[0.995]" : "cursor-not-allowed"}`}
            style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--color-indigo-500) 14%, transparent) 0%, color-mix(in oklab, var(--color-violet-600) 9%, transparent) 100%)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 30%, transparent)", opacity: isPro ? 1 : 0.55 }}
            onClick={isPro ? openPayoutsSheet : undefined}
          >
            <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
                  {isPro ? <Banknote size={18} className="text-indigo-400" /> : <Lock size={16} className="text-indigo-400" />}
                </div>
                <div>
                  <p className="text-xs font-medium text-indigo-300/70">Partner Balance Due</p>
                  {isPro ? (
                    <h2 className="text-xl sm:text-2xl font-bold text-indigo-300">{formatPrice(allTimePartnerBalance)}</h2>
                  ) : (
                    <p className="text-sm font-semibold text-indigo-300/60 mt-0.5">Pro feature — upgrade to unlock</p>
                  )}
                  <p className="text-[10px] text-indigo-400/50 mt-0.5">{isPro ? "Based on Net Profit (Revenue − Expenses) · Click to view & record payments" : "Available on Monthly Starter and above"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isPro && (
                  <button
                    onClick={(e) => { e.stopPropagation(); handleSyncBalances(); }}
                    disabled={syncLoading}
                    title="Sync Balances — remove ghost records & recalculate"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-50"
                    style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}
                  >
                    <RefreshCcw size={11} className={syncLoading ? "animate-spin" : ""} />
                    {syncLoading ? "Syncing…" : "Sync"}
                  </button>
                )}
                <div className="flex items-center gap-1.5 text-indigo-400/60 text-xs font-medium">
                {isPro ? (
                  <>
                    <Users size={13} />
                    <span>{partners.length > 0 ? `${partners.length} partner${partners.length > 1 ? "s" : ""}` : "Manage →"}</span>
                  </>
                ) : (
                  <span
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold"
                    style={{ background: "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 30%, transparent)" }}
                  >
                    <Zap size={11} /> Upgrade
                  </span>
                )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── Data Integrity Status Panel ── */}
        {user?.role === "admin" && (
          <div>
            {integrityLoading && !integrityData ? (
              <div
                className="rounded-xl px-4 py-3 flex items-center gap-3"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
              >
                <div className="w-4 h-4 rounded-full border-2 border-indigo-500/40 border-t-indigo-400 animate-spin shrink-0" />
                <span className="text-xs text-slate-500">Running data integrity check…</span>
              </div>
            ) : integrityData ? (
              integrityData.hasIssues ? (
                /* ── ERROR state ── */
                <div
                  className="rounded-xl overflow-hidden"
                  style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.3)" }}
                >
                  {/* Header row */}
                  <button
                    type="button"
                    className="w-full flex items-center justify-between px-4 py-3 text-left transition-colors hover:bg-red-500/5"
                    onClick={() => setIntegrityExpanded(x => !x)}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(239,68,68,0.18)", border: "1px solid rgba(239,68,68,0.35)" }}>
                        <AlertTriangle size={13} className="text-red-400" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-red-300">Data Integrity Issue Detected</p>
                        <p className="text-[11px] text-red-400/70 mt-0.5">
                          {!integrityData.balancesCoherent
                            ? `Global balance card (${formatPrice(integrityData.globalBalance)}) doesn't match sum of partner balances (${formatPrice(integrityData.sumOfIndividualBalances)})`
                            : integrityData.productWarnings.length > 0
                              ? `${integrityData.productWarnings.length} product${integrityData.productWarnings.length > 1 ? "s" : ""} with partner shares exceeding 100%`
                              : `${integrityData.totalViolations} record${integrityData.totalViolations > 1 ? "s" : ""} with negative admin profit`
                          }
                          {(integrityData.productWarnings.length > 0 || integrityData.totalViolations > 0) && (
                            <> · {integrityData.totalViolations} affected sale{integrityData.totalViolations !== 1 ? "s" : ""}</>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-red-400/60 font-medium">{integrityExpanded ? "Hide" : "Show"} details</span>
                      <ChevronRight size={14} className={`text-red-400/50 transition-transform ${integrityExpanded ? "rotate-90" : ""}`} />
                    </div>
                  </button>

                  {integrityExpanded && (
                    <div className="px-4 pb-4 space-y-3">
                      {/* Balance coherence check */}
                      {integrityData.globalBalance != null && (
                      <div
                        className="rounded-lg p-3 space-y-2"
                        style={{ background: integrityData.balancesCoherent ? "rgba(16,185,129,0.06)" : "rgba(239,68,68,0.06)", border: `1px solid ${integrityData.balancesCoherent ? "rgba(16,185,129,0.2)" : "rgba(239,68,68,0.2)"}` }}
                      >
                        <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">Balance Coherence Check</p>
                        <div className="grid grid-cols-2 gap-3 text-center">
                          <div>
                            <p className="text-[10px] text-slate-500 font-medium">Global Balance Card</p>
                            <p className="text-sm font-bold text-indigo-300 mt-0.5 tabular-nums">{formatPrice(integrityData.globalBalance)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500 font-medium">Sum of Partner Balances</p>
                            <p className={`text-sm font-bold mt-0.5 tabular-nums ${integrityData.balancesCoherent ? "text-emerald-300" : "text-red-300"}`}>
                              {formatPrice(integrityData.sumOfIndividualBalances)}
                            </p>
                          </div>
                        </div>
                        <p className={`text-[11px] font-semibold text-center ${integrityData.balancesCoherent ? "text-emerald-400" : "text-red-400"}`}>
                          {integrityData.balancesCoherent ? "✓ Global card matches sum of individual partner balances" : "✗ Mismatch — run 'Sync Balances' on the overview card or apply the retroactive fix"}
                        </p>
                      </div>
                      )}

                      {/* Grand totals verification */}
                      <div
                        className="rounded-lg p-3 grid grid-cols-3 gap-3 text-center"
                        style={{ background: "rgba(0,0,0,0.2)", border: "1px solid rgba(239,68,68,0.15)" }}
                      >
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Total Revenue</p>
                          <p className="text-sm font-bold text-white mt-0.5">{formatPrice(integrityData.grandTotalRevenue)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Partner Share</p>
                          <p className="text-sm font-bold text-indigo-300 mt-0.5">{formatPrice(integrityData.grandTotalPartnerShare)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Admin Profit</p>
                          <p className={`text-sm font-bold mt-0.5 ${integrityData.grandTotalAdminProfit < 0 ? "text-red-300" : "text-emerald-300"}`}>
                            {formatPrice(integrityData.grandTotalAdminProfit)}
                          </p>
                        </div>
                      </div>

                      {/* Product warnings */}
                      {integrityData.productWarnings.map(pw => (
                        <div
                          key={pw.product}
                          className="rounded-lg p-3 space-y-2"
                          style={{ background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)" }}
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-red-300">{pw.product}</p>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(239,68,68,0.2)", color: "#fca5a5" }}>
                              {pw.totalSharePct.toFixed(0)}% allocated — exceeds 100%
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {pw.breakdown.map(b => (
                              <span key={b.partnerName} className="text-[11px] px-2 py-0.5 rounded-md font-medium" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 12%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
                                {b.partnerName}: {b.pct}%
                              </span>
                            ))}
                          </div>
                          <p className="text-[11px] text-red-400/70">
                            Fix: Go to <button type="button" className="underline text-red-300 font-semibold" onClick={() => setActiveTab("partners")}>Business Partners</button> and reduce share percentages so the total is ≤ 100%.
                          </p>
                        </div>
                      ))}

                      {/* Per-record violations */}
                      {integrityData.violations.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-red-400/80 uppercase tracking-wider px-0.5">Affected Records ({integrityData.violations.length})</p>
                          <div className="rounded-lg overflow-hidden" style={{ border: "1px solid rgba(239,68,68,0.18)" }}>
                            {integrityData.violations.slice(0, 10).map((v, idx) => (
                              <div
                                key={v.recordId}
                                className="grid grid-cols-5 gap-2 px-3 py-2 text-[11px]"
                                style={{
                                  background: idx % 2 === 0 ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.08)",
                                  borderTop: idx > 0 ? "1px solid rgba(239,68,68,0.08)" : undefined,
                                }}
                              >
                                <span className="text-slate-500 tabular-nums">{format(new Date(v.date), "dd MMM")}</span>
                                <span className="text-slate-300 truncate col-span-1">{v.customerName}</span>
                                <span className="text-indigo-300/80 truncate">{v.product}</span>
                                <span className="text-slate-400 tabular-nums">{formatPrice(v.revenue, 0)} · {v.totalPartnerSharePct.toFixed(0)}%</span>
                                <span className={`font-bold tabular-nums text-right ${v.adminProfit < 0 ? "text-red-300" : "text-emerald-300"}`}>
                                  {formatPrice(v.adminProfit)}
                                </span>
                              </div>
                            ))}
                            {integrityData.violations.length > 10 && (
                              <div className="px-3 py-2 text-center text-[11px] text-slate-500" style={{ borderTop: "1px solid rgba(239,68,68,0.08)" }}>
                                +{integrityData.violations.length - 10} more records affected
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* ── ALL CLEAR state ── */
                <div
                  className="rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                  style={{ background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.2)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.3)" }}>
                      <ShieldCheck size={13} className="text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-emerald-300">Data Integrity: All Clear</p>
                      <p className="text-[11px] text-emerald-400/60 mt-0.5">
                        All {integrityData.totalRecords} records verified · Revenue = Partner Share + Admin Profit ✓ · Global balance = Sum of partner balances ✓
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 hidden sm:block space-y-0.5">
                    <p className="text-[10px] text-emerald-400/50 font-medium tabular-nums">
                      {formatPrice(integrityData.grandTotalRevenue)} = {formatPrice(integrityData.grandTotalPartnerShare)} + {formatPrice(integrityData.grandTotalAdminProfit)}
                    </p>
                    {integrityData.globalBalance != null && integrityData.sumOfIndividualBalances != null && (
                      <p className="text-[10px] text-emerald-400/40 font-medium tabular-nums">
                        Balance Due {formatPrice(integrityData.globalBalance)} = Σ Partner Balances {formatPrice(integrityData.sumOfIndividualBalances)}
                      </p>
                    )}
                  </div>
                </div>
              )
            ) : null}
          </div>
        )}

        {activeTab === "partners" && (
          <div className="space-y-4">
            {!isPro ? (
              /* ── Pro Feature Lock Overlay ── */
              <div className="relative rounded-2xl overflow-hidden" style={{ minHeight: 480 }}>
                {/* Blurred fake content behind */}
                <div className="absolute inset-0 pointer-events-none select-none" style={{ filter: "blur(6px)", opacity: 0.25 }}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-2">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="rounded-2xl p-5 space-y-3 h-48" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.09)" }}>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }} />
                          <div className="space-y-1.5 flex-1">
                            <div className="h-3 rounded-full w-24" style={{ background: "rgba(255,255,255,0.15)" }} />
                            <div className="h-2 rounded-full w-16" style={{ background: "rgba(255,255,255,0.08)" }} />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <div className="h-5 w-20 rounded-full" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)" }} />
                          <div className="h-5 w-16 rounded-full" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 10%, transparent)" }} />
                        </div>
                        <div className="h-8 rounded-lg w-full" style={{ background: "rgba(255,255,255,0.05)" }} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Lock overlay */}
                <div
                  className="relative z-10 flex flex-col items-center justify-center py-16 px-6 text-center"
                  style={{ minHeight: 480 }}
                >
                  {/* Glow ring + lock icon */}
                  <div className="relative mb-8">
                    <div
                      className="absolute inset-0 rounded-full animate-ping"
                      style={{ background: "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)", animationDuration: "2.5s", transform: "scale(1.6)" }}
                    />
                    <div
                      className="relative w-24 h-24 rounded-full flex items-center justify-center"
                      style={{
                        background: "linear-gradient(135deg, color-mix(in oklab, var(--color-indigo-500) 25%, transparent), color-mix(in oklab, var(--color-violet-600) 15%, transparent))",
                        border: "2px solid color-mix(in oklab, var(--color-indigo-500) 45%, transparent)",
                        boxShadow: "0 0 60px -10px color-mix(in oklab, var(--color-indigo-500) 60%, transparent), 0 0 120px -30px color-mix(in oklab, var(--color-violet-600) 40%, transparent)",
                      }}
                    >
                      <Lock size={36} className="text-indigo-300" />
                    </div>
                  </div>

                  {/* Text */}
                  <div
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest mb-4"
                    style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 30%, transparent)" }}
                  >
                    <Crown size={10} /> Pro Feature
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">Business Partners</h2>
                  <p className="text-muted-foreground text-sm sm:text-base max-w-md mb-8 leading-relaxed">
                    Track profit-sharing with your business partners, record payouts, and generate payment receipts — all in one place.
                  </p>

                  {/* Feature bullets */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-10 w-full max-w-lg text-left">
                    {[
                      { icon: Handshake, label: "Partner revenue sharing", desc: "Set % splits per product" },
                      { icon: Banknote, label: "Payout tracking", desc: "Log cash, bKash, bank transfers" },
                      { icon: Receipt, label: "Payment receipts", desc: "Download PNG receipts instantly" },
                      { icon: History, label: "Transaction history", desc: "Full ledger per partner" },
                    ].map(({ icon: Icon, label, desc }) => (
                      <div
                        key={label}
                        className="flex items-start gap-3 p-3 rounded-xl"
                        style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
                      >
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 18%, transparent)" }}>
                          <Icon size={14} className="text-indigo-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground leading-tight">{label}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* CTA */}
                  <button
                    onClick={() => (window.location.href = "/pricing")}
                    className="group flex items-center gap-2.5 px-8 py-3.5 rounded-xl font-bold text-white text-base transition-all hover:scale-105 active:scale-95"
                    style={{
                      background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))",
                      boxShadow: "0 0 40px -8px color-mix(in oklab, var(--color-indigo-500) 70%, transparent), 0 8px 32px -8px rgba(0,0,0,0.4)",
                    }}
                  >
                    <Zap size={18} className="group-hover:animate-bounce" />
                    Upgrade to Pro — Access Partner Sharing
                  </button>

                  {planStatus === "trial" && (
                    <p className="text-xs text-muted-foreground mt-4">
                      You&apos;re on a Free Trial. Upgrade anytime to unlock all Pro features.
                    </p>
                  )}
                </div>
              </div>
            ) : partnersLoading ? (
              <div className="flex items-center justify-center py-20 text-muted-foreground text-sm">Loading partners…</div>
            ) : partners.length === 0 ? (
              <Card style={{ background: "color-mix(in oklab, var(--color-indigo-500) 6%, transparent)", border: "1px dashed color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
                <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)" }}>
                    <Handshake size={28} className="text-indigo-400" />
                  </div>
                  <div className="text-center">
                    <p className="font-semibold text-foreground">No business partners yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Add a partner to track product-wise profit sharing.</p>
                  </div>
                  <Button onClick={openAddPartner} className="gap-2"><Plus size={14} /> Add First Partner</Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {partners.map((p) => {
                  const shares = Object.entries(p.productShares).filter(([, v]) => v > 0);
                  return (
                    <Card key={p.id} className="group" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <CardContent className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm text-indigo-300" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
                              {p.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-foreground text-sm">{p.name}</p>
                              {p.contact && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                  <Phone size={10} /> {p.contact}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEditPartner(p)}><Edit2 size={12} /></Button>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => handleDeletePartner(p.id, p.name)}><Trash2 size={12} /></Button>
                          </div>
                        </div>
                        {shares.length > 0 ? (
                          <div className="space-y-1.5">
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Product Shares</p>
                            <div className="flex flex-wrap gap-1.5">
                              {shares.map(([product, pct]) => (
                                <span key={product} className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
                                  {product}: {pct}%
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">No product shares configured</p>
                        )}
                        <Button variant="outline" size="sm" className="w-full gap-2 mt-1 text-xs" onClick={() => handleViewReport(p.id)}>
                          <Eye size={12} /> View Ledger Report
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Retroactive Fix for Historical Data */}
            {partners.length > 0 && (
              <div className="rounded-xl p-4 space-y-3 mt-2" style={{ background: "rgba(14,165,233,0.06)", border: "1px solid rgba(14,165,233,0.18)" }}>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: "rgba(14,165,233,0.15)" }}>
                    <History size={15} className="text-sky-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white">Fix Historical Partner Balances</p>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      Marks partner shares as <span className="text-sky-400 font-semibold">Settled (Historical)</span> — but only for records where the <span className="text-white font-semibold">customer has already paid</span>. Records with pending customer payments are skipped and stay as <span className="text-amber-400 font-semibold">Pending</span> in the partner ledger.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap pl-11">
                  <label className="text-xs text-slate-400 shrink-0">Records on or before:</label>
                  <Input
                    type="date"
                    value={retroactiveCutoff}
                    onChange={(e) => { setRetroactiveCutoff(e.target.value); setRetroactivePreview(null); setRetroactiveResult(null); }}
                    className="h-8 text-xs px-2 bg-slate-800/60 border-slate-700 text-white w-40"
                  />
                  <Button
                    size="sm"
                    onClick={handleRetroactivePreview}
                    disabled={retroactivePreviewLoading || retroactiveLoading}
                    className="gap-1.5 h-8 text-xs"
                    style={{ background: "color-mix(in oklab, var(--color-indigo-500) 18%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 35%, transparent)", color: "var(--color-indigo-300)" }}
                  >
                    {retroactivePreviewLoading ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} />}
                    Preview
                  </Button>
                </div>

                {/* Dry-run preview summary */}
                {retroactivePreview && !retroactiveResult && (
                  <div className="ml-11 rounded-lg p-3 space-y-2" style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(14,165,233,0.2)" }}>
                    <p className="text-xs font-semibold text-sky-300">Safety Check — What will happen:</p>
                    <div className="flex gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                        <p className="text-xs text-white">
                          <span className="font-bold text-sky-300">{retroactivePreview.wouldSettle}</span> record{retroactivePreview.wouldSettle !== 1 ? "s" : ""} will be settled
                          <span className="text-slate-500 ml-1">(customer paid ✓)</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                        <p className="text-xs text-white">
                          <span className="font-bold text-amber-300">{retroactivePreview.wouldSkip}</span> record{retroactivePreview.wouldSkip !== 1 ? "s" : ""} will be skipped
                          <span className="text-slate-500 ml-1">(customer payment pending)</span>
                        </p>
                      </div>
                    </div>
                    {retroactivePreview.wouldSettle === 0 ? (
                      <p className="text-xs text-slate-500">No eligible records found — nothing to settle in this date range.</p>
                    ) : (
                      <Button
                        size="sm"
                        onClick={handleRetroactiveFix}
                        disabled={retroactiveLoading}
                        className="gap-1.5 h-8 text-xs mt-1"
                        style={{ background: "rgba(14,165,233,0.22)", border: "1px solid rgba(14,165,233,0.4)", color: "#7dd3fc" }}
                      >
                        {retroactiveLoading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                        Apply Fix ({retroactivePreview.wouldSettle} records)
                      </Button>
                    )}
                  </div>
                )}

                {/* Applied result */}
                {retroactiveResult && (
                  <div className="ml-11 rounded-lg p-3 space-y-1" style={{ background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.2)" }}>
                    <p className="text-xs font-semibold text-emerald-300">✓ Fix Applied</p>
                    <p className="text-xs text-slate-400">
                      <span className="text-white font-semibold">{retroactiveResult.marked}</span> record{retroactiveResult.marked !== 1 ? "s" : ""} marked as Settled (Historical)
                      {(retroactiveResult.skipped ?? 0) > 0 && (
                        <> · <span className="text-amber-300 font-semibold">{retroactiveResult.skipped}</span> skipped (customer payment still pending)</>
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "overview" && (
        <>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 24-Month Revenue Growth Line Chart */}
          <Card className="lg:col-span-2">
            <CardHeader className="border-b border-border bg-muted/20 pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Revenue Growth — Last 24 Months</CardTitle>
                <span className="text-xs text-muted-foreground">Historical + current records</span>
              </div>
            </CardHeader>
            <CardContent className="pt-6 pb-2 px-2">
              {lineChartData.some(d => d.revenue > 0) ? (
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={lineChartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                    <defs>
                      <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-indigo-500)" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="var(--color-indigo-500)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#94a3b8" }} interval={2} />
                    <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickFormatter={(v: number) => `${symbol}${convert(v) >= 1000 ? `${(convert(v)/1000).toFixed(1)}k` : convert(v).toFixed(0)}`} />
                    <RechartsTooltip content={<BDTTooltip formatPrice={formatPrice} />} />
                    <Area type="monotone" dataKey="revenue" stroke="var(--color-indigo-500)" strokeWidth={2.5} fill="url(#revenueGrad)" dot={false} activeDot={{ r: 5, fill: "var(--color-indigo-500)" }} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[260px] flex items-center justify-center text-muted-foreground text-sm">No data yet — import history to see the growth curve</div>
              )}
            </CardContent>
          </Card>

          {/* Last 6 Months Bar Chart */}
          <Card>
            <CardHeader className="border-b border-border bg-muted/20 pb-4">
              <CardTitle className="text-base">Last 6 Months Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 pb-2 px-2">
              {monthlyRevenueChart.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={monthlyRevenueChart} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#94a3b8" }} tickFormatter={(v: number) => `${symbol}${convert(v).toFixed(0)}`} />
                    <RechartsTooltip content={<BDTTooltip formatPrice={formatPrice} />} />
                    <Bar dataKey="revenue" fill="var(--color-indigo-500)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[260px] flex items-center justify-center text-muted-foreground text-sm">No data yet</div>
              )}
            </CardContent>
          </Card>

          {/* All-Time Product Performance Pie */}
          <Card>
            <CardHeader className="border-b border-border bg-muted/20 pb-4">
              <CardTitle className="text-base">Product Performance — All Time</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 pb-2 px-2">
              {allTimeProductRevenue.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={allTimeProductRevenue}
                      dataKey="revenue"
                      nameKey="product"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      label={({ product, percent }: any) => `${product} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                    >
                      {allTimeProductRevenue.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <RechartsTooltip content={<PieTooltip formatPrice={formatPrice} />} />
                    <Legend formatter={(value: string) => <span className="text-sm">{value}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[260px] flex items-center justify-center text-muted-foreground text-sm">No data yet</div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="border-b border-border bg-muted/20 px-4 sm:px-6">
            <div className="flex flex-col gap-3">
              <CardTitle className="text-base sm:text-lg">Transaction History</CardTitle>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                  <Input placeholder="Search name or Gmail..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-8 h-9" />
                </div>
                <Select value={dateFilter} onValueChange={setDateFilter}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Time</SelectItem>
                    <SelectItem value="this_month">This Month</SelectItem>
                    <SelectItem value="last_month">Last Month</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={productFilter} onValueChange={setProductFilter}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Products</SelectItem>
                    {products.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4 sm:pl-6 w-10">
                    <Checkbox
                      checked={financeSelection.allSelected}
                      onCheckedChange={financeSelection.toggleAll}
                      aria-label="Select all"
                      {...(financeSelection.someSelected ? { "data-state": "indeterminate" } : {})}
                    />
                  </TableHead>
                  <TableHead className="whitespace-nowrap">Date</TableHead>
                  <TableHead className="whitespace-nowrap">Customer</TableHead>
                  <TableHead className="whitespace-nowrap">Product</TableHead>
                  <TableHead className="whitespace-nowrap hidden sm:table-cell">Account</TableHead>
                  <TableHead className="whitespace-nowrap hidden md:table-cell">WhatsApp</TableHead>
                  <TableHead className="whitespace-nowrap hidden lg:table-cell">FB ID/Link</TableHead>
                  <TableHead className="whitespace-nowrap">Type</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                  <TableHead className="text-right pr-4 sm:pr-6 whitespace-nowrap">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                ) : paginatedRecords.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">No records found.</TableCell></TableRow>
                ) : (
                  paginatedRecords.map((record: any) => {
                    const isRecordSelected = financeSelection.isSelected(record.id);
                    return (
                    <TableRow key={record.id} className={isRecordSelected ? "bg-blue-900/20 hover:bg-blue-900/30" : ""}>
                      <TableCell className="pl-4 sm:pl-6 w-10">
                        <Checkbox
                          checked={isRecordSelected}
                          onCheckedChange={() => financeSelection.toggle(record.id)}
                          aria-label={`Select ${record.customerName}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium text-muted-foreground whitespace-nowrap text-xs sm:text-sm">{format(new Date(record.date), "MMM d, yyyy")}</TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{record.customerName}</div>
                        {record.profileName && <div className="text-xs text-muted-foreground">{record.profileName}</div>}
                      </TableCell>
                      <TableCell><Badge variant="secondary" className="text-xs">{record.product || "Netflix"}</Badge></TableCell>
                      <TableCell className="text-sm text-muted-foreground hidden sm:table-cell">{record.gmail || "—"}</TableCell>
                      <TableCell className="text-xs text-blue-300 hidden md:table-cell whitespace-nowrap">
                        {record.whatsappNumber ? (
                          <a href={`https://wa.me/${record.whatsappNumber}`} target="_blank" rel="noopener noreferrer" className="hover:underline">{record.whatsappNumber}</a>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-indigo-300 hidden lg:table-cell max-w-[140px]">
                        {record.facebookId ? (
                          record.facebookId.startsWith("http") ? (
                            <a href={record.facebookId} target="_blank" rel="noopener noreferrer" className="hover:underline truncate block">{record.facebookId.replace(/https?:\/\/(www\.)?facebook\.com\//, "fb/")}</a>
                          ) : <span className="truncate block">{record.facebookId}</span>
                        ) : "—"}
                      </TableCell>
                      <TableCell>
                        {record.type === "new" ? (
                          <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200 gap-1 pr-2"><ArrowUpRight size={12} /> New</Badge>
                        ) : record.type === "historical" || record.isHistorical ? (
                          <Badge variant="secondary" className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200 gap-1 pr-2 whitespace-nowrap">📋 Historical</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200 gap-1 pr-2"><RefreshCcw size={12} /> Renewal</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-bold text-foreground whitespace-nowrap">{formatPrice(record.price)}</TableCell>
                      <TableCell className="text-right pr-4 sm:pr-6">
                        {!isViewOnly && (
                          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive h-7 w-7 p-0" onClick={() => handleDeleteRecord(record.id)}>
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-t border-border">
                <p className="text-xs sm:text-sm text-muted-foreground">{filteredRecords.length} records</p>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                    <ChevronLeft size={16} />
                  </Button>
                  <span className="text-xs sm:text-sm font-medium whitespace-nowrap">Page {page}/{totalPages}</span>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <BulkActionBar
          count={financeSelection.count}
          onClear={financeSelection.clear}
          actions={[
            ...(!isViewOnly ? [{
              label: "Bulk Delete",
              icon: <Trash2 size={14} />,
              className: "text-red-400 hover:text-red-300 hover:bg-red-500/10",
              onClick: handleBulkDeleteRecords,
              confirm: {
                title: `Delete ${financeSelection.count} transaction(s)?`,
                description: `This will permanently remove ${financeSelection.count} transaction record(s). Revenue totals will recalculate. This action cannot be undone.`,
                confirmLabel: `Delete ${financeSelection.count}`,
                confirmClassName: "bg-red-600 hover:bg-red-700 text-white",
              },
            }] : []),
          ]}
        />

        {(data?.expenses?.length ?? 0) > 0 && (
          <Card>
            <CardHeader className="border-b border-border bg-muted/20 px-4 sm:px-6">
              <CardTitle className="text-base sm:text-lg">Expenses</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4 sm:pl-6 whitespace-nowrap">Date</TableHead>
                    <TableHead className="whitespace-nowrap">Description</TableHead>
                    <TableHead className="whitespace-nowrap hidden sm:table-cell">Category</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                    <TableHead className="text-right pr-4 sm:pr-6 whitespace-nowrap">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.expenses.map((expense: any) => (
                    <TableRow key={expense.id}>
                      <TableCell className="pl-4 sm:pl-6 font-medium text-muted-foreground whitespace-nowrap text-xs sm:text-sm">{format(new Date(expense.date), "MMM d, yyyy")}</TableCell>
                      <TableCell className="font-medium text-sm">{expense.description}</TableCell>
                      <TableCell className="hidden sm:table-cell"><Badge variant="outline" className="capitalize">{expense.category.replace(/_/g, ' ')}</Badge></TableCell>
                      <TableCell className="text-right font-bold text-destructive whitespace-nowrap">−{formatPrice(expense.amount)}</TableCell>
                      <TableCell className="text-right pr-4 sm:pr-6">
                        {!isViewOnly && (
                          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => handleDeleteExpense(expense.id)}>
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        )}
        </>
        )}
      </div>

      {/* Add / Edit Partner Dialog */}
      <Dialog open={isPartnerFormOpen} onOpenChange={setIsPartnerFormOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPartner ? "Edit Partner" : "Add Business Partner"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Partner Name <span className="text-destructive">*</span></Label>
              <Input placeholder="e.g. Rahim Hossain" value={partnerName} onChange={e => setPartnerName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>WhatsApp / Contact Number</Label>
              <Input placeholder="e.g. 01XXXXXXXXX" value={partnerContact} onChange={e => setPartnerContact(e.target.value)} />
            </div>
            <div className="space-y-3">
              <Label>Product-wise Profit Share (%)</Label>
              <p className="text-xs text-muted-foreground -mt-1">Enter the % of each product's sale revenue that goes to this partner. Leave blank or 0 to skip.</p>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {knownProducts.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    No categories found. Add categories in the <strong>Category Manager</strong> first — they'll appear here automatically.
                  </p>
                ) : knownProducts.map(product => (
                  <div key={product} className="flex items-center gap-3">
                    <span className="text-sm font-medium w-36 shrink-0 truncate">{product}</span>
                    <div className="flex items-center gap-1.5 flex-1">
                      <Input
                        type="number" min="0" max="100" step="0.1"
                        placeholder="0"
                        value={partnerShares[product] ?? ""}
                        onChange={e => setPartnerShares(s => ({ ...s, [product]: e.target.value }))}
                        className="h-8 text-sm"
                      />
                      <span className="text-muted-foreground text-sm shrink-0">%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setIsPartnerFormOpen(false)}>Cancel</Button>
              <Button className="flex-1" onClick={handleSavePartner}>{editingPartner ? "Update" : "Add Partner"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Partner Ledger Report Sheet */}
      <Sheet open={isReportOpen} onOpenChange={setIsReportOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader className="mb-4">
            <SheetTitle className="flex items-center gap-2">
              <Handshake size={16} className="text-indigo-400" />
              {partnerReport ? partnerReport.partner.name : "Partner Report"}
            </SheetTitle>
          </SheetHeader>
          {reportLoading ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground text-sm">Loading report…</div>
          ) : partnerReport ? (
            <div className="space-y-5">
              {partnerReport.partner.contact && (
                <p className="text-sm text-muted-foreground flex items-center gap-1.5"><Phone size={12} /> {partnerReport.partner.contact}</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl p-4" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
                  <p className="text-xs text-blue-300/70 font-medium uppercase tracking-wider">Total Revenue</p>
                  <p className="text-xl font-bold text-blue-300 mt-1">{formatPrice(partnerReport.totalRevenue)}</p>
                </div>
                <div className="rounded-xl p-4" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 10%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
                  <p className="text-xs text-indigo-300/70 font-medium uppercase tracking-wider">Total Share</p>
                  <p className="text-xl font-bold text-indigo-300 mt-1">{formatPrice(partnerReport.totalPartnerShare)}</p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Product Shares</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(partnerReport.partner.productShares).filter(([, v]) => v > 0).map(([product, pct]) => (
                    <span key={product} className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
                      {product}: {pct}%
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Transactions ({partnerReport.transactions.length})</p>
                {partnerReport.transactions.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">No transactions found for this partner.</p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {partnerReport.transactions.map((tx) => {
                      const isSettled = tx.partnerShareSettled;
                      const isPending = !isSettled && tx.customerPaymentStatus === "Unpaid";
                      const isDue = !isSettled && !isPending;
                      return (
                      <div key={tx.id}
                        className={`rounded-lg p-3 flex items-center justify-between gap-2 ${isSettled ? "opacity-70" : ""}`}
                        style={{
                          background: isSettled ? "rgba(14,165,233,0.05)" : isPending ? "rgba(245,158,11,0.05)" : "rgba(255,255,255,0.03)",
                          border: isSettled ? "1px solid rgba(14,165,233,0.15)" : isPending ? "1px solid rgba(245,158,11,0.18)" : "1px solid rgba(255,255,255,0.07)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-medium truncate">{tx.customerName}</p>
                            {isSettled && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style={{ background: "rgba(14,165,233,0.15)", color: "#7dd3fc", border: "1px solid rgba(14,165,233,0.25)" }}>
                                Settled (Old)
                              </span>
                            )}
                            {isPending && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style={{ background: "rgba(245,158,11,0.15)", color: "#fcd34d", border: "1px solid rgba(245,158,11,0.3)" }}>
                                Pending (Customer hasn't paid)
                              </span>
                            )}
                            {isDue && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
                                Due (New)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {format(new Date(tx.date), "MMM d, yyyy")} · {tx.product} · {tx.sharePercent}%
                          </p>
                          {isPending && !isViewOnly && (
                            <button
                              onClick={() => handleMarkCustomerPaid(tx.id)}
                              className="mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-md transition-colors"
                              style={{ background: "rgba(245,158,11,0.15)", color: "#fcd34d", border: "1px solid rgba(245,158,11,0.25)" }}
                            >
                              ✓ Mark Customer as Paid
                            </button>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-muted-foreground">{formatPrice(tx.revenue, 0)}</p>
                          <p className={`text-sm font-bold ${isSettled ? "text-sky-400/70 line-through" : isPending ? "text-amber-400/60 italic" : "text-indigo-400"}`}>
                            {formatPrice(tx.partnerShare)}
                          </p>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* ── Payouts Summary Sheet ── */}
      <Sheet open={isPayoutsOpen} onOpenChange={setIsPayoutsOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader className="mb-5">
            <SheetTitle className="flex items-center justify-between gap-2 pr-8 text-base sm:text-lg">
              <span className="flex items-center gap-2 min-w-0">
                <Banknote size={16} className="text-indigo-400 shrink-0" />
                <span className="truncate">Partner Payout Center</span>
              </span>
              <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs gap-1 text-slate-400 hover:text-white border-slate-700"
                onClick={fetchPayoutsSummary} disabled={payoutsLoading}>
                <RefreshCcw size={11} className={payoutsLoading ? "animate-spin" : ""} />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            </SheetTitle>
          </SheetHeader>

          {payoutsLoading ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground text-sm">Loading payouts…</div>
          ) : !payoutsSummary || payoutsSummary.partners.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
              <Users size={32} className="text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">No partners configured yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* This Month Net Profit Banner */}
              {payoutsSummary.currentMonth && (
                <div className="rounded-xl p-3 space-y-2" style={{ background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.2)" }}>
                  <p className="text-[10px] font-semibold text-emerald-400/70 uppercase tracking-wider">This Month's Net Profit Basis</p>
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="text-emerald-300 font-bold tabular-nums">{formatPrice(payoutsSummary.currentMonth.revenue)}</span>
                    <span className="text-muted-foreground/60">Revenue</span>
                    <span className="text-muted-foreground/40">−</span>
                    <span className="text-red-300 font-bold tabular-nums">{formatPrice(payoutsSummary.currentMonth.expenses)}</span>
                    <span className="text-muted-foreground/60">Expenses</span>
                    <span className="text-muted-foreground/40">=</span>
                    <span className="text-emerald-300 font-black tabular-nums text-sm">{formatPrice(payoutsSummary.currentMonth.netProfit)}</span>
                    <span className="text-emerald-400/60 font-semibold">Net Profit</span>
                  </div>
                  {payoutsSummary.totalEarnedThisMonth !== undefined && (
                    <p className="text-[10px] text-emerald-400/50">All partners earned {formatPrice(payoutsSummary.totalEarnedThisMonth)} from this month's net profit</p>
                  )}
                </div>
              )}
              {/* Total Balance Due Banner */}
              <div className="rounded-2xl p-4" style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--color-indigo-500) 18%, transparent) 0%, color-mix(in oklab, var(--color-violet-600) 10%, transparent) 100%)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 30%, transparent)" }}>
                <p className="text-xs font-semibold text-indigo-300/70 uppercase tracking-wider">Total Balance Due (All Partners · All Time)</p>
                <p className="text-3xl font-black text-indigo-300 mt-1">{formatPrice(payoutsSummary.totalDue)}</p>
                <p className="text-[10px] text-indigo-400/60 mt-1">Accumulated from per-month net profit — expenses matched to their own month</p>
              </div>

              {/* Per-partner rows */}
              {payoutsSummary.partners.map(partner => (
                <div key={String(partner.id)} className="rounded-2xl p-4 space-y-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-foreground">{partner.name}</p>
                      {partner.contact && <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1"><Phone size={10} />{partner.contact}</p>}
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs gap-1 text-slate-400 hover:text-white border-slate-700"
                        onClick={() => fetchPaymentHistory(partner)}>
                        <History size={12} /> History
                      </Button>
                      <Button size="sm" className="h-7 px-3 text-xs gap-1.5 font-bold"
                        style={{ background: "linear-gradient(135deg,var(--color-indigo-600),var(--color-violet-600))", boxShadow: "0 0 16px -4px color-mix(in oklab, var(--color-indigo-500) 60%, transparent)" }}
                        onClick={() => openPaymentDialog(partner)}
                        disabled={partner.balance <= 0}>
                        <Banknote size={12} /> Pay
                      </Button>
                    </div>
                  </div>
                  {(() => {
                    const hasSettled = (partner.settledAllTime ?? 0) > 0;
                    const hasPending = (partner.pendingAllTime ?? 0) > 0;
                    const hasThisMonth = (partner.earnedThisMonth ?? 0) > 0;
                    const extraCols = (hasSettled ? 1 : 0) + (hasPending ? 1 : 0) + (hasThisMonth ? 1 : 0);
                    return (
                    <div className={`grid gap-2 text-center grid-cols-2 min-[420px]:grid-cols-3 ${3 + extraCols >= 6 ? "sm:grid-cols-6" : 3 + extraCols === 5 ? "sm:grid-cols-5" : 3 + extraCols === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
                      {hasThisMonth && (
                        <div className="rounded-xl py-2.5 px-2" style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.25)" }}>
                          <p className="text-[10px] text-emerald-400/70 font-medium uppercase tracking-wider">This Month</p>
                          <p className="text-sm font-bold text-emerald-300 mt-0.5 tabular-nums">{formatPrice(partner.earnedThisMonth ?? 0, 0)}</p>
                        </div>
                      )}
                      <div className="rounded-xl py-2.5 px-2" style={{ background: "rgba(59,130,246,0.08)", border: "1px solid rgba(59,130,246,0.18)" }}>
                        <p className="text-[10px] text-blue-400/70 font-medium uppercase tracking-wider">All Time</p>
                        <p className="text-sm font-bold text-blue-300 mt-0.5 tabular-nums">{formatPrice(partner.earnedAllTime, 0)}</p>
                      </div>
                      {hasSettled && (
                        <div className="rounded-xl py-2.5 px-2" style={{ background: "rgba(14,165,233,0.07)", border: "1px solid rgba(14,165,233,0.18)" }}>
                          <p className="text-[10px] text-sky-400/70 font-medium uppercase tracking-wider">Settled</p>
                          <p className="text-sm font-bold text-sky-300 mt-0.5 tabular-nums">{formatPrice(partner.settledAllTime ?? 0, 0)}</p>
                        </div>
                      )}
                      {hasPending && (
                        <div className="rounded-xl py-2.5 px-2" style={{ background: "rgba(245,158,11,0.07)", border: "1px solid rgba(245,158,11,0.2)" }}>
                          <p className="text-[10px] text-amber-400/70 font-medium uppercase tracking-wider">Pending</p>
                          <p className="text-sm font-bold text-amber-300 mt-0.5 tabular-nums">{formatPrice(partner.pendingAllTime ?? 0, 0)}</p>
                        </div>
                      )}
                      <div className="rounded-xl py-2.5 px-2" style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.18)" }}>
                        <p className="text-[10px] text-emerald-400/70 font-medium uppercase tracking-wider">Paid</p>
                        <p className="text-sm font-bold text-emerald-300 mt-0.5 tabular-nums">{formatPrice(partner.paidAllTime, 0)}</p>
                      </div>
                      <div className={`rounded-xl py-2.5 px-2 ${(3 + extraCols) % 2 === 1 ? "col-span-2 min-[420px]:col-span-1" : ""}`} style={{ background: partner.balance > 0 ? "rgba(239,68,68,0.08)" : "rgba(255,255,255,0.03)", border: partner.balance > 0 ? "1px solid rgba(239,68,68,0.22)" : "1px solid rgba(255,255,255,0.06)" }}>
                        <p className={`text-[10px] font-medium uppercase tracking-wider ${partner.balance > 0 ? "text-red-400/70" : "text-muted-foreground"}`}>Balance</p>
                        <p className={`text-sm font-bold mt-0.5 tabular-nums ${partner.balance > 0 ? "text-red-300" : "text-muted-foreground"}`}>{formatPrice(partner.balance, 0)}</p>
                      </div>
                    </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* ── Record Payment Dialog ── */}
      <Dialog open={isPaymentOpen} onOpenChange={v => { setIsPaymentOpen(v); if (!v) setPayConfirmStep(false); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard size={15} className="text-indigo-400" />
              {payConfirmStep ? "Confirm Payment" : `Pay ${selectedPayPartner?.name}`}
            </DialogTitle>
          </DialogHeader>

          {!payConfirmStep ? (
            <div className="space-y-4 pt-1">
              {selectedPayPartner && (
                <div className="rounded-xl p-3 flex items-center justify-between" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 10%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
                  <p className="text-xs text-indigo-300/70">Balance Due</p>
                  <p className="text-lg font-black text-indigo-300">{formatPrice(selectedPayPartner.balance)}</p>
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Amount ({symbol}) <span className="text-destructive">*</span></Label>
                <Input type="number" min="0.01" step="0.01" placeholder="0.00"
                  value={payAmount} onChange={e => setPayAmount(e.target.value)} className="text-lg font-bold h-11" />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Note <span className="text-muted-foreground text-xs font-normal">(optional)</span></Label>
                <Input placeholder="e.g. Paid via bKash 01XXXXXXX" value={payNote} onChange={e => setPayNote(e.target.value)} />
              </div>
              <div className="flex gap-2 pt-1">
                <Button variant="outline" className="flex-1" onClick={() => setIsPaymentOpen(false)}>Cancel</Button>
                <Button className="flex-1 gap-2" onClick={() => setPayConfirmStep(true)}
                  style={{ background: "linear-gradient(135deg,var(--color-indigo-600),var(--color-violet-600))" }}>
                  <ShieldCheck size={14} /> Review & Confirm
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="rounded-2xl p-4 space-y-2" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 8%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Partner</span><span className="font-bold">{selectedPayPartner?.name}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Amount</span><span className="font-black text-indigo-300 text-base">{formatPrice(parseFloat(payAmount || "0"))}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Method</span><span className="font-semibold">{payMethod}</span></div>
                {payNote && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Note</span><span className="font-medium text-right max-w-[200px] truncate">{payNote}</span></div>}
              </div>
              <div className="rounded-lg p-3 flex items-start gap-2" style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)" }}>
                <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-300">This action will be permanently recorded in the payment history and cannot be undone.</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setPayConfirmStep(false)}>← Back</Button>
                <Button className="flex-1 gap-2 font-bold" disabled={paymentSaving}
                  style={{ background: "linear-gradient(135deg,var(--color-indigo-600),var(--color-violet-600))", boxShadow: "0 0 20px -4px color-mix(in oklab, var(--color-indigo-500) 50%, transparent)" }}
                  onClick={handleRecordPayment}>
                  {paymentSaving
                    ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</>
                    : <><CheckCircle2 size={14} /> Confirm Payment</>}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Payment History Sheet ── */}
      <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader className="mb-5">
            <SheetTitle className="flex items-center gap-2">
              <History size={15} className="text-indigo-400" />
              {historyPartner?.name} — Payment History
            </SheetTitle>
          </SheetHeader>
          {historyLoading ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground text-sm">Loading history…</div>
          ) : paymentHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
              <Receipt size={32} className="text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">No payments recorded yet for this partner.</p>
              {historyPartner && (
                <Button size="sm" className="mt-2 gap-2" style={{ background: "linear-gradient(135deg,var(--color-indigo-600),var(--color-violet-600))" }}
                  onClick={() => { setIsHistoryOpen(false); openPaymentDialog(historyPartner); }}>
                  <Banknote size={13} /> Record First Payment
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">{paymentHistory.length} payment{paymentHistory.length !== 1 ? "s" : ""} recorded</p>
              {paymentHistory.map(pmt => (
                <div key={pmt.id} className="rounded-xl p-4 flex items-center justify-between gap-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-emerald-300 tabular-nums">{formatPrice(Number(pmt.amount))}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 15%, transparent)", color: "var(--color-indigo-300)" }}>{pmt.method}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{format(new Date(pmt.date), "dd MMM yyyy, h:mm a")}</p>
                    {pmt.note && <p className="text-xs text-slate-400 truncate">{pmt.note}</p>}
                  </div>
                  <Button size="sm" variant="outline" className="shrink-0 h-8 px-2.5 text-xs gap-1.5 border-slate-700 text-slate-400 hover:text-white hover:border-indigo-500/50"
                    disabled={invoiceDownloading}
                    onClick={() => downloadInvoiceImage(pmt, historyPartner?.name || "Partner", historyPartner?.balance ?? 0)}>
                    {invoiceDownloading && invoiceData?.payment.id === pmt.id
                      ? <><div className="w-3 h-3 border-2 border-slate-500 border-t-white rounded-full animate-spin" /> Generating…</>
                      : <><ImageDown size={12} /> Download</>}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* ── Off-screen invoice renderer (captured by html2canvas) ── */}
      {invoiceData && (
        <div
          ref={invoiceRef}
          style={{
            position: "fixed",
            left: "-9999px",
            top: 0,
            width: 520,
            fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
            background: "#0d1117",
            borderRadius: 16,
            overflow: "hidden",
            boxShadow: "0 25px 80px rgba(0,0,0,0.8)",
          }}
        >
          {/* Header */}
          <div style={{
            background: "linear-gradient(135deg, var(--color-indigo-950) 0%, #312e81 50%, #4c1d95 100%)",
            padding: "28px 32px 24px",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            borderBottom: "1px solid color-mix(in oklab, var(--color-indigo-500) 30%, transparent)",
          }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{
                  width: 28, height: 28, borderRadius: 8,
                  background: "linear-gradient(135deg,var(--color-indigo-500),var(--color-violet-500))",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <div style={{ width: 10, height: 10, borderRadius: 3, background: "#fff" }} />
                </div>
                <span style={{ fontSize: 15, fontWeight: 800, color: "#e0e7ff", letterSpacing: -0.5 }}>THE SUBSPOT PRO</span>
              </div>
              <div style={{ fontSize: 11, color: "rgba(165,180,252,0.6)", letterSpacing: 0.3 }}>thesubspot.com</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{
                fontSize: 10, fontWeight: 700, color: "var(--color-indigo-300)",
                letterSpacing: 2, textTransform: "uppercase", marginBottom: 4,
              }}>Payment Receipt</div>
              <div style={{
                fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.5)",
                fontFamily: "monospace", letterSpacing: 1,
              }}>#{invoiceData.payment.id.slice(-8).toUpperCase()}</div>
            </div>
          </div>

          {/* Body */}
          <div style={{ padding: "28px 32px" }}>
            {/* Billed To */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: "rgba(165,180,252,0.5)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 }}>
                Billed To
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, color: "#f1f5f9", letterSpacing: -0.5 }}>
                {invoiceData.partnerName}
              </div>
            </div>

            {/* Meta row */}
            <div style={{
              display: "flex", gap: 0,
              borderRadius: 10, overflow: "hidden",
              border: "1px solid rgba(255,255,255,0.06)",
              marginBottom: 24,
            }}>
              {[
                { label: "Date", value: format(new Date(invoiceData.payment.date), "dd MMM yyyy") },
                { label: "Method", value: invoiceData.payment.method },
                { label: "Transaction ID", value: `#${invoiceData.payment.id.slice(-8).toUpperCase()}` },
              ].map((item, i) => (
                <div key={item.label} style={{
                  flex: 1,
                  padding: "12px 14px",
                  background: i % 2 === 0 ? "rgba(255,255,255,0.03)" : "rgba(255,255,255,0.015)",
                  borderRight: i < 2 ? "1px solid rgba(255,255,255,0.06)" : "none",
                }}>
                  <div style={{ fontSize: 9, fontWeight: 600, color: "rgba(165,180,252,0.5)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 4 }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0", fontFamily: item.label === "Transaction ID" ? "monospace" : "inherit" }}>
                    {item.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Amount box */}
            <div style={{
              background: "linear-gradient(135deg, color-mix(in oklab, var(--color-indigo-500) 20%, transparent) 0%, color-mix(in oklab, var(--color-violet-600) 15%, transparent) 100%)",
              border: "1px solid color-mix(in oklab, var(--color-indigo-500) 40%, transparent)",
              borderRadius: 12,
              padding: "20px 24px",
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 600, color: "rgba(165,180,252,0.6)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 4 }}>
                  Amount Paid
                </div>
                <div style={{ fontSize: 36, fontWeight: 900, color: "var(--color-indigo-300)", letterSpacing: -1, lineHeight: 1 }}>
                  {symbol}{convert(Number(invoiceData.payment.amount)).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: 10, color: "rgba(165,180,252,0.4)", marginTop: 4 }}>{symbol === "$" ? "US Dollar (USD)" : "Bangladeshi Taka (BDT)"}</div>
              </div>
              <div style={{
                width: 52, height: 52, borderRadius: 14,
                background: "color-mix(in oklab, var(--color-indigo-500) 25%, transparent)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <div style={{ fontSize: 24 }}>✓</div>
              </div>
            </div>

            {/* Balance row */}
            {invoiceData.balance > 0 ? (
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "10px 14px", borderRadius: 8,
                background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
                marginBottom: invoiceData.payment.note ? 16 : 0,
              }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "rgba(252,165,165,0.8)" }}>Remaining Balance Due</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: "#fca5a5" }}>
                  {symbol}{convert(invoiceData.balance).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ) : (
              <div style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "10px 14px", borderRadius: 8,
                background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)",
                marginBottom: invoiceData.payment.note ? 16 : 0,
              }}>
                <span style={{ fontSize: 14, color: "#6ee7b7" }}>✓</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: "rgba(110,231,183,0.8)" }}>Account Fully Settled</span>
              </div>
            )}

            {/* Note */}
            {invoiceData.payment.note && (
              <div style={{
                padding: "10px 14px", borderRadius: 8,
                background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
              }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: "rgba(148,163,184,0.5)", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 4 }}>Note</div>
                <div style={{ fontSize: 12, color: "#94a3b8" }}>{invoiceData.payment.note}</div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div style={{
            borderTop: "1px solid rgba(255,255,255,0.06)",
            padding: "18px 32px",
            background: "rgba(255,255,255,0.02)",
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-indigo-300)", marginBottom: 2 }}>
                Thank you for your partnership!
              </div>
              <div style={{ fontSize: 10, color: "rgba(148,163,184,0.45)" }}>
                This is a computer-generated receipt. No signature required.
              </div>
            </div>
            <div style={{
              fontSize: 10, fontWeight: 600, color: "color-mix(in oklab, var(--color-indigo-500) 50%, transparent)",
              textAlign: "right", lineHeight: 1.6,
            }}>
              thesubspot.com<br />
              <span style={{ color: "rgba(148,163,184,0.3)", fontWeight: 400 }}>support@thesubspot.com</span>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import History Dialog */}
      <Dialog open={isImportOpen} onOpenChange={(v) => { setIsImportOpen(v); if (!v) { setImportCsvText(""); setImportParsed([]); setImportErrors([]); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" style={{ background: "var(--color-slate-950)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowUpRight size={18} className="text-indigo-400" />
              Import Historical Records
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              Paste or upload a CSV file. Rows are stored as historical data and included in All-Time analytics. Max 5,000 rows per import.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            {/* Format hint */}
            <div className="rounded-xl p-3 text-xs font-mono" style={{ background: "color-mix(in oklab, var(--color-indigo-500) 8%, transparent)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 20%, transparent)" }}>
              <p className="text-indigo-300 font-semibold mb-1 not-italic font-sans">Expected CSV format:</p>
              <p className="text-slate-400">date, customerName, amount, product, whatsapp, facebook</p>
              <p className="text-slate-500 mt-1">2024-03-15, John Doe, 450, Netflix, 1631787195, https://facebook.com/johndoe</p>
              <p className="text-slate-500 mt-0.5 font-sans text-[10px]">Required: date, customerName, amount · Optional: product, whatsapp (phone/mobile), facebook (fbid/facebooklink)</p>
              <p className="text-slate-500 mt-0.5 font-sans text-[10px]">Column aliases: customer / name, price / revenue, productName / service</p>
            </div>

            {/* File upload */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Upload CSV file</label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => {
                    const text = ev.target?.result as string || "";
                    setImportCsvText(text);
                    const { rows, errors } = parseImportCSV(text);
                    setImportParsed(rows);
                    setImportErrors(errors);
                  };
                  reader.readAsText(file);
                }}
                className="block w-full text-sm text-slate-400 file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-500/20 file:text-indigo-300 hover:file:bg-indigo-500/30 cursor-pointer"
              />
            </div>

            {/* Or paste textarea */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Or paste CSV text directly</label>
              <Textarea
                rows={8}
                placeholder={"date,customerName,amount,product\n2024-01-10,Alice,450,Netflix\n2024-01-12,Bob,500,Spotify"}
                value={importCsvText}
                onChange={(e) => {
                  setImportCsvText(e.target.value);
                  const { rows, errors } = parseImportCSV(e.target.value);
                  setImportParsed(rows);
                  setImportErrors(errors);
                }}
                className="font-mono text-xs resize-none"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}
              />
            </div>

            {/* Parse results */}
            {importCsvText.trim().length > 0 && (
              <div className="rounded-xl p-3 space-y-2" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <div className="w-2 h-2 rounded-full bg-emerald-400" />{importParsed.length} rows ready to import
                  </span>
                  {importErrors.length > 0 && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                      <div className="w-2 h-2 rounded-full bg-rose-400" />{importErrors.length} rows with errors (will be skipped)
                    </span>
                  )}
                </div>
                {importErrors.length > 0 && (
                  <ul className="space-y-0.5 max-h-24 overflow-y-auto">
                    {importErrors.map((err, i) => (
                      <li key={i} className="text-[10px] text-rose-400/70">{err}</li>
                    ))}
                  </ul>
                )}
                {importParsed.length > 0 && (
                  <div className="overflow-x-auto mt-1">
                    <table className="text-[10px] text-slate-400 w-full">
                      <thead>
                        <tr className="text-slate-500 border-b border-white/5">
                          <th className="text-left pb-1 pr-3">Date</th>
                          <th className="text-left pb-1 pr-3">Customer</th>
                          <th className="text-right pb-1 pr-3">Amount</th>
                          <th className="text-left pb-1 pr-3">Product</th>
                          {importParsed.some((r: any) => r.whatsappNumber) && <th className="text-left pb-1 pr-3">WhatsApp</th>}
                          {importParsed.some((r: any) => r.facebookId) && <th className="text-left pb-1">FB ID/Link</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {importParsed.slice(0, 5).map((row: any, i: number) => (
                          <tr key={i} className="border-b border-white/5">
                            <td className="py-1 pr-3">{row.date}</td>
                            <td className="py-1 pr-3">{row.customerName}</td>
                            <td className="py-1 pr-3 text-right text-emerald-400">{formatPrice(parseFloat(row.amount))}</td>
                            <td className="py-1 pr-3">{row.product}</td>
                            {importParsed.some((r: any) => r.whatsappNumber) && <td className="py-1 pr-3 text-blue-300">{row.whatsappNumber || "—"}</td>}
                            {importParsed.some((r: any) => r.facebookId) && (
                              <td className="py-1 max-w-[120px] truncate text-indigo-300">
                                {row.facebookId ? (row.facebookId.startsWith("http") ? <a href={row.facebookId} target="_blank" rel="noopener noreferrer" className="hover:underline">{row.facebookId.replace("https://www.facebook.com/", "fb/")}</a> : row.facebookId) : "—"}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {importParsed.length > 5 && (
                      <p className="text-[10px] text-slate-500 mt-1">…and {importParsed.length - 5} more rows</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Partner Share Settle Options */}
          <div className="rounded-xl p-3 space-y-3 mt-1" style={{ background: "rgba(14,165,233,0.07)", border: "1px solid rgba(14,165,233,0.2)" }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: settleHistoricalShares ? "rgba(14,165,233,0.2)" : "rgba(255,255,255,0.05)", border: "1px solid rgba(14,165,233,0.25)" }}>
                  <CheckCircle2 size={13} className={settleHistoricalShares ? "text-sky-400" : "text-slate-500"} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Auto-Settle Partner Shares</p>
                  <p className="text-[10px] text-slate-400 leading-tight">Records before the cutoff date won't add to Partner Balance Due — their share is marked as already paid (historical).</p>
                </div>
              </div>
              <Switch checked={settleHistoricalShares} onCheckedChange={setSettleHistoricalShares} />
            </div>
            {settleHistoricalShares && (
              <div className="flex items-center gap-2 pl-9">
                <label className="text-[10px] text-slate-400 shrink-0">Settle records before:</label>
                <Input
                  type="date"
                  value={settledCutoffDate}
                  onChange={(e) => setSettledCutoffDate(e.target.value)}
                  className="h-7 text-xs px-2 bg-slate-800/60 border-slate-700 text-white"
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 mt-4">
            <Button variant="outline" onClick={() => { setIsImportOpen(false); setImportCsvText(""); setImportParsed([]); setImportErrors([]); }}>
              Cancel
            </Button>
            <Button
              disabled={importParsed.length === 0 || importLoading}
              onClick={handleImportCSV}
              style={{ background: "linear-gradient(135deg, var(--color-indigo-600), var(--color-violet-600))" }}
            >
              {importLoading
                ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />Importing…</>
                : `Import ${importParsed.length} Record${importParsed.length !== 1 ? "s" : ""}`
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FinanceCalculator />
    </Layout>
  );
}
