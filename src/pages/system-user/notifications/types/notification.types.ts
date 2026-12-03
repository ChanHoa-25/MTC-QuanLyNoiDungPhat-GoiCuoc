import type { NotificationDeliveryChannel } from "../../../../api/notificationApi";

export interface NotificationItem {
  id: string;
  title: string;
  content: string;

  status: "sent" | "unsent" | string;
  statusLabel: string;

  receivers: string;
  receiverList: string[];

  organizationIds?: string[];
  deliveryChannel?: NotificationDeliveryChannel;

  scheduledAt?: string | null;
  sentAt?: string | null;

  sendTime: string;
  createTime: string;
  creator: string;

  deliveryError?: string | null;
}

export interface NotificationFormValues {
  title: string;
  content: string;
  receivers: string[];
  time: string;
  date: string;
  sysNotif: boolean;
  emailNotif: boolean;
}

export type ConfirmModalType = "DELETE_NOTIF" | null;
