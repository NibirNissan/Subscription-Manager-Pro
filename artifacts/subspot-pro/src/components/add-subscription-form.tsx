import { useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useCreateSubscription, useGetSubscriptions, getGetSubscriptionsQueryKey, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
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
import { format } from "date-fns";

const formSchema = z.object({
  gmail: z.string().email("Invalid email address"),
  profileName: z.string().min(1, "Profile name is required"),
  customerName: z.string().min(1, "Customer name is required"),
  whatsappNumber: z.string().min(1, "WhatsApp number is required"),
  startDate: z.string().min(1, "Start date is required"),
  price: z.coerce.number().min(0, "Price must be a positive number"),
});

type FormValues = z.infer<typeof formSchema>;

interface AddSubscriptionFormProps {
  onSuccess?: () => void;
}

export function AddSubscriptionForm({ onSuccess }: AddSubscriptionFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: familyAccounts } = useGetSubscriptions();
  const createMutation = useCreateSubscription();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      gmail: "",
      profileName: "",
      customerName: "",
      whatsappNumber: "",
      startDate: format(new Date(), "yyyy-MM-dd"),
      price: 0,
    },
  });

  const onSubmit = async (data: FormValues) => {
    // Validate max 5 slots
    if (familyAccounts) {
      const account = familyAccounts.find(a => a.gmail.toLowerCase() === data.gmail.toLowerCase());
      if (account && account.usedSlots >= 5) {
        form.setError("gmail", {
          type: "manual",
          message: "This Gmail account already has 5 profiles.",
        });
        return;
      }
    }

    try {
      await createMutation.mutateAsync({
        data: {
          ...data,
        }
      });
      toast({
        title: "Success",
        description: "Subscription added successfully.",
      });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      form.reset();
      if (onSuccess) {
        onSuccess();
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error?.response?.data?.error || "Failed to create subscription.",
        variant: "destructive",
      });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="gmail"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Gmail Account</FormLabel>
              <FormControl>
                <Input placeholder="family@gmail.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="profileName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Profile Name</FormLabel>
                <FormControl>
                  <Input placeholder="Profile 1" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
        </div>
        <FormField
          control={form.control}
          name="whatsappNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>WhatsApp Number</FormLabel>
              <FormControl>
                <Input placeholder="+1234567890" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-4">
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
            name="price"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Price</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button type="submit" className="w-full font-medium" disabled={createMutation.isPending}>
          {createMutation.isPending ? "Adding..." : "Add Subscription"}
        </Button>
      </form>
    </Form>
  );
}
