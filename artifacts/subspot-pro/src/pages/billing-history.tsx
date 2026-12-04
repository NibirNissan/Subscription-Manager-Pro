import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthToken, useAuth } from "@/lib/auth";
import {
  Loader2, Receipt, Smartphone, CreditCard, CheckCircle2, Clock, XCircle,
  AlertCircle,
} from "lucide-react";
import { format } from "date-fns";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

async function apiFetch(path: string) {
  const token = getAuthToken();
  const res = await fetch(`${getApiBase()}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

const PLAN_LABELS: Record<string, string> = {
  starter: "Monthly (Starter)",
  standard: "Standard (6 Months)",
  yearly: "Enterprise (Yearly)",
  custom: "Custom Setup",
  trial: "Free Trial",
};

const METHOD_CFG: Record<string, { label: string; bg: string; color: string; border: string }> = {
  bkash: { label: "bKash", bg: "rgba(226,19,110,0.12)", color: "#E2136E", border: "rgba(226,19,110,0.3)" },
  nagad: { label: "Nagad", bg: "rgba(242,101,34,0.12)", color: "#F26522", border: "rgba(242,101,34,0.3)" },
};

const STATUS_CFG = {
  approved: {
    label: "Approved",
    icon: <CheckCircle2 size={11} />,
    bg: "rgba(5,150,105,0.12)",
    color: "#10b981",
    border: "rgba(5,150,105,0.3)",
  },
  pending: {
    label: "Pending Review",
    icon: <Clock size={11} />,
    bg: "rgba(245,158,11,0.12)",
    color: "#f59e0b",
    border: "rgba(245,158,11,0.3)",
  },
  denied: {
    label: "Denied",
    icon: <XCircle size={11} />,
    bg: "rgba(239,68,68,0.12)",
    color: "#ef4444",
    border: "rgba(239,68,68,0.3)",
  },
};

interface BillingRecord {
  id: string;
  sellerId: string;
  businessName: string;
  planType: string;
  amount: number;
  method: string;
  senderNumber: string;
  trxId: string;
  status: "pending" | "approved" | "denied";
  denialReason: string;
  submittedAt: string;
  approvedAt: string | null;
}

export default function BillingHistory() {
  const { formatPrice } = useCurrency();
  const { user } = useAuth();
  const isSuperAdmin = (user as any)?.isSuperAdmin === true;

  const { data: records = [], isLoading, error } = useQuery<BillingRecord[]>({
    queryKey: ["billing-history"],
    queryFn: () => apiFetch("/api/billing/history"),
    refetchOnWindowFocus: false,
  });

  const totalPaid = records
    .filter(r => r.status === "approved")
    .reduce((sum, r) => sum + (r.amount ?? 0), 0);

  const totalTransactions = records.filter(r => r.status === "approved").length;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
            <Receipt size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Billing History</h1>
            <p className="text-slate-400 text-sm">
              {isSuperAdmin ? "Global payment history across all sellers" : "All your payment submissions and their current status"}
            </p>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Card className="bg-slate-900/60 border-slate-800">
            <CardContent className="p-4">
              <p className="text-slate-400 text-xs mb-1">Total Paid</p>
              <p className="text-white text-xl font-bold">{formatPrice(totalPaid, 0)}</p>
            </CardContent>
          </Card>
          <Card className="bg-slate-900/60 border-slate-800">
            <CardContent className="p-4">
              <p className="text-slate-400 text-xs mb-1">Approved Payments</p>
              <p className="text-emerald-400 text-xl font-bold">{totalTransactions}</p>
            </CardContent>
          </Card>
          <Card className="bg-slate-900/60 border-slate-800 col-span-2 sm:col-span-1">
            <CardContent className="p-4">
              <p className="text-slate-400 text-xs mb-1">Total Submissions</p>
              <p className="text-white text-xl font-bold">{records.length}</p>
            </CardContent>
          </Card>
        </div>

        {/* Table */}
        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3 px-4 sm:px-6">
            <CardTitle className="text-white text-base flex items-center gap-2">
              <CreditCard size={16} className="text-indigo-400" />
              Payment Records
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
                <Loader2 size={18} className="animate-spin" /> Loading history…
              </div>
            ) : error ? (
              <div className="text-center py-12 text-red-400 text-sm px-4">Failed to load billing history.</div>
            ) : records.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Receipt size={32} className="text-slate-600" />
                <p className="text-slate-500 text-sm">No payment records yet.</p>
                <p className="text-slate-600 text-xs">Your submissions will appear here once you make a payment.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                      <th className="text-left pb-2.5 pt-1 px-4 sm:px-6 font-semibold">Date</th>
                      {isSuperAdmin && (
                        <th className="text-left pb-2.5 pt-1 px-2 font-semibold hidden sm:table-cell">Seller</th>
                      )}
                      <th className="text-left pb-2.5 pt-1 px-2 font-semibold">Plan</th>
                      <th className="text-right pb-2.5 pt-1 px-2 font-semibold">Amount</th>
                      <th className="text-left pb-2.5 pt-1 px-2 font-semibold hidden sm:table-cell">Method</th>
                      <th className="text-left pb-2.5 pt-1 px-2 font-semibold hidden md:table-cell">TrxID</th>
                      <th className="text-right pb-2.5 pt-1 px-4 sm:px-6 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {records.map((rec) => {
                      const stCfg = STATUS_CFG[rec.status] ?? STATUS_CFG.pending;
                      const mCfg = METHOD_CFG[rec.method];
                      return (
                        <tr key={rec.id} className="hover:bg-slate-800/25 transition-colors">
                          <td className="py-3.5 px-4 sm:px-6 whitespace-nowrap">
                            <p className="text-slate-200 text-xs font-medium">
                              {format(new Date(rec.submittedAt), "dd MMM yyyy")}
                            </p>
                            <p className="text-slate-600 text-[11px] mt-0.5">
                              {format(new Date(rec.submittedAt), "h:mm a")}
                            </p>
                          </td>
                          {isSuperAdmin && (
                            <td className="py-3.5 px-2 hidden sm:table-cell">
                              <span className="text-slate-300 text-xs font-medium">{rec.businessName || "—"}</span>
                            </td>
                          )}
                          <td className="py-3.5 px-2">
                            <span className="text-slate-200 text-xs font-medium">
                              {PLAN_LABELS[rec.planType] ?? rec.planType}
                            </span>
                          </td>
                          <td className="py-3.5 px-2 text-right">
                            <span className="text-white font-semibold text-sm font-mono">
                              {formatPrice(rec.amount ?? 0, 0)}
                            </span>
                          </td>
                          <td className="py-3.5 px-2 hidden sm:table-cell">
                            {mCfg ? (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                                style={{ background: mCfg.bg, color: mCfg.color, border: `1px solid ${mCfg.border}` }}
                              >
                                <Smartphone size={9} /> {mCfg.label}
                              </span>
                            ) : (
                              <span className="text-slate-500 text-xs capitalize">{rec.method}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-2 hidden md:table-cell">
                            <span className="font-mono text-xs text-slate-400">{rec.trxId}</span>
                          </td>
                          <td className="py-3.5 px-4 sm:px-6 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
                                style={{ background: stCfg.bg, color: stCfg.color, border: `1px solid ${stCfg.border}` }}
                              >
                                {stCfg.icon} {stCfg.label}
                              </span>
                              {rec.status === "denied" && rec.denialReason && (
                                <div className="flex items-start gap-1 max-w-[180px] text-right">
                                  <AlertCircle size={10} className="text-red-400 mt-0.5 shrink-0" />
                                  <span className="text-[10px] text-red-400 leading-tight">{rec.denialReason}</span>
                                </div>
                              )}
                              {rec.status === "approved" && rec.approvedAt && (
                                <span className="text-[10px] text-slate-600">
                                  Approved {format(new Date(rec.approvedAt), "dd MMM yyyy")}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
