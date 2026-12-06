import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface PackageChangeRequestDto {
  newPackageId?: string | null;
  customPackageName?: string | null;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  effectiveAt: string;
}

export interface SubscriptionPackageChangeDto {
  id: string;
  subscriptionId: string;
  newPackageId?: string | null;
  customPackageName?: string | null;
  effectiveAt: string;
  amount: number;
  discount: number;
  amountDue: number;
  bonusDays: number;
  changeType: string;
  status: string;
}

export const packageChangeApi = {
  // Lấy lịch sử và lịch chờ đổi gói của một thuê bao
  getBySubscription: async (
    subscriptionId: string,
  ): Promise<ApiResponse<SubscriptionPackageChangeDto[]>> => {
    const response = await axiosInstance.get<
      ApiResponse<SubscriptionPackageChangeDto[]>
    >(`/Subscriptions/${subscriptionId}/package-changes`);
    return response.data;
  },

  // Đặt lịch / áp dụng đổi gói cước
  schedule: async (
    subscriptionId: string,
    data: PackageChangeRequestDto,
  ): Promise<ApiResponse<SubscriptionPackageChangeDto>> => {
    const response = await axiosInstance.post<
      ApiResponse<SubscriptionPackageChangeDto>
    >(`/Subscriptions/${subscriptionId}/package-changes`, data);
    return response.data;
  },

  // Hủy lịch đổi gói đang chờ
  cancel: async (
    subscriptionId: string,
    changeId: string,
  ): Promise<ApiResponse<boolean>> => {
    const response = await axiosInstance.delete<ApiResponse<boolean>>(
      `/Subscriptions/${subscriptionId}/package-changes/${changeId}`,
    );
    return response.data;
  },
};

export default packageChangeApi;
