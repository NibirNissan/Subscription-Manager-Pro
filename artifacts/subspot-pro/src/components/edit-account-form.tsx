import { useState } from "react";
import { useUpdateAccountCredentials, getGetSubscriptionsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface EditAccountFormProps {
  product: string;
  gmail: string;
  accountPassword?: string;
  onSuccess?: () => void;
}

export function EditAccountForm({ product, gmail, accountPassword: initialPassword, onSuccess }: EditAccountFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateMutation = useUpdateAccountCredentials();

  const [newGmail, setNewGmail] = useState(gmail);
  const [newPassword, setNewPassword] = useState(initialPassword || "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGmail) {
      toast({ title: "Account email is required", variant: "destructive" });
      return;
    }
    try {
      await updateMutation.mutateAsync({
        data: {
          product,
          oldGmail: gmail,
          newGmail: newGmail !== gmail ? newGmail : undefined,
          newAccountPassword: newPassword,
        },
      });
      toast({ title: "Account credentials updated" });
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
      onSuccess?.();
    } catch (error: any) {
      toast({ title: "Failed to update", description: error?.data?.error, variant: "destructive" });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label>Account Email</Label>
        <Input value={newGmail} onChange={(e) => setNewGmail(e.target.value)} placeholder="user@email.com" />
      </div>
      <div className="space-y-2">
        <Label>Account Password</Label>
        <Input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Password for this account" />
      </div>
      <Button type="submit" className="w-full font-medium" disabled={updateMutation.isPending}>
        {updateMutation.isPending ? "Saving..." : "Update Account Credentials"}
      </Button>
    </form>
  );
}
