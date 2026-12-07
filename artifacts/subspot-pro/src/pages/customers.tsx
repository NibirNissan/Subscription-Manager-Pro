import { LoadError } from "@/components/load-error";
import { recordMatches } from "@/lib/search";
import { useGetCustomers, getGetCustomersQueryKey, useDeleteCustomer } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { getAuthToken } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { useLocation } from "wouter";
import { useEffect, useState, useMemo } from "react";
import { useCategories } from "@/hooks/use-categories";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, MessageCircle, Download, Ban, Search, CalendarDays, CheckCheck, Lock, Mail, Users, ShieldOff, Megaphone, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function authHeaders(): Record<string, string> {
  const token = getAuthToken();
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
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

export default function Customers() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const isTrial = (user as any)?.planStatus === "trial" && !(user as any)?.isSuperAdmin;
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [expiryDialogOpen, setExpiryDialogOpen] = useState(false);
  const [expiryMonths, setExpiryMonths] = useState("1");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoText, setPromoText] = useState(() => {
    try { return localStorage.getItem("subspot.promoText") || ""; } catch { return ""; }
  });
  const [promoSending, setPromoSending] = useState(false);

  const { data: categories = [] } = useCategories();

  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);
  const canUseBot = user?.role === "admin" || (user?.role === "employee" && !isViewOnly && (user?.permissions || []).includes("whatsapp_bot"));
  const hasCustomersAccess = user?.role === "admin" || (user?.role === "employee" && (isViewOnly || (user?.permissions || []).includes("customers")));

  useEffect(() => {
    if (!isAuthLoading && user && !hasCustomersAccess) setLocation("/");
  }, [user, isAuthLoading, setLocation, hasCustomersAccess]);

  const { data: customers, isLoading, error: customersError, refetch: refetchCustomers } = useGetCustomers({
    query: { enabled: !!user && hasCustomersAccess, queryKey: getGetCustomersQueryKey() }
  });

  const deleteMutation = useDeleteCustomer();

  const filteredCustomers = useMemo(() => {
    return (customers || []).filter((c: any) => {
      // Category filter — match by lastProduct (case-insensitive)
      if (filterCategory !== "All") {
        if ((c.lastProduct || "").toLowerCase() !== filterCategory.toLowerCase()) return false;
      }
      if (filterStatus !== "all" && c.status !== filterStatus) return false;
      // Search filter — name, phone, product
      if (searchQuery.trim()) {
        if (!recordMatches(searchQuery, { name: c.name, phone: c.whatsappNumber, other: [c.lastProduct, c.email] })) return false;
      }
      return true;
    });
  }, [customers, filterCategory, filterStatus, searchQuery]);

  // Status counts follow the category tab, so "Cancelled (12)" means 12 in the category being looked at.
  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { all: 0, active: 0, expired: 0, cancelled: 0, historical: 0 };
    for (const c of (customers || []) as any[]) {
      if (filterCategory !== "All" && (c.lastProduct || "").toLowerCase() !== filterCategory.toLowerCase()) continue;
      map.all += 1;
      map[c.status] = (map[c.status] || 0) + 1;
    }
    return map;
  }, [customers, filterCategory]);

  // How many customers belong to each category (for badge counts on filter tabs)
  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of (customers || []) as any[]) {
      const p = (c.lastProduct || "").trim();
      if (p) map[p] = (map[p] || 0) + 1;
    }
    return map;
  }, [customers]);

  const selection = useBulkSelection(filteredCustomers.map((c: any) => c.id));

  // Promo goes to the ticked customers, or to everyone in the current filter when none is ticked.
  const promoTargets = useMemo(
    () => (selection.selectedIds.size ? filteredCustomers.filter((c: any) => selection.selectedIds.has(c.id)) : filteredCustomers),
    [filteredCustomers, selection.selectedIds],
  );
  const firstName = (n: string) => String(n || "").replace(/^[~@\s]+/, "").trim().split(/\s+/)[0] || "";
  const promoPreview = promoText.replace(/\{name\}/gi, firstName(promoTargets[0]?.name) || "Customer");

  const handleSendPromo = async () => {
    setPromoSending(true);
    try {
      try { localStorage.setItem("subspot.promoText", promoText); } catch {}
      const res = await fetch(`${getApiBase()}/api/bot/promo`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ message: promoText, recipients: promoTargets.map((c: any) => ({ name: c.name, phone: c.whatsappNumber })) }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Could not send to the bot");
      const skipped = (out.skipped || []).length;
      toast({
        title: `Promo sent to the bot for ${out.queued} customer(s)`,
        description: `${skipped ? `${skipped} left out (no WhatsApp number). ` : ""}The bot sends them one by one; see progress on the WhatsApp Bot page.`,
      });
      logActivity("Promo via Bot", `${out.queued} customers`);
      setPromoOpen(false);
      selection.clear();
    } catch (e: any) {
      toast({ title: "Promo not sent", description: e?.message, variant: "destructive" });
    } finally {
      setPromoSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Cancel this customer's subscription? They will remain in the Master List with a 'Cancelled' status.")) return;
    try {
      const customerName = (customers || []).find((c: any) => c.id === id)?.name || "";
      await deleteMutation.mutateAsync({ id });
      logActivity("Cancelled Subscription", customerName);
      toast({ title: "Subscription cancelled", description: "Customer remains in the Master List." });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
    } catch (error: any) {
      toast({ title: "Failed to cancel", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleBulkDelete = async () => {
    setBulkLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/api/customers/bulk-action`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ action: "delete", ids: [...selection.selectedIds] }),
      });
      if (!res.ok) throw new Error();
      toast({ title: `${selection.count} customer(s) deleted` });
      selection.clear();
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
    } catch {
      toast({ title: "Bulk delete failed", variant: "destructive" });
    } finally {
      setBulkLoading(false);
    }
  };

  const handleBulkUpdateExpiry = async () => {
    const months = parseInt(expiryMonths) || 1;
    setBulkLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/api/subscriptions/bulk-action`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ action: "update-expiry", ids: [...selection.selectedIds], durationMonths: months }),
      });
      if (!res.ok) throw new Error();
      toast({ title: `Expiry extended by ${months} month(s) for ${selection.count} subscription(s)` });
      selection.clear();
      setExpiryDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
    } catch {
      toast({ title: "Bulk update failed", variant: "destructive" });
    } finally {
      setBulkLoading(false);
    }
  };

  const handleCopyNumbers = () => {
    if (!filteredCustomers.length) return;
    const numbers = filteredCustomers.map((c: any) => c.whatsappNumber).join(", ");
    navigator.clipboard.writeText(numbers);
    toast({ title: "Copied!", description: `Copied ${filteredCustomers.length} numbers to clipboard.` });
  };

  const handleExportCSV = () => {
    if (isTrial) {
      toast({
        title: "Premium Feature",
        description: "Exporting data is a Premium Feature. Please upgrade to a paid plan to download your customer CSV.",
        variant: "destructive",
      });
      return;
    }
    if (!filteredCustomers.length) return;
    const rows = filteredCustomers.map((c: any) => ({
      Name: c.name,
      "WhatsApp Number": c.whatsappNumber,
      "First Seen": format(new Date(c.firstSeen), "yyyy-MM-dd"),
      "Last Seen": format(new Date(c.lastSeen), "yyyy-MM-dd"),
      Status: c.status,
      "Purchase Count": c.purchaseCount,
      "Last Product": c.lastProduct,
    }));
    exportCSV(rows, `customers-${format(new Date(), "yyyy-MM-dd")}.csv`);
    toast({ title: "CSV exported" });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active": return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30">Active</Badge>;
      case "expired": return <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30">Expired</Badge>;
      case "cancelled": return <Badge variant="outline" className="bg-slate-500/10 text-slate-400 border-slate-500/30">Cancelled</Badge>;
      case "historical": return <Badge variant="outline" className="bg-orange-500/10 text-orange-400 border-orange-500/30">Historical</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (isAuthLoading) return null;
  if (user && user.role === "employee" && !hasCustomersAccess) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <ShieldOff size={28} className="text-red-400" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Access Denied</h2>
            <p className="text-slate-400 text-sm max-w-xs">You don't have permission to view the Customer list. Ask your admin to enable <strong className="text-slate-300">Customer Management</strong> for your account.</p>
          </div>
        </div>
      </Layout>
    );
  }
  if (user && !hasCustomersAccess) return null;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6 pb-24">
        <LoadError error={customersError} what="customers" onRetry={() => refetchCustomers()} />
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Master Customer List</h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base">All customers with purchase history.</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              className="gap-2 flex-1 sm:flex-none"
              onClick={handleExportCSV}
              disabled={!isTrial && !filteredCustomers.length}
              title={isTrial ? "Upgrade to export CSV" : undefined}
            >
              {isTrial ? <Lock size={14} className="text-amber-400" /> : <Download size={16} />}
              Export CSV
            </Button>
            <Button onClick={handleCopyNumbers} className="gap-2 shadow-sm flex-1 sm:flex-none" disabled={!filteredCustomers.length}>
              <Copy size={16} /> Copy All
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Search by name, phone number, or product…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>

        {/* Status filter: Active / Expired / Cancelled, plus promo via the WhatsApp bot */}
        {!isLoading && (customers || []).length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {([
                ["all", "All statuses", "bg-indigo-600 text-white border-indigo-500"],
                ["active", "Active", "bg-emerald-600 text-white border-emerald-500"],
                ["expired", "Expired", "bg-amber-600 text-white border-amber-500"],
                ["cancelled", "Cancelled", "bg-slate-600 text-white border-slate-500"],
                ...(statusCounts.historical ? [["historical", "Historical", "bg-orange-600 text-white border-orange-500"]] : []),
              ] as [string, string, string][]).map(([key, label, on]) => (
                <button
                  key={key}
                  onClick={() => { setFilterStatus(key); selection.clear(); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${filterStatus === key ? on : "bg-slate-800/60 text-slate-400 border-slate-700 hover:text-white hover:border-slate-600"}`}
                >
                  {label} <span className="ml-1 opacity-70">({statusCounts[key] || 0})</span>
                </button>
              ))}
            </div>
            {canUseBot && (
              <Button
                size="sm"
                variant="outline"
                className="gap-2 border-fuchsia-500/40 text-fuchsia-300 hover:bg-fuchsia-500/10 hover:text-fuchsia-200 shrink-0"
                disabled={!promoTargets.length}
                onClick={() => setPromoOpen(true)}
                title="Send a promotional WhatsApp message through your bot"
              >
                <Megaphone size={14} />
                Promo via Bot ({promoTargets.length})
              </Button>
            )}
          </div>
        )}

        {/* Category filter tabs + customer counter */}
        {!isLoading && (customers || []).length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Filter tabs — All + one per active category that has customers */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setFilterCategory("All")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${filterCategory === "All" ? "bg-indigo-600 text-white border-indigo-500" : "bg-slate-800/60 text-slate-400 border-slate-700 hover:text-white hover:border-slate-600"}`}
              >
                All <span className="ml-1 opacity-70">({(customers || []).length})</span>
              </button>
              {categories
                .filter(cat => (categoryCounts[cat.name] || 0) > 0)
                .map(cat => {
                  const isActive = filterCategory === cat.name;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setFilterCategory(cat.name)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${isActive ? "bg-indigo-600 text-white border-indigo-500" : "bg-slate-800/60 text-slate-400 border-slate-700 hover:text-white hover:border-slate-600"}`}
                    >
                      {cat.name} <span className="ml-1 opacity-70">({categoryCounts[cat.name] || 0})</span>
                    </button>
                  );
                })}
            </div>
            {/* Live counter */}
            <p className="text-slate-500 text-xs shrink-0">
              {filterCategory === "All" && filterStatus === "all" && !searchQuery.trim()
                ? <span>Total Customers: <span className="text-slate-300 font-semibold">{(customers || []).length}</span></span>
                : <span>Showing <span className="text-indigo-400 font-semibold">{filteredCustomers.length}</span>{filterStatus !== "all" ? ` ${filterStatus}` : ""}{filterCategory !== "All" ? ` ${filterCategory}` : ""} customer{filteredCustomers.length !== 1 ? "s" : ""}</span>
              }
            </p>
          </div>
        )}

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="pl-4 w-10">
                      <Checkbox
                        checked={selection.allSelected}
                        onCheckedChange={selection.toggleAll}
                        aria-label="Select all"
                        className="data-[state=indeterminate]:bg-indigo-500"
                        {...(selection.someSelected ? { "data-state": "indeterminate" } : {})}
                      />
                    </TableHead>
                    <TableHead className="whitespace-nowrap">Name</TableHead>
                    <TableHead className="whitespace-nowrap">WhatsApp</TableHead>
                    <TableHead className="whitespace-nowrap hidden sm:table-cell">Purchases</TableHead>
                    <TableHead className="whitespace-nowrap hidden md:table-cell">Last Product</TableHead>
                    <TableHead className="whitespace-nowrap hidden lg:table-cell">First Seen</TableHead>
                    <TableHead className="whitespace-nowrap hidden md:table-cell">Last Active</TableHead>
                    <TableHead className="whitespace-nowrap">Status</TableHead>
                    <TableHead className="text-right pr-4 sm:pr-6 whitespace-nowrap">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                  ) : filteredCustomers.length === 0 ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No customers found.</TableCell></TableRow>
                  ) : (
                    filteredCustomers.map((customer: any) => {
                      const selected = selection.isSelected(customer.id);
                      return (
                        <TableRow
                          key={customer.id}
                          className={selected ? "bg-blue-900/20 hover:bg-blue-900/30" : ""}
                        >
                          <TableCell className="pl-4 w-10">
                            <Checkbox
                              checked={selected}
                              onCheckedChange={() => selection.toggle(customer.id)}
                              aria-label={`Select ${customer.name}`}
                            />
                          </TableCell>
                          <TableCell className="font-medium text-foreground text-sm">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {customer.name}
                              {customer.email && (
                                <span title={customer.email} className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-500/15 border border-indigo-500/25 shrink-0">
                                  <Mail size={10} className="text-indigo-400" />
                                </span>
                              )}
                              {(customer as any).isHistorical && (
                                <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 bg-orange-500/10 text-orange-400 border-orange-500/25 shrink-0">Historical</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs sm:text-sm text-muted-foreground whitespace-nowrap">{customer.whatsappNumber}</TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <Badge variant="secondary" className="font-mono">{customer.purchaseCount}x</Badge>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {customer.lastProduct ? (
                              <Badge variant="outline" className="text-xs">{customer.lastProduct}</Badge>
                            ) : <span className="text-muted-foreground text-sm">—</span>}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs sm:text-sm whitespace-nowrap hidden lg:table-cell">{format(new Date(customer.firstSeen), "MMM d, yyyy")}</TableCell>
                          <TableCell className="text-muted-foreground text-xs sm:text-sm whitespace-nowrap hidden md:table-cell">{format(new Date(customer.lastSeen), "MMM d, yyyy")}</TableCell>
                          <TableCell>{getStatusBadge(customer.status)}</TableCell>
                          <TableCell className="text-right pr-4 sm:pr-6">
                            <div className="flex items-center justify-end gap-1">
                              {(customer as any).facebookId && (
                                <Button variant="ghost" size="sm" className="text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10" title="Facebook" onClick={() => {
                                  const fb = (customer as any).facebookId;
                                  window.open(fb.startsWith("http") ? fb : `https://facebook.com/${fb}`, "_blank");
                                }}>
                                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10" title="WhatsApp" onClick={() => {
                                let clean = (customer.whatsappNumber || "").replace(/\s+/g, "").replace(/^\+/, "");
                                if (clean.startsWith("0")) clean = "880" + clean.slice(1);
                                window.location.href = `https://wa.me/${clean}`;
                              }}>
                                <MessageCircle size={14} />
                              </Button>
                              {!isViewOnly && customer.status !== "cancelled" && (
                                <Button variant="ghost" size="sm" className="text-slate-500 hover:text-orange-400 hover:bg-orange-500/10" title="Cancel Subscription" onClick={() => handleDelete(customer.id)}>
                                  <Ban size={14} />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        actions={[
          ...(!isViewOnly ? [{
            label: "Bulk Cancel",
            icon: <Ban size={14} />,
            className: "text-orange-400 hover:text-orange-300 hover:bg-orange-500/10",
            onClick: handleBulkDelete,
            confirm: {
              title: `Cancel ${selection.count} customer(s)?`,
              description: `This will cancel ${selection.count} customer subscription(s). They will remain in the Master List with a 'Cancelled' status.`,
              confirmLabel: `Cancel ${selection.count}`,
              confirmClassName: "bg-orange-600 hover:bg-orange-700 text-white",
            },
          }] : []),
          ...(canUseBot ? [{
            label: "Promo via Bot",
            icon: <Megaphone size={14} />,
            className: "text-fuchsia-300 hover:text-fuchsia-200 hover:bg-fuchsia-500/10",
            onClick: () => setPromoOpen(true),
          }] : []),
          {
            label: "Update Expiry",
            icon: <CalendarDays size={14} />,
            className: "text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10",
            onClick: () => setExpiryDialogOpen(true),
          },
        ]}
      />

      <Dialog open={promoOpen} onOpenChange={(o) => !promoSending && setPromoOpen(o)}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><Megaphone size={18} className="text-fuchsia-400" /> Promo message via Bot</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <p className="text-slate-400 text-sm">
              Goes to <span className="text-white font-semibold">{promoTargets.length}</span> customer(s)
              {selection.count ? " you ticked" : filterStatus !== "all" ? ` in the ${filterStatus} list` : " in this list"}.
              The bot on your PC sends them one by one with your sending speed and daily limit, and skips anyone who got a promo in the last 7 days.
            </p>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Message <span className="text-slate-500 font-normal">({"{name}"} = customer's first name)</span></Label>
              <Textarea
                rows={6}
                maxLength={2000}
                value={promoText}
                onChange={(e) => setPromoText(e.target.value)}
                placeholder={"Hi {name}! We have a special offer for you: Netflix 1 month at 250 tk. Reply YES to get it."}
                className="bg-slate-800 border-slate-700 text-white"
              />
            </div>
            {promoText.trim() && (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <p className="text-[11px] uppercase tracking-wide text-emerald-400/80 mb-1">Preview for {promoTargets[0]?.name || "customer"}</p>
                <p className="text-sm text-slate-200 whitespace-pre-wrap break-words">{promoPreview}</p>
              </div>
            )}
            <p className="text-xs text-amber-300/80">
              Promotional messages to people who left raise the chance of WhatsApp blocking your number. Keep the list short and the daily limit low.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" className="border-slate-700 text-slate-300" disabled={promoSending} onClick={() => setPromoOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSendPromo}
              disabled={promoSending || !promoText.trim() || !promoTargets.length}
              className="bg-fuchsia-600 hover:bg-fuchsia-700 text-white"
            >
              {promoSending ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Megaphone size={14} className="mr-1.5" />}
              Send to {promoTargets.length} via Bot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={expiryDialogOpen} onOpenChange={setExpiryDialogOpen}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white">Extend Expiry for {selection.count} Subscription(s)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-slate-400 text-sm">
              Enter the number of months to extend from each subscription's current expiry date (or today if already expired).
            </p>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Months to add</Label>
              <Input
                type="number"
                min="1"
                max="24"
                value={expiryMonths}
                onChange={(e) => setExpiryMonths(e.target.value)}
                className="bg-slate-800 border-slate-700 text-white w-full"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="border-slate-700 text-slate-300" onClick={() => setExpiryDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleBulkUpdateExpiry}
              disabled={bulkLoading || !expiryMonths || parseInt(expiryMonths) < 1}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <CheckCheck size={14} className="mr-1.5" />
              Extend {expiryMonths}m for {selection.count} sub(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
