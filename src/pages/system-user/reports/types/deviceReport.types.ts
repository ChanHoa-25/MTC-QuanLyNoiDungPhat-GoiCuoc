export interface SystemDeviceReportItem {
  id: string;
  organizationName: string;
  audioDeviceCount: number | null;
  electronicDeviceCount: number | null;
  activeDeviceCount: number;
  inactiveDeviceCount: number;
  totalDeviceCount: number;
}

export interface SystemDeviceReportFilters {
  organizationId: string;
}

export interface SystemDeviceReportSummary {
  totalDevices: number;
  totalAudioDevices: number | null;
  totalElectronicDevices: number | null;
  totalActiveDevices: number;
  totalInactiveDevices: number;
}
