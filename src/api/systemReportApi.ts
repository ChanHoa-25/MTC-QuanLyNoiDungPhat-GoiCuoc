import axiosInstance from "./axiosInstance";
import { deviceApi } from "./deviceApi";
import { organizationApi } from "./organizationApi";
import { broadcastApi } from "./broadcastApi";
import { playlistApi } from "./playlistApi";
import type {
  OrganizationRevenueResponse,
  PackageRevenueResponse,
  PackageDistributionResponse,
  RevenueReportParams,
} from "../pages/system-user/reports/types/revenueReport.types";
import type {
  BroadcastListResponseDto,
  GetBroadcastListParams,
} from "../types/broadcast.types";
import type { ApiResponse } from "../types/api.types";

import type { SubscriptionItem, PackageItem } from "./subscriptionApi";

import type { SystemStorageReportOverview } from "../pages/system-user/reports/types/storageReport.types";
interface CompletedPlayback {
  id: string;
  broadcastId: string;
}

export interface SystemDeviceCountResponse {
  totalDevices: number;
}

export interface SystemOrganizationCountResponse {
  totalOrganizations: number;
}

export interface SystemOverviewStatistics {
  totalDevices: number;
  freeOrganizations: number;
  paidOrganizations: number;
}

async function fetchSystemReport<T>(
  code: string,
  params?: RevenueReportParams,
): Promise<T> {
  const { data: result } = await axiosInstance.get<ApiResponse<T>>(
    `/reports/system/${code}`,
    { params },
  );

  if (result?.success !== true || result.data == null) {
    throw new Error(result?.message || `Không thể tải báo cáo ${code}`);
  }

  return result.data;
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

async function fetchOrganizationCount(code: "SYS-RPT-02" | "SYS-RPT-03") {
  const data = await fetchSystemReport<SystemOrganizationCountResponse>(code);
  if (!isNonNegativeNumber(data.totalOrganizations)) {
    throw new Error(`Dữ liệu báo cáo ${code} không hợp lệ`);
  }
  return data;
}

export const systemReportApi = {
  getTotalDevices: async (): Promise<SystemDeviceCountResponse> => {
    const data = await fetchSystemReport<SystemDeviceCountResponse>("SYS-RPT-01");
    if (!isNonNegativeNumber(data.totalDevices)) {
      throw new Error("Dữ liệu tổng số thiết bị không hợp lệ");
    }
    return data;
  },

  getFreeOrganizations: () => fetchOrganizationCount("SYS-RPT-02"),

  getPaidOrganizations: () => fetchOrganizationCount("SYS-RPT-03"),

  getOverviewStatistics: async (): Promise<SystemOverviewStatistics> => {
    const [devices, free, paid] = await Promise.all([
      systemReportApi.getTotalDevices(),
      systemReportApi.getFreeOrganizations(),
      systemReportApi.getPaidOrganizations(),
    ]);

    return {
      totalDevices: devices.totalDevices,
      freeOrganizations: free.totalOrganizations,
      paidOrganizations: paid.totalOrganizations,
    };
  },

  getDeviceReportData: async () => {
    const [devices, organizations] = await Promise.all([
      deviceApi.getAll(),
      organizationApi.getAll(),
    ]);

    if (!Array.isArray(devices)) {
      throw new Error("Dữ liệu thiết bị không hợp lệ");
    }

    if (!organizations.success || !Array.isArray(organizations.data)) {
      throw new Error("Không thể tải danh sách tổ chức");
    }

    return {
      devices,
      organizations: organizations.data,
    };
  },

  getBroadcastReportData: async (
    params?: Omit<GetBroadcastListParams, "pageIndex" | "pageSize">,
  ) => {
    const pageSize = 100;

    const [firstPage, organizations] = await Promise.all([
      broadcastApi.getList({
        ...params,
        pageIndex: 1,
        pageSize,
      }),
      organizationApi.getAll(),
    ]);

    if (!Array.isArray(firstPage.items)) {
      throw new Error("Dữ liệu bản tin không hợp lệ");
    }

    if (!organizations.success || !Array.isArray(organizations.data)) {
      throw new Error("Không thể tải danh sách tổ chức");
    }

    const broadcastMap = new Map<string, BroadcastListResponseDto>();

    firstPage.items.forEach((item) => {
      broadcastMap.set(item.id, item);
    });

    for (let pageIndex = 2; pageIndex <= firstPage.totalPages; pageIndex++) {
      const page = await broadcastApi.getList({
        ...params,
        pageIndex,
        pageSize,
      });

      if (!Array.isArray(page.items)) {
        throw new Error("Dữ liệu bản tin không hợp lệ");
      }

      page.items.forEach((item) => {
        broadcastMap.set(item.id, item);
      });
    }

    return {
      broadcasts: Array.from(broadcastMap.values()),
      organizations: organizations.data,
    };
  },
  getCompletedBroadcastPlaybacks: async (): Promise<CompletedPlayback[]> => {
    const lists = await Promise.all(
      ["Hoàn thành", "Thành công"].map(async (result) => {
        const { data: response } = await axiosInstance.get<ApiResponse<CompletedPlayback[]>>(
          "/device-play-histories",
          { params: { result } },
        );
        if (
          response?.success !== true ||
          !Array.isArray(response.data) ||
          !response.data.every((row) =>
            typeof row?.id === "string" && typeof row.broadcastId === "string",
          )
        ) {
          throw new Error("Không thể tải lịch sử phát bản tin");
        }
        return response.data;
      }),
    );
    return lists.flat();
  },

  getSourceReportData: async () => {
    const [organizations, playlists] = await Promise.all([
      organizationApi.getAll(),
      playlistApi.getAll(),
    ]);

    if (!organizations.success || !Array.isArray(organizations.data)) {
      throw new Error("Không thể tải danh sách tổ chức");
    }

    if (!Array.isArray(playlists)) {
      throw new Error("Dữ liệu danh sách phát không hợp lệ");
    }

    return {
      organizations: organizations.data,
      playlists,
    };
  },
  getStorageReportData: async () => {
    const [organizations, subscriptions, packages] = await Promise.all([
      organizationApi.getAll(),

      axiosInstance.get<ApiResponse<SubscriptionItem[]>>("/Subscriptions"),

      axiosInstance.get<ApiResponse<PackageItem[]>>("/Packages"),
    ]);

    if (!organizations.success || !Array.isArray(organizations.data)) {
      throw new Error("Không thể tải danh sách tổ chức");
    }

    if (
      !subscriptions.data.success ||
      !Array.isArray(subscriptions.data.data)
    ) {
      throw new Error("Không thể tải danh sách đăng ký");
    }

    if (!packages.data.success || !Array.isArray(packages.data.data)) {
      throw new Error("Không thể tải danh sách gói cước");
    }

    return {
      organizations: organizations.data,
      subscriptions: subscriptions.data.data,
      packages: packages.data.data,
    };
  },

  getStorageOverview: async (): Promise<SystemStorageReportOverview> => {
    const data = await fetchSystemReport<SystemStorageReportOverview>("SYS-RPT-04");
    const metrics = [
      data.organizations,
      data.usedBytes,
      data.quotaBytes,
      data.averageUsagePercent,
      data.mediaBytes,
      data.deviceLogBytes,
      data.screenshotBytes,
      data.auditLogBytes,
    ];
    if (!metrics.every(isNonNegativeNumber)) {
      throw new Error("Dữ liệu tổng quan dung lượng không hợp lệ");
    }
    return data;
  },

  getOrganizationRevenue: async (params?: RevenueReportParams) => {
    const data = await fetchSystemReport<OrganizationRevenueResponse[]>("SYS-RPT-10", params);
    if (!Array.isArray(data) || !data.every((row) =>
      typeof row?.organizationId === "string" && row.organizationId.length > 0 &&
      Number.isFinite(row.revenue) && isNonNegativeNumber(row.transactions),
    )) {
      throw new Error("Dữ liệu doanh thu tổ chức không hợp lệ");
    }
    return data;
  },

  getPackageRevenue: async (params?: RevenueReportParams) => {
    const data = await fetchSystemReport<PackageRevenueResponse[]>("SYS-RPT-09", params);
    if (!Array.isArray(data)) {
      throw new Error("Dữ liệu doanh thu gói cước không hợp lệ");
    }
    return data;
  },

  getPackageDistribution: async (params?: RevenueReportParams) => {
    const data = await fetchSystemReport<PackageDistributionResponse>("SYS-RPT-07", params);
    if (!Array.isArray(data.byPackage)) {
      throw new Error("Dữ liệu phân bổ gói cước không hợp lệ");
    }
    return data;
  },
};
