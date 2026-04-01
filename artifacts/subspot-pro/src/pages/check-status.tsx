import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, ShieldCheck, Clock, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { getAuthToken } from "@/lib/auth";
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

export default function CheckStatus() {
  const [phone, setPhone] = useState("");
  const [results, setResults] = useState<SubResult[] | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSearch = async () => {
    const trimmed = phone.replace(/\s+/g, "");
    if (!trimmed || trimmed.length < 6) {
      setError("Please enter a valid WhatsApp number");
      return;
    }
    setError("");
    setLoading(true);
    setResults(null);
    setNotFound(false);

    try {
      const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, "");
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${baseUrl}/api/subscriptions/check-status?phone=${encodeURIComponent(trimmed)}`, { headers });
      const data = await res.json();
      if (data.found) {
        setResults(data.subscriptions);
      } else {
        setNotFound(true);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getDaysLeftBadge = (days: number) => {
    if (days <= 0) return <Badge className="bg-red-500/15 text-red-400 border-red-500/30 font-mono text-xs">Expired {Math.abs(days)}d ago</Badge>;
    if (days <= 7) return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/30 font-mono text-xs">{days}d left</Badge>;
    return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-mono text-xs">{days}d left</Badge>;
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-indigo-600/8 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/4 w-96 h-96 bg-violet-600/6 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-lg relative z-10 mt-12 sm:mt-20">
        <div className="flex flex-col items-center mb-8">
          <img src={logoImg} alt="The Subspot Pro" className="w-16 h-16 rounded-2xl object-contain mb-4 shadow-xl shadow-indigo-500/20" />
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Check My Status</h1>
          <p className="text-slate-400 mt-2 text-center text-sm sm:text-base">Enter your WhatsApp number to view your subscription details</p>
        </div>

        <div className="glass-card rounded-2xl shadow-2xl p-6 sm:p-8">
          <div className="flex gap-2">
            <Input
              placeholder="Enter your WhatsApp number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="bg-slate-800/50 border-slate-700/60 text-white placeholder:text-slate-500 rounded-xl flex-1"
            />
            <Button onClick={handleSearch} disabled={loading} className="shrink-0 px-4">
              {loading ? <Clock size={16} className="animate-spin" /> : <Search size={16} />}
            </Button>
          </div>
          {error && <p className="text-red-400 text-xs mt-2">{error}</p>}
        </div>

        {notFound && (
          <Card className="mt-6 border-slate-800">
            <CardContent className="p-8 text-center">
              <AlertCircle size={32} className="mx-auto text-slate-500 mb-3" />
              <p className="text-slate-400">No subscriptions found for this number.</p>
              <p className="text-slate-600 text-xs mt-2">Make sure you entered the correct WhatsApp number.</p>
            </CardContent>
          </Card>
        )}

        {results && results.length > 0 && (
          <div className="mt-6 space-y-3">
            <div className="flex items-center gap-2 px-1">
              <ShieldCheck size={16} className="text-emerald-400" />
              <p className="text-sm text-slate-300">
                Found <span className="font-semibold text-white">{results.length}</span> subscription{results.length > 1 ? "s" : ""} for <span className="font-semibold text-white">{results[0].customerName}</span>
              </p>
            </div>

            {results.map((sub, i) => (
              <Card key={i} className={`border-slate-800 ${sub.isExpired ? "border-red-500/40" : "border-indigo-500/30"}`}>
                <CardContent className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge className="bg-indigo-500/15 text-indigo-300 border-indigo-500/30 text-xs shrink-0">{sub.product}</Badge>
                      {sub.profileName && <span className="text-sm font-medium text-white truncate">{sub.profileName}</span>}
                    </div>
                    {getDaysLeftBadge(sub.daysLeft)}
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Start Date</p>
                      <p className="text-sm text-slate-300">{format(new Date(sub.startDate), "MMM d, yyyy")}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Expiry Date</p>
                      <p className="text-sm text-white font-medium">{format(new Date(sub.expiryDate), "MMM d, yyyy")}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <p className="text-center text-[10px] text-slate-600 mt-10">&copy; 2026 The Subspot Pro | Powered by Nibir Nissan</p>
      </div>
    </div>
  );
}
