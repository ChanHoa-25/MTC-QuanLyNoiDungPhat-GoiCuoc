import axiosInstance from "./axiosInstance";
import { packageApi } from "./packageApi";
import type { ApiResponse } from "../types/api.types";

export interface SubscriptionItem {
  id: string;
  organizationId: string;
  packageId?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  autoRenew: boolean;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  customPackageName?: string | null;
  actualPrice: number;
  notes?: string | null;
}

export interface PackageItem {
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
  isCustom: boolean;
  registrationStartsAt: string;
  registrationEndsAt: string;
}
export interface OrganizationQuota {
  maxDevices: number | null;
  maxStorageGB: number;
}
export interface CurrentSubscription {
  subscription: SubscriptionItem;
  packageName: string | null;
  storageGB: number | null;
  durationMonths: number | null;
}
export interface CreateSubscriptionRequest {
  organizationId: string;
  packageId?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  autoRenew: boolean;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  customPackageName?: string | null;
  actualPrice: number;
  notes?: string | null;
}
export interface UpdateSubscriptionRequest {
  packageId?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  autoRenew?: boolean;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  customPackageName?: string | null;
  actualPrice: number;
  notes?: string | null;
}
export interface PackageChangeRequest {
  newPackageId?: string | null;
  customPackageName?: string | null;
  customStorageGB?: number | null;
  customMaxDevices?: number | null;
  customDurationMonths?: number | null;
  customPrice?: number | null;
  effectiveAt: string;
}

