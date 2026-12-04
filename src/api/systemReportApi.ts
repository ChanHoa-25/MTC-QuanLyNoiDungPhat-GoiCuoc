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

export const systemReportApi = {
  getTotalDevices: async (): Promise<SystemDeviceCountResponse> => {
    const response = await axiosInstance.get<SystemDeviceCountResponse>(
      "/reports/system/SYS-RPT-01",
    );

    return response.data;
  },

  getFreeOrganizations: async (): Promise<SystemOrganizationCountResponse> => {
    const response = await axiosInstance.get<SystemOrganizationCountResponse>(
      "/reports/system/SYS-RPT-02",
    );

    return response.data;
  },

  getPaidOrganizations: async (): Promise<SystemOrganizationCountResponse> => {
    const response = await axiosInstance.get<SystemOrganizationCountResponse>(
      "/reports/system/SYS-RPT-03",
    );

    return response.data;
  },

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
    const response = await axiosInstance.get<SystemStorageReportOverview>(
      "/reports/system/SYS-RPT-04",
    );

    return response.data;
  },
  getOrganizationRevenue: async (
    params?: RevenueReportParams,
  ): Promise<OrganizationRevenueResponse[]> => {
    const response = await axiosInstance.get<OrganizationRevenueResponse[]>(
      "/reports/system/SYS-RPT-10",
      { params },
    );

    if (!Array.isArray(response.data)) {
      throw new Error("Dữ liệu doanh thu tổ chức không hợp lệ");
    }

    return response.data;
  },

  getPackageRevenue: async (
    params?: RevenueReportParams,
  ): Promise<PackageRevenueResponse[]> => {
    const response = await axiosInstance.get<PackageRevenueResponse[]>(
      "/reports/system/SYS-RPT-09",
      { params },
    );

    if (!Array.isArray(response.data)) {
      throw new Error("Dữ liệu doanh thu gói cước không hợp lệ");
    }

    return response.data;
  },

  getPackageDistribution: async (
    params?: RevenueReportParams,
  ): Promise<PackageDistributionResponse> => {
    const response = await axiosInstance.get<PackageDistributionResponse>(
      "/reports/system/SYS-RPT-07",
      { params },
    );

    if (!Array.isArray(response.data?.byPackage)) {
      throw new Error("Dữ liệu phân bố gói cước không hợp lệ");
    }

    return response.data;
  },
};
