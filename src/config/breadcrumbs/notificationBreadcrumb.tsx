import type { ReactNode } from "react";
import { Bell } from "lucide-react";
import { SYSTEM_ROUTES } from "../../constants/route.constants";

interface NotificationBreadcrumbItem {
  label: string;
  icon?: ReactNode;
  path?: string;
}

export const getNotificationBreadcrumbs = (
  pathname: string,
): NotificationBreadcrumbItem[] | undefined => {
  if (pathname !== SYSTEM_ROUTES.NOTIFICATIONS) {
    return undefined;
  }

  return [
    {
      label: "Quản lý thông báo",
      icon: <Bell className="breadcrumb-icon" />,
    },
    {
      label: "Danh sách thông báo",
    },
  ];
};
