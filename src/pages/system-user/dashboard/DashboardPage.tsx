import { useEffect, useMemo, useState } from "react";
import { MapPin, MonitorPlay, AudioLines } from "lucide-react";

import DashboardStatCard from "../../../components/dashboard/DashboardStatCard/DashboardStatCard";
import DashboardMap from "../../../components/dashboard/DashboardMap/DashboardMap";
import AppSelect from "../../../components/common/AppSelect";

import { organizationApi, type OrganizationDto } from "../../../api/organizationApi";
import { subscriptionApi, type SubscriptionDto } from "../../../api/subscriptionApi";
import { packageApi, type PackageDto } from "../../../api/packageApi";
import deviceApi from "../../../api/deviceApi";
import mediaApi, { type MediaApiItem } from "../../../api/mediaApi";

import type {
  DashboardMapDevice,
  DashboardStatCardProps,
} from "../../../components/dashboard/dashboard.types";
import type { FilterStatus } from "./types/dashboardAdmin.types";

import { STATUS_OPTIONS } from "./data/dashboardAdmin.mock";

import "./DashboardPage.css";

interface AdminMapDevice extends DashboardMapDevice {
  organizationId: string;
}

function DashboardPage() {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [orgFilter, setOrgFilter] = useState<string>("all");

  const [organizations, setOrganizations] = useState<OrganizationDto[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionDto[]>([]);
  const [packages, setPackages] = useState<PackageDto[]>([]);
  const [devices, setDevices] = useState<AdminMapDevice[]>([]);
  const [mediaList, setMediaList] = useState<MediaApiItem[]>([]);

  useEffect(() => {
    let active = true;

    const fetchDashboardData = async () => {
      const [orgsRes, subsRes, pkgsRes, devsRes, mediaRes] = await Promise.all([
        organizationApi.getAll().catch(() => null),
        subscriptionApi.getAll().catch(() => null),
        packageApi.getAll().catch(() => null),
        deviceApi.getAll().catch(() => []),
        mediaApi.getAll().catch(() => []),
      ]);

      if (!active) return;

      const orgList =
        orgsRes?.success && Array.isArray(orgsRes.data) ? orgsRes.data : [];
      setOrganizations(orgList);

      const subList =
        subsRes?.success && Array.isArray(subsRes.data) ? subsRes.data : [];
      setSubscriptions(subList);

      const pkgList =
        pkgsRes?.success && Array.isArray(pkgsRes.data) ? pkgsRes.data : [];
      setPackages(pkgList);

      const orgNameMap = new Map<string, string>();
      orgList.forEach((o) => orgNameMap.set(o.id, o.organizationName));

      const mappedDevices: AdminMapDevice[] = (devsRes || [])
        .filter((d) => d.latitude !== null && d.longitude !== null)
        .map((d, idx) => ({
          id: idx + 1,
          name: d.deviceName || d.deviceCode,
          organization: orgNameMap.get(d.organizationId) || "",
          organizationId: d.organizationId,
          address: d.installationAddress || "Chưa có địa chỉ",
          lat: Number(d.latitude),
          lng: Number(d.longitude),
          status:
            d.connectionStatus?.toLowerCase() === "online" || d.activeStatus
              ? "online"
              : "offline",
        }));

      setDevices(mappedDevices);
      setMediaList(Array.isArray(mediaRes) ? mediaRes : []);
    };

    void fetchDashboardData();

    return () => {
      active = false;
    };
  }, []);

  const statCards: (DashboardStatCardProps & { key: string })[] = useMemo(() => {
    const totalOrgs = organizations.length;
    const expiredOrgs = organizations.filter((o) =>
      (o.status || "").toLowerCase().includes("hết hạn"),
    ).length;
    const activeOrgs = organizations.filter((o) => {
      const s = (o.status || "").toLowerCase();
      return !s.includes("hết hạn") && !s.includes("hủy");
    }).length;

    const packageMap = new Map<string, PackageDto>();
    packages.forEach((p) => packageMap.set(p.id, p));

    const totalRegisteredGB = subscriptions
      .filter((s) => s.status === "Đang hoạt động")
      .reduce((acc, sub) => {
        if (sub.packageId) {
          const pkg = packageMap.get(sub.packageId);
          return acc + (pkg?.maxStorageGB || 0);
        }
        return acc + (sub.customStorageGB || 0);
      }, 0);

    const totalUsedBytes = mediaList.reduce(
      (acc, m) => acc + (Number(m.fileSize) || 0),
      0,
    );
    const totalUsedGB =
      Math.round((totalUsedBytes / (1024 * 1024 * 1024)) * 100) / 100;

    return [
      {
        key: "orgs",
        variant: "pink",
        icon: MapPin,
        title: "Tổ chức",
        value: totalOrgs,
      },
      {
        key: "expired",
        variant: "green",
        icon: MonitorPlay,
        title: "Tổ chức hết hạn",
        value: expiredOrgs,
      },
      {
        key: "active",
        variant: "light-pink",
        icon: AudioLines,
        title: "Tổ chức còn hạn",
        value: activeOrgs,
      },
      {
        key: "used_storage",
        variant: "blue",
        title: "Dung lượng tổ chức đã sử dụng",
        value: totalUsedGB,
        unit: "GB",
      },
      {
        key: "total_storage",
        variant: "orange",
        title: "Dung lượng tổ chức đã đăng ký",
        value: totalRegisteredGB,
        unit: "GB",
      },
    ];
  }, [organizations, subscriptions, packages, mediaList]);

  const orgOptions = useMemo(() => {
    return [
      { label: "Tất cả", value: "all" },
      ...organizations.map((org) => ({
        label: org.organizationName,
        value: org.id,
      })),
    ];
  }, [organizations]);

  const visibleDevices = useMemo(() => {
    return devices.filter((device) => {
      const matchStatus =
        statusFilter === "all" || device.status === statusFilter;

      const matchOrg =
        orgFilter === "all" || device.organizationId === orgFilter;

      return matchStatus && matchOrg;
    });
  }, [devices, statusFilter, orgFilter]);

  return (
    <div className="dash-admin-wrapper">
      <div className="dash-admin-stats">
        {statCards.map(({ key, ...props }) => (
          <DashboardStatCard key={key} {...props} />
        ))}
      </div>

      <div className="dash-admin-filters">
        <div className="dash-admin-filter-field">
          <label htmlFor="dash-admin-org" className="dash-admin-filter-label">
            Tổ chức
          </label>

          <AppSelect
            id="dash-admin-org"
            width={210}
            value={orgFilter}
            onChange={(value) => setOrgFilter(value as string)}
            options={orgOptions}
          />
        </div>

        <div className="dash-admin-filter-field">
          <label
            htmlFor="dash-admin-status"
            className="dash-admin-filter-label">
            Trạng thái hoạt động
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

      <div className="dash-admin-map-container">
        <DashboardMap devices={visibleDevices} />
      </div>
    </div>
  );
}

export default DashboardPage;
