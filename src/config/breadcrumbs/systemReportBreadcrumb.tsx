import type { ReactNode } from "react";
import { ChartLine } from "lucide-react";

import { SYSTEM_ROUTES } from "../../constants/route.constants";

interface SystemReportBreadcrumbItem {
  label: string;
  path?: string;
  icon?: ReactNode;
}

const reportLabels: Record<string, string> = {
  [SYSTEM_ROUTES.REPORTS_DEVICES]: "Số lượng thiết bị theo tổ chức",

  [SYSTEM_ROUTES.REPORTS_BROADCASTS]: "Số lượng phát bản tin theo tổ chức",

  [SYSTEM_ROUTES.REPORTS_SOURCES]: "Số lượng phát bản tin theo nguồn tin",

  [SYSTEM_ROUTES.REPORTS_STORAGE]:
    "Tình hình sử dụng dung lượng của các tổ chức",
  [SYSTEM_ROUTES.REPORTS_REVENUE]: "Doanh thu của gói cước",
};

export const getSystemReportBreadcrumbs = (
  pathname: string,
): SystemReportBreadcrumbItem[] | undefined => {
  const reportLabel = reportLabels[pathname];

  if (!reportLabel) {
    return undefined;
  }

  return [
    {
      label: "Báo cáo",
      icon: <ChartLine className="breadcrumb-icon" />,
    },
    {
      label: reportLabel,
    },
  ];
};
