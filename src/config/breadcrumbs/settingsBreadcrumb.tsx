import type { ReactNode } from "react";
import { Settings } from "lucide-react";

import { ROUTES } from "../../constants/route.constants";
import { getRoleBreadcrumbs } from "./roleBreadcrumb";

interface SettingsBreadcrumbItem {
  label: string;
  icon?: ReactNode;
  path?: string;
}

const settingsLabels: Record<string, string> = {
  [ROUTES.SETTINGS_CATEGORIES]: "Danh mục - Lĩnh vực",
  [ROUTES.SETTINGS_DISTRIBUTORS]: "Danh mục nhà phân phối thiết bị",
  [ROUTES.SETTINGS_LOGS]: "Nhật ký người dùng",
  [ROUTES.SETTINGS_NEWS_MODE]: "Chế độ tạo bản tin",
  [ROUTES.SETTINGS_SYSTEM]: "Thiết lập hệ thống",
  [ROUTES.SETTINGS_PERSONAL]: "Cấu hình cá nhân",
};

export function getSettingsBreadcrumbs(
  pathname: string,
): SettingsBreadcrumbItem[] | undefined {
  const normalizedPath = pathname.replace(/\/+$/, "");
  const basePath = ROUTES.SETTINGS;

  if (
    normalizedPath !== basePath &&
    !normalizedPath.startsWith(`${basePath}/`)
  ) {
    return undefined;
  }

  const roleItems = getRoleBreadcrumbs(normalizedPath);

  if (roleItems) {
    return roleItems;
  }

  const rootItems: SettingsBreadcrumbItem[] = [
    {
      label: "Cài đặt hệ thống",
      icon: <Settings className="breadcrumb-icon" />,
    },
  ];

  if (normalizedPath === basePath) {
    return rootItems;
  }

  const label = settingsLabels[normalizedPath];

  if (label) {
    return [
      ...rootItems,
      {
        label,
        path: normalizedPath,
      },
    ];
  }

  const categoryBasePath = ROUTES.SETTINGS_CATEGORIES;

  if (normalizedPath.startsWith(`${categoryBasePath}/`)) {
    const categoryId = normalizedPath.slice(categoryBasePath.length + 1);

    if (categoryId && !categoryId.includes("/")) {
      return [
        ...rootItems,
        {
          label: settingsLabels[categoryBasePath],
          path: categoryBasePath,
        },
        {
          label: "Chi tiết lĩnh vực",
        },
      ];
    }
  }

  return undefined;
}
