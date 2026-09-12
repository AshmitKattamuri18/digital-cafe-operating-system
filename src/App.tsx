import { useMemo } from "react";
import { RouterProvider } from "react-router-dom";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { ToastProvider } from "./components/ui/Toast";
import { CartProvider } from "./store/cart";
import { ExpenseProvider } from "./store/expenses";
import { MenuProvider } from "./store/menu";
import { createAppRouter } from "./routes";

export default function App() {
  const router = useMemo(() => createAppRouter(), []);
  return (
    <ToastProvider>
      <MenuProvider>
        <ExpenseProvider>
          <CartProvider>
            <ErrorBoundary>
              <RouterProvider router={router} />
            </ErrorBoundary>
          </CartProvider>
        </ExpenseProvider>
      </MenuProvider>
    </ToastProvider>
  );
}
