import { useRef, useState } from "react";
import { message } from "antd";
import { LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../../contexts/AuthContext";
import { authApi } from "../../../api/authApi";
import { authStorage } from "../../../utils/authStorage";
import { ROUTES } from "../../../constants/route.constants";

import AppConfirmModal from "../../../components/common/AppConfirmModal";

import "./LoginActivity.css";

function LoginActivityDetailPage() {
  const navigate = useNavigate();

  const { user } = useAuth();

  const [openConfirm, setOpenConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const logoutRef = useRef(false);

  const handleLogout = async () => {
    if (logoutRef.current || !authStorage.isAuthenticated()) {
      return;
    }

    logoutRef.current = true;
    setLoggingOut(true);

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

      message.warning("Không thể xác nhận đăng xuất trên máy chủ.");
    } finally {
      logoutRef.current = false;
      setLoggingOut(false);
      setOpenConfirm(false);

      if (!authStorage.isAuthenticated()) {
        navigate(ROUTES.LOGIN, {
          replace: true,
        });
      }
    }
  };

  return (
    <div className="login-activity-page login-activity-page--detail">
      <div className="login-activity-card">
        <h2 className="login-activity-title">Trình duyệt hiện tại</h2>

        <div className="login-activity-underline" />

        <section className="login-activity-detail-section">
          <h3>Hoạt động gần nhất</h3>

          <div className="login-activity-device">
            <div className="login-activity-device-info">
              <h3>Chưa có thông tin vị trí đăng nhập</h3>

              <p>Chưa có dữ liệu hoạt động riêng của thiết bị.</p>
            </div>

            <button
              type="button"
              className="login-activity-logout"
              disabled={loggingOut || !user}
              onClick={() => setOpenConfirm(true)}>
              Đăng xuất
              <LogOut size={20} strokeWidth={2} />
            </button>
          </div>
        </section>

        <section className="login-activity-detail-section">
          <h3>Lần đầu đăng nhập</h3>

          <div className="login-activity-device">
            <div className="login-activity-device-info">
              <h3>Chưa có thông tin vị trí đăng nhập</h3>

              <p>Backend chưa hỗ trợ thời điểm đăng nhập lần đầu.</p>
            </div>
          </div>
        </section>
      </div>

      <AppConfirmModal
        open={openConfirm}
        type="security"
        title="Đăng xuất thiết bị"
        description="Bạn có chắc chắn muốn đăng xuất khỏi phiên đăng nhập hiện tại không?"
        confirmText="Đăng xuất"
        cancelText="Quay lại"
        confirmLoading={loggingOut}
        onCancel={() => {
          if (!logoutRef.current) {
            setOpenConfirm(false);
          }
        }}
        onConfirm={handleLogout}
      />
    </div>
  );
}

export default LoginActivityDetailPage;
