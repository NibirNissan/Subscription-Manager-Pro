import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { ArrowLeft, Mail, Loader2, ShieldCheck } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function ForgotPassword() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 404) {
          setError("No account found with this email. If you haven't set a recovery email yet, sign in and go to Branding Settings → Admin Email to add one.");
        } else {
          setError(data.error || "Something went wrong. Please try again.");
        }
        return;
      }
      sessionStorage.setItem("otp_email", trimmed.toLowerCase());
      toast({ title: "OTP Sent!", description: "Check your inbox for the 6-digit code." });
      setLocation("/verify-otp");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-600/8 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-8">
          <img src={logoImg} alt="The Subspot Pro" className="w-16 h-16 rounded-2xl object-contain mb-4 shadow-xl shadow-indigo-500/20" />
          <h1 className="text-2xl font-bold tracking-tight text-white">Forgot Password</h1>
          <p className="text-slate-400 mt-2 text-sm text-center">Enter your registered email address and we'll send you a 6-digit OTP.</p>
        </div>

        <div className="glass-card rounded-2xl shadow-2xl p-8 space-y-5">
          <div className="flex items-center gap-2 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <ShieldCheck size={16} className="text-indigo-400 shrink-0" />
            <p className="text-indigo-300 text-xs">A one-time password will be sent to your email. It expires in 10 minutes.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Mail size={13} className="text-indigo-400" /> Email Address
              </label>
              <Input
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(""); }}
                className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl"
                autoFocus
              />
              {error && <p className="text-red-400 text-xs pt-0.5">{error}</p>}
            </div>

            <Button type="submit" className="w-full font-semibold py-5 gap-2" disabled={loading}>
              {loading ? <><Loader2 size={15} className="animate-spin" /> Sending OTP…</> : <><Mail size={15} /> Send OTP</>}
            </Button>
          </form>

          <Button
            variant="ghost"
            className="w-full gap-2 text-slate-500 hover:text-slate-300"
            onClick={() => setLocation("/login")}
          >
            <ArrowLeft size={14} /> Back to Sign In
          </Button>
        </div>

        <p className="text-center text-[11px] text-slate-600 mt-8">
          &copy; {new Date().getFullYear()} The Subspot Pro | Powered by Nibir Nissan
        </p>
      </div>
    </div>
  );
}
