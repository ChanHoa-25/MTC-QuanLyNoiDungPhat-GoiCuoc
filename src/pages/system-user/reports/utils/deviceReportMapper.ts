import type { DeviceResponse } from "../../../../types/device.types";
import type { OrganizationItem } from "../../../../api/organizationApi";

import type {
  SystemDeviceReportItem,
  SystemDeviceReportSummary,
} from "../types/deviceReport.types";

// Tổng hợp thiết bị theo từng tổ chức
export const mapSystemDeviceReports = (
  organizations: OrganizationItem[],
  devices: DeviceResponse[],
): SystemDeviceReportItem[] => {
  const reportMap = new Map<string, SystemDeviceReportItem>();

  // Khởi tạo báo cáo cho tất cả tổ chức
  organizations.forEach((organization) => {
    reportMap.set(organization.id, {
      id: organization.id,
      organizationName: organization.organizationName,
      audioDeviceCount: null,
      electronicDeviceCount: null,
      activeDeviceCount: 0,
      inactiveDeviceCount: 0,
      totalDeviceCount: 0,
    });
  });

  // Tổng hợp số lượng và trạng thái thiết bị
  devices.forEach((device) => {
    const report = reportMap.get(device.organizationId);

    if (!report) {
      return;
    }

    report.totalDeviceCount += 1;

    if (device.activeStatus === true) {
      report.activeDeviceCount += 1;
    } else if (device.activeStatus === false) {
      report.inactiveDeviceCount += 1;
    }
  });

  return Array.from(reportMap.values());
};

// Lọc báo cáo theo tổ chức
export const filterSystemDeviceReports = (
  reports: SystemDeviceReportItem[],
  organizationId: string,
): SystemDeviceReportItem[] => {
  if (!organizationId || organizationId === "all") {
    return reports;
  }

  return reports.filter((report) => report.id === organizationId);
};

// Tổng hợp số liệu báo cáo
export const getSystemDeviceReportSummary = (
  reports: SystemDeviceReportItem[],
): SystemDeviceReportSummary => {
  return reports.reduce<SystemDeviceReportSummary>(
    (summary, report) => ({
      totalDevices: summary.totalDevices + report.totalDeviceCount,

      totalAudioDevices:
        summary.totalAudioDevices === null || report.audioDeviceCount === null
          ? null
          : summary.totalAudioDevices + report.audioDeviceCount,

      totalElectronicDevices:
        summary.totalElectronicDevices === null ||
        report.electronicDeviceCount === null
          ? null
          : summary.totalElectronicDevices + report.electronicDeviceCount,

      totalActiveDevices: summary.totalActiveDevices + report.activeDeviceCount,

      totalInactiveDevices:
        summary.totalInactiveDevices + report.inactiveDeviceCount,
    }),
    {
      totalDevices: 0,
      totalAudioDevices: null,
      totalElectronicDevices: null,
      totalActiveDevices: 0,
      totalInactiveDevices: 0,
    },
  );
};
