import type { Facility } from "../types/facility.types";
import { facilityApi } from "./facilityApi";
import { mediaApi } from "./mediaApi";
import { mediaCategoryApi } from "./mediaCategoryApi";
import type { ApiResponse } from "../types/api.types";
import axiosInstance from "./axiosInstance";
import { isAxiosError } from "axios";

import type { BroadcastScheduleStatistics } from "../pages/reports/types/broadcastReport.types";

import type {
  DeviceOverviewReport,
  DeviceReportStatistics,
} from "../pages/reports/types/deviceReport.types";

import type {
  SourceReportItem,
  SourceReportCategory,
  SourceCategoryStatistic,
  SourceMediaTypeStatistic,
  SourceCircleStatistic,
  SourceReportResult,
} from "../pages/reports/types/sourceReport.types";

export interface EndUserStorageReport {
  mediaBytes: number;
  deviceLogBytes: number;
  screenshotBytes: number;
  auditLogBytes: number;
  usedBytes: number;
  limitBytes: number;
  usageByDate: {
    date: string;
    bytes: number;
  }[];
}

export interface SystemStorageReport {
  organizations: number;
  usedBytes: number;
  quotaBytes: number;
  averageUsagePercent: number;
  mediaBytes: number;
  deviceLogBytes: number;
  screenshotBytes: number;
  auditLogBytes: number;
}

export interface SystemReportParams {
  from?: string;
  to?: string;
  period?: "day" | "month" | "year";
}

const CHART_COLORS = [
  { color: "#34CD26", bg: "#E3FFE1" },
  { color: "#5490EB", bg: "#E1EDFF" },
  { color: "#FEB700", bg: "#FFF5E1" },
  { color: "#FF85B1", bg: "#FFE8F0" },
  { color: "#C1B6F2", bg: "#F1EDFF" },
  { color: "#72F27F", bg: "#E7FDE9" },
  { color: "#FFC93F", bg: "#FFF7DF" },
];

async function loadReportFacilities(
  organizationId: string,
  facilityId?: string | null,
): Promise<Facility[]> {
  const response = await facilityApi.getByOrganization(organizationId);

  if (!response.success || !Array.isArray(response.data)) {
    throw new Error(response.message || "Không thể tải danh sách cơ sở.");
  }

  const facilities = response.data;

  if (!facilityId) {
    return facilities;
  }

  const childrenByParent = new Map<string, string[]>();

  for (const facility of facilities) {
    if (!facility.parentId) {
      continue;
    }

    const childIds = childrenByParent.get(facility.parentId) ?? [];

    childIds.push(facility.id);
    childrenByParent.set(facility.parentId, childIds);
  }

  const allowedIds = new Set([facilityId]);
  const pendingIds = [facilityId];

  for (let index = 0; index < pendingIds.length; index += 1) {
    for (const childId of childrenByParent.get(pendingIds[index]) ?? []) {
      if (allowedIds.has(childId)) {
        continue;
      }

      allowedIds.add(childId);
      pendingIds.push(childId);
    }
  }

  return facilities.filter((facility) => allowedIds.has(facility.id));
}
interface EndUserReportParams {
  facilityId?: string;
  from?: string;
  to?: string;
}

interface FacilityReportStatistics {
  descendants: number;
  status: { active: boolean; count: number }[];
}

async function getEndUserReport<T>(
  group: "facilities" | "devices" | "media" | "broadcasts",
  params?: EndUserReportParams,
): Promise<T> {
  const { data: response } = await axiosInstance.get<ApiResponse<T>>(
    `/reports/end-user/${group}`,
    { params },
  );
  if (response?.success !== true || response.data == null) {
    throw new Error(response?.message || "Không thể tải dữ liệu báo cáo.");
  }
  return response.data;
}

interface SourceReportParams {
  organizationId?: string;
  facilityId?: string | null;
  createdFrom?: number;
  createdTo?: number;
}

export const SOURCE_MEDIA_SIZE_BUCKETS = [
  { label: "0–200 MB", limit: 200_000_000 },
  { label: ">200–400 MB", limit: 400_000_000 },
  { label: ">400–600 MB", limit: 600_000_000 },
  { label: ">600–800 MB", limit: 800_000_000 },
  { label: ">800 MB–1 GB", limit: 1_000_000_000 },
  { label: ">1 GB", limit: Infinity },
];

export interface SourceOverviewReport {
  byType: {
    type: string | null;
    count: number;
  }[];

