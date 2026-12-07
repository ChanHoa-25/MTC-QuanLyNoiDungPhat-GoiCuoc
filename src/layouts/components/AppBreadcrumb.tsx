import type { ReactNode } from "react";
import { Breadcrumb } from "antd";
import { RightOutlined } from "@ant-design/icons";
import { Link, useLocation, useSearchParams } from "react-router-dom";

import {
  Command,
  Network,
  CloudDownload,
  Radio,
  ChartLine,
  Settings,
} from "lucide-react";

import { ROUTES, SYSTEM_ROUTES } from "../../constants/route.constants";

import { useFacilityContext } from "../../contexts/FacilityContext";
import { useAuth } from "../../contexts/AuthContext";

import { getBroadcastBreadcrumbs } from "../../config/breadcrumbs/broadcastBreadcrumb";
import { getDeviceBreadcrumbs } from "../../config/breadcrumbs/deviceBreadcrumb";
import { getDashboardBreadcrumbs } from "../../config/breadcrumbs/dashboardBreadcrumb";
import { getFacilityBreadcrumbs } from "../../config/breadcrumbs/facilityBreadcrumb";
import { getSourceBreadcrumbs } from "../../config/breadcrumbs/sourceBreadcrumb";
import { getOrganizationBreadcrumbs } from "../../config/breadcrumbs/organizationBreadcrumb";
import { getNotificationBreadcrumbs } from "../../config/breadcrumbs/notificationBreadcrumb";
import { getSystemReportBreadcrumbs } from "../../config/breadcrumbs/systemReportBreadcrumb";
import { getRoleBreadcrumbs } from "../../config/breadcrumbs/roleBreadcrumb";
import { getPackageBreadcrumbs } from "../../config/breadcrumbs/packageBreadcrumb";
import { getSettingsBreadcrumbs } from "../../config/breadcrumbs/settingsBreadcrumb";

import "../MainLayout.css";

interface BreadcrumbConfig {
  label: string;
  icon?: ReactNode;
}

const breadcrumbs: Record<string, BreadcrumbConfig> = {
  [ROUTES.DASHBOARD]: {
    label: "Tổng quan",
    icon: <Command className="breadcrumb-icon" />,
  },

  [ROUTES.FACILITIES]: {
    label: "Quản lý cơ sở",
    icon: <Network className="breadcrumb-icon" />,
  },

  [ROUTES.SOURCES]: {
    label: "Quản lý thông tin",
    icon: <CloudDownload className="breadcrumb-icon" />,
  },

  [ROUTES.SOURCE_MEDIA]: {
    label: "Nguồn thông tin",
  },

  [ROUTES.SOURCE_SHARED]: {
    label: "Nguồn được chia sẻ",
  },

  [ROUTES.SOURCE_PLAYLISTS]: {
    label: "Danh sách phát",
  },

  [ROUTES.SOURCE_TEMPLATES]: {
    label: "Bản mẫu",
  },

  [ROUTES.DEVICES]: {
    label: "Thiết bị",
    icon: <Radio className="breadcrumb-icon" />,
  },

  [ROUTES.REPORTS]: {
    label: "Báo cáo",
    icon: <ChartLine className="breadcrumb-icon" />,
  },

  [ROUTES.REPORTS_FACILITIES]: {
    label: "Báo cáo tình hình quản lý cơ sở",
  },

  [ROUTES.REPORTS_SOURCE_OVERVIEW]: {
    label: "Báo cáo nguồn tin",
  },

  [ROUTES.REPORTS_DEVICE_OVERVIEW]: {
    label: "Báo cáo thiết bị",
  },

  [ROUTES.REPORTS_BROADCAST_OVERVIEW]: {
    label: "Báo cáo bản tin",
  },

  [ROUTES.SETTINGS]: {
    label: "Cài đặt hệ thống",
    icon: <Settings className="breadcrumb-icon" />,
  },

  [ROUTES.SETTINGS_CATEGORIES]: {
    label: "Danh mục lĩnh vực",
  },

  [ROUTES.SETTINGS_ROLES]: {
    label: "Quản lý vai trò",
  },

  [ROUTES.SETTINGS_DISTRIBUTORS]: {
    label: "Danh mục nhà phân phối thiết bị",
  },

  [ROUTES.SETTINGS_LOGS]: {
    label: "Nhật ký người dùng",
  },

  [ROUTES.SETTINGS_SYSTEM]: {
    label: "Thiết lập hệ thống",
  },

  [ROUTES.SETTINGS_PERSONAL]: {
    label: "Cấu hình cá nhân",
  },

  [`${ROUTES.FACILITIES}/user`]: {
    label: "Tài khoản quản trị",
  },
};

