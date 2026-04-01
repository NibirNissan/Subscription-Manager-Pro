import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, CheckCircle2, XCircle, Clock, Phone, ShoppingBag, Star, Search } from "lucide-react";
import logoImg from "@assets/20250412_024227_1_(1)_1775001116576.png";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

interface SubInfo {
  product: string;
  profileName: string;
  customerName: string;
  gmail: string;
  deviceName: string;
  startDate: string;
  expiryDate: string;
  daysLeft: number;
  isExpired: boolean;
}

interface SellerInfo {
  username: string;
  businessName: string;
  displayName: string;
}

interface PriceItem {
  id: string;
  productName: string;
  price: number;
  details: string;
}

export default function DynamicPortal() {
  const params = useParams<{ sellerUsername: string }>();
  const sellerUsername = params.sellerUsername;

  const [phone, setPhone] = useState(sessionStorage.getItem(`portal_phone_${sellerUsername}`) || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [subscriptions, setSubscriptions] = useState<SubInfo[] | null>(null);
  const [sellerInfo, setSellerInfo] = useState<SellerInfo | null>(null);
  const [priceList, setPriceList] = useState<PriceItem[]>([]);
  const [activeTab, setActiveTab] = useState<"status" | "pricing">("status");

  useEffect(() => {
    async function loadSellerInfo() {
      try {
        const res = await fetch(`${getApiBase()}/api/portal/${sellerUsername}/info`);
        if (res.ok) setSellerInfo(await res.json());
      } catch {}
    }
    async function loadPricing() {
      try {
        const res = await fetch(`${getApiBase()}/api/portal/${sellerUsername}/pricelist`);
        if (res.ok) setPriceList(await res.json());
      } catch {}
    }
    loadSellerInfo();
    loadPricing();
  }, [sellerUsername]);

  async function checkStatus() {
    const trimmed = phone.replace(/\s+/g, "");
    if (!trimmed || trimmed.length < 6) {
      setError("Please enter a valid WhatsApp number.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}/api/portal/${sellerUsername}/check-status?phone=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong."); return; }
      if (!data.found || data.subscriptions.length === 0) {
        setError("No subscription found for this number. Contact your seller.");
        setSubscriptions([]);
      } else {
        setSubscriptions(data.subscriptions);
        sessionStorage.setItem(`portal_phone_${sellerUsername}`, trimmed);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function buildWhatsAppMsg(sub: SubInfo) {
    const expiry = new Date(sub.expiryDate).toLocaleDateString("en-BD");
    const status = sub.isExpired ? "⚠️ EXPIRED" : `✅ ${sub.daysLeft} days left`;
    return encodeURIComponent(
      `Hello Bhai, I need to renew my ${sub.product} subscription.\n\nName: ${sub.customerName}\nProduct: ${sub.product}${sub.profileName ? `\nProfile: ${sub.profileName}` : ""}${sub.deviceName ? `\nDevice: ${sub.deviceName}` : ""}\nExpiry: ${expiry}\nStatus: ${status}\n\nPlease confirm renewal. 🙏`
    );
  }

  const businessName = sellerInfo?.businessName || sellerInfo?.displayName || "Subscription Portal";

  return (
    <div className="min-h-screen bg-[#0B0F1A]">
      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <div className="flex flex-col items-center py-4">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center mb-3 shadow-xl shadow-indigo-500/20">
            <img src={logoImg} alt="Logo" className="w-10 h-10 rounded-xl object-contain" />
          </div>
          <h1 className="text-xl font-bold text-white text-center">{businessName}</h1>
          <span className="mt-1.5 px-3 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 text-xs font-medium">
            Customer Portal
          </span>
        </div>

        <div className="flex rounded-xl overflow-hidden border border-slate-800 bg-slate-900/40">
          <button
            onClick={() => setActiveTab("status")}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${activeTab === "status" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"}`}
          >
            <Search size={14} className="inline mr-1.5" />Check Status
          </button>
          <button
            onClick={() => setActiveTab("pricing")}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${activeTab === "pricing" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"}`}
          >
            <Star size={14} className="inline mr-1.5" />Pricing
          </button>
        </div>

        {activeTab === "status" && (
          <div className="space-y-4">
            <Card className="bg-slate-900/60 border-slate-800">
              <CardContent className="p-4 space-y-3">
                <label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                  <Phone size={13} /> Your WhatsApp Number
                </label>
                <div className="flex gap-2">
                  <Input
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value); setError(""); }}
                    onKeyDown={(e) => e.key === "Enter" && checkStatus()}
                    placeholder="e.g. 01712345678"
                    className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 flex-1"
                  />
                  <Button onClick={checkStatus} disabled={loading} className="bg-indigo-600 hover:bg-indigo-500 text-white">
                    {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                  </Button>
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
              </CardContent>
            </Card>

            {subscriptions && subscriptions.length > 0 && (
              <div className="space-y-3">
                {subscriptions.map((sub, idx) => (
                  <Card key={idx} className={`border ${sub.isExpired ? "bg-red-950/20 border-red-900/50" : "bg-slate-900/60 border-slate-800"}`}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-white font-semibold">{sub.product}</p>
                          {sub.profileName && <p className="text-slate-400 text-xs">{sub.profileName}</p>}
                          {sub.deviceName && <p className="text-slate-500 text-xs">{sub.deviceName}</p>}
                        </div>
                        <span className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full ${sub.isExpired ? "bg-red-500/15 text-red-400" : sub.daysLeft <= 5 ? "bg-amber-500/15 text-amber-400" : "bg-green-500/15 text-green-400"}`}>
                          {sub.isExpired ? <XCircle size={11} /> : sub.daysLeft <= 5 ? <Clock size={11} /> : <CheckCircle2 size={11} />}
                          {sub.isExpired ? "Expired" : `${sub.daysLeft}d left`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-slate-500">Start Date</p>
                          <p className="text-slate-300">{new Date(sub.startDate).toLocaleDateString("en-BD")}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Expiry Date</p>
                          <p className={sub.isExpired ? "text-red-400" : "text-slate-300"}>{new Date(sub.expiryDate).toLocaleDateString("en-BD")}</p>
                        </div>
                      </div>

                      <a
                        href={`https://wa.me/+8801334241515?text=${buildWhatsAppMsg(sub)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`block w-full text-center py-2 px-4 rounded-lg text-sm font-semibold transition-colors ${sub.isExpired ? "bg-red-600 hover:bg-red-500 text-white" : "border border-amber-500/50 text-amber-400 hover:bg-amber-500/10"}`}
                      >
                        🔄 Renew Now
                      </a>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {subscriptions && subscriptions.length === 0 && !error && (
              <Card className="bg-slate-900/60 border-slate-800">
                <CardContent className="p-6 text-center text-slate-400 text-sm">
                  No subscriptions found for this number.
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {activeTab === "pricing" && (
          <div className="space-y-3">
            {priceList.length === 0 ? (
              <Card className="bg-slate-900/60 border-slate-800">
                <CardContent className="p-6 text-center text-slate-400 text-sm">
                  <ShoppingBag size={28} className="mx-auto mb-2 opacity-30" />
                  <p>No pricing available.</p>
                </CardContent>
              </Card>
            ) : (
              priceList.map((item) => (
                <Card key={item.id} className="bg-slate-900/60 border-slate-800">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-white font-medium">{item.productName}</p>
                      {item.details && <p className="text-slate-400 text-xs mt-0.5">{item.details}</p>}
                    </div>
                    <span className="text-indigo-400 font-bold text-lg">৳{item.price}</span>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}

        <p className="text-center text-[11px] text-slate-600 pb-4">&copy; 2026 {businessName} | Powered by Subspot Pro</p>
      </div>
    </div>
  );
}
