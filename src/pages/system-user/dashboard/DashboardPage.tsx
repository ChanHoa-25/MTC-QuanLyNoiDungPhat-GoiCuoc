import { useEffect, useMemo, useState } from "react";
import { MapPin, MonitorPlay, AudioLines } from "lucide-react";
import { Alert, Button, Empty, Spin } from "antd";

import DashboardStatCard from "../../../components/dashboard/DashboardStatCard/DashboardStatCard";
import DashboardMap from "../../../components/dashboard/DashboardMap/DashboardMap";
import AppSelect from "../../../components/common/AppSelect";

import type {
  DashboardStatCardProps,
  DashboardMapDevice,
} from "../../../components/dashboard/dashboard.types";
import type { FilterStatus } from "./types/dashboardAdmin.types";

import { organizationApi } from "../../../api/organizationApi";
import type { OrganizationItem } from "../../../api/organizationApi";
import axiosInstance from "../../../api/axiosInstance";
import { packageApi } from "../../../api/packageApi";
import type { SubscriptionItem } from "../../../api/subscriptionApi";
import type { ApiResponse } from "../../../types/api.types";
import { reportApi } from "../../../api/reportApi";
import type { SystemStorageReport } from "../../../api/reportApi";
import { deviceApi } from "../../../api/deviceApi";

import "./DashboardPage.css";

const STATUS_OPTIONS = [
  { label: "Tất cả", value: "all" },
  { label: "Đang kết nối", value: "online" },
  { label: "Mất kết nối", value: "offline" },
];

function validCoordinates(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    !(latitude === 0 && longitude === 0)
  );
}

function connectionStatus(value?: string | null): DashboardMapDevice["status"] {
  return ["online", "đang kết nối"].includes((value ?? "").trim().toLowerCase())
    ? "online"
    : "offline";
}

async function getDashboardSubscriptions(): Promise<SubscriptionItem[]> {
  const { data } =
    await axiosInstance.get<ApiResponse<SubscriptionItem[]>>("/Subscriptions");
  if (!data?.success || !Array.isArray(data.data)) {
    throw new Error(data?.message || "Không thể tải danh sách thuê bao.");
  }
  return data.data;
}

interface DashboardStats {
  totalOrgs: number | null;
  expiredOrgs: number | null;
  activeOrgs: number | null;
  usedStorageGB: number | null;
  totalRegisteredStorageGB: number | null;
}