const systemBreadcrumbs: Record<string, BreadcrumbConfig> = {
  [SYSTEM_ROUTES.DASHBOARD]: {
    label: "Tổng quan",
    icon: <Command className="breadcrumb-icon" />,
  },

  [SYSTEM_ROUTES.ORGANIZATIONS]: {
    label: "Quản lý tổ chức",
    icon: <Network className="breadcrumb-icon" />,
  },

  [SYSTEM_ROUTES.NOTIFICATIONS]: {
    label: "Quản lý thông báo",
  },

  [SYSTEM_ROUTES.PACKAGES]: {
    label: "Gói cước",
  },

  [SYSTEM_ROUTES.REPORTS]: {
    label: "Báo cáo",
    icon: <ChartLine className="breadcrumb-icon" />,
  },

  [SYSTEM_ROUTES.SETTINGS]: {
    label: "Cài đặt hệ thống",
    icon: <Settings className="breadcrumb-icon" />,
  },
};

function AppBreadcrumb() {
  const location = useLocation();
  const { pathname } = location;
  const [searchParams] = useSearchParams();

  const { isSystemUser } = useAuth();

  const { selectedFacilityPath } = useFacilityContext();

  const selectedFacility =
    selectedFacilityPath[selectedFacilityPath.length - 1];

  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) {
    return null;
  }

  // Breadcrumb riêng theo từng phân hệ

  const customItems = isSystemUser
    ? (getRoleBreadcrumbs(pathname) ??
      getPackageBreadcrumbs(pathname, searchParams) ??
      getOrganizationBreadcrumbs(pathname, searchParams) ??
      getNotificationBreadcrumbs(pathname) ??
      getSystemReportBreadcrumbs(pathname) ??
      getSourceBreadcrumbs(pathname, location.state))
    : (getDeviceBreadcrumbs(pathname) ??
      getSettingsBreadcrumbs(pathname) ??
      getDashboardBreadcrumbs(pathname) ??
      getFacilityBreadcrumbs(pathname, selectedFacility?.facilityName) ??
      getSourceBreadcrumbs(pathname, location.state) ??
      getBroadcastBreadcrumbs(pathname, searchParams));

  const isFacilityTemplateRoute =
    segments[0] === ROUTES.FACILITIES.replace(/^\//, "") &&
    segments[2] === "templates";

  const isPackageRoute =
    isSystemUser && segments[0] === SYSTEM_ROUTES.PACKAGES.replace(/^\//, "");

  const isSourceReportDetail =
    !isSystemUser && pathname.startsWith(`${ROUTES.REPORTS_SOURCE_OVERVIEW}/`);

  const items = segments.flatMap((segment, index) => {
    if (customItems) {
      return [];
    }

    const path = `/${segments.slice(0, index + 1).join("/")}`;

    const isLast = index === segments.length - 1;
    if (isSourceReportDetail && index === 2 && !isLast) return [];

    // Lựa chọn cấu hình Breadcrumb theo phân hệ
    const config = isSystemUser
      ? (systemBreadcrumbs[path] ?? breadcrumbs[path])
      : breadcrumbs[path];

    const isFacilityDetail =
      index === 1 &&
      segments[0] === ROUTES.FACILITIES.replace(/^\//, "") &&
      segment !== "user";

    if (isFacilityTemplateRoute) {
      if (index === 1) {
        return [];
      }

      if (index === 3 && segment !== "create") {
        return [];
      }
    }

    let label = isSourceReportDetail && isLast
      ? "Chi tiết"
      : config?.label ?? segment;

    if (isFacilityDetail) {
      label = "Thông tin chi tiết";
    }

    if (isFacilityTemplateRoute) {
      if (segment === "templates") {
        label = "Bản mẫu";
      } else if (segment === "create") {
        label = "Thêm mới";
      } else if (segment === "edit") {
        label = "Cập nhật";
      }
    }

    // Breadcrumb thêm mới và chi tiết gói cước
    if (isPackageRoute && index === 1) {
      label = segment === "create" ? "Thêm mới" : "Thông tin chi tiết";
    }

    const parentPath =
      path === ROUTES.FACILITIES ||
      path === ROUTES.SOURCES ||
      path === ROUTES.SETTINGS;

    const isClickable = !isLast && !parentPath;

    return [
      {
        title: (
          <span className="breadcrumb-item">
            {index === 0 && config?.icon}

            {isClickable ? (
              <Link to={path} className="breadcrumb-parent">
                {label}
              </Link>
            ) : (
              <span
                className={isLast ? "breadcrumb-current" : "breadcrumb-parent"}>
                {label}
              </span>
            )}
          </span>
        ),
      },
    ];
  });

  if (customItems) {
    customItems.forEach((item, index) => {
      const isLast = index === customItems.length - 1;

      items.push({
        title: (
          <span className="breadcrumb-item">
            {item.icon}

            {item.path && !isLast ? (
              <Link to={item.path} className="breadcrumb-parent">
                {item.label}
              </Link>
            ) : (
              <span
                className={isLast ? "breadcrumb-current" : "breadcrumb-parent"}>
                {item.label}
              </span>
            )}
          </span>
        ),
      });
    });
  }

  return (
    <Breadcrumb
      className="app-breadcrumb"
      items={items}
      separator={<RightOutlined className="breadcrumb-separator-icon" />}
    />
  );
}

export default AppBreadcrumb;
