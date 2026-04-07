import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, getAuthToken } from "@/lib/auth";
import { CurrencyProvider } from "@/contexts/currency-context";

import Dashboard from "@/pages/dashboard";
import Login from "@/pages/login";
import Register from "@/pages/register";
import Finance from "@/pages/finance";
import Customers from "@/pages/customers";
import CheckStatus from "@/pages/check-status";
import ManagePricing from "@/pages/manage-pricing";
import CustomerPortal from "@/pages/customer-portal";
import ShopManager from "@/pages/shop-manager";
import ManageEmployees from "@/pages/manage-employees";
import SaasNetwork from "@/pages/saas-network";
import DynamicPortal from "@/pages/dynamic-portal";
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

setAuthTokenGetter(() => getAuthToken());

const queryClient = new QueryClient();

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
      <Route path="/customer-portal" component={CustomerPortal} />
      <Route path="/portal" component={DynamicPortal} />
      <Route path="/portal/:brandSlug" component={DynamicPortal} />
      <Route path="/" component={Dashboard} />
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
              <Router />
            </AuthProvider>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </CurrencyProvider>
    </QueryClientProvider>
  );
}

export default App;
