import { useGetDashboardSummary, useGetSubscriptions, useRenewSubscription, useDeleteSubscription, getGetSubscriptionsQueryKey, getGetDashboardSummaryQueryKey, getGetFinanceRecordsQueryKey, getGetCustomersQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, MessageCircle, AlertCircle, Trash2, RefreshCw, Search, Pencil } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AddSubscriptionForm } from "@/components/add-subscription-form";
import { EditSubscriptionForm } from "@/components/edit-subscription-form";
import { useState } from "react";

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [renewDialogSub, setRenewDialogSub] = useState<any | null>(null);
  const [renewPrice, setRenewPrice] = useState("");
  const [renewMonths, setRenewMonths] = useState("1");

  const { data: summary } = useGetDashboardSummary({
    query: {
      queryKey: getGetDashboardSummaryQueryKey(),
    }
  });

  const { data: accounts, isLoading: isLoadingAccounts } = useGetSubscriptions({
    query: {
      queryKey: getGetSubscriptionsQueryKey(),
    }
  });

  const renewMutation = useRenewSubscription();
  const deleteMutation = useDeleteSubscription();

  const handleRenewSubmit = async () => {
    if (!renewDialogSub) return;
    const price = parseFloat(renewPrice);
    if (isNaN(price) || price < 0) {
      toast({ title: "Invalid price", variant: "destructive" });
      return;
    }

    try {
      await renewMutation.mutateAsync({
        id: renewDialogSub.id,
        data: { price, durationMonths: parseInt(renewMonths) }
      });
      toast({ title: "Successfully renewed subscription" });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
      setRenewDialogSub(null);
      setRenewPrice("");
      setRenewMonths("1");
    } catch (error: any) {
      toast({ title: "Failed to renew", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Are you sure you want to delete this subscription?")) return;

    try {
      await deleteMutation.mutateAsync({ id });
      toast({ title: "Successfully deleted subscription" });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
    } catch (error: any) {
      toast({ title: "Failed to delete", description: error?.data?.error, variant: "destructive" });
    }
  };

  const getDaysLeftBadge = (days: number) => {
    if (days <= 0) return <Badge variant="destructive" className="font-mono text-xs">Expired</Badge>;
    if (days <= 7) return <Badge variant="outline" className="bg-warning text-warning-foreground border-warning font-mono text-xs">{days} days left</Badge>;
    return <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-200 font-mono text-xs">{days} days left</Badge>;
  };

  const handleWhatsApp = (sub: any) => {
    const text = encodeURIComponent(`Hi ${sub.customerName}, your subscription is expiring soon. Please renew to continue enjoying the service.`);
    window.open(`https://wa.me/${sub.whatsappNumber}?text=${text}`, "_blank");
  };

  const normalizedSearch = searchQuery.replace(/\s+/g, "").toLowerCase();
  const matchingNumbers = new Set<string>();
  if (normalizedSearch) {
    accounts?.forEach((acc: any) => {
      acc.profiles.forEach((p: any) => {
        const num = p.whatsappNumber.replace(/\s+/g, "").toLowerCase();
        if (num.includes(normalizedSearch)) {
          matchingNumbers.add(p.whatsappNumber);
        }
      });
    });
  }

  const highlightedGmails = new Set<string>();
  if (matchingNumbers.size > 0) {
    accounts?.forEach((acc: any) => {
      acc.profiles.forEach((p: any) => {
        if (matchingNumbers.has(p.whatsappNumber)) {
          highlightedGmails.add(acc.gmail);
        }
      });
    });
  }

  const expiredProfiles = accounts?.flatMap((acc: any) => acc.profiles.filter((p: any) => p.daysLeft <= 0)) || [];

  if (!user) return null;

  return (
    <Layout>
      <div className="p-8 max-w-7xl mx-auto space-y-8">

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Dashboard</h1>
            <p className="text-muted-foreground mt-1">Overview of your active and expiring subscriptions.</p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-md">
                <Plus size={16} /> Add Subscription
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Subscription</DialogTitle>
              </DialogHeader>
              <AddSubscriptionForm onSuccess={() => setIsAddOpen(false)} />
            </DialogContent>
          </Dialog>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input
            placeholder="Search by phone number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
          {searchQuery && matchingNumbers.size === 0 && (
            <p className="text-xs text-muted-foreground mt-1">No matching profiles found.</p>
          )}
          {matchingNumbers.size > 0 && (
            <p className="text-xs text-emerald-600 mt-1">Found in {highlightedGmails.size} account(s) — highlighted below.</p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-6">
              <p className="text-sm font-medium text-muted-foreground">Total Active</p>
              <h3 className="text-3xl font-bold mt-1 text-foreground">{summary?.totalActive ?? 0}</h3>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <p className="text-sm font-medium text-muted-foreground">Needs Renewal</p>
              <div className="flex items-center gap-2 mt-1">
                <h3 className="text-3xl font-bold text-destructive">{summary?.totalExpired ?? 0}</h3>
                {(summary?.totalExpired ?? 0) > 0 && <AlertCircle className="text-destructive" size={20} />}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <p className="text-sm font-medium text-muted-foreground">Expiring in 3 Days</p>
              <h3 className="text-3xl font-bold mt-1 text-warning-foreground">{summary?.expiringIn3Days ?? 0}</h3>
            </CardContent>
          </Card>
          {user.role === "admin" && (
            <Card className="bg-primary text-primary-foreground border-none">
              <CardContent className="p-6">
                <p className="text-sm font-medium text-primary-foreground/80">Monthly Revenue</p>
                <h3 className="text-3xl font-bold mt-1">${summary?.monthlyRevenue?.toFixed(2) ?? "0.00"}</h3>
              </CardContent>
            </Card>
          )}
        </div>

        {expiredProfiles.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-destructive flex items-center gap-2">
              <AlertCircle size={20} /> Needs Renewal
            </h2>
            <div className="grid grid-cols-1 gap-4">
              {expiredProfiles.map((sub: any) => (
                <Card key={`expired-${sub.id}`} className="bg-destructive/5 border-destructive/20 overflow-hidden">
                  <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4 flex-1">
                      <div>
                        <p className="text-xs text-muted-foreground font-medium mb-1">Customer</p>
                        <p className="font-semibold text-foreground">{sub.customerName}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground font-medium mb-1">Account & Profile</p>
                        <p className="font-medium text-sm text-foreground">{sub.gmail}</p>
                        <p className="text-xs text-muted-foreground">{sub.profileName}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground font-medium mb-1">Expiry</p>
                        <p className="text-sm font-medium">{format(new Date(sub.expiryDate), "MMM d, yyyy")}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground font-medium mb-1">Status</p>
                        {getDaysLeftBadge(sub.daysLeft)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" className="gap-2" onClick={() => handleWhatsApp(sub)}>
                        <MessageCircle size={14} className="text-emerald-500" /> Remind
                      </Button>
                      {user.role === "admin" && (
                        <>
                          <Button variant="default" size="sm" className="gap-2" onClick={() => { setRenewDialogSub(sub); setRenewPrice(""); setRenewMonths("1"); }}>
                            <RefreshCw size={14} /> Renew
                          </Button>
                          <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => handleDelete(sub.id)}>
                            <Trash2 size={14} />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">Active Accounts</h2>

          {isLoadingAccounts ? (
            <div className="text-center py-12 text-muted-foreground">Loading accounts...</div>
          ) : accounts?.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center text-muted-foreground">
                <p>No family accounts found.</p>
                <Button variant="link" onClick={() => setIsAddOpen(true)} className="mt-2 text-primary">
                  Add your first subscription
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {accounts?.map((account: any) => {
                const isHighlighted = highlightedGmails.has(account.gmail);
                return (
                  <Card key={account.gmail} className={`overflow-hidden flex flex-col transition-all ${isHighlighted ? 'ring-2 ring-primary shadow-lg shadow-primary/20' : ''}`}>
                    <CardHeader className={`border-b border-border py-4 px-6 ${isHighlighted ? 'bg-primary/10' : 'bg-muted/30'}`}>
                      <div className="flex justify-between items-center">
                        <CardTitle className="text-lg font-bold text-foreground truncate" title={account.gmail}>
                          {account.gmail}
                        </CardTitle>
                        <Badge variant={account.usedSlots >= 5 ? "secondary" : "outline"} className="ml-2 font-mono">
                          {account.usedSlots}/{account.totalSlots} slots
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0 flex-1">
                      {account.profiles.length === 0 ? (
                        <div className="p-6 text-center text-sm text-muted-foreground">
                          No profiles added yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-border">
                          {account.profiles.map((sub: any) => {
                            const isProfileHighlighted = matchingNumbers.has(sub.whatsappNumber);
                            return (
                              <div key={sub.id} className={`p-4 transition-colors hover:bg-muted/10 ${sub.daysLeft <= 0 ? 'bg-destructive/5' : ''} ${isProfileHighlighted ? 'bg-primary/5 ring-1 ring-inset ring-primary/30' : ''}`}>
                                <div className="flex flex-col sm:flex-row justify-between gap-4">
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Customer</p>
                                      <p className="font-semibold text-sm text-foreground">{sub.customerName}</p>
                                      <p className="text-xs text-muted-foreground">{sub.whatsappNumber}</p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Profile</p>
                                      <p className="text-sm font-medium">{sub.profileName}</p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Status</p>
                                      <div className="mt-0.5">{getDaysLeftBadge(sub.daysLeft)}</div>
                                    </div>
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Exp.</p>
                                      <p className="text-xs font-medium text-muted-foreground">{format(new Date(sub.expiryDate), "MMM d")}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => handleWhatsApp(sub)} title="Message on WhatsApp">
                                      <MessageCircle size={16} />
                                    </Button>
                                    {user.role === "admin" && (
                                      <>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={() => setEditingSub(sub)} title="Edit Subscription">
                                          <Pencil size={16} />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10" onClick={() => { setRenewDialogSub(sub); setRenewPrice(""); setRenewMonths("1"); }} title="Renew Subscription">
                                          <RefreshCw size={16} />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={() => handleDelete(sub.id)} title="Delete Subscription">
                                          <Trash2 size={16} />
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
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

      <Dialog open={!!editingSub} onOpenChange={(open) => { if (!open) setEditingSub(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Subscription</DialogTitle>
          </DialogHeader>
          {editingSub && (
            <EditSubscriptionForm
              subscription={editingSub}
              onSuccess={() => setEditingSub(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!renewDialogSub} onOpenChange={(open) => { if (!open) setRenewDialogSub(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Renew Subscription</DialogTitle>
          </DialogHeader>
          {renewDialogSub && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Renewing for <span className="font-semibold text-foreground">{renewDialogSub.customerName}</span>
                {renewDialogSub.daysLeft > 0 && (
                  <span className="block mt-1">Currently has <span className="font-semibold text-emerald-600">{renewDialogSub.daysLeft} days</span> remaining — new time will be added on top.</span>
                )}
              </p>
              <div className="space-y-2">
                <Label>Duration</Label>
                <Select value={renewMonths} onValueChange={setRenewMonths}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                      <SelectItem key={m} value={String(m)}>{m} {m === 1 ? 'month' : 'months'} ({m * 30} days)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Renewal Price</Label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Enter price"
                  value={renewPrice}
                  onChange={(e) => setRenewPrice(e.target.value)}
                />
              </div>
              <Button onClick={handleRenewSubmit} className="w-full" disabled={renewMutation.isPending || !renewPrice}>
                {renewMutation.isPending ? "Renewing..." : "Confirm Renewal"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
