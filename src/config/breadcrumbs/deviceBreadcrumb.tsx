import type { ReactNode } from "react";
import { Radio } from "lucide-react";

import { ROUTES } from "../../constants/route.constants";

export interface DeviceBreadcrumbItem {
  label: string;
  path?: string;
  icon?: ReactNode;
}

export function getDeviceBreadcrumbs(pathname: string): DeviceBreadcrumbItem[] | null {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const deviceRoot = ROUTES.DEVICES;

  let currentLabel: string | null = null;
  if (normalizedPath === deviceRoot) {
    currentLabel = "Danh sách thiết bị phát bản tin điện tử";
  } else if (normalizedPath === `${deviceRoot}/create`) {
    currentLabel = "Thêm thiết bị phát bản tin điện tử";
  } else if (/^\/devices\/[^/]+\/edit$/.test(normalizedPath)) {
    currentLabel = "Cập nhật thiết bị phát bản tin điện tử";
  } else if (/^\/devices\/[^/]+$/.test(normalizedPath)) {
    currentLabel = "Chi tiết thiết bị phát bản tin điện tử";
  }

  if (!currentLabel) return null;

  return [
    {
      label: "Quản lý thiết bị",
      path: deviceRoot,
      icon: <Radio className="breadcrumb-icon" />,
    },
    { label: currentLabel },
  ];
}
