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
import { PWAInstallBanner } from "@/components/pwa-install-banner";
import { FeatureShowcase, FeatureShowcaseMobile } from "@/components/feature-showcase";
import { KeyRound, ArrowRight, ExternalLink } from "lucide-react";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const loginMutation = useLogin();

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

  return (
    <div
      className="min-h-screen flex relative overflow-hidden"
      style={{
        background: "linear-gradient(160deg, #05070f 0%, #090b1e 25%, #0d0828 55%, #080520 80%, #060410 100%)",
      }}
    >
      {/* ── Global neon grid overlay — covers the ENTIRE page ── */}
      <div
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(99,102,241,0.055) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,0.055) 1px,transparent 1px)",
          backgroundSize: "52px 52px",
        }}
      />

      {/* ── Neon ambient glow blobs ── */}
      {/* Top-right: violet/indigo burst */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          top: "-80px",
          right: "-80px",
          width: "480px",
          height: "480px",
          background: "radial-gradient(circle at 70% 30%, rgba(139,92,246,0.18) 0%, rgba(99,102,241,0.10) 40%, transparent 70%)",
          borderRadius: "50%",
          filter: "blur(32px)",
        }}
      />
      {/* Bottom-left: teal/cyan pulse */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          bottom: "-80px",
          left: "-80px",
          width: "440px",
          height: "440px",
          background: "radial-gradient(circle at 30% 70%, rgba(6,182,212,0.14) 0%, rgba(16,185,129,0.08) 40%, transparent 70%)",
          borderRadius: "50%",
          filter: "blur(36px)",
        }}
      />
      {/* Center-left soft fill (keeps form area from looking too flat) */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          top: "30%",
          left: "5%",
          width: "340px",
          height: "340px",
          background: "radial-gradient(circle, rgba(99,102,241,0.07) 0%, transparent 70%)",
          borderRadius: "50%",
          filter: "blur(24px)",
        }}
      />
      {/* Top-left corner edge accent */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          top: 0,
          left: 0,
          width: "2px",
          height: "160px",
          background: "linear-gradient(180deg, rgba(139,92,246,0.55), transparent)",
        }}
      />
      <div
        className="absolute pointer-events-none z-0"
        style={{
          top: 0,
          left: 0,
          width: "160px",
          height: "2px",
          background: "linear-gradient(90deg, rgba(139,92,246,0.55), transparent)",
        }}
      />
      {/* Bottom-right corner edge accent */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          bottom: 0,
          right: 0,
          width: "2px",
          height: "160px",
          background: "linear-gradient(0deg, rgba(6,182,212,0.45), transparent)",
        }}
      />
      <div
        className="absolute pointer-events-none z-0"
        style={{
          bottom: 0,
          right: 0,
          width: "160px",
          height: "2px",
          background: "linear-gradient(270deg, rgba(6,182,212,0.45), transparent)",
        }}
      />

      {/* ── Left: Login Form panel ── */}
      <div className="lg:w-[65%] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto flex flex-col justify-center items-center px-6 sm:px-12 py-12 relative z-10 min-h-screen scrollbar-dark">

        <div className="w-full max-w-sm">
          {/* Logo + branding */}
          <div className="flex flex-col items-center mb-10">
            <div
              className="w-16 h-16 rounded-2xl mb-5 flex items-center justify-center overflow-hidden"
              style={{
                boxShadow: "0 0 0 1px rgba(139,92,246,0.3), 0 0 40px 0 rgba(99,102,241,0.45), 0 0 80px -8px rgba(139,92,246,0.3)",
              }}
            >
              <img src={logoImg} alt="The Subspot Pro" className="w-16 h-16 object-contain" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white text-center">The Subspot Pro</h1>
            <p
              className="text-sm mt-1.5 text-center font-medium"
              style={{ color: "rgba(148,163,184,0.7)" }}
            >
              Sign in to your seller account
            </p>
          </div>

          {/* ── Glassmorphism form card ── */}
          <div
            className="rounded-2xl p-7"
            style={{
              background: "linear-gradient(135deg, rgba(14,18,38,0.82) 0%, rgba(10,13,30,0.78) 100%)",
              border: "1px solid rgba(99,102,241,0.22)",
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              boxShadow:
                "0 0 0 1px rgba(139,92,246,0.08), 0 8px 48px -12px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.04)",
            }}
          >
            {/* Card top neon accent line */}
            <div
              className="absolute left-7 right-7 top-0 h-[1px] rounded-full"
              style={{
                background: "linear-gradient(90deg, transparent 0%, rgba(139,92,246,0.6) 40%, rgba(99,102,241,0.6) 60%, transparent 100%)",
                marginTop: "-1px",
              }}
            />

            <div className="flex items-center gap-2.5 mb-6">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center"
                style={{
                  background: "rgba(99,102,241,0.15)",
                  border: "1px solid rgba(99,102,241,0.3)",
                  boxShadow: "0 0 12px -2px rgba(99,102,241,0.4)",
                }}
              >
                <KeyRound size={13} className="text-indigo-400" />
              </div>
              <p className="text-white font-semibold text-sm tracking-wide">Account Sign In</p>
            </div>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel
                        className="text-xs uppercase tracking-wider font-bold"
                        style={{ color: "rgba(165,180,252,0.8)" }}
                      >
                        Username
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="your_username"
                          data-testid="input-username"
                          className="rounded-xl h-11 text-white placeholder:text-slate-600 transition-all"
                          style={{
                            background: "rgba(8,10,22,0.7)",
                            border: "1px solid rgba(99,102,241,0.2)",
                            backdropFilter: "blur(8px)",
                          }}
                          onFocus={e => (e.currentTarget.style.border = "1px solid rgba(139,92,246,0.55)")}
                          onBlur={e => (e.currentTarget.style.border = "1px solid rgba(99,102,241,0.2)")}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs text-red-400" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel
                        className="text-xs uppercase tracking-wider font-bold"
                        style={{ color: "rgba(165,180,252,0.8)" }}
                      >
                        Password
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="••••••••••"
                          data-testid="input-password"
                          className="rounded-xl h-11 text-white placeholder:text-slate-600 transition-all"
                          style={{
                            background: "rgba(8,10,22,0.7)",
                            border: "1px solid rgba(99,102,241,0.2)",
                            backdropFilter: "blur(8px)",
                          }}
                          onFocus={e => (e.currentTarget.style.border = "1px solid rgba(139,92,246,0.55)")}
                          onBlur={e => (e.currentTarget.style.border = "1px solid rgba(99,102,241,0.2)")}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs text-red-400" />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full h-11 font-bold text-sm gap-2 rounded-xl mt-2 text-white tracking-wide"
                  style={{
                    background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
                    boxShadow: "0 0 32px -4px rgba(99,102,241,0.6), 0 0 0 1px rgba(139,92,246,0.3)",
                    letterSpacing: "0.03em",
                  }}
                  disabled={loginMutation.isPending}
                  data-testid="button-submit"
                >
                  {loginMutation.isPending ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Signing in…
                    </span>
                  ) : (
                    <>Sign In <ArrowRight size={15} /></>
                  )}
                </Button>
              </form>
            </Form>

            <div
              className="flex flex-col items-center gap-2.5 mt-5 pt-5"
              style={{ borderTop: "1px solid rgba(99,102,241,0.12)" }}
            >
              <button
                type="button"
                onClick={() => setLocation("/forgot-password")}
                className="text-xs font-semibold transition-all"
                style={{ color: "rgba(165,180,252,0.75)" }}
                onMouseEnter={e => (e.currentTarget.style.color = "#a5b4fc")}
                onMouseLeave={e => (e.currentTarget.style.color = "rgba(165,180,252,0.75)")}
              >
                Forgot your password?
              </button>
              <p className="text-xs" style={{ color: "rgba(100,116,139,0.8)" }}>
                New seller?{" "}
                <button
                  type="button"
                  onClick={() => setLocation("/register")}
                  className="font-bold transition-all"
                  style={{ color: "#818cf8" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "#a5b4fc")}
                  onMouseLeave={e => (e.currentTarget.style.color = "#818cf8")}
                >
                  Create an account →
                </button>
              </p>
            </div>
          </div>

          {/* Mobile feature showcase */}
          <FeatureShowcaseMobile />

          <p className="text-center text-[10px] mt-6" style={{ color: "rgba(51,65,85,0.9)" }}>
            &copy; {new Date().getFullYear()} The Subspot Pro &middot; Powered by Nibir Nissan
          </p>
        </div>
      </div>

      {/* ── Right: Feature Showcase (desktop only) ── */}
      <div className="hidden lg:flex lg:flex-col lg:w-[35%] relative z-10 pt-8 px-6">
        {/* Customer Portal CTA */}
        <div className="flex justify-center mb-6">
          <a
            href="https://portal.thesubspot.com/portal/subspot"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-5 py-2.5 rounded-2xl text-sm font-semibold transition-all group"
            style={{
              background: "linear-gradient(135deg, rgba(14,18,38,0.80) 0%, rgba(10,13,30,0.75) 100%)",
              border: "1px solid rgba(99,102,241,0.32)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              boxShadow: "0 0 0 1px rgba(139,92,246,0.08), 0 6px 28px -6px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.05)",
              color: "rgba(165,180,252,0.90)",
            }}
            onMouseEnter={e => {
              const el = e.currentTarget as HTMLAnchorElement;
              el.style.borderColor = "rgba(139,92,246,0.55)";
              el.style.boxShadow = "0 0 0 1px rgba(139,92,246,0.15), 0 6px 36px -4px rgba(139,92,246,0.45), inset 0 1px 0 rgba(255,255,255,0.07)";
              el.style.color = "#c4b5fd";
            }}
            onMouseLeave={e => {
              const el = e.currentTarget as HTMLAnchorElement;
              el.style.borderColor = "rgba(99,102,241,0.32)";
              el.style.boxShadow = "0 0 0 1px rgba(139,92,246,0.08), 0 6px 28px -6px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.05)";
              el.style.color = "rgba(165,180,252,0.90)";
            }}
          >
            <ExternalLink size={14} className="opacity-70 group-hover:opacity-100 transition-opacity shrink-0" />
            <span>Are you a Customer?</span>
            <span
              className="text-[10px] font-medium px-2 py-0.5 rounded-full ml-0.5"
              style={{
                background: "rgba(99,102,241,0.18)",
                border: "1px solid rgba(99,102,241,0.28)",
                color: "rgba(165,180,252,0.75)",
              }}
            >
              Go to Portal →
            </span>
          </a>
        </div>

        {/* Feature list fills remaining space */}
        <div className="flex-1 overflow-y-auto">
          <FeatureShowcase />
        </div>
      </div>

      <PWAInstallBanner />
    </div>
  );
}
