import { Navigate } from "react-router-dom";
import { useOwner } from "../../store/owner";

/* Auth-aware entry: session → dashboard, otherwise → login. */
export function OwnerHomePage() {
  const { staff } = useOwner();
  return <Navigate to={staff ? "/owner/dashboard" : "/owner/login"} replace />;
}
