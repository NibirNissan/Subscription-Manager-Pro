import { useState } from "react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users, UserPlus, Trash2, Loader2, ShieldCheck, Pencil, X,
  CircleDollarSign, UserCog, Tag, ShoppingBag, Settings, CheckCircle2,
} from "lucide-react";
import { getAuthToken } from "@/lib/auth";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

async function apiFetch(path: string, options?: RequestInit) {
  const token = getAuthToken();
  const res = await fetch(`${getApiBase()}/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options?.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

interface Employee {
  id: string;
  username: string;
  displayName: string;
  permissions: string[];
  createdAt: string;
}

const PERMISSION_DEFS = [
  { key: "finance", label: "Finance Access", desc: "Revenue, Expenses & Profit charts", icon: CircleDollarSign, color: "emerald" },
  { key: "customers", label: "Customer Management", desc: "View, add, edit & delete customers", icon: Users, color: "blue" },
  { key: "pricing", label: "Pricing & Categories", desc: "Change package prices & categories", icon: Tag, color: "amber" },
  { key: "shop", label: "Shop Manager", desc: "Access credentials & shop settings", icon: ShoppingBag, color: "violet" },
  { key: "settings", label: "Settings Access", desc: "Branding & employee management", icon: Settings, color: "rose" },
] as const;

const colorMap: Record<string, string> = {
  emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  blue: "bg-blue-500/15 text-blue-400 border-blue-500/25",
  amber: "bg-amber-500/15 text-amber-400 border-amber-500/25",
  violet: "bg-violet-500/15 text-violet-400 border-violet-500/25",
  rose: "bg-rose-500/15 text-rose-400 border-rose-500/25",
};

function PermissionChecklist({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (perms: string[]) => void;
}) {
  function toggle(key: string) {
    onChange(selected.includes(key) ? selected.filter((p) => p !== key) : [...selected, key]);
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {PERMISSION_DEFS.map((p) => {
        const Icon = p.icon;
        const active = selected.includes(p.key);
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => toggle(p.key)}
            className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all duration-150 ${
              active
                ? "bg-indigo-500/15 border-indigo-500/40 ring-1 ring-indigo-500/30"
                : "bg-slate-800/40 border-slate-700/50 hover:border-slate-600"
            }`}
          >
            <div className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${active ? colorMap[p.color] : "bg-slate-700/50 text-slate-500"} border`}>
              <Icon size={13} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-semibold ${active ? "text-white" : "text-slate-400"}`}>{p.label}</p>
              <p className="text-[10px] text-slate-500 leading-snug mt-0.5">{p.desc}</p>
            </div>
            <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${active ? "bg-indigo-500 border-indigo-400" : "border-slate-600"}`}>
              {active && <CheckCircle2 size={12} className="text-white" />}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default function ManageEmployees() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [form, setForm] = useState({ username: "", password: "", displayName: "", permissions: [] as string[] });
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editSaving, setEditSaving] = useState(false);

  const { data: employees = [], isLoading } = useQuery<Employee[]>({
    queryKey: ["employees"],
    queryFn: () => apiFetch("/employees"),
  });

  const createMutation = useMutation({
    mutationFn: (data: { username: string; password: string; displayName: string; permissions: string[] }) =>
      apiFetch("/employees", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      setForm({ username: "", password: "", displayName: "", permissions: [] });
      toast({ title: "Employee added", description: "New employee account created." });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/employees/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "Employee removed" });
    },
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!form.username || !form.password || !form.displayName) {
      toast({ title: "All fields required", variant: "destructive" });
      return;
    }
    createMutation.mutate(form);
  }

  async function handleSavePermissions() {
    if (!editingEmp) return;
    setEditSaving(true);
    try {
      await apiFetch(`/employees/${editingEmp.id}/permissions`, {
        method: "PATCH",
        body: JSON.stringify({ permissions: editPerms }),
      });
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "Permissions updated", description: `${editingEmp.displayName}'s access has been saved.` });
      setEditingEmp(null);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setEditSaving(false);
    }
  }

  if (user && user.role !== "admin") return null;

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
            <Users size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Manage Employees</h1>
            <p className="text-slate-400 text-sm">Add accounts and control exactly what each employee can access</p>
          </div>
        </div>

        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-white text-base flex items-center gap-2">
              <UserPlus size={16} className="text-indigo-400" /> Add New Employee
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-slate-400 text-xs mb-1 block">Full Name</Label>
                  <Input value={form.displayName} onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))}
                    placeholder="Employee Name"
                    className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500" />
                </div>
                <div>
                  <Label className="text-slate-400 text-xs mb-1 block">Username</Label>
                  <Input value={form.username} onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                    placeholder="emp_username"
                    className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500" />
                </div>
                <div>
                  <Label className="text-slate-400 text-xs mb-1 block">Password</Label>
                  <Input type="password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="••••••••"
                    className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500" />
                </div>
              </div>

              <div>
                <Label className="text-slate-400 text-xs mb-2 block">Permissions <span className="text-slate-600">(select what this employee can access)</span></Label>
                <PermissionChecklist selected={form.permissions} onChange={(perms) => setForm((p) => ({ ...p, permissions: perms }))} />
              </div>

              <Button type="submit" disabled={createMutation.isPending} className="bg-indigo-600 hover:bg-indigo-500 text-white">
                {createMutation.isPending ? <Loader2 size={14} className="animate-spin mr-2" /> : <UserPlus size={14} className="mr-2" />}
                Add Employee
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-white text-base flex items-center gap-2">
              <Users size={16} className="text-slate-400" /> Current Employees ({employees.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 size={20} className="animate-spin text-indigo-400" />
              </div>
            ) : employees.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <Users size={32} className="mx-auto mb-2 opacity-30" />
                <p>No employees yet. Add your first one above.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {employees.map((emp) => (
                  <div key={emp.id} className="flex flex-col gap-2 p-3 rounded-xl bg-slate-800/40 border border-slate-700/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-700 flex items-center justify-center shrink-0">
                          <ShieldCheck size={15} className="text-indigo-400" />
                        </div>
                        <div>
                          <p className="text-white text-sm font-semibold">{emp.displayName}</p>
                          <p className="text-slate-500 text-xs">@{emp.username}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setEditingEmp(emp); setEditPerms([...(emp.permissions || [])]); }}
                          className="text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10 h-8 w-8 p-0"
                          title="Edit permissions"
                        >
                          <Pencil size={13} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteMutation.mutate(emp.id)}
                          disabled={deleteMutation.isPending}
                          className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-8 w-8 p-0"
                        >
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pl-12">
                      {emp.permissions && emp.permissions.length > 0 ? (
                        emp.permissions.map((perm) => {
                          const def = PERMISSION_DEFS.find((d) => d.key === perm);
                          if (!def) return null;
                          const Icon = def.icon;
                          return (
                            <Badge key={perm} variant="outline" className={`text-[10px] px-2 py-0.5 gap-1 border ${colorMap[def.color]}`}>
                              <Icon size={9} />
                              {def.label}
                            </Badge>
                          );
                        })
                      ) : (
                        <span className="text-[10px] text-slate-600 italic">No permissions assigned — view-only access</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editingEmp} onOpenChange={(v) => { if (!v) setEditingEmp(null); }}>
        <DialogContent className="max-w-lg" style={{ background: "#0f1629", border: "1px solid rgba(99,102,241,0.25)" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <UserCog size={16} className="text-indigo-400" />
              Edit Permissions — {editingEmp?.displayName}
            </DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-xs text-slate-400 mb-3">Toggle which sections this employee can access. Changes take effect on their next action.</p>
            <PermissionChecklist selected={editPerms} onChange={setEditPerms} />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditingEmp(null)}>
              <X size={14} className="mr-1" /> Cancel
            </Button>
            <Button onClick={handleSavePermissions} disabled={editSaving} className="bg-indigo-600 hover:bg-indigo-500 text-white">
              {editSaving ? <Loader2 size={14} className="animate-spin mr-1" /> : <CheckCircle2 size={14} className="mr-1" />}
              Save Permissions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
