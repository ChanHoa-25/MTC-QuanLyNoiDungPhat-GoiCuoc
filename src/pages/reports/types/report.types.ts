export type ReportKey = "facilities" | "sources" | "devices" | "broadcasts";

export interface FacilityReportItem {
  id: string;
  facilityCode: string;
  facilityName: string;
  totalChildren: number;
}

// Nhà phân phối lấy từ API /device-vendors
export interface FacilityReportVendor {
  id: string;
  vendorName: string;
}

// Thống kê thiết bị theo nhà phân phối tại từng cơ sở
export interface FacilityProviderStatistic {
  facilityId: string;
  facilityName: string;

  // Key: deviceVendorId, Value: số lượng thiết bị
  vendorCounts: Record<string, number>;

  // Số thiết bị chưa xác định nhà phân phối
  unknownVendorCount: number;
}

export interface FacilityCircleStatistic {
  id: string;
  facilityName: string;
  value: number;
  color: string;
  backgroundColor: string;
}

export interface FacilityReportFilters {
  date: string | null;
  time: string | null;
  keyword: string;
}
