import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dropdown, message } from "antd";
import type { MenuProps } from "antd";
import { LogOut, UserRound, UserCog } from "lucide-react";

import { ROUTES } from "../../constants/route.constants";
import { authApi } from "../../api/authApi";
import { authStorage } from "../../utils/authStorage";
import { useAuth } from "../../contexts/AuthContext";
import avatarImage from "../../assets/images/avatar.png";

import "./SystemUserSidebarFooter.css";

interface SystemUserSidebarFooterProps {
  collapsed: boolean;
}

function SystemUserSidebarFooter({ collapsed }: SystemUserSidebarFooterProps) {
  const navigate = useNavigate();

  const { user, loading } = useAuth();

  const [accountOpen, setAccountOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const loggingOutRef = useRef(false);

  const handleLogout = async () => {
    if (loggingOutRef.current) return;

    loggingOutRef.current = true;
    setLoggingOut(true);
    setAccountOpen(false);

    try {
      const revoked = await authApi.logoutCurrentSession();

      if (authStorage.isAuthenticated()) return;

      if (revoked) {
        message.success("Đăng xuất thành công.");
      } else {
        message.warning(
          "Đã đăng xuất trên thiết bị. Chưa xác nhận thu hồi phiên trên máy chủ.",
        );
      }
    } catch {
      if (authStorage.isAuthenticated()) return;

      message.warning(
        "Đã đăng xuất trên thiết bị. Không thể xác nhận đăng xuất trên máy chủ.",
      );
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);

      if (!authStorage.isAuthenticated()) {
        navigate(ROUTES.LOGIN, {
          replace: true,
        });
      }
    }
  };

  const handleAccountClick: MenuProps["onClick"] = ({ key }) => {
    setAccountOpen(false);

    switch (key) {
      case "profile":
        navigate(ROUTES.PROFILE);
        break;

      case "account":
        navigate("/account");
        break;

      default:
        break;
    }
  };

  const accountMenuItems: MenuProps["items"] = [
    {
      key: "profile",
      icon: <UserRound size={20} strokeWidth={2} />,
      label: "Thông tin cơ bản",
    },
    {
      key: "account",
      icon: <UserCog size={20} strokeWidth={2} />,
      label: "Tài khoản và cài đặt",
    },
  ];

  const displayName = loading
    ? "Đang tải..."
    : user?.fullName || user?.username || "Người dùng";

  const displayLocation =
    user?.facilityName || user?.organizationName || "Hệ thống";

  const displayRole = user?.role || "";

  return (
    <div
      className={`system-sidebar-footer ${
        collapsed ? "system-sidebar-footer--collapsed" : ""
      }`}>
      <Dropdown
        trigger={["click"]}
        placement="topLeft"
        open={accountOpen}
        onOpenChange={setAccountOpen}
        disabled={loading || !user || loggingOut}
        menu={{
          items: accountMenuItems,
          onClick: handleAccountClick,
          className: "system-sidebar-account-menu",
        }}>
        <button
          type="button"
          className="system-sidebar-user"
          disabled={loading || !user || loggingOut}
          aria-label="Tài khoản"
          aria-haspopup="menu"
          aria-expanded={accountOpen}>
          <img
            src={avatarImage}
            alt="Ảnh đại diện"
            className="system-sidebar-avatar"
          />

          {!collapsed && (
            <div className="system-sidebar-user-info">
              <span className="system-sidebar-user-name">{displayName}</span>

              {displayLocation && (
                <span className="system-sidebar-user-location">
                  {displayLocation}
                </span>
              )}

              {displayRole && (
                <span className="system-sidebar-user-role">{displayRole}</span>
              )}
            </div>
          )}
        </button>
      </Dropdown>

      <button
        type="button"
        className="system-sidebar-logout"
        onClick={() => void handleLogout()}
        disabled={loggingOut}
        aria-label="Đăng xuất"
        title={loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}>
        <LogOut size={20} strokeWidth={2} />
      </button>
    </div>
  );
}

export default SystemUserSidebarFooter;
