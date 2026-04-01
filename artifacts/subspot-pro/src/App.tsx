import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, getAuthToken } from "@/lib/auth";

import Dashboard from "@/pages/dashboard";
import Login from "@/pages/login";
import Finance from "@/pages/finance";
import Customers from "@/pages/customers";
import CheckStatus from "@/pages/check-status";
import ManagePricing from "@/pages/manage-pricing";
import CustomerPortal from "@/pages/customer-portal";
import ShopManager from "@/pages/shop-manager";
import NotFound from "@/pages/not-found";

setAuthTokenGetter(() => getAuthToken());

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/check-status" component={CheckStatus} />
      <Route path="/status" component={CheckStatus} />
      <Route path="/" component={Dashboard} />
      <Route path="/finance" component={Finance} />
      <Route path="/customers" component={Customers} />
      <Route path="/manage-pricing" component={ManagePricing} />
      <Route path="/customer-portal" component={CustomerPortal} />
      <Route path="/shop-manager" component={ShopManager} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
