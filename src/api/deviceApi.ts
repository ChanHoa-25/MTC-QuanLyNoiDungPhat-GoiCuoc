import axiosInstance from "./axiosInstance";

import type { ApiResponse } from "../types/api.types";
import type {
  DeviceResponse,
  GetDevicesParams,
  CreateDeviceRequest,
  UpdateDeviceRequest,
  DeviceMapItem,
  GetDeviceMapParams,
} from "../types/device.types";

export interface DeviceActivationCodeResponse {
  deviceId: string;
  deviceCode: string;
  qrToken: string;
  otp: string;
  qrPayload: string;
  qrCodeDataUrl: string;
  expiresAt: string;
}

const deviceApi = {
  getAll: async (params?: GetDevicesParams): Promise<DeviceResponse[]> => {
    const response = await axiosInstance.get<ApiResponse<DeviceResponse[]>>(
      "/devices",
      { params },
    );

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Không thể tải danh sách thiết bị",
      );
    }

    return response.data.data;
  },

  getById: async (id: string, signal?: AbortSignal): Promise<DeviceResponse> => {
    const response = await axiosInstance.get<ApiResponse<DeviceResponse>>(
      `/devices/${encodeURIComponent(id)}`,
      { signal },
    );

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Không thể tải thông tin thiết bị",
      );
    }

    return response.data.data;
  },

  create: async (data: CreateDeviceRequest): Promise<DeviceResponse> => {
    const response = await axiosInstance.post<ApiResponse<DeviceResponse>>(
      "/devices",
      data,
    );

    if (!response.data.success) {
      throw new Error(response.data.message || "Không thể thêm thiết bị");
    }

    return response.data.data;
  },

  update: async (
    id: string,
    data: UpdateDeviceRequest,
  ): Promise<DeviceResponse> => {
    const response = await axiosInstance.put<ApiResponse<DeviceResponse>>(
      `/devices/${id}`,
      data,
    );

    if (!response.data.success) {
      throw new Error(response.data.message || "Không thể cập nhật thiết bị");
    }

    return response.data.data;
  },

  remove: async (id: string): Promise<void> => {
    const response = await axiosInstance.delete<ApiResponse<unknown>>(
      `/devices/${id}`,
    );

    if (response.data && !response.data.success) {
      throw new Error(response.data.message || "Không thể xóa thiết bị");
    }
  },

  generateActivationCode: async (
    id: string,
  ): Promise<DeviceActivationCodeResponse> => {
    const response = await axiosInstance.post<
      ApiResponse<DeviceActivationCodeResponse>
    >(`/devices/${encodeURIComponent(id)}/activation-code`);

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Không thể tạo mã đăng nhập thiết bị.",
      );
    }

    return response.data.data;
  },

  getMap: async (params?: GetDeviceMapParams): Promise<DeviceMapItem[]> => {
    const response = await axiosInstance.get<ApiResponse<DeviceMapItem[]>>(
      "/devices/map",
      { params },
    );

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Không thể tải bản đồ thiết bị",
      );
    }

    return response.data.data;
  },
};

export { deviceApi };
export default deviceApi;
