import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Building2, Database, User, Phone, Lock, Users, Mail } from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { setAuthToken } from "@/lib/auth";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

export default function Register() {
  const [, setLocation] = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    username: "",
    password: "",
    email: "",
    displayName: "",
    businessName: "",
    phone: "",
    estimatedCustomers: "",
    tenantMongoUri: "",
  });

  function update(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch(`${getApiBase()}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.username,
          password: form.password,
          email: form.email.trim().toLowerCase(),
          displayName: form.displayName || form.businessName,
          businessName: form.businessName,
          phone: form.phone,
          estimatedCustomers: parseInt(form.estimatedCustomers) || 0,
          tenantMongoUri: form.tenantMongoUri,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }

      setAuthToken(data.token);
      window.location.href = "/";
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F1A] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <img src={logoImg} alt="Subspot Pro" className="w-14 h-14 rounded-2xl object-contain mb-4" />
          <h1 className="text-2xl font-bold text-white">Create Your Business</h1>
          <p className="text-slate-400 text-sm mt-1">Register as a seller on Subspot Pro</p>
        </div>

        <Card className="bg-slate-900/60 border-slate-800 backdrop-blur-sm">
          <CardContent className="p-6">
            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <Mail size={12} className="inline mr-1.5" />Email Address *
                </Label>
                <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)}
                  placeholder="your@email.com" required
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
                <p className="text-slate-500 text-xs mt-1">Used for password recovery</p>
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <User size={12} className="inline mr-1.5" />Username
                </Label>
                <Input value={form.username} onChange={(e) => update("username", e.target.value)}
                  placeholder="your_username" required
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <Lock size={12} className="inline mr-1.5" />Password
                </Label>
                <Input type="password" value={form.password} onChange={(e) => update("password", e.target.value)}
                  placeholder="••••••••" required
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <Building2 size={12} className="inline mr-1.5" />Business Name
                </Label>
                <Input value={form.businessName} onChange={(e) => update("businessName", e.target.value)}
                  placeholder="My Subscription Shop" required
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <User size={12} className="inline mr-1.5" />Your Name (optional)
                </Label>
                <Input value={form.displayName} onChange={(e) => update("displayName", e.target.value)}
                  placeholder="Full name"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <Phone size={12} className="inline mr-1.5" />Phone / WhatsApp
                </Label>
                <Input value={form.phone} onChange={(e) => update("phone", e.target.value)}
                  placeholder="+880XXXXXXXXXX"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <Users size={12} className="inline mr-1.5" />Estimated Customers
                </Label>
                <Input type="number" value={form.estimatedCustomers} onChange={(e) => update("estimatedCustomers", e.target.value)}
                  placeholder="100"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" />
              </div>

              <div>
                <Label className="text-slate-300 text-xs uppercase tracking-wider mb-1.5 block">
                  <Database size={12} className="inline mr-1.5" />MongoDB Connection URI *
                </Label>
                <Input value={form.tenantMongoUri} onChange={(e) => update("tenantMongoUri", e.target.value)}
                  placeholder="mongodb+srv://user:pass@cluster.mongodb.net/mydb" required
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500 font-mono text-xs" />
                <p className="text-slate-500 text-xs mt-1">Your own MongoDB Atlas database URI for customer data isolation</p>
              </div>

              <Button type="submit" disabled={loading} className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold h-11 mt-2">
                {loading ? <><Loader2 size={16} className="animate-spin mr-2" />Creating Account...</> : "Create Seller Account"}
              </Button>
            </form>

            <p className="text-center text-slate-500 text-sm mt-4">
              Already have an account?{" "}
              <button onClick={() => setLocation("/login")} className="text-indigo-400 hover:text-indigo-300 font-medium">
                Sign In
              </button>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
