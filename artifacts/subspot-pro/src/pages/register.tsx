import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Building2, Database, User, Phone, Lock, Users, Mail, Rocket } from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { setAuthToken } from "@/lib/auth";
import { FeatureShowcase, FeatureShowcaseMobile } from "@/components/feature-showcase";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

const FIELD_CLASS =
  "bg-slate-900/60 border-slate-700/70 text-white placeholder:text-slate-600 rounded-xl h-10 text-sm focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30";

const LABEL_CLASS = "text-slate-400 text-[10px] uppercase tracking-wider font-semibold mb-1.5 block";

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
      if (!res.ok) { setError(data.error || "Registration failed"); return; }
      setAuthToken(data.token);
      window.location.href = "/";
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex" style={{ background: "#080c1a" }}>
      {/* ── Left: Register Form ── */}
      <div className="lg:w-[65%] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto flex flex-col justify-start items-center px-6 sm:px-12 py-10 relative overflow-auto min-h-screen scrollbar-dark">
        {/* Background blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-1/4 left-1/3 w-72 h-72 bg-indigo-600/8 rounded-full blur-3xl" />
          <div className="absolute bottom-1/3 right-1/4 w-64 h-64 bg-violet-600/6 rounded-full blur-3xl" />
        </div>

        <div className="w-full max-w-sm relative z-10">
          {/* Logo */}
          <div className="flex flex-col items-center mb-8 pt-2">
            <div
              className="w-14 h-14 rounded-2xl mb-4 flex items-center justify-center overflow-hidden"
              style={{ boxShadow: "0 0 32px 0 rgba(99,102,241,0.35)" }}
            >
              <img src={logoImg} alt="The Subspot Pro" className="w-14 h-14 object-contain" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white text-center">Create Your Business</h1>
            <p className="text-slate-500 text-sm mt-1 text-center">Register as a seller on Subspot Pro</p>
          </div>

          {/* Form card */}
          <div
            className="rounded-2xl p-6"
            style={{
              background: "rgba(14,18,38,0.7)",
              border: "1px solid rgba(99,102,241,0.18)",
              backdropFilter: "blur(16px)",
              boxShadow: "0 0 60px -12px rgba(99,102,241,0.2)",
            }}
          >
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
                <Rocket size={13} className="text-indigo-400" />
              </div>
              <p className="text-white font-semibold text-sm">New Seller Account</p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <Label className={LABEL_CLASS}>
                  <Mail size={10} className="inline mr-1.5" />Email Address *
                </Label>
                <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)}
                  placeholder="your@email.com" required className={FIELD_CLASS} />
                <p className="text-slate-600 text-[10px] mt-1">Used for password recovery</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className={LABEL_CLASS}><User size={10} className="inline mr-1.5" />Username *</Label>
                  <Input value={form.username} onChange={(e) => update("username", e.target.value)}
                    placeholder="your_username" required className={FIELD_CLASS} />
                </div>
                <div>
                  <Label className={LABEL_CLASS}><Lock size={10} className="inline mr-1.5" />Password *</Label>
                  <Input type="password" value={form.password} onChange={(e) => update("password", e.target.value)}
                    placeholder="••••••••" required className={FIELD_CLASS} />
                </div>
              </div>

              <div>
                <Label className={LABEL_CLASS}><Building2 size={10} className="inline mr-1.5" />Business Name *</Label>
                <Input value={form.businessName} onChange={(e) => update("businessName", e.target.value)}
                  placeholder="My Subscription Shop" required className={FIELD_CLASS} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className={LABEL_CLASS}><User size={10} className="inline mr-1.5" />Your Name</Label>
                  <Input value={form.displayName} onChange={(e) => update("displayName", e.target.value)}
                    placeholder="Full name" className={FIELD_CLASS} />
                </div>
                <div>
                  <Label className={LABEL_CLASS}><Phone size={10} className="inline mr-1.5" />WhatsApp</Label>
                  <Input value={form.phone} onChange={(e) => update("phone", e.target.value)}
                    placeholder="+880..." className={FIELD_CLASS} />
                </div>
              </div>

              <div>
                <Label className={LABEL_CLASS}><Users size={10} className="inline mr-1.5" />Estimated Customers</Label>
                <Input type="number" value={form.estimatedCustomers} onChange={(e) => update("estimatedCustomers", e.target.value)}
                  placeholder="100" className={FIELD_CLASS} />
              </div>

              <div>
                <Label className={LABEL_CLASS}><Database size={10} className="inline mr-1.5" />MongoDB Atlas URI *</Label>
                <Input value={form.tenantMongoUri} onChange={(e) => update("tenantMongoUri", e.target.value)}
                  placeholder="mongodb+srv://user:pass@cluster..." required
                  className={`${FIELD_CLASS} font-mono text-[11px]`} />
                <p className="text-slate-600 text-[10px] mt-1">Your own Atlas database — keeps your data isolated</p>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 font-semibold text-sm rounded-xl mt-1 gap-2"
                style={{
                  background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
                  boxShadow: "0 0 24px -4px rgba(99,102,241,0.5)",
                }}
              >
                {loading ? (
                  <><Loader2 size={15} className="animate-spin" />Creating Account...</>
                ) : (
                  <><Rocket size={15} />Create Seller Account</>
                )}
              </Button>
            </form>

            <p className="text-center text-slate-600 text-xs mt-5 pt-4 border-t border-slate-800/60">
              Already have an account?{" "}
              <button onClick={() => setLocation("/login")} className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors">
                Sign In →
              </button>
            </p>
          </div>

          {/* Mobile feature showcase */}
          <FeatureShowcaseMobile />

          <p className="text-center text-[10px] text-slate-700 mt-6 mb-4">
            &copy; {new Date().getFullYear()} The Subspot Pro &middot; Powered by Nibir Nissan
          </p>
        </div>
      </div>

      {/* ── Right: Feature Showcase (desktop only) ── */}
      <div className="hidden lg:block lg:w-[35%]">
        <FeatureShowcase />
      </div>
    </div>
  );
}
