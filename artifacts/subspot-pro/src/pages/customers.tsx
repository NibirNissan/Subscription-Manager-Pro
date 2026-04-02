import { useGetCustomers, getGetCustomersQueryKey, useDeleteCustomer } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, MessageCircle, Download, Trash2, Search } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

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
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!isAuthLoading && user && user.role !== "admin") setLocation("/");
  }, [user, isAuthLoading, setLocation]);

  const { data: customers, isLoading } = useGetCustomers({
    query: { enabled: !!user && user.role === "admin", queryKey: getGetCustomersQueryKey() }
  });

  const deleteMutation = useDeleteCustomer();

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this customer from the master list?")) return;
    try {
      await deleteMutation.mutateAsync({ id });
      toast({ title: "Customer deleted" });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
    } catch (error: any) {
      toast({ title: "Failed to delete", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleCopyNumbers = () => {
    if (!filteredCustomers.length) return;
    const numbers = filteredCustomers.map((c: any) => c.whatsappNumber).join(", ");
    navigator.clipboard.writeText(numbers);
    toast({ title: "Copied!", description: `Copied ${filteredCustomers.length} numbers to clipboard.` });
  };

  const handleExportCSV = () => {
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

  const filteredCustomers = (customers || []).filter((c: any) => {
    if (!searchQuery.trim()) return true;
    try {
      const q = searchQuery.trim().toLowerCase();
      const name = (c.name || "").toLowerCase();
      const phone = (c.whatsappNumber || "").replace(/\s+/g, "").toLowerCase();
      const product = (c.lastProduct || "").toLowerCase();
      return name.includes(q) || phone.includes(q.replace(/\s+/g, "")) || product.includes(q);
    } catch {
      return false;
    }
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active": return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30">Active</Badge>;
      case "expired": return <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30">Expired</Badge>;
      case "cancelled": return <Badge variant="outline" className="bg-slate-500/10 text-slate-400 border-slate-500/30">Cancelled</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (isAuthLoading || (user && user.role !== "admin")) return null;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Master Customer List</h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base">All customers with purchase history.</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <Button variant="outline" className="gap-2 flex-1 sm:flex-none" onClick={handleExportCSV} disabled={!filteredCustomers.length}>
              <Download size={16} /> Export CSV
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

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="pl-4 sm:pl-6 whitespace-nowrap">Name</TableHead>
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
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                ) : filteredCustomers.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">No customers found.</TableCell></TableRow>
                ) : (
                  filteredCustomers.map((customer: any) => (
                    <TableRow key={customer.id}>
                      <TableCell className="pl-4 sm:pl-6 font-medium text-foreground text-sm">{customer.name}</TableCell>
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
                          <Button variant="ghost" size="sm" className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10" onClick={() => {
                            const clean = (customer.whatsappNumber || "").replace(/\s+/g, "").replace(/^\+/, "");
                            window.open(`https://web.whatsapp.com/send?phone=${clean}`, "SubspotWhatsAppWindow");
                          }}>
                            <MessageCircle size={14} />
                          </Button>
                          <Button variant="ghost" size="sm" className="text-slate-500 hover:text-red-400 hover:bg-red-500/10" onClick={() => handleDelete(customer.id)}>
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
