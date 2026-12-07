import { Button, Result, Spin } from "antd";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { authApi } from "../api/authApi";
import { ROUTES } from "../constants/route.constants";

interface ProtectedRouteProps {
  userType?: "system-user" | "end-user";
}

function ProtectedRoute({ userType }: ProtectedRouteProps) {
  const location = useLocation();

  const { user, loading, error, isAuthenticated, isSystemUser, refreshUser } =
    useAuth();

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />;
  }

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error || !user) {
    return (
      <Result
        status="error"
        title="Không thể xác minh tài khoản"
        subTitle="Vui lòng thử lại hoặc đăng nhập lại."
        extra={[
          <Button key="retry" type="primary" onClick={refreshUser}>
            Thử lại
          </Button>,

          <Button
            key="login"
            onClick={() => {
              void authApi.logoutCurrentSession().catch(() => {});
            }}>
            Đăng nhập lại
          </Button>,
        ]}
      />
    );
  }

  const currentUserType = isSystemUser ? "system-user" : "end-user";

  if (userType && userType !== currentUserType) {
    return <Navigate to={ROUTES.FORBIDDEN} replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
