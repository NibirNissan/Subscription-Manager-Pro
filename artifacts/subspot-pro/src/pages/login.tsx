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
import { KeyRound, ArrowRight } from "lucide-react";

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
    <div className="min-h-screen flex" style={{ background: "#080c1a" }}>
      {/* ── Left: Login Form ── */}
      <div className="lg:w-[65%] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto flex flex-col justify-center items-center px-6 sm:px-12 py-12 relative overflow-hidden min-h-screen scrollbar-dark">
        {/* Background blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-1/4 left-1/3 w-72 h-72 bg-indigo-600/8 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-violet-600/6 rounded-full blur-3xl" />
        </div>

        <div className="w-full max-w-sm relative z-10">
          {/* Logo + branding */}
          <div className="flex flex-col items-center mb-10">
            <div
              className="w-16 h-16 rounded-2xl mb-5 flex items-center justify-center overflow-hidden"
              style={{ boxShadow: "0 0 40px 0 rgba(99,102,241,0.35)" }}
            >
              <img src={logoImg} alt="The Subspot Pro" className="w-16 h-16 object-contain" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white text-center">The Subspot Pro</h1>
            <p className="text-slate-500 text-sm mt-1.5 text-center">Sign in to your seller account</p>
          </div>

          {/* Form card */}
          <div
            className="rounded-2xl p-7"
            style={{
              background: "rgba(14,18,38,0.7)",
              border: "1px solid rgba(99,102,241,0.18)",
              backdropFilter: "blur(16px)",
              boxShadow: "0 0 60px -12px rgba(99,102,241,0.2)",
            }}
          >
            <div className="flex items-center gap-2.5 mb-6">
              <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
                <KeyRound size={13} className="text-indigo-400" />
              </div>
              <p className="text-white font-semibold text-sm">Account Sign In</p>
            </div>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-slate-400 text-xs uppercase tracking-wider font-semibold">Username</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="your_username"
                          data-testid="input-username"
                          className="bg-slate-900/60 border-slate-700/70 text-white placeholder:text-slate-600 rounded-xl h-11 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-slate-400 text-xs uppercase tracking-wider font-semibold">Password</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="••••••••••"
                          data-testid="input-password"
                          className="bg-slate-900/60 border-slate-700/70 text-white placeholder:text-slate-600 rounded-xl h-11 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full h-11 font-semibold text-sm gap-2 rounded-xl mt-2"
                  style={{
                    background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
                    boxShadow: "0 0 24px -4px rgba(99,102,241,0.5)",
                  }}
                  disabled={loginMutation.isPending}
                  data-testid="button-submit"
                >
                  {loginMutation.isPending ? (
                    "Signing in..."
                  ) : (
                    <>Sign In <ArrowRight size={15} /></>
                  )}
                </Button>
              </form>
            </Form>

            <div className="flex flex-col items-center gap-2 mt-5 pt-5 border-t border-slate-800/60">
              <button
                type="button"
                onClick={() => setLocation("/forgot-password")}
                className="text-indigo-400 hover:text-indigo-300 text-xs font-medium transition-colors"
              >
                Forgot your password?
              </button>
              <p className="text-slate-600 text-xs">
                New seller?{" "}
                <button
                  type="button"
                  onClick={() => setLocation("/register")}
                  className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors"
                >
                  Create an account →
                </button>
              </p>
            </div>
          </div>

          {/* Mobile feature showcase */}
          <FeatureShowcaseMobile />

          <p className="text-center text-[10px] text-slate-700 mt-6">
            &copy; {new Date().getFullYear()} The Subspot Pro &middot; Powered by Nibir Nissan
          </p>
        </div>
      </div>

      {/* ── Right: Feature Showcase (desktop only) ── */}
      <div className="hidden lg:block lg:w-[35%]">
        <FeatureShowcase />
      </div>

      <PWAInstallBanner />
    </div>
  );
}
