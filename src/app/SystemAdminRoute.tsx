import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { authApi } from "../api/authApi";
import { ROUTES } from "../constants/route.constants";
import { isSystemAdminUser } from "../utils/authRole";

function SystemAdminRoute() {
  const [status, setStatus] = useState<"checking" | "allowed" | "denied">(
    "checking",
  );

  useEffect(() => {
    let active = true;

    const verifyAdmin = async () => {
      try {
        const user = await authApi.getMe();
        if (!active) return;
        setStatus(isSystemAdminUser(user) ? "allowed" : "denied");
      } catch {
        if (!active) return;
        setStatus("denied");
      }
    };

    void verifyAdmin();

    return () => {
      active = false;
    };
  }, []);

  if (status === "checking") {
    return null;
  }

  if (status === "denied") {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  return <Outlet />;
}

export default SystemAdminRoute;
