export interface SystemStorageReportItem {
  id: string;
  organizationName: string;

  usedBytes: number | null;
  quotaBytes: number | null;
  remainingBytes: number | null;
  usagePercent: number | null;
}

export interface SystemStorageReportFilters {
  organizationId: string;
}

export interface SystemStorageReportOverview {
  organizations: number;
  usedBytes: number;
  quotaBytes: number;
  averageUsagePercent: number;
  mediaBytes: number;
  deviceLogBytes: number;
  screenshotBytes: number;
  auditLogBytes: number;
}
