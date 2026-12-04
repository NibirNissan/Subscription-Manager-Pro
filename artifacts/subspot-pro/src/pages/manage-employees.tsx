import { LoadError } from "@/components/load-error";
import { useState } from "react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users, UserPlus, Trash2, Loader2, ShieldCheck, Pencil, X,
  CircleDollarSign, UserCog, Tag, ShoppingBag, Settings, CheckCircle2,
  History, Search, RefreshCcw, Eye, Smartphone, Monitor, Wifi, CalendarDays, Clock,
  LayoutDashboard, Wallet, LayoutGrid, Globe, Bot, KeyRound, MessageSquarePlus, Receipt,
} from "lucide-react";
import { getAuthToken } from "@/lib/auth";
import { EMPLOYEE_PERMISSIONS, type PermissionKey } from "@/lib/permissions";
import type { LucideIcon } from "lucide-react";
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
  isViewOnly: boolean;
  createdAt: string;
}

interface ActivityLog {
  _id: string;
  employeeName: string;
  role: string;
  action: string;
  details: string;
  ip: string;
  device: string;
  timestamp: string;
}

const PERMISSION_STYLE: Record<PermissionKey, { icon: LucideIcon; color: string }> = {
  subscriptions: { icon: LayoutDashboard, color: "blue" },
  finance: { icon: CircleDollarSign, color: "emerald" },
  customers: { icon: Users, color: "blue" },
  payments: { icon: Wallet, color: "emerald" },
  categories: { icon: LayoutGrid, color: "amber" },
  pricing: { icon: Tag, color: "amber" },
  shop: { icon: ShoppingBag, color: "violet" },
  saas: { icon: Globe, color: "violet" },
  whatsapp_bot: { icon: Bot, color: "emerald" },
  netflix_code: { icon: KeyRound, color: "rose" },
  settings: { icon: Settings, color: "rose" },
  feature_requests: { icon: MessageSquarePlus, color: "blue" },
  billing: { icon: Receipt, color: "amber" },
  trash: { icon: Trash2, color: "rose" },
};

const PERMISSION_DEFS = EMPLOYEE_PERMISSIONS.map((p) => ({ ...p, ...PERMISSION_STYLE[p.key] }));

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
  disabled,
}: {
  selected: string[];
  onChange: (perms: string[]) => void;
  disabled?: boolean;
}) {
  const { user } = useAuth();
  // Owner-only pages (Netflix Code, SaaS Network, Payments) exist only on the main account.
  const defs = PERMISSION_DEFS.filter((p) => !p.superOnly || Boolean((user as any)?.isSuperAdmin));
  const allKeys = defs.map((p) => p.key as string);
  const allOn = allKeys.every((k) => selected.includes(k));
  function toggle(key: string) {
    if (disabled) return;
    onChange(selected.includes(key) ? selected.filter((p) => p !== key) : [...selected, key]);
  }
  return (
    <div className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <p className="text-[11px] text-slate-500">{selected.filter((k) => allKeys.includes(k)).length} of {allKeys.length} pages selected</p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        className="h-7 text-xs text-indigo-300 hover:text-indigo-200"
        onClick={() => onChange(allOn ? [] : allKeys)}
      >
        {allOn ? "Clear all" : "Select all"}
      </Button>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {defs.map((p) => {
        const Icon = p.icon;
        const active = selected.includes(p.key);
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => toggle(p.key)}
            disabled={disabled}
            className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all duration-150 ${
              disabled
                ? "opacity-50 cursor-not-allowed bg-slate-800/20 border-slate-700/30"
                : active
                  ? "bg-indigo-500/15 border-indigo-500/40 ring-1 ring-indigo-500/30"
                  : "bg-slate-800/40 border-slate-700/50 hover:border-slate-600"
            }`}
          >
            <div className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${active && !disabled ? colorMap[p.color] : "bg-slate-700/50 text-slate-500"} border`}>
              <Icon size={13} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-semibold ${active && !disabled ? "text-white" : "text-slate-400"}`}>{p.label}</p>
              <p className="text-[10px] text-slate-500 leading-snug mt-0.5">{p.desc}</p>
            </div>
            <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${active && !disabled ? "bg-indigo-500 border-indigo-400" : "border-slate-600"}`}>
              {active && !disabled && <CheckCircle2 size={12} className="text-white" />}
            </div>
          </button>
        );
      })}
    </div>
    </div>
  );
}

function formatTimestamp(ts: string) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  const date = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  return { time, date, full: `${time} — ${date}` };
}

const ACTION_COLORS: Record<string, string> = {
  Login: "text-green-400 bg-green-500/10 border-green-500/20",
  "Added Customer": "text-blue-400 bg-blue-500/10 border-blue-500/20",
  "Deleted Customer": "text-red-400 bg-red-500/10 border-red-500/20",
  "Added Price Item": "text-amber-400 bg-amber-500/10 border-amber-500/20",
  "Edited Price Item": "text-amber-400 bg-amber-500/10 border-amber-500/20",
  "Deleted Price Item": "text-red-400 bg-red-500/10 border-red-500/20",
  "Added Shop Product": "text-violet-400 bg-violet-500/10 border-violet-500/20",
  "Edited Shop Product": "text-violet-400 bg-violet-500/10 border-violet-500/20",
  "Deleted Shop Product": "text-red-400 bg-red-500/10 border-red-500/20",
};

