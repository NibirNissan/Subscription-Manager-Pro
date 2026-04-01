import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { ArrowLeft, Loader2, KeyRound, RefreshCw, Mail } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");
const OTP_LENGTH = 6;

export default function VerifyOtp() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const email = sessionStorage.getItem("otp_email") || "";
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [countdown, setCountdown] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!email) setLocation("/forgot-password");
  }, [email]);

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdown]);

  function handleDigitChange(idx: number, val: string) {
    const clean = val.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    setError("");
    if (clean && idx < OTP_LENGTH - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && idx > 0) inputRefs.current[idx - 1]?.focus();
    if (e.key === "ArrowRight" && idx < OTP_LENGTH - 1) inputRefs.current[idx + 1]?.focus();
  }

  function handlePaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = Array(OTP_LENGTH).fill("");
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  }

  const otp = digits.join("");
  const isComplete = otp.length === OTP_LENGTH;

  async function handleVerify() {
    if (!isComplete) { setError("Please enter all 6 digits."); return; }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Invalid OTP."); return; }
      sessionStorage.setItem("otp_verified", "true");
      sessionStorage.setItem("otp_token", data.resetToken);
      toast({ title: "OTP Verified!", description: "Now set your new password." });
      setLocation("/reset-password");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (countdown > 0) return;
    setResending(true);
    setError("");
    try {
      const res = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Could not resend OTP."); return; }
      toast({ title: "OTP Resent!", description: "Check your inbox for a new code." });
      setDigits(Array(OTP_LENGTH).fill(""));
      setCountdown(60);
      inputRefs.current[0]?.focus();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setResending(false);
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
          <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-4 shadow-xl shadow-indigo-500/20">
            <KeyRound size={28} className="text-indigo-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Enter OTP</h1>
          <p className="text-slate-400 mt-2 text-sm text-center">
            We sent a 6-digit code to<br />
            <span className="text-indigo-300 font-medium">{email}</span>
          </p>
        </div>

        <div className="glass-card rounded-2xl shadow-2xl p-8 space-y-6">

          {/* OTP digit boxes */}
          <div className="flex justify-center gap-2 sm:gap-3">
            {Array.from({ length: OTP_LENGTH }).map((_, idx) => (
              <input
                key={idx}
                ref={(el) => { inputRefs.current[idx] = el; }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digits[idx]}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                onFocus={(e) => e.target.select()}
                className={`
                  w-11 h-14 sm:w-12 sm:h-16 text-center text-xl sm:text-2xl font-bold rounded-xl border-2 outline-none
                  bg-slate-800/60 text-white transition-all duration-150 caret-transparent
                  ${digits[idx]
                    ? "border-indigo-500 bg-indigo-500/10 shadow-md shadow-indigo-500/20"
                    : "border-slate-700 focus:border-indigo-400 focus:bg-slate-800"
                  }
                  ${error ? "border-red-500/60" : ""}
                `}
              />
            ))}
          </div>

          {error && (
            <p className="text-red-400 text-xs text-center">{error}</p>
          )}

          <Button
            className="w-full font-semibold py-5 gap-2 text-base"
            onClick={handleVerify}
            disabled={loading || !isComplete}
          >
            {loading ? <><Loader2 size={15} className="animate-spin" /> Verifying…</> : <><KeyRound size={15} /> Verify OTP</>}
          </Button>

          <div className="flex flex-col items-center gap-3 pt-1">
            <p className="text-slate-500 text-xs">Didn't receive the code?</p>
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 text-slate-400 hover:text-white"
              onClick={handleResend}
              disabled={resending || countdown > 0}
            >
              {resending ? (
                <><Loader2 size={13} className="animate-spin" /> Resending…</>
              ) : countdown > 0 ? (
                <><RefreshCw size={13} /> Resend in {countdown}s</>
              ) : (
                <><Mail size={13} /> Resend OTP</>
              )}
            </Button>

            <Button
              variant="ghost"
              className="gap-2 text-slate-500 hover:text-slate-300 w-full"
              onClick={() => setLocation("/forgot-password")}
            >
              <ArrowLeft size={14} /> Change Email
            </Button>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-600 mt-8">
          &copy; {new Date().getFullYear()} The Subspot Pro | Powered by Nibir Nissan
        </p>
      </div>
    </div>
  );
}
