import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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

const formSchema = z.object({
  product: z.string().min(1, "Product is required"),
  gmail: z.string().optional(),
  profileName: z.string().optional(),
  deviceName: z.string().optional(),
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
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: subsData } = useGetSubscriptions();
  const { data: categories = [] } = useCategories();
  const createMutation = useCreateSubscription();

  const firstCategory = categories[0]?.name || "";

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      product: firstCategory,
      gmail: "",
      profileName: "",
      deviceName: "",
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

    try {
      await createMutation.mutateAsync({
        data: {
          product: data.product,
          gmail: data.gmail || "",
          profileName: data.profileName || "",
          deviceName: data.deviceName || "",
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
      onSuccess?.();
    } catch (error: any) {
      toast({ title: "Error", description: error?.data?.error || "Failed to add customer.", variant: "destructive" });
    }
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

        {/* Customer Name — always shown */}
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
                  <Input placeholder="+8801XXXXXXXXX" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {/* Customer Email (optional) */}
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
                <FormLabel>Gmail / Shared Account Email</FormLabel>
                <FormControl>
                  <Input placeholder="family@gmail.com" {...field} />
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

        {/* Device Name */}
        {showDevice && (
          <FormField
            control={form.control}
            name="deviceName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Device Name</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Samsung A54, iPhone 15" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
                  <FormLabel>Price (৳)</FormLabel>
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
                <FormLabel>Price (৳)</FormLabel>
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
    </Form>
  );
}
