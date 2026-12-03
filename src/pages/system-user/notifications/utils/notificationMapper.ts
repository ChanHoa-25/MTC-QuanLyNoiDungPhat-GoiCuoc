import dayjs from "dayjs";

import type { SystemNotificationResponse } from "../../../../api/notificationApi";

import type { NotificationItem } from "../types/notification.types";

export const parseOrganizationIds = (value?: string | null): string[] => {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
};

const formatDateTime = (value?: string | null): string => {
  if (!value) return "—";

  const date = dayjs(value);

  return date.isValid() ? date.format("DD/MM/YY HH:mm") : "—";
};

export const mapNotificationResponse = (
  item: SystemNotificationResponse,
  organizationMap: Map<string, string>,
): NotificationItem => {
  const organizationIds = parseOrganizationIds(item.targetOrganizationIds);

  const receiverList = organizationIds.map(
    (id) => organizationMap.get(id) ?? "Không xác định",
  );

  const receivers =
    receiverList.length > 2
      ? `${receiverList.slice(0, 2).join(", ")}, ...`
      : receiverList.join(", ") || "—";

  return {
    id: item.id,
    title: item.title,
    content: item.content,

    status: item.isSent ? "sent" : "unsent",
    statusLabel: item.isSent ? "Đã gửi" : "Chưa gửi",

    receivers,
    receiverList,
    organizationIds,

    deliveryChannel:
      item.deliveryChannel === "InApp" || item.deliveryChannel === "Email"
        ? item.deliveryChannel
        : undefined,

    scheduledAt: item.scheduledAt,
    sentAt: item.sentAt,

    sendTime: formatDateTime(item.isSent ? item.sentAt : item.scheduledAt),

    createTime: formatDateTime(item.createdAt),

    creator: "—",

    deliveryError: item.deliveryError,
  };
};
