import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { ArrowLeft, Loader2, Lock, CheckCircle2, Eye, EyeOff } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function ResetPassword() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const email = sessionStorage.getItem("otp_email") || "";
  const resetToken = sessionStorage.getItem("otp_token") || "";
  const verified = sessionStorage.getItem("otp_verified") === "true";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!email || !verified || !resetToken) setLocation("/forgot-password");
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, resetToken, newPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Reset failed. Please try again."); return; }
      setDone(true);
      sessionStorage.removeItem("otp_email");
      sessionStorage.removeItem("otp_token");
      sessionStorage.removeItem("otp_verified");
      toast({ title: "Password Reset!", description: "You can now sign in with your new password." });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 relative overflow-hidden">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/8 rounded-full blur-3xl" />
        </div>
        <div className="w-full max-w-md relative z-10 text-center">
          <div className="w-20 h-20 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-6 shadow-xl shadow-emerald-500/20">
            <CheckCircle2 size={36} className="text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Password Reset!</h1>
          <p className="text-slate-400 text-sm mb-8">Your password has been updated successfully. Sign in with your new password.</p>
          <Button className="w-full font-semibold py-5 gap-2 text-base max-w-xs mx-auto" onClick={() => setLocation("/login")}>
            Sign In Now
          </Button>
          <p className="text-center text-[11px] text-slate-600 mt-8">
            &copy; {new Date().getFullYear()} The Subspot Pro | Powered by Nibir Nissan
          </p>
        </div>
      </div>
    );
  }

  const strength = password.length >= 8 && /[A-Z]/.test(password) && /\d/.test(password) ? "strong"
    : password.length >= 6 ? "medium" : password.length > 0 ? "weak" : "";

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-600/8 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-8">
          <img src={logoImg} alt="The Subspot Pro" className="w-16 h-16 rounded-2xl object-contain mb-4 shadow-xl shadow-indigo-500/20" />
          <h1 className="text-2xl font-bold tracking-tight text-white">New Password</h1>
          <p className="text-slate-400 mt-2 text-sm text-center">Choose a strong password for your account.</p>
        </div>

        <div className="glass-card rounded-2xl shadow-2xl p-8 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Lock size={13} className="text-indigo-400" /> New Password
              </label>
              <div className="relative">
                <Input
                  type={showPwd ? "text" : "password"}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                  className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl pr-10"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>

              {/* Strength bar */}
              {password.length > 0 && (
                <div className="flex gap-1.5 items-center">
                  {["weak", "medium", "strong"].map((level) => (
                    <div
                      key={level}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        strength === "strong" ? "bg-emerald-500"
                          : strength === "medium" && level !== "strong" ? "bg-amber-500"
                          : strength === "weak" && level === "weak" ? "bg-red-500"
                          : "bg-slate-700"
                      }`}
                    />
                  ))}
                  <span className={`text-[10px] font-semibold uppercase ml-1 ${
                    strength === "strong" ? "text-emerald-400"
                      : strength === "medium" ? "text-amber-400"
                      : "text-red-400"
                  }`}>{strength}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Lock size={13} className="text-indigo-400" /> Confirm Password
              </label>
              <div className="relative">
                <Input
                  type={showConfirm ? "text" : "password"}
                  placeholder="Repeat your password"
                  value={confirm}
                  onChange={(e) => { setConfirm(e.target.value); setError(""); }}
                  className={`bg-slate-800/50 text-white placeholder:text-slate-500 rounded-xl pr-10 border-slate-700/60 ${
                    confirm && password !== confirm ? "border-red-500/60" : confirm && password === confirm ? "border-emerald-500/60" : ""
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {confirm && password !== confirm && (
                <p className="text-red-400 text-xs">Passwords do not match.</p>
              )}
              {confirm && password === confirm && (
                <p className="text-emerald-400 text-xs flex items-center gap-1">
                  <CheckCircle2 size={12} /> Passwords match
                </p>
              )}
            </div>

            {error && <p className="text-red-400 text-xs">{error}</p>}

            <Button
              type="submit"
              className="w-full font-semibold py-5 gap-2 text-base mt-2"
              disabled={loading || !password || !confirm}
            >
              {loading ? <><Loader2 size={15} className="animate-spin" /> Resetting…</> : <><Lock size={15} /> Reset Password</>}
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
