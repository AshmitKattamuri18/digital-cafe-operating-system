import { Navigate, useLocation } from "react-router-dom";

/* Entry point preserves the table handoff (?table=) into the menu. */
export function CustomerHomePage() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/customer/menu", search }} replace />;
}
