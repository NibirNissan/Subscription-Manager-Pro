import { InstallLink } from "@/components/pwa-install";
import { Smartphone } from "lucide-react";
import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth, clearAuthToken, setAuthToken, getAuthToken } from "@/lib/auth";
import {
  LayoutDashboard, Users, CircleDollarSign, LogOut, Menu, X, Tag,
  ShoppingBag, UserCog, Globe, KeyRound, Settings, LayoutGrid, Trash2, BookOpen,
  ShieldCheck, Lock, Zap, Star, MessageSquarePlus, Clock, Receipt, Wallet,
  Bot, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { useLogout } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { CurrencyToggle } from "@/components/currency-toggle";
import { AnnouncementBar } from "@/components/announcement-bar";

function fetchPaymentSummary() {
  const token = getAuthToken();
  return fetch(
    `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/customer-payments/summary`,
    { headers: { Authorization: `Bearer ${token}` } }
  ).then(r => r.ok ? r.json() : { pending: 0 });
}

function fetchUnreadFR() {
  const token = getAuthToken();
  return fetch(
    `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/saas/feature-requests/unread-count`,
    { headers: { Authorization: `Bearer ${token}` } }
  ).then(r => r.ok ? r.json() : { count: 0 });
}

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const logout = useLogout();
  const qc = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Desktop only: hide the whole sidebar for a full-width page. Remembered on this browser.
  const [desktopHidden, setDesktopHidden] = useState(() => localStorage.getItem("sidebar_hidden") === "1");
  const toggleDesktopSidebar = () => {
    setDesktopHidden(h => {
      localStorage.setItem("sidebar_hidden", h ? "0" : "1");
      return !h;
    });
  };
  useEffect(() => {
    // Ctrl+B / Cmd+B toggles the sidebar on desktop.
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        e.preventDefault();
        toggleDesktopSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [adminToken] = useState(() => localStorage.getItem("saas_admin_token"));
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [lockedFeatureName, setLockedFeatureName] = useState("");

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

  // Hooks must run before any early return (otherwise React error #310
  // when the user finishes loading after the first render).
  const isSuperAdmin = Boolean((user as any)?.isSuperAdmin);
  // Main account, or one of its employees: owner-only pages can be shown.
  const ownerIsSuper = isSuperAdmin || (user?.role === "employee" && Boolean((user as any)?.sellerIsSuperAdmin));
  const { data: frUnread } = useQuery<{ count: number }>({
    queryKey: ["fr-unread-count"],
    queryFn: fetchUnreadFR,
    enabled: isSuperAdmin,
    refetchInterval: 60000,
  });

  const { data: paySummary } = useQuery<{ pending: number }>({
    queryKey: ["customer-payments-summary"],
    queryFn: fetchPaymentSummary,
    enabled: isSuperAdmin,
    refetchInterval: 60000,
  });

  if (!user) return null;

  const planStatus = (user as any).planStatus || "trial";
  const planType = (user as any).planType || "trial";
  const isPro = planStatus === "active" || ownerIsSuper;
  const frUnreadCount = frUnread?.count ?? 0;
  const businessName = user.businessName || "Subspot Pro";
  const logoUrl = user.logoUrl || "";

  const planEndsAt = (user as any).planEndsAt ? new Date((user as any).planEndsAt) : null;
  const daysLeft = planEndsAt ? Math.max(0, Math.ceil((planEndsAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : 0;
  const trialPercent = planStatus === "trial" ? Math.max(5, Math.round((daysLeft / 30) * 100)) : 0;

  const planTotalDays = planType === "standard" ? 180 : planType === "yearly" ? 365 : planType === "custom" ? 365 : 30;
  const planPercent = planStatus === "active" ? Math.min(100, Math.max(4, Math.round((daysLeft / planTotalDays) * 100))) : 0;
  const planLabel = planType === "starter" ? "Monthly" : planType === "standard" ? "Standard 6M" : planType === "yearly" ? "Enterprise" : planType === "custom" ? "Custom" : "Active";
  const planExpiryStr = planEndsAt ? planEndsAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const planNearExpiry = planStatus === "active" && daysLeft <= 7;

  const empPerms: string[] = (user?.permissions as string[]) || [];
  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "employee"], pro: false, permission: null },
    { href: "/finance", label: "Finance", icon: CircleDollarSign, roles: ["admin"], pro: false, permission: "finance" },
    { href: "/customers", label: "Customers", icon: Users, roles: ["admin"], pro: false, permission: "customers" },
    ...(ownerIsSuper ? [{ href: "/admin/customer-payments", label: "Payments", icon: Wallet, roles: ["admin"], pro: false, permission: "payments" }] : []),
    { href: "/admin/categories", label: "Categories", icon: LayoutGrid, roles: ["admin"], pro: false, permission: "categories" },
    { href: "/manage-pricing", label: "Manage Pricing", icon: Tag, roles: ["admin"], pro: false, permission: "pricing" },
    { href: "/shop-manager", label: "Shop Manager", icon: ShoppingBag, roles: ["admin"], pro: true, permission: "shop" },
    { href: "/manage-employees", label: "Employees", icon: UserCog, roles: ["admin"], pro: true, permission: null },
    ...(ownerIsSuper ? [{ href: "/saas-network", label: "SaaS Network", icon: Globe, roles: ["admin"], pro: false, permission: "saas" }] : []),
    { href: "/admin/whatsapp-bot", label: "WhatsApp Bot", icon: Bot, roles: ["admin"], pro: false, permission: "whatsapp_bot" },
    ...(ownerIsSuper ? [{ href: "/admin/netflix-code", label: "Netflix Code", icon: KeyRound, roles: ["admin"], pro: false, permission: "netflix_code" }] : []),
    { href: "/branding-settings", label: "Settings", icon: Settings, roles: ["admin"], pro: false, permission: "settings" },
    // AI Support (/admin/knowledge-base) hidden from the menu for now; page and data are kept.
    { href: "/feature-requests", label: "Feature Requests", icon: MessageSquarePlus, roles: ["admin"], pro: true, permission: "feature_requests" },
    { href: "/billing-history", label: "Billing History", icon: Receipt, roles: ["admin"], pro: false, permission: "billing" },
    { href: "/admin/trash", label: "Trash", icon: Trash2, roles: ["admin"], pro: false, permission: "trash" },
  ];

  function handleNavClick(item: typeof navItems[0], e: React.MouseEvent) {
    if (item.pro && !isPro) {
      e.preventDefault();
      setLockedFeatureName(item.label);
      setUpgradeModalOpen(true);
    }
  }

  return (
    <div style={{ display: "contents" }}>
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
        ${desktopHidden ? 'lg:hidden' : ''}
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
            className="hidden lg:inline-flex text-slate-400 hover:text-white hover:bg-slate-800/50 h-8 w-8 shrink-0"
            onClick={toggleDesktopSidebar}
            title="Hide sidebar (Ctrl+B)"
            aria-label="Hide sidebar"
          >
            <PanelLeftClose size={18} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-slate-400 hover:text-white hover:bg-slate-800/50 h-8 w-8 shrink-0"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </Button>
        </div>

        <div className="flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto">
          {navItems
            .filter((item) => item.roles.includes(user.role) || (user.role === "employee" && (item.permission && (isViewOnly || empPerms.includes(item.permission)))))
            .map((item) => {
              const isActive = location === item.href;
              const Icon = item.icon;
              const isLocked = item.pro && !isPro;

              if (isLocked) {
                return (
                  <button
                    key={item.href}
                    onClick={(e) => handleNavClick(item, e)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 text-slate-600 hover:text-slate-500 hover:bg-slate-800/20 border border-transparent opacity-70 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Icon size={18} />
                      <span className="text-sm">{item.label}</span>
                    </div>
                    <Lock size={12} className="text-slate-600 shrink-0" />
                  </button>
                );
              }

              const badgeCount = item.href === "/saas-network" ? frUnreadCount : item.href === "/admin/customer-payments" ? (paySummary?.pending ?? 0) : 0;
              const showFrBadge = badgeCount > 0 && !isActive;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 ${isActive ? "bg-indigo-500/15 text-indigo-300 font-medium border border-indigo-500/20" : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"}`}
                >
                  <div className="flex items-center gap-3">
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </div>
                  {showFrBadge && (
                    <span className="min-w-[18px] h-[18px] rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 px-1" style={{ background: "#ef4444" }}>
                      {badgeCount > 9 ? "9+" : badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
        </div>

        {planStatus === "trial" && !isSuperAdmin && user.role !== "employee" && (
          <div className="mx-3 mb-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Clock size={12} className="text-amber-400 shrink-0" />
                <p className="text-amber-300 text-xs font-semibold">Trial — {daysLeft}d left</p>
              </div>
              <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-[9px] px-1 py-0 border">FREE</Badge>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5 mb-2 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                style={{ width: `${trialPercent}%` }}
              />
            </div>
            <Link href="/pricing">
              <Button size="sm" className="w-full h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1 animate-pulse">
                <Zap size={11} /> Upgrade Now
              </Button>
            </Link>
          </div>
        )}

        {planStatus === "active" && !isSuperAdmin && user.role !== "employee" && (
          <div className={`mx-3 mb-2 rounded-xl border p-3 ${planNearExpiry ? "border-red-500/30 bg-red-500/5" : "border-indigo-500/20 bg-indigo-500/5"}`}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5">
                <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${planNearExpiry ? "bg-red-400 animate-pulse" : "bg-emerald-400"}`} />
                <p className={`text-xs font-semibold ${planNearExpiry ? "text-red-300" : "text-emerald-300"}`}>
                  {daysLeft}d left
                </p>
              </div>
              <Badge className={`text-[9px] px-1.5 py-0 border ${planNearExpiry ? "bg-red-500/20 text-red-400 border-red-500/30" : "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"}`}>
                {planLabel}
              </Badge>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5 mb-1.5 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${planNearExpiry ? "bg-gradient-to-r from-red-500 to-orange-500" : "bg-gradient-to-r from-indigo-500 to-emerald-500"}`}
                style={{ width: `${planPercent}%` }}
              />
            </div>
            {planExpiryStr && (
              <p className="text-[10px] text-slate-500 mb-1.5">Expires {planExpiryStr}</p>
            )}
            <Link href="/pricing">
              <Button size="sm" variant="outline" className={`w-full h-7 text-xs gap-1 ${planNearExpiry ? "border-red-500/40 text-red-300 hover:bg-red-500/10" : "border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/10"}`}>
                <Zap size={11} /> {planNearExpiry ? "Renew Now" : "Upgrade / Renew"}
              </Button>
            </Link>
          </div>
        )}

        <div className="p-3 border-t border-slate-800/50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Currency</span>
            <CurrencyToggle />
          </div>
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

        <InstallLink className="mx-3 mb-3 flex items-center justify-center gap-2 h-9 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-800/50">
          <Smartphone size={14} /> Install app
        </InstallLink>

        <div className="px-4 py-3 border-t border-slate-800/30 text-center">
          <p className="text-[10px] text-slate-600 leading-relaxed">&copy; {new Date().getFullYear()} {businessName}</p>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 relative">
        {desktopHidden && (
          <header className="hidden lg:flex h-14 shrink-0 items-center gap-3 px-4 glass border-b border-slate-800/50 z-30">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-slate-400 hover:text-white hover:bg-slate-800/50"
              onClick={toggleDesktopSidebar}
              title="Show sidebar (Ctrl+B)"
              aria-label="Show sidebar"
            >
              <PanelLeftOpen size={18} />
            </Button>
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              {logoUrl ? (
                <img src={logoUrl} alt={businessName} className="w-8 h-8 rounded-lg object-contain shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
              ) : (
                <img src={logoImg} alt={businessName} className="w-8 h-8 rounded-lg object-contain shrink-0" />
              )}
              <span className="text-base font-bold text-white tracking-tight truncate">{businessName}</span>
            </Link>
          </header>
        )}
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
                Viewing as <strong>{user?.businessName || user?.displayName}</strong> — Super Admin mode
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

        {planStatus === "trial" && !isSuperAdmin && user.role !== "employee" && (
          <div className="bg-gradient-to-r from-indigo-600/10 to-violet-600/10 border-b border-indigo-500/20 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0">
                <Clock size={13} className="text-indigo-400" />
                <span className="text-xs font-semibold text-indigo-300">
                  Free Trial
                </span>
              </div>
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className="flex-1 min-w-0 max-w-32 hidden sm:block">
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                      style={{ width: `${trialPercent}%` }}
                    />
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  {daysLeft} day{daysLeft !== 1 ? "s" : ""} remaining
                </span>
              </div>
            </div>
            <Link href="/pricing" className="shrink-0">
              <Button
                size="sm"
                className="h-6 text-[11px] px-3 bg-indigo-600 hover:bg-indigo-700 text-white gap-1 animate-pulse"
              >
                <Zap size={11} /> Upgrade Now
              </Button>
            </Link>
          </div>
        )}

        {planNearExpiry && !isSuperAdmin && (
          <div className="bg-gradient-to-r from-red-600/10 to-orange-600/10 border-b border-red-500/25 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse shrink-0" />
              <span className="text-xs font-semibold text-red-300 shrink-0">Plan expiring soon</span>
              <span className="text-[11px] text-slate-400 whitespace-nowrap hidden sm:inline">
                {daysLeft} day{daysLeft !== 1 ? "s" : ""} left · expires {planExpiryStr}
              </span>
            </div>
            <Link href="/pricing" className="shrink-0">
              <Button size="sm" className="h-6 text-[11px] px-3 bg-red-600 hover:bg-red-700 text-white gap-1 animate-pulse">
                <Zap size={11} /> Renew Now
              </Button>
            </Link>
          </div>
        )}

        <AnnouncementBar />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>

    {/* Upgrade modal */}
    <Dialog open={upgradeModalOpen} onOpenChange={setUpgradeModalOpen}>
      <DialogContent className="bg-slate-900 border-slate-700 max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-white flex items-center gap-2">
            <Lock size={16} className="text-indigo-400" /> Pro Feature
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 text-center">
            <div className="w-12 h-12 rounded-full bg-indigo-500/15 flex items-center justify-center mx-auto mb-3">
              <Star size={22} className="text-indigo-400" />
            </div>
            <p className="text-white font-semibold mb-1">{lockedFeatureName}</p>
            <p className="text-slate-400 text-sm">
              This is a Pro feature. Upgrade your plan to unlock{" "}
              <strong className="text-slate-200">
                {lockedFeatureName === "Shop Manager"
                  ? "shop management and public portal customization"
                  : lockedFeatureName === "Employees"
                  ? "employee accounts and team management"
                  : lockedFeatureName === "AI Support"
                  ? "AI-powered customer support automation"
                  : lockedFeatureName === "Feature Requests"
                  ? "priority feature requests and custom development"
                  : "this feature"}
              </strong>
              .
            </p>
          </div>
          <div className="space-y-2">
            {["Business Partner payouts", "Shop Manager & public portal", "Employee accounts (up to 5)", "AI customer support bot"].map((f) => (
              <div key={f} className="flex items-center gap-2 text-xs text-slate-300">
                <div className="w-4 h-4 rounded-full bg-indigo-500/20 flex items-center justify-center shrink-0">
                  <Star size={9} className="text-indigo-400" />
                </div>
                {f}
              </div>
            ))}
          </div>
          <Link href="/pricing" onClick={() => setUpgradeModalOpen(false)}>
            <Button className="w-full bg-indigo-600 hover:bg-indigo-700 text-white gap-2 font-semibold">
              <Zap size={14} /> View Plans & Upgrade
            </Button>
          </Link>
          <p className="text-center text-xs text-slate-600">
            bKash & Nagad accepted
          </p>
        </div>
      </DialogContent>
    </Dialog>
    </div>
  );
}
