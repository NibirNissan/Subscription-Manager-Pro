import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { canView } from "@/lib/permissions";
import { getAuthToken } from "@/lib/auth";
import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Trash2, RotateCcw, Flame, Users, CircleDollarSign } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";

type DeletedSub = {
  id: string;
  customerName: string;
  whatsappNumber: string;
  product: string;
  gmail: string;
  profileName: string;
  expiryDate: string | null;
  price: number;
  deletedAt: string | null;
};

type DeletedFinance = {
  id: string;
  customerName: string;
  gmail: string;
  profileName: string;
  product: string;
  price: number;
  type: string;
  date: string | null;
  deletedAt: string | null;
};

function useApiCall() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const get = (path: string) => fetch(`${base}/api${path}`, { headers });
  const post = (path: string, body: object) =>
    fetch(`${base}/api${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const del = (path: string, body?: object) =>
    fetch(`${base}/api${path}`, { method: "DELETE", headers, body: body ? JSON.stringify(body) : undefined });

  return { get, post, del };
}

export default function Trash() {
  const { symbol, formatPrice } = useCurrency();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const api = useApiCall();

  const [deletedSubs, setDeletedSubs] = useState<DeletedSub[]>([]);
  const [deletedFinance, setDeletedFinance] = useState<DeletedFinance[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("customers");

  const subSelection = useBulkSelection(deletedSubs.map((s) => s.id));
  const finSelection = useBulkSelection(deletedFinance.map((f) => f.id));

  useEffect(() => {
    if (!isAuthLoading && user && !canView(user, "trash")) setLocation("/");
  }, [user, isAuthLoading, setLocation]);

  async function loadTrash() {
    setLoading(true);
    try {
      const [subsRes, finRes] = await Promise.all([api.get("/trash/subscriptions"), api.get("/trash/finance")]);
      if (subsRes.ok) setDeletedSubs(await subsRes.json());
      if (finRes.ok) setDeletedFinance(await finRes.json());
    } catch {
      toast({ title: "Failed to load trash", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) loadTrash();
  }, [user]);

  async function restoreSubs(ids: string[]) {
    const res = await api.post("/trash/subscriptions/restore", { ids });
    if (res.ok) {
      toast({ title: `${ids.length} subscription(s) restored` });
      subSelection.clear();
      loadTrash();
    } else {
      toast({ title: "Restore failed", variant: "destructive" });
    }
  }

  async function deletePermanentSubs(ids: string[]) {
    const res = await api.del("/trash/subscriptions", { ids });
    if (res.ok) {
      toast({ title: `${ids.length} subscription(s) permanently deleted` });
      subSelection.clear();
      loadTrash();
    } else {
      toast({ title: "Permanent delete failed", variant: "destructive" });
    }
  }

  async function restoreFinance(ids: string[]) {
    const res = await api.post("/trash/finance/restore", { ids });
    if (res.ok) {
      toast({ title: `${ids.length} transaction(s) restored` });
      finSelection.clear();
      loadTrash();
    } else {
      toast({ title: "Restore failed", variant: "destructive" });
    }
  }

  async function deletePermanentFinance(ids: string[]) {
    const res = await api.del("/trash/finance", { ids });
    if (res.ok) {
      toast({ title: `${ids.length} transaction(s) permanently deleted` });
      finSelection.clear();
      loadTrash();
    } else {
      toast({ title: "Permanent delete failed", variant: "destructive" });
    }
  }

  async function emptyTrash() {
    const res = await api.del("/trash/empty");
    if (res.ok) {
      const data = await res.json();
      toast({ title: `Trash emptied — ${data.deletedSubscriptions + data.deletedFinanceRecords} records permanently removed` });
      subSelection.clear();
      finSelection.clear();
      loadTrash();
    } else {
      toast({ title: "Empty trash failed", variant: "destructive" });
    }
  }

  const totalTrashCount = deletedSubs.length + deletedFinance.length;

  if (!user) return null;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6 pb-24">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Trash2 size={28} className="text-muted-foreground" />
              Trash
            </h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base">
              {totalTrashCount === 0 ? "Trash is empty." : `${totalTrashCount} item(s) in trash. Restore or permanently delete them.`}
            </p>
          </div>

          {totalTrashCount > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="gap-2 bg-red-600 hover:bg-red-700">
                  <Flame size={16} />
                  Empty Trash
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Empty entire trash?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete all {totalTrashCount} trashed items ({deletedSubs.length} subscription(s) and {deletedFinance.length} transaction(s)). This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={emptyTrash}>
                    Empty Trash
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); subSelection.clear(); finSelection.clear(); }}>
          <TabsList className="bg-muted/30 border border-border">
            <TabsTrigger value="customers" className="gap-2">
              <Users size={15} />
              <span><span className="hidden sm:inline">Deleted </span>Customers</span>
              {deletedSubs.length > 0 && (
                <Badge variant="secondary" className="ml-1 bg-red-500/20 text-red-400 border-red-500/30 text-[10px] px-1.5 py-0">{deletedSubs.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="finance" className="gap-2">
              <CircleDollarSign size={15} />
              <span><span className="hidden sm:inline">Deleted </span>Transactions</span>
              {deletedFinance.length > 0 && (
                <Badge variant="secondary" className="ml-1 bg-red-500/20 text-red-400 border-red-500/30 text-[10px] px-1.5 py-0">{deletedFinance.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="customers" className="mt-4">
            <Card>
              <CardHeader className="border-b border-border bg-muted/20 px-4 sm:px-6 py-3">
                <CardTitle className="text-base sm:text-lg">Deleted Subscriptions / Customers</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4 sm:pl-6 w-10">
                          <Checkbox
                            checked={subSelection.allSelected}
                            onCheckedChange={subSelection.toggleAll}
                            aria-label="Select all"
                            {...(subSelection.someSelected ? { "data-state": "indeterminate" } : {})}
                          />
                        </TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead className="hidden sm:table-cell">Gmail / Profile</TableHead>
                        <TableHead className="hidden md:table-cell">Expiry</TableHead>
                        <TableHead className="hidden lg:table-cell">Price</TableHead>
                        <TableHead className="hidden md:table-cell">Deleted At</TableHead>
                        <TableHead className="text-right pr-4 sm:pr-6">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading ? (
                        <TableRow><TableCell colSpan={8} className="text-center py-10 text-muted-foreground">Loading...</TableCell></TableRow>
                      ) : deletedSubs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center py-12">
                            <div className="flex flex-col items-center gap-2 text-muted-foreground">
                              <Trash2 size={32} className="opacity-30" />
                              <span className="text-sm">No deleted customers</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        deletedSubs.map((sub) => {
                          const isSelected = subSelection.isSelected(sub.id);
                          return (
                            <TableRow key={sub.id} className={isSelected ? "bg-blue-900/20 hover:bg-blue-900/30" : ""}>
                              <TableCell className="pl-4 sm:pl-6 w-10">
                                <Checkbox checked={isSelected} onCheckedChange={() => subSelection.toggle(sub.id)} />
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-sm">{sub.customerName}</div>
                                <div className="text-xs text-muted-foreground">{sub.whatsappNumber}</div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-xs">{sub.product}</Badge>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">
                                <div>{sub.gmail}</div>
                                {sub.profileName && <div>{sub.profileName}</div>}
                              </TableCell>
                              <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                                {sub.expiryDate ? format(new Date(sub.expiryDate), "MMM d, yyyy") : "—"}
                              </TableCell>
                              <TableCell className="hidden lg:table-cell text-sm font-medium">
                                {formatPrice(sub.price ?? 0)}
                              </TableCell>
                              <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                                {sub.deletedAt ? format(new Date(sub.deletedAt), "MMM d, yyyy") : "—"}
                              </TableCell>
                              <TableCell className="text-right pr-4 sm:pr-6">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 h-7 px-2 text-xs gap-1"
                                    onClick={() => restoreSubs([sub.id])}
                                  >
                                    <RotateCcw size={12} />
                                    Restore
                                  </Button>
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="sm" className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-7 px-2 text-xs gap-1">
                                        <Trash2 size={12} />
                                        Delete
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Permanently delete?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          This will permanently remove the subscription for <strong>{sub.customerName}</strong> ({sub.product}). This action cannot be undone.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => deletePermanentSubs([sub.id])}>Delete Forever</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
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

            <BulkActionBar
              count={subSelection.count}
              onClear={subSelection.clear}
              actions={[
                {
                  label: "Restore Selected",
                  icon: <RotateCcw size={14} />,
                  className: "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10",
                  onClick: () => restoreSubs([...subSelection.selectedIds]),
                },
                {
                  label: "Delete Permanently",
                  icon: <Trash2 size={14} />,
                  className: "text-red-400 hover:text-red-300 hover:bg-red-500/10",
                  onClick: () => deletePermanentSubs([...subSelection.selectedIds]),
                  confirm: {
                    title: `Permanently delete ${subSelection.count} subscription(s)?`,
                    description: `This will permanently remove ${subSelection.count} subscription record(s). This cannot be undone.`,
                    confirmLabel: `Delete ${subSelection.count} Forever`,
                    confirmClassName: "bg-red-600 hover:bg-red-700 text-white",
                  },
                },
              ]}
            />
          </TabsContent>

          <TabsContent value="finance" className="mt-4">
            <Card>
              <CardHeader className="border-b border-border bg-muted/20 px-4 sm:px-6 py-3">
                <CardTitle className="text-base sm:text-lg">Deleted Transactions</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4 sm:pl-6 w-10">
                          <Checkbox
                            checked={finSelection.allSelected}
                            onCheckedChange={finSelection.toggleAll}
                            aria-label="Select all"
                            {...(finSelection.someSelected ? { "data-state": "indeterminate" } : {})}
                          />
                        </TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead className="hidden sm:table-cell">Type</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="hidden md:table-cell">Date</TableHead>
                        <TableHead className="hidden md:table-cell">Deleted At</TableHead>
                        <TableHead className="text-right pr-4 sm:pr-6">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading ? (
                        <TableRow><TableCell colSpan={8} className="text-center py-10 text-muted-foreground">Loading...</TableCell></TableRow>
                      ) : deletedFinance.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center py-12">
                            <div className="flex flex-col items-center gap-2 text-muted-foreground">
                              <Trash2 size={32} className="opacity-30" />
                              <span className="text-sm">No deleted transactions</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        deletedFinance.map((rec) => {
                          const isSelected = finSelection.isSelected(rec.id);
                          return (
                            <TableRow key={rec.id} className={isSelected ? "bg-blue-900/20 hover:bg-blue-900/30" : ""}>
                              <TableCell className="pl-4 sm:pl-6 w-10">
                                <Checkbox checked={isSelected} onCheckedChange={() => finSelection.toggle(rec.id)} />
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-sm">{rec.customerName}</div>
                                {rec.profileName && <div className="text-xs text-muted-foreground">{rec.profileName}</div>}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-xs">{rec.product}</Badge>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell">
                                <Badge variant="secondary" className={rec.type === "new" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-blue-100 text-blue-800 border-blue-200"}>
                                  {rec.type === "new" ? "New" : "Renewal"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right font-bold text-foreground">
                                {formatPrice(rec.price ?? 0)}
                              </TableCell>
                              <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                                {rec.date ? format(new Date(rec.date), "MMM d, yyyy") : "—"}
                              </TableCell>
                              <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                                {rec.deletedAt ? format(new Date(rec.deletedAt), "MMM d, yyyy") : "—"}
                              </TableCell>
                              <TableCell className="text-right pr-4 sm:pr-6">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 h-7 px-2 text-xs gap-1"
                                    onClick={() => restoreFinance([rec.id])}
                                  >
                                    <RotateCcw size={12} />
                                    Restore
                                  </Button>
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="sm" className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-7 px-2 text-xs gap-1">
                                        <Trash2 size={12} />
                                        Delete
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Permanently delete?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          This will permanently remove the {formatPrice(rec.price ?? 0)} transaction for <strong>{rec.customerName}</strong>. This action cannot be undone.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => deletePermanentFinance([rec.id])}>Delete Forever</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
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

            <BulkActionBar
              count={finSelection.count}
              onClear={finSelection.clear}
              actions={[
                {
                  label: "Restore Selected",
                  icon: <RotateCcw size={14} />,
                  className: "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10",
                  onClick: () => restoreFinance([...finSelection.selectedIds]),
                },
                {
                  label: "Delete Permanently",
                  icon: <Trash2 size={14} />,
                  className: "text-red-400 hover:text-red-300 hover:bg-red-500/10",
                  onClick: () => deletePermanentFinance([...finSelection.selectedIds]),
                  confirm: {
                    title: `Permanently delete ${finSelection.count} transaction(s)?`,
                    description: `This will permanently remove ${finSelection.count} finance record(s). This cannot be undone.`,
                    confirmLabel: `Delete ${finSelection.count} Forever`,
                    confirmClassName: "bg-red-600 hover:bg-red-700 text-white",
                  },
                },
              ]}
            />
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
}
