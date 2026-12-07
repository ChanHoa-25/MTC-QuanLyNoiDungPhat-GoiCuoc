import { ChevronRight, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";

import "./LoginActivity.css";

function LoginActivityPage() {
  const navigate = useNavigate();

  return (
    <div className="login-activity-page login-activity-page--list">
      <div className="login-activity-card">
        <h2 className="login-activity-title">Hoạt động đăng nhập</h2>

        <div className="login-activity-underline" />

        <button
          type="button"
          className="login-activity-device"
          onClick={() => navigate("/account/login-activity/current")}>
          <div className="login-activity-device-info">
            <h3>Trình duyệt hiện tại</h3>

            <p>Chưa có thông tin vị trí đăng nhập</p>
          </div>

          <div className="login-activity-device-action">
            <span className="login-activity-current">Thiết bị này</span>

            <ChevronRight size={28} strokeWidth={1.8} />
          </div>
        </button>

        <section className="login-activity-section">
          <div className="login-activity-section-header">
            <h3>Lần đăng nhập trên thiết bị khác</h3>

            <button
              type="button"
              className="login-activity-logout"
              disabled
              title="Backend chưa hỗ trợ đăng xuất thiết bị khác">
              Chọn thiết bị đăng xuất
              <LogOut size={20} strokeWidth={2} />
            </button>
          </div>

          <div className="login-activity-device-grid">
            <div className="login-activity-empty">
              Backend chưa hỗ trợ danh sách thiết bị đăng nhập.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default LoginActivityPage;
