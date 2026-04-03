import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, ShoppingBag, Loader2, Tag, Layers, ShieldOff } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { useLocation } from "wouter";

interface Product {
  id: string;
  productName: string;
  description: string;
  price: number;
  category: string;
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

const CATEGORIES = ["General", "Streaming", "Software", "Gaming", "Education", "Other"];

export default function ShopManager() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const productSelection = useBulkSelection(products.map(p => p.id));

  const handleBulkDeleteProducts = async () => {
    const ids = [...productSelection.selectedIds];
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBase()}/api/products/bulk-action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: "delete", ids }),
      });
      if (!res.ok) throw new Error();
      const idsSet = new Set(ids);
      toast({ title: `${ids.length} product(s) deleted` });
      productSelection.clear();
      setProducts(prev => prev.filter(p => !idsSet.has(p.id)));
    } catch {
      toast({ title: "Bulk delete failed", variant: "destructive" });
    }
  };

  const [form, setForm] = useState({ productName: "", description: "", price: "", category: "General" });

  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);
  const hasShopAccess = user?.role === "admin" || (user?.role === "employee" && (isViewOnly || (user?.permissions || []).includes("shop")));

  useEffect(() => {
    if (user && !hasShopAccess) setLocation("/");
  }, [user, hasShopAccess]);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/api/products`, { headers: authHeaders() });
      const data = await res.json();
      setProducts(data);
    } catch {
      toast({ title: "Failed to load products", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProducts(); }, []);

  const openAdd = () => {
    setEditingItem(null);
    setForm({ productName: "", description: "", price: "", category: "General" });
    setDialogOpen(true);
  };

  const openEdit = (item: Product) => {
    setEditingItem(item);
    setForm({ productName: item.productName, description: item.description, price: String(item.price), category: item.category });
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
      const body = JSON.stringify({
        productName: form.productName.trim(),
        description: form.description.trim(),
        price,
        category: form.category,
      });
      const res = editingItem
        ? await fetch(`${base}/api/products/${editingItem.id}`, { method: "PUT", headers: authHeaders(), body })
        : await fetch(`${base}/api/products`, { method: "POST", headers: authHeaders(), body });

      if (!res.ok) throw new Error();
      logActivity(editingItem ? "Edited Shop Product" : "Added Shop Product", form.productName.trim());
      toast({ title: editingItem ? "Product updated" : "Product added" });
      setDialogOpen(false);
      fetchProducts();
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this product?")) return;
    setDeleting(id);
    try {
      const res = await fetch(`${getApiBase()}/api/products/${id}`, { method: "DELETE", headers: authHeaders() });
      if (!res.ok) throw new Error();
      logActivity("Deleted Shop Product", products.find((p) => p.id === id)?.productName || "");
      toast({ title: "Product deleted" });
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setDeleting(null);
    }
  };

  const groupedByCategory = products.reduce<Record<string, Product[]>>((acc, p) => {
    const cat = p.category || "General";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});

  if (user && user.role === "employee" && !hasShopAccess) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <ShieldOff size={28} className="text-red-400" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Access Denied</h2>
            <p className="text-slate-400 text-sm max-w-xs">You don't have permission to manage the Shop. Ask your admin to enable <strong className="text-slate-300">Shop Access</strong> for your account.</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto pb-24">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <ShoppingBag size={22} className="text-indigo-400" /> Shop Manager
            </h1>
            <p className="text-slate-400 text-sm mt-0.5">Products shown to customers on their portal as "Available Offers"</p>
          </div>
          {!isViewOnly && (
            <Button onClick={openAdd} className="gap-2 shrink-0">
              <Plus size={16} /> Add Product
            </Button>
          )}
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <Card className="border-slate-800 bg-slate-900/50">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center shrink-0">
                <ShoppingBag size={16} className="text-indigo-400" />
              </div>
              <div>
                <p className="text-slate-500 text-xs">Total Products</p>
                <p className="text-white font-bold text-lg leading-none mt-0.5">{products.length}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-slate-800 bg-slate-900/50">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/20 flex items-center justify-center shrink-0">
                <Layers size={16} className="text-violet-400" />
              </div>
              <div>
                <p className="text-slate-500 text-xs">Categories</p>
                <p className="text-white font-bold text-lg leading-none mt-0.5">{Object.keys(groupedByCategory).length}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 size={28} className="animate-spin text-indigo-400" />
          </div>
        ) : products.length === 0 ? (
          <Card className="border-slate-800">
            <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <ShoppingBag size={24} className="text-indigo-400" />
              </div>
              <p className="text-slate-300 font-medium">No products yet</p>
              <p className="text-slate-500 text-sm">Click "Add Product" to create your first offer for customers.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {Object.entries(groupedByCategory).map(([category, items]) => (
              <div key={category}>
                <div className="flex items-center gap-2 mb-3">
                  <Badge className="bg-slate-800 text-slate-300 border-slate-700 text-xs px-2.5">
                    {category}
                  </Badge>
                  <span className="text-slate-600 text-xs">{items.length} product{items.length !== 1 ? "s" : ""}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {items.map((item) => {
                    const isProductSelected = productSelection.isSelected(item.id);
                    return (
                    <Card key={item.id} className={`border-slate-800 bg-slate-900/50 hover:border-indigo-500/30 transition-colors group overflow-hidden relative ${isProductSelected ? 'border-indigo-500/60 bg-blue-900/20' : ''}`}>
                      <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-violet-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                      <CardContent className="p-5 relative">
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              checked={isProductSelected}
                              onCheckedChange={() => productSelection.toggle(item.id)}
                              aria-label={`Select ${item.productName}`}
                            />
                            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                              <Tag size={15} className="text-indigo-400" />
                            </div>
                          </div>
                          <span className="text-xl font-bold text-white font-mono">
                            ৳<span className="text-indigo-400">{item.price}</span>
                          </span>
                        </div>

                        <h3 className="font-semibold text-white text-sm mb-1 truncate" title={item.productName}>
                          {item.productName}
                        </h3>
                        {item.description && (
                          <p className="text-slate-500 text-xs leading-relaxed line-clamp-2 mb-3">{item.description}</p>
                        )}

                        {!isViewOnly && (
                          <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity pt-1">
                            <Button
                              variant="outline" size="sm"
                              className="gap-1.5 flex-1 border-slate-700 text-slate-300 hover:text-white hover:border-indigo-500/50 text-xs"
                              onClick={() => openEdit(item)}
                            >
                              <Pencil size={12} /> Edit
                            </Button>
                            <Button
                              variant="outline" size="sm"
                              className="gap-1.5 flex-1 border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 text-xs"
                              onClick={() => handleDelete(item.id)}
                              disabled={deleting === item.id}
                            >
                              {deleting === item.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Delete
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ); })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <BulkActionBar
        count={productSelection.count}
        onClear={productSelection.clear}
        actions={[
          {
            label: "Delete Selected",
            icon: <Trash2 size={14} />,
            className: "text-red-400 hover:text-red-300 hover:bg-red-500/10",
            onClick: handleBulkDeleteProducts,
            confirm: {
              title: `Delete ${productSelection.count} product(s)?`,
              description: `This will permanently remove ${productSelection.count} product(s) from your shop. This action cannot be undone.`,
              confirmLabel: `Delete ${productSelection.count}`,
              confirmClassName: "bg-red-600 hover:bg-red-700 text-white",
            },
          },
        ]}
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white">{editingItem ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-slate-300">Product Name</Label>
              <Input
                placeholder="e.g. Netflix Premium 1 Month"
                value={form.productName}
                onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))}
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Price (৳ BDT)</Label>
              <Input
                type="number"
                placeholder="e.g. 150"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Category</Label>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full h-9 rounded-md border border-slate-700 bg-slate-800/60 text-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-slate-900">{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Description <span className="text-slate-500">(optional)</span></Label>
              <Textarea
                placeholder="e.g. 1 Screen • 30 Days • HD Quality"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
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
