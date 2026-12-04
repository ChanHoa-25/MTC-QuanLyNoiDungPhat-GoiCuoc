import type { ReactNode } from "react";
import { Database } from "lucide-react";

import { SYSTEM_ROUTES } from "../../constants/route.constants";

interface PackageBreadcrumbItem {
  label: string;
  path?: string;
  icon?: ReactNode;
}

const PACKAGE_PATH = SYSTEM_ROUTES.PACKAGES;

const packageRoot: PackageBreadcrumbItem = {
  label: "Quản lý gói cước",
  path: PACKAGE_PATH,
  icon: <Database className="breadcrumb-icon" />,
};
const packageList: PackageBreadcrumbItem = {
  label: "Danh sách gói cước",
  path: PACKAGE_PATH,
};

const upgradeList: PackageBreadcrumbItem = {
  label: "Quản lý nâng cấp",
  path: `${PACKAGE_PATH}?tab=upgrade`,
};

export function getPackageBreadcrumbs(
  pathname: string,
  searchParams: URLSearchParams,
): PackageBreadcrumbItem[] | null {
  if (pathname === PACKAGE_PATH) {
    const tab = searchParams.get("tab");

    if (tab === "upgrade") {
      return [
        packageRoot,
        {
          label: "Quản lý nâng cấp",
        },
      ];
    }

    if (tab === "history") {
      return [
        packageRoot,
        {
          label: "Lịch sử giao dịch",
        },
      ];
    }

    return [
      packageRoot,
      {
        label: "Danh sách gói cước",
      },
    ];
  }

  if (pathname === `${PACKAGE_PATH}/create`) {
    return [
      packageRoot,
      packageList,
      {
        label: "Thêm gói cước",
      },
    ];
  }

  if (/^\/packages\/upgrade\/[^/]+$/.test(pathname)) {
    return [
      packageRoot,
      upgradeList,
      {
        label: "Chi tiết gói nâng cấp",
      },
    ];
  }

  if (/^\/packages\/[^/]+\/edit$/.test(pathname)) {
    return [
      packageRoot,
      packageList,
      {
        label: "Cập nhật gói cước",
      },
    ];
  }

  if (/^\/packages\/[^/]+$/.test(pathname)) {
    return [
      packageRoot,
      packageList,
      {
        label: "Chi tiết gói cước",
      },
    ];
  }

  return null;
}
