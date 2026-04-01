import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import {
  LogOut, ShieldCheck, Tag, Sparkles, AlertCircle,
  Clock, Loader2, ShoppingBag, MessageCircle,
} from "lucide-react";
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

interface ShopProduct {
  id: string;
  productName: string;
  description: string;
  price: number;
  category: string;
}

const WHATSAPP_NUMBER = "8801334241515";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function buildWhatsAppUrl(productName: string, price: number): string {
  const msg = `Hello Bhai, I am interested in buying ${productName} for ৳${price}. Please guide me with the payment.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

export default function CustomerPortal() {
  const [, setLocation] = useLocation();
  const [subscriptions, setSubscriptions] = useState<SubResult[]>([]);
  const [priceList, setPriceList] = useState<PriceItem[]>([]);
  const [shopProducts, setShopProducts] = useState<ShopProduct[]>([]);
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
      fetch(`${base}/api/products`).then(r => r.json()),
    ])
      .then(([subData, priceData, productData]) => {
        if (subData.found) setSubscriptions(subData.subscriptions || []);
        setPriceList(Array.isArray(priceData) ? priceData : []);
        setShopProducts(Array.isArray(productData) ? productData : []);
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
        <div className="absolute top-2/3 left-1/5 w-64 h-64 bg-emerald-600/4 rounded-full blur-3xl" />
      </div>

      {/* Top bar */}
      <header className="relative z-10 border-b border-slate-800/50 bg-slate-900/70 backdrop-blur-md sticky top-0">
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
      <main className="relative z-10 max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-10">

        {/* Welcome */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              {customerName ? `Welcome, ${customerName}` : "My Subscriptions"}
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm">Your subscription portal</p>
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
              My Active Subscriptions ({subscriptions.length})
            </p>
            {subscriptions.map((sub, i) => (
              <Card
                key={i}
                className={`border-slate-800 transition-colors ${sub.isExpired ? "border-red-500/40 bg-red-500/5" : "border-indigo-500/25 bg-indigo-500/5"}`}
              >
                <CardContent className="p-4 sm:p-5">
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
                <p className="text-slate-500 text-xs">Current plans available for subscription</p>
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

        {/* Available Offers — Shop Products */}
        {!loading && shopProducts.length > 0 && (
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <ShoppingBag size={15} className="text-emerald-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white leading-tight">Available Offers</h2>
                <p className="text-slate-500 text-xs">Tap "Order via WhatsApp" to get started instantly</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {shopProducts.map((product) => (
                <div
                  key={product.id}
                  className="relative rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden group hover:border-indigo-500/50 transition-all duration-300"
                  style={{ boxShadow: "0 0 0 0 rgba(99,102,241,0)" }}
                >
                  {/* Glow layer */}
                  <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/8 via-transparent to-violet-500/8 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                  {/* Top accent bar */}
                  <div className="h-0.5 w-full bg-gradient-to-r from-indigo-500/60 via-violet-500/40 to-transparent" />

                  <div className="relative p-5">
                    {/* Category badge + price */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <Badge className="bg-slate-800 text-slate-400 border-slate-700 text-[10px] px-2">
                        {product.category}
                      </Badge>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold leading-none mb-0.5">price</p>
                        <p className="text-xl font-bold font-mono leading-none text-white">
                          ৳<span className="text-indigo-400">{product.price}</span>
                        </p>
                      </div>
                    </div>

                    {/* Product name */}
                    <h3 className="font-bold text-white text-sm mb-1.5 leading-snug">{product.productName}</h3>

                    {/* Description */}
                    {product.description && (
                      <p className="text-slate-500 text-xs leading-relaxed mb-4 line-clamp-3">{product.description}</p>
                    )}

                    {/* WhatsApp Order Button */}
                    <a
                      href={buildWhatsAppUrl(product.productName, product.price)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button
                        className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white border-0 shadow-lg shadow-emerald-900/40 group-hover:shadow-emerald-700/30 transition-all font-semibold"
                        size="sm"
                      >
                        <MessageCircle size={15} />
                        Order via WhatsApp
                      </Button>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-center text-[10px] text-slate-600 pt-2">
          &copy; 2026 The Subspot Pro | Powered by Nibir Nissan
        </p>
      </main>
    </div>
  );
}
