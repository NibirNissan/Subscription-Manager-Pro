import { useState, useCallback } from "react";
import { Layout } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCategories,
  saveCategories,
  CATEGORIES_QUERY_KEY,
  ALL_FIELDS,
  DEFAULT_FIELDS,
  type Category,
  type CategoryType,
} from "@/hooks/use-categories";
import { Plus, Pencil, Trash2, GripVertical, Info, Users, Layers, Zap } from "lucide-react";

// dnd-kit imports
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface CategoryForm {
  name: string;
  type: CategoryType;
  slotCount: number;
  fields: string[];
}

const defaultForm = (type: CategoryType = "individual"): CategoryForm => ({
  name: "",
  type,
  slotCount: 5,
  fields: [...DEFAULT_FIELDS[type]],
});

const TYPE_OPTIONS: { type: CategoryType; label: string; desc: string; icon: any }[] = [
  { type: "individual", label: "Individual", desc: "One entry per customer", icon: Layers },
  { type: "shared", label: "Shared Account", desc: "Multiple profiles per Gmail", icon: Users },
  { type: "direct", label: "Direct Service", desc: "One-time or no expiry tracking", icon: Zap },
];

const TYPE_BADGE_STYLES: Record<CategoryType, string> = {
  shared: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
  individual: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  direct: "bg-amber-500/15 text-amber-400 border-amber-500/30",
};

// ── Sortable card ────────────────────────────────────────────────────────────

interface SortableCategoryCardProps {
  cat: Category;
  index: number;
  isSaving: boolean;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
}

