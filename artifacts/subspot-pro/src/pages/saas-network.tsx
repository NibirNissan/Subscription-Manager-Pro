import { Layout } from "@/components/layout";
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
  ShieldAlert, Lock, Unlock, ServerIcon,
} from "lucide-react";
import { getAuthToken, setAuthToken } from "@/lib/auth";
import { useState } from "react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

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
  createdAt: string;
}

const EMPTY_ADD = {
  username: "", password: "", businessName: "", displayName: "",
  email: "", phone: "", dbType: "shared" as "shared" | "private", customMongoUri: "",
};

const EMPTY_EDIT = {
  businessName: "", displayName: "", email: "", phone: "",
};

export default function SaasNetwork() {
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

  const { data: sellers = [], isLoading, error } = useQuery<Seller[]>({
    queryKey: ["saas-sellers"],
    queryFn: () => apiFetch("/api/saas/sellers"),
  });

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

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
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
                              <p className="text-white font-semibold text-[13px] leading-tight">
                                {seller.businessName || seller.displayName}
                              </p>
                              <p className="text-slate-500 text-[11px]">@{seller.username}</p>
                            </div>
                            {seller.suspended && (
                              <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-[10px] px-1.5 py-0 border">
                                Suspended
                              </Badge>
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
      </div>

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
