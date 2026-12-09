import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cast, MapPin, MonitorSpeaker } from "lucide-react";
import { Spin } from "antd";

import DashboardStatCard from "../../components/dashboard/DashboardStatCard/DashboardStatCard";
import DashboardStorageCard from "./components/DashboardStorageCard";
import DashboardMap from "../../components/dashboard/DashboardMap/DashboardMap";
import AppSelect from "../../components/common/AppSelect";

import { useFacility } from "../../contexts/FacilityContext";
import deviceApi from "../../api/deviceApi";
import { useAuth } from "../../contexts/AuthContext";
import { loadDashboardBroadcasts, scopeDashboardFacilities } from "./dashboardData";
import { reportApi } from "../../api/reportApi";
import subscriptionApi from "../../api/subscriptionApi";
import { ROUTES } from "../../constants/route.constants";

import type { Facility } from "../facilities/types/facility.types";
import type { DashboardFilterStatus } from "./types/dashboard.types";
import type { DashboardMapDevice } from "../../components/dashboard/dashboard.types";

import "leaflet/dist/leaflet.css";
import "./DashboardPage.css";

const statusOptions = [
  {
    label: "Tất cả",
    value: "all",
  },
  {
    label: "Đang hoạt động",
    value: "online",
  },
  {
    label: "Ngưng hoạt động",
    value: "offline",
  },
];

// Hàm kiểm tra thống nhất trạng thái Online theo dữ liệu Backend
export function isDeviceOnline(connectionStatus?: string | null): boolean {
  const status = connectionStatus?.trim().toLowerCase();

  if (!status) return false;

  return [
    "online",
    "connected",
    "kết nối",
    "đã kết nối",
    "đang kết nối",
    "đang hoạt động",
  ].includes(status);
}

// Hàm kiểm tra tọa độ GPS thực tế
function hasValidCoordinates(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}
function flattenFacilities(tree: Facility[]): Facility[] {
  const byId = new Map<string, Facility>();
  const remaining = [...tree];
  while (remaining.length > 0) {
    const item = remaining.pop()!;
    if (byId.has(item.id)) continue;
    byId.set(item.id, item);
    remaining.push(...(item.children ?? []));
  }
  return [...byId.values()];
}

function DashboardPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const {
    organizationId: facilitiesOrganizationId,
    facilities,
    loading: facilitiesLoading,
    error: facilitiesError,
  } = useFacility();
  const organizationId = user?.organizationId;
  const facilityId = user?.facilityId;
  const userId = user?.userId;

  const scopedFacilities = useMemo(() => {
    if (
      !organizationId ||
      facilitiesLoading ||
      facilitiesError ||
      facilitiesOrganizationId !== organizationId
    ) return null;
    try {
      return scopeDashboardFacilities(flattenFacilities(facilities), organizationId, facilityId);
    } catch {
      return null;
    }
  }, [organizationId, facilityId, facilities, facilitiesLoading, facilitiesError, facilitiesOrganizationId]);

  const [status, setStatus] = useState<DashboardFilterStatus>("all");
  const [loading, setLoading] = useState(true);
  const [totalDevices, setTotalDevices] = useState<number | null>(null);
  const [broadcastsCount, setBroadcastsCount] = useState<number | null>(null);
  const [maxDevices, setMaxDevices] = useState<number | null>(null);
  const [storageUsed, setStorageUsed] = useState<number | null>(null);
  const [storageTotal, setStorageTotal] = useState<number | null>(null);
  const [devices, setDevices] = useState<DashboardMapDevice[]>([]);

  useEffect(() => {
    setTotalDevices(null);
    setBroadcastsCount(null);
    setMaxDevices(null);
    setStorageUsed(null);
    setStorageTotal(null);
    setDevices([]);

    if (authLoading || facilitiesLoading) {
      setLoading(true);
      return;
    }
    if (!organizationId || !userId) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    const allowedIds = scopedFacilities ? new Set(scopedFacilities.map(({ id }) => id)) : null;

    const fetchDevices = async () => {
      if (!allowedIds) return;
      try {
        const result = await deviceApi.getAll({ organizationId, facilityId: facilityId || undefined });
        if (!isMounted) return;
        if (!Array.isArray(result)) throw new Error("Dữ liệu thiết bị không hợp lệ.");

        // Cùng phạm vi với trang chi tiết; không mở rộng phạm vi thiết bị BE trả về.
        const allDevices = result.filter((item) =>
          item.organizationId === organizationId && allowedIds.has(item.facilityId),
        );
        setTotalDevices(allDevices.length);
        setDevices(
          allDevices
            .filter((item) => hasValidCoordinates(item.latitude, item.longitude))
            .map((item) => ({
              id: item.id,
              name: item.deviceName || item.deviceCode || "Thiết bị",
              address: item.installationAddress || "Chưa cập nhật địa chỉ",
              lat: item.latitude as number,
              lng: item.longitude as number,
              status: item.activeStatus && isDeviceOnline(item.connectionStatus)
                ? "online"
                : "offline",
            })),
        );
      } catch (error) {
        if (isMounted) console.error("Không thể tải danh sách thiết bị:", error);
      }
    };

    const fetchBroadcasts = async () => {
      if (!allowedIds) return;
      try {
        const rows = await loadDashboardBroadcasts(
          organizationId, facilityId, allowedIds, () => isMounted,
        );
        if (isMounted) setBroadcastsCount(rows.length);
      } catch (error) {
        if (isMounted) console.error("Không thể tải số lượng bản tin:", error);
      }
    };

    const fetchStorage = async () => {
      const [quotaResult, storageResult] = await Promise.allSettled([
        subscriptionApi.getOrganizationQuota(organizationId, { strict: true }),
        facilityId ? Promise.resolve(null) : reportApi.getEndUserStorage(),
      ]);
      if (!isMounted) return;

      const quota = quotaResult.status === "fulfilled" ? quotaResult.value : null;
      const storage = storageResult.status === "fulfilled" ? storageResult.value : null;

      if (quota && quota.maxDevices !== null && Number.isFinite(quota.maxDevices) && quota.maxDevices >= 0) {
        setMaxDevices(quota.maxDevices);
      }
      const quotaGB = quota && Number.isFinite(quota.maxStorageGB) && quota.maxStorageGB >= 0
        ? quota.maxStorageGB
        : null;
      const bytesPerGB = 1024 ** 3;
      if (storage) setStorageUsed(storage.usedBytes / bytesPerGB);
      // Nếu không tải được gói cước, chỉ dùng hạn mức dương mà báo cáo BE xác nhận.
      const reportQuotaGB = storage && storage.limitBytes > 0 ? storage.limitBytes / bytesPerGB : null;
      setStorageTotal(quotaGB ?? reportQuotaGB);
    };

    void Promise.allSettled([fetchDevices(), fetchBroadcasts(), fetchStorage()]).then(() => {
      if (isMounted) setLoading(false);
    });

    return () => { isMounted = false; };
  }, [authLoading, facilitiesLoading, organizationId, facilityId, userId, scopedFacilities]);

  const visibleDevices = useMemo(
    () =>
      devices.filter((device) => status === "all" || device.status === status),
    [devices, status],
  );

  return (
    <div className="dashboard-page" translate="no" aria-busy={loading}>
      {loading && (
        <div className="dashboard-loading" role="status">
          <Spin size="large" />
          <span>Đang đồng bộ dữ liệu...</span>
        </div>
      )}

      <div className="dashboard-spin">
        {/* Thống kê tổng quan */}
        <div className="dashboard-stats">
          <DashboardStatCard
            variant="pink"
            icon={MapPin}
            title="Cơ sở"
            value={scopedFacilities?.length ?? "—"}
            onClick={() => navigate(ROUTES.DASHBOARD_FACILITIES)}
          />

          <DashboardStatCard
            variant="green"
            icon={MonitorSpeaker}
            title="Thiết bị phát bản tin điện tử"
            value={scopedFacilities ? (totalDevices ?? "—") : "—"}
            subtitle={
              maxDevices !== null
                ? `Tối đa: ${maxDevices} thiết bị`
                : "Chưa xác định giới hạn"
            }
            onClick={() => navigate(ROUTES.DASHBOARD_DEVICES)}
          />

          <DashboardStatCard
            variant="cyan"
            icon={Cast}
            title="Bản tin điện tử"
            value={scopedFacilities ? (broadcastsCount ?? "—") : "—"}
            onClick={() => navigate(ROUTES.DASHBOARD_BROADCASTS)}
          />

          <DashboardStorageCard used={storageUsed} total={storageTotal} />
        </div>

        {/* Lọc trạng thái thiết bị */}
        <div className="dashboard-filter">
          <label htmlFor="dashboard-status" className="dashboard-filter__label">
            Trạng thái
          </label>

          <AppSelect
            id="dashboard-status"
            value={status}
            onChange={(value) => setStatus(value as DashboardFilterStatus)}
            options={statusOptions}
            className="dashboard-filter__select"
            width={210}
          />
        </div>

        {/* Bản đồ thiết bị */}
        <DashboardMap devices={visibleDevices} />
      </div>
    </div>
  );
}

export default DashboardPage;
