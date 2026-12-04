import type { ReactNode } from "react";
import { Settings } from "lucide-react";

import { ROUTES } from "../../constants/route.constants";

interface RoleBreadcrumbItem {
  label: string;
  icon?: ReactNode;
  path?: string;
}

export function getRoleBreadcrumbs(
  pathname: string,
): RoleBreadcrumbItem[] | undefined {
  const basePath = ROUTES.SETTINGS_ROLES;
  const normalizedPath = pathname.replace(/\/+$/, "");

  const items: RoleBreadcrumbItem[] = [
    {
      label: "Cài đặt hệ thống",
      icon: <Settings className="breadcrumb-icon" />,
    },
    {
      label: "Quản lý vai trò",
      path: basePath,
    },
  ];

  if (normalizedPath === basePath) {
    return items;
  }

  if (!normalizedPath.startsWith(`${basePath}/`)) {
    return undefined;
  }

  const segments = normalizedPath.slice(basePath.length + 1).split("/");

  if (segments.length === 1 && segments[0] === "create") {
    return [
      ...items,
      {
        label: "Thêm mới vai trò",
      },
    ];
  }

  if (segments.length === 2 && segments[1] === "edit") {
    return [
      ...items,
      {
        label: "Cập nhật vai trò",
      },
    ];
  }

  if (segments.length === 1 && segments[0]) {
    return [
      ...items,
      {
        label: "Chi tiết vai trò",
      },
    ];
  }

  return undefined;
}
