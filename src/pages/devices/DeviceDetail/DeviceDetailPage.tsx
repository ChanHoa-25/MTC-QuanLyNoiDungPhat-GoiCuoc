import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { message } from "antd";
import dayjs from "dayjs";

import { ROUTES } from "../../../constants/route.constants";

import { useDevices } from "../../../contexts/DeviceContext";
import { useFacility } from "../../../contexts/FacilityContext";
import { flattenFacilities } from "../../facilities/utils/facility.utils";
import { toDeviceView } from "../utils/deviceAdapter";
import type { DeviceResponse } from "../../../types/device.types";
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
  const { id } = useParams<{ id: string }>();
  return <DeviceDetailContent key={id} id={id} />;
}

function DeviceDetailContent({ id }: { id?: string }) {
  const navigate = useNavigate();
  const { getDeviceById } = useDevices();
  const { facilities } = useFacility();
  const { hasPermission } = usePermission();
  const canManageDevices = hasPermission("DEVICE_MANAGE");

  // Tab đang được chọn
  const [activeTab, setActiveTab] = useState<DeviceDetailTab>("info");
  const [activationOpen, setActivationOpen] = useState(false);
  const [activationLoading, setActivationLoading] = useState(false);
  const [activationCode, setActivationCode] =
    useState<DeviceActivationCodeResponse | null>(null);

  const [snapshot, setSnapshot] = useState<DeviceResponse | null>(null);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSnapshot(null);
    setLoadError("");
    if (!id) {
      setLoadError("Không xác định được thiết bị.");
      setDevicesLoading(false);
      return;
    }
    setDevicesLoading(true);
    void deviceApi.getById(id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result || result.id !== id) throw new Error("Dữ liệu thiết bị không hợp lệ.");
        setSnapshot(result);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const status = isAxiosError(error) ? error.response?.status : undefined;
        setLoadError(status === 403 ? "Bạn không có quyền xem thiết bị này."
          : status === 404 ? "Thiết bị không tồn tại hoặc đã bị xóa."
          : "Không thể tải thông tin thiết bị.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDevicesLoading(false);
      });
    return () => controller.abort();
  }, [id, retry]);

  const cached = id ? getDeviceById(id) : undefined;
  const facilityName = snapshot
    ? flattenFacilities(facilities).find((facility) => facility.id === snapshot.facilityId)?.facilityName
      ?? (cached?.facilityId === snapshot.facilityId ? cached.facilityName : "") : "";
  const supplierPhone = snapshot && cached?.apiSnapshot &&
    cached.apiSnapshot.deviceVendorId === snapshot.deviceVendorId &&
    cached.apiSnapshot.vendorName === snapshot.vendorName ? cached.supplierPhone : "";
  const device = snapshot ? toDeviceView(snapshot, facilityName, supplierPhone) : undefined;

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
  if (devicesLoading) {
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
          <h2>Không thể hiển thị thiết bị</h2>
          <p role="alert">{loadError || "Không tìm thấy thiết bị."}</p>
          {id && (
            <AppButton variant="outline" width="auto" onClick={() => setRetry((n) => n + 1)}>
              Thử lại
            </AppButton>
          )}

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
