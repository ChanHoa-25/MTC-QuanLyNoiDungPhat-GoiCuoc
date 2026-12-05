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

  const isSystemUser = variant === "system-user";

  const canViewCategories =
    !loading && !error && getCategoryPermissions(user).canView;
  const menu = useMemo(() => {
    if (isSystemUser) {
      return systemUserMenu;
    }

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
        children: item.children.filter(
          (child) =>
            child.key !== ROUTES.SETTINGS_CATEGORIES || canViewCategories,
        ),
      };
    });
  }, [isSystemUser, canViewCategories]);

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
          <span className="powered-by">Powered by</span>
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
