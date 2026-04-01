import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Palette, Building2, Phone, Image, Save, CheckCircle2, Globe, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

export default function BrandingSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [businessName, setBusinessName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user) {
      setBusinessName(user.businessName || "");
      setLogoUrl(user.logoUrl || "");
      setPhone(user.phone || "");
    }
  }, [user]);

  async function handleSave() {
    if (!businessName.trim()) {
      toast({ title: "Business name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`${getApiBase()}/api/sellers/branding`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ businessName: businessName.trim(), logoUrl: logoUrl.trim(), phone: phone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Failed to save branding", variant: "destructive" });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      toast({ title: "Branding updated successfully" });
    } catch {
      toast({ title: "Network error. Please try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  const logoPreviewValid = logoUrl.trim().startsWith("http");

  return (
    <Layout>
      <div className="p-6 max-w-2xl mx-auto space-y-6">

        {/* Page Header */}
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
            <Palette size={20} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Branding Settings</h1>
            <p className="text-slate-500 text-sm">Customise your business identity across the dashboard and customer portal</p>
          </div>
        </div>

        {/* Live Preview Card */}
        <Card className="border-indigo-500/20 bg-indigo-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-indigo-300 flex items-center gap-2">
              <Globe size={14} /> Live Preview
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800">
              {logoPreviewValid ? (
                <img
                  src={logoUrl}
                  alt={businessName}
                  className="w-10 h-10 rounded-xl object-contain shrink-0 bg-slate-800"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-indigo-600/30 border border-indigo-500/30 flex items-center justify-center shrink-0">
                  <span className="text-indigo-300 font-bold text-sm">
                    {(businessName || "B").charAt(0).toUpperCase()}
                  </span>
                </div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-white truncate">{businessName || "Your Business Name"}</p>
                <p className="text-slate-500 text-xs truncate">{phone || "No WhatsApp number set"}</p>
              </div>
            </div>
            <p className="text-slate-600 text-xs mt-2 text-center">
              This is how your brand appears in the sidebar and customer portal header.
            </p>
          </CardContent>
        </Card>

        {/* Branding Form */}
        <Card className="border-slate-800">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
              <Building2 size={16} className="text-slate-400" /> Business Identity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">

            {/* Business Name */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Building2 size={13} className="text-indigo-400" /> Business Name <span className="text-red-400">*</span>
              </Label>
              <Input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. NR Digital Shop"
                className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
              />
              <p className="text-slate-600 text-xs">
                Replaces "Subspot Pro" everywhere in your dashboard and customer portal.
              </p>
            </div>

            {/* Logo URL */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Image size={13} className="text-indigo-400" /> Business Logo URL
              </Label>
              <Input
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://example.com/your-logo.png"
                className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
              />
              <p className="text-slate-600 text-xs">
                Paste a direct image URL (PNG, JPG, WebP). Leave blank to use an initial-based logo from your Business Name.
              </p>
              {logoUrl && !logoPreviewValid && (
                <p className="text-amber-400 text-xs flex items-center gap-1">
                  URL must start with "https://" to be valid.
                </p>
              )}
            </div>

            {/* WhatsApp Number */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Phone size={13} className="text-emerald-400" /> WhatsApp Number
              </Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 01712345678"
                className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
              />
              <p className="text-slate-600 text-xs">
                Used for "Order via WhatsApp" and "Renew Now" buttons in your customer portal. Enter your number without spaces or country code — we'll handle the formatting.
              </p>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <Button
                onClick={handleSave}
                disabled={saving || !businessName.trim()}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold gap-2"
              >
                {saving ? (
                  <><RefreshCw size={14} className="animate-spin" /> Saving...</>
                ) : saved ? (
                  <><CheckCircle2 size={14} className="text-emerald-300" /> Saved!</>
                ) : (
                  <><Save size={14} /> Save Branding</>
                )}
              </Button>
              {saved && (
                <span className="text-emerald-400 text-sm flex items-center gap-1">
                  <CheckCircle2 size={14} /> Changes applied to dashboard and portal
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Portal Link Info */}
        {user && user.role === "admin" && (
          <Card className="border-slate-800 bg-slate-900/30">
            <CardContent className="p-4">
              <p className="text-slate-400 text-sm">
                <span className="text-white font-medium">Your Customer Portal: </span>
                <span className="font-mono text-indigo-400 break-all">
                  {window.location.origin}/portal/{user.username}
                </span>
              </p>
              <p className="text-slate-600 text-xs mt-1.5">
                Share this link with your customers. It will reflect your Business Name and WhatsApp number automatically.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
