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
  customerName: z.string().min(1, "Customer name is required"),
  whatsappNumber: z.string().min(1, "WhatsApp number is required"),
  startDate: z.string().min(1, "Start date is required"),
  price: z.coerce.number().min(0, "Price must be a positive number"),
  durationMonths: z.coerce.number().min(1).max(12),
});

type FormValues = z.infer<typeof formSchema>;

interface AddSubscriptionFormProps {
  onSuccess?: () => void;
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
      customerName: "",
      whatsappNumber: "",
      startDate: format(new Date(), "yyyy-MM-dd"),
      price: 0,
      durationMonths: 1,
    },
  });

  const selectedProduct = form.watch("product");
  const selectedCategory = categories.find(c => c.name === selectedProduct);
  const isShared = selectedCategory?.isShared ?? false;
  const maxSlots = selectedCategory?.slotCount ?? 1;

  const onSubmit = async (data: FormValues) => {
    if (isShared) {
      if (!data.gmail) {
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
          gmail: isShared ? (data.gmail || "") : (data.gmail || ""),
          profileName: isShared ? (data.profileName || "") : "",
          deviceName: data.deviceName || "",
          accountPassword: data.accountPassword || "",
          customerName: data.customerName,
          whatsappNumber: data.whatsappNumber,
          startDate: data.startDate,
          price: data.price,
          durationMonths: data.durationMonths,
        }
      });
      toast({ title: "Success", description: "Subscription added successfully." });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetFinanceRecordsQueryKey() });
      form.reset({ ...form.formState.defaultValues, product: data.product, startDate: format(new Date(), "yyyy-MM-dd") });
      onSuccess?.();
    } catch (error: any) {
      toast({ title: "Error", description: error?.data?.error || "Failed to create subscription.", variant: "destructive" });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="product"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Product / Category</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder={categories.length === 0 ? "No categories — add some first" : "Select product"} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {categories.length === 0 && (
                    <SelectItem value="" disabled>No categories configured</SelectItem>
                  )}
                  {categories.map(cat => (
                    <SelectItem key={cat.id} value={cat.name}>
                      {cat.name} {cat.isShared ? `(Shared · ${cat.slotCount} slots)` : "(Individual)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {isShared && (
          <>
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
          </>
        )}

        {!isShared && (
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="gmail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Account Email (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="user@email.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="customerName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Customer Name</FormLabel>
                <FormControl>
                  <Input placeholder="John Doe" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
        </div>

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

        {categories.length === 0 && (
          <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
            No categories configured. Go to Category Manager to add your products first.
          </p>
        )}

        <Button type="submit" className="w-full font-medium" disabled={createMutation.isPending || categories.length === 0}>
          {createMutation.isPending ? "Adding..." : "Add Subscription"}
        </Button>
      </form>
    </Form>
  );
}
