import type { ApiResponse } from "../types/api.types";
import axiosInstance from "./axiosInstance";

export interface UserNotificationResponse {
  id: string;
  title: string;
  content: string;
  notificationType: string;
  organizationId: string | null;
  facilityId: string | null;
  sentAt: string;
  isRead: boolean;
}

const BASE_URL = "/notifications";

export const userNotificationApi = {
  getAll: async (unreadOnly = false): Promise<UserNotificationResponse[]> => {
    const response = await axiosInstance.get<ApiResponse<UserNotificationResponse[]>>(
      BASE_URL,
      {
        params: { unreadOnly },
      },
    );

    const result = response.data;
    if (result?.success !== true || !Array.isArray(result.data)) {
      throw new Error(result?.message || "Không thể tải danh sách thông báo.");
    }

    return result.data;
  },

  markAsRead: async (id: string): Promise<void> => {
    const { data } = await axiosInstance.post<ApiResponse<boolean>>(
      `${BASE_URL}/${id}/read`,
    );
    const fallback = "Không thể đánh dấu thông báo đã đọc.";
    if (data?.success !== true) throw new Error(data?.message || fallback);
    if (data.data !== true) throw new Error(fallback);
  },
};

export default userNotificationApi;
