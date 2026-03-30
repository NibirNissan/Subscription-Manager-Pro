import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth, clearAuthToken } from "@/lib/auth";
import { LayoutDashboard, Users, CircleDollarSign, LogOut } from "lucide-react";
import { useLogout } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const logout = useLogout();

  const handleLogout = async () => {
    try { await logout.mutateAsync(undefined); } catch {}
    clearAuthToken();
    window.location.href = "/login";
  };

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "employee"] },
    { href: "/finance", label: "Finance", icon: CircleDollarSign, roles: ["admin"] },
    { href: "/customers", label: "Customers", icon: Users, roles: ["admin"] },
  ];

  if (!user) return null;

  return (
    <div className="flex h-screen bg-muted/40">
      {/* Sidebar */}
      <aside className="w-64 bg-sidebar flex flex-col border-r border-sidebar-border">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center">
              <span className="font-bold text-primary-foreground text-sm">SP</span>
            </div>
            <span className="text-lg font-bold text-sidebar-foreground">Subspot Pro</span>
          </div>
        </div>

        <div className="flex-1 px-4 py-6 flex flex-col gap-1 overflow-y-auto">
          {navItems
            .filter((item) => item.roles.includes(user.role))
            .map((item) => {
              const isActive = location === item.href;
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"}`}>
                  <Icon size={18} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
        </div>

        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-sm font-medium text-sidebar-foreground">{user.displayName}</span>
              <span className="text-xs text-sidebar-foreground/60 capitalize">{user.role}</span>
            </div>
            <Button variant="ghost" size="icon" onClick={handleLogout} className="text-sidebar-foreground hover:bg-sidebar-accent" title="Logout">
              <LogOut size={18} />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
