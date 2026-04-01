import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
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
import { setAuthToken } from "@/lib/auth";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { ArrowLeft, Loader2, Phone, ShieldCheck } from "lucide-react";
import { PWAInstallBanner } from "@/components/pwa-install-banner";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const loginMutation = useLogin();

  const [mode, setMode] = useState<"admin" | "customer">("admin");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState("");

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = async (data: LoginFormValues) => {
    try {
      const result = await loginMutation.mutateAsync({ data });
      const token = (result as any).token;
      if (token) setAuthToken(token);
      window.location.href = "/";
    } catch (error: any) {
      toast({
        title: "Login Failed",
        description: error?.data?.error || "Invalid username or password",
        variant: "destructive",
      });
    }
  };

  const handleCustomerAccess = async () => {
    const trimmed = customerPhone.replace(/\s+/g, "");
    if (!trimmed || trimmed.length < 6) {
      setCustomerError("Please enter a valid WhatsApp number.");
      return;
    }
    setCustomerError("");
    setCustomerLoading(true);
    try {
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      const res = await fetch(`${base}/api/subscriptions/check-status?phone=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (data.found && data.subscriptions?.length > 0) {
        sessionStorage.setItem("customer_phone", trimmed);
        sessionStorage.setItem("customer_name", data.subscriptions[0].customerName || "");
        setLocation("/customer-portal");
      } else {
        setCustomerError("No subscription found for this number. Please contact support.");
      }
    } catch {
      setCustomerError("Something went wrong. Please try again.");
    } finally {
      setCustomerLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-600/8 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-8">
          <img src={logoImg} alt="The Subspot Pro" className="w-20 h-20 rounded-2xl object-contain mb-4 shadow-xl shadow-indigo-500/20" />
          <h1 className="text-3xl font-bold tracking-tight text-white">The Subspot Pro</h1>
          <p className="text-slate-400 mt-2">
            {mode === "admin" ? "Sign in to your account" : "Check your subscription"}
          </p>
        </div>

        <div className="glass-card rounded-2xl shadow-2xl p-8">
          {mode === "admin" ? (
            <>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="username"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-slate-300">Username</FormLabel>
                        <FormControl>
                          <Input placeholder="Enter username" data-testid="input-username" className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-slate-300">Password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Enter password" data-testid="input-password" className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full font-semibold text-lg py-5" disabled={loginMutation.isPending} data-testid="button-submit">
                    {loginMutation.isPending ? "Signing in..." : "Sign In"}
                  </Button>
                </form>
              </Form>

              <div className="mt-5 pt-5 border-t border-slate-800/60">
                <p className="text-center text-xs text-slate-500 mb-3">Are you a customer?</p>
                <Button
                  variant="outline"
                  className="w-full gap-2 border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/10 hover:text-indigo-200 hover:border-indigo-400/60"
                  onClick={() => { setMode("customer"); setCustomerError(""); setCustomerPhone(""); }}
                >
                  <Phone size={16} />
                  Check My Subscription
                </Button>
              </div>

              <p className="text-center text-xs text-slate-600 mt-4">
                New seller?{" "}
                <button
                  type="button"
                  onClick={() => setLocation("/register")}
                  className="text-indigo-400 hover:text-indigo-300 font-medium"
                >
                  Create an account
                </button>
              </p>
            </>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-white font-semibold text-sm">Customer Access</p>
                  <p className="text-slate-500 text-xs">No password needed — enter your WhatsApp number</p>
                </div>
              </div>

              <div className="rounded-lg bg-amber-500/8 border border-amber-500/20 px-3 py-2.5">
                <p className="text-amber-400/90 text-xs leading-relaxed">
                  <span className="font-semibold">Default portal only.</span> If your seller sent you a custom link (e.g. <span className="font-mono">/portal/their-name</span>), use that link instead.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300 text-sm font-medium">WhatsApp Number</label>
                <Input
                  placeholder="e.g. 01712345678"
                  value={customerPhone}
                  onChange={(e) => { setCustomerPhone(e.target.value); setCustomerError(""); }}
                  onKeyDown={(e) => e.key === "Enter" && handleCustomerAccess()}
                  className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl"
                  autoFocus
                />
                {customerError && <p className="text-red-400 text-xs pt-0.5">{customerError}</p>}
              </div>

              <Button
                className="w-full font-semibold py-5 gap-2"
                onClick={handleCustomerAccess}
                disabled={customerLoading}
              >
                {customerLoading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                {customerLoading ? "Checking..." : "View My Subscription"}
              </Button>

              <Button
                variant="ghost"
                className="w-full gap-2 text-slate-500 hover:text-slate-300"
                onClick={() => { setMode("admin"); setCustomerError(""); setCustomerPhone(""); }}
              >
                <ArrowLeft size={14} /> Back to Admin Login
              </Button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-600 mt-8">&copy; 2026 The Subspot Pro | Powered by Nibir Nissan</p>
      </div>

      <PWAInstallBanner />
    </div>
  );
}
