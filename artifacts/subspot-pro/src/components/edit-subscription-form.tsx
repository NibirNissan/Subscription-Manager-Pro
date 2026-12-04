import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useCurrency } from "@/contexts/currency-context";
import { useUpdateSubscription, getGetSubscriptionsQueryKey, getGetDashboardSummaryQueryKey, getGetCustomersQueryKey } from "@workspace/api-client-react";
import { useCategories } from "@/hooks/use-categories";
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
import { useToast } from "@/hooks/use-toast";
import { CalendarDays, CheckCircle2, AlertCircle, Tv, Monitor } from "lucide-react";
import { getAuthToken } from "@/lib/auth";
import { useState, useEffect, useRef, useCallback } from "react";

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
  status: "Available" | "Full";
}

function GmailSuggestInput({
  value,
  onChange,
  product,
  onSelect,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  product: string;
  onSelect: (email: string, password: string) => void;
  placeholder?: string;
}) {
  const [suggestions, setSuggestions] = useState<InventorySuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchSuggestions = useCallback(async (q: string) => {
    if (!product) return;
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
    }
  }, [product]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(value), 200);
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
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-52 overflow-y-auto">
          {suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(s.loginEmail);
                onSelect(s.loginEmail, s.password);
                setOpen(false);
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-slate-800 transition-colors text-left border-b border-slate-800 last:border-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-mono text-white truncate">{s.loginEmail}</p>
                {s.password && (
                  <p className="text-xs text-slate-500 font-mono">{"•".repeat(Math.min(s.password.length, 10))}</p>
                )}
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
  profileName: z.string().optional(),
  deviceName: z.string().optional(),
  deviceType: z.enum(["TV", "TV+All", "Mobile/PC"]).default("Mobile/PC"),
  accountPassword: z.string().optional(),
  pin: z.string().optional(),
  customerName: z.string().min(1, "Customer name is required"),
  whatsappNumber: z.string().optional(),
  customerEmail: z.string().email("Invalid email").or(z.literal("")).optional(),
  gmail: z.string().optional(),
  price: z.coerce.number().min(0, "Price must be positive"),
  expiryDate: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface EditSubscriptionFormProps {
  subscription: {
    id: string;
    product?: string;
    profileName?: string;
    deviceName?: string;
    deviceType?: string;
    accountPassword?: string;
    pin?: string;
    customerName: string;
    whatsappNumber: string;
    customerEmail?: string;
    gmail?: string;
    price: number;
    isOneTime?: boolean;
    expiryDate?: string;
  };
  onSuccess?: () => void;
}

function toLocalDateValue(isoString?: string): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function EditSubscriptionForm({ subscription, onSuccess }: EditSubscriptionFormProps) {
  const { symbol } = useCurrency();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateMutation = useUpdateSubscription();

  const { data: categories = [] } = useCategories();
  const cat = categories.find(c => c.name === subscription.product);
  const fields = cat?.fields ?? ["phone", "email", "password", "profileName", "deviceName", "expiryDate"];
  const isShared = cat?.type === "shared";

  const showPhone = fields.includes("phone");
  const showEmail = fields.includes("email");
  const showPassword = fields.includes("password");
  const showProfileName = fields.includes("profileName");
  const showPin = fields.includes("pin");
  const showDevice = fields.includes("deviceName");
  const showExpiry = !subscription.isOneTime && fields.includes("expiryDate");

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      profileName: subscription.profileName || "",
      deviceName: subscription.deviceName || "",
      deviceType: (subscription.deviceType as "TV" | "TV+All" | "Mobile/PC") || "Mobile/PC",
      accountPassword: subscription.accountPassword || "",
      pin: subscription.pin || "",
      customerName: subscription.customerName,
      whatsappNumber: subscription.whatsappNumber || "",
      customerEmail: subscription.customerEmail || "",
      gmail: subscription.gmail || "",
      price: subscription.price,
      expiryDate: toLocalDateValue(subscription.expiryDate),
    },
  });

  const onSubmit = async (data: FormValues) => {
    try {
      const payload: any = { ...data };
      if (data.expiryDate) {
        payload.expiryDate = new Date(data.expiryDate).toISOString();
      } else {
        delete payload.expiryDate;
      }
      await updateMutation.mutateAsync({ id: subscription.id, data: payload });
      toast({ title: "Success", description: "Customer updated successfully." });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
      onSuccess?.();
    } catch (error: any) {
      toast({ title: "Error", description: error?.data?.error || "Failed to update customer.", variant: "destructive" });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="customerName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Customer Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {showPhone && (
          <FormField
            control={form.control}
            name="whatsappNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel>WhatsApp Number</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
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

        {/* Shared account gmail — with auto-suggest */}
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
                    product={subscription.product || ""}
                    onSelect={(email, password) => {
                      field.onChange(email);
                      if (password) form.setValue("accountPassword", password);
                    }}
                    placeholder="family@gmail.com"
                  />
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
                <FormLabel>{cat?.type === "direct" ? "User ID / Profile Name" : "Profile Name"}</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        {showEmail && (
          <FormField
            control={form.control}
            name="accountPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Account Password</FormLabel>
                <FormControl>
                  <Input placeholder="Password" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        {showPassword && !showEmail && (
          <FormField
            control={form.control}
            name="accountPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Account Password</FormLabel>
                <FormControl>
                  <Input {...field} />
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
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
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
                    <Input placeholder="e.g. Samsung A54, Smart TV" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        )}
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
        {showExpiry && (
          <FormField
            control={form.control}
            name="expiryDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="flex items-center gap-1.5">
                  <CalendarDays size={13} className="text-indigo-400" />
                  Expiry Date
                </FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    {...field}
                    className="bg-slate-800/50 border-slate-700/60 text-white [color-scheme:dark]"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        <Button type="submit" className="w-full font-medium" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </form>
    </Form>
  );
}