function SortableCategoryCard({ cat, index, isSaving, onEdit, onDelete }: SortableCategoryCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: cat.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
    zIndex: isDragging ? 50 : undefined,
  };

  const typeOption = TYPE_OPTIONS.find(t => t.type === cat.type);
  const Icon = typeOption?.icon || Layers;

  return (
    <div ref={setNodeRef} style={style}>
      <Card className="border-slate-800 hover:border-slate-700 transition-colors">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            {/* Drag handle */}
            <button
              className="mt-1 shrink-0 cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-300 transition-colors touch-none"
              {...attributes}
              {...listeners}
              aria-label="Drag to reorder"
            >
              <GripVertical size={16} />
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="font-semibold text-foreground">{cat.name}</span>
                <Badge className={`text-xs gap-1 border ${TYPE_BADGE_STYLES[cat.type] || TYPE_BADGE_STYLES.individual}`}>
                  <Icon size={10} /> {typeOption?.label}
                  {cat.type === "shared" && ` · ${cat.slotCount} slots`}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1">
                {cat.fields.map(f => {
                  const fieldDef = ALL_FIELDS.find(af => af.key === f);
                  return fieldDef ? (
                    <span key={f} className="text-[10px] bg-slate-800 text-slate-400 border border-slate-700 rounded px-1.5 py-0.5">
                      {fieldDef.label}
                    </span>
                  ) : null;
                })}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost" size="icon"
                className="h-8 w-8 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10"
                onClick={() => onEdit(index)}
              >
                <Pencil size={15} />
              </Button>
              <Button
                variant="ghost" size="icon"
                className="h-8 w-8 text-slate-500 hover:text-red-400 hover:bg-red-500/10"
                onClick={() => onDelete(index)}
                disabled={isSaving}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Ghost card shown under cursor while dragging ─────────────────────────────

function DragGhostCard({ cat }: { cat: Category }) {
  const typeOption = TYPE_OPTIONS.find(t => t.type === cat.type);
  const Icon = typeOption?.icon || Layers;
  return (
    <Card className="border-indigo-500/50 bg-indigo-500/10 shadow-2xl shadow-indigo-500/20 rotate-1 scale-105">
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <GripVertical size={16} className="text-indigo-400" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">{cat.name}</span>
              <Badge className={`text-xs gap-1 border ${TYPE_BADGE_STYLES[cat.type] || TYPE_BADGE_STYLES.individual}`}>
                <Icon size={10} /> {typeOption?.label}
              </Badge>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function CategoryManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: categories = [], isLoading } = useCategories();
  const [isSaving, setIsSaving] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<CategoryForm>(defaultForm("individual"));

  const [editOpen, setEditOpen] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<CategoryForm>(defaultForm("individual"));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const persist = useCallback(async (updated: Omit<Category, "id" | "isShared">[], silent = false) => {
    setIsSaving(true);
    try {
      const saved = await saveCategories(updated);
      queryClient.setQueryData(CATEGORIES_QUERY_KEY, saved);
      queryClient.invalidateQueries({ queryKey: CATEGORIES_QUERY_KEY });
      return true;
    } catch (err: any) {
      if (!silent) toast({ title: "Save failed", description: err.message, variant: "destructive" });
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [queryClient, toast]);

  // ── Drag handlers ──────────────────────────────────────────────────────────

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(event.active.id as string);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = categories.findIndex(c => c.id === active.id);
    const newIndex = categories.findIndex(c => c.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(categories, oldIndex, newIndex);

    // Optimistic update
    queryClient.setQueryData(CATEGORIES_QUERY_KEY, reordered);

    // Persist silently with new order array
    const updated = reordered.map((c, i) => ({
      name: c.name,
      type: c.type,
      slotCount: c.slotCount,
      fields: c.fields,
      order: i,
    }));
    const ok = await persist(updated, true);
    if (!ok) {
      // Rollback optimistic update on failure
      queryClient.setQueryData(CATEGORIES_QUERY_KEY, categories);
      toast({ title: "Could not save order", variant: "destructive" });
    }
  };

  // ── CRUD handlers ──────────────────────────────────────────────────────────

  const handleAdd = async () => {
    if (!addForm.name.trim()) {
      toast({ title: "Name required", variant: "destructive" }); return;
    }
    if (categories.some(c => c.name.toLowerCase() === addForm.name.trim().toLowerCase())) {
      toast({ title: "A category with this name already exists", variant: "destructive" }); return;
    }
    const updated = [
      ...categories.map((c, i) => ({ name: c.name, type: c.type, slotCount: c.slotCount, fields: c.fields, order: i })),
      { name: addForm.name.trim(), type: addForm.type, slotCount: addForm.slotCount, fields: addForm.fields, order: categories.length },
    ];
    const ok = await persist(updated);
    if (ok) {
      setAddOpen(false);
      setAddForm(defaultForm("individual"));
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
        ? { name: editForm.name.trim(), type: editForm.type, slotCount: editForm.slotCount, fields: editForm.fields, order: c.order }
        : { name: c.name, type: c.type, slotCount: c.slotCount, fields: c.fields, order: c.order }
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
    if (!window.confirm(`Delete "${cat.name}"? Existing records for this category will remain but lose their tab.`)) return;
    const updated = categories
      .filter((_, i) => i !== index)
      .map((c, i) => ({ name: c.name, type: c.type, slotCount: c.slotCount, fields: c.fields, order: i }));
    const ok = await persist(updated);
    if (ok) toast({ title: `"${cat.name}" deleted` });
  };

  const openEdit = (index: number) => {
    const c = categories[index];
    setEditIndex(index);
    setEditForm({ name: c.name, type: c.type, slotCount: c.slotCount, fields: [...c.fields] });
    setEditOpen(true);
  };

  const activeDragCat = activeDragId ? categories.find(c => c.id === activeDragId) : null;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Category Manager</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Define product categories and which fields appear when adding a customer.
            </p>
          </div>
          <Button className="gap-2 w-full sm:w-auto" onClick={() => { setAddForm(defaultForm("individual")); setAddOpen(true); }}>
            <Plus size={16} /> Add Category
          </Button>
        </div>

        <Card className="border-indigo-500/20 bg-indigo-500/5">
          <CardContent className="p-4 flex gap-3">
            <Info size={16} className="text-indigo-400 mt-0.5 shrink-0" />
            <div className="text-sm text-indigo-200/80 space-y-1">
              <p>
                <strong className="text-indigo-300">Shared Account</strong> — profiles share one Gmail (Netflix, Prime). Set max slots.{" "}
                <strong className="text-indigo-300">Individual</strong> — each customer gets their own entry (VPN, Canva).{" "}
                <strong className="text-indigo-300">Direct Service</strong> — one-time service, no expiry tracking (Game Top-ups).{" "}
                <span className="opacity-70">Drag <GripVertical size={12} className="inline" /> to reorder.</span>
              </p>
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
              <p className="text-sm mt-1">Add categories to organise your Dashboard and control which fields appear per product.</p>
              <Button className="mt-4 gap-2" onClick={() => { setAddForm(defaultForm("individual")); setAddOpen(true); }}>
                <Plus size={16} /> Add Category
              </Button>
            </CardContent>
          </Card>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={categories.map(c => c.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-3">
                {categories.map((cat, index) => (
                  <SortableCategoryCard
                    key={cat.id}
                    cat={cat}
                    index={index}
                    isSaving={isSaving}
                    onEdit={openEdit}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={{ duration: 200, easing: "ease" }}>
              {activeDragCat ? <DragGhostCard cat={activeDragCat} /> : null}
            </DragOverlay>
          </DndContext>
        )}

        {/* Add dialog */}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Add Category</DialogTitle></DialogHeader>
            <CategoryFormUI form={addForm} onChange={setAddForm} />
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button className="flex-1" onClick={handleAdd} disabled={isSaving}>
                {isSaving ? "Saving…" : "Add Category"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit dialog */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Edit Category</DialogTitle></DialogHeader>
            <CategoryFormUI form={editForm} onChange={setEditForm} />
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

// ── Category form UI (shared between Add and Edit) ────────────────────────────

function CategoryFormUI({ form, onChange }: { form: CategoryForm; onChange: (f: CategoryForm) => void }) {
  const handleTypeChange = (type: CategoryType) => {
    onChange({ ...form, type, fields: [...DEFAULT_FIELDS[type]] });
  };

  const toggleField = (key: string) => {
    const has = form.fields.includes(key);
    onChange({ ...form, fields: has ? form.fields.filter(f => f !== key) : [...form.fields, key] });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label>Category Name</Label>
        <Input
          placeholder="e.g. Netflix, VPN, Game Top-up"
          value={form.name}
          onChange={e => onChange({ ...form, name: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <Label>Type</Label>
        <div className="grid grid-cols-3 gap-2">
          {TYPE_OPTIONS.map(({ type, label, desc, icon: Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => handleTypeChange(type)}
              className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-sm transition-colors ${
                form.type === type
                  ? "border-indigo-500 bg-indigo-500/15 text-indigo-300"
                  : "border-slate-700 text-muted-foreground hover:border-slate-600"
              }`}
            >
              <Icon size={16} />
              <span className="font-medium text-xs">{label}</span>
              <span className="text-[9px] leading-tight text-center opacity-70">{desc}</span>
            </button>
          ))}
        </div>
      </div>

      {form.type === "shared" && (
        <div className="space-y-2">
          <Label>Max Profiles per Gmail Account</Label>
          <div className="flex items-center gap-3">
            <Input
              type="number"
              min={1}
              max={100}
              value={form.slotCount}
              onChange={e => onChange({ ...form, slotCount: Math.max(1, Math.min(100, Number(e.target.value))) })}
              className="w-24"
            />
            <span className="text-sm text-muted-foreground">slots per account</span>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label>Input Fields</Label>
        <p className="text-xs text-muted-foreground">Choose which fields appear in the Add Customer form for this category.</p>
        <div className="space-y-2 rounded-lg border border-slate-800 p-3">
          {ALL_FIELDS.map(({ key, label }) => {
            const active = form.fields.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleField(key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm transition-colors ${
                  active
                    ? "bg-indigo-500/15 border border-indigo-500/30 text-indigo-200"
                    : "bg-slate-800/50 border border-transparent text-slate-400 hover:bg-slate-800"
                }`}
              >
                <span>{label}</span>
                <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${active ? "bg-indigo-500 border-indigo-400" : "border-slate-600"}`}>
                  {active && (
                    <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                      <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