  byCategory: {
    categoryId: string | null;
    categoryName?: string | null;
    count: number;
  }[];
}
export const reportApi = {
  getEndUserStorage: async (): Promise<EndUserStorageReport> => {
    const { data: result } = await axiosInstance.get<ApiResponse<EndUserStorageReport>>(
      "/reports/end-user/capacity",
    );

    if (result?.success !== true || result.data == null) {
      throw new Error(result?.message || "Không thể tải báo cáo dung lượng.");
    }
    if (
      !Number.isFinite(result.data.usedBytes) || result.data.usedBytes < 0 ||
      !Number.isFinite(result.data.limitBytes) || result.data.limitBytes < 0
    ) {
      throw new Error("Dữ liệu báo cáo dung lượng không hợp lệ.");
    }

    return result.data;
  },

  getSystemReport: async <T>(
    reportCode: string,
    params?: SystemReportParams,
  ): Promise<T> => {
    const { data: response } = await axiosInstance.get<ApiResponse<T>>(
      `/reports/system/${encodeURIComponent(reportCode)}`,
      { params },
    );
    if (!response?.success || response.data == null) {
      throw new Error(response?.message || "Không thể tải báo cáo hệ thống.");
    }
    return response.data;
  },

  getFacilityManagementReportFacilities: (
    organizationId: string,
    assignedFacilityId?: string | null,
  ): Promise<Facility[]> =>
    loadReportFacilities(organizationId, assignedFacilityId),

  getFacilityStatistics: async (): Promise<FacilityReportStatistics> => {
    const data = await getEndUserReport<FacilityReportStatistics>("facilities");
    if (!Number.isSafeInteger(data.descendants) || data.descendants < 0 || !Array.isArray(data.status)) {
      throw new Error("Dữ liệu thống kê cơ sở không hợp lệ.");
    }
    return data;
  },

  getBroadcastScheduleStatistics: async (
    params: EndUserReportParams,
  ): Promise<BroadcastScheduleStatistics> => {
    const data = await getEndUserReport<BroadcastScheduleStatistics>("broadcasts", params);
    if (!Array.isArray(data.schedulesByFacility) || !Array.isArray(data.status)) {
      throw new Error("Không thể tải thống kê lịch phát.");
    }
    return data;
  },

  getDeviceStatistics: async (
    params?: EndUserReportParams,
  ): Promise<DeviceReportStatistics> => {
    const data = await getEndUserReport<DeviceReportStatistics>("devices", params);

    if (
      !Array.isArray(data?.byFacility) ||
      !Array.isArray(data.operatingSystems) ||
      !Array.isArray(data.created)
    ) {
      throw new Error("Không thể tải dữ liệu báo cáo thiết bị.");
    }

    return data;
  },

  getDeviceOverview: async (
    organizationId: string,
    assignedFacilityId?: string | null,
  ): Promise<DeviceOverviewReport> => {
    const [facilities, statistics] = await Promise.all([
      loadReportFacilities(organizationId, assignedFacilityId),
      reportApi.getDeviceStatistics(),
    ]);

    return { facilities, ...statistics };
  },

  /**
   * Báo cáo nguồn tin:
   * Thống kê nguồn tin và trạng thái phát sóng theo cơ sở
   */
  getSourceOverview: async (
    facilityId?: string,
  ): Promise<SourceOverviewReport> => {
    const data = await getEndUserReport<SourceOverviewReport>(
      "media",
      facilityId ? { facilityId } : undefined,
    );
    if (!Array.isArray(data.byType) || !Array.isArray(data.byCategory)) {
      throw new Error("Dữ liệu báo cáo nguồn tin không hợp lệ.");
    }
    return data;
  },

  getSourceReportsFromAggregate: async (
    params?: SourceReportParams,
  ): Promise<SourceReportResult> => {
    const organizationId = params?.organizationId;

    if (!organizationId) {
      throw new Error("Thiếu mã tổ chức để tải báo cáo nguồn tin.");
    }

    if (params?.createdFrom !== undefined || params?.createdTo !== undefined) {
      throw new Error(
        "API báo cáo tổng hợp chưa hỗ trợ lọc Media theo ngày/giờ.",
      );
    }

    const facilities = await loadReportFacilities(
      organizationId,
      params?.facilityId,
    );

    if (facilities.length === 0) {
      return {
        items: [],
        categories: [],
        categoryStats: [],
        mediaTypeStats: [],
        circleStats: [],
        supportsDateTimeFilter: false,
        facilities,
        mediaMetadata: null,
      };
    }

    const facilityReports: {
      facility: Facility;
      data: SourceOverviewReport;
    }[] = [];

    // Lấy thống kê theo từng cơ sở, chia nhóm để hạn chế
    // số request đồng thời.
    const batchSize = 5;

    for (let i = 0; i < facilities.length; i += batchSize) {
      const batch = facilities.slice(i, i + batchSize);

      const results = await Promise.all(
        batch.map(async (facility) => ({
          facility,
          data: await reportApi.getSourceOverview(facility.id),
        })),
      );

      facilityReports.push(...results);
    }

    // A facilityId query already returns counts for exactly one facility.
    const mergeCounts = (rows: { key: string | null; count: number }[]) => {
      const counts = new Map<string | null, number>();

      for (const { key, count } of rows) {
        counts.set(key, (counts.get(key) ?? 0) + count);
      }

      return Array.from(counts, ([key, count]) => ({ key, count })).filter(
        (row) => row.count > 0,
      );
    };

    const categoryIds = new Set<string>();
    const categoryNames = new Map<string, string>();

    for (const { data } of facilityReports) {
      for (const row of data.byCategory) {
        if (row.categoryId && row.categoryName?.trim()) {
          categoryNames.set(row.categoryId, row.categoryName.trim());
        }
      }
    }

    const totalTypeCounts = new Map<string, SourceMediaTypeStatistic>();

    const categoryStats: SourceCategoryStatistic[] = facilityReports.map(
      ({ facility, data }) => {
        const directCategories = mergeCounts(
          data.byCategory.map(({ categoryId, count }) => ({
            key: categoryId,
            count,
          })),
        );

        const directTypes = mergeCounts(
          data.byType.map(({ type, count }) => ({
            key: type?.trim().toLowerCase() || null,
            count,
          })),
        );

        const categoryCounts: Record<string, number> = {};
        let uncategorizedCount = 0;

        for (const row of directCategories) {
          if (!row.key) {
            uncategorizedCount += row.count;
          } else {
            categoryIds.add(row.key);
            categoryCounts[row.key] = row.count;
          }
        }

        const mediaTypeStats: SourceMediaTypeStatistic[] = directTypes.map(
          (row) => {
            const name = row.key || "Chưa xác định loại Media";
            const key = name.toLowerCase();

            const existing = totalTypeCounts.get(key);

            if (existing) {
              existing.count += row.count;
            } else {
              totalTypeCounts.set(key, {
                key,
                name,
                count: row.count,
              });
            }

            return {
              key,
              name,
              count: row.count,
            };
          },
        );

        return {
          facilityId: facility.id,
          facilityName: facility.facilityName,
          categoryCounts,
          uncategorizedCount,
          mediaTypeStats,
        };
      },
    );

    const categories: SourceReportCategory[] = Array.from(
      categoryIds,
      (id) => ({
        id,
        name: categoryNames.get(id) ?? `Lĩnh vực (${id.slice(0, 8)})`,
      }),
    );
    const items: SourceReportItem[] = categoryStats.map((statistic) => ({
      id: statistic.facilityId,
      facilityName: statistic.facilityName,
      mediaCount: statistic.mediaTypeStats.reduce(
        (sum, row) => sum + row.count,
        0,
      ),
    }));

    const circleStats: SourceCircleStatistic[] = items.map((item, index) => {
      const colorPair = CHART_COLORS[index % CHART_COLORS.length];

      return {
        id: item.id,
        facilityName: item.facilityName,
        value: item.mediaCount,
        color: colorPair.color,
        backgroundColor: colorPair.bg,
      };
    });

    return {
      items,
      categories,
      categoryStats,
      mediaTypeStats: Array.from(totalTypeCounts.values()),
      circleStats,
      supportsDateTimeFilter: false,
      facilities,
      mediaMetadata: null,
    };
  },

  getSourceReports: async (
    params?: SourceReportParams,
  ): Promise<SourceReportResult> => {
    try {
      const organizationId = params?.organizationId;

      if (!organizationId) {
        throw new Error("Thiếu mã tổ chức để tải báo cáo nguồn tin.");
      }

      const [facilities, mediaList, categoryList] = await Promise.all([
        loadReportFacilities(organizationId, params?.facilityId),
        mediaApi.getAll(),
        mediaCategoryApi.getAll(),
      ]);

      const allowedFacilityIds = new Set(
        facilities.map((facility) => facility.id),
      );

      // Lĩnh vực dùng chung và lĩnh vực của tổ chức
      const categories: SourceReportCategory[] = categoryList
        .filter(
          (category) =>
            category.organizationId == null ||
            category.organizationId === organizationId,
        )
        .map((category) => ({
          id: category.id,
          name: category.categoryName,
        }));

      const categoryIds = new Set(categories.map((category) => category.id));

      const { createdFrom, createdTo } = params ?? {};
      const filteredMedia = mediaList.filter((media) => {
        if (
          media.organizationId !== organizationId ||
          media.facilityId == null ||
          !allowedFacilityIds.has(media.facilityId)
        ) {
          return false;
        }

        if (createdFrom === undefined && createdTo === undefined) return true;

        const createdAt = Date.parse(media.createdAt);
        return (
          Number.isFinite(createdAt) &&
          (createdFrom === undefined || createdAt >= createdFrom) &&
          (createdTo === undefined || createdAt <= createdTo)
        );
      });

      // Tổng số Media tại từng cơ sở
      const items: SourceReportItem[] = facilities.map((facility) => ({
        id: facility.id,
        facilityName: facility.facilityName,
        mediaCount: filteredMedia.filter(
          (media) => media.facilityId === facility.id,
        ).length,
      }));

      const countMediaTypes = (
        mediaItems: typeof filteredMedia,
      ): SourceMediaTypeStatistic[] => {
        const counts = new Map<string, SourceMediaTypeStatistic>();

        for (const media of mediaItems) {
          const name = media.fileType?.trim() || "Chưa xác định loại Media";

          const key = name.toLowerCase();
          const existing = counts.get(key);

          if (existing) {
            existing.count += 1;
          } else {
            counts.set(key, {
              key,
              name,
              count: 1,
            });
          }
        }

        return Array.from(counts.values());
      };

      // Thống kê số Media theo lĩnh vực tại từng cơ sở
      const categoryStats: SourceCategoryStatistic[] = facilities.map(
        (facility) => {
          const facilityMedia = filteredMedia.filter(
            (media) => media.facilityId === facility.id,
          );

          const categoryCounts: Record<string, number> = {};

          categories.forEach((category) => {
            categoryCounts[category.id] = 0;
          });

          let uncategorizedCount = 0;
          const mediaSizeCounts = SOURCE_MEDIA_SIZE_BUCKETS.map(() => 0);

          facilityMedia.forEach((media) => {
            if (Number.isFinite(media.fileSize) && media.fileSize > 0) {
              const bucket = SOURCE_MEDIA_SIZE_BUCKETS.findIndex(
                ({ limit }) => media.fileSize <= limit,
              );
              mediaSizeCounts[bucket] += 1;
            }

            if (media.categoryId && categoryIds.has(media.categoryId)) {
              categoryCounts[media.categoryId] += 1;
            } else {
              uncategorizedCount += 1;
            }
          });

          return {
            facilityId: facility.id,
            facilityName: facility.facilityName,
            categoryCounts,
            uncategorizedCount,
            mediaTypeStats: countMediaTypes(facilityMedia),
            mediaSizeCounts,
          };
        },
      );

      const mediaTypeStats = countMediaTypes(filteredMedia);

      // Phân bố Media theo cơ sở
      const circleStats: SourceCircleStatistic[] = facilities.map(
        (facility, index) => {
          const colorPair = CHART_COLORS[index % CHART_COLORS.length];

          const count = filteredMedia.filter(
            (media) => media.facilityId === facility.id,
          ).length;

          return {
            id: facility.id,
            facilityName: facility.facilityName,
            value: count,
            color: colorPair.color,
            backgroundColor: colorPair.bg,
          };
        },
      );
      return {
        items,
        categories,
        categoryStats,
        mediaTypeStats,
        circleStats,
        supportsDateTimeFilter: true,
        facilities,
        mediaMetadata: filteredMedia.flatMap((media) =>
          media.facilityId
            ? [
                {
                  mediaId: media.id,
                  mediaName: media.mediaName,
                  facilityId: media.facilityId,
                  fileSize: media.fileSize,
                  durationSeconds: media.durationSeconds,
                },
              ]
            : [],
        ),
      };
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 403) {
        return reportApi.getSourceReportsFromAggregate(params);
      }

      console.error("Lỗi khi tải báo cáo nguồn tin:", error);

      throw error;
    }
  },
};

export default reportApi;
