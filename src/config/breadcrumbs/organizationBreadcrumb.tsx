import type { ReactNode } from "react";
import { Network } from "lucide-react";

import { SYSTEM_ROUTES } from "../../constants/route.constants";

export interface OrganizationBreadcrumbItem {
  label: string;
  path?: string;
  icon?: ReactNode;
}

export function getOrganizationBreadcrumbs(
  pathname: string,
  searchParams: URLSearchParams,
): OrganizationBreadcrumbItem[] | null {
  const basePath = SYSTEM_ROUTES.ORGANIZATIONS;

  if (pathname !== basePath) {
    return null;
  }

  const root: OrganizationBreadcrumbItem = {
    label: "Quản lý tổ chức",
    icon: <Network className="breadcrumb-icon" />,
  };

  const isDetail =
    Boolean(searchParams.get("id")) ||
    searchParams.get("action") === "edit" ||
    searchParams.get("view") === "detail";

  if (!isDetail) {
    return [root];
  }

  return [
    root,
    {
      label: "Danh sách tổ chức",
      path: basePath,
    },
    {
      label: "Chỉnh sửa tổ chức",
    },
  ];
}
