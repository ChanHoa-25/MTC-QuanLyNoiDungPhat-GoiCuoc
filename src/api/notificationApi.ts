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

export const notificationApi = {
  getAll: async (): Promise<SystemNotificationResponse[]> => {
    const response =
      await axiosInstance.get<SystemNotificationResponse[]>(BASE_URL);

    return response.data;
  },

  getById: async (id: string): Promise<SystemNotificationResponse> => {
    const response = await axiosInstance.get<SystemNotificationResponse>(
      `${BASE_URL}/${id}`,
    );

    return response.data;
  },

  create: async (
    data: NotificationUpsertRequest,
  ): Promise<SystemNotificationResponse> => {
    const response = await axiosInstance.post<SystemNotificationResponse>(
      BASE_URL,
      data,
    );

    return response.data;
  },

  update: async (
    id: string,
    data: NotificationUpsertRequest,
  ): Promise<SystemNotificationResponse> => {
    const response = await axiosInstance.put<SystemNotificationResponse>(
      `${BASE_URL}/${id}`,
      data,
    );

    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await axiosInstance.delete(`${BASE_URL}/${id}`);
  },
};

export default notificationApi;
