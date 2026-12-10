import axiosInstance from "./axiosInstance";
import type { ApiResponse } from "../types/api.types";

interface UpdateOrganizationBroadcastSettingDto {
  broadcastMode: string;
  timezone: string;
}

export interface OrganizationBroadcastSettingDto extends UpdateOrganizationBroadcastSettingDto {
  organizationId: string;
  canEdit: boolean;
}

export interface UserPersonalSettingDto {
  userId: string;
  timezone: string;
  broadcastViewMode: string;
}

export interface TimezoneItemDto {
  id: string;
  displayName: string;
  utcOffset: string;
}

export interface UpdatePersonalSettingRequestDto {
  timezone?: string;
  broadcastViewMode?: string;
}

const checkResult = <T>(result: ApiResponse<T>): T => {
  if (!result.success) {
    throw new Error(result.message || "Thao tác trên cấu hình thất bại");
  }

  return result.data;
};

export const systemSettingApi = {
  // Lấy danh sách múi giờ từ Backend
  getTimezones: async (): Promise<TimezoneItemDto[]> => {
    const response = await axiosInstance.get<ApiResponse<TimezoneItemDto[]>>(
      "/SystemSettings/timezones",
    );

    return checkResult(response.data);
  },

  // Lấy cấu hình cá nhân của tài khoản đang đăng nhập
  getCurrentUserPersonalSetting: async (): Promise<UserPersonalSettingDto> => {
    const response = await axiosInstance.get<
      ApiResponse<UserPersonalSettingDto>
    >("/SystemSettings/personal");

    return checkResult(response.data);
  },

  // Cập nhật cấu hình cá nhân của tài khoản đang đăng nhập
  updateCurrentUserPersonalSetting: async (
    dto: UpdatePersonalSettingRequestDto,
  ): Promise<UserPersonalSettingDto> => {
    const response = await axiosInstance.put<
      ApiResponse<UserPersonalSettingDto>
    >("/SystemSettings/personal", dto);

    return checkResult(response.data);
  },

  // Lấy cấu hình chế độ phát và múi giờ của tổ chức
  getBroadcastSetting: async (
    organizationId: string,
  ): Promise<OrganizationBroadcastSettingDto> => {
    const response = await axiosInstance.get<
      ApiResponse<OrganizationBroadcastSettingDto>
    >(
      `/SystemSettings/organization/${encodeURIComponent(
        organizationId,
      )}/broadcast-mode`,
    );

    return checkResult(response.data);
  },

  // Cập nhật cấu hình chế độ phát và múi giờ của tổ chức
  updateBroadcastSetting: async (
    organizationId: string,
    dto: UpdateOrganizationBroadcastSettingDto,
  ): Promise<OrganizationBroadcastSettingDto> => {
    const response = await axiosInstance.put<ApiResponse<OrganizationBroadcastSettingDto>>(
      `/SystemSettings/organization/${encodeURIComponent(
        organizationId,
      )}/broadcast-mode`,
      dto,
    );

    const data = checkResult(response.data);
    if (!data) throw new Error("Máy chủ chưa trả về thiết lập đã lưu.");
    return data;
  },

  // Lấy cấu hình cá nhân theo UserId
  getUserPersonalSetting: async (
    userId: string,
  ): Promise<UserPersonalSettingDto> => {
    const response = await axiosInstance.get<
      ApiResponse<UserPersonalSettingDto>
    >(`/SystemSettings/user/${encodeURIComponent(userId)}`);

    return checkResult(response.data);
  },

  // Cập nhật cấu hình cá nhân theo UserId
  updateUserPersonalSetting: async (
    dto: UserPersonalSettingDto,
  ): Promise<void> => {
    const response = await axiosInstance.put<ApiResponse<unknown>>(
      "/SystemSettings/user",
      dto,
    );

    checkResult(response.data);
  },
};

export default systemSettingApi;
