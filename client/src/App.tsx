import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "./contexts/LanguageContext";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import AdminDashboard from "./pages/AdminDashboard";
import AdminArchive from "./pages/AdminArchive";
import AdminDrivers from "./pages/AdminDrivers";
import AdminCustomers from "./pages/AdminCustomers";
import AdminMap from "@/pages/AdminMap";
import AdminStore from "./pages/AdminStore";
import AdminDiscountCoupons from "./pages/AdminDiscountCoupons";
import AdminInventory from "./pages/AdminInventory";
import AdminPurchaseInvoice from "./pages/AdminPurchaseInvoice";
import AdminBarcodeLabels from "./pages/AdminBarcodeLabels";
import AdminChartOfAccounts from "./pages/AdminChartOfAccounts";
import AdminPOSSales from "./pages/AdminPOSSales";
import AdminPOSTerminals from "./pages/AdminPOSTerminals";
import AdminPOSRegister from "./pages/AdminPOSRegister";
import AdminPOSSettings from "./pages/AdminPOSSettings";
import AdminDeliveryPayments from "./pages/AdminDeliveryPayments";
import AdminElectronicPayments from "./pages/AdminElectronicPayments";
import AdminSubscriptions from "./pages/AdminSubscriptions";
import AdminBranches from "./pages/AdminBranches";
import AdminSmartlife from "./pages/AdminSmartlife";
import AdminErpSection from "./pages/AdminErpSection";
import AdminTaxes from "./pages/AdminTaxes";
import AdminRewards from "./pages/AdminRewards";
import AdminOrders from "./pages/AdminOrders";
import AdminPushDevices from "./pages/AdminPushDevices";
import AdminPushLogs from "./pages/AdminPushLogs";
import AdminSettings from "./pages/AdminSettings";
import AdminWhatsApp from "./pages/AdminWhatsApp";
import AdminStats from "./pages/AdminStats";
import AdminSupervision from "./pages/AdminSupervision";
import AdminDeliveryResponseMonitor from "./pages/AdminDeliveryResponseMonitor";
import CustomerPortal from "./pages/CustomerPortal";
import CustomerPaymentResult from "./pages/CustomerPaymentResult";
import DriverPortal from "./pages/DriverPortal";
import MasdarPosPortal from "./pages/MasdarPosPortal";
import MasdarPosCashierLogin from "./pages/MasdarPosCashierLogin";
import MasdarPosCashDrawer from "./pages/MasdarPosCashDrawer";
import MasdarPosSale from "./pages/MasdarPosSale";
import MasdarPosSales from "./pages/MasdarPosSales";
import MasdarPosSyncErrors from "./pages/MasdarPosSyncErrors";
import MasdarPosPayment from "./pages/MasdarPosPayment";
import Home from "./pages/Home";
import Landing from "./pages/Landing";
import AddToHomeScreenBanner from "./components/AddToHomeScreenBanner";
import ManifestPortalSync from "./components/ManifestPortalSync";
import PortalSplashScreen from "./components/PortalSplashScreen";
import VersionUpdateNotice from "./components/VersionUpdateNotice";
import DesktopUpdateNotice from "./components/DesktopUpdateNotice";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/admin" component={Home} />
      <Route path="/driver" component={DriverPortal} />
      <Route path="/customer/payment-result" component={CustomerPaymentResult} />
      <Route path="/customer" component={CustomerPortal} />
      <Route path="/masdar-pos/login" component={MasdarPosCashierLogin} />
      <Route path="/masdar-pos/cash-drawer" component={MasdarPosCashDrawer} />
      <Route path="/masdar-pos/sale" component={MasdarPosSale} />
      <Route path="/masdar-pos/payment" component={MasdarPosPayment} />
      <Route path="/masdar-pos/register" component={AdminPOSRegister} />
      <Route path="/masdar-pos/sales" component={MasdarPosSales} />
      <Route path="/masdar-pos/sync-errors" component={MasdarPosSyncErrors} />
      <Route path="/masdar-pos" component={MasdarPosPortal} />
      <Route path="/dashboard" component={AdminDashboard} />
      <Route path="/orders" component={AdminOrders} />
      <Route path="/drivers" component={AdminDrivers} />
      <Route path="/customers" component={AdminCustomers} />
      <Route path="/map" component={AdminMap} />
      <Route path="/store" component={AdminStore} />
      <Route path="/discount-coupons" component={AdminDiscountCoupons} />
      <Route path="/inventory" component={AdminInventory} />
      <Route path="/admin/inventory" component={AdminInventory} />
      <Route path="/purchases/new" component={AdminPurchaseInvoice} />
      <Route path="/barcode-labels" component={AdminBarcodeLabels} />
      <Route path="/accounting/chart-of-accounts" component={AdminChartOfAccounts} />
      <Route path="/point-of-sale/sales" component={AdminPOSSales} />
      <Route path="/point-of-sale/terminals" component={AdminPOSTerminals} />
      <Route path="/point-of-sale/register" component={AdminPOSRegister} />
      <Route path="/point-of-sale/settings" component={AdminPOSSettings} />
      <Route path="/delivery-payments" component={AdminDeliveryPayments} />
      <Route path="/electronic-payments" component={AdminElectronicPayments} />
      <Route path="/subscriptions" component={AdminSubscriptions} />
      <Route path="/erp/:key" component={AdminErpSection} />
      <Route path="/branches" component={AdminBranches} />
      <Route path="/smartlife" component={AdminSmartlife} />
      <Route path="/taxes" component={AdminTaxes} />
      <Route path="/rewards" component={AdminRewards} />
      <Route path="/supervision" component={AdminSupervision} />
      <Route path="/delivery-monitor" component={AdminDeliveryResponseMonitor} />
      <Route path="/stats" component={AdminStats} />
      <Route path="/archive" component={AdminArchive} />
      <Route path="/settings" component={AdminSettings} />
      <Route path="/whatsapp" component={AdminWhatsApp} />
      <Route path="/push-devices" component={AdminPushDevices} />
      <Route path="/push-logs" component={AdminPushLogs} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <LanguageProvider>
          <TooltipProvider>
            <Toaster position="top-right" />
            <a href="#main-content" className="skip-to-content">تجاوز إلى المحتوى الرئيسي</a>
            <Router />
            <ManifestPortalSync />
            <PortalSplashScreen />
            <AddToHomeScreenBanner />
            <VersionUpdateNotice />
            <DesktopUpdateNotice />
          </TooltipProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
