import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { LogOut, ShieldCheck, Tag, Sparkles, AlertCircle, Clock, Loader2 } from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";

interface SubResult {
  product: string;
  profileName: string;
  customerName: string;
  startDate: string;
  expiryDate: string;
  daysLeft: number;
  isExpired: boolean;
}

interface PriceItem {
  id: string;
  productName: string;
  price: number;
  details: string;
}

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

export default function CustomerPortal() {
  const [, setLocation] = useLocation();
  const [subscriptions, setSubscriptions] = useState<SubResult[]>([]);
  const [priceList, setPriceList] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [customerName, setCustomerName] = useState("");

  const phone = sessionStorage.getItem("customer_phone");
  const storedName = sessionStorage.getItem("customer_name");

  useEffect(() => {
    if (!phone) {
      setLocation("/login");
      return;
    }
    setCustomerName(storedName || "");

    const base = getApiBase();

    Promise.all([
      fetch(`${base}/api/subscriptions/check-status?phone=${encodeURIComponent(phone)}`).then(r => r.json()),
      fetch(`${base}/api/pricelist`).then(r => r.json()),
    ])
      .then(([subData, priceData]) => {
        if (subData.found) setSubscriptions(subData.subscriptions || []);
        setPriceList(Array.isArray(priceData) ? priceData : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [phone]);

  const handleExit = () => {
    sessionStorage.removeItem("customer_phone");
    sessionStorage.removeItem("customer_name");
    setLocation("/login");
  };

  const getDaysLeftBadge = (days: number) => {
    if (days <= 0)
      return <Badge className="bg-red-500/15 text-red-400 border-red-500/30 font-mono text-xs">Expired {Math.abs(days)}d ago</Badge>;
    if (days <= 7)
      return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono text-xs">{days}d left</Badge>;
    return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono text-xs">{days}d left</Badge>;
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/8 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-violet-600/6 rounded-full blur-3xl" />
      </div>

      {/* Top bar */}
      <header className="relative z-10 border-b border-slate-800/50 bg-slate-900/70 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src={logoImg} alt="The Subspot Pro" className="w-8 h-8 rounded-lg object-contain" />
            <span className="font-bold text-white tracking-tight hidden sm:inline">The Subspot Pro</span>
          </div>
          <div className="flex items-center gap-3">
            {customerName && (
              <span className="text-slate-400 text-sm hidden sm:inline">
                Hi, <span className="text-white font-medium">{customerName}</span>
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/5"
              onClick={handleExit}
            >
              <LogOut size={14} /> Exit
            </Button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-8">

        {/* Welcome */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              {customerName ? `Welcome, ${customerName}` : "My Subscriptions"}
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm">Read-only view of your active subscriptions</p>
          </div>
        </div>

        {/* Subscriptions */}
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 size={28} className="animate-spin text-indigo-400" />
          </div>
        ) : subscriptions.length === 0 ? (
          <Card className="border-slate-800">
            <CardContent className="p-10 text-center">
              <AlertCircle size={32} className="mx-auto text-slate-600 mb-3" />
              <p className="text-slate-400">No active subscriptions found.</p>
              <p className="text-slate-600 text-xs mt-1">Contact support if you believe this is an error.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold px-1">
              {subscriptions.length} subscription{subscriptions.length !== 1 ? "s" : ""} found
            </p>
            {subscriptions.map((sub, i) => (
              <Card
                key={i}
                className={`border-slate-800 transition-colors ${sub.isExpired ? "border-red-500/40 bg-red-500/5" : "border-indigo-500/25 bg-indigo-500/5"}`}
              >
                <CardContent className="p-4 sm:p-5">
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <Badge className="bg-indigo-500/15 text-indigo-300 border-indigo-500/30 text-xs shrink-0">
                        {sub.product}
                      </Badge>
                      {sub.profileName && (
                        <span className="text-white font-medium text-sm truncate">{sub.profileName}</span>
                      )}
                    </div>
                    {getDaysLeftBadge(sub.daysLeft)}
                  </div>

                  {/* Details grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Start Date</p>
                      <p className="text-sm text-slate-300">{format(new Date(sub.startDate), "MMM d, yyyy")}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Expiry Date</p>
                      <p className={`text-sm font-semibold ${sub.isExpired ? "text-red-400" : "text-white"}`}>
                        {format(new Date(sub.expiryDate), "MMM d, yyyy")}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Status</p>
                      <div className="flex items-center gap-1.5">
                        {sub.daysLeft > 0 ? (
                          <>
                            <Clock size={12} className="text-emerald-400" />
                            <span className="text-emerald-400 text-sm font-medium">{sub.daysLeft}d remaining</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle size={12} className="text-red-400" />
                            <span className="text-red-400 text-sm font-medium">Expired</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Services & Pricing */}
        {!loading && priceList.length > 0 && (
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center shrink-0">
                <Sparkles size={15} className="text-indigo-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white leading-tight">Our Services & Pricing</h2>
                <p className="text-slate-500 text-xs">Renew or upgrade your subscription</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {priceList.map((item) => (
                <div
                  key={item.id}
                  className="relative rounded-2xl border border-slate-800 bg-slate-900/60 p-5 hover:border-indigo-500/40 transition-all group overflow-hidden"
                >
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-500/5 to-violet-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                  <div className="relative">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                        <Tag size={16} className="text-indigo-400" />
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold leading-none mb-0.5">per month</span>
                        <span className="text-xl font-bold text-white font-mono leading-none">
                          ৳<span className="text-indigo-400">{item.price}</span>
                        </span>
                      </div>
                    </div>
                    <h3 className="font-semibold text-white text-sm mb-1">{item.productName}</h3>
                    {item.details && <p className="text-slate-500 text-xs leading-relaxed">{item.details}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-center text-[10px] text-slate-600 pt-4">
          &copy; 2026 The Subspot Pro | Powered by Nibir Nissan
        </p>
      </main>
    </div>
  );
}
