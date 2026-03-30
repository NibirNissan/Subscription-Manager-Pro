import { useGetFinanceRecords, getGetFinanceRecordsQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ArrowUpRight, RefreshCcw } from "lucide-react";

export default function Finance() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isAuthLoading && user && user.role !== "admin") {
      setLocation("/");
    }
  }, [user, isAuthLoading, setLocation]);

  const { data, isLoading } = useGetFinanceRecords({
    query: {
      enabled: !!user && user.role === "admin",
      queryKey: getGetFinanceRecordsQueryKey(),
    }
  });

  if (isAuthLoading || (user && user.role !== "admin")) return null;

  return (
    <Layout>
      <div className="p-8 max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Finance</h1>
            <p className="text-muted-foreground mt-1">Monthly sell sheet and revenue tracking.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <Card className="bg-primary text-primary-foreground border-none shadow-lg shadow-primary/20">
            <CardContent className="p-6">
              <p className="text-primary-foreground/80 font-medium mb-1">Monthly Revenue</p>
              <h2 className="text-5xl font-bold">${data?.monthlyRevenue?.toFixed(2) || "0.00"}</h2>
            </CardContent>
          </Card>
          <Card className="bg-card">
            <CardContent className="p-6">
              <p className="text-muted-foreground font-medium mb-1">Total All-Time Revenue</p>
              <h2 className="text-4xl font-bold text-foreground">${data?.totalRevenue?.toFixed(2) || "0.00"}</h2>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="border-b border-border bg-muted/20">
            <CardTitle>Transaction History</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right pr-6">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Loading records...
                    </TableCell>
                  </TableRow>
                ) : data?.records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      No finance records found.
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.records.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="pl-6 font-medium text-muted-foreground">
                        {format(new Date(record.date), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{record.customerName}</div>
                        <div className="text-xs text-muted-foreground">{record.profileName}</div>
                      </TableCell>
                      <TableCell className="text-sm">{record.gmail}</TableCell>
                      <TableCell>
                        {record.type === "new" ? (
                          <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200 gap-1 pr-2">
                            <ArrowUpRight size={12} /> New
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200 gap-1 pr-2">
                            <RefreshCcw size={12} /> Renewal
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-6 font-bold text-foreground">
                        ${record.price.toFixed(2)}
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
