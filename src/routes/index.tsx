import { Navigate, createBrowserRouter } from "react-router-dom";
import { CustomerLayout } from "../layouts/CustomerLayout";
import { KitchenLayout } from "../layouts/KitchenLayout";
import { OwnerLayout } from "../layouts/OwnerLayout";
import { KitchenProvider } from "../store/kitchen";
import { OwnerProvider } from "../store/owner";
import { LandingPage } from "../pages/LandingPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { CustomerHomePage } from "../pages/customer/CustomerHomePage";
import { CustomerMenuPage } from "../pages/customer/CustomerMenuPage";
import { CustomerCartPage } from "../pages/customer/CustomerCartPage";
import { CustomerOrdersPage } from "../pages/customer/CustomerOrdersPage";
import { CustomerBillPage } from "../pages/customer/CustomerBillPage";
import { CustomerCheckoutPage } from "../pages/customer/CustomerCheckoutPage";
import { CustomerPaymentPage } from "../pages/customer/CustomerPaymentPage";
import { CustomerReceiptPage } from "../pages/customer/CustomerReceiptPage";
import { KitchenHomePage } from "../pages/kitchen/KitchenHomePage";
import { KitchenLoginPage } from "../pages/kitchen/KitchenLoginPage";
import { KitchenDashboardPage } from "../pages/kitchen/KitchenDashboardPage";
import { KitchenOrdersPage } from "../pages/kitchen/KitchenOrdersPage";
import { KitchenTablesPage } from "../pages/kitchen/KitchenTablesPage";
import { KitchenRequestsPage } from "../pages/kitchen/KitchenRequestsPage";
import { OwnerBillsPage } from "../pages/owner/OwnerBillsPage";
import { OwnerHomePage } from "../pages/owner/OwnerHomePage";
import { OwnerLoginPage } from "../pages/owner/OwnerLoginPage";
import { OwnerSessionsPage } from "../pages/owner/OwnerSessionsPage";
import { OwnerDashboardPage } from "../pages/owner/OwnerDashboardPage";
import { OwnerMenuPage } from "../pages/owner/OwnerMenuPage";
import { OwnerOrdersPage } from "../pages/owner/OwnerOrdersPage";
import { OwnerTablesPage } from "../pages/owner/OwnerTablesPage";
import { OwnerExpensesPage } from "../pages/owner/OwnerExpensesPage";
import { OwnerQrPage } from "../pages/owner/OwnerQrPage";
import { OwnerReportsPage } from "../pages/owner/OwnerReportsPage";

/* Phase 1 route foundation. Each leaf is a placeholder page that later
   phases replace in place — paths and layouts stay stable. */
export const appRoutes = [
  { path: "/", element: <LandingPage /> },
  {
    path: "/customer",
    element: <CustomerLayout />,
    children: [
      { index: true, element: <CustomerHomePage /> },
      { path: "menu", element: <CustomerMenuPage /> },
      { path: "cart", element: <CustomerCartPage /> },
      { path: "orders", element: <CustomerOrdersPage /> },
      { path: "bill", element: <CustomerBillPage /> },
      { path: "checkout", element: <CustomerCheckoutPage /> },
      { path: "payment", element: <CustomerPaymentPage /> },
      { path: "receipt", element: <CustomerReceiptPage /> },
    ],
  },
  {
    path: "/kitchen/login",
    element: (
      <KitchenProvider>
        <KitchenLoginPage />
      </KitchenProvider>
    ),
  },
  {
    path: "/kitchen",
    element: <KitchenLayout />,
    children: [
      { index: true, element: <KitchenHomePage /> },
      { path: "dashboard", element: <KitchenDashboardPage /> },
      { path: "orders", element: <KitchenOrdersPage /> },
      { path: "tables", element: <KitchenTablesPage /> },
      { path: "requests", element: <KitchenRequestsPage /> },
    ],
  },
  {
    path: "/owner/login",
    element: (
      <OwnerProvider>
        <OwnerLoginPage />
      </OwnerProvider>
    ),
  },
  {
    path: "/owner",
    element: <OwnerLayout />,
    children: [
      { index: true, element: <OwnerHomePage /> },
      { path: "dashboard", element: <OwnerDashboardPage /> },
      { path: "menu", element: <OwnerMenuPage /> },
      { path: "orders", element: <OwnerOrdersPage /> },
      { path: "tables", element: <OwnerTablesPage /> },
      { path: "sessions", element: <OwnerSessionsPage /> },
      { path: "bills", element: <OwnerBillsPage /> },
      { path: "expenses", element: <OwnerExpensesPage /> },
      { path: "qr", element: <OwnerQrPage /> },
      { path: "reports", element: <OwnerReportsPage /> },
    ],
  },
  { path: "/home", element: <Navigate to="/" replace /> },
  { path: "*", element: <NotFoundPage /> },
];

export function createAppRouter() {
  return createBrowserRouter(appRoutes);
}
