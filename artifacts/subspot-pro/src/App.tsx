import { ErrorBoundary } from "@/components/error-boundary";
import { Switch, Route, Redirect, Router as WouterRouter, useLocation } from "wouter";
import { useEffect, lazy, Suspense } from "react";

// The shop is a separate site at /shop; its code (and three.js) loads only there.
const ShopHome = lazy(() => import("@/shop/ShopHome"));
const ShopCheckout = lazy(() => import("@/shop/ShopCheckout"));
const ShopOrder = lazy(() => import("@/shop/ShopOrder"));
const ShopAdmin = lazy(() => import("@/shop/admin/ShopAdmin"));
const shopFallback = <div style={{ minHeight: "100vh", background: "#0c0b0d" }} />;
function ShopRoute() {
  return <Suspense fallback={shopFallback}><ShopHome /></Suspense>;
}
function ShopCheckoutRoute() {
  return <Suspense fallback={shopFallback}><ShopCheckout /></Suspense>;
}
function ShopOrderRoute({ params }: { params: { orderNo: string } }) {
  return <Suspense fallback={shopFallback}><ShopOrder params={params} /></Suspense>;
}
function ShopAdminRoute({ params }: { params: { section?: string } }) {
  return <Suspense fallback={<div style={{ minHeight: "100vh", background: "#f3efe8" }} />}><ShopAdmin params={params} /></Suspense>;
}

// Old /customer links (WhatsApp messages, bookmarks) move to /client, keeping ?theme= etc.
function ToClientPortal() {
  const [, navigate] = useLocation();
  useEffect(() => { navigate(`/client${window.location.search}${window.location.hash}`, { replace: true }); }, [navigate]);
  return null;
}
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, getAuthToken } from "@/lib/auth";
import { SystemThemeSync } from "@/lib/theme";
import { PwaRouteSync, isStandalone } from "@/lib/pwa";
import { CurrencyProvider } from "@/contexts/currency-context";

import Dashboard from "@/pages/dashboard";
import Login from "@/pages/login";
import Register from "@/pages/register";
import Finance from "@/pages/finance";
import Customers from "@/pages/customers";
import CheckStatus from "@/pages/check-status";
import ManagePricing from "@/pages/manage-pricing";
import ShopManager from "@/pages/shop-manager";
import ManageEmployees from "@/pages/manage-employees";
import SaasNetwork from "@/pages/saas-network";
import DynamicPortal from "@/pages/dynamic-portal";
import CustomerHome from "@/pages/customer-home";
import HouseholdCodeSettings from "@/pages/household-code-settings";
import WhatsAppBot from "@/pages/whatsapp-bot";
import CustomerPayments from "@/pages/customer-payments";
import BrandingSettings from "@/pages/branding-settings";
import ImportSubscriptions from "@/pages/import-subscriptions";
import CategoryManager from "@/pages/category-manager";
import Trash from "@/pages/trash";
import KnowledgeBase from "@/pages/knowledge-base";
import ForgotPassword from "@/pages/forgot-password";
import VerifyOtp from "@/pages/verify-otp";
import ResetPassword from "@/pages/reset-password";
import Pricing from "@/pages/pricing";
import FeatureRequests from "@/pages/feature-requests";
import Payment from "@/pages/payment";
import BillingHistory from "@/pages/billing-history";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";

setAuthTokenGetter(() => getAuthToken());

const queryClient = new QueryClient();

const DEFAULT_PORTAL_SLUG = import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot";

// The main business gets the new portal; other sellers keep their current one.
function PortalBySlug({ params }: { params: { brandSlug: string } }) {
  return params.brandSlug.toLowerCase() === DEFAULT_PORTAL_SLUG.toLowerCase()
    ? <CustomerHome />
    : <div data-theme="indigo"><DynamicPortal /></div>; // tenants keep their own blue portal
}

// Visitors who are not signed in see the public front page at "/".
// The installed admin app goes straight to the login page instead.
function Home() {
  if (getAuthToken()) return <Dashboard />;
  return isStandalone() ? <Redirect to="/login" replace /> : <Landing />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/verify-otp" component={VerifyOtp} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/check-status" component={CheckStatus} />
      <Route path="/status" component={CheckStatus} />
      {/* Client portal: short link for the main business (/customer = old link) */}
      <Route path="/client" component={CustomerHome} />
      <Route path="/client/" component={CustomerHome} />
      <Route path="/customer" component={ToClientPortal} />
      <Route path="/customer/" component={ToClientPortal} />
      <Route path="/customer-portal" component={CustomerHome} />
      <Route path="/portal" component={CustomerHome} />
      <Route path="/portal/:brandSlug" component={PortalBySlug} />
      <Route path="/shop" component={ShopRoute} />
      <Route path="/shop/" component={ShopRoute} />
      <Route path="/shop/checkout" component={ShopCheckoutRoute} />
      <Route path="/shop/order/:orderNo" component={ShopOrderRoute} />
      <Route path="/shop/admin" component={ShopAdminRoute} />
      <Route path="/shop/admin/:section" component={ShopAdminRoute} />
      <Route path="/welcome" component={Landing} />
      <Route path="/" component={Home} />
      <Route path="/finance" component={Finance} />
      <Route path="/customers" component={Customers} />
      <Route path="/manage-pricing" component={ManagePricing} />
      <Route path="/shop-manager" component={ShopManager} />
      <Route path="/manage-employees" component={ManageEmployees} />
      <Route path="/saas-network" component={SaasNetwork} />
      <Route path="/branding-settings" component={BrandingSettings} />
      <Route path="/admin/import" component={ImportSubscriptions} />
      <Route path="/admin/categories" component={CategoryManager} />
      <Route path="/admin/trash" component={Trash} />
      <Route path="/admin/netflix-code" component={HouseholdCodeSettings} />
      <Route path="/admin/whatsapp-bot" component={WhatsAppBot} />
      <Route path="/admin/customer-payments" component={CustomerPayments} />
      <Route path="/admin/knowledge-base" component={KnowledgeBase} />
      <Route path="/pricing" component={Pricing} />
      <Route path="/feature-requests" component={FeatureRequests} />
      <Route path="/payment" component={Payment} />
      <Route path="/billing-history" component={BillingHistory} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AuthProvider>
              <SystemThemeSync />
              <PwaRouteSync />
              <ErrorBoundary>
                <Router />
              </ErrorBoundary>
            </AuthProvider>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </CurrencyProvider>
    </QueryClientProvider>
  );
}

export default App;
