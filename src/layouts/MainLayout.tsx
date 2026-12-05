import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Layout } from "antd";
import { Outlet } from "react-router-dom";

import AppSidebar from "./components/AppSidebar";
import AppHeader from "./components/AppHeader";
import AppActionPanel from "../components/common/AppActionPanel";
import SystemUserSidebarFooter from "./components/SystemUserSidebarFooter";
import WelcomeModal from "../components/common/WelcomeModal";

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

  const isSystemUser = variant === "system-user";

  // Quyền xem danh mục lĩnh vực
  const canViewCategories =
    !loading && !error && getCategoryPermissions(user).canView;

  // Quyền quản lý vai trò
  const canManageRoles = !loading && !error && hasPermission("ROLES_MANAGE");

  // Lọc menu theo quyền của tài khoản
  const menu = useMemo(() => {
    // Giữ nguyên menu System User
    if (isSystemUser) {
      return systemUserMenu;
    }

    // Lọc menu End User
    return endUserMenu.map((item) => {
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
          // Danh mục lĩnh vực
          if (child.key === ROUTES.SETTINGS_CATEGORIES) {
            return canViewCategories;
          }

          // Quản lý vai trò
          if (child.key === ROUTES.SETTINGS_ROLES) {
            return canManageRoles;
          }

          // Giữ nguyên các menu khác
          return true;
        }),
      };
    });
  }, [isSystemUser, canViewCategories, canManageRoles]);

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