function DashboardPage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [revision, setRevision] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [organizationsAvailable, setOrganizationsAvailable] = useState(false);
  const [mapAvailable, setMapAvailable] = useState(false);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [orgFilter, setOrgFilter] = useState<string>("all");

  const [orgList, setOrgList] = useState<OrganizationItem[]>([]);
  const [rawDevices, setRawDevices] = useState<DashboardMapDevice[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalOrgs: null,
    expiredOrgs: null,
    activeOrgs: null,
    usedStorageGB: null,
    totalRegisteredStorageGB: null,
  });

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setErrors([]);
      try {
        const [orgsRes, subsRes, pkgsRes, storageRes, mapDevicesRes] =
          await Promise.allSettled([
            organizationApi.getAll(),
            getDashboardSubscriptions(),
            packageApi.getAll(),
            reportApi.getSystemReport<SystemStorageReport>("SYS-RPT-04"),
            deviceApi.getMap(),
          ]);

        if (!active) return;

        const errors: string[] = [];
        const orgData =
          orgsRes.status === "fulfilled" &&
          orgsRes.value?.success &&
          Array.isArray(orgsRes.value.data)
            ? orgsRes.value.data
            : null;
        const orgs = orgData ?? [];
        if (!orgData) errors.push("tổ chức");

        const orgMap = new Map<string, string>();
        orgs.forEach((o) => {
          orgMap.set(o.id, o.organizationName);
        });

        // 2. Thuê bao & Gói cước
        const subData =
          subsRes.status === "fulfilled" && Array.isArray(subsRes.value)
            ? subsRes.value
            : null;
        const pkgData =
          pkgsRes.status === "fulfilled" && Array.isArray(pkgsRes.value)
            ? pkgsRes.value
            : null;
        const subs = subData ?? [];
        const pkgs = pkgData ?? [];
        if (!subData) errors.push("thuê bao");
        if (!pkgData) errors.push("gói cước");

        const pkgMap = new Map<string, number>();

        pkgs.forEach((pkg) => {
          pkgMap.set(pkg.id, pkg.maxStorageGB ?? 0);
        });

        const now = Date.now();

        const activeStatuses = new Set([
          "còn hạn",
          "hoạt động",
          "đang hoạt động",
          "active",
        ]);

        let activeOrgCount = 0;
        let expiredOrgCount = 0;
        let totalRegisteredGB = 0;
        let needsPackageQuota = false;

        orgs.forEach((org) => {
          const orgStatus = (org.status ?? "").trim().toLowerCase();

          if (
            orgStatus === "hủy bỏ" ||
            orgStatus === "cancelled" ||
            orgStatus === "canceled"
          ) {
            return;
          }

          const orgSubs = subs.filter((sub) => sub.organizationId === org.id);

          const currentSubscription = orgSubs
            .filter((sub) => {
              const status = (sub.status ?? "").trim().toLowerCase();
              const startDate = new Date(sub.startDate).getTime();
              const endDate = new Date(sub.endDate).getTime();

              return (
                activeStatuses.has(status) &&
                Number.isFinite(startDate) &&
                Number.isFinite(endDate) &&
                startDate <= now &&
                endDate > now
              );
            })
            .sort(
              (a, b) =>
                new Date(b.startDate).getTime() -
                new Date(a.startDate).getTime(),
            )[0];

          if (currentSubscription) {
            activeOrgCount++;

            if (
              currentSubscription.customStorageGB == null &&
              currentSubscription.packageId
            ) {
              needsPackageQuota = true;
            }
            const storageGB =
              currentSubscription.customStorageGB ??
              (currentSubscription.packageId
                ? pkgMap.get(currentSubscription.packageId)
                : undefined);

            totalRegisteredGB += storageGB ?? 0;

            return;
          }

          if (orgStatus === "hết hạn" || orgStatus === "expired") {
            expiredOrgCount++;
            return;
          }

          if (orgSubs.length === 0 && activeStatuses.has(orgStatus)) {
            activeOrgCount++;
            return;
          }

          const hasExpiredSubscription = orgSubs.some((sub) => {
            const endDate = new Date(sub.endDate).getTime();

            return Number.isFinite(endDate) && endDate <= now;
          });

          if (hasExpiredSubscription) {
            expiredOrgCount++;
          }
        });

        // 3. Dung lượng đã sử dụng từ báo cáo hệ thống.
        const usedBytes =
          storageRes.status === "fulfilled"
            ? storageRes.value?.usedBytes
            : null;
        const usedGB =
          typeof usedBytes === "number" &&
          Number.isFinite(usedBytes) &&
          usedBytes >= 0
            ? Math.round((usedBytes / 1024 ** 3) * 100) / 100
            : null;
        if (usedGB === null) errors.push("dung lượng đã sử dụng");

        // 4. Ưu tiên API bản đồ; dùng danh sách thiết bị nếu không có tọa độ hợp lệ.
        const mapData =
          mapDevicesRes.status === "fulfilled" &&
          Array.isArray(mapDevicesRes.value)
            ? mapDevicesRes.value
            : null;
        let loadedDevices: DashboardMapDevice[] | null = mapData
          ? mapData.flatMap((device): DashboardMapDevice[] => {
              const { latitude, longitude } = device;
              if (!validCoordinates(latitude, longitude)) return [];
              return [
                {
                  id: device.deviceId,
                  name: device.deviceName || device.deviceCode,
                  organizationId: device.organizationId,
                  organization: orgMap.get(device.organizationId) || "Tổ chức",
                  address: device.installationAddress || "Chưa có địa chỉ",
                  lat: Number(latitude),
                  lng: Number(longitude),
                  status: connectionStatus(device.connectionStatus),
                },
              ];
            })
          : null;

        if (!loadedDevices?.length) {
          try {
            const allDevices = await deviceApi.getAll();
            if (!active) return;
            if (!Array.isArray(allDevices))
              throw new Error("Danh sách thiết bị không hợp lệ");
            loadedDevices = allDevices.flatMap(
              (device): DashboardMapDevice[] => {
                const { latitude, longitude } = device;
                if (!validCoordinates(latitude, longitude)) return [];
                return [
                  {
                    id: device.id,
                    name: device.deviceName || device.deviceCode,
                    organizationId: device.organizationId,
                    organization:
                      orgMap.get(device.organizationId || "") || "Tổ chức",
                    address: device.installationAddress || "Chưa có địa chỉ",
                    lat: Number(latitude),
                    lng: Number(longitude),
                    status: connectionStatus(device.connectionStatus),
                  },
                ];
              },
            );
          } catch {
            // Giữ kết quả rỗng hợp lệ nếu chỉ API dự phòng bị lỗi.
            if (mapData === null) loadedDevices = null;
          }
        }
        if (!active) return;
        if (!loadedDevices) errors.push("bản đồ thiết bị");

        setOrganizationsAvailable(orgData !== null);
        setOrgList(orgs);
        if (orgData) {
          setOrgFilter((previous) =>
            previous === "all" || orgs.some((org) => org.id === previous)
              ? previous
              : "all",
          );
        }
        setStats({
          totalOrgs: orgData ? orgs.length : null,
          expiredOrgs: orgData && subData ? expiredOrgCount : null,
          activeOrgs: orgData && subData ? activeOrgCount : null,
          usedStorageGB: usedGB,
          totalRegisteredStorageGB:
            orgData && subData && (!needsPackageQuota || pkgData)
              ? totalRegisteredGB
              : null,
        });
        setMapAvailable(loadedDevices !== null);
        setRawDevices(loadedDevices ?? []);
        setErrors(errors);
      } catch (error) {
        if (!active) return;
        console.error("Lỗi khi tải Dashboard:", error);
        setErrors(["dữ liệu tổng quan"]);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [revision]);

  // Danh sách options cho bộ lọc Tổ chức
  const orgOptions = useMemo(() => {
    return [
      { label: "Tất cả", value: "all" },
      ...orgList.map((org) => ({
        label: org.organizationName,
        value: org.id,
      })),
    ];
  }, [orgList]);

  // Lọc thiết bị hiển thị trên bản đồ theo tổ chức và trạng thái
  const visibleDevices = useMemo(() => {
    return rawDevices.filter((device) => {
      const matchStatus =
        statusFilter === "all" || device.status === statusFilter;

      const matchOrg =
        orgFilter === "all" || device.organizationId === orgFilter;

      return matchStatus && matchOrg;
    });
  }, [rawDevices, statusFilter, orgFilter]);

  // Danh sách các thẻ thống kê tổng quan
  const statCards: (DashboardStatCardProps & { key: string })[] = [
    {
      key: "orgs",
      variant: "pink",
      icon: MapPin,
      title: "Tổ chức",
      value: stats.totalOrgs ?? "--",
    },
    {
      key: "expired",
      variant: "green",
      icon: MonitorPlay,
      title: "Tổ chức hết hạn",
      value: stats.expiredOrgs ?? "--",
    },
    {
      key: "active",
      variant: "light-pink",
      icon: AudioLines,
      title: "Tổ chức còn hạn",
      value: stats.activeOrgs ?? "--",
    },
    {
      key: "used_storage",
      variant: "blue",
      title: "Dung lượng tổ chức đã sử dụng",
      value: stats.usedStorageGB ?? "--",
      unit: stats.usedStorageGB !== null ? "GB" : undefined,
    },
    {
      key: "total_storage",
      variant: "orange",
      title: "Dung lượng tổ chức đã đăng ký",
      value: stats.totalRegisteredStorageGB ?? "--",
      unit: stats.totalRegisteredStorageGB !== null ? "GB" : undefined,
    },
  ];

  return (
    <div className="dash-admin-wrapper">
      {/* 5 Thẻ thống kê tổng quan */}
      <div className="dash-admin-stats">
        {statCards.map(({ key, ...props }) => (
          <DashboardStatCard key={key} {...props} />
        ))}
      </div>

      {!loading && errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Không thể tải hoặc đọc dữ liệu: ${errors.join(", ")}.`}
          action={
            <Button
              size="small"
              onClick={() => setRevision((value) => value + 1)}>
              Thử lại
            </Button>
          }
          style={{ marginBottom: 16 }}
        />
      )}

      {/* Bộ lọc tổ chức và trạng thái kết nối */}
      <div className="dash-admin-filters">
        <div className="dash-admin-filter-field">
          <label htmlFor="dash-admin-org" className="dash-admin-filter-label">
            Tổ chức
          </label>

          <AppSelect
            id="dash-admin-org"
            width={210}
            value={orgFilter}
            disabled={loading || !organizationsAvailable}
            onChange={(value) => setOrgFilter(value as string)}
            options={orgOptions}
          />
        </div>

        <div className="dash-admin-filter-field">
          <label
            htmlFor="dash-admin-status"
            className="dash-admin-filter-label">
            Trạng thái kết nối
          </label>

          <AppSelect
            id="dash-admin-status"
            width={210}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as FilterStatus)}
            options={STATUS_OPTIONS}
          />
        </div>
      </div>

      {/* Bản đồ thiết bị */}
      <div className="dash-admin-map-container">
        {loading ? (
          <div className="dash-admin-map-loading">
            <Spin tip="Đang tải dữ liệu Dashboard..." />
          </div>
        ) : !mapAvailable ? null : visibleDevices.length === 0 ? (
          <Empty
            description={
              rawDevices.length === 0
                ? "Chưa có thiết bị có vị trí hợp lệ trên bản đồ"
                : "Không có thiết bị phù hợp bộ lọc"
            }
          />
        ) : (
          <DashboardMap devices={visibleDevices} />
        )}
      </div>
    </div>
  );
}

export default DashboardPage;
