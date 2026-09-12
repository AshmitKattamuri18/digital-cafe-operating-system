import { Navigate } from "react-router-dom";
import { useKitchen } from "../../store/kitchen";

/* Auth-aware entry: session → dashboard, otherwise → login. The layout
   guard enforces this everywhere; this keeps the bare /kitchen URL sane. */
export function KitchenHomePage() {
  const { staff } = useKitchen();
  return <Navigate to={staff ? "/kitchen/dashboard" : "/kitchen/login"} replace />;
}
