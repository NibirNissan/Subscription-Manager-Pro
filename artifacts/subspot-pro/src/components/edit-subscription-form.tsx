import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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

const formSchema = z.object({
  profileName: z.string().optional(),
  deviceName: z.string().optional(),
  accountPassword: z.string().optional(),
  pin: z.string().optional(),
  customerName: z.string().min(1, "Customer name is required"),
  whatsappNumber: z.string().optional(),
  price: z.coerce.number().min(0, "Price must be positive"),
});

type FormValues = z.infer<typeof formSchema>;

interface EditSubscriptionFormProps {
  subscription: {
    id: string;
    product?: string;
    profileName?: string;
    deviceName?: string;
    accountPassword?: string;
    pin?: string;
    customerName: string;
    whatsappNumber: string;
    price: number;
    isOneTime?: boolean;
  };
  onSuccess?: () => void;
}

export function EditSubscriptionForm({ subscription, onSuccess }: EditSubscriptionFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateMutation = useUpdateSubscription();

  const { data: categories = [] } = useCategories();
  const cat = categories.find(c => c.name === subscription.product);
  const fields = cat?.fields ?? ["phone", "email", "password", "deviceName", "expiryDate"];

  const showPhone = fields.includes("phone");
  const showEmail = fields.includes("email");
  const showPassword = fields.includes("password");
  const showProfileName = fields.includes("profileName");
  const showPin = fields.includes("pin");
  const showDevice = fields.includes("deviceName");

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      profileName: subscription.profileName || "",
      deviceName: subscription.deviceName || "",
      accountPassword: subscription.accountPassword || "",
      pin: subscription.pin || "",
      customerName: subscription.customerName,
      whatsappNumber: subscription.whatsappNumber || "",
      price: subscription.price,
    },
  });

  const onSubmit = async (data: FormValues) => {
    try {
      await updateMutation.mutateAsync({ id: subscription.id, data });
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
                <FormLabel>Phone / Contact Number</FormLabel>
                <FormControl>
                  <Input {...field} />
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
          <FormField
            control={form.control}
            name="deviceName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Device Name</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Samsung A54" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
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
        <Button type="submit" className="w-full font-medium" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </form>
    </Form>
  );
}
