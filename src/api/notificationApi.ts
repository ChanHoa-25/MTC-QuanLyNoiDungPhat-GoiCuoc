import type { ApiResponse } from "../types/api.types";
import axiosInstance from "./axiosInstance";

export type NotificationDeliveryChannel = "InApp" | "Email";

export interface SystemNotificationResponse {
  id: string;
  organizationId?: string | null;
  facilityId?: string | null;

  title: string;
  content: string;
  notificationType: string;

  deliveryError?: string | null;
  targetOrganizationIds?: string | null;
  targetUserId?: string | null;

  isSent: boolean;
  scheduledAt?: string | null;
  sentAt?: string | null;
  deliveryChannel: string;

  createdAt: string;
  updatedAt?: string | null;
  isDeleted?: boolean;
}

export interface NotificationUpsertRequest {
  title: string;
  content: string;
  organizationIds: string[];
  deliveryChannel: NotificationDeliveryChannel;
  scheduledAt: string | null;
}

const BASE_URL = "/system-notifications";

function readData<T>(response: ApiResponse<T>, fallback: string): T {
  if (response?.success !== true || response.data == null) {
    throw new Error(response?.message || fallback);
  }

  return response.data;
}

export const notificationApi = {
  getAll: async (): Promise<SystemNotificationResponse[]> => {
    const response =
      await axiosInstance.get<ApiResponse<SystemNotificationResponse[]>>(BASE_URL);

    return readData(response.data, "Không thể tải danh sách thông báo.");
  },

  getById: async (id: string): Promise<SystemNotificationResponse> => {
    const response = await axiosInstance.get<ApiResponse<SystemNotificationResponse>>(
      `${BASE_URL}/${id}`,
    );

    return readData(response.data, "Không thể tải chi tiết thông báo.");
  },

  create: async (
    data: NotificationUpsertRequest,
  ): Promise<SystemNotificationResponse> => {
    const response = await axiosInstance.post<ApiResponse<SystemNotificationResponse>>(
      BASE_URL,
      data,
    );

    return readData(response.data, "Không thể tạo thông báo.");
  },

  update: async (
    id: string,
    data: NotificationUpsertRequest,
  ): Promise<SystemNotificationResponse> => {
    const response = await axiosInstance.put<ApiResponse<SystemNotificationResponse>>(
      `${BASE_URL}/${id}`,
      data,
    );

    return readData(response.data, "Không thể cập nhật thông báo.");
  },

  delete: async (id: string): Promise<void> => {
    const { data } = await axiosInstance.delete<ApiResponse<boolean>>(
      `${BASE_URL}/${id}`,
    );
    const fallback = "Không thể xóa thông báo.";
    if (readData(data, fallback) !== true) {
      throw new Error(fallback);
    }
  },
};

export default notificationApi;
