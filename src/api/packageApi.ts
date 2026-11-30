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
  registrationStartsAt: string;
  registrationEndsAt: string;
  status: string;
  isActive: boolean;
  isCustom: boolean;
}

export const packageApi = {
  getAll: async (): Promise<ApiResponse<PackageDto[]>> => {
    const response =
      await axiosInstance.get<ApiResponse<PackageDto[]>>("/Packages");
    return response.data;
  },

  getById: async (id: string): Promise<ApiResponse<PackageDto>> => {
    const response = await axiosInstance.get<ApiResponse<PackageDto>>(
      `/Packages/${id}`,
    );
    return response.data;
  },
};
