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
    <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-600/8 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-8">
          <img src={logoImg} alt="The Subspot Pro" className="w-20 h-20 rounded-2xl object-contain mb-4 shadow-xl shadow-indigo-500/20" />
          <h1 className="text-3xl font-bold tracking-tight text-white">The Subspot Pro</h1>
          <p className="text-slate-400 mt-2">Sign in to your account</p>
        </div>

        <div className="glass-card rounded-2xl shadow-2xl p-8">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-slate-300">Username</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter username"
                        data-testid="input-username"
                        className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl"
                        {...field}
                      />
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
                      <Input
                        type="password"
                        placeholder="Enter password"
                        data-testid="input-password"
                        className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full font-semibold text-lg py-5"
                disabled={loginMutation.isPending}
                data-testid="button-submit"
              >
                {loginMutation.isPending ? "Signing in..." : "Sign In"}
              </Button>
            </form>
          </Form>

          <div className="flex flex-col items-center gap-2 mt-6">
            <button
              type="button"
              onClick={() => setLocation("/forgot-password")}
              className="text-indigo-400 hover:text-indigo-300 text-xs font-medium transition-colors"
            >
              Forgot your password?
            </button>
            <p className="text-center text-xs text-slate-600">
              New seller?{" "}
              <button
                type="button"
                onClick={() => setLocation("/register")}
                className="text-indigo-400 hover:text-indigo-300 font-medium"
              >
                Create an account
              </button>
            </p>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-600 mt-8">
          &copy; {new Date().getFullYear()} The Subspot Pro | Powered by Nibir Nissan
        </p>
      </div>

      <PWAInstallBanner />
    </div>
  );
}
