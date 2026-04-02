import { useState } from "react";
import { Layout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useCategories, saveCategories, CATEGORIES_QUERY_KEY, type Category } from "@/hooks/use-categories";
import { Plus, Pencil, Trash2, Layers, Users, GripVertical, Info } from "lucide-react";

interface CategoryForm {
  name: string;
  slotCount: number;
  isShared: boolean;
}

const defaultForm: CategoryForm = { name: "", slotCount: 5, isShared: false };

export default function CategoryManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: categories = [], isLoading } = useCategories();
  const [isSaving, setIsSaving] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<CategoryForm>(defaultForm);

  const [editOpen, setEditOpen] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<CategoryForm>(defaultForm);

  const persist = async (updated: Omit<Category, "id">[]) => {
    setIsSaving(true);
    try {
      const saved = await saveCategories(updated);
      queryClient.setQueryData(CATEGORIES_QUERY_KEY, saved);
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
      return true;
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleAdd = async () => {
    if (!addForm.name.trim()) {
      toast({ title: "Name required", variant: "destructive" }); return;
    }
    if (categories.some(c => c.name.toLowerCase() === addForm.name.trim().toLowerCase())) {
      toast({ title: "A category with this name already exists", variant: "destructive" }); return;
    }
    const updated = [
      ...categories.map(c => ({ name: c.name, slotCount: c.slotCount, isShared: c.isShared, order: c.order })),
      { name: addForm.name.trim(), slotCount: addForm.isShared ? addForm.slotCount : 1, isShared: addForm.isShared, order: categories.length },
    ];
    const ok = await persist(updated);
    if (ok) {
      setAddOpen(false);
      setAddForm(defaultForm);
      toast({ title: "Category added" });
    }
  };

  const handleEdit = async () => {
    if (editIndex === null) return;
    if (!editForm.name.trim()) {
      toast({ title: "Name required", variant: "destructive" }); return;
    }
    const duplicate = categories.some((c, i) => i !== editIndex && c.name.toLowerCase() === editForm.name.trim().toLowerCase());
    if (duplicate) {
      toast({ title: "A category with this name already exists", variant: "destructive" }); return;
    }
    const updated = categories.map((c, i) =>
      i === editIndex
        ? { name: editForm.name.trim(), slotCount: editForm.isShared ? editForm.slotCount : 1, isShared: editForm.isShared, order: c.order }
        : { name: c.name, slotCount: c.slotCount, isShared: c.isShared, order: c.order }
    );
    const ok = await persist(updated);
    if (ok) {
      setEditOpen(false);
      setEditIndex(null);
      toast({ title: "Category updated" });
    }
  };

  const handleDelete = async (index: number) => {
    const cat = categories[index];
    if (!window.confirm(`Delete category "${cat.name}"? Existing subscriptions using this product name will still exist but will be treated as individual subscriptions.`)) return;
    const updated = categories
      .filter((_, i) => i !== index)
      .map((c, i) => ({ name: c.name, slotCount: c.slotCount, isShared: c.isShared, order: i }));
    const ok = await persist(updated);
    if (ok) toast({ title: `"${cat.name}" deleted` });
  };

  const openEdit = (index: number) => {
    const c = categories[index];
    setEditIndex(index);
    setEditForm({ name: c.name, slotCount: c.slotCount, isShared: c.isShared });
    setEditOpen(true);
  };

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Category Manager</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Define your product categories and slot configurations. These drive the Dashboard tabs.
            </p>
          </div>
          <Button className="gap-2 w-full sm:w-auto" onClick={() => { setAddForm(defaultForm); setAddOpen(true); }}>
            <Plus size={16} /> Add Category
          </Button>
        </div>

        <Card className="border-indigo-500/20 bg-indigo-500/5">
          <CardContent className="p-4 flex gap-3">
            <Info size={16} className="text-indigo-400 mt-0.5 shrink-0" />
            <div className="text-sm text-indigo-200/80 space-y-1">
              <p><strong className="text-indigo-300">Shared Account</strong> — multiple customer profiles share one Gmail (e.g. Netflix, Prime Video). Set the max slot count per account.</p>
              <p><strong className="text-indigo-300">Individual</strong> — each customer gets their own subscription entry (e.g. VPN, Canva, Game Top-up).</p>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading categories…</div>
        ) : categories.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <Layers size={40} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">No categories yet</p>
              <p className="text-sm mt-1">Add your first category to start organising your Dashboard.</p>
              <Button className="mt-4 gap-2" onClick={() => { setAddForm(defaultForm); setAddOpen(true); }}>
                <Plus size={16} /> Add Category
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {categories.map((cat, index) => (
              <Card key={cat.id} className="border-slate-800 hover:border-slate-700 transition-colors">
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <GripVertical size={16} className="text-slate-600 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">{cat.name}</span>
                        {cat.isShared ? (
                          <Badge className="bg-indigo-500/15 text-indigo-400 border-indigo-500/30 text-xs gap-1">
                            <Users size={10} /> Shared · {cat.slotCount} slots
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs gap-1">
                            <Layers size={10} /> Individual
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {cat.isShared
                          ? `Profiles grouped by Gmail account — up to ${cat.slotCount} per account`
                          : "Each customer listed as a separate subscription entry"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10" onClick={() => openEdit(index)}>
                        <Pencil size={15} />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-red-400 hover:bg-red-500/10" onClick={() => handleDelete(index)} disabled={isSaving}>
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Add Category</DialogTitle></DialogHeader>
            <CategoryForm form={addForm} onChange={setAddForm} />
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button className="flex-1" onClick={handleAdd} disabled={isSaving}>
                {isSaving ? "Saving…" : "Add Category"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Edit Category</DialogTitle></DialogHeader>
            <CategoryForm form={editForm} onChange={setEditForm} />
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button className="flex-1" onClick={handleEdit} disabled={isSaving}>
                {isSaving ? "Saving…" : "Save Changes"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
}

function CategoryForm({ form, onChange }: { form: CategoryForm; onChange: (f: CategoryForm) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Category Name</Label>
        <Input
          placeholder="e.g. Netflix, VPN, Canva Pro"
          value={form.name}
          onChange={e => onChange({ ...form, name: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label>Type</Label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...form, isShared: false })}
            className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-sm transition-colors ${
              !form.isShared
                ? "border-indigo-500 bg-indigo-500/15 text-indigo-300"
                : "border-slate-700 text-muted-foreground hover:border-slate-600"
            }`}
          >
            <Layers size={18} />
            <span className="font-medium">Individual</span>
            <span className="text-[10px] leading-tight text-center opacity-70">One entry per customer</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...form, isShared: true })}
            className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-sm transition-colors ${
              form.isShared
                ? "border-indigo-500 bg-indigo-500/15 text-indigo-300"
                : "border-slate-700 text-muted-foreground hover:border-slate-600"
            }`}
          >
            <Users size={18} />
            <span className="font-medium">Shared Account</span>
            <span className="text-[10px] leading-tight text-center opacity-70">Multiple profiles per Gmail</span>
          </button>
        </div>
      </div>
      {form.isShared && (
        <div className="space-y-2">
          <Label>Default Slot Count (max profiles per Gmail)</Label>
          <div className="flex items-center gap-3">
            <Input
              type="number"
              min={1}
              max={100}
              value={form.slotCount}
              onChange={e => onChange({ ...form, slotCount: Math.max(1, Math.min(100, Number(e.target.value))) })}
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">profiles per account</span>
          </div>
        </div>
      )}
    </div>
  );
}
