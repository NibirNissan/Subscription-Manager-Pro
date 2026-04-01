import { Layout } from "@/components/layout";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Building2, Users, Database, Globe, Crown, Mail } from "lucide-react";
import { getAuthToken } from "@/lib/auth";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

async function fetchSellers() {
  const token = getAuthToken();
  const res = await fetch(`${getApiBase()}/api/saas/sellers`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to fetch sellers");
  return data;
}

interface Seller {
  id: string;
  username: string;
  displayName: string;
  businessName: string;
  email: string;
  phone: string;
  estimatedCustomers: number;
  isSuperAdmin: boolean;
  employeeCount: number;
  createdAt: string;
}

export default function SaasNetwork() {
  const { data: sellers = [], isLoading, error } = useQuery<Seller[]>({
    queryKey: ["saas-sellers"],
    queryFn: fetchSellers,
  });

  const totalSellers = sellers.length;
  const totalEmployees = sellers.reduce((s, x) => s + x.employeeCount, 0);
  const totalEstimated = sellers.reduce((s, x) => s + (x.estimatedCustomers || 0), 0);

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
            <Globe size={20} className="text-violet-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">SaaS Network</h1>
            <p className="text-slate-400 text-sm">All registered sellers on the platform</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="bg-slate-900/60 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/15 flex items-center justify-center">
                  <Building2 size={16} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-slate-400 text-xs">Total Sellers</p>
                  <p className="text-white text-2xl font-bold">{totalSellers}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-slate-900/60 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-green-500/15 flex items-center justify-center">
                  <Users size={16} className="text-green-400" />
                </div>
                <div>
                  <p className="text-slate-400 text-xs">Total Employees</p>
                  <p className="text-white text-2xl font-bold">{totalEmployees}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-slate-900/60 border-slate-800">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 flex items-center justify-center">
                  <Database size={16} className="text-amber-400" />
                </div>
                <div>
                  <p className="text-slate-400 text-xs">Est. Total Customers</p>
                  <p className="text-white text-2xl font-bold">{totalEstimated.toLocaleString()}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-white text-base">Registered Sellers</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 size={24} className="animate-spin text-indigo-400" />
              </div>
            ) : error ? (
              <div className="text-center py-8 text-red-400 text-sm">
                Access denied or error loading sellers.
              </div>
            ) : sellers.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <Building2 size={32} className="mx-auto mb-2 opacity-30" />
                <p>No sellers registered yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-800">
                      <th className="text-left pb-2 font-medium">Business</th>
                      <th className="text-left pb-2 font-medium">Username</th>
                      <th className="text-left pb-2 font-medium">Email</th>
                      <th className="text-left pb-2 font-medium">Phone</th>
                      <th className="text-right pb-2 font-medium">Employees</th>
                      <th className="text-right pb-2 font-medium">Est. Customers</th>
                      <th className="text-right pb-2 font-medium">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {sellers.map((seller) => (
                      <tr key={seller.id} className="hover:bg-slate-800/30">
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            {seller.isSuperAdmin && <Crown size={12} className="text-amber-400 shrink-0" />}
                            <span className="text-white font-medium">{seller.businessName || seller.displayName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 text-slate-400">@{seller.username}</td>
                        <td className="py-2.5">
                          {seller.email ? (
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <Mail size={11} className="text-indigo-400 shrink-0" />
                              <span className="text-xs">{seller.email}</span>
                            </div>
                          ) : (
                            <span className="text-slate-600 text-xs">—</span>
                          )}
                        </td>
                        <td className="py-2.5 text-slate-400">{seller.phone || "—"}</td>
                        <td className="py-2.5 text-right text-slate-300">{seller.employeeCount}</td>
                        <td className="py-2.5 text-right text-slate-300">{(seller.estimatedCustomers || 0).toLocaleString()}</td>
                        <td className="py-2.5 text-right text-slate-500 text-xs">
                          {new Date(seller.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
