import { useGetFinanceRecords, getGetFinanceRecordsQueryKey, useCreateExpense, useDeleteExpense, useDeleteFinanceRecord } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { useEffect, useState, useMemo } from "react";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ArrowUpRight, RefreshCcw, TrendingUp, TrendingDown, DollarSign, Plus, Trash2, Search, Download, ChevronLeft, ChevronRight, Calculator, X, Delete, Users, Phone, Edit2, Eye, Handshake } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { getAuthToken } from "@/lib/auth";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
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
  transactions: Array<{ id: string; date: string; customerName: string; product: string; revenue: number; sharePercent: number; partnerShare: number }>;
};

const CHART_COLORS = ["#3b82f6", "#60a5fa", "#8b5cf6", "#06b6d4", "#10b981", "#ec4899", "#f59e0b", "#84cc16"];

const CATEGORY_LABELS: Record<string, string> = {
  ad_cost: "Ad Cost",
  account_buying: "Account Buying",
  tools: "Tools & Software",
  other: "Other",
};

type CalcMode = "calc" | "margin";

function FinanceCalculator() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CalcMode>("calc");
  const [display, setDisplay] = useState("0");
  const [expr, setExpr] = useState("");
  const [fresh, setFresh] = useState(false);
  const [marginRev, setMarginRev] = useState("");
  const [marginExp, setMarginExp] = useState("");
  const [marginResult, setMarginResult] = useState("");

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

  function calcMargin() {
    const rev = parseFloat(marginRev);
    const exp = parseFloat(marginExp);
    if (isNaN(rev) || isNaN(exp)) { setMarginResult("Enter valid numbers"); return; }
    const profit = rev - exp;
    const margin = rev > 0 ? (profit / rev) * 100 : 0;
    setMarginResult(`Profit: ৳${profit.toFixed(2)} | Margin: ${margin.toFixed(1)}%`);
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
            width: 260,
            background: "rgba(10,12,28,0.97)",
            border: "1px solid rgba(99,102,241,0.35)",
            backdropFilter: "blur(20px)",
            boxShadow: "0 0 60px -10px rgba(99,102,241,0.4), 0 20px 60px -20px rgba(0,0,0,0.8)",
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-indigo-500/15">
            <div className="flex items-center gap-1.5">
              <Calculator size={14} className="text-indigo-400" />
              <span className="text-xs font-bold text-white">Finance Calculator</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMode(m => m === "calc" ? "margin" : "calc")}
                className="text-[10px] px-2 py-0.5 rounded-md font-semibold transition-all"
                style={{
                  background: mode === "margin" ? "rgba(99,102,241,0.3)" : "rgba(99,102,241,0.1)",
                  border: "1px solid rgba(99,102,241,0.3)",
                  color: "#a5b4fc",
                }}
              >
                Profit Margin
              </button>
              <button onClick={() => setOpen(false)} className="text-slate-500 hover:text-slate-300 ml-1 transition-colors">
                <X size={14} />
              </button>
            </div>
          </div>

          {mode === "calc" ? (
            <>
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
                          isEq(btn)
                            ? "col-span-1 text-white"
                            : isOp(btn)
                            ? "text-indigo-300"
                            : isClear(btn)
                            ? "text-rose-400"
                            : btn === "←"
                            ? "text-amber-400"
                            : "text-slate-200"
                        }`}
                        style={{
                          background: isEq(btn)
                            ? "linear-gradient(135deg, #4f46e5, #7c3aed)"
                            : isOp(btn)
                            ? "rgba(99,102,241,0.2)"
                            : isClear(btn)
                            ? "rgba(239,68,68,0.15)"
                            : btn === "←"
                            ? "rgba(245,158,11,0.15)"
                            : "rgba(255,255,255,0.06)",
                          boxShadow: isEq(btn) ? "0 0 16px -4px rgba(99,102,241,0.6)" : undefined,
                        }}
                      >
                        {btn === "←" ? <Delete size={14} className="mx-auto" /> : btn}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="px-4 py-4 space-y-3">
              <p className="text-slate-500 text-[10px] uppercase tracking-wider font-semibold">Profit Margin Calculator</p>
              <div className="space-y-2">
                <div>
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider">Revenue (৳)</label>
                  <input
                    type="number" value={marginRev} onChange={e => { setMarginRev(e.target.value); setMarginResult(""); }}
                    placeholder="0.00"
                    className="w-full mt-1 px-3 py-2 rounded-xl text-sm text-white font-bold bg-white/5 border border-indigo-500/20 outline-none focus:border-indigo-500/50 placeholder:text-slate-700"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider">Expense (৳)</label>
                  <input
                    type="number" value={marginExp} onChange={e => { setMarginExp(e.target.value); setMarginResult(""); }}
                    placeholder="0.00"
                    className="w-full mt-1 px-3 py-2 rounded-xl text-sm text-white font-bold bg-white/5 border border-indigo-500/20 outline-none focus:border-indigo-500/50 placeholder:text-slate-700"
                  />
                </div>
              </div>
              <button
                onClick={calcMargin}
                className="w-full py-2.5 rounded-xl text-sm font-bold text-white transition-all active:scale-95"
                style={{ background: "linear-gradient(135deg, #4f46e5, #7c3aed)", boxShadow: "0 0 20px -4px rgba(99,102,241,0.5)" }}
              >
                Calculate Profit
              </button>
              {marginResult && (
                <div className="p-3 rounded-xl text-center" style={{ background: "rgba(99,102,241,0.12)", border: "1px solid rgba(99,102,241,0.25)" }}>
                  <p className="text-indigo-300 text-xs font-bold leading-relaxed">{marginResult}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-2xl transition-all active:scale-95 hover:scale-105"
        style={{
          background: open ? "rgba(10,12,28,0.95)" : "linear-gradient(135deg, #4f46e5, #7c3aed)",
          border: "1px solid rgba(99,102,241,0.4)",
          boxShadow: "0 0 32px -6px rgba(99,102,241,0.6)",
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

const BDTTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass-card rounded-xl shadow-2xl p-3 border border-slate-700/60">
        <p className="text-sm font-medium text-slate-300">{label}</p>
        <p className="text-sm text-indigo-400 font-bold">৳{payload[0].value.toFixed(2)}</p>
      </div>
    );
  }
  return null;
};

const PieTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass-card rounded-xl shadow-2xl p-3 border border-slate-700/60">
        <p className="text-sm font-medium text-slate-300">{payload[0].name}</p>
        <p className="text-sm font-bold" style={{ color: payload[0].payload.fill }}>৳{payload[0].value.toFixed(2)}</p>
      </div>
    );
  }
  return null;
};

export default function Finance() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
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

  const apiBase = import.meta.env.BASE_URL.replace(/\/$/, "");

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
    if (!window.confirm(`Delete partner "${name}"?`)) return;
    const token = getAuthToken();
    try {
      await fetch(`${apiBase}/api/finance/partners/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      toast({ title: "Partner deleted" });
      fetchPartners();
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    } catch { toast({ title: "Failed to delete partner", variant: "destructive" }); }
  };

  const handleViewReport = async (id: string) => {
    setIsReportOpen(true); setReportLoading(true); setPartnerReport(null);
    const token = getAuthToken();
    try {
      const res = await fetch(`${apiBase}/api/finance/partners/${id}/report`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setPartnerReport(await res.json());
    } finally { setReportLoading(false); }
  };

  useEffect(() => {
    if (!isAuthLoading && user && user.role !== "admin") setLocation("/");
  }, [user, isAuthLoading, setLocation]);

  const { data, isLoading } = useGetFinanceRecords({
    query: { enabled: !!user && user.role === "admin", queryKey: getGetFinanceRecordsQueryKey() }
  });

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
        const q = searchQuery.toLowerCase();
        return r.customerName.toLowerCase().includes(q) || (r.gmail || "").toLowerCase().includes(q) || (r.product || "").toLowerCase().includes(q);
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

  if (isAuthLoading || (user && user.role !== "admin")) return null;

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

  const knownProducts = useMemo(() => {
    const fromData = ((data as any)?.productRevenueChart || []).map((x: any) => x.product as string);
    const defaults = ["Netflix", "Prime", "Canva", "Spotify", "YouTube Premium", "ChatGPT", "Disney+", "Crunchyroll"];
    const all = Array.from(new Set([...fromData, ...defaults]));
    return all;
  }, [data]);

  const partnerPayoutsThisMonth: number = (data as any)?.partnerPayoutsThisMonth ?? 0;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6 pb-24">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Finance</h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base">Revenue, expenses, and profit tracking in ৳ BDT.</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            {activeTab === "overview" && (
              <>
                <Button variant="outline" className="gap-2 flex-1 sm:flex-none" onClick={handleExportCSV}>
                  <Download size={16} /> Export CSV
                </Button>
              </>
            )}
            {activeTab === "partners" && (
              <Button className="gap-2 flex-1 sm:flex-none" onClick={openAddPartner}>
                <Plus size={16} /> Add Partner
              </Button>
            )}
            <Dialog open={isExpenseOpen} onOpenChange={setIsExpenseOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="gap-2 flex-1 sm:flex-none"><Plus size={16} /> Add Expense</Button>
              </DialogTrigger>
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
                      <Label>Amount (৳)</Label>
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

        {/* Tab switcher */}
        <div className="flex gap-1 p-1 rounded-xl w-fit" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
          {(["overview", "partners"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
              style={activeTab === tab
                ? { background: "linear-gradient(135deg, #4f46e5, #7c3aed)", color: "#fff", boxShadow: "0 0 20px -4px rgba(99,102,241,0.5)" }
                : { color: "rgba(148,163,184,0.8)" }}
            >
              {tab === "overview" ? <TrendingUp size={14} /> : <Users size={14} />}
              {tab === "overview" ? "Overview" : "Business Partners"}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="bg-primary text-primary-foreground border-none shadow-lg shadow-primary/20">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp size={14} className="text-primary-foreground/80 shrink-0" />
                <p className="text-primary-foreground/80 font-medium text-xs sm:text-sm">Monthly Revenue</p>
              </div>
              <h2 className="text-xl sm:text-3xl font-bold">৳{data?.monthlyRevenue?.toFixed(2) || "0.00"}</h2>
              {monthlyRevenueByProduct.length > 0 && (
                <div className="mt-2.5 space-y-1 max-h-24 overflow-y-auto scrollbar-dark border-t border-white/10 pt-2">
                  {monthlyRevenueByProduct.map(([product, amount]) => (
                    <div key={product} className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-primary-foreground/70 truncate">{product}</span>
                      <span className="text-[10px] font-bold text-primary-foreground/90 shrink-0">৳{(amount as number).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingDown size={14} className="text-destructive shrink-0" />
                <p className="text-muted-foreground font-medium text-xs sm:text-sm">Monthly Expenses</p>
              </div>
              <h2 className="text-xl sm:text-3xl font-bold text-destructive">৳{data?.monthlyExpenses?.toFixed(2) || "0.00"}</h2>
              {monthlyExpensesByCategory.length > 0 && (
                <div className="mt-2.5 space-y-1 max-h-24 overflow-y-auto scrollbar-dark border-t border-border pt-2">
                  {monthlyExpensesByCategory.map(([cat, amount]) => (
                    <div key={cat} className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-muted-foreground truncate">{CATEGORY_LABELS[cat] || cat}</span>
                      <span className="text-[10px] font-bold text-destructive shrink-0">৳{(amount as number).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card className={`border-2 ${netProfit >= 0 ? 'border-emerald-200 bg-emerald-50/50' : 'border-destructive/20 bg-destructive/5'}`}>
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-1.5 mb-1">
                <DollarSign size={14} className={`shrink-0 ${netProfit >= 0 ? 'text-emerald-600' : 'text-destructive'}`} />
                <p className="text-muted-foreground font-medium text-xs sm:text-sm">Monthly Net Profit</p>
              </div>
              <h2 className={`text-xl sm:text-3xl font-bold ${netProfit >= 0 ? 'text-emerald-700' : 'text-destructive'}`}>৳{netProfit.toFixed(2)}</h2>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-1.5 mb-1">
                <DollarSign size={14} className="text-muted-foreground shrink-0" />
                <p className="text-muted-foreground font-medium text-xs sm:text-sm">All-Time Net Profit</p>
              </div>
              <h2 className={`text-xl sm:text-3xl font-bold ${totalNetProfit >= 0 ? 'text-foreground' : 'text-destructive'}`}>৳{totalNetProfit.toFixed(2)}</h2>
              <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">Rev: ৳{data?.totalRevenue?.toFixed(2) || "0.00"} − Exp: ৳{data?.totalExpenses?.toFixed(2) || "0.00"}</p>
            </CardContent>
          </Card>
          <Card
            className="col-span-2 lg:col-span-4 cursor-pointer transition-all"
            style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(124,58,237,0.08) 100%)", border: "1px solid rgba(99,102,241,0.25)" }}
            onClick={() => setActiveTab("partners")}
          >
            <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(99,102,241,0.2)" }}>
                  <Handshake size={18} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-xs font-medium text-indigo-300/80">Partner Payouts (This Month)</p>
                  <h2 className="text-xl sm:text-2xl font-bold text-indigo-300">৳{partnerPayoutsThisMonth.toFixed(2)}</h2>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-indigo-400/60 text-xs font-medium">
                <Users size={13} />
                <span>{partners.length > 0 ? `${partners.length} partner${partners.length > 1 ? "s" : ""}` : "Manage →"}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {activeTab === "partners" && (
          <div className="space-y-4">
            {partnersLoading ? (
              <div className="flex items-center justify-center py-20 text-muted-foreground text-sm">Loading partners…</div>
            ) : partners.length === 0 ? (
              <Card style={{ background: "rgba(99,102,241,0.06)", border: "1px dashed rgba(99,102,241,0.25)" }}>
                <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: "rgba(99,102,241,0.15)" }}>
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
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm text-indigo-300" style={{ background: "rgba(99,102,241,0.2)" }}>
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
                                <span key={product} className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(99,102,241,0.15)", color: "#a5b4fc", border: "1px solid rgba(99,102,241,0.25)" }}>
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
          </div>
        )}

        {activeTab === "overview" && (
        <>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="border-b border-border bg-muted/20 pb-4">
              <CardTitle className="text-base">Revenue Overview (Last 6 Months)</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 pb-2 px-2">
              {monthlyRevenueChart.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={monthlyRevenueChart} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => `৳${v}`} />
                    <RechartsTooltip content={<BDTTooltip />} />
                    <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[260px] flex items-center justify-center text-muted-foreground text-sm">No data yet</div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border bg-muted/20 pb-4">
              <CardTitle className="text-base">Revenue by Product</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 pb-2 px-2">
              {productRevenueChart.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={productRevenueChart}
                      dataKey="revenue"
                      nameKey="product"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      label={({ product, percent }: any) => `${product} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                    >
                      {productRevenueChart.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <RechartsTooltip content={<PieTooltip />} />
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
                  <TableHead className="whitespace-nowrap">Type</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                  <TableHead className="text-right pr-4 sm:pr-6 whitespace-nowrap">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                ) : paginatedRecords.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">No records found.</TableCell></TableRow>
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
                      <TableCell>
                        {record.type === "new" ? (
                          <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200 gap-1 pr-2"><ArrowUpRight size={12} /> New</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200 gap-1 pr-2"><RefreshCcw size={12} /> Renewal</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-bold text-foreground whitespace-nowrap">৳{record.price.toFixed(2)}</TableCell>
                      <TableCell className="text-right pr-4 sm:pr-6">
                        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive h-7 w-7 p-0" onClick={() => handleDeleteRecord(record.id)}>
                          <Trash2 size={14} />
                        </Button>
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
            {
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
            },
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
                      <TableCell className="text-right font-bold text-destructive whitespace-nowrap">−৳{expense.amount.toFixed(2)}</TableCell>
                      <TableCell className="text-right pr-4 sm:pr-6">
                        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => handleDeleteExpense(expense.id)}>
                          <Trash2 size={14} />
                        </Button>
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
                {knownProducts.map(product => (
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
                  <p className="text-xl font-bold text-blue-300 mt-1">৳{partnerReport.totalRevenue.toFixed(2)}</p>
                </div>
                <div className="rounded-xl p-4" style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)" }}>
                  <p className="text-xs text-indigo-300/70 font-medium uppercase tracking-wider">Total Share</p>
                  <p className="text-xl font-bold text-indigo-300 mt-1">৳{partnerReport.totalPartnerShare.toFixed(2)}</p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Product Shares</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(partnerReport.partner.productShares).filter(([, v]) => v > 0).map(([product, pct]) => (
                    <span key={product} className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ background: "rgba(99,102,241,0.15)", color: "#a5b4fc", border: "1px solid rgba(99,102,241,0.25)" }}>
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
                    {partnerReport.transactions.map((tx) => (
                      <div key={tx.id} className="rounded-lg p-3 flex items-center justify-between gap-2" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{tx.customerName}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {format(new Date(tx.date), "MMM d, yyyy")} · {tx.product} · {tx.sharePercent}%
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-muted-foreground">৳{tx.revenue.toFixed(0)}</p>
                          <p className="text-sm font-bold text-indigo-400">৳{tx.partnerShare.toFixed(2)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <FinanceCalculator />
    </Layout>
  );
}
