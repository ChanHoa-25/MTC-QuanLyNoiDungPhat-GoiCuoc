import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { Alert, Button, Spin } from "antd";

import { authApi } from "../api/authApi";
import { authStorage, AUTH_SESSION_CHANGED_EVENT } from "../utils/authStorage";
import { getCategoryPermissions } from "../utils/categoryPermission";

function CategoryPermissionRoute() {
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    let requestId = 0;

    const checkPermission = async () => {
      const currentRequest = ++requestId;
      const sessionVersion = authStorage.getSessionVersion();

      const isCurrentRequest = () =>
        active &&
        currentRequest === requestId &&
        sessionVersion === authStorage.getSessionVersion();

      setLoading(true);
      setAllowed(false);
      setError(null);

      try {
        if (!authStorage.isAuthenticated()) {
          return;
        }

        const user = await authApi.getMe();

        if (!isCurrentRequest()) return;

        const permissions = getCategoryPermissions(user);

        setAllowed(permissions.canView);
      } catch (err) {
        if (!isCurrentRequest()) return;

        setAllowed(false);

        setError(
          err instanceof Error
            ? err.message
            : "Không thể kiểm tra quyền truy cập.",
        );
      } finally {
        if (isCurrentRequest()) {
          setLoading(false);
        }
      }
    };

    const handleSessionChanged = () => {
      void checkPermission();
    };

    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, handleSessionChanged);

    void checkPermission();

    return () => {
      active = false;
      requestId += 1;

      window.removeEventListener(
        AUTH_SESSION_CHANGED_EVENT,
        handleSessionChanged,
      );
    };
  }, [retryKey]);

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 300,
        }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 24 }}>
        <Alert
          type="error"
          showIcon
          title="Không thể kiểm tra quyền truy cập"
          description={error}
          action={
            <Button onClick={() => setRetryKey((current) => current + 1)}>
              Thử lại
            </Button>
          }
        />
      </div>
    );
  }

  if (!allowed) {
    return <Navigate to="/403" replace />;
  }

  return <Outlet />;
}

export default CategoryPermissionRoute;
