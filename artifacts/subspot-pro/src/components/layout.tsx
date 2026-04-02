import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth, clearAuthToken, setAuthToken } from "@/lib/auth";
import { LayoutDashboard, Users, CircleDollarSign, LogOut, Menu, X, Tag, ShoppingBag, UserCog, Globe, Settings, LayoutGrid, Trash2, BookOpen, ShieldCheck } from "lucide-react";
import { useLogout } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { useQueryClient } from "@tanstack/react-query";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const logout = useLogout();
  const qc = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminToken] = useState(() => localStorage.getItem("saas_admin_token"));

  useEffect(() => {
    setSidebarOpen(false);
  }, [location]);

  function handleReturnToAdmin() {
    if (!adminToken) return;
    localStorage.removeItem("saas_admin_token");
    setAuthToken(adminToken);
    qc.clear();
    setLocation("/saas-network");
    window.location.reload();
  }

  const handleLogout = async () => {
    try { await logout.mutateAsync(undefined); } catch {}
    clearAuthToken();
    window.location.href = "/login";
  };

  if (!user) return null;

  const isSuperAdmin = (user as any).isSuperAdmin;
  const businessName = user.businessName || "Subspot Pro";
  const logoUrl = user.logoUrl || "";

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "employee"] },
    { href: "/finance", label: "Finance", icon: CircleDollarSign, roles: ["admin"] },
    { href: "/customers", label: "Customers", icon: Users, roles: ["admin"] },
    { href: "/admin/categories", label: "Categories", icon: LayoutGrid, roles: ["admin"] },
    { href: "/manage-pricing", label: "Manage Pricing", icon: Tag, roles: ["admin"] },
    { href: "/shop-manager", label: "Shop Manager", icon: ShoppingBag, roles: ["admin"] },
    { href: "/manage-employees", label: "Employees", icon: UserCog, roles: ["admin"] },
    ...(isSuperAdmin ? [{ href: "/saas-network", label: "SaaS Network", icon: Globe, roles: ["admin"] }] : []),
    { href: "/branding-settings", label: "Branding Settings", icon: Settings, roles: ["admin"] },
    { href: "/admin/knowledge-base", label: "AI Support", icon: BookOpen, roles: ["admin"] },
    { href: "/admin/trash", label: "Trash", icon: Trash2, roles: ["admin"] },
  ];

  return (
    <div className="flex h-screen bg-background">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`
        fixed inset-y-0 left-0 z-50 w-64 glass-sidebar border-r border-slate-800/50 flex flex-col
        transform transition-transform duration-200 ease-in-out
        lg:relative lg:translate-x-0 lg:z-auto
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-800/50">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            {logoUrl ? (
              <img src={logoUrl} alt={businessName} className="w-9 h-9 rounded-lg object-contain shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
            ) : (
              <img src={logoImg} alt={businessName} className="w-9 h-9 rounded-lg object-contain shrink-0" />
            )}
            <span className="text-base font-bold text-white tracking-tight truncate">{businessName}</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-slate-400 hover:text-white hover:bg-slate-800/50 h-8 w-8 shrink-0"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </Button>
        </div>

        <div className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
          {navItems
            .filter((item) => item.roles.includes(user.role))
            .map((item) => {
              const isActive = location === item.href;
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 ${isActive ? "bg-indigo-500/15 text-indigo-300 font-medium border border-indigo-500/20" : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"}`}>
                  <Icon size={18} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
        </div>

        <div className="p-3 border-t border-slate-800/50">
          <div className="flex items-center justify-between">
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-slate-200 truncate">{user.displayName}</span>
              <span className="text-xs text-slate-500 capitalize">{user.role}</span>
            </div>
            <Button variant="ghost" size="icon" onClick={handleLogout} className="text-slate-400 hover:text-red-400 hover:bg-red-500/10 shrink-0" title="Logout">
              <LogOut size={18} />
            </Button>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-800/30 text-center">
          <p className="text-[10px] text-slate-600 leading-relaxed">&copy; {new Date().getFullYear()} {businessName}</p>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 glass border-b border-slate-800/50 flex items-center px-4 lg:hidden shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-slate-400"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </Button>
          <Link href="/" className="flex items-center gap-2 ml-3 min-w-0">
            {logoUrl ? (
              <img src={logoUrl} alt={businessName} className="w-7 h-7 rounded-lg object-contain shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
            ) : (
              <img src={logoImg} alt={businessName} className="w-7 h-7 rounded-lg object-contain shrink-0" />
            )}
            <span className="font-semibold text-white truncate">{businessName}</span>
          </Link>
        </header>

        {adminToken && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-amber-300">
              <ShieldCheck size={14} className="shrink-0" />
              <span className="text-xs font-medium">
                You are viewing as <strong>{user?.businessName || user?.displayName}</strong> — Super Admin mode
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleReturnToAdmin}
              className="h-6 text-[11px] px-2.5 border-amber-500/40 text-amber-300 hover:bg-amber-500/10 shrink-0"
            >
              ← Return to Super Admin
            </Button>
          </div>
        )}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
