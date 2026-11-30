import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface SubscriptionDto {
  id: string;
  organizationId: string;
  packageId?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  customPackageName?: string | null;
  actualPrice: number;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface CreateSubscriptionDto {
  organizationId: string;
  packageId?: string | null;
  startDate: string;
  endDate: string;
  status?: string;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  customPackageName?: string | null;
  actualPrice: number;
  notes?: string | null;
}

export interface UpdateSubscriptionDto {
  packageId?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  customPackageName?: string | null;
  actualPrice: number;
  notes?: string | null;
}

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

export const subscriptionApi = {
  getAll: async (): Promise<ApiResponse<SubscriptionDto[]>> => {
    const response =
      await axiosInstance.get<ApiResponse<SubscriptionDto[]>>("/Subscriptions");
    return response.data;
  },

  getById: async (id: string): Promise<ApiResponse<SubscriptionDto>> => {
    const response = await axiosInstance.get<ApiResponse<SubscriptionDto>>(
      `/Subscriptions/${id}`,
    );
    return response.data;
  },

  create: async (
    data: CreateSubscriptionDto,
  ): Promise<ApiResponse<SubscriptionDto>> => {
    const response = await axiosInstance.post<ApiResponse<SubscriptionDto>>(
      "/Subscriptions",
      data,
    );
    return response.data;
  },

  update: async (
    id: string,
    data: UpdateSubscriptionDto,
  ): Promise<ApiResponse<SubscriptionDto>> => {
    const response = await axiosInstance.put<ApiResponse<SubscriptionDto>>(
      `/Subscriptions/${id}`,
      data,
    );
    return response.data;
  },

  getPackageChanges: async (
    subscriptionId: string,
  ): Promise<ApiResponse<SubscriptionPackageChangeDto[]>> => {
    const response = await axiosInstance.get<
      ApiResponse<SubscriptionPackageChangeDto[]>
    >(`/Subscriptions/${subscriptionId}/package-changes`);
    return response.data;
  },

  schedulePackageChange: async (
    subscriptionId: string,
    data: PackageChangeRequestDto,
  ): Promise<ApiResponse<SubscriptionPackageChangeDto>> => {
    const response = await axiosInstance.post<
      ApiResponse<SubscriptionPackageChangeDto>
    >(`/Subscriptions/${subscriptionId}/package-changes`, data);
    return response.data;
  },

  cancelPackageChange: async (
    subscriptionId: string,
    changeId: string,
  ): Promise<ApiResponse<boolean>> => {
    const response = await axiosInstance.delete<ApiResponse<boolean>>(
      `/Subscriptions/${subscriptionId}/package-changes/${changeId}`,
    );
    return response.data;
  },
};
