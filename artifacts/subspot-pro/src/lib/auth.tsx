import { createContext, useContext, ReactNode, useEffect } from "react";
import { useGetMe } from "@workspace/api-client-react";
import { useLocation } from "wouter";

interface User {
  id: string;
  username: string;
  role: string;
  displayName: string;
  businessName: string;
  logoUrl: string;
  phone: string;
  email: string;
  isSuperAdmin: boolean;
  planStatus: "trial" | "active" | "expired";
  planType: "trial" | "starter" | "standard" | "yearly" | "custom";
  trialEndsAt: string | null;
  planEndsAt: string | null;
  paymentStatus: "none" | "pending" | "denied";
  paymentDenialReason: string;
  permissions: string[];
  isViewOnly?: boolean;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
});

export function getAuthToken(): string | null {
  return localStorage.getItem("auth_token");
}

export function setAuthToken(token: string): void {
  localStorage.setItem("auth_token", token);
}

export function clearAuthToken(): void {
  localStorage.removeItem("auth_token");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const token = getAuthToken();
  const { data: user, isLoading, error } = useGetMe({
    query: {
      retry: false,
      enabled: !!token,
    },
  });

  const isPublicRoute = (location === "/" && !token) || location === "/welcome" || location === "/shop" || location.startsWith("/shop/") || location === "/login" || location === "/register" || location === "/check-status" || location === "/status" || location === "/customer-portal" || location === "/customer" || location === "/customer/" || location === "/client" || location === "/client/" || location === "/portal" || location.startsWith("/portal/") || location === "/forgot-password" || location === "/verify-otp" || location === "/reset-password" || location === "/pricing" || location === "/payment" || location.startsWith("/payment");

  useEffect(() => {
    if (!token && !isPublicRoute) {
      setLocation("/login");
    }
  }, [token, isPublicRoute, setLocation]);

  useEffect(() => {
    if (!isLoading && error && !isPublicRoute) {
      clearAuthToken();
      setLocation("/login");
    }
  }, [isLoading, error, isPublicRoute, setLocation]);

  useEffect(() => {
    if (!isLoading && user && !isPublicRoute) {
      const u = user as any;
      if ((u.paymentStatus === "pending" || u.paymentStatus === "denied") && !u.isSuperAdmin) {
        setLocation("/payment");
        return;
      }
      if (u.planStatus === "expired" && location !== "/pricing") {
        setLocation("/pricing");
      }
    }
  }, [isLoading, user, isPublicRoute, location, setLocation]);

  if (!token && !isPublicRoute) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ user: (user as User) || null, isLoading: !token ? false : isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
