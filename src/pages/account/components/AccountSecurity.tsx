import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import dayjs from "dayjs";

import { userApi } from "../../../api/userApi";
import { useAuth } from "../../../contexts/AuthContext";
import { authStorage } from "../../../utils/authStorage";

import "./AccountSecurity.css";

interface SecurityItem {
  key: string;
  title: string;
  description: string;
  onClick: () => void;
}

interface AccountSecurityProps {
  onChangePassword: () => void;
  onTwoFactor: () => void;
  onLoginActivity: () => void;
}

interface SecurityStatus {
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
}

const formatRelativeTime = (value: string): string => {
  const date = dayjs(value);

  if (!date.isValid()) {
    return "Không xác định";
  }

  const now = dayjs();

  const minutes = now.diff(date, "minute");
  const hours = now.diff(date, "hour");
  const days = now.diff(date, "day");

  if (minutes < 1) {
    return "Vừa xong";
  }

  if (minutes < 60) {
    return `${minutes} phút trước`;
  }

  if (hours < 24) {
    return `${hours} giờ trước`;
  }

  if (days < 7) {
    return `${days} ngày trước`;
  }

  return `Từ ${date.format("DD/MM/YY")}`;
};

function AccountSecurity({
  onChangePassword,
  onTwoFactor,
  onLoginActivity,
}: AccountSecurityProps) {
  const { user } = useAuth();

  const userId = user?.userId;

  const [securityStatus, setSecurityStatus] = useState<SecurityStatus | null>(
    null,
  );

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const sessionVersion = authStorage.getSessionVersion();

    const isCurrentSession = () =>
      active &&
      authStorage.isAuthenticated() &&
      authStorage.getSessionVersion() === sessionVersion;

    setSecurityStatus(null);

    if (!userId) {
      setLoading(false);
      return;
    }

    const fetchSecurityStatus = async () => {
      setLoading(true);

      try {
        const userData = await userApi.getById(userId);

        if (!isCurrentSession()) return;

        if (
          userData.id !== userId ||
          typeof userData.twoFactorEnabled !== "boolean"
        ) {
          throw new Error("Thông tin tài khoản không hợp lệ.");
        }

        setSecurityStatus({
          twoFactorEnabled: userData.twoFactorEnabled,
          lastLoginAt: userData.lastLoginAt ?? null,
        });
      } catch {
        if (isCurrentSession()) {
          setSecurityStatus(null);
        }
      } finally {
        if (isCurrentSession()) {
          setLoading(false);
        }
      }
    };

    void fetchSecurityStatus();

    return () => {
      active = false;
    };
  }, [userId]);

  const twoFactorDescription = loading
    ? "Đang tải trạng thái..."
    : !securityStatus
      ? "Không thể tải trạng thái"
      : securityStatus.twoFactorEnabled
        ? "Đang bật"
        : "Đang tắt";

  const loginActivityDescription = loading
    ? "Đang tải thông tin..."
    : !securityStatus
      ? "Không thể tải thông tin đăng nhập"
      : securityStatus.lastLoginAt
        ? `Đăng nhập gần nhất: ${formatRelativeTime(
            securityStatus.lastLoginAt,
          )}`
        : "Chưa có thông tin đăng nhập";

  const items: SecurityItem[] = [
    {
      key: "password",
      title: "Thay đổi mật khẩu",
      description: "Cập nhật mật khẩu tài khoản",
      onClick: onChangePassword,
    },
    {
      key: "two-factor",
      title: "Xác thực hai bước",
      description: twoFactorDescription,
      onClick: onTwoFactor,
    },
    {
      key: "activity",
      title: "Hoạt động đăng nhập",
      description: loginActivityDescription,
      onClick: onLoginActivity,
    },
  ];

  return (
    <section className="account-security">
      <h2 className="account-security__title">Mật khẩu và bảo mật</h2>

      <div className="account-security__content">
        <div className="account-security__intro">
          <h3>Đăng nhập &amp; khôi phục</h3>

          <p>
            Quản lý mật khẩu, hoạt động đăng nhập và phương thức khôi phục của
            bạn.
          </p>
        </div>

        <div className="account-security__list">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              className="account-security__item"
              onClick={item.onClick}>
              <div className="account-security__item-info">
                <h4>{item.title}</h4>
                <p>{item.description}</p>
              </div>

              <span className="account-security__arrow">
                <ChevronRight size={30} strokeWidth={2} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default AccountSecurity;
