import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useCurrency } from "@/contexts/currency-context";
import { useCreateSubscription, useGetSubscriptions, getGetSubscriptionsQueryKey, getGetDashboardSummaryQueryKey, getGetCustomersQueryKey, getGetFinanceRecordsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useCategories } from "@/hooks/use-categories";
import { getAuthToken } from "@/lib/auth";
import { useState, useEffect, useRef, useCallback } from "react";
import { CheckCircle2, AlertCircle, Tv, Monitor } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

interface InventorySuggestion {
  id: string;
  loginEmail: string;
  password: string;
  totalSlots: number;
  usedSlots: number;
  availableSlots: number;
  tvCount: number;
  mobilePcCount: number;
  status: "Available" | "Full";
}

export function GmailSuggestInput({
  value,
  onChange,
  product,
  onSelect,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  product: string;
  onSelect: (email: string, password: string, tvCount: number) => void;
  placeholder?: string;
}) {
  const [suggestions, setSuggestions] = useState<InventorySuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchSuggestions = useCallback(async (q: string) => {
    if (!product) return;
    setLoading(true);
    try {
      const token = getAuthToken();
      const params = new URLSearchParams({ product, ...(q ? { q } : {}) });
      const res = await fetch(`${getApiBase()}/api/inventory/suggest?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data);
        setOpen(data.length > 0);
      }
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, [product]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(value);
    }, 200);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [value, fetchSuggestions]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} className="relative">
      <Input
        placeholder={placeholder || "family@gmail.com"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => { if (suggestions.length > 0) setOpen(true); else fetchSuggestions(value); }}
        autoComplete="off"
      />
      {open && suggestions.length > 0 && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto">
          {loading && (
            <div className="px-3 py-2 text-xs text-slate-500">Searching inventory…</div>
          )}
          {suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(s.loginEmail);
                onSelect(s.loginEmail, s.password, s.tvCount ?? 0);
                setOpen(false);
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-slate-800 transition-colors text-left border-b border-slate-800 last:border-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-mono text-white truncate">{s.loginEmail}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  {s.password && (
                    <p className="text-xs text-slate-500 font-mono">{"•".repeat(Math.min(s.password.length, 10))}</p>
                  )}
                  {(s.tvCount ?? 0) > 0 && (
                    <span className={`flex items-center gap-0.5 text-[10px] font-medium ${(s.tvCount ?? 0) >= 2 ? "text-amber-400" : "text-slate-400"}`}>
                      <Tv size={9} /> {s.tvCount} TV{(s.tvCount ?? 0) !== 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-slate-400">{s.usedSlots}/{s.totalSlots}</span>
                {s.status === "Available" ? (
                  <span className="flex items-center gap-0.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-md px-1.5 py-0.5">
                    <CheckCircle2 size={10} /> {s.availableSlots} free
                  </span>
                ) : (
                  <span className="flex items-center gap-0.5 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-md px-1.5 py-0.5">
                    <AlertCircle size={10} /> Full
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const formSchema = z.object({
  product: z.string().min(1, "Product is required"),
  gmail: z.string().optional(),
  profileName: z.string().optional(),
  deviceName: z.string().optional(),
  deviceType: z.enum(["TV", "TV+All", "Mobile/PC"]).default("Mobile/PC"),
  accountPassword: z.string().optional(),
  pin: z.string().optional(),
  customerName: z.string().min(1, "Customer name is required"),
  whatsappNumber: z.string().optional(),
  customerEmail: z.string().email("Invalid email").or(z.literal("")).optional(),
  startDate: z.string().optional(),
  price: z.coerce.number().min(0, "Price must be a positive number"),
  durationMonths: z.coerce.number().min(1).max(12),
});

type FormValues = z.infer<typeof formSchema>;

interface AddSubscriptionFormProps {
  onSuccess?: () => void;
}

function hasField(fields: string[], key: string) {
  return fields.includes(key);
}

export function AddSubscriptionForm({ onSuccess }: AddSubscriptionFormProps) {
  const { symbol } = useCurrency();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: subsData } = useGetSubscriptions();
  const { data: categories = [] } = useCategories();
  const createMutation = useCreateSubscription();

  const [selectedAccountTvCount, setSelectedAccountTvCount] = useState(0);
  const [tvWarningOpen, setTvWarningOpen] = useState(false);
  const [pendingSubmitData, setPendingSubmitData] = useState<FormValues | null>(null);

  const firstCategory = categories[0]?.name || "";

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      product: firstCategory,
      gmail: "",
      profileName: "",
      deviceName: "",
      deviceType: "Mobile/PC",
      accountPassword: "",
      pin: "",
      customerName: "",
      whatsappNumber: "",
      customerEmail: "",
      startDate: format(new Date(), "yyyy-MM-dd"),
      price: 0,
      durationMonths: 1,
    },
  });

  const selectedProduct = form.watch("product");
  const selectedCategory = categories.find(c => c.name === selectedProduct);
  const fields = selectedCategory?.fields ?? ["phone", "email", "password", "deviceName", "expiryDate"];
  const isShared = selectedCategory?.type === "shared";
  const isDirect = selectedCategory?.type === "direct";
  const maxSlots = selectedCategory?.slotCount ?? 1;

  const showPhone = hasField(fields, "phone");
  const showEmail = hasField(fields, "email");
  const showPassword = hasField(fields, "password");
  const showProfileName = hasField(fields, "profileName");
  const showPin = hasField(fields, "pin");
  const showDevice = hasField(fields, "deviceName");
  const showExpiry = hasField(fields, "expiryDate");

  const doSubmit = async (data: FormValues) => {
    try {
      await createMutation.mutateAsync({
        data: {
          product: data.product,
          gmail: data.gmail || "",
          profileName: data.profileName || "",
          deviceName: data.deviceName || "",
          deviceType: data.deviceType || "Mobile/PC",
          accountPassword: data.accountPassword || "",
          pin: data.pin || "",
          customerName: data.customerName,
          whatsappNumber: data.whatsappNumber || "",
          customerEmail: data.customerEmail || "",
          startDate: data.startDate || new Date().toISOString().split("T")[0],
          price: data.price,
          durationMonths: data.durationMonths,
        }
      });
      toast({ title: "Success", description: "Customer added successfully." });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
      form.reset({ ...form.formState.defaultValues, product: data.product, startDate: format(new Date(), "yyyy-MM-dd") });
      setSelectedAccountTvCount(0);
      onSuccess?.();
    } catch (error: any) {
      toast({ title: "Error", description: error?.data?.error || "Failed to add customer.", variant: "destructive" });
    }
  };

  const onSubmit = async (data: FormValues) => {
    if (showPhone && !data.whatsappNumber?.trim()) {
      form.setError("whatsappNumber", { type: "manual", message: "WhatsApp number is required" });
      return;
    }
    if (showExpiry && !data.startDate?.trim()) {
      form.setError("startDate", { type: "manual", message: "Start date is required" });
      return;
    }
    if (isShared) {
      if (!data.gmail?.trim()) {
        form.setError("gmail", { type: "manual", message: "Gmail is required for shared account products" });
        return;
      }
      if (subsData) {
        const account = (subsData as any).sharedAccounts?.find(
          (a: any) => a.gmail.toLowerCase() === data.gmail!.toLowerCase() && a.product === data.product
        );
        if (account && account.usedSlots >= maxSlots) {
          form.setError("gmail", { type: "manual", message: `This Gmail already has ${maxSlots} profiles (max for ${data.product})` });
          return;
        }
      }
    }

    // Smart TV validation: warn if this account already has 2+ TVs
    if ((data.deviceType === "TV" || data.deviceType === "TV+All") && isShared && selectedAccountTvCount >= 2) {
      setPendingSubmitData(data);
      setTvWarningOpen(true);
      return;
    }

    await doSubmit(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">

        {/* Category/Product Selector */}
        <FormField
          control={form.control}
          name="product"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Category / Product</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder={categories.length === 0 ? "No categories yet — add some first" : "Select product"} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {categories.length === 0 && (
                    <SelectItem value="_none" disabled>No categories configured</SelectItem>
                  )}
                  {categories.map(cat => (
                    <SelectItem key={cat.id} value={cat.name}>
                      {cat.name}
                      {cat.type === "shared" ? ` (Shared · ${cat.slotCount} slots)` : cat.type === "direct" ? " (Direct)" : " (Individual)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Customer Name */}
        <FormField
          control={form.control}
          name="customerName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Customer Name</FormLabel>
              <FormControl>
                <Input placeholder="Full name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Phone / WhatsApp */}
        {showPhone && (
          <FormField
            control={form.control}
            name="whatsappNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel>WhatsApp Number</FormLabel>
                <FormControl>
                  <Input placeholder="+8801XXXXXXXXX or international number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {/* Customer Email (for invoices) */}
        <FormField
          control={form.control}
          name="customerEmail"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-1.5">
                Customer Email <span className="text-slate-500 text-xs font-normal">(optional — for automated invoices)</span>
              </FormLabel>
              <FormControl>
                <Input type="email" placeholder="customer@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Shared Account fields */}
        {isShared && showEmail && (
          <FormField
            control={form.control}
            name="gmail"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="flex items-center gap-1.5">
                  Gmail / Shared Account Email
                  <span className="text-indigo-400 text-xs font-normal">↓ auto-suggests from inventory</span>
                </FormLabel>
                <FormControl>
                  <GmailSuggestInput
                    value={field.value || ""}
                    onChange={field.onChange}
                    product={selectedProduct}
                    onSelect={(email, password, tvCount) => {
                      field.onChange(email);
                      if (password) form.setValue("accountPassword", password);
                      setSelectedAccountTvCount(tvCount);
                    }}
                    placeholder="family@gmail.com"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        {isShared && showPassword && (
          <FormField
            control={form.control}
            name="accountPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Account Password</FormLabel>
                <FormControl>
                  <Input placeholder="Master password for this account" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        {isShared && showProfileName && (
          <FormField
            control={form.control}
            name="profileName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Profile Slot (1–{maxSlots})</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Profile 1" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {/* Individual / Direct fields */}
        {!isShared && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {showEmail && (
              <FormField
                control={form.control}
                name="gmail"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{isDirect ? "Account Email / User ID" : "Account Email"} {!isDirect && "(optional)"}</FormLabel>
                    <FormControl>
                      <Input placeholder={isDirect ? "Username or ID" : "user@email.com"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {showProfileName && (
              <FormField
                control={form.control}
                name="profileName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{isDirect ? "User ID / Game Account ID" : "Profile Name"}</FormLabel>
                    <FormControl>
                      <Input placeholder={isDirect ? "e.g. 123456789" : "e.g. Profile 1"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {showPassword && (
              <FormField
                control={form.control}
                name="accountPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Account Password (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="Password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {showPin && (
              <FormField
                control={form.control}
                name="pin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>PIN / Security Code</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 1234" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </div>
        )}

        {/* Shared account PIN */}
        {isShared && showPin && (
          <FormField
            control={form.control}
            name="pin"
            render={({ field }) => (
              <FormItem>
                <FormLabel>PIN / Security Code</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. 1234" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {/* Device Type + Device Name */}
        {showDevice && (
          <>
            <FormField
              control={form.control}
              name="deviceType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Device Type</FormLabel>
                  <FormControl>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => field.onChange("TV")}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all flex-1 justify-center ${field.value === "TV" ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600"}`}
                      >
                        <Tv size={14} /> TV only
                      </button>
                      <button
                        type="button"
                        onClick={() => field.onChange("TV+All")}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all flex-1 justify-center ${field.value === "TV+All" ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600"}`}
                      >
                        <Tv size={14} /> TV + All
                      </button>
                      <button
                        type="button"
                        onClick={() => field.onChange("Mobile/PC")}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all flex-1 justify-center ${field.value === "Mobile/PC" ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600"}`}
                      >
                        <Monitor size={14} /> Mobile / PC
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="deviceName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Device Name <span className="text-slate-500 text-xs font-normal">(optional)</span></FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Samsung A54, iPhone 15, Smart TV" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        )}

        {/* Expiry Date / Duration */}
        {showExpiry ? (
          <div className="grid grid-cols-3 gap-4">
            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Start Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="durationMonths"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Duration</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={String(field.value)}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Months" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                        <SelectItem key={m} value={String(m)}>{m} {m === 1 ? 'month' : 'months'}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="price"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Price ({symbol})</FormLabel>
                  <FormControl>
                    <Input type="number" step="0.01" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        ) : (
          <FormField
            control={form.control}
            name="price"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Price ({symbol})</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {isDirect && (
          <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
            Direct Service — no expiry tracking. This record will remain active indefinitely.
          </p>
        )}

        {categories.length === 0 && (
          <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
            No categories configured. Go to Category Manager to add your products first.
          </p>
        )}

        <Button type="submit" className="w-full font-medium" disabled={createMutation.isPending || categories.length === 0}>
          {createMutation.isPending ? "Adding…" : "Add Customer"}
        </Button>
      </form>

      {/* TV Household Warning Dialog */}
      <AlertDialog open={tvWarningOpen} onOpenChange={setTvWarningOpen}>
        <AlertDialogContent className="bg-slate-900 border-slate-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-amber-400 flex items-center gap-2">
              <Tv size={18} /> Household Risk Warning
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-300">
              This account already has <strong>{selectedAccountTvCount} TV</strong> user{selectedAccountTvCount !== 1 ? "s" : ""} assigned.
              Adding another TV device may trigger <strong>Netflix Household detection</strong> and risk account suspension.
              <br /><br />
              Are you sure you want to continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-700 text-slate-300 hover:text-white">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={async () => {
                if (pendingSubmitData) {
                  setTvWarningOpen(false);
                  await doSubmit(pendingSubmitData);
                  setPendingSubmitData(null);
                }
              }}
            >
              Add Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Form>
  );
}
