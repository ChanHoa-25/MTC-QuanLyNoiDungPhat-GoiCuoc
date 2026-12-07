import type { Facility } from "../../../types/facility.types";

export interface DeviceReportStatistics {
  byFacility: { facilityId: string; count: number }[];
  operatingSystems: { os: string | null; count: number }[];
  created: { date: string; count: number }[];
}

export interface DeviceOverviewReport extends DeviceReportStatistics {
  facilities: Facility[];
}

export interface DeviceFacilityReportItem {
  id: string;
  facilityCode: string;
  facilityName: string;
  deviceCount: number;
}

export interface DeviceReportItem {
  id: string;
  facilityName: string;
  deviceCount: number;
  otherDeviceCount: number;
}

export interface DeviceBroadcastStatistic {
  facilityName: string;
  playing: number;
  cancelled: number;
  completed: number;
  unscheduled: number;
}

export interface DeviceCircleStatistic {
  id: string;
  facilityName: string;
  value: number;
  color: string;
  backgroundColor: string;
}
