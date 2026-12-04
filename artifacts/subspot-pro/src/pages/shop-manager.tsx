import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, ShoppingBag, Loader2, Tag, Layers, ShieldOff, Database, Eye, EyeOff, RefreshCw, CheckCircle2, AlertCircle, Tv, Monitor, TriangleAlert, Skull, RotateCcw } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { useLocation } from "wouter";
import { useCategories } from "@/hooks/use-categories";

interface Product {
  id: string;
  productName: string;
  description: string;
  price: number;
  category: string;
  imageUrl?: string;
  createdAt: string;
}

interface InventoryAccount {
  id: string;
  product: string;
  loginEmail: string;
  password: string;
  totalSlots: number;
  usedSlots: number;
  availableSlots: number;
  tvCount: number;
  isDead: boolean;
  mobilePcCount: number;
  status: "Available" | "Full";
  notes: string;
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
  const { symbol, formatPrice } = useCurrency();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: sellerCategories = [] } = useCategories();

  const [activeTab, setActiveTab] = useState<"products" | "inventory">("products");

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productDialog, setProductDialog] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<string | null>(null);
  const [productForm, setProductForm] = useState({ productName: "", description: "", price: "", category: "General", imageUrl: "" });
  const productSelection = useBulkSelection(products.map(p => p.id));

  const [inventory, setInventory] = useState<InventoryAccount[]>([]);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [inventoryDialog, setInventoryDialog] = useState(false);
  const [editingAccount, setEditingAccount] = useState<InventoryAccount | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState<string | null>(null);
  const [togglingDead, setTogglingDead] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState<Set<string>>(new Set());
  const [invForm, setInvForm] = useState({ product: "", loginEmail: "", password: "", totalSlots: "1", notes: "" });

  const [filterProduct, setFilterProduct] = useState<string>("All");

  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);
  const hasShopAccess = user?.role === "admin" || (user?.role === "employee" && (isViewOnly || (user?.permissions || []).includes("shop")));
  const allCategoryNames = sellerCategories.map(c => c.name);

  // Smart sorted inventory: Available first (most free slots → top), Full last
  const filteredInventory = useMemo(() => {
    const base = filterProduct === "All" ? inventory : inventory.filter(a => a.product === filterProduct);
    return [...base].sort((a, b) => {
      // Available accounts always above Full
      if (a.availableSlots > 0 && b.availableSlots === 0) return -1;
      if (a.availableSlots === 0 && b.availableSlots > 0) return 1;
      // Within Available: most free slots first
      if (a.availableSlots > 0 && b.availableSlots > 0) return b.availableSlots - a.availableSlots;
      // Within Full: stable by email
      return a.loginEmail.localeCompare(b.loginEmail);
    });
  }, [inventory, filterProduct]);

  useEffect(() => {
    if (user && !hasShopAccess) setLocation("/");
  }, [user, hasShopAccess]);

  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const res = await fetch(`${getApiBase()}/api/products`, { headers: authHeaders() });
      setProducts(await res.json());
    } catch {
      toast({ title: "Failed to load products", variant: "destructive" });
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const fetchInventory = useCallback(async () => {
    setLoadingInventory(true);
    try {
      const res = await fetch(`${getApiBase()}/api/inventory`, { headers: authHeaders() });
      setInventory(await res.json());
    } catch {
      toast({ title: "Failed to load inventory", variant: "destructive" });
    } finally {
      setLoadingInventory(false);
    }
  }, []);

  useEffect(() => { fetchProducts(); }, []);
  useEffect(() => {
    if (activeTab !== "inventory") return;
    // Silently backfill deviceType="TV" on first inventory load for records that
    // pre-date the deviceType field (those with "TV" in deviceName only).
    fetch(`${getApiBase()}/api/subscriptions/backfill-device-types`, {
      method: "POST",
      headers: authHeaders(),
    }).catch(() => {}).finally(() => fetchInventory());
  }, [activeTab]);

  const handleBulkDeleteProducts = async () => {
    const ids = [...productSelection.selectedIds];
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBase()}/api/products/bulk-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ action: "delete", ids }),
      });
      if (!res.ok) throw new Error();
      toast({ title: `${ids.length} product(s) deleted` });
      productSelection.clear();
      setProducts(prev => prev.filter(p => !new Set(ids).has(p.id)));
    } catch {
      toast({ title: "Bulk delete failed", variant: "destructive" });
    }
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm({ productName: "", description: "", price: "", category: "General", imageUrl: "" });
    setProductDialog(true);
  };

  const openEditProduct = (item: Product) => {
    setEditingProduct(item);
    setProductForm({ productName: item.productName, description: item.description, price: String(item.price), category: item.category, imageUrl: item.imageUrl || "" });
    setProductDialog(true);
  };

  const handleSaveProduct = async () => {
    if (!productForm.productName.trim() || !productForm.price) {
      toast({ title: "Product name and price are required", variant: "destructive" });
      return;
    }
    const price = parseFloat(productForm.price);
    if (isNaN(price) || price < 0) { toast({ title: "Enter a valid price", variant: "destructive" }); return; }
    const imageUrl = productForm.imageUrl.trim();
    if (imageUrl && !/^https?:\/\/\S+$/i.test(imageUrl)) { toast({ title: "Image URL must start with http:// or https://", variant: "destructive" }); return; }
    setSavingProduct(true);
    try {
      const base = getApiBase();
      const body = JSON.stringify({ productName: productForm.productName.trim(), description: productForm.description.trim(), price, category: productForm.category, imageUrl });
      const res = editingProduct
        ? await fetch(`${base}/api/products/${editingProduct.id}`, { method: "PUT", headers: authHeaders(), body })
        : await fetch(`${base}/api/products`, { method: "POST", headers: authHeaders(), body });
      if (!res.ok) throw new Error();
      logActivity(editingProduct ? "Edited Shop Product" : "Added Shop Product", productForm.productName.trim());
      toast({ title: editingProduct ? "Product updated" : "Product added" });
      setProductDialog(false);
      fetchProducts();
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm("Delete this product?")) return;
    setDeletingProduct(id);
    try {
      const res = await fetch(`${getApiBase()}/api/products/${id}`, { method: "DELETE", headers: authHeaders() });
      if (!res.ok) throw new Error();
      logActivity("Deleted Shop Product", products.find(p => p.id === id)?.productName || "");
      toast({ title: "Product deleted" });
      setProducts(prev => prev.filter(p => p.id !== id));
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setDeletingProduct(null);
    }
  };

  const openAddAccount = () => {
    setEditingAccount(null);
    const firstCat = sellerCategories[0];
    setInvForm({ product: firstCat?.name || "", loginEmail: "", password: "", totalSlots: String(firstCat?.slotCount ?? 1), notes: "" });
    setInventoryDialog(true);
  };

  const openEditAccount = (acc: InventoryAccount) => {
    setEditingAccount(acc);
    setInvForm({ product: acc.product, loginEmail: acc.loginEmail, password: acc.password, totalSlots: String(acc.totalSlots), notes: acc.notes });
    setInventoryDialog(true);
  };

  const handleSaveAccount = async () => {
    if (!invForm.product.trim() || !invForm.loginEmail.trim()) {
      toast({ title: "Product and login email are required", variant: "destructive" });
      return;
    }
    const totalSlots = parseInt(invForm.totalSlots) || 1;
    setSavingAccount(true);
    try {
      const base = getApiBase();
      const body = JSON.stringify({ product: invForm.product.trim(), loginEmail: invForm.loginEmail.trim(), password: invForm.password.trim(), totalSlots, notes: invForm.notes.trim() });
      const res = editingAccount
        ? await fetch(`${base}/api/inventory/${editingAccount.id}`, { method: "PUT", headers: authHeaders(), body })
        : await fetch(`${base}/api/inventory`, { method: "POST", headers: authHeaders(), body });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save");
      }
      toast({ title: editingAccount ? "Account updated" : "Account added" });
      setInventoryDialog(false);
      fetchInventory();
    } catch (e: any) {
      toast({ title: e.message || "Failed to save", variant: "destructive" });
    } finally {
      setSavingAccount(false);
    }
  };

  const handleToggleDead = async (acc: InventoryAccount) => {
    setTogglingDead(acc.id);
    try {
      const res = await fetch(`${getApiBase()}/api/inventory/${acc.id}/toggle-dead`, { method: "PATCH", headers: authHeaders() });
      if (!res.ok) throw new Error();
      const updated = await res.json();
      setInventory(prev => prev.map(a => a.id === acc.id ? { ...a, isDead: updated.isDead } : a));
      toast({ title: updated.isDead ? "Account marked as Dead" : "Account reactivated" });
    } catch {
      toast({ title: "Failed to update account status", variant: "destructive" });
    } finally {
      setTogglingDead(null);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (!window.confirm("Remove this account from inventory?")) return;
    setDeletingAccount(id);
    try {
      const res = await fetch(`${getApiBase()}/api/inventory/${id}`, { method: "DELETE", headers: authHeaders() });
      if (!res.ok) throw new Error();
      toast({ title: "Account removed" });
      setInventory(prev => prev.filter(a => a.id !== id));
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setDeletingAccount(null);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch(`${getApiBase()}/api/inventory/sync`, { method: "POST", headers: authHeaders() });
      const data = await res.json();
      const parts = [];
      if (data.imported > 0) parts.push(`${data.imported} new account(s) imported`);
      if (data.synced > 0) parts.push(`${data.synced} password(s) synced`);
      if (parts.length === 0) parts.push("All accounts already up-to-date");
      toast({ title: `Sync complete — ${parts.join(", ")}` });
      fetchInventory();
    } catch {
      toast({ title: "Sync failed", variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  };

  const handleRefreshSlots = async () => {
    setRefreshing(true);
    try {
      // Backfill deviceType="TV" for any subscriptions where deviceName contains "TV"
      // (covers records created before the deviceType field existed)
      await fetch(`${getApiBase()}/api/subscriptions/backfill-device-types`, {
        method: "POST",
        headers: authHeaders(),
      });
    } catch {
      // non-fatal — inventory refresh still proceeds
    }
    await fetchInventory();
    setRefreshing(false);
    toast({ title: "Slot counts refreshed from active customers" });
  };

  const toggleReveal = (id: string) => {
    setRevealedPasswords(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const groupedByCategory = products.reduce<Record<string, Product[]>>((acc, p) => {
    const cat = p.category || "General";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});

  const availableCount = inventory.filter(a => a.status === "Available").length;
  const fullCount = inventory.filter(a => a.status === "Full").length;

  if (user && user.role === "employee" && !hasShopAccess) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <ShieldOff size={28} className="text-red-400" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Access Denied</h2>
            <p className="text-slate-400 text-sm max-w-xs">You don't have permission to manage the Shop. Ask your admin to enable <strong className="text-slate-300">Shop Access</strong>.</p>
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
            <p className="text-slate-400 text-sm mt-0.5">
              {activeTab === "products" ? "Products shown to customers as available offers" : "Central storage for all shared account credentials"}
            </p>
          </div>
          {!isViewOnly && activeTab === "products" && (
            <Button onClick={openAddProduct} className="gap-2 shrink-0">
              <Plus size={16} /> Add Product
            </Button>
          )}
          {!isViewOnly && activeTab === "inventory" && (
            <div className="flex gap-2 flex-wrap justify-end">
              <Button variant="outline" size="sm" className="gap-2 border-slate-700 text-slate-300 hover:text-white" onClick={handleRefreshSlots} disabled={refreshing || loadingInventory}>
                {refreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                Refresh Slots
              </Button>
              <Button variant="outline" size="sm" className="gap-2 border-slate-700 text-slate-300 hover:text-white" onClick={handleSync} disabled={syncing}>
                {syncing ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
                Sync Accounts
              </Button>
              <Button onClick={openAddAccount} className="gap-2 shrink-0">
                <Plus size={16} /> Add Account
              </Button>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 p-1 bg-slate-800/50 rounded-xl border border-slate-700/50 w-fit">
          <button
            onClick={() => setActiveTab("products")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "products" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-white"}`}
          >
            <ShoppingBag size={15} /> Products
          </button>
          <button
            onClick={() => setActiveTab("inventory")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "inventory" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-white"}`}
          >
            <Database size={15} /> Account Inventory
          </button>
        </div>

        {/* ── PRODUCTS TAB ── */}
        {activeTab === "products" && (
          <>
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

            {loadingProducts ? (
              <div className="flex justify-center py-20"><Loader2 size={28} className="animate-spin text-indigo-400" /></div>
            ) : products.length === 0 ? (
              <Card className="border-slate-800">
                <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                    <ShoppingBag size={24} className="text-indigo-400" />
                  </div>
                  <p className="text-slate-300 font-medium">No products yet</p>
                  <p className="text-slate-500 text-sm">Click "Add Product" to create your first offer.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                {Object.entries(groupedByCategory).map(([category, items]) => (
                  <div key={category}>
                    <div className="flex items-center gap-2 mb-3">
                      <Badge className="bg-slate-800 text-slate-300 border-slate-700 text-xs px-2.5">{category}</Badge>
                      <span className="text-slate-600 text-xs">{items.length} product{items.length !== 1 ? "s" : ""}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {items.map((item) => {
                        const isProductSelected = productSelection.isSelected(item.id);
                        return (
                          <Card key={item.id} className={`border-slate-800 bg-slate-900/50 hover:border-indigo-500/30 transition-colors group overflow-hidden relative ${isProductSelected ? "border-indigo-500/60 bg-blue-900/20" : ""}`}>
                            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-violet-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                            {item.imageUrl && (
                              <div className="aspect-[16/9] bg-slate-800 overflow-hidden">
                                <img src={item.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                              </div>
                            )}
                            <CardContent className="p-5 relative">
                              <div className="flex items-start justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                  <Checkbox checked={isProductSelected} onCheckedChange={() => productSelection.toggle(item.id)} aria-label={`Select ${item.productName}`} />
                                  <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                                    <Tag size={15} className="text-indigo-400" />
                                  </div>
                                </div>
                                <span className="text-xl font-bold text-white font-mono">{symbol}<span className="text-indigo-400">{item.price}</span></span>
                              </div>
                              <h3 className="font-semibold text-white text-sm mb-1 truncate" title={item.productName}>{item.productName}</h3>
                              {item.description && <p className="text-slate-500 text-xs leading-relaxed line-clamp-2 mb-3">{item.description}</p>}
                              {!isViewOnly && (
                                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity pt-1">
                                  <Button variant="outline" size="sm" className="gap-1.5 flex-1 border-slate-700 text-slate-300 hover:text-white hover:border-indigo-500/50 text-xs" onClick={() => openEditProduct(item)}>
                                    <Pencil size={12} /> Edit
                                  </Button>
                                  <Button variant="outline" size="sm" className="gap-1.5 flex-1 border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 text-xs" onClick={() => handleDeleteProduct(item.id)} disabled={deletingProduct === item.id}>
                                    {deletingProduct === item.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Delete
                                  </Button>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <BulkActionBar
              count={productSelection.count}
              onClear={productSelection.clear}
              actions={[{
                label: "Delete Selected",
                icon: <Trash2 size={14} />,
                className: "text-red-400 hover:text-red-300 hover:bg-red-500/10",
                onClick: handleBulkDeleteProducts,
                confirm: {
                  title: `Delete ${productSelection.count} product(s)?`,
                  description: `This will permanently remove ${productSelection.count} product(s) from your shop.`,
                  confirmLabel: `Delete ${productSelection.count}`,
                  confirmClassName: "bg-red-600 hover:bg-red-700 text-white",
                },
              }]}
            />
          </>
        )}

        {/* ── INVENTORY TAB ── */}
        {activeTab === "inventory" && (
          <>
            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              <Card className="border-slate-800 bg-slate-900/50">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center shrink-0">
                    <Database size={16} className="text-indigo-400" />
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs">Total Accounts</p>
                    <p className="text-white font-bold text-lg leading-none mt-0.5">{inventory.length}</p>
                  </div>
                </CardContent>
              </Card>
              <Card className="border-slate-800 bg-slate-900/50">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={16} className="text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs">Available</p>
                    <p className="text-emerald-400 font-bold text-lg leading-none mt-0.5">{availableCount}</p>
                  </div>
                </CardContent>
              </Card>
              <Card className="border-slate-800 bg-slate-900/50">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/20 flex items-center justify-center shrink-0">
                    <AlertCircle size={16} className="text-red-400" />
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs">Full</p>
                    <p className="text-red-400 font-bold text-lg leading-none mt-0.5">{fullCount}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Hint banner (only when no accounts at all) */}
            {inventory.length === 0 && !loadingInventory && (
              <div className="mb-4 p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-start gap-3">
                <RefreshCw size={15} className="text-indigo-400 mt-0.5 shrink-0" />
                <p className="text-indigo-300 text-sm">
                  Click <strong>Sync</strong> to automatically import all existing shared accounts from your subscriptions, or click <strong>Add Account</strong> to add manually.
                </p>
              </div>
            )}

            {/* ── Filter bar — dynamic from Category Manager ── */}
            {inventory.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-5">
                <button
                  onClick={() => setFilterProduct("All")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${filterProduct === "All" ? "bg-indigo-600 text-white border-indigo-500" : "bg-slate-800/60 text-slate-400 border-slate-700 hover:text-white hover:border-slate-600"}`}
                >
                  All <span className="ml-1 opacity-70">({inventory.length})</span>
                </button>
                {/* Only show filter buttons for categories that actually have accounts in inventory */}
                {Array.from(new Set(inventory.map(a => a.product))).map(product => {
                  const count = inventory.filter(a => a.product === product).length;
                  const isActive = filterProduct === product;
                  return (
                    <button
                      key={product}
                      onClick={() => setFilterProduct(product)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${isActive ? "bg-indigo-600 text-white border-indigo-500" : "bg-slate-800/60 text-slate-400 border-slate-700 hover:text-white hover:border-slate-600"}`}
                    >
                      {product} <span className="ml-1 opacity-70">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {loadingInventory ? (
              <div className="flex justify-center py-20"><Loader2 size={28} className="animate-spin text-indigo-400" /></div>
            ) : inventory.length === 0 ? (
              <Card className="border-slate-800">
                <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                    <Database size={24} className="text-indigo-400" />
                  </div>
                  <p className="text-slate-300 font-medium">No accounts in inventory</p>
                  <p className="text-slate-500 text-sm">Use Sync to import from existing subscriptions, or add manually.</p>
                </CardContent>
              </Card>
            ) : filteredInventory.length === 0 ? (
              <Card className="border-slate-800">
                <CardContent className="py-10 flex flex-col items-center gap-2 text-center">
                  <p className="text-slate-400 font-medium">No accounts for "{filterProduct}"</p>
                  <p className="text-slate-600 text-sm">Try adding one or switch the filter.</p>
                </CardContent>
              </Card>
            ) : (
              <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <AnimatePresence mode="popLayout">
                {filteredInventory.map((acc) => {
                  const revealed = revealedPasswords.has(acc.id);
                  const slotPct = acc.totalSlots > 0 ? (acc.usedSlots / acc.totalSlots) * 100 : 0;
                  return (
                    <motion.div
                      key={acc.id}
                      layout
                      layoutId={acc.id}
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.25, ease: "easeInOut" }}
                    >
                    <Card className={`border transition-colors h-full ${acc.isDead ? "border-red-600/60 bg-red-950/20 hover:border-red-500/70" : acc.status === "Full" ? "border-red-500/25 bg-red-950/10 hover:border-slate-600" : "border-slate-800 bg-slate-900/60 hover:border-slate-600"}`}>
                      <CardContent className="p-4">

                        {/* Top row: category badge + status */}
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge className="bg-indigo-500/15 text-indigo-300 border-indigo-500/30 text-xs font-medium px-2 py-0.5">
                              {acc.product}
                            </Badge>
                            {acc.isDead && (
                              <Badge className="bg-red-600/20 text-red-400 border-red-600/40 text-xs font-medium px-2 py-0.5 flex items-center gap-1">
                                <Skull size={9} /> Dead
                              </Badge>
                            )}
                          </div>
                          {!acc.isDead && (
                            <Badge className={`text-xs border flex items-center gap-1 ${acc.status === "Available" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : "bg-red-500/10 text-red-400 border-red-500/30"}`}>
                              {acc.status === "Available" ? <CheckCircle2 size={10} /> : <AlertCircle size={10} />}
                              {acc.status}
                            </Badge>
                          )}
                        </div>

                        {/* Email */}
                        <div className="mb-2">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wider mb-0.5">Login Email</p>
                          <p className="text-white font-semibold text-sm font-mono truncate" title={acc.loginEmail}>{acc.loginEmail}</p>
                        </div>

                        {/* Password row */}
                        <div className="mb-3">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wider mb-0.5">Password</p>
                          {acc.password ? (
                            <div className="flex items-center gap-2">
                              <span className="text-slate-300 text-sm font-mono">
                                {revealed ? acc.password : "•".repeat(Math.min(acc.password.length, 14))}
                              </span>
                              <button onClick={() => toggleReveal(acc.id)} className="text-slate-600 hover:text-slate-400 transition-colors shrink-0">
                                {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-600 text-xs italic">Not saved</span>
                          )}
                        </div>

                        {/* Slot meter */}
                        <div className="mb-3">
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-slate-500 text-[10px] uppercase tracking-wider">Available Slots</p>
                            <span className={`text-xs font-bold ${acc.availableSlots === 0 ? "text-red-400" : "text-emerald-400"}`}>
                              {acc.availableSlots} free / {acc.totalSlots} total
                            </span>
                          </div>
                          <div className="h-2 bg-slate-700/70 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${slotPct >= 100 ? "bg-red-500" : slotPct >= 75 ? "bg-amber-500" : "bg-emerald-500"}`}
                              style={{ width: `${Math.min(slotPct, 100)}%` }}
                            />
                          </div>
                          <p className="text-slate-600 text-[10px] mt-1">{acc.usedSlots} slot{acc.usedSlots !== 1 ? "s" : ""} used</p>
                        </div>

                        {/* Device Summary — Netflix only, shown when there are any assigned customers */}
                        {acc.product.toLowerCase().includes("netflix") && acc.usedSlots > 0 && (
                          <div className="mb-2">
                            <div className="flex items-center justify-between">
                              <p className="text-slate-500 text-[10px] uppercase tracking-wider">Devices</p>
                              {acc.tvCount >= 2 && (
                                <span className="flex items-center gap-1 text-[10px] font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-1.5 py-0.5">
                                  <TriangleAlert size={9} /> Max TV Limit (Household Risk)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 mt-1">
                              <span className="flex items-center gap-1 text-xs text-slate-300">
                                <Tv size={11} className={acc.tvCount >= 2 ? "text-amber-400" : "text-slate-400"} />
                                <span className={acc.tvCount >= 2 ? "text-amber-400 font-semibold" : ""}>{acc.tvCount} TV</span>
                              </span>
                              <span className="text-slate-700 text-xs">/</span>
                              <span className="flex items-center gap-1 text-xs text-slate-300">
                                <Monitor size={11} className="text-slate-400" />
                                {acc.mobilePcCount} Mobile-PC
                              </span>
                            </div>
                          </div>
                        )}

                        {acc.notes && <p className="text-slate-500 text-xs italic truncate mb-2">{acc.notes}</p>}

                        {!isViewOnly && (
                          <div className="flex gap-2 pt-2 border-t border-slate-800 flex-wrap">
                            <Button variant="ghost" size="sm" className="gap-1.5 text-slate-400 hover:text-white text-xs h-7 px-2" onClick={() => openEditAccount(acc)}>
                              <Pencil size={11} /> Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className={`gap-1.5 text-xs h-7 px-2 ${acc.isDead ? "text-emerald-500 hover:text-emerald-300" : "text-slate-500 hover:text-red-400"}`}
                              onClick={() => handleToggleDead(acc)}
                              disabled={togglingDead === acc.id}
                              title={acc.isDead ? "Reactivate account" : "Mark as Dead"}
                            >
                              {togglingDead === acc.id ? <Loader2 size={11} className="animate-spin" /> : acc.isDead ? <RotateCcw size={11} /> : <Skull size={11} />}
                              {acc.isDead ? "Reactivate" : "Mark Dead"}
                            </Button>
                            <Button variant="ghost" size="sm" className="gap-1.5 text-slate-600 hover:text-red-400 text-xs h-7 px-2" onClick={() => handleDeleteAccount(acc.id)} disabled={deletingAccount === acc.id}>
                              {deletingAccount === acc.id ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Remove
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </motion.div>
            )}
          </>
        )}
      </div>

      {/* Product Dialog */}
      <Dialog open={productDialog} onOpenChange={setProductDialog}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white">{editingProduct ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-slate-300">Product Name</Label>
              <Input placeholder="e.g. Netflix Premium 1 Month" value={productForm.productName} onChange={(e) => setProductForm(f => ({ ...f, productName: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Price ({symbol})</Label>
              <Input type="number" placeholder="e.g. 150" value={productForm.price} onChange={(e) => setProductForm(f => ({ ...f, price: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Category</Label>
              <select value={productForm.category} onChange={(e) => setProductForm(f => ({ ...f, category: e.target.value }))} className="w-full h-9 rounded-md border border-slate-700 bg-slate-800/60 text-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50">
                {CATEGORIES.map((c) => <option key={c} value={c} className="bg-slate-900">{c}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Image URL <span className="text-slate-500">(optional, shown on the front page)</span></Label>
              <Input placeholder="https://…/netflix-banner.jpg" value={productForm.imageUrl} onChange={(e) => setProductForm(f => ({ ...f, imageUrl: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
              {/^https?:\/\/\S+$/i.test(productForm.imageUrl.trim()) && (
                <div className="rounded-lg overflow-hidden border border-slate-700 aspect-[4/3] bg-slate-800/60">
                  <img src={productForm.imageUrl.trim()} alt="Preview" className="w-full h-full object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = "0.15"; }} />
                </div>
              )}
              <p className="text-[11px] text-slate-500">Best size: 1200 × 900 (4:3). Leave empty to use a coloured placeholder.</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Description <span className="text-slate-500">(optional)</span></Label>
              <Textarea placeholder="e.g. 1 Screen • 30 Days • HD Quality" value={productForm.description} onChange={(e) => setProductForm(f => ({ ...f, description: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 resize-none" rows={3} />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-slate-700 text-slate-300" onClick={() => setProductDialog(false)}>Cancel</Button>
              <Button className="flex-1 gap-2" onClick={handleSaveProduct} disabled={savingProduct}>
                {savingProduct && <Loader2 size={14} className="animate-spin" />}
                {editingProduct ? "Save Changes" : "Add Product"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Inventory Account Dialog */}
      <Dialog open={inventoryDialog} onOpenChange={setInventoryDialog}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white">{editingAccount ? "Edit Account" : "Add Account to Inventory"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-slate-300">Product / Category</Label>
              {allCategoryNames.length > 0 ? (
                <select
                  value={invForm.product}
                  onChange={(e) => {
                    const picked = sellerCategories.find(c => c.name === e.target.value);
                    setInvForm(f => ({ ...f, product: e.target.value, totalSlots: String(picked?.slotCount ?? f.totalSlots) }));
                  }}
                  className="w-full h-9 rounded-md border border-slate-700 bg-slate-800/60 text-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                >
                  {allCategoryNames.map(c => <option key={c} value={c} className="bg-slate-900">{c}</option>)}
                </select>
              ) : (
                <Input placeholder="e.g. Netflix" value={invForm.product} onChange={(e) => setInvForm(f => ({ ...f, product: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Login Email</Label>
              <Input type="email" placeholder="family@gmail.com" value={invForm.loginEmail} onChange={(e) => setInvForm(f => ({ ...f, loginEmail: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Password <span className="text-slate-500">(optional)</span></Label>
              <Input placeholder="Account password" value={invForm.password} onChange={(e) => setInvForm(f => ({ ...f, password: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Total Slots</Label>
              <Input type="number" min="1" max="100" placeholder="e.g. 5" value={invForm.totalSlots} onChange={(e) => setInvForm(f => ({ ...f, totalSlots: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Notes <span className="text-slate-500">(optional)</span></Label>
              <Input placeholder="e.g. Family plan, expires Jan 2026" value={invForm.notes} onChange={(e) => setInvForm(f => ({ ...f, notes: e.target.value }))} className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-slate-700 text-slate-300" onClick={() => setInventoryDialog(false)}>Cancel</Button>
              <Button className="flex-1 gap-2" onClick={handleSaveAccount} disabled={savingAccount}>
                {savingAccount && <Loader2 size={14} className="animate-spin" />}
                {editingAccount ? "Save Changes" : "Add Account"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