function getActionColor(action: string) {
  return ACTION_COLORS[action] || "text-slate-400 bg-slate-500/10 border-slate-500/20";
}

export default function ManageEmployees() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [form, setForm] = useState({ username: "", password: "", displayName: "", permissions: [] as string[], isViewOnly: false });
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editViewOnly, setEditViewOnly] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const [logSearch, setLogSearch] = useState("");
  const [logDate, setLogDate] = useState("");
  const [clearingLogs, setClearingLogs] = useState(false);

  const { data: employees = [], isLoading, error: employeesError, refetch: refetchEmployees } = useQuery<Employee[]>({
    queryKey: ["employees"],
    queryFn: () => apiFetch("/employees"),
  });

  const { data: activityLogs = [], isLoading: logsLoading, refetch: refetchLogs, error: logsError } = useQuery<ActivityLog[]>({
    queryKey: ["activity-logs", logSearch, logDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (logSearch.trim()) params.set("search", logSearch.trim());
      if (logDate) params.set("date", logDate);
      return apiFetch(`/activity-logs?${params.toString()}`);
    },
    refetchInterval: 30000,
  });

  const createMutation = useMutation({
    mutationFn: (data: { username: string; password: string; displayName: string; permissions: string[]; isViewOnly: boolean }) =>
      apiFetch("/employees", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      setForm({ username: "", password: "", displayName: "", permissions: [], isViewOnly: false });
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
        body: JSON.stringify({ permissions: editPerms, isViewOnly: editViewOnly }),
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

  async function handleDeleteLog(id: string) {
    try {
      await apiFetch(`/activity-logs/${id}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["activity-logs"] });
    } catch {
      toast({ title: "Failed to delete log", variant: "destructive" });
    }
  }

  async function handleClearLogs() {
    if (!window.confirm("Clear all activity logs? This cannot be undone.")) return;
    setClearingLogs(true);
    try {
      await apiFetch("/activity-logs/clear-all", { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["activity-logs"] });
      toast({ title: "All logs cleared" });
    } catch {
      toast({ title: "Failed to clear logs", variant: "destructive" });
    } finally {
      setClearingLogs(false);
    }
  }

  if (user && user.role !== "admin") return null;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-4 pb-10">
        <LoadError error={employeesError || logsError} what="employees" onRetry={() => { refetchEmployees(); refetchLogs(); }} />
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
            <Users size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Manage Employees</h1>
            <p className="text-slate-400 text-sm">Add accounts, control access, and review all activity</p>
          </div>
        </div>

        <Tabs defaultValue="team" className="w-full">
          <TabsList className="bg-slate-800/60 border border-slate-700/50 mb-4">
            <TabsTrigger value="team" className="gap-1.5 data-[state=active]:bg-indigo-600 data-[state=active]:text-white text-slate-400">
              <Users size={14} /> Team
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-1.5 data-[state=active]:bg-indigo-600 data-[state=active]:text-white text-slate-400">
              <History size={14} /> Activity History
            </TabsTrigger>
          </TabsList>

          {/* ── TEAM TAB ── */}
          <TabsContent value="team" className="space-y-5 mt-0">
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

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-700/50">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${form.isViewOnly ? "bg-sky-500/15 border-sky-500/30 text-sky-400" : "bg-slate-700/50 border-slate-600 text-slate-500"}`}>
                        <Eye size={14} />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">View Only Mode</p>
                        <p className="text-[10px] text-slate-500 leading-tight">Can see all pages but cannot add, edit, or delete anything</p>
                      </div>
                    </div>
                    <Switch
                      checked={form.isViewOnly}
                      onCheckedChange={(v) => setForm((p) => ({ ...p, isViewOnly: v }))}
                    />
                  </div>

                  {!form.isViewOnly && (
                    <div>
                      <Label className="text-slate-400 text-xs mb-2 block">Permissions <span className="text-slate-600">(select what this employee can access)</span></Label>
                      <PermissionChecklist selected={form.permissions} onChange={(perms) => setForm((p) => ({ ...p, permissions: perms }))} />
                    </div>
                  )}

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
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${emp.isViewOnly ? "bg-sky-500/15 border border-sky-500/25" : "bg-slate-700"}`}>
                              {emp.isViewOnly ? <Eye size={15} className="text-sky-400" /> : <ShieldCheck size={15} className="text-indigo-400" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-white text-sm font-semibold">{emp.displayName}</p>
                                {emp.isViewOnly && (
                                  <Badge className="text-[9px] px-1.5 py-0 bg-sky-500/15 text-sky-400 border-sky-500/25 border">View Only</Badge>
                                )}
                              </div>
                              <p className="text-slate-500 text-xs">@{emp.username}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => { setEditingEmp(emp); setEditPerms([...(emp.permissions || [])]); setEditViewOnly(emp.isViewOnly || false); }}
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
                          {emp.isViewOnly ? (
                            <span className="text-[10px] text-sky-500/70 italic flex items-center gap-1">
                              <Eye size={10} /> Can view all pages — write actions are disabled
                            </span>
                          ) : emp.permissions && emp.permissions.length > 0 ? (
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
                            <span className="text-[10px] text-slate-600 italic">No permissions assigned</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── ACTIVITY HISTORY TAB ── */}
          <TabsContent value="history" className="mt-0 space-y-4">
            <Card className="bg-slate-900/60 border-slate-800">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <Input
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Search by employee name…"
                      className="pl-8 bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
                    />
                  </div>
                  <div className="relative">
                    <CalendarDays size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                    <Input
                      type="date"
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="pl-8 bg-slate-800/50 border-slate-700 text-white w-full sm:w-44"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="border-slate-700 text-slate-300 gap-1.5 shrink-0" onClick={() => refetchLogs()}>
                      <RefreshCcw size={13} /> Refresh
                    </Button>
                    {activityLogs.length > 0 && (
                      <Button variant="outline" size="sm" className="border-red-800/40 text-red-400 hover:bg-red-500/10 gap-1.5 shrink-0" onClick={handleClearLogs} disabled={clearingLogs}>
                        {clearingLogs ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        Clear All
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {logsLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 size={22} className="animate-spin text-indigo-400" />
              </div>
            ) : activityLogs.length === 0 ? (
              <div className="text-center py-16 text-slate-500">
                <History size={36} className="mx-auto mb-3 opacity-25" />
                <p className="font-medium text-slate-400">No activity logged yet</p>
                <p className="text-sm mt-1">Actions taken by employees will appear here</p>
              </div>
            ) : (
              <div className="space-y-2">
                {activityLogs.map((log) => {
                  const { time, date } = formatTimestamp(log.timestamp);
                  const actionColor = getActionColor(log.action);
                  return (
                    <div key={log._id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800/60 hover:border-slate-700/60 group transition-colors">
                      <div className={`shrink-0 mt-0.5 px-2 py-0.5 rounded-lg border text-[10px] font-bold tracking-wide whitespace-nowrap ${actionColor}`}>
                        {log.action}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-white text-xs font-semibold">{log.employeeName}</span>
                          {log.details && (
                            <span className="text-slate-400 text-xs truncate max-w-[200px]">— {log.details}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-slate-500 text-[10px] flex items-center gap-1">
                            <Clock size={9} /> {time}
                          </span>
                          <span className="text-slate-600 text-[10px]">{date}</span>
                          {log.device && (
                            <span className="text-slate-500 text-[10px] flex items-center gap-1">
                              {log.device === "Mobile" ? <Smartphone size={9} /> : <Monitor size={9} />}
                              {log.device}
                            </span>
                          )}
                          {log.ip && (
                            <span className="text-slate-600 text-[10px] flex items-center gap-1">
                              <Wifi size={9} /> {log.ip}
                            </span>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteLog(log._id)}
                        className="h-6 w-6 p-0 text-slate-700 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      >
                        <X size={11} />
                      </Button>
                    </div>
                  );
                })}
                <p className="text-center text-slate-600 text-xs pt-2">Showing {activityLogs.length} log{activityLogs.length !== 1 ? "s" : ""}</p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!editingEmp} onOpenChange={(v) => { if (!v) setEditingEmp(null); }}>
        <DialogContent className="max-w-lg" style={{ background: "var(--color-slate-950)", border: "1px solid color-mix(in oklab, var(--color-indigo-500) 25%, transparent)" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <UserCog size={16} className="text-indigo-400" />
              Edit Access — {editingEmp?.displayName}
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-700/50">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${editViewOnly ? "bg-sky-500/15 border-sky-500/30 text-sky-400" : "bg-slate-700/50 border-slate-600 text-slate-500"}`}>
                  <Eye size={14} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">View Only Mode</p>
                  <p className="text-[10px] text-slate-500">Can see all pages but cannot add, edit, or delete</p>
                </div>
              </div>
              <Switch checked={editViewOnly} onCheckedChange={setEditViewOnly} />
            </div>

            <div>
              <p className="text-xs text-slate-400 mb-3">
                {editViewOnly
                  ? "View Only mode is active — specific permissions are not used."
                  : "Toggle which sections this employee can access."}
              </p>
              <PermissionChecklist selected={editPerms} onChange={setEditPerms} disabled={editViewOnly} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditingEmp(null)}>
              <X size={14} className="mr-1" /> Cancel
            </Button>
            <Button onClick={handleSavePermissions} disabled={editSaving} className="bg-indigo-600 hover:bg-indigo-500 text-white">
              {editSaving ? <Loader2 size={14} className="animate-spin mr-1" /> : <CheckCircle2 size={14} className="mr-1" />}
              Save Access
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
