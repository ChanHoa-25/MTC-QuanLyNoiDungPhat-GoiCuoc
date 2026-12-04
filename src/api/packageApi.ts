import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";
import type { PackageItem } from "./subscriptionApi";

export type PackageDto = PackageItem;

export interface PackageUpsertRequest {
  packageCode: string;
  packageName: string;
  description?: string | null;
  pricePerMonth: number;
  maxDevices: number;
  maxStorageGB: number;
  durationMonths: number;
  registrationStartsAt: string;
  registrationEndsAt: string;
  isActive: boolean;
  isCustom: boolean;
}

export const packageApi = {
  getAll: async (): Promise<PackageDto[]> => {
    const response =
      await axiosInstance.get<ApiResponse<PackageDto[]>>("/Packages");

    if (!response.data.success || !Array.isArray(response.data.data)) {
      throw new Error(
        response.data.message || "Không thể tải danh sách gói cước",
      );
    }

    return response.data.data;
  },

  getById: async (id: string): Promise<PackageDto> => {
    const response = await axiosInstance.get<ApiResponse<PackageDto>>(
      `/Packages/${encodeURIComponent(id)}`,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Không thể tải chi tiết gói cước",
      );
    }

    return response.data.data;
  },

  create: async (payload: PackageUpsertRequest): Promise<PackageDto> => {
    const response = await axiosInstance.post<ApiResponse<PackageDto>>(
      "/Packages",
      payload,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || "Không thể thêm gói cước");
    }

    return response.data.data;
  },

  update: async (
    id: string,
    payload: PackageUpsertRequest,
  ): Promise<PackageDto> => {
    const response = await axiosInstance.put<ApiResponse<PackageDto>>(
      `/Packages/${encodeURIComponent(id)}`,
      payload,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || "Không thể cập nhật gói cước");
    }

    return response.data.data;
  },

  remove: async (id: string): Promise<void> => {
    const response = await axiosInstance.delete<ApiResponse<unknown>>(
      `/Packages/${encodeURIComponent(id)}`,
    );

    if (!response.data.success) {
      throw new Error(response.data.message || "Không thể xóa gói cước");
    }
  },
};

export default packageApi;