export interface PackageChangeItem {
  id: string;
  subscriptionId: string;
  newPackageId: string | null;
  customPackageName: string | null;
  effectiveAt: string;
  amount: number;
  discount: number;
  amountDue: number;
  bonusDays: number;
  changeType: string;
  status: string;
}
export const subscriptionApi = {
  getSubscriptionsStrict: async (): Promise<SubscriptionItem[]> => {
    const { data } = await axiosInstance.get<ApiResponse<SubscriptionItem[]>>("/Subscriptions");
    if (!data?.success || !Array.isArray(data.data)) {
      throw new Error(data?.message || "Không thể tải danh sách thuê bao để kiểm tra gia hạn.");
    }
    return data.data;
  },
  // Lấy toàn bộ danh sách đăng ký thuê bao
  getSubscriptions: async (): Promise<SubscriptionItem[]> => {
    try {
      const response =
        await axiosInstance.get<ApiResponse<SubscriptionItem[]>>(
          "/Subscriptions",
        );
      if (response.data?.success && Array.isArray(response.data.data)) {
        return response.data.data;
      }
      return [];
    } catch {
      return [];
    }
  },

  // Lấy danh sách các gói cước
  getPackages: async (): Promise<PackageItem[]> => {
    try {
      const response =
        await axiosInstance.get<ApiResponse<PackageItem[]>>("/Packages");
      if (response.data?.success && Array.isArray(response.data.data)) {
        return response.data.data;
      }
      return [];
    } catch {
      return [];
    }
  },
  // Lấy giới hạn thiết bị và dung lượng của tổ chức
  getOrganizationQuota: async (
    organizationId?: string,
    { strict = false }: { strict?: boolean } = {},
  ): Promise<OrganizationQuota> => {
    const emptyQuota: OrganizationQuota = {
      maxDevices: null,
      maxStorageGB: 0,
    };

    if (!organizationId) return emptyQuota;

    const [subs, pkgs] = await Promise.all([
      strict ? subscriptionApi.getSubscriptionsStrict() : subscriptionApi.getSubscriptions(),
      strict ? packageApi.getAll() : subscriptionApi.getPackages(),
    ]);

    const now = Date.now();

    const orgSub = subs
      .filter((sub) => {
        const status = sub.status.trim().toLowerCase();

        return (
          sub.organizationId === organizationId &&
          ["còn hạn", "hoạt động", "đang hoạt động", "active"].includes(status) &&
          new Date(sub.startDate).getTime() <= now &&
          new Date(sub.endDate).getTime() > now
        );
      })
      .sort(
        (a, b) =>
          new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
      )[0];

    if (!orgSub) return emptyQuota;

    const pkg = pkgs.find((item) => item.id === orgSub.packageId);
    if (strict && orgSub.customStorageGB == null && pkg?.maxStorageGB == null) {
      throw new Error("Không xác định được hạn mức dung lượng của gói cước.");
    }

    return {
      maxDevices: orgSub.customMaxDevices ?? pkg?.maxDevices ?? null,

      maxStorageGB: orgSub.customStorageGB ?? pkg?.maxStorageGB ?? 0,
    };
  },

  // Lấy tổng dung lượng được cấp (GB) của tổ chức
  getOrganizationStorageQuota: async (
    organizationId?: string,
  ): Promise<number> => {
    const quota = await subscriptionApi.getOrganizationQuota(organizationId);

    return quota.maxStorageGB;
  },
  // Lấy gói cước hiện tại của tổ chức
  getCurrentSubscription: async (
    organizationId: string,
  ): Promise<CurrentSubscription | null> => {
    if (!organizationId) return null;

    const response =
      await axiosInstance.get<ApiResponse<SubscriptionItem[]>>(
        "/Subscriptions",
      );

    if (!response.data.success || !Array.isArray(response.data.data)) {
      throw new Error(
        response.data.message || "Không thể tải thông tin gói cước.",
      );
    }

    const now = Date.now();

    const subscription = response.data.data
      .filter((item) => {
        const startDate = new Date(item.startDate).getTime();
        const endDate = new Date(item.endDate).getTime();
        const status = item.status.trim().toLowerCase();

        return (
          item.organizationId === organizationId &&
          ["còn hạn", "hoạt động", "đang hoạt động", "active"].includes(
            status,
          ) &&
          startDate <= now &&
          endDate > now
        );
      })
      .sort(
        (a, b) =>
          new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
      )[0];

    if (!subscription) return null;

    let packageInfo: PackageItem | null = null;

    if (subscription.packageId) {
      const packageResponse = await axiosInstance.get<ApiResponse<PackageItem>>(
        `/Packages/${encodeURIComponent(subscription.packageId)}`,
      );

      if (!packageResponse.data.success || !packageResponse.data.data) {
        throw new Error(
          packageResponse.data.message || "Không thể tải chi tiết gói cước.",
        );
      }

      packageInfo = packageResponse.data.data;
    }

    return {
      subscription,

      packageName:
        subscription.customPackageName ?? packageInfo?.packageName ?? null,

      storageGB:
        subscription.customStorageGB ?? packageInfo?.maxStorageGB ?? null,

      durationMonths:
        subscription.customDurationMonths ??
        packageInfo?.durationMonths ??
        null,
    };
  },
  createSubscription: async (
    data: CreateSubscriptionRequest,
  ): Promise<SubscriptionItem> => {
    const response = await axiosInstance.post<ApiResponse<SubscriptionItem>>(
      "/Subscriptions",
      data,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || "Không thể đăng ký gói cước");
    }

    return response.data.data;
  },
  getSubscriptionById: async (id: string): Promise<SubscriptionItem> => {
    const response = await axiosInstance.get<ApiResponse<SubscriptionItem>>(
      `/Subscriptions/${encodeURIComponent(id)}`,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Không thể tải thông tin thuê bao",
      );
    }

    return response.data.data;
  },

  updateSubscription: async (
    id: string,
    payload: UpdateSubscriptionRequest,
  ): Promise<SubscriptionItem> => {
    const response = await axiosInstance.put<ApiResponse<SubscriptionItem>>(
      `/Subscriptions/${encodeURIComponent(id)}`,
      payload,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || "Không thể cập nhật thuê bao");
    }

    return response.data.data;
  },
  getPackageChanges: async (
    subscriptionId: string,
  ): Promise<PackageChangeItem[]> => {
    const response = await axiosInstance.get<ApiResponse<PackageChangeItem[]>>(
      `/Subscriptions/${encodeURIComponent(subscriptionId)}/package-changes`,
    );

    if (!response.data.success || !Array.isArray(response.data.data)) {
      throw new Error(
        response.data.message || "Không thể tải lịch thay đổi gói cước",
      );
    }

    return response.data.data;
  },

  schedulePackageChange: async (
    subscriptionId: string,
    payload: PackageChangeRequest,
  ): Promise<PackageChangeItem> => {
    const response = await axiosInstance.post<ApiResponse<PackageChangeItem>>(
      `/Subscriptions/${encodeURIComponent(subscriptionId)}/package-changes`,
      payload,
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Không thể đặt lịch thay đổi gói cước",
      );
    }

    return response.data.data;
  },

  cancelPackageChange: async (
    subscriptionId: string,
    changeId: string,
  ): Promise<void> => {
    const response = await axiosInstance.delete<ApiResponse<boolean>>(
      `/Subscriptions/${encodeURIComponent(subscriptionId)}/package-changes/${encodeURIComponent(changeId)}`,
    );

    if (!response.data.success || response.data.data !== true) {
      throw new Error(
        response.data.message || "Không thể hủy lịch thay đổi gói cước",
      );
    }
  },
};

export default subscriptionApi;
