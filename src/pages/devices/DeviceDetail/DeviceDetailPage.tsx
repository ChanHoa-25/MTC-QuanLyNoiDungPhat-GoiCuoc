import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { message } from "antd";
import dayjs from "dayjs";

import { ROUTES } from "../../../constants/route.constants";

import { useDevices } from "../../../contexts/DeviceContext";
import { usePermission } from "../../../contexts/PermissionContext";

import AppButton from "../../../components/common/AppButton";
import AppModal from "../../../components/common/AppModal";
import AppTabs from "../../../components/common/AppTabs";
import type { AppTabItem } from "../../../components/common/AppTabs";
import deviceApi from "../../../api/deviceApi";
import type { DeviceActivationCodeResponse } from "../../../api/deviceApi";

import DeviceInfo from "./DeviceInfo";
import DeviceSchedule from "./DeviceSchedule";
import DeviceBroadcastHistory from "../DeviceBroadcastHistory";
import DeviceActivityHistory from "../DeviceActivityHistory";

import "./DeviceDetailPage.css";

// Kiểu dữ liệu các tab
type DeviceDetailTab = "info" | "broadcast-history" | "activity-history";

// Danh sách tab
const tabItems: AppTabItem[] = [
  {
    key: "info",
    label: "Thông tin thiết bị",
  },
  {
    key: "broadcast-history",
    label: "Lịch sử phát bản tin",
  },
  {
    key: "activity-history",
    label: "Lịch sử hoạt động của thiết bị",
  },
];

// Kiểm tra key tab hợp lệ
function isDeviceDetailTab(key: string): key is DeviceDetailTab {
  return (
    key === "info" || key === "broadcast-history" || key === "activity-history"
  );
}

function DeviceDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  // Lấy dữ liệu thiết bị từ DeviceContext
  const { getDeviceById, loading: devicesLoading } = useDevices();
  const { hasPermission } = usePermission();
  const canManageDevices = hasPermission("DEVICE_MANAGE");

  // Tab đang được chọn
  const [activeTab, setActiveTab] = useState<DeviceDetailTab>("info");
  const [activationOpen, setActivationOpen] = useState(false);
  const [activationLoading, setActivationLoading] = useState(false);
  const [activationCode, setActivationCode] =
    useState<DeviceActivationCodeResponse | null>(null);

  // Lấy thông tin thiết bị theo ID trên URL
  const device = id ? getDeviceById(id) : undefined;

  // Chuyển tab
  const handleTabChange = (key: string) => {
    if (isDeviceDetailTab(key)) {
      setActiveTab(key);
    }
  };

  // Chuyển đến trang chỉnh sửa thiết bị
  const handleEdit = () => {
    if (!device) return;

    navigate(`${ROUTES.DEVICES}/${device.id}/edit`);
  };

  const handleGenerateActivationCode = async () => {
    if (!device || activationLoading) return;

    setActivationOpen(true);
    setActivationLoading(true);
    setActivationCode(null);

    try {
      const result = await deviceApi.generateActivationCode(device.id);
      setActivationCode(result);
    } catch (error) {
      setActivationOpen(false);
      message.error(
        error instanceof Error
          ? error.message
          : "Không thể tạo mã đăng nhập thiết bị.",
      );
    } finally {
      setActivationLoading(false);
    }
  };

  // Kiểm tra thiết bị có tồn tại không
  if (!device && devicesLoading) {
    return (
      <div className="device-detail-page">
        <div className="device-detail-page__panel">
          <h2>Đang tải thiết bị...</h2>
        </div>
      </div>
    );
  }

  if (!device) {
    return (
      <div className="device-detail-page">
        <div className="device-detail-page__panel">
          <h2>Không tìm thấy thiết bị</h2>

          <p>
            Thiết bị không tồn tại hoặc không có trong danh sách dữ liệu hiện
            tại.
          </p>

          <AppButton
            variant="primary"
            width="auto"
            onClick={() => navigate(ROUTES.DEVICES)}>
            Quay lại danh sách thiết bị
          </AppButton>
        </div>
      </div>
    );
  }

  // Hiển thị nội dung theo tab
  const renderTabContent = () => {
    switch (activeTab) {
      case "info":
        return (
          <div className="device-detail-page__info-layout">
            {/* Thông tin thiết bị bên trái */}
            <DeviceInfo
              device={device}
              onEdit={canManageDevices ? handleEdit : undefined}
              onGenerateActivationCode={
                canManageDevices ? handleGenerateActivationCode : undefined
              }
            />

            {/* Lịch phát thiết bị bên phải */}
            <DeviceSchedule deviceId={device.id} />
          </div>
        );

      case "broadcast-history":
        return <DeviceBroadcastHistory deviceId={device.id} />;

      case "activity-history":
        return <DeviceActivityHistory deviceId={device.id} />;

      default:
        return null;
    }
  };

  return (
    <div className="device-detail-page">
      {/* Tabs điều hướng */}
      <AppTabs
        items={tabItems}
        activeKey={activeTab}
        onChange={handleTabChange}
        ariaLabel="Chi tiết thiết bị"
        className="device-detail-page__tabs"
      />

      {/* Nội dung theo tab */}
      <div className="device-detail-page__content" data-device-id={device.id}>
        {renderTabContent()}
      </div>

      <AppModal
        open={activationOpen}
        title="Mã đăng nhập thiết bị"
        width={460}
        onCancel={() => setActivationOpen(false)}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <AppButton
              variant="outline"
              width={130}
              disabled={activationLoading}
              onClick={() => setActivationOpen(false)}>
              Đóng
            </AppButton>
            <AppButton
              variant="primary"
              width={150}
              loading={activationLoading}
              onClick={handleGenerateActivationCode}>
              Tạo mã mới
            </AppButton>
          </div>
        }>
        {activationLoading && <p>Đang tạo mã đăng nhập...</p>}
        {activationCode && (
          <div style={{ textAlign: "center" }}>
            <img
              src={activationCode.qrCodeDataUrl}
              alt="Mã QR đăng nhập thiết bị"
              width={220}
              height={220}
              style={{ display: "block", margin: "0 auto 12px" }}
            />
            <p>
              Mã thiết bị: <strong>{activationCode.deviceCode}</strong>
            </p>
            <p>
              Mã 6 số: <strong style={{ fontSize: 24 }}>{activationCode.otp}</strong>
            </p>
            <p>
              Hết hạn: {dayjs(activationCode.expiresAt).format("DD/MM/YYYY HH:mm:ss")}
            </p>
            <p>Mỗi mã chỉ dùng một lần. Tạo mã mới sẽ vô hiệu mã hiện tại.</p>
          </div>
        )}
      </AppModal>
    </div>
  );
}

export default DeviceDetailPage;
