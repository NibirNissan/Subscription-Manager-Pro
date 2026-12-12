import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { LoadError } from "@/components/load-error";
import { recordMatches, corePhone } from "@/lib/search";
import { customerPortalLink } from "@/lib/portal-link";
import { useGetDashboardSummary, useGetSubscriptions, useRenewSubscription, useDeleteSubscription, useAddExtraDays, useShiftSubscription, getGetSubscriptionsQueryKey, getGetDashboardSummaryQueryKey, getGetFinanceRecordsQueryKey, getGetCustomersQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useCurrency } from "@/contexts/currency-context";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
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
import { Plus, MessageCircle, AlertCircle, Ban, RefreshCw, Search, Pencil, ArrowRightLeft, Clock, Download, Bell, Link2, Check, Upload, ChevronDown, ChevronUp, CheckCheck, EyeOff, Lock, Copy, Trash2, Skull, FolderInput, Bot, ListOrdered, X, MoreHorizontal, ChevronRight, Minus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DeviceTypeBadge, deviceKind } from "@/components/device-type-badge";
import { FollowUpDropdown, FollowUpBadge, STATUS_CONFIG, patchFollowUpStatus, type FollowUpStatus } from "@/components/follow-up-dropdown";
import { ReminderNote } from "@/components/reminder-note";
import { SwapAccountPanel } from "@/components/swap-account-panel";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AddSubscriptionForm, GmailSuggestInput } from "@/components/add-subscription-form";
import { EditSubscriptionForm } from "@/components/edit-subscription-form";
import { EditAccountForm } from "@/components/edit-account-form";
import { useCategories } from "@/hooks/use-categories";
import { useState, useMemo, useEffect, useRef, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { getAuthToken } from "@/lib/auth";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { BulkActionBar } from "@/components/bulk-action-bar";
import { canEdit, canView } from "@/lib/permissions";

interface EditAccountState {
  product: string;
  gmail: string;
  accountPassword?: string;
}

function exportCSV(records: any[], filename: string) {
  if (!records.length) return;
  const headers = Object.keys(records[0]);
  const csv = [headers.join(","), ...records.map(r => headers.map(h => {
    const val = String(r[h] ?? "");
    return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
  }).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function IconAction({ label, className, onClick, children }: { label: string; className: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className={`h-8 w-8 ${className}`} onClick={onClick} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export default function Dashboard() {
  const { symbol, formatPrice } = useCurrency();
  const { user } = useAuth();
  const isTrial = (user as any)?.planStatus === "trial" && !(user as any)?.isSuperAdmin;
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: categories = [] } = useCategories();
  const { toast } = useToast();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<any | null>(null);
  const [editingAccount, setEditingAccount] = useState<EditAccountState | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("All");
  const [renewDialogSub, setRenewDialogSub] = useState<any | null>(null);
  const [renewPrice, setRenewPrice] = useState("");
  const [renewMonths, setRenewMonths] = useState("1");
  const [addDaysSub, setAddDaysSub] = useState<any | null>(null);
  const [extraDays, setExtraDays] = useState("");
  const [shiftSub, setShiftSub] = useState<any | null>(null);
  const [shiftGmail, setShiftGmail] = useState("");
  const [shiftProfile, setShiftProfile] = useState("");
  const [shiftMode, setShiftMode] = useState<"move" | "swap">("move");
  const [portalLinkCopied, setPortalLinkCopied] = useState(false);
  const [generalPage, setGeneralPage]           = useState(1);
  const [sharedPage, setSharedPage]             = useState(1);
  const [reminderCategoryTab, setReminderCategoryTab] = useState("All");
  // Today's Reminders filters: follow-up status and how long ago it expired.
  const [reminderStatusFilter, setReminderStatusFilter] = useState<"All" | FollowUpStatus>("All");
  const [reminderAgeFilter, setReminderAgeFilter] = useState<"any" | "soon" | "expired" | "7" | "30" | "90">("any");
  const [removeTarget, setRemoveTarget] = useState<any | null>(null);
  const [bulkSyncPending, setBulkSyncPending] = useState<{
    status: FollowUpStatus;
    ids: string[];
    customerName: string;
    count: number;
  } | null>(null);

  const [changeCategorySub, setChangeCategorySub] = useState<any | null>(null);
  const [changeCategoryProduct, setChangeCategoryProduct] = useState("");
  const [changeCategoryGmail, setChangeCategoryGmail] = useState("");
  const [changeCategoryProfile, setChangeCategoryProfile] = useState("");
  const [changeCategoryPending, setChangeCategoryPending] = useState(false);

  const GENERAL_PAGE_SIZE = 20;
  const SHARED_PAGE_SIZE  = 10;

  function getApiBase() {
    return import.meta.env.BASE_URL.replace(/\/$/, "");
  }

  const { data: summary } = useGetDashboardSummary({
    query: { queryKey: getGetDashboardSummaryQueryKey() }
  });

  const { data: subsData, isLoading: isLoadingAccounts, error: subsError, refetch: refetchSubs } = useGetSubscriptions({
    query: { queryKey: getGetSubscriptionsQueryKey() }
  });

  const renewMutation = useRenewSubscription();
  const deleteMutation = useDeleteSubscription();
  const addDaysMutation = useAddExtraDays();
  const shiftMutation = useShiftSubscription();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
  };

  const handleFollowUpStatusChange = (id: string, status: FollowUpStatus) => {
    // Update primary subscription in cache immediately
    queryClient.setQueryData(getGetSubscriptionsQueryKey(), (old: any) => {
      if (!old) return old;
      const updateSub = (sub: any) => sub.id === id ? { ...sub, followUpStatus: status } : sub;
      return {
        ...old,
        generalSubscriptions: (old.generalSubscriptions || []).map(updateSub),
        sharedAccounts: (old.sharedAccounts || []).map((acct: any) => ({
          ...acct,
          profiles: (acct.profiles || []).map(updateSub),
        })),
      };
    });

    // Find sibling subscriptions (same whatsappNumber, different id)
    const cached: any = queryClient.getQueryData(getGetSubscriptionsQueryKey());
    if (cached) {
      const allSubs: any[] = [
        ...(cached.generalSubscriptions || []),
        ...(cached.sharedAccounts || []).flatMap((a: any) => a.profiles || []),
      ];
      const changedSub = allSubs.find((s: any) => s.id === id);
      const phone = (changedSub?.whatsappNumber || "").trim();
      if (phone) {
        const siblings = allSubs.filter(
          (s: any) => s.id !== id && (s.whatsappNumber || "").trim() === phone
        );
        if (siblings.length > 0) {
          setBulkSyncPending({
            status,
            ids: siblings.map((s: any) => s.id),
            customerName: changedSub.customerName,
            count: siblings.length,
          });
        }
      }
    }
  };

  const handleConfirmBulkSync = async () => {
    if (!bulkSyncPending) return;
    const { status, ids } = bulkSyncPending;
    setBulkSyncPending(null);
    // Update all sibling subs in cache immediately
    queryClient.setQueryData(getGetSubscriptionsQueryKey(), (old: any) => {
      if (!old) return old;
      const idSet = new Set(ids);
      const updateSub = (sub: any) => idSet.has(sub.id) ? { ...sub, followUpStatus: status } : sub;
      return {
        ...old,
        generalSubscriptions: (old.generalSubscriptions || []).map(updateSub),
        sharedAccounts: (old.sharedAccounts || []).map((acct: any) => ({
          ...acct,
          profiles: (acct.profiles || []).map(updateSub),
        })),
      };
    });
    // Patch all in parallel
    const results = await Promise.allSettled(ids.map(id => patchFollowUpStatus(id, status)));
    const failed = results.filter(r => r.status === "rejected").length;
    if (failed > 0) {
      toast({ title: `${ids.length - failed} updated, ${failed} failed`, variant: "destructive" });
    } else {
      toast({ title: `Updated all ${ids.length} subscription(s) to "${status}"` });
    }
  };

  const handleNoteChange = (id: string, note: string) => {
    queryClient.setQueryData(getGetSubscriptionsQueryKey(), (old: any) => {
      if (!old) return old;
      const updateSub = (sub: any) => sub.id === id ? { ...sub, reminderNote: note } : sub;
      return {
        ...old,
        generalSubscriptions: (old.generalSubscriptions || []).map(updateSub),
        sharedAccounts: (old.sharedAccounts || []).map((acct: any) => ({
          ...acct,
          profiles: (acct.profiles || []).map(updateSub),
        })),
      };
    });
  };

  const handleRenewSubmit = async () => {
    if (!renewDialogSub) return;
    const price = parseFloat(renewPrice);
    if (isNaN(price) || price < 0) { toast({ title: "Invalid price", variant: "destructive" }); return; }
    try {
      await renewMutation.mutateAsync({ id: renewDialogSub.id, data: { price, durationMonths: parseInt(renewMonths) } });
      toast({ title: "Successfully renewed subscription" });
      invalidateAll();
      setRenewDialogSub(null);
    } catch (error: any) {
      toast({ title: "Failed to renew", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleAddDaysSubmit = async () => {
    if (!addDaysSub) return;
    const days = parseInt(extraDays);
    if (isNaN(days) || days <= 0) { toast({ title: "Enter a valid number of days", variant: "destructive" }); return; }
    try {
      await addDaysMutation.mutateAsync({ id: addDaysSub.id, data: { days } });
      toast({ title: `Added ${days} extra days` });
      invalidateAll();
      setAddDaysSub(null);
      setExtraDays("");
    } catch (error: any) {
      toast({ title: "Failed to add days", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleShiftSubmit = async () => {
    if (!shiftSub || !shiftGmail) { toast({ title: "Enter target Gmail", variant: "destructive" }); return; }
    try {
      await shiftMutation.mutateAsync({ id: shiftSub.id, data: { newGmail: shiftGmail, newProfileName: shiftProfile || undefined } });
      toast({ title: "Account shifted successfully" });
      invalidateAll();
      setShiftSub(null);
      setShiftGmail("");
      setShiftProfile("");
    } catch (error: any) {
      const msg = error?.data?.error || error?.response?.data?.error || error?.message || "Unknown error. Check console for details.";
      toast({ title: "Shift Failed", description: msg, variant: "destructive" });
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Cancel this subscription? The customer will remain in the Master List with a 'Cancelled' status.")) return;
    try {
      await deleteMutation.mutateAsync({ id });
      toast({ title: "Subscription cancelled", description: "Customer is still visible in the Master List." });
      invalidateAll();
    } catch (error: any) {
      toast({ title: "Failed to cancel", description: error?.data?.error, variant: "destructive" });
    }
  };

  const handleChangeCategorySubmit = async () => {
    if (!changeCategorySub || !changeCategoryProduct) {
      toast({ title: "Please select a target category", variant: "destructive" });
      return;
    }
    const targetCat = categories.find((c: any) => c.name === changeCategoryProduct);
    if (targetCat?.isShared && !changeCategoryGmail) {
      toast({ title: "Please select a Gmail account for this shared category", variant: "destructive" });
      return;
    }
    setChangeCategoryPending(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBase()}/api/subscriptions/${changeCategorySub.id}/change-category`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          newProduct: changeCategoryProduct,
          newGmail: changeCategoryGmail || undefined,
          newProfileName: changeCategoryProfile || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to change category");
      }
      toast({ title: "Category changed successfully" });
      invalidateAll();
      setChangeCategorySub(null);
    } catch (err: any) {
      toast({ title: "Change category failed", description: err.message, variant: "destructive" });
    } finally {
      setChangeCategoryPending(false);
    }
  };

  const getDaysLeftBadge = (days: number, isOneTime?: boolean) => {
    // whitespace-nowrap: "Expired 96d ago" must stay on one line and not run into the expiry date.
    if (isOneTime) return <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/30 font-mono text-xs">Active</Badge>;
    if (days <= 0) return <Badge variant="destructive" className="font-mono text-xs whitespace-nowrap bg-red-500/15 text-red-400 border-red-500/30">Expired {Math.abs(days)}d ago</Badge>;
    if (days <= 7) return <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono text-xs whitespace-nowrap">{days}d left</Badge>;
    return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono text-xs whitespace-nowrap">{days}d left</Badge>;
  };

  const formatWaNumber = (phone: string): string => {
    let clean = phone.replace(/\s+/g, "");
    if (clean.startsWith("+")) return clean.slice(1);
    const digits = clean.replace(/\D/g, "");
    if (digits.startsWith("01") && digits.length === 11) return "880" + digits.slice(1);
    if (digits.startsWith("880") && digits.length >= 13) {
      const inner = digits.slice(3);
      if (!inner.startsWith("1")) return inner;
    }
    if (digits.startsWith("880")) return digits;
    return digits;
  };

  const openWhatsApp = (phone: string, message: string) => {
    const number = formatWaNumber(phone);
    window.location.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  };

  const buildBengaliMsg = (sub: any): string => {
    const days = sub.daysLeft ?? 0;
    const daysLine = days <= 0
      ? "আপনার সাবস্ক্রিপশন শেষ।"
      : `আপনার সাবস্ক্রিপশন ${days} দিন বাকি আছে।`;
    return `আশা করি ভালো আছেন ❤\n${daysLine}\nআপনি যদি আবার রিনিউ করতে চান তাহলে আমাদেরকে বলে কনফার্ম করে রাখুন ✅\nBkash: 01887706971\nNagad: 01976816697\n(Send Money)`;
  };

  const handleWhatsApp = (sub: any) => {
    openWhatsApp(sub.whatsappNumber, buildBengaliMsg(sub));
  };

  // Every subscription of this number that is expired or ends within 7 days, so one message covers all accounts.
  const siblingsOf = (sub: any): any[] => {
    const key = formatWaNumber(sub.whatsappNumber || "");
    const list = allProfiles.filter((p: any) =>
      p.id !== sub.id && !p.isOneTime && p.whatsappNumber && formatWaNumber(p.whatsappNumber) === key &&
      (p.daysLeft ?? 99) <= 7 && (p.followUpStatus || "Pending") !== "Cancelled");
    return [sub, ...list].sort((a: any, b: any) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  };

  const handleReminderWhatsApp = (sub: any) => {
    openWhatsApp(sub.whatsappNumber, buildGroupMsg(siblingsOf(sub)));
  };

  // One message per WhatsApp number, covering every selected product of that customer.
  const buildGroupMsg = (subs: any[]): string => {
    if (subs.length === 1) return buildBengaliMsg(subs[0]);
    const lines = subs.map((s: any) => {
      const d = s.daysLeft ?? 0;
      const when = format(new Date(s.expiryDate), "dd/MM/yyyy");
      const acc = (s.gmail ? ` | মেইল: ${s.gmail}` : "") + (s.profileName ? ` | প্রোফাইল: ${s.profileName}` : "");
      return (d <= 0 ? `${s.product}: শেষ হয়ে গেছে (${when})` : `${s.product}: ${d} দিন বাকি (${when})`) + acc;
    });
    return `আশা করি ভালো আছেন ❤\nআপনার সাবস্ক্রিপশনগুলো:\n${lines.join("\n")}\nআপনি যদি আবার রিনিউ করতে চান তাহলে আমাদেরকে বলে কনফার্ম করে রাখুন ✅\nBkash: 01887706971\nNagad: 01976816697\n(Send Money)`;
  };

  type StepGroup = { key: string; name: string; phone: string; subs: any[] };
  const [stepper, setStepper] = useState<{ groups: StepGroup[]; index: number; done: Set<string> } | null>(null);

  const startOneByOne = () => {
    const picked = filteredSortedReminders.filter((r: any) => reminderSelection.isSelected(r.id) && r.whatsappNumber);
    const groups = new Map<string, StepGroup>();
    for (const sub of picked) {
      const key = formatWaNumber(sub.whatsappNumber);
      if (!groups.has(key)) groups.set(key, { key, name: sub.customerName, phone: sub.whatsappNumber, subs: [] });
      groups.get(key)!.subs.push(sub);
    }
    if (groups.size === 0) {
      toast({ title: "No WhatsApp number in the selection", variant: "destructive" });
      return;
    }
    // Add the customer's other accounts that are due soon, so nobody gets a second message for another account.
    for (const g of groups.values()) {
      const have = new Set(g.subs.map((s: any) => s.id));
      for (const x of siblingsOf(g.subs[0])) if (!have.has(x.id)) { g.subs.push(x); have.add(x.id); }
    }
    setStepper({ groups: [...groups.values()], index: 0, done: new Set() });
  };

  const stepOpen = async () => {
    if (!stepper) return;
    const g = stepper.groups[stepper.index];
    // A named window is reused, so one WhatsApp tab is opened instead of one per customer.
    window.open(`https://wa.me/${g.key}?text=${encodeURIComponent(buildGroupMsg(g.subs))}`, "subspot_wa");
    setStepper({ ...stepper, done: new Set(stepper.done).add(g.key) });
    const pending = g.subs.filter((s: any) => (s.followUpStatus || "Pending") === "Pending");
    if (pending.length) {
      try {
        await Promise.all(pending.map((s: any) => patchFollowUpStatus(s.id, "Messaged")));
        queryClient.setQueryData(getGetSubscriptionsQueryKey(), (old: any) => {
          if (!old) return old;
          const ids = new Set(pending.map((s: any) => s.id));
          const upd = (x: any) => (ids.has(x.id) ? { ...x, followUpStatus: "Messaged" } : x);
          return {
            ...old,
            generalSubscriptions: (old.generalSubscriptions || []).map(upd),
            sharedAccounts: (old.sharedAccounts || []).map((a: any) => ({ ...a, profiles: (a.profiles || []).map(upd) })),
          };
        });
      } catch {
        toast({ title: `Could not mark ${g.name} as Messaged`, variant: "destructive" });
      }
    }
  };

  const closeStepper = () => {
    setStepper(null);
    reminderSelection.clear();
    invalidateAll();
  };

  const sharedAccounts = (subsData as any)?.sharedAccounts || [];
  const generalSubs = (subsData as any)?.generalSubscriptions || [];

  const q = searchQuery.trim().toLowerCase();

  const matchesSub = (sub: any, accountGmail?: string): boolean => {
    if (!q) return true;
    try {
      return recordMatches(q, { name: sub.customerName, phone: sub.whatsappNumber, other: [accountGmail || sub.gmail, sub.profileName] });
    } catch {
      return false;
    }
  };

  const searchedSharedAccounts: any[] = q
    ? sharedAccounts
        .map((acc: any) => {
          try {
            const gmailMatch = (acc.gmail || "").toLowerCase().includes(q);
            const matchedProfiles = (acc.profiles || []).filter((p: any) => matchesSub(p, acc.gmail));
            if (!gmailMatch && matchedProfiles.length === 0) return null;
            return { ...acc, profiles: gmailMatch ? acc.profiles : matchedProfiles };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
    : sharedAccounts;

  const searchedGeneralSubs: any[] = q
    ? generalSubs.filter((s: any) => matchesSub(s))
    : generalSubs;

  const searchHasResults = !q || searchedSharedAccounts.length > 0 || searchedGeneralSubs.length > 0;

  const allProfiles = [...sharedAccounts.flatMap((a: any) => a.profiles || []), ...generalSubs];
  const searchedAllProfiles = [...searchedSharedAccounts.flatMap((a: any) => a.profiles || []), ...searchedGeneralSubs];

  const todayReminders = useMemo(() => {
    return allProfiles.filter((p: any) => !p.isOneTime && p.daysLeft <= 3);
  }, [allProfiles]);

  const HANDLED_STATUSES = new Set(["Messaged", "Will Renew"]);

  const reminderProducts = useMemo(() => {
    const seen = new Set<string>();
    const products: string[] = [];
    for (const r of todayReminders) {
      const prod = (r.product || "General") as string;
      if (!seen.has(prod)) { seen.add(prod); products.push(prod); }
    }
    return products;
  }, [todayReminders]);

  const matchesReminderFilters = (r: any) => {
    if (reminderStatusFilter !== "All" && (r.followUpStatus || "Pending") !== reminderStatusFilter) return false;
    const d = r.daysLeft ?? 0;
    if (reminderAgeFilter === "soon") return d > 0;
    if (reminderAgeFilter === "expired") return d <= 0;
    if (reminderAgeFilter !== "any") return d <= -Number(reminderAgeFilter);
    return true;
  };
  const filteredSortedReminders = useMemo(() => {
    const byProduct = reminderCategoryTab === "All"
      ? todayReminders
      : todayReminders.filter((r: any) => r.product === reminderCategoryTab);
    const base = byProduct.filter(matchesReminderFilters);
    return [...base].sort((a: any, b: any) => {
      const aHandled = HANDLED_STATUSES.has(a.followUpStatus || "Pending");
      const bHandled = HANDLED_STATUSES.has(b.followUpStatus || "Pending");
      if (aHandled && !bHandled) return 1;
      if (!aHandled && bHandled) return -1;
      return (a.daysLeft ?? 0) - (b.daysLeft ?? 0);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayReminders, reminderCategoryTab, reminderStatusFilter, reminderAgeFilter]);

  const reminderSelection = useBulkSelection(filteredSortedReminders.map((r: any) => r.id));
  // Changing a filter clears the ticks, so hidden rows are never acted on.
  useEffect(() => { reminderSelection.clear(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [reminderCategoryTab, reminderStatusFilter, reminderAgeFilter]);

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = { All: allProfiles.length };
    for (const p of allProfiles) {
      const prod = p.product || "General";
      counts[prod] = (counts[prod] || 0) + 1;
    }
    counts["Today's Reminders"] = todayReminders.length;
    return counts;
  }, [allProfiles, todayReminders]);

  const handleBulkReminderAction = async (action: "mark-messaged" | "hide" | "queue-bot" | "unqueue-bot" | "delete", onlyIds?: string[]) => {
    const ids = onlyIds ?? [...reminderSelection.selectedIds];
    try {
      const token = getAuthToken();
      const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/subscriptions/bulk-action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action, ids }),
      });
      if (!res.ok) throw new Error();
      const out = await res.json().catch(() => ({}));
      if (action === "queue-bot") {
        const n = out.affected ?? ids.length;
        toast({
          title: `${n} reminder(s) sent to the WhatsApp bot`,
          description: (out.skipped ? `${out.skipped} skipped (not Pending). ` : "") + (out.jobStatus === "running" ? "The bot is busy; picked ones go in its next run. " : "The bot on your PC starts sending now. ") + "Follow it on the WhatsApp Bot page.",
        });
      } else if (action === "unqueue-bot") {
        toast({ title: `${ids.length} reminder(s) removed from the bot queue` });
      } else if (action === "delete") {
        toast({ title: `${ids.length} subscription(s) removed`, description: "Their slot is free again. Name and number stay on the Customers page; Trash can bring them back." });
      } else {
        const label = action === "mark-messaged" ? "Marked as Messaged" : "Hidden";
        toast({ title: `${ids.length} reminder(s) ${label}` });
      }
      reminderSelection.clear();
      invalidateAll();
    } catch {
      toast({ title: "Bulk action failed", variant: "destructive" });
    }
  };

  const REMINDERS_TAB = "Today's Reminders";
  const remindersRef = useRef<HTMLDivElement>(null);

  const reminderStats = useMemo(() => {
    let expired = 0, handled = 0, pending = 0, botReady = 0;
    for (const r of todayReminders) {
      const st = r.followUpStatus || "Pending";
      if (r.daysLeft <= 0) expired++;
      if (HANDLED_STATUSES.has(st)) handled++;
      if (st === "Pending") {
        pending++;
        if (!r.botQueuedAt) botReady++;
      }
    }
    return { expired, soon: todayReminders.length - expired, handled, pending, botReady };
  }, [todayReminders]);

  // Opens Today's Reminders and scrolls to it. With forBot, it also ticks every
  // Pending customer not yet in the bot queue, so the bulk bar's "Send via Bot"
  // (which asks for confirmation) is one click away.
  const openReminders = (forBot: boolean) => {
    setActiveTab(REMINDERS_TAB);
    setReminderCategoryTab("All");
    if (forBot) {
      const ids = todayReminders
        .filter((r: any) => (r.followUpStatus || "Pending") === "Pending" && !r.botQueuedAt)
        .map((r: any) => r.id);
      reminderSelection.selectOnly(ids);
      toast({
        title: `${ids.length} customer(s) selected for the bot`,
        description: "Untick anyone you want to skip, then press \"Send via Bot\" in the bar at the bottom.",
      });
    }
    setTimeout(() => remindersRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const sharedCategoryNames = categories.filter(c => c.isShared).map(c => c.name);
  const generalCategoryNames = categories.filter(c => !c.isShared).map(c => c.name);

  // Portal PINs (main portal only) for the numbers found by a search, so the
  // PIN shows next to the login details and goes into "Copy login details".
  const showPortalPin = Boolean((user as any)?.isSuperAdmin || (user as any)?.sellerIsSuperAdmin);
  const [portalPins, setPortalPins] = useState<Record<string, string | null>>({});
  const fetchPortalPins = async (phones: string[], create = false): Promise<Record<string, string | null>> => {
    const list = [...new Set(phones.map(corePhone).filter(p => p.length >= 10))];
    if (!list.length) return {};
    const res = await fetch(`${getApiBase()}/api/portal-pins/lookup?phones=${encodeURIComponent(list.join(","))}${create ? "&create=1" : ""}`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    if (!res.ok) return {};
    const data = await res.json().catch(() => ({}));
    const pins = (data?.pins || {}) as Record<string, string | null>;
    setPortalPins(prev => ({ ...prev, ...pins }));
    return pins;
  };
  const searchedPhonesKey = q
    ? [...new Set(searchedAllProfiles.map((s: any) => corePhone(s.whatsappNumber || "")).filter((p: string) => p.length >= 10))].slice(0, 40).sort().join(",")
    : "";
  useEffect(() => {
    if (!showPortalPin || !searchedPhonesKey) return;
    const missing = searchedPhonesKey.split(",").filter(p => !(p in portalPins));
    if (!missing.length) return;
    const t = setTimeout(() => { fetchPortalPins(missing).catch(() => {}); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchedPhonesKey, showPortalPin]);

  // Reset pagination when tab or search changes
  useEffect(() => {
    setGeneralPage(1);
    setSharedPage(1);
    if (activeTab !== "Today's Reminders") setReminderCategoryTab("All");
  }, [activeTab, searchQuery]);
  // Products that have entries but no matching category (renamed/deleted category,
  // spelling difference). They get their own tab so the tab counts add up to "All".
  const categoryNameSet = new Set(categories.map(c => c.name));
  const uncategorizedProducts = Object.keys(tabCounts).filter(
    p => p !== "All" && p !== "Today's Reminders" && !categoryNameSet.has(p),
  );
  const isUncategorizedTab = uncategorizedProducts.includes(activeTab);
  // Category chips, biggest first. Categories with more than 5 users are shown;
  // the smaller ones go in a "More" menu so the row stays short.
  const MAIN_TAB_MIN_USERS = 6;
  const sortedProductTabs = [...categories.map(c => c.name), ...uncategorizedProducts]
    .sort((a, b) => (tabCounts[b] ?? 0) - (tabCounts[a] ?? 0));
  let mainTabs = sortedProductTabs.filter(t => (tabCounts[t] ?? 0) >= MAIN_TAB_MIN_USERS);
  if (mainTabs.length === 0) mainTabs = sortedProductTabs.slice(0, 3);
  const moreTabs = sortedProductTabs.filter(t => !mainTabs.includes(t));

  const renderCategoryChip = (tab: string) => {
    const count = tabCounts[tab] ?? 0;
    const active = activeTab === tab;
    return (
      <button
        key={tab}
        onClick={() => setActiveTab(tab)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
          active
            ? "bg-primary/15 border-primary/50 text-primary shadow-sm"
            : "bg-card/60 border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
        }`}
      >
        {tab}
        <span className={`inline-flex items-center justify-center text-[10px] font-semibold px-1.5 h-4 min-w-[18px] rounded-full ${active ? "bg-primary/25 text-primary" : "bg-muted/60 text-muted-foreground"}`}>
          {count}
        </span>
      </button>
    );
  };

  const filteredShared = activeTab === "All"
    ? searchedSharedAccounts
    : sharedCategoryNames.includes(activeTab) || isUncategorizedTab
      ? searchedSharedAccounts.filter((a: any) => a.product === activeTab)
      : [];

  const filteredGeneral = activeTab === "All"
    ? searchedGeneralSubs
    : generalCategoryNames.includes(activeTab) || isUncategorizedTab
      ? searchedGeneralSubs.filter((s: any) => (s.product || "General") === activeTab)
      : [];

  const showShared = activeTab === "All" || sharedCategoryNames.includes(activeTab) || (isUncategorizedTab && filteredShared.length > 0);
  const showGeneral = activeTab === "All" || generalCategoryNames.includes(activeTab) || (isUncategorizedTab && filteredGeneral.length > 0);
  const showReminders = activeTab === "Today's Reminders";

  // Copy only the customer's Portal PIN (or PIN + portal link). Makes a PIN
  // if the number has none yet. The PIN is never shown in the list.
  const handleCopyPortalPin = async (sub: any, withLink: boolean) => {
    const core = corePhone(sub.whatsappNumber || "");
    if (core.length < 10) { toast({ title: "No valid WhatsApp number for this customer", variant: "destructive" }); return; }
    let pin = portalPins[core] ?? null;
    if (!pin) {
      try { pin = (await fetchPortalPins([core], true))[core] ?? null; } catch { pin = null; }
    }
    if (!pin) { toast({ title: "Could not get a Portal PIN", description: "You may not have permission to create one.", variant: "destructive" }); return; }
    const text = withLink
      ? [`Client Portal 🌐: ${customerPortalLink(user)}`, `WhatsApp number 📱: ${sub.whatsappNumber}`, `Portal PIN 🔐: ${pin}`].join("\n")
      : pin;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: withLink ? "Portal link + PIN copied" : "Portal PIN copied" });
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  const handleCopyCredentials = async (sub: any) => {
    // Portal PIN for this number: cached from the search, otherwise fetched
    // (and created if the number has none yet).
    let portalPin: string | null = null;
    const core = corePhone(sub.whatsappNumber || "");
    if (showPortalPin && core.length >= 10) {
      portalPin = portalPins[core] ?? null;
      if (!portalPin) {
        try { portalPin = (await fetchPortalPins([core], true))[core] ?? null; } catch { portalPin = null; }
      }
    }
    const portalLines = [
      `Client Portal 🌐: ${customerPortalLink(user)}`,
      ...(portalPin ? [`Portal PIN 🔐: ${portalPin}`] : []),
    ];
    const productLower = (sub.product || "").toLowerCase();
    const renewalDate = sub.expiryDate ? format(new Date(sub.expiryDate), "dd MMM yyyy") : "N/A";
    let lines: string[] = [];

    if (productLower.includes("netflix")) {
      lines = [
        "🔥Netflix Premium Accounts🔥",
        `Email 📨: ${sub.gmail || "N/A"}`,
        `Password 🔑: ${sub.accountPassword || "N/A"}`,
        `Profile 📺: ${sub.profileName || "N/A"}`,
        `Renewal Date ⚠️: ${renewalDate}`,
        ...(sub.pin ? [`Profile PIN: ${sub.pin}`] : []),
        `"Thanks for trusting us – your satisfaction is our top priority!"🤍`,
        ...portalLines,
      ];
    } else if (productLower.includes("prime")) {
      lines = [
        "🔥Prime video🔥",
        `Email 📨: ${sub.gmail || "N/A"}`,
        `Password 🔑: ${sub.accountPassword || "N/A"}`,
        `Profile 📺: ${sub.profileName || "N/A"}`,
        `Renewal Date ⚠️: ${renewalDate}`,
        ...(sub.pin ? [`Profile PIN: ${sub.pin}`] : []),
        `"Thanks for trusting us – your satisfaction is our top priority!"🤍`,
        ...portalLines,
      ];
    } else {
      lines = [
        `🔥${sub.product}🔥`,
        `Email 📨: ${sub.gmail || "N/A"}`,
        `Password 🔑: ${sub.accountPassword || "N/A"}`,
        ...(sub.profileName ? [`Profile 📺: ${sub.profileName}`] : []),
        `Renewal Date ⚠️: ${renewalDate}`,
        ...(sub.pin ? [`Profile PIN: ${sub.pin}`] : []),
        `"Thanks for trusting us – your satisfaction is our top priority!"🤍`,
        ...portalLines,
      ];
    }

    navigator.clipboard.writeText(lines.join("\n")).then(() => {
      toast({ title: "Credentials copied to clipboard!" });
    }).catch(() => {
      toast({ title: "Copy failed — try again", variant: "destructive" });
    });
  };

  const handleExportProductCSV = (productName: string, subs: any[]) => {
    if (isTrial) {
      toast({
        title: "Premium Feature",
        description: "Exporting data is a Premium Feature. Please upgrade to a paid plan to download your subscription CSV.",
        variant: "destructive",
      });
      return;
    }
    if (!subs.length) return;
    const rows = subs.map((s: any) => ({
      Product: s.product,
      Customer: s.customerName,
      WhatsApp: s.whatsappNumber,
      Gmail: s.gmail || "",
      Profile: s.profileName || "",
      "Device Type": deviceKind(s),
      Device: s.deviceName || "",
      "Start Date": format(new Date(s.startDate), "yyyy-MM-dd"),
      "Expiry Date": format(new Date(s.expiryDate), "yyyy-MM-dd"),
      "Days Left": s.daysLeft,
      "Price (BDT)": s.price,
    }));
    exportCSV(rows, `${productName.replace(/\s+/g, "-").toLowerCase()}-${format(new Date(), "yyyy-MM-dd")}.csv`);
    toast({ title: `Exported ${productName} data` });
  };

  const deadKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const acc of sharedAccounts) {
      if (acc.isDead) set.add(`${(acc.product || "").trim().toLowerCase()}::${(acc.gmail || "").trim().toLowerCase()}`);
    }
    return set;
  }, [sharedAccounts]);

  if (!user) return null;

  const renderProfileRow = (sub: any, showProduct = false, isDead = false) => {
    const followStatus = (sub.followUpStatus || "Pending") as FollowUpStatus;
    const statusRowClass = STATUS_CONFIG[followStatus]?.rowClass || "";
    if (!isDead && showProduct && sub.gmail && sub.product) {
      isDead = deadKeySet.has(`${(sub.product || "").trim().toLowerCase()}::${(sub.gmail || "").trim().toLowerCase()}`);
    }
    const rowBg = isDead ? 'bg-red-950/20' : sub.daysLeft <= 0 && followStatus !== "Cancelled" ? 'bg-destructive/5' : '';
    const label = "text-[9px] uppercase tracking-wider text-muted-foreground font-semibold mb-0.5 whitespace-nowrap";
    // Mobile: two-column grid. sm and up: fixed-width columns that wrap as a whole.
    const col = (w: string) => `min-w-0 sm:shrink-0 ${w}`;
    const isAdmin = canEdit(user, "subscriptions");
    const canShift = sharedCategoryNames.includes(sub.product);
    return (
      <div key={sub.id} className={`px-3 sm:px-5 py-2.5 transition-colors hover:bg-muted/10 ${rowBg} ${isDead ? '' : statusRowClass}`}>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:flex sm:flex-wrap sm:items-start sm:gap-x-6 flex-1 min-w-0">
            <div className={col("col-span-2 sm:w-44")}>
              <p className={label}>Customer</p>
              <p className="font-semibold text-xs text-foreground truncate" title={sub.customerName}>{sub.customerName}</p>
              <p className="text-[11px] text-muted-foreground truncate" title={sub.whatsappNumber}>{sub.whatsappNumber}</p>
              {q && showPortalPin && portalPins[corePhone(sub.whatsappNumber || "")] && (
                <button
                  type="button"
                  className="mt-0.5 inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300 hover:bg-amber-500/20"
                  title="Portal PIN. Click to copy"
                  onClick={() => {
                    const pin = portalPins[corePhone(sub.whatsappNumber || "")] || "";
                    navigator.clipboard.writeText(pin).then(() => toast({ title: `Portal PIN ${pin} copied` }));
                  }}
                >
                  <Lock size={9} /> Portal PIN {portalPins[corePhone(sub.whatsappNumber || "")]} <Copy size={9} />
                </button>
              )}
              {(isDead || followStatus !== "Pending") && (
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  <FollowUpBadge status={followStatus} />
                  {isDead && <span className="text-red-400 text-[9px] whitespace-nowrap" title="This customer's account is dead and needs to be shifted">⚠️ Shift needed</span>}
                </div>
              )}
            </div>
            {showProduct && (
              <div className={col("sm:w-24")}>
                <p className={label}>Product</p>
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 max-w-full truncate" title={sub.product}>{sub.product}</Badge>
              </div>
            )}
            <div className={col("sm:w-40")}>
              <p className={label}>{sub.profileName ? 'Profile' : 'Device'}</p>
              {sub.profileName && <p className="text-xs font-medium truncate" title={sub.profileName}>{sub.profileName}</p>}
              <div className="flex items-center gap-1 min-w-0 mt-0.5">
                <DeviceTypeBadge sub={sub} />
                {sub.deviceName && <span className="text-[11px] text-muted-foreground truncate" title={sub.deviceName}>{sub.deviceName}</span>}
              </div>
            </div>
            {showProduct && sub.gmail && (
              <div className={col("col-span-2 sm:w-48")}>
                <div className="flex items-center gap-1">
                  <p className={label}>Account</p>
                  {isAdmin && (
                    <Button variant="ghost" size="icon" className="h-4 w-4 text-muted-foreground hover:text-primary -mt-0.5" onClick={() => setEditingAccount({ product: sub.product, gmail: sub.gmail, accountPassword: sub.accountPassword })} title="Edit account">
                      <Pencil size={9} />
                    </Button>
                  )}
                </div>
                <p className={`text-[11px] truncate ${isDead ? "text-red-400 line-through" : "text-muted-foreground"}`} title={isDead ? `Account dead: ${sub.gmail}` : sub.gmail}>{sub.gmail}</p>
                {isDead && <Badge className="bg-red-500/15 text-red-400 border-red-500/40 text-[9px] px-1 py-0 gap-0.5 mt-0.5"><Skull size={8} /> Dead</Badge>}
                {sub.accountPassword && <p className="text-[11px] font-mono text-foreground truncate" title={sub.accountPassword}>{sub.accountPassword}</p>}
              </div>
            )}
            <div className={col("sm:w-32")}>
              <p className={label}>Status</p>
              <div className="mt-0.5">{getDaysLeftBadge(sub.daysLeft, sub.isOneTime)}</div>
            </div>
            {sub.pin && (
              <div className={col("sm:w-16")}>
                <p className={label}>PIN</p>
                <p className="text-xs font-mono font-medium text-foreground truncate">{sub.pin}</p>
              </div>
            )}
            {!sub.isOneTime ? (
              <div className={col("sm:w-28")}>
                <p className={label}>Expiry</p>
                <p className="text-xs font-medium text-foreground whitespace-nowrap">{format(new Date(sub.expiryDate), "MMM d, yyyy")}</p>
                <p className="text-[11px] text-muted-foreground whitespace-nowrap">{formatPrice(sub.price)}</p>
              </div>
            ) : (
              <div className={col("sm:w-20")}>
                <p className={label}>Price</p>
                <p className="text-[11px] text-muted-foreground whitespace-nowrap">{formatPrice(sub.price)}</p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0 justify-end">
            <FollowUpDropdown
              subscriptionId={sub.id}
              currentStatus={followStatus}
              onStatusChange={handleFollowUpStatusChange}
            />
            {sub.whatsappNumber && (
              <IconAction label="Message on WhatsApp" className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10" onClick={() => handleWhatsApp(sub)}>
                <MessageCircle size={16} />
              </IconAction>
            )}
            {isAdmin && (
              <>
                <IconAction label="Copy login details" className="text-sky-400 hover:text-sky-300 hover:bg-sky-500/10" onClick={() => handleCopyCredentials(sub)}>
                  <Copy size={16} />
                </IconAction>
                {!sub.isOneTime && (
                  <IconAction label="Renew" className="text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10" onClick={() => { setRenewDialogSub(sub); setRenewPrice(""); setRenewMonths("1"); }}>
                    <RefreshCw size={16} />
                  </IconAction>
                )}
                <DropdownMenu modal={false}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/40" aria-label="More actions">
                          <MoreHorizontal size={16} />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>More actions</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end" className="w-52">
                    {showPortalPin && sub.whatsappNumber && (
                      <>
                        <DropdownMenuItem onClick={() => handleCopyPortalPin(sub, false)} className="gap-2">
                          <Lock size={14} className="text-amber-400" /> Copy Portal PIN
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleCopyPortalPin(sub, true)} className="gap-2">
                          <Link2 size={14} className="text-amber-400" /> Copy portal link + PIN
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </>
                    )}
                    <DropdownMenuItem onClick={() => setEditingSub(sub)} className="gap-2">
                      <Pencil size={14} className="text-blue-400" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setChangeCategorySub(sub); setChangeCategoryProduct(sub.product || ""); setChangeCategoryGmail(""); setChangeCategoryProfile(""); }} className="gap-2">
                      <FolderInput size={14} className="text-teal-400" /> Change category
                    </DropdownMenuItem>
                    {!sub.isOneTime && (
                      <DropdownMenuItem onClick={() => { setAddDaysSub(sub); setExtraDays(""); }} className="gap-2">
                        <Clock size={14} className="text-violet-400" /> Add extra days
                      </DropdownMenuItem>
                    )}
                    {canShift && (
                      <DropdownMenuItem onClick={() => { setShiftSub(sub); setShiftGmail(""); setShiftProfile(""); setShiftMode("move"); }} className="gap-2">
                        <ArrowRightLeft size={14} className="text-amber-400" /> Shift / swap account
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => handleDelete(sub.id)} className="gap-2 text-red-400 focus:text-red-300 focus:bg-red-500/10">
                      <Ban size={14} /> Cancel subscription
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Sticky top: title, actions and search stay visible while scrolling */}
        <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:pt-8 pb-3 sm:pb-4 bg-background/95 backdrop-blur-md border-b border-slate-800/60 space-y-3 sm:space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 sm:gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">Dashboard</h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base hidden sm:block">Overview of your subscriptions across all products.</p>
          </div>
          <div className="flex flex-row gap-2 w-full sm:w-auto">
            {user.role === "admin" && (
              <Button
                variant="outline"
                className="gap-1.5 sm:gap-2 border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-400/60 flex-1 sm:flex-none h-9 sm:h-10 px-2 sm:px-4 text-xs sm:text-sm"
                onClick={() => {
                  const portalUrl = customerPortalLink(user);
                  navigator.clipboard.writeText(portalUrl).then(() => {
                    setPortalLinkCopied(true);
                    toast({ title: "Portal link copied!", description: portalUrl });
                    setTimeout(() => setPortalLinkCopied(false), 2500);
                  });
                }}
              >
                {portalLinkCopied ? <Check size={16} className="text-emerald-400" /> : <Link2 size={16} />}
                {portalLinkCopied ? "Copied!" : <><span className="sm:hidden">Portal Link</span><span className="hidden sm:inline">Copy Portal Link</span></>}
              </Button>
            )}
            {canEdit(user, "subscriptions") && (
              <Button
                variant="outline"
                className="gap-1.5 sm:gap-2 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 hover:border-emerald-400/60 flex-1 sm:flex-none h-9 sm:h-10 px-2 sm:px-4 text-xs sm:text-sm"
                onClick={() => setLocation("/admin/import")}
              >
                <Upload size={16} /> Import<span className="hidden sm:inline"> CSV</span>
              </Button>
            )}
            {canEdit(user, "subscriptions") && (
              <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-1.5 sm:gap-2 shadow-md flex-1 sm:flex-none h-9 sm:h-10 px-2 sm:px-4 text-xs sm:text-sm">
                    <Plus size={16} /> Add<span className="hidden sm:inline"> Customer</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                  <DialogHeader><DialogTitle>Add New Customer</DialogTitle></DialogHeader>
                  <AddSubscriptionForm onSuccess={() => setIsAddOpen(false)} />
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>

        <div>
          <div className="relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors pointer-events-none" size={17} />
            <Input
              type="text"
              inputMode="search"
              placeholder="Search by name, phone number, or Gmail…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape" && searchQuery) { e.preventDefault(); setSearchQuery(""); } }}
              className="h-11 pl-10 pr-10 rounded-xl bg-slate-900/60 border-slate-700/70 text-[15px] placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:border-primary/60"
              aria-label="Search customers"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-slate-700/70 transition-colors"
                title="Clear search (Esc)"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
          {q && !searchHasResults && (
            <p className="text-xs text-slate-500 mt-1.5 pl-1">No results found for "<span className="text-slate-300">{searchQuery}</span>".</p>
          )}
          {q && searchHasResults && (
            <p className="text-xs text-emerald-500 mt-1.5 pl-1">
              {searchedAllProfiles.length} record{searchedAllProfiles.length !== 1 ? "s" : ""} found.
            </p>
          )}
        </div>
        </div>

        <LoadError error={subsError} what="customers" onRetry={() => refetchSubs()} />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <Card className="border-slate-800 bg-gradient-to-br from-slate-900/80 to-slate-800/40">
            <CardContent className="p-4 sm:p-6">
              <p className="text-xs sm:text-sm font-medium text-slate-400">Total Active</p>
              <h3 className="text-2xl sm:text-3xl font-bold mt-1 text-emerald-400">{summary?.totalActive ?? 0}</h3>
              <p className="text-[10px] text-slate-500 mt-1 leading-tight">Not expired yet</p>
            </CardContent>
          </Card>
          <Card role="button" tabIndex={0} title="Open Today's Reminders" onClick={() => openReminders(false)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openReminders(false); } }} className="border-slate-800 bg-gradient-to-br from-slate-900/80 to-slate-800/40 cursor-pointer transition-colors hover:border-amber-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40">
            <CardContent className="p-4 sm:p-6">
              <p className="text-xs sm:text-sm font-medium text-slate-400 flex items-center justify-between gap-1">Needs Renewal <ChevronRight size={14} className="text-slate-600" /></p>
              <div className="flex items-center gap-2 mt-1">
                <h3 className="text-2xl sm:text-3xl font-bold text-red-400">{summary?.totalExpired ?? 0}</h3>
                {(summary?.totalExpired ?? 0) > 0 && <AlertCircle className="text-red-400" size={18} />}
              </div>
              <p className="text-[10px] text-slate-500 mt-1 leading-tight">Expired, not renewed yet</p>
            </CardContent>
          </Card>
          <Card role="button" tabIndex={0} title="Open Today's Reminders" onClick={() => openReminders(false)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openReminders(false); } }} className="border-slate-800 bg-gradient-to-br from-slate-900/80 to-slate-800/40 cursor-pointer transition-colors hover:border-amber-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40">
            <CardContent className="p-4 sm:p-6">
              <p className="text-xs sm:text-sm font-medium text-slate-400 flex items-center justify-between gap-1">Expiring in 3 Days <ChevronRight size={14} className="text-slate-600" /></p>
              <h3 className="text-2xl sm:text-3xl font-bold mt-1 text-amber-400">{summary?.expiringIn3Days ?? 0}</h3>
              <p className="text-[10px] text-slate-500 mt-1 leading-tight">Still active, ends within 3 days</p>
            </CardContent>
          </Card>
          {canView(user, "finance") ? (
            <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-600/10 to-green-600/5 shadow-lg shadow-emerald-500/10">
              <CardContent className="p-4 sm:p-6">
                <p className="text-xs sm:text-sm font-medium text-emerald-300/80">Collected Revenue</p>
                <h3 className="text-[clamp(1.05rem,6vw,1.5rem)] sm:text-3xl font-bold mt-1 text-emerald-300 tabular-nums break-words">{formatPrice(summary?.collectedMonthlyRevenue ?? 0, 0)}</h3>
                <p className="text-[10px] text-emerald-400/50 mt-1 leading-tight">Paid this month</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-slate-800 bg-gradient-to-br from-slate-900/80 to-slate-800/40">
              <CardContent className="p-4 sm:p-6">
                <p className="text-xs sm:text-sm font-medium text-slate-400">Family Accounts</p>
                <h3 className="text-2xl sm:text-3xl font-bold mt-1 text-blue-400">{summary?.totalFamilyAccounts ?? 0}</h3>
              </CardContent>
            </Card>
          )}
        </div>

        {activeTab !== REMINDERS_TAB && todayReminders.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
                <Bell size={18} className="text-amber-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {reminderStats.pending > 0
                    ? `${reminderStats.pending} customer${reminderStats.pending === 1 ? "" : "s"} still need a reminder today`
                    : "Everyone due today has been messaged"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {reminderStats.expired + reminderStats.soon} due ({reminderStats.expired} expired + {reminderStats.soon} ending in 3 days) · {reminderStats.handled} messaged or will renew{reminderStats.expired + reminderStats.soon - reminderStats.handled - reminderStats.pending > 0 ? ` · ${reminderStats.expired + reminderStats.soon - reminderStats.handled - reminderStats.pending} other status` : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-col min-[420px]:flex-row gap-2 w-full sm:w-auto">
              <Button variant="outline" size="sm" className="gap-1.5 flex-1 sm:flex-none border-amber-500/40 text-amber-300 hover:bg-amber-500/10" onClick={() => openReminders(false)}>
                <Bell size={14} /> Open Today's Reminders
              </Button>
              {reminderStats.botReady > 0 && (
                <Button size="sm" className="gap-1.5 flex-1 sm:flex-none bg-violet-600 hover:bg-violet-700 text-white" onClick={() => openReminders(true)}>
                  <Bot size={14} /> Send via Bot ({reminderStats.botReady})
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => openReminders(false)}
            title="Everyone expired or ending within 3 days (all follow-up statuses)"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
              activeTab === REMINDERS_TAB
                ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
                : "bg-amber-500/[0.06] border-amber-500/30 text-amber-300/90 hover:bg-amber-500/15"
            }`}
          >
            <Bell size={14} />
            Today's Reminders
            {todayReminders.length > 0 && (
              <span className="inline-flex items-center justify-center text-[10px] font-bold px-1.5 h-4 min-w-[18px] rounded-full bg-red-500 text-white">{todayReminders.length}</span>
            )}
          </button>
          <span className="hidden sm:block h-6 w-px bg-border mx-1" aria-hidden />
          {["All", ...mainTabs].map(renderCategoryChip)}
          {moreTabs.length > 0 && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                    moreTabs.includes(activeTab)
                      ? "bg-primary/15 border-primary/50 text-primary"
                      : "border-dashed border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                  }`}
                >
                  {moreTabs.includes(activeTab) ? (
                    <>
                      {activeTab}
                      <span className="text-[10px] font-semibold px-1.5 rounded-full bg-primary/20">{tabCounts[activeTab] ?? 0}</span>
                    </>
                  ) : (
                    <>More <span className="text-[11px] text-muted-foreground">({moreTabs.length})</span></>
                  )}
                  <ChevronDown size={14} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 max-h-80 overflow-y-auto">
                <DropdownMenuLabel className="text-[11px] text-muted-foreground font-normal">Smaller categories</DropdownMenuLabel>
                {moreTabs.map(tab => (
                  <DropdownMenuItem key={tab} onClick={() => setActiveTab(tab)} className={`justify-between ${activeTab === tab ? "text-primary" : ""}`}>
                    <span className="truncate">{tab}</span>
                    <span className="text-xs font-mono text-muted-foreground">{tabCounts[tab] ?? 0}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div ref={remindersRef} className="scroll-mt-4" />

        {showReminders && (
          <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Bell size={18} className="text-amber-500" />
                Today's Reminders
                <Badge variant="outline" className="ml-1 font-mono">{todayReminders.length}</Badge>
              </h2>
              <p className="text-xs text-slate-500">Sorted by urgency — longest expired first · Messaged &amp; Will Renew pushed to bottom</p>
            </div>

            {/* Category sub-tabs (only shown when multiple products exist) */}
            {reminderProducts.length > 1 && (
              <div className="flex flex-wrap gap-1 pb-0.5">
                {["All", ...reminderProducts].map(prod => {
                  const count = prod === "All"
                    ? todayReminders.length
                    : todayReminders.filter((r: any) => r.product === prod).length;
                  const isActive = reminderCategoryTab === prod;
                  return (
                    <button
                      key={prod}
                      onClick={() => setReminderCategoryTab(prod)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 border ${
                        isActive
                          ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300"
                          : "bg-slate-800/60 border-slate-700/50 text-slate-400 hover:text-slate-200 hover:bg-slate-700/60"
                      }`}
                    >
                      {prod}
                      <span className={`text-[10px] font-mono px-1 rounded ${isActive ? "text-indigo-400" : "text-slate-500"}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Status / age filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mr-1">Filter</span>
              {(["All", "Pending", "Messaged", "Will Renew", "Cancelled"] as const).map(st => {
                const n = todayReminders.filter((r: any) => (reminderCategoryTab === "All" || r.product === reminderCategoryTab) && (st === "All" || (r.followUpStatus || "Pending") === st)).length;
                const active = reminderStatusFilter === st;
                return (
                  <button key={st} type="button" onClick={() => setReminderStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${active ? "bg-primary/20 border-primary/50 text-primary" : "bg-slate-800/60 border-slate-700/50 text-slate-400 hover:text-slate-200"}`}>
                    {st === "All" ? "Any status" : st} <span className="font-mono text-[10px] opacity-70">{n}</span>
                  </button>
                );
              })}
              <span className="w-px h-5 bg-slate-700 mx-1" />
              <select
                value={reminderAgeFilter}
                onChange={(e) => setReminderAgeFilter(e.target.value as any)}
                aria-label="Filter by expiry"
                className="h-7 rounded-full border border-slate-700/50 bg-slate-800/60 px-2.5 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="any">Any expiry</option>
                <option value="soon">Ending in 3 days</option>
                <option value="expired">Already expired</option>
                <option value="7">Expired 7+ days ago</option>
                <option value="30">Expired 30+ days ago</option>
                <option value="90">Expired 90+ days ago</option>
              </select>
              {(reminderStatusFilter !== "All" || reminderAgeFilter !== "any") && (
                <button type="button" onClick={() => { setReminderStatusFilter("All"); setReminderAgeFilter("any"); }} className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 px-1.5">
                  <X size={12} /> Clear
                </button>
              )}
            </div>

            {filteredSortedReminders.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  {reminderStatusFilter !== "All" || reminderAgeFilter !== "any"
                    ? "Nobody matches these filters."
                    : reminderCategoryTab !== "All"
                    ? `No reminders in "${reminderCategoryTab}".`
                    : "No reminders for today — all subscriptions are safe!"}
                </CardContent>
              </Card>
            ) : (
              <Card className="overflow-hidden border-slate-800">
                {/* Select-all toolbar */}
                <div className="px-4 sm:px-6 py-2.5 border-b border-border bg-muted/20 flex items-center gap-3">
                  <Checkbox
                    checked={reminderSelection.allSelected}
                    onCheckedChange={reminderSelection.toggleAll}
                    aria-label="Select all reminders"
                    {...(reminderSelection.someSelected ? { "data-state": "indeterminate" } : {})}
                  />
                  <span className="text-xs text-muted-foreground">
                    {reminderSelection.hasSelection
                      ? `${reminderSelection.count} of ${filteredSortedReminders.length} selected`
                      : `${filteredSortedReminders.length} reminder(s)`}
                  </span>
                </div>

                <div className="divide-y divide-border">
                  {filteredSortedReminders.map((sub: any) => {
                    const reminderStatus = (sub.followUpStatus || "Pending") as FollowUpStatus;
                    const isHandled = HANDLED_STATUSES.has(reminderStatus);
                    const isReminderSelected = reminderSelection.isSelected(sub.id);

                    // Row base background
                    let rowBg = sub.daysLeft <= 0 ? "bg-red-500/5" : "bg-amber-500/5";
                    if (isReminderSelected) rowBg = "bg-blue-900/20";
                    if (isHandled && !isReminderSelected) rowBg = "bg-slate-800/30";

                    const handledDim = isHandled && !isReminderSelected ? "opacity-60" : "";

                    // Left border accent
                    let leftBorder = "";
                    if (!isReminderSelected) {
                      if (isHandled && reminderStatus === "Messaged") leftBorder = "border-l-2 border-l-blue-500/40";
                      else if (isHandled && reminderStatus === "Will Renew") leftBorder = "border-l-2 border-l-emerald-500/40";
                      else if (sub.daysLeft <= 0) leftBorder = "border-l-2 border-l-red-500/60";
                    }

                    return (
                      <div key={`reminder-${sub.id}`} className={`px-4 sm:px-6 py-4 transition-all ${rowBg} ${leftBorder}`}>
                        <div className={`flex flex-col lg:flex-row justify-between gap-4 ${handledDim}`}>
                          <div className="flex flex-wrap items-start gap-x-8 gap-y-3 flex-1 min-w-0">
                            {/* Customer */}
                            <div className="flex items-start gap-3 min-w-0 w-full sm:w-56 shrink-0">
                              <Checkbox
                                checked={isReminderSelected}
                                onCheckedChange={() => reminderSelection.toggle(sub.id)}
                                aria-label={`Select ${sub.customerName}`}
                                className="mt-1 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Customer</p>
                                <div className="flex items-center gap-1.5">
                                  <p className="font-semibold text-sm text-foreground truncate" title={sub.customerName}>{sub.customerName}</p>
                                  <ReminderNote
                                    subscriptionId={sub.id}
                                    initialNote={sub.reminderNote || ""}
                                    onNoteChange={handleNoteChange}
                                  />
                                </div>
                                <p className="text-xs text-muted-foreground truncate">{sub.whatsappNumber}</p>
                                {sub.reminderNote && (
                                  <p className="text-[11px] text-yellow-400/80 truncate mt-0.5 max-w-[160px]" title={sub.reminderNote}>
                                    "{sub.reminderNote}"
                                  </p>
                                )}
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <FollowUpBadge status={reminderStatus} />
                                  {sub.botQueuedAt && reminderStatus === "Pending" && (
                                    <Badge variant="outline" className="gap-1 text-[10px] bg-violet-500/10 text-violet-300 border-violet-500/30" title={`Queued ${format(new Date(sub.botQueuedAt), "MMM d, h:mm a")}`}>
                                      <Bot size={10} /> In bot queue
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Product */}
                            <div className="min-w-0 w-28 shrink-0">
                              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Product</p>
                              <Badge variant="secondary" className="text-xs">{sub.product}</Badge>
                            </div>

                            {/* Expiry Status */}
                            <div className="min-w-0 w-28 shrink-0">
                              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Expiry Status</p>
                              {getDaysLeftBadge(sub.daysLeft)}
                            </div>

                            {/* Expiry Date */}
                            <div className="min-w-0 w-32 shrink-0">
                              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Expiry Date</p>
                              <p className="text-sm font-medium text-foreground whitespace-nowrap">{format(new Date(sub.expiryDate), "MMM d, yyyy")}</p>
                            </div>

                            {/* Device */}
                            <div className="min-w-0 w-28 shrink-0">
                              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">Device</p>
                              <div className="flex items-center gap-1 min-w-0">
                                <DeviceTypeBadge sub={sub} />
                                {sub.deviceName && <span className="text-xs text-muted-foreground truncate" title={sub.deviceName}>{sub.deviceName}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                            <FollowUpDropdown
                              subscriptionId={sub.id}
                              currentStatus={reminderStatus}
                              onStatusChange={handleFollowUpStatusChange}
                            />
                            {sub.whatsappNumber && (
                              <Button
                                size="sm"
                                className="gap-2 bg-emerald-600/80 hover:bg-emerald-600 text-white border-emerald-500/30"
                                onClick={() => handleReminderWhatsApp(sub)}
                              >
                                <MessageCircle size={14} /> Send Reminder
                              </Button>
                            )}
                            {canEdit(user, "subscriptions") && (
                              <Button variant="outline" size="sm" className="gap-1" onClick={() => { setRenewDialogSub(sub); setRenewPrice(""); setRenewMonths("1"); }}>
                                <RefreshCw size={14} /> Renew
                              </Button>
                            )}
                            {canEdit(user, "subscriptions") && (
                              <IconAction label="Remove from account" className="text-red-400 hover:text-red-300 hover:bg-red-500/10" onClick={() => setRemoveTarget(sub)}>
                                <Trash2 size={15} />
                              </IconAction>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {reminderSelection.hasSelection && (
              <BulkActionBar
                count={reminderSelection.count}
                onClear={reminderSelection.clear}
                actions={[
                  {
                    label: "Send via Bot",
                    icon: <Bot size={14} />,
                    className: "text-violet-300 hover:text-violet-200 hover:bg-violet-500/10",
                    onClick: () => handleBulkReminderAction("queue-bot"),
                    confirm: {
                      title: `Send ${reminderSelection.count} reminder(s) with the WhatsApp bot?`,
                      description: "The bot on your PC starts right away: one message per customer, 30-90 seconds apart, skipping anyone whose chat shows payment, and marks them Messaged. Follow it on the WhatsApp Bot page. Automated sending can get the WhatsApp number banned.",
                      confirmLabel: "Send now",
                      confirmClassName: "bg-violet-600 hover:bg-violet-700 text-white",
                    },
                  },
                  {
                    label: "Open one by one",
                    icon: <ListOrdered size={14} />,
                    className: "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10",
                    onClick: startOneByOne,
                  },
                  {
                    label: "Mark as Messaged",
                    icon: <CheckCheck size={14} />,
                    className: "text-blue-400 hover:text-blue-300 hover:bg-blue-500/10",
                    onClick: () => handleBulkReminderAction("mark-messaged"),
                  },
                  {
                    label: "Remove from bot queue",
                    icon: <X size={14} />,
                    className: "text-slate-400 hover:text-slate-200 hover:bg-slate-700",
                    onClick: () => handleBulkReminderAction("unqueue-bot"),
                  },
                  {
                    label: "Hide",
                    icon: <EyeOff size={14} />,
                    className: "text-slate-400 hover:text-slate-200 hover:bg-slate-700",
                    onClick: () => handleBulkReminderAction("hide"),
                  },
                  ...(canEdit(user, "subscriptions") ? [{
                    label: "Remove",
                    icon: <Trash2 size={14} />,
                    className: "text-red-400 hover:text-red-300 hover:bg-red-500/10",
                    onClick: () => handleBulkReminderAction("delete"),
                    confirm: {
                      title: `Remove ${reminderSelection.count} subscription(s)?`,
                      description: "They leave Today's Reminders and their account slot is freed. Their name and number stay on the Customers page for offer messages later, and you can bring them back from Trash.",
                      confirmLabel: "Remove",
                    },
                  }] : []),
                ]}
              />
            )}

            <AlertDialog open={!!removeTarget} onOpenChange={(o) => { if (!o) setRemoveTarget(null); }}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove {removeTarget?.customerName || "this customer"}'s {removeTarget?.product || ""} subscription?</AlertDialogTitle>
                  <AlertDialogDescription>
                    It leaves Today's Reminders and frees the slot{removeTarget?.gmail ? ` on ${removeTarget.gmail}` : ""}. The name and number stay on the Customers page, and Trash can bring it back.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep</AlertDialogCancel>
                  <AlertDialogAction className="bg-red-600 hover:bg-red-700 text-white" onClick={() => { const id = removeTarget?.id; setRemoveTarget(null); if (id) handleBulkReminderAction("delete", [id]); }}>Remove</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Dialog open={!!stepper} onOpenChange={(o) => { if (!o) closeStepper(); }}>
              <DialogContent className="sm:max-w-md">
                {stepper && (() => {
                  const g = stepper.groups[stepper.index];
                  const isLast = stepper.index === stepper.groups.length - 1;
                  const opened = stepper.done.has(g.key);
                  return (
                    <>
                      <DialogHeader>
                        <DialogTitle>Reminder {stepper.index + 1} of {stepper.groups.length}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3">
                        <div>
                          <p className="font-semibold text-foreground">{g.name}</p>
                          <p className="text-xs text-muted-foreground">{g.phone} · {g.subs.map((s: any) => s.product).join(", ")}</p>
                        </div>
                        <pre className="whitespace-pre-wrap text-xs bg-muted/40 rounded-md p-3 font-sans max-h-48 overflow-y-auto">{buildGroupMsg(g.subs)}</pre>
                        <p className="text-[11px] text-muted-foreground">WhatsApp opens with this message filled in. Press send there, then come back for the next one. It is marked Messaged when you open it.</p>
                        <div className="flex gap-2 justify-between">
                          <Button variant="outline" size="sm" disabled={stepper.index === 0} onClick={() => setStepper({ ...stepper, index: stepper.index - 1 })}>Back</Button>
                          <div className="flex gap-2">
                            <Button size="sm" className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={stepOpen}>
                              <MessageCircle size={14} /> {opened ? "Open again" : "Open WhatsApp"}
                            </Button>
                            {isLast ? (
                              <Button size="sm" variant="secondary" onClick={closeStepper}>Done</Button>
                            ) : (
                              <Button size="sm" variant="secondary" onClick={() => setStepper({ ...stepper, index: stepper.index + 1 })}>Next</Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </DialogContent>
            </Dialog>
          </div>
        )}

        {showShared && filteredShared.length > 0 && (
          <div className="space-y-4">
            {activeTab === "All" && <h2 className="text-base sm:text-lg font-bold text-foreground">Shared Accounts</h2>}
            {activeTab !== "All" && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-foreground">{activeTab} Accounts</h2>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 w-full sm:w-auto"
                  title={isTrial ? "Upgrade to export CSV" : undefined}
                  onClick={() => {
                    const allProfilesForProduct = filteredShared.flatMap((a: any) => a.profiles);
                    handleExportProductCSV(activeTab, allProfilesForProduct);
                  }}
                >
                  {isTrial ? <Lock size={13} className="text-amber-400" /> : <Download size={14} />}
                  Export {activeTab} CSV
                </Button>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:gap-4">
              {filteredShared.slice(0, sharedPage * SHARED_PAGE_SIZE).map((account: any) => {
                const isFull = account.usedSlots >= account.totalSlots;
                const isDead = account.isDead;
                const slotBorderClass = isDead ? "border-red-600/70 ring-1 ring-red-600/30" : isFull ? "border-red-500/60" : "border-indigo-500/50";
                return (
                  <Card key={`${account.product}-${account.gmail}`} className={`overflow-hidden flex flex-col transition-all ${slotBorderClass}`}>
                    <CardHeader className={`border-b border-border py-2.5 px-3 sm:px-5 ${isDead ? "bg-red-950/30" : "bg-muted/30"}`}>
                      <div className="flex justify-between items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 shrink-0">{account.product}</Badge>
                            <CardTitle className={`text-xs font-bold truncate ${isDead ? "text-red-400 line-through" : "text-foreground"}`} title={isDead ? `⚠️ Dead Account — ${account.gmail}` : account.gmail}>
                              {account.gmail}
                            </CardTitle>
                            {isDead && <Badge className="bg-red-500/20 text-red-400 border-red-500/50 text-[9px] px-1.5 py-0 gap-1 shrink-0"><Skull size={9} /> Dead</Badge>}
                          </div>
                          {account.profiles?.[0]?.accountPassword && (
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              Password: <span className="font-mono font-medium text-foreground">{account.profiles[0].accountPassword}</span>
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 ml-1 shrink-0">
                          {canEdit(user, "subscriptions") && (
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-primary hover:bg-primary/10" onClick={() => setEditingAccount({ product: account.product, gmail: account.gmail, accountPassword: account.profiles?.[0]?.accountPassword })} title="Edit Account Credentials">
                              <Pencil size={12} />
                            </Button>
                          )}
                          <Badge
                            className={`font-mono text-[10px] px-1.5 py-0 border ${
                              isFull
                                ? "bg-red-500/15 text-red-400 border-red-500/40"
                                : "bg-indigo-500/15 text-indigo-400 border-indigo-500/40"
                            }`}
                          >
                            {account.usedSlots}/{account.totalSlots} {isFull ? "Full" : "Available"}
                          </Badge>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0 flex-1">
                      {account.profiles.length === 0 ? (
                        <div className="py-4 text-center text-xs text-muted-foreground">No profiles yet.</div>
                      ) : (
                        <div
                          className="divide-y divide-border overflow-y-auto scrollbar-dark"
                          style={{ maxHeight: account.profiles.length > 4 ? "260px" : undefined }}
                        >
                          {account.profiles.map((sub: any) => renderProfileRow(sub, false, isDead))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            {filteredShared.length > sharedPage * SHARED_PAGE_SIZE && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10"
                  onClick={() => setSharedPage(p => p + 1)}
                >
                  <ChevronDown size={14} />
                  Load More ({filteredShared.length - sharedPage * SHARED_PAGE_SIZE} remaining)
                </Button>
              </div>
            )}
          </div>
        )}

        {showGeneral && filteredGeneral.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                {activeTab === "All" ? "Individual Subscriptions" : `${activeTab}`}
                <span className="text-xs font-normal text-muted-foreground">
                  ({Math.min(generalPage * GENERAL_PAGE_SIZE, filteredGeneral.length)} of {filteredGeneral.length})
                </span>
              </h2>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 w-full sm:w-auto"
                title={isTrial ? "Upgrade to export CSV" : undefined}
                onClick={() => handleExportProductCSV(activeTab === "All" ? "Individual" : activeTab, filteredGeneral)}
              >
                {isTrial ? <Lock size={13} className="text-amber-400" /> : <Download size={14} />}
                Export CSV
              </Button>
            </div>
            <Card className="overflow-hidden">
              <div className="divide-y divide-border">
                {filteredGeneral.slice(0, generalPage * GENERAL_PAGE_SIZE).map((sub: any) => renderProfileRow(sub, true))}
              </div>
              {filteredGeneral.length > generalPage * GENERAL_PAGE_SIZE && (
                <div className="px-4 py-3 border-t border-border bg-muted/10 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Showing {generalPage * GENERAL_PAGE_SIZE} of {filteredGeneral.length} subscriptions
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10 shrink-0"
                    onClick={() => setGeneralPage(p => p + 1)}
                  >
                    <ChevronDown size={13} />
                    Load {Math.min(GENERAL_PAGE_SIZE, filteredGeneral.length - generalPage * GENERAL_PAGE_SIZE)} more
                  </Button>
                </div>
              )}
            </Card>
          </div>
        )}

        {!isLoadingAccounts && sharedAccounts.length === 0 && generalSubs.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <p>No subscriptions found.</p>
              <Button variant="link" onClick={() => setIsAddOpen(true)} className="mt-2 text-primary">Add your first subscription</Button>
            </CardContent>
          </Card>
        )}

        {!isLoadingAccounts && q && !searchHasResults && (sharedAccounts.length > 0 || generalSubs.length > 0) && (
          <Card className="border-slate-800">
            <CardContent className="p-12 text-center">
              <Search size={32} className="mx-auto text-slate-600 mb-3" />
              <p className="text-slate-300 font-medium">No results for "{searchQuery}"</p>
              <p className="text-slate-500 text-sm mt-1">Try searching by a different name, phone number, or Gmail address.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={!!editingSub} onOpenChange={(open) => { if (!open) setEditingSub(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit Subscription</DialogTitle></DialogHeader>
          {editingSub && <EditSubscriptionForm subscription={editingSub} onSuccess={() => setEditingSub(null)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingAccount} onOpenChange={(open) => { if (!open) setEditingAccount(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Edit Account Credentials</DialogTitle></DialogHeader>
          {editingAccount && (
            <EditAccountForm
              product={editingAccount.product}
              gmail={editingAccount.gmail}
              accountPassword={editingAccount.accountPassword}
              onSuccess={() => setEditingAccount(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!renewDialogSub} onOpenChange={(open) => { if (!open) setRenewDialogSub(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Renew Subscription</DialogTitle></DialogHeader>
          {renewDialogSub && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Renewing for <span className="font-semibold text-foreground">{renewDialogSub.customerName}</span>
                {renewDialogSub.daysLeft > 0 ? (
                  <span className="block mt-1">Currently has <span className="font-semibold text-emerald-600">{renewDialogSub.daysLeft} days</span> remaining — new time will be added on top.</span>
                ) : (
                  <span className="block mt-1">Expired <span className="font-semibold text-destructive">{Math.abs(renewDialogSub.daysLeft)} days ago</span> — renewal starts from original expiry date.</span>
                )}
              </p>
              <div className="space-y-2">
                <Label>Duration</Label>
                <RenewMonthsPicker
                  value={Number(renewMonths) || 1}
                  onChange={(m) => {
                    // Keep the total in step with the months when it still matches the suggested price.
                    const last = Number(renewDialogSub.price) || 0;
                    const per = last > 0 ? Math.round(last / Math.max(1, Number(renewDialogSub.durationMonths) || 1)) : 0;
                    const oldSuggested = per * (Number(renewMonths) || 1);
                    if (per > 0 && (renewPrice === "" || Number(renewPrice) === oldSuggested)) setRenewPrice(String(per * m));
                    setRenewMonths(String(m));
                  }}
                />
              </div>
              {(() => {
                const months = Number(renewMonths) || 1;
                const base = new Date(renewDialogSub.expiryDate);
                const newExpiry = new Date(base);
                newExpiry.setDate(newExpiry.getDate() + months * 30);
                const lastPrice = Number(renewDialogSub.price) || 0;
                const perMonth = lastPrice > 0 ? Math.round(lastPrice / Math.max(1, Number(renewDialogSub.durationMonths) || 1)) : 0;
                const suggested = perMonth * months;
                const entered = parseFloat(renewPrice);
                return (
                  <>
                    <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Adds</span>
                        <span className="font-semibold text-foreground">{months * 30} days</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-muted-foreground">New expiry</span>
                        <span className="font-semibold text-foreground">{isNaN(newExpiry.getTime()) ? "—" : format(newExpiry, "dd MMM yyyy")}</span>
                      </div>
                      {!isNaN(entered) && entered > 0 && (
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-muted-foreground">Total</span>
                          <span className="font-semibold text-primary">{symbol}{entered.toFixed(0)}{months > 1 && <span className="text-xs font-normal text-muted-foreground"> · {symbol}{Math.round(entered / months)}/month</span>}</span>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="renew-price">Total Price ({symbol})</Label>
                        {suggested > 0 && String(suggested) !== renewPrice && (
                          <button type="button" onClick={() => setRenewPrice(String(suggested))} className="text-xs font-medium text-primary hover:underline">
                            Use {symbol}{suggested} ({symbol}{perMonth} × {months})
                          </button>
                        )}
                      </div>
                      <Input id="renew-price" type="number" inputMode="decimal" step="0.01" placeholder="Enter total price" value={renewPrice} onChange={(e) => setRenewPrice(e.target.value)} />
                    </div>
                  </>
                );
              })()}
              <Button onClick={handleRenewSubmit} className="w-full" disabled={renewMutation.isPending || !renewPrice}>
                {renewMutation.isPending ? "Renewing..." : "Confirm Renewal"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!addDaysSub} onOpenChange={(open) => { if (!open) setAddDaysSub(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Add Extra Days</DialogTitle></DialogHeader>
          {addDaysSub && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Adding free extra time for <span className="font-semibold text-foreground">{addDaysSub.customerName}</span>
                <span className="block mt-1">Current status: {addDaysSub.daysLeft > 0 ? `${addDaysSub.daysLeft} days left` : `Expired ${Math.abs(addDaysSub.daysLeft)} days ago`}</span>
              </p>
              <div className="space-y-2">
                <Label>Extra Days</Label>
                <Input type="number" placeholder="e.g. 3" value={extraDays} onChange={(e) => setExtraDays(e.target.value)} />
              </div>
              <Button onClick={handleAddDaysSubmit} className="w-full" disabled={addDaysMutation.isPending || !extraDays}>
                {addDaysMutation.isPending ? "Adding..." : "Add Extra Days"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Bulk Status Sync Confirmation */}
      <Dialog open={!!bulkSyncPending} onOpenChange={(open) => { if (!open) setBulkSyncPending(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Update All Subscriptions?</DialogTitle>
          </DialogHeader>
          {bulkSyncPending && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{bulkSyncPending.customerName}</span> has{" "}
                <span className="font-semibold text-foreground">{bulkSyncPending.count}</span> other active subscription{bulkSyncPending.count !== 1 ? "s" : ""}.
                Do you want to mark{" "}
                {bulkSyncPending.count !== 1 ? "all of them" : "it"} as{" "}
                <span className={`font-semibold ${STATUS_CONFIG[bulkSyncPending.status]?.menuClass}`}>
                  "{bulkSyncPending.status}"
                </span>{" "}
                too?
              </p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setBulkSyncPending(null)}>
                  Just This One
                </Button>
                <Button className="flex-1" onClick={handleConfirmBulkSync}>
                  Update All ({bulkSyncPending.count + 1})
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!changeCategorySub} onOpenChange={(open) => { if (!open) setChangeCategorySub(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Change Category</DialogTitle></DialogHeader>
          {changeCategorySub && (() => {
            const targetCat = categories.find((c: any) => c.name === changeCategoryProduct);
            const isTargetShared = targetCat?.isShared ?? false;
            return (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Moving <span className="font-semibold text-foreground">{changeCategorySub.customerName}</span> from <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">{changeCategorySub.product}</span> to a new category.
                </p>
                <div className="space-y-2">
                  <Label>Target Category</Label>
                  <Select value={changeCategoryProduct} onValueChange={(val) => { setChangeCategoryProduct(val); setChangeCategoryGmail(""); setChangeCategoryProfile(""); }}>
                    <SelectTrigger><SelectValue placeholder="Select category…" /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c: any) => (
                        <SelectItem key={c.name} value={c.name}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {isTargetShared && (
                  <>
                    <div className="space-y-2">
                      <Label className="flex items-center gap-1.5">
                        Gmail / Shared Account
                        <span className="text-indigo-400 text-xs font-normal">↓ available slots only</span>
                      </Label>
                      <GmailSuggestInput
                        value={changeCategoryGmail}
                        onChange={setChangeCategoryGmail}
                        product={changeCategoryProduct}
                        onSelect={(email, _pw, _tv) => setChangeCategoryGmail(email)}
                        placeholder="Select or type a Gmail…"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Profile Name <span className="text-muted-foreground text-xs font-normal">(optional)</span></Label>
                      <Input placeholder="e.g. Profile 1" value={changeCategoryProfile} onChange={(e) => setChangeCategoryProfile(e.target.value)} />
                    </div>
                  </>
                )}
                <Button
                  onClick={handleChangeCategorySubmit}
                  className="w-full"
                  disabled={changeCategoryPending || !changeCategoryProduct || (isTargetShared && !changeCategoryGmail)}
                >
                  {changeCategoryPending ? "Changing…" : "Change Category"}
                </Button>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={!!shiftSub} onOpenChange={(open) => { if (!open) setShiftSub(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Shift or Swap Account</DialogTitle></DialogHeader>
          {shiftSub && (
            <div className="inline-flex w-full rounded-lg border border-border p-0.5 text-xs font-medium">
              {([["move", "Move to free slot"], ["swap", "Swap with a customer"]] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setShiftMode(k)}
                  className={`flex-1 rounded-md px-2 py-1.5 transition-colors ${shiftMode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {shiftSub && shiftMode === "swap" && (
            <SwapAccountPanel
              key={`${shiftSub.id}-${shiftGmail}`}
              sub={shiftSub}
              sharedAccounts={sharedAccounts}
              initialGmail={shiftGmail}
              onDone={() => { invalidateAll(); setShiftSub(null); setShiftGmail(""); setShiftProfile(""); }}
            />
          )}
          {shiftSub && shiftMode === "move" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Moving <span className="font-semibold text-foreground">{shiftSub.customerName}</span> ({shiftSub.daysLeft > 0 ? `${shiftSub.daysLeft} days left` : 'expired'}) to a new Gmail account.
              </p>
              <div className="space-y-2">
                <Label>Current Gmail</Label>
                <Input value={shiftSub.gmail} disabled className="bg-muted" />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  New Gmail Account
                  <span className="text-indigo-400 text-xs font-normal">↓ available slots only</span>
                </Label>
                <GmailSuggestInput
                  value={shiftGmail}
                  onChange={setShiftGmail}
                  product={shiftSub.product}
                  onSelect={(email, _password) => setShiftGmail(email)}
                  placeholder="Select or type a Gmail…"
                />
              </div>
              <div className="space-y-2">
                <Label>New Profile Name (optional)</Label>
                <Input placeholder="e.g. Profile 3" value={shiftProfile} onChange={(e) => setShiftProfile(e.target.value)} />
              </div>
              {(() => {
                const t = sharedAccounts.find((a: any) => a.product === shiftSub.product && (a.gmail || "").trim().toLowerCase() === shiftGmail.trim().toLowerCase());
                if (!t || t.usedSlots < t.totalSlots) return null;
                return (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-2">
                    <p>This account is full ({t.usedSlots}/{t.totalSlots}). Swap {shiftSub.customerName} with someone on it instead.</p>
                    <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => setShiftMode("swap")}>
                      <ArrowRightLeft size={13} /> Swap with a customer there
                    </Button>
                  </div>
                );
              })()}
              <Button onClick={handleShiftSubmit} className="w-full" disabled={shiftMutation.isPending || !shiftGmail}>
                {shiftMutation.isPending ? "Shifting..." : "Shift Account"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

const QUICK_MONTHS = [1, 2, 3, 6, 12];

function RenewMonthsPicker({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const set = (m: number) => onChange(Math.min(24, Math.max(1, m)));
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Months">
        {QUICK_MONTHS.map((m) => {
          const active = value === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => set(m)}
              className={`rounded-lg border px-1 py-2 text-center transition-colors ${active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-background hover:border-primary/50 hover:bg-primary/5"}`}
            >
              <span className="block text-base font-bold leading-none">{m}</span>
              <span className={`block text-[10px] mt-1 ${active ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{m === 1 ? "month" : m === 12 ? "1 year" : "months"}</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2 py-1.5">
        <span className="text-xs text-muted-foreground pl-1">Other</span>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => set(value - 1)} disabled={value <= 1} aria-label="One month less">
            <Minus className="w-4 h-4" />
          </Button>
          <span className="min-w-[88px] text-center text-sm font-semibold tabular-nums">{value} {value === 1 ? "month" : "months"}</span>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => set(value + 1)} disabled={value >= 24} aria-label="One month more">
            <Plus className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
