import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Tag, Loader2, ShieldOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { useLocation } from "wouter";

interface PriceItem {
  id: string;
  productName: string;
  price: number;
  details: string;
  createdAt: string;
}

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function authHeaders(): Record<string, string> {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

export default function ManagePricing() {
  const { symbol, formatPrice } = useCurrency();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [items, setItems] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PriceItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const [form, setForm] = useState({ productName: "", price: "", details: "" });

  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);
  const hasPricingAccess = user?.role === "admin" || (user?.role === "employee" && (isViewOnly || (user?.permissions || []).includes("pricing")));

  useEffect(() => {
    if (user && !hasPricingAccess) setLocation("/");
  }, [user, hasPricingAccess]);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/api/pricelist`, { headers: authHeaders() });
      const data = await res.json();
      setItems(data);
    } catch {
      toast({ title: "Failed to load price list", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, []);

  const openAdd = () => {
    setEditingItem(null);
    setForm({ productName: "", price: "", details: "" });
    setDialogOpen(true);
  };

  const openEdit = (item: PriceItem) => {
    setEditingItem(item);
    setForm({ productName: item.productName, price: String(item.price), details: item.details });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.productName.trim() || !form.price) {
      toast({ title: "Product name and price are required", variant: "destructive" });
      return;
    }
    const price = parseFloat(form.price);
    if (isNaN(price) || price < 0) {
      toast({ title: "Enter a valid price", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const base = getApiBase();
      const body = JSON.stringify({ productName: form.productName.trim(), price, details: form.details.trim() });
      const res = editingItem
        ? await fetch(`${base}/api/pricelist/${editingItem.id}`, { method: "PUT", headers: authHeaders(), body })
        : await fetch(`${base}/api/pricelist`, { method: "POST", headers: authHeaders(), body });

      if (!res.ok) throw new Error();
      logActivity(editingItem ? "Edited Price Item" : "Added Price Item", form.productName.trim());
      toast({ title: editingItem ? "Updated successfully" : "Added successfully" });
      setDialogOpen(false);
      fetchItems();
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      const res = await fetch(`${getApiBase()}/api/pricelist/${id}`, { method: "DELETE", headers: authHeaders() });
      if (!res.ok) throw new Error();
      logActivity("Deleted Price Item", items.find((i) => i.id === id)?.productName || "");
      toast({ title: "Deleted successfully" });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setDeleting(null);
    }
  };

  if (user && user.role === "employee" && !hasPricingAccess) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <ShieldOff size={28} className="text-red-400" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Access Denied</h2>
            <p className="text-slate-400 text-sm max-w-xs">You don't have permission to manage Pricing. Ask your admin to enable <strong className="text-slate-300">Pricing Access</strong> for your account.</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">Manage Pricing</h1>
            <p className="text-slate-400 text-sm mt-0.5">Add, edit or remove products shown on the public status page</p>
          </div>
          {!isViewOnly && (
            <Button onClick={openAdd} className="gap-2 shrink-0">
              <Plus size={16} /> Add Product
            </Button>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 size={28} className="animate-spin text-indigo-400" />
          </div>
        ) : items.length === 0 ? (
          <Card className="border-slate-800">
            <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <Tag size={24} className="text-indigo-400" />
              </div>
              <p className="text-slate-300 font-medium">No products yet</p>
              <p className="text-slate-500 text-sm">Click "Add Product" to create your first pricing item.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {items.map((item) => (
              <Card key={item.id} className="border-slate-800 bg-slate-900/50 hover:border-indigo-500/30 transition-colors group">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-white text-base truncate">{item.productName}</h3>
                      {item.details && (
                        <p className="text-slate-400 text-xs mt-1 line-clamp-2">{item.details}</p>
                      )}
                    </div>
                    <Badge className="bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-mono text-sm shrink-0 px-3 py-1">
                      {formatPrice(item.price)}
                    </Badge>
                  </div>
                  {!isViewOnly && (
                    <div className="flex gap-2 mt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="outline" size="sm" className="gap-1.5 flex-1 border-slate-700 text-slate-300 hover:text-white hover:border-indigo-500/50" onClick={() => openEdit(item)}>
                        <Pencil size={13} /> Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 flex-1 border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40"
                        onClick={() => handleDelete(item.id)}
                        disabled={deleting === item.id}
                      >
                        {deleting === item.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Delete
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white">{editingItem ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-slate-300">Product Name</Label>
              <Input
                placeholder="e.g. Netflix Premium"
                value={form.productName}
                onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))}
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Price ({symbol})</Label>
              <Input
                type="number"
                placeholder="e.g. 150"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Details <span className="text-slate-500">(optional)</span></Label>
              <Textarea
                placeholder="e.g. 1 Screen / 30 Days / HD Quality"
                value={form.details}
                onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))}
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 resize-none"
                rows={3}
              />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-slate-700 text-slate-300" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button className="flex-1 gap-2" onClick={handleSave} disabled={saving}>
                {saving && <Loader2 size={14} className="animate-spin" />}
                {editingItem ? "Save Changes" : "Add Product"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
