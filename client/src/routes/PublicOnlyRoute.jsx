import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import { LoadingScreen, OfflineScreen } from "../components/FullPageMessage.jsx";
import { redirectTarget } from "./redirectTarget.js";

// Login and register. This is the single place that redirects after logging in:
// once status becomes "authenticated", go to state.from if it is safe, otherwise "/".
export function PublicOnlyRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <LoadingScreen />;
  if (status === "offline") return <OfflineScreen />;
  if (status === "authenticated") return <Navigate to={redirectTarget(location.state?.from)} replace />;
  return <Outlet />;
}
