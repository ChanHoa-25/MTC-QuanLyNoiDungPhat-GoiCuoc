import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface PackageDto {
  id: string;
  packageCode: string;
  packageName: string;
  description?: string | null;
  pricePerMonth: number;
  maxDevices: number;
  maxStorageGB: number;
  durationMonths: number;
  status: string;
  isActive: boolean;
  isCustom?: boolean;
  registrationStartsAt?: string;
  registrationEndsAt?: string;
  createdAt?: string;
}

export const packageApi = {
  // Lấy toàn bộ danh sách gói cước
  getAll: async (): Promise<ApiResponse<PackageDto[]>> => {
    const response =
      await axiosInstance.get<ApiResponse<PackageDto[]>>("/Packages");
    return response.data;
  },

  // Lấy chi tiết một gói cước theo ID
  getById: async (id: string): Promise<ApiResponse<PackageDto>> => {
    const response = await axiosInstance.get<ApiResponse<PackageDto>>(
      `/Packages/${id}`,
    );
    return response.data;
  },
};

export default packageApi;
