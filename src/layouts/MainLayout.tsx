import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Layout } from "antd";
import { Navigate, Outlet, useMatch } from "react-router-dom";

import AppSidebar from "./components/AppSidebar";
import AppHeader from "./components/AppHeader";
import AppActionPanel from "../components/common/AppActionPanel";
import SystemUserSidebarFooter from "./components/SystemUserSidebarFooter";
import WelcomeModal from "../components/common/WelcomeModal";
import ScheduledBroadcastPlayer, {
  playbackDemoEnabled,
} from "./components/ScheduledBroadcastPlayer";

import { endUserMenu, systemUserMenu } from "../config/menu";
import type { UserType } from "../config/menu";

import { useAuth } from "../contexts/AuthContext";
import { usePermission } from "../contexts/PermissionContext";
import { ROUTES } from "../constants/route.constants";
import { getCategoryPermissions } from "../utils/categoryPermission";

import {
  ActionPanelProvider,
  useActionPanel,
} from "../contexts/ActionPanelContext";

import "./MainLayout.css";

const { Header, Content, Footer } = Layout;

interface MainLayoutProps {
  variant?: UserType;
  sidebarFooter?: ReactNode;
}

function MainLayoutContent({
  variant = "end-user",
  sidebarFooter,
}: MainLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);

  const { actions } = useActionPanel();
  const { user, loading, error } = useAuth();
  const { hasPermission } = usePermission();
  const isDistributorsPage = useMatch(ROUTES.SETTINGS_DISTRIBUTORS) !== null;

  const isSystemUser = variant === "system-user";
  const canViewSystemSettings =
    !isSystemUser &&
    !loading &&
    !error &&
    Boolean(user?.organizationId) &&
    !user?.facilityId &&
    ["ADMINISTRATOR", "Administrator"].includes(user?.role ?? "");

  // Quyền xem danh mục lĩnh vực
  const canViewCategories =
    !loading && !error && getCategoryPermissions(user).canView;

  // Quyền quản lý vai trò
  const canManageRoles = !loading && !error && hasPermission("ROLES_MANAGE");

  // Quyền xem danh mục nhà phân phối thiết bị
  const canViewDistributors =
    !isSystemUser &&
    !loading &&
    !error &&
    Boolean(user?.organizationId) &&
    ["ADMINISTRATOR", "Administrator", "IT"].includes(user?.role ?? "");

  // Quyền xem nhật ký người dùng
  const canViewUserLogs = !loading && !error && hasPermission("AUDITLOG_VIEW");

  const canViewReports =
    !isSystemUser &&
    !loading &&
    !error &&
    Boolean(user?.organizationId) &&
    hasPermission("REPORT_VIEW");

  const canViewFacilities =
    !isSystemUser && !loading && !error && hasPermission("ORGS_VIEW");

  // Lọc menu theo quyền của tài khoản
  const menu = useMemo(() => {
    // Lọc menu System User
    if (isSystemUser) {
      return systemUserMenu.map((item) => {
        if (typeof item === "string" || !item.children) {
          return item;
        }

        return {
          ...item,
          children: item.children.filter((child) => {
            if (child.key === ROUTES.SETTINGS_LOGS) {
              return canViewUserLogs;
            }

            return true;
          }),
        };
      });
    }

    // Lọc menu End User
    return endUserMenu
      .filter((item) => {
        if (typeof item === "string") {
          return true;
        }

        if (item.key === ROUTES.REPORTS) {
          return canViewReports;
        }

        if (item.key === ROUTES.FACILITIES) {
          return canViewFacilities;
        }

        return true;
      })
      .map((item) => {
        if (
          typeof item === "string" ||
          item.key !== ROUTES.SETTINGS ||
          !item.children
        ) {
          return item;
        }

        return {
          ...item,
          children: item.children.filter((child) => {
            if (child.key === ROUTES.SETTINGS_CATEGORIES) {
              return canViewCategories;
            }

            if (child.key === ROUTES.SETTINGS_ROLES) {
              return canManageRoles;
            }
            if (child.key === ROUTES.SETTINGS_SYSTEM) {
              return canViewSystemSettings;
            }

            if (child.key === ROUTES.SETTINGS_DISTRIBUTORS) {
              return canViewDistributors;
            }

            if (child.key === ROUTES.SETTINGS_LOGS) {
              return canViewUserLogs;
            }

            return true;
          }),
        };
      });
  }, [
    isSystemUser,
    canViewCategories,
    canManageRoles,
    canViewDistributors,
    canViewSystemSettings,
    canViewUserLogs,
    canViewReports,
    canViewFacilities,
  ]);

  if (isDistributorsPage && !canViewDistributors) {
    return <Navigate to={ROUTES.FORBIDDEN} replace />;
  }

  const handleCollapse = () => {
    setCollapsed((prev) => !prev);
  };

  return (
    <Layout className="main-layout">
      <AppSidebar
        collapsed={collapsed}
        onCollapse={handleCollapse}
        menu={menu}
        footer={
          isSystemUser ? (
            <SystemUserSidebarFooter collapsed={collapsed} />
          ) : undefined
        }
      />

      <Layout className="main-layout-right">
        <Header className="app-header">
          <AppHeader variant={isSystemUser ? "system-user" : "default"} />
        </Header>

        {/* Đặt bộ hẹn giờ ở layout để chuyển từ Bản tin sang Dashboard vẫn chờ phát. */}
        {playbackDemoEnabled && !isSystemUser && user?.userId && (
          <ScheduledBroadcastPlayer key={user.userId} userId={user.userId} />
        )}

        <div className="app-body">
          <Content className="app-content">
            <Outlet />
          </Content>

          {actions.length > 0 && <AppActionPanel actions={actions} />}
        </div>

        <Footer className="app-footer">
          <span className="powered-by">Powered by </span>
          <span className="brand-name">AltaSoftware</span>
        </Footer>
      </Layout>

      {!isSystemUser && <WelcomeModal />}
    </Layout>
  );
}

function MainLayout({ sidebarFooter }: MainLayoutProps) {
  const { isSystemUser } = useAuth();
  const variant: UserType = isSystemUser ? "system-user" : "end-user";

  return (
    <ActionPanelProvider key={variant}>
      <MainLayoutContent variant={variant} sidebarFooter={sidebarFooter} />
    </ActionPanelProvider>
  );
}

export default MainLayout;
