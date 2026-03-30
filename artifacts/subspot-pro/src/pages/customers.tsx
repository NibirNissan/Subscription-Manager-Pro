import { useGetCustomers, getGetCustomersQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, MessageCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Customers() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  useEffect(() => {
    if (!isAuthLoading && user && user.role !== "admin") {
      setLocation("/");
    }
  }, [user, isAuthLoading, setLocation]);

  const { data: customers, isLoading } = useGetCustomers({
    query: {
      enabled: !!user && user.role === "admin",
      queryKey: getGetCustomersQueryKey(),
    }
  });

  const handleCopyNumbers = () => {
    if (!customers) return;
    const numbers = customers.map((c: any) => c.whatsappNumber).join(", ");
    navigator.clipboard.writeText(numbers);
    toast({
      title: "Copied!",
      description: `Copied ${customers.length} WhatsApp numbers to clipboard.`,
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">Active</Badge>;
      case "expired":
        return <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">Expired</Badge>;
      case "cancelled":
        return <Badge variant="outline" className="bg-gray-100 text-gray-600 border-gray-200">Cancelled</Badge>;
      default:
        return <Badge variant="outline" className="bg-gray-100 text-gray-600 border-gray-200">{status}</Badge>;
    }
  };

  if (isAuthLoading || (user && user.role !== "admin")) return null;

  return (
    <Layout>
      <div className="p-8 max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Master Customer List</h1>
            <p className="text-muted-foreground mt-1">Every customer who has ever subscribed (Active, Expired, or Cancelled).</p>
          </div>
          <Button onClick={handleCopyNumbers} className="gap-2 shadow-sm" disabled={!customers || customers.length === 0}>
            <Copy size={16} /> Copy All Numbers
          </Button>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="pl-6">Name</TableHead>
                  <TableHead>WhatsApp Number</TableHead>
                  <TableHead>First Seen</TableHead>
                  <TableHead>Last Seen</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right pr-6">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Loading customers...
                    </TableCell>
                  </TableRow>
                ) : customers?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No customers found.
                    </TableCell>
                  </TableRow>
                ) : (
                  customers?.map((customer: any) => (
                    <TableRow key={customer.id}>
                      <TableCell className="pl-6 font-medium text-foreground">
                        {customer.name}
                      </TableCell>
                      <TableCell className="font-mono text-sm text-muted-foreground">
                        {customer.whatsappNumber}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {format(new Date(customer.firstSeen), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {format(new Date(customer.lastSeen), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(customer.status)}
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                          onClick={() => window.open(`https://wa.me/${customer.whatsappNumber}`, "_blank")}
                        >
                          <MessageCircle size={16} className="mr-2" /> Message
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
