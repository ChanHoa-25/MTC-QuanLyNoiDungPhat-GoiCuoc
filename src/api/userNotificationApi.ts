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
    const response = await axiosInstance.get<UserNotificationResponse[]>(
      BASE_URL,
      {
        params: { unreadOnly },
      },
    );

    return response.data;
  },

  markAsRead: async (id: string): Promise<void> => {
    await axiosInstance.post(`${BASE_URL}/${id}/read`);
  },
};

export default userNotificationApi;
