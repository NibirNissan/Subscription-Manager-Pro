import { useState, useEffect, useRef } from "react";
import { customerPortalLink } from "@/lib/portal-link";
import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Palette, Building2, Phone, Image, Save, CheckCircle2,
  Globe, RefreshCw, Mail, ShieldCheck, Lock, Eye, EyeOff,
  Tag, Link, Copy, Upload, X, Bell, ShieldOff, ArrowLeftRight, DollarSign,
} from "lucide-react";
import { useCurrency } from "@/contexts/currency-context";
import { useLocation } from "wouter";
import { Switch } from "@/components/ui/switch";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { applySystemTheme } from "@/lib/theme";
import { ReferralCard } from "@/components/saas-platform";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function getToken() {
  return localStorage.getItem("auth_token");
}

export default function BrandingSettings() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const isViewOnly = user?.role === "employee" && Boolean((user as any)?.isViewOnly);
  const hasSettingsAccess = user?.role === "admin" || (user?.role === "employee" && (isViewOnly || (user?.permissions || []).includes("settings")));

  useEffect(() => {
    if (user && !hasSettingsAccess) setLocation("/");
  }, [user, hasSettingsAccess]);

  const queryClient = useQueryClient();

  // Business Identity state
  const [businessName, setBusinessName] = useState("");
  const [publicBrandName, setPublicBrandName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [autoInvoiceEnabled, setAutoInvoiceEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Logo upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Security state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [savedPwd, setSavedPwd] = useState(false);
  const [pwdError, setPwdError] = useState("");
  const [loginUsername, setLoginUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);

  const { config: currencyConfig, setConfig: setCurrencyConfig } = useCurrency();
  const [primaryCurrency, setPrimaryCurrency] = useState(currencyConfig.primary);
  const [secondaryCurrency, setSecondaryCurrency] = useState(currencyConfig.secondary);
  const [exchangeRate, setExchangeRate] = useState(String(currencyConfig.exchangeRate));
  const [savingCurrency, setSavingCurrency] = useState(false);
  const [savedCurrency, setSavedCurrency] = useState(false);

  useEffect(() => {
    if (user) {
      setBusinessName((user as any).businessName || "");
      setPublicBrandName((user as any).publicBrandName || "");
      setLogoUrl((user as any).logoUrl || "");
      setPhone((user as any).phone || "");
      setEmail((user as any).email || "");
      setLoginUsername((user as any).username || "");
      setAutoInvoiceEnabled((user as any).autoInvoiceEnabled || false);
      setPrimaryCurrency((user as any).primaryCurrency || "BDT");
      setSecondaryCurrency((user as any).secondaryCurrency || "USD");
      setExchangeRate(String((user as any).exchangeRate || 120));
    }
  }, [user]);

  const generatedSlug = publicBrandName.trim().toLowerCase().replace(/[^a-z0-9]/g, "");

  async function handleSave() {
    if (!businessName.trim()) {
      toast({ title: "Business name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch(`${getApiBase()}/api/sellers/branding`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({
          businessName: businessName.trim(),
          publicBrandName: publicBrandName.trim(),
          logoUrl: logoUrl.trim(),
          phone: phone.trim(),
          autoInvoiceEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Failed to save", variant: "destructive" });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      toast({ title: "Business identity updated successfully" });
    } catch {
      toast({ title: "Network error. Please try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function handleCurrencySave() {
    const rate = Number(exchangeRate);
    if (!primaryCurrency.trim() || !secondaryCurrency.trim()) {
      toast({ title: "Both currency codes are required", variant: "destructive" });
      return;
    }
    if (primaryCurrency.trim().toUpperCase() === secondaryCurrency.trim().toUpperCase()) {
      toast({ title: "Primary and secondary currencies must be different", variant: "destructive" });
      return;
    }
    if (isNaN(rate) || rate <= 0) {
      toast({ title: "Exchange rate must be a positive number", variant: "destructive" });
      return;
    }
    setSavingCurrency(true);
    setSavedCurrency(false);
    try {
      const res = await fetch(`${getApiBase()}/api/sellers/branding`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({
          businessName: businessName.trim(),
          primaryCurrency: primaryCurrency.trim().toUpperCase(),
          secondaryCurrency: secondaryCurrency.trim().toUpperCase(),
          exchangeRate: rate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Failed to save", variant: "destructive" });
        return;
      }
      setCurrencyConfig({
        primary: primaryCurrency.trim().toUpperCase(),
        secondary: secondaryCurrency.trim().toUpperCase(),
        exchangeRate: rate,
      });
      await queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      setSavedCurrency(true);
      setTimeout(() => setSavedCurrency(false), 3000);
      toast({ title: "Currency settings updated" });
    } catch {
      toast({ title: "Network error. Please try again.", variant: "destructive" });
    } finally {
      setSavingCurrency(false);
    }
  }

  // Render has no file storage, so the logo is shrunk in the browser
  // (max 256 px) and saved with the settings as a small data URL.
  async function handleLogoUpload(file: File) {
    const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!ALLOWED.includes(file.type)) {
      toast({ title: "Only PNG, JPG, WebP or GIF images are allowed.", variant: "destructive" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: "File must be under 5 MB.", variant: "destructive" });
      return;
    }
    setUploading(true);
    setUploadProgress(20);
    try {
      const src = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error("Could not read the file"));
        r.readAsDataURL(file);
      });
      setUploadProgress(50);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = document.createElement("img");
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("This picture could not be opened"));
        i.src = src;
      });
      const MAX = 256;
      const scale = Math.min(1, MAX / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Your browser could not process the picture");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let dataUrl = canvas.toDataURL("image/webp", 0.9);
      if (!dataUrl.startsWith("data:image/webp")) dataUrl = canvas.toDataURL("image/png");
      if (dataUrl.length > 300_000) throw new Error("Picture is still too large after shrinking. Try a simpler logo.");
      setUploadProgress(100);
      setLogoUrl(dataUrl);
      toast({ title: "Logo ready! Click Save Changes to apply." });
    } catch (err: any) {
      toast({ title: err.message || "Upload failed", variant: "destructive" });
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 1000);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const loginChanged =
    (loginUsername.trim() && loginUsername.trim() !== ((user as any)?.username || "")) ||
    email.trim().toLowerCase() !== (((user as any)?.email || "") as string).toLowerCase() ||
    newPassword.length > 0 || confirmPassword.length > 0;

  async function handleAccountUpdate() {
    setPwdError("");
    if (!currentPassword) {
      setPwdError("Enter your current password to save changes.");
      return;
    }
    if (!loginUsername.trim()) {
      setPwdError("Username cannot be empty.");
      return;
    }
    if (newPassword || confirmPassword) {
      if (newPassword.length < 6) {
        setPwdError("New password must be at least 6 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setPwdError("New passwords do not match.");
        return;
      }
    }
    setSavingPwd(true);
    setSavedPwd(false);
    try {
      const res = await fetch(`${getApiBase()}/api/sellers/account`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({
          currentPassword,
          username: loginUsername.trim(),
          email: email.trim(),
          newPassword: newPassword || undefined,
          confirmPassword: confirmPassword || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwdError(data.error || "Failed to update login details.");
        return;
      }
      setSavedPwd(true);
      setNewPassword("");
      setConfirmPassword("");
      setCurrentPassword("");
      await queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      setTimeout(() => setSavedPwd(false), 4000);
      toast({
        title: "Login details updated",
        description: data.passwordChanged ? "Other devices have been signed out." : undefined,
      });
    } catch {
      setPwdError("Network error. Please try again.");
    } finally {
      setSavingPwd(false);
    }
  }

  const logoIsUpload = logoUrl.startsWith("data:image/");
  const logoPreviewValid = logoUrl.trim().startsWith("http") || logoIsUpload;

  const pwdStrength = newPassword.length >= 8 && /[A-Z]/.test(newPassword) && /\d/.test(newPassword)
    ? "strong" : newPassword.length >= 6 ? "medium" : newPassword.length > 0 ? "weak" : "";

  if (user && user.role === "employee" && !hasSettingsAccess) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <ShieldOff size={28} className="text-red-400" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Access Denied</h2>
            <p className="text-slate-400 text-sm max-w-xs">You don't have permission to view Settings. Ask your admin to enable <strong className="text-slate-300">Settings Access</strong> for your account.</p>
          </div>
        </div>
      </Layout>
    );
  }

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
            <p className="text-slate-500 text-sm">Customise your business identity, recovery email and account security</p>
          </div>
        </div>

        {/* Live Preview */}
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
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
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
              This is how your brand appears in the sidebar and client portal header.
            </p>
          </CardContent>
        </Card>

        {/* Business Identity */}
        <Card className="border-slate-800">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
              <Building2 size={16} className="text-slate-400" /> Business Identity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">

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
              <p className="text-slate-600 text-xs">Replaces "Subspot Pro" everywhere in your dashboard and client portal.</p>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Tag size={13} className="text-indigo-400" /> Public Brand Name
              </Label>
              <Input
                value={publicBrandName}
                onChange={(e) => setPublicBrandName(e.target.value)}
                placeholder="e.g. TheSubspot"
                className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
              />
              <p className="text-slate-600 text-xs">
                This name appears in your client portal header and "Welcome to…" text. Leave blank to use your Business Name.
              </p>
              {generatedSlug && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-500/8 border border-indigo-500/20">
                  <Link size={12} className="text-indigo-400 shrink-0" />
                  <p className="text-indigo-300 text-xs">
                    Your portal URL will be:{" "}
                    <span className="font-mono font-semibold">
                      {window.location.origin}/portal/
                      <span className="text-white">{generatedSlug}</span>
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Image size={13} className="text-indigo-400" /> Business Logo
              </Label>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLogoUpload(file);
                }}
              />

              {/* Upload button + URL field row */}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 hover:text-indigo-200 gap-1.5"
                >
                  {uploading ? (
                    <><RefreshCw size={13} className="animate-spin" /> Uploading…</>
                  ) : (
                    <><Upload size={13} /> Upload Logo</>
                  )}
                </Button>
                <div className="relative flex-1">
                  <Input
                    value={logoIsUpload ? "Uploaded picture" : logoUrl}
                    readOnly={logoIsUpload}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://example.com/your-logo.png"
                    className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 pr-8"
                  />
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* Upload progress bar */}
              {uploading && uploadProgress > 0 && (
                <div className="w-full bg-slate-800 rounded-full h-1">
                  <div
                    className="bg-indigo-500 h-1 rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}

              <p className="text-slate-600 text-xs">
                Upload a PNG, JPG or WebP (max 5 MB, shrunk to 256 px automatically), or paste a direct image URL. Leave blank for initial-based logo.
              </p>

              {/* Logo preview */}
              {logoPreviewValid && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-700/50 mt-1">
                  <img
                    src={logoUrl}
                    alt="Logo preview"
                    className="w-12 h-12 rounded-xl object-contain bg-slate-800 border border-slate-700 shrink-0"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = "0.3"; }}
                  />
                  <div className="min-w-0">
                    <p className="text-slate-300 text-xs font-medium">Logo Preview</p>
                    <p className="text-slate-600 text-[11px] truncate">{logoIsUpload ? "Uploaded picture (saved with your settings)" : logoUrl}</p>
                  </div>
                </div>
              )}

              {logoUrl && !logoPreviewValid && (
                <p className="text-amber-400 text-xs">URL must start with "https://" to be valid.</p>
              )}
            </div>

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
              <p className="text-slate-600 text-xs">Used for "Order via WhatsApp" and "Renew Now" buttons in your client portal.</p>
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
                  <><Save size={14} /> Save Changes</>
                )}
              </Button>
              {saved && (
                <span className="text-emerald-400 text-sm flex items-center gap-1">
                  <CheckCircle2 size={14} /> Changes applied
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {user?.role === "admin" && <SystemThemeCard isSuperAdmin={Boolean(user?.isSuperAdmin)} />}
        {user?.role === "admin" && <PortalThemeCard />}
        {user?.role === "admin" && !user?.isSuperAdmin && <ReferralCard />}

        {/* Email Notifications */}
        <Card className="border-slate-800">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
              <Bell size={16} className="text-amber-400" /> Email Notifications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-amber-500/5 border border-amber-500/15">
              <div className="space-y-1">
                <p className="text-sm font-medium text-white">Enable Automated Email Invoices</p>
                <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
                  When enabled, a professional invoice email is automatically sent to the customer whenever a subscription is added or renewed — if they have an email address saved.
                </p>
              </div>
              <Switch
                checked={autoInvoiceEnabled}
                onCheckedChange={setAutoInvoiceEnabled}
              />
            </div>
            {autoInvoiceEnabled && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-500/8 border border-emerald-500/20">
                <Bell size={13} className="text-emerald-400 mt-0.5 shrink-0" />
                <p className="text-emerald-300 text-xs leading-relaxed">
                  Invoices are active. Customers with a saved email will receive an invoice on every renewal.
                  Click <strong>Save Changes</strong> above to apply any toggle changes.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Currency Settings */}
        <Card className="border-slate-800">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
              <DollarSign size={16} className="text-amber-400" /> Currency Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/8 border border-amber-500/20">
              <ArrowLeftRight size={14} className="text-amber-400 mt-0.5 shrink-0" />
              <p className="text-amber-300 text-xs leading-relaxed">
                Configure the currencies your dashboard and client portal use. Users can toggle between these two currencies using the sidebar switch. The exchange rate determines how amounts convert.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm font-medium">Primary Currency</Label>
                <Input
                  value={primaryCurrency}
                  onChange={(e) => setPrimaryCurrency(e.target.value.toUpperCase().slice(0, 3))}
                  placeholder="BDT"
                  maxLength={3}
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 font-mono uppercase"
                />
                <p className="text-slate-600 text-[11px]">Your base currency (e.g. BDT, USD, EUR)</p>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm font-medium">Secondary Currency</Label>
                <Input
                  value={secondaryCurrency}
                  onChange={(e) => setSecondaryCurrency(e.target.value.toUpperCase().slice(0, 3))}
                  placeholder="USD"
                  maxLength={3}
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 font-mono uppercase"
                />
                <p className="text-slate-600 text-[11px]">The alternate currency (e.g. USD, EUR, GBP)</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium">Exchange Rate</Label>
              <div className="flex items-center gap-2">
                <span className="text-slate-400 text-sm font-mono shrink-0">1 {secondaryCurrency || "USD"} =</span>
                <Input
                  type="number"
                  step="0.01"
                  min="0.001"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  placeholder="120"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 font-mono w-32"
                />
                <span className="text-slate-400 text-sm font-mono shrink-0">{primaryCurrency || "BDT"}</span>
              </div>
              <p className="text-slate-600 text-[11px]">How many units of your primary currency equal 1 unit of the secondary currency</p>
            </div>

            {Number(exchangeRate) > 0 && primaryCurrency && secondaryCurrency && (
              <div className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/50">
                <p className="text-slate-400 text-xs">
                  Preview: <span className="text-white font-semibold">1,000 {primaryCurrency}</span> = <span className="text-indigo-300 font-semibold">{(1000 / Number(exchangeRate)).toFixed(2)} {secondaryCurrency}</span>
                </p>
              </div>
            )}

            <div className="pt-2 flex items-center gap-3">
              <Button
                onClick={handleCurrencySave}
                disabled={savingCurrency || !primaryCurrency.trim() || !secondaryCurrency.trim() || !exchangeRate}
                className="bg-amber-600 hover:bg-amber-500 text-white font-semibold gap-2"
              >
                {savingCurrency ? (
                  <><RefreshCw size={14} className="animate-spin" /> Saving...</>
                ) : savedCurrency ? (
                  <><CheckCircle2 size={14} className="text-emerald-300" /> Saved!</>
                ) : (
                  <><Save size={14} /> Save Currency Settings</>
                )}
              </Button>
              {savedCurrency && (
                <span className="text-emerald-400 text-sm flex items-center gap-1">
                  <CheckCircle2 size={14} /> Currency settings applied
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Security & Password */}
        {user && user.role === "admin" && (
        <Card id="admin-login" className="border-slate-800">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck size={16} className="text-violet-400" /> Admin Login & Password
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">

            <div className="flex items-start gap-2 p-3 rounded-xl bg-violet-500/8 border border-violet-500/20">
              <Lock size={14} className="text-violet-400 mt-0.5 shrink-0" />
              <p className="text-violet-300 text-xs leading-relaxed">
                Change the username, email or password you use to sign in. Your current password is always required. Leave the new password fields blank to keep your password. Changing the password signs out your other devices.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                  <Building2 size={13} className="text-violet-400" /> Login Username
                </Label>
                <Input
                  value={loginUsername}
                  onChange={(e) => { setLoginUsername(e.target.value); setPwdError(""); }}
                  placeholder="your_username"
                  autoComplete="username"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                  <Mail size={13} className="text-violet-400" /> Admin Email
                </Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setPwdError(""); }}
                  placeholder="your@email.com"
                  autoComplete="email"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500"
                />
                <p className="text-slate-600 text-xs">Used for OTP and "Forgot Password".</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Lock size={13} className="text-violet-400" /> New Password <span className="text-slate-500 font-normal">(optional)</span>
              </Label>
              <div className="relative">
                <Input
                  type={showNew ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); setPwdError(""); }}
                  placeholder="Leave blank to keep current password"
                  autoComplete="new-password"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              {newPassword.length > 0 && (
                <div className="flex gap-1.5 items-center">
                  {["weak", "medium", "strong"].map((level) => (
                    <div key={level} className={`h-1 flex-1 rounded-full transition-colors ${
                      pwdStrength === "strong" ? "bg-emerald-500"
                        : pwdStrength === "medium" && level !== "strong" ? "bg-amber-500"
                        : pwdStrength === "weak" && level === "weak" ? "bg-red-500"
                        : "bg-slate-700"
                    }`} />
                  ))}
                  <span className={`text-[10px] font-semibold uppercase ml-1 ${
                    pwdStrength === "strong" ? "text-emerald-400"
                      : pwdStrength === "medium" ? "text-amber-400" : "text-red-400"
                  }`}>{pwdStrength}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Lock size={13} className="text-violet-400" /> Confirm New Password
              </Label>
              <div className="relative">
                <Input
                  type={showConfirm ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setPwdError(""); }}
                  placeholder="Repeat your new password"
                  className={`bg-slate-800/50 text-white placeholder:text-slate-500 pr-10 border-slate-700
                    ${confirmPassword && newPassword !== confirmPassword ? "border-red-500/60" : ""}
                    ${confirmPassword && newPassword === confirmPassword ? "border-emerald-500/60" : ""}
                  `}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-red-400 text-xs">Passwords do not match.</p>
              )}
              {confirmPassword && newPassword === confirmPassword && (
                <p className="text-emerald-400 text-xs flex items-center gap-1">
                  <CheckCircle2 size={12} /> Passwords match
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300 text-sm font-medium flex items-center gap-1.5">
                <Lock size={13} className="text-amber-400" /> Current Password <span className="text-red-400">*</span>
              </Label>
              <div className="relative">
                <Input
                  type={showCurrent ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => { setCurrentPassword(e.target.value); setPwdError(""); }}
                  placeholder="Required to save any change"
                  autoComplete="current-password"
                  className="bg-slate-800/50 border-slate-700 text-white placeholder:text-slate-500 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showCurrent ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {pwdError && (
              <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {pwdError}
              </p>
            )}

            {savedPwd && (
              <div className="flex items-center gap-2 text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                <CheckCircle2 size={15} />
                <span className="text-sm font-medium">Login details updated!</span>
              </div>
            )}

            <div className="pt-1">
              <Button
                onClick={handleAccountUpdate}
                disabled={savingPwd || !currentPassword || !loginChanged}
                className="bg-violet-600 hover:bg-violet-500 text-white font-semibold gap-2"
              >
                {savingPwd ? (
                  <><RefreshCw size={14} className="animate-spin" /> Updating...</>
                ) : (
                  <><ShieldCheck size={14} /> Save Login Details</>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
        )}

        {/* Portal Link */}
        {user && user.role === "admin" && (
          <Card className="border-slate-800 bg-slate-900/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-white flex items-center gap-2">
                <Globe size={14} className="text-indigo-400" /> Your Client Portal Link
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(user as any).isSuperAdmin ? (
                <>
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-800/60 border border-slate-700 group">
                    <p className="font-mono text-indigo-400 text-sm break-all flex-1">{customerPortalLink(user)}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-slate-500 hover:text-white h-7 w-7 p-0"
                      onClick={() => {
                        navigator.clipboard.writeText(customerPortalLink(user));
                        toast({ title: "Portal link copied!" });
                      }}
                    >
                      <Copy size={13} />
                    </Button>
                  </div>
                  <p className="text-slate-600 text-xs">
                    This is the new client portal (number + PIN, codes, payments). Share this link with clients. The old /portal/{(user as any).brandSlug || (user as any).username} link still opens but is the old design.
                  </p>
                </>
              ) : (user as any).brandSlug ? (
                <>
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-800/60 border border-slate-700 group">
                    <p className="font-mono text-indigo-400 text-sm break-all flex-1">
                      {window.location.origin}/portal/{(user as any).brandSlug}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-slate-500 hover:text-white h-7 w-7 p-0"
                      onClick={() => {
                        const url = `${window.location.origin}/portal/${(user as any).brandSlug}`;
                        navigator.clipboard.writeText(url);
                        toast({ title: "Portal link copied!" });
                      }}
                    >
                      <Copy size={13} />
                    </Button>
                  </div>
                  <p className="text-slate-600 text-xs">
                    This branded link is what you share with customers. It uses your public brand name slug instead of your login username.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-800/60 border border-slate-700">
                    <p className="font-mono text-slate-400 text-sm break-all flex-1">
                      {window.location.origin}/portal/{(user as any).username}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-slate-500 hover:text-white h-7 w-7 p-0"
                      onClick={() => {
                        const url = `${window.location.origin}/portal/${(user as any).username}`;
                        navigator.clipboard.writeText(url);
                        toast({ title: "Portal link copied!" });
                      }}
                    >
                      <Copy size={13} />
                    </Button>
                  </div>
                  <p className="text-amber-400 text-xs flex items-start gap-1.5">
                    <Tag size={11} className="mt-0.5 shrink-0" />
                    Set a <strong>Public Brand Name</strong> above and save to get a branded portal URL (e.g. /portal/thesubspot) instead of your login username.
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Customer portal colour theme
// ---------------------------------------------------------------------------
const PORTAL_THEME_OPTIONS = [
  { id: "indigo", name: "Blue / Indigo", hero: "#0b0b1a", glow: "radial-gradient(18rem 9rem at 10% -10%, rgba(99,102,241,.65), transparent 60%), radial-gradient(12rem 8rem at 100% 0%, rgba(229,9,20,.4), transparent 60%)", btn: "linear-gradient(90deg,#4f46e5,#7c3aed)" },
  { id: "orange", name: "Orange / Sunset", hero: "#170b04", glow: "radial-gradient(18rem 9rem at 10% -10%, rgba(249,115,22,.7), transparent 60%), radial-gradient(12rem 8rem at 100% 0%, rgba(244,63,94,.45), transparent 60%)", btn: "linear-gradient(90deg,#f97316,#f43f5e)" },
];

// The seller's own admin panel can use every system theme.
const ADMIN_THEME_OPTIONS = [
  ...PORTAL_THEME_OPTIONS,
  { id: "green", name: "Green / Neon", hero: "#030a04", glow: "radial-gradient(18rem 9rem at 10% -10%, rgba(132,204,22,.6), transparent 60%), radial-gradient(12rem 8rem at 100% 0%, rgba(34,197,94,.45), transparent 60%)", btn: "linear-gradient(90deg,#16a34a,#84cc16)" },
  { id: "crimson", name: "Crimson Noir", hero: "#02060e", glow: "radial-gradient(18rem 9rem at 10% -10%, rgba(197,3,55,.7), transparent 60%), radial-gradient(12rem 8rem at 100% 0%, rgba(225,29,72,.35), transparent 60%)", btn: "linear-gradient(90deg,#c50337,#e11d48)" },
];

function PortalThemeCard() {
  const { toast } = useToast();
  const [theme, setTheme] = useState<string>("");
  const [saving, setSaving] = useState("");

  useEffect(() => {
    fetch(`${getApiBase()}/api/sellers/portal-theme`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setTheme(d?.portalTheme || "indigo"))
      .catch(() => setTheme("indigo"));
  }, []);

  async function choose(id: string) {
    setSaving(id);
    try {
      const r = await fetch(`${getApiBase()}/api/sellers/portal-theme`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ theme: id }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setTheme(d.portalTheme);
      toast({ title: "Portal theme saved", description: "Customers see it on their next page load." });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSaving("");
    }
  }

  return (
    <Card className="border-slate-800">
      <CardHeader>
        <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
          <Palette size={16} className="text-indigo-400" /> Client Portal Theme
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          {PORTAL_THEME_OPTIONS.map(o => {
            const active = theme === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => choose(o.id)}
                disabled={!theme || saving !== ""}
                className={`text-left rounded-xl border-2 overflow-hidden transition ${active ? "border-white" : "border-slate-800 hover:border-slate-600"}`}
              >
                <div className="relative h-24" style={{ background: o.hero }}>
                  <div className="absolute inset-0" style={{ background: o.glow }} />
                  <div className="absolute left-3 top-3 h-2 w-16 rounded bg-white/80" />
                  <div className="absolute left-3 top-7 h-2 w-24 rounded bg-white/40" />
                  <div className="absolute right-3 bottom-3 h-6 w-20 rounded-lg" style={{ background: o.btn }} />
                </div>
                <div className="px-3 py-2 flex items-center justify-between text-sm">
                  <span className="text-white font-medium">{o.name}</span>
                  {saving === o.id ? <RefreshCw size={14} className="animate-spin text-slate-400" />
                    : active ? <CheckCircle2 size={16} className="text-emerald-400" /> : null}
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-slate-500 text-xs">
          Changes the colours of your client portal. To preview without saving, add <span className="font-mono">?theme=orange</span> or <span className="font-mono">?theme=indigo</span> to the portal link.
        </p>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Front page only: Auto (follow the system theme) or a fixed Blue/Orange/Green.
// ---------------------------------------------------------------------------
const LANDING_THEME_OPTIONS = [
  { id: "", name: "Auto", note: "Same as system", swatch: "linear-gradient(135deg, #6366f1 50%, #f97316 50%)" },
  { id: "indigo", name: "Blue", note: "", swatch: "linear-gradient(135deg, #6366f1, #8b5cf6)" },
  { id: "orange", name: "Orange", note: "", swatch: "linear-gradient(135deg, #f97316, #ea580c)" },
  { id: "green", name: "Green", note: "Neon", swatch: "linear-gradient(135deg, #a3ff12, #16a34a)" },
  { id: "crimson", name: "Crimson", note: "Noir", swatch: "linear-gradient(135deg, #c50337, #02060e)" },
];

function LandingThemePicker() {
  const { toast } = useToast();
  const [value, setValue] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${getApiBase()}/api/sellers/portal-theme`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setValue(d?.landingTheme || ""))
      .catch(() => setValue(""));
  }, []);

  async function choose(id: string) {
    setSaving(id);
    try {
      const r = await fetch(`${getApiBase()}/api/sellers/landing-theme`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ theme: id }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setValue(d.landingTheme);
      toast({ title: "Front page theme saved", description: "Visitors see it within a minute." });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="pt-3 border-t border-slate-800 space-y-2">
      <p className="text-sm text-white font-medium">Front page theme</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {LANDING_THEME_OPTIONS.map(o => {
          const active = value === o.id;
          return (
            <button
              key={o.id || "auto"}
              type="button"
              disabled={value === null || saving !== null}
              onClick={() => choose(o.id)}
              className={`flex items-center gap-2 rounded-lg border-2 px-2.5 py-2 text-left transition ${active ? "border-white" : "border-slate-800 hover:border-slate-600"}`}
            >
              <span className="w-6 h-6 rounded-md shrink-0" style={{ background: o.swatch }} />
              <span className="min-w-0">
                <span className="block text-sm text-white leading-tight">{o.name}</span>
                {o.note && <span className="block text-[10px] text-slate-500 leading-tight">{o.note}</span>}
              </span>
              {saving === o.id ? <RefreshCw size={13} className="ml-auto animate-spin text-slate-400" />
                : active ? <CheckCircle2 size={14} className="ml-auto text-emerald-400" /> : null}
            </button>
          );
        })}
      </div>
      <p className="text-slate-500 text-xs">Only changes the public front page. Preview any theme with <span className="font-mono">?theme=green</span> on the front page link.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Whole-system theme (admin panel; the main admin's choice also colours the
// public front page and sign-in page).
// ---------------------------------------------------------------------------
function SystemThemeCard({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const { toast } = useToast();
  const [theme, setTheme] = useState<string>("");
  const [saving, setSaving] = useState("");

  useEffect(() => {
    fetch(`${getApiBase()}/api/sellers/portal-theme`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setTheme(d?.adminTheme || "indigo"))
      .catch(() => setTheme("indigo"));
  }, []);

  async function choose(id: string) {
    setSaving(id);
    applySystemTheme(id); // preview instantly
    try {
      const r = await fetch(`${getApiBase()}/api/sellers/admin-theme`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ theme: id }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setTheme(d.adminTheme);
      toast({ title: "System theme saved" });
    } catch (e: any) {
      applySystemTheme(theme || "indigo");
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSaving("");
    }
  }

  return (
    <Card className="border-slate-800">
      <CardHeader>
        <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
          <Palette size={16} className="text-indigo-400" /> System Theme
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          {ADMIN_THEME_OPTIONS.map(o => {
            const active = theme === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => choose(o.id)}
                disabled={!theme || saving !== ""}
                className={`text-left rounded-xl border-2 overflow-hidden transition ${active ? "border-white" : "border-slate-800 hover:border-slate-600"}`}
              >
                <div className="relative h-24 flex" style={{ background: "#0b0f1a" }}>
                  <div className="w-1/4 h-full border-r border-white/5 p-2 space-y-1.5" style={{ background: "#0f1424" }}>
                    <div className="h-1.5 w-full rounded bg-white/20" />
                    <div className="h-1.5 w-full rounded" style={{ background: o.btn }} />
                    <div className="h-1.5 w-full rounded bg-white/10" />
                    <div className="h-1.5 w-full rounded bg-white/10" />
                  </div>
                  <div className="flex-1 p-3 relative">
                    <div className="absolute inset-0 opacity-60" style={{ background: o.glow }} />
                    <div className="relative h-2 w-16 rounded bg-white/70" />
                    <div className="relative mt-2 h-2 w-24 rounded bg-white/30" />
                    <div className="absolute right-3 bottom-3 h-6 w-16 rounded-lg" style={{ background: o.btn }} />
                  </div>
                </div>
                <div className="px-3 py-2 flex items-center justify-between text-sm">
                  <span className="text-white font-medium">{o.name}</span>
                  {saving === o.id ? <RefreshCw size={14} className="animate-spin text-slate-400" />
                    : active ? <CheckCircle2 size={16} className="text-emerald-400" /> : null}
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-slate-500 text-xs">
          Colours of the whole admin panel{isSuperAdmin ? ", the front page and the sign-in page" : ""}. The client portal has its own setting below.
        </p>
        {isSuperAdmin && <LandingThemePicker />}
      </CardContent>
    </Card>
  );
}
