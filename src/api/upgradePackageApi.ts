import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

export interface UpgradePackageDto {
  id: string;
  packageId: string;
  upgradeName: string | null;
  description: string | null;
  additionalDevices: number;
  additionalStorageGB: number;
  durationMonths: number;
  salesStartsAt: string;
  salesEndsAt: string;
  price: number;
  imageUrl: string | null;
  isActive: boolean;
  salesStatus: string | null;
  purchaseCount: number;
}

export interface UpgradePackageUpsertRequest {
  packageId: string;
  upgradeName: string;
  description: string | null;
  additionalDevices: number;
  additionalStorageGB: number;
  durationMonths: number;
  salesStartsAt: string;
  salesEndsAt: string;
  price: number;
  imageUrl: string | null;
  isActive: boolean;
}
export interface UpgradePurchaserDto {
  organizationId: string;
  organizationName: string | null;
  quantity: number;
  purchasedAt: string;
}

export const upgradePackageApi = {
  async getAll(): Promise<UpgradePackageDto[]> {
    const response =
      await axiosInstance.get<ApiResponse<UpgradePackageDto[]>>(
        "/UpgradePackages",
      );

    const result = response.data;

    if (!result.success || !Array.isArray(result.data)) {
      throw new Error(result.message || "Không thể tải danh sách gói nâng cấp");
    }

    return result.data;
  },

  async getById(id: string): Promise<UpgradePackageDto> {
    const response = await axiosInstance.get<ApiResponse<UpgradePackageDto>>(
      `/UpgradePackages/${encodeURIComponent(id)}`,
    );

    const result = response.data;

    if (!result.success || !result.data) {
      throw new Error(result.message || "Không thể tải thông tin gói nâng cấp");
    }

    return result.data;
  },

  async create(
    payload: UpgradePackageUpsertRequest,
  ): Promise<UpgradePackageDto> {
    const response = await axiosInstance.post<ApiResponse<UpgradePackageDto>>(
      "/UpgradePackages",
      payload,
    );

    const result = response.data;

    if (!result.success || !result.data) {
      throw new Error(result.message || "Không thể tạo gói nâng cấp");
    }

    return result.data;
  },

  async update(
    id: string,
    payload: UpgradePackageUpsertRequest,
  ): Promise<UpgradePackageDto> {
    const response = await axiosInstance.put<ApiResponse<UpgradePackageDto>>(
      `/UpgradePackages/${encodeURIComponent(id)}`,
      payload,
    );

    const result = response.data;

    if (!result.success || !result.data) {
      throw new Error(result.message || "Không thể cập nhật gói nâng cấp");
    }

    return result.data;
  },

  async remove(id: string): Promise<void> {
    const response = await axiosInstance.delete<ApiResponse<boolean>>(
      `/UpgradePackages/${encodeURIComponent(id)}`,
    );

    const result = response.data;

    if (result.success !== true) {
      throw new Error(result.message || "Không thể xóa gói nâng cấp");
    }

    if (result.data !== true) {
      throw new Error("Máy chủ chưa xác nhận đã xóa gói nâng cấp");
    }
  },
  async getPurchasers(id: string): Promise<UpgradePurchaserDto[]> {
    const response = await axiosInstance.get<
      ApiResponse<UpgradePurchaserDto[]>
    >(`/UpgradePackages/${encodeURIComponent(id)}/purchasers`);

    const result = response.data;

    if (!result.success || !Array.isArray(result.data)) {
      throw new Error(
        result.message || "Không thể tải danh sách tổ chức mua gói nâng cấp",
      );
    }

    return result.data;
  },
};

export default upgradePackageApi;
