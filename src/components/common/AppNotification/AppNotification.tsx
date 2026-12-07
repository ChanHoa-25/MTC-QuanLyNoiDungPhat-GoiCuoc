import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Popover, message } from "antd";
import { Bell } from "lucide-react";
import dayjs from "dayjs";

import userNotificationApi from "../../../api/userNotificationApi";
import type { UserNotificationResponse } from "../../../api/userNotificationApi";

import "./AppNotification.css";

type NotificationTab = "organization" | "system";

interface NotificationItem {
  id: string;
  type: NotificationTab;
  title: string;
  content: string;
  time: string;
  dateGroup: string;
  isRead: boolean;
}

const INITIAL_VISIBLE_COUNT = 5;
const REFRESH_INTERVAL = 30000;

// Phân loại thông báo
const getNotificationTab = (notificationType: string): NotificationTab => {
  const systemTypes = ["SYS-NTF", "NTF-12", "NTF-13", "NTF-14"];

  return systemTypes.includes(notificationType) ? "system" : "organization";
};

// Định dạng thời gian thông báo
const formatNotificationTime = (value: string): string => {
  const date = dayjs(value);

  if (!date.isValid()) return "—";

  const now = dayjs();
  const minutes = now.diff(date, "minute");

  if (minutes >= 0 && minutes < 1) {
    return "Vừa xong";
  }

  if (minutes >= 1 && minutes < 60) {
    return `${minutes} phút trước`;
  }

  if (minutes >= 60 && minutes < 1440) {
    return `${Math.floor(minutes / 60)} giờ trước`;
  }

  return date.format("HH:mm DD/MM/YYYY");
};

// Phân nhóm thông báo theo ngày
const formatDateGroup = (value: string): string => {
  const date = dayjs(value);

  if (!date.isValid()) return "Không xác định";

  const now = dayjs();

  if (date.isSame(now, "day")) {
    return "Hôm nay";
  }

  if (date.isSame(now.subtract(1, "day"), "day")) {
    return "Hôm qua";
  }

  return date.format("DD/MM/YYYY");
};

// Mapping dữ liệu API
const mapNotification = (item: UserNotificationResponse): NotificationItem => ({
  id: item.id,
  type: getNotificationTab(item.notificationType),
  title: item.title,
  content: item.content,
  time: formatNotificationTime(item.sentAt),
  dateGroup: formatDateGroup(item.sentAt),
  isRead: item.isRead,
});

function AppNotification() {
  const [open, setOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<NotificationTab>("organization");

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);

  const mountedRef = useRef(false);
  const fetchingRef = useRef(false);
  const markingRef = useRef(false);

  // Lấy danh sách thông báo thật
  const fetchNotifications = async () => {
    if (!mountedRef.current || fetchingRef.current || markingRef.current) {
      return;
    }

    fetchingRef.current = true;

    try {
      const response = await userNotificationApi.getAll();

      if (!Array.isArray(response)) {
        throw new Error("Dữ liệu danh sách thông báo không hợp lệ");
      }

      if (!mountedRef.current) return;

      const sortedNotifications = [...response].sort(
        (a, b) => dayjs(b.sentAt).valueOf() - dayjs(a.sentAt).valueOf(),
      );

      setNotifications(sortedNotifications.map(mapNotification));

      setLoadFailed(false);
    } catch (error) {
      console.error("Lỗi tải thông báo:", error);

      if (mountedRef.current) {
        setLoadFailed(true);
      }
    } finally {
      fetchingRef.current = false;

      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  // Tải khi mở trang và tự động cập nhật
  useEffect(() => {
    mountedRef.current = true;

    void fetchNotifications();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchNotifications();
      }
    }, REFRESH_INTERVAL);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchNotifications();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mountedRef.current = false;

      window.clearInterval(intervalId);

      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Tổng số thông báo chưa đọc
  const unreadCount = notifications.filter((item) => !item.isRead).length;

  // Lọc theo tab
  const filteredNotifications = useMemo(
    () => notifications.filter((item) => item.type === activeTab),
    [notifications, activeTab],
  );

  const visibleNotifications = filteredNotifications.slice(0, visibleCount);

  // Nhóm thông báo theo ngày
  const groupedNotifications = useMemo(() => {
    return visibleNotifications.reduce<Record<string, NotificationItem[]>>(
      (groups, notification) => {
        const group = notification.dateGroup;

        if (!groups[group]) {
          groups[group] = [];
        }

        groups[group].push(notification);

        return groups;
      },
      {},
    );
  }, [visibleNotifications]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);

    if (nextOpen) {
      void fetchNotifications();
    }
  };

  const handleTabChange = (tab: NotificationTab) => {
    setActiveTab(tab);
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  };

  // Đánh dấu một hoặc nhiều thông báo đã đọc
  const markNotificationsAsRead = async (ids: string[]) => {
    if (markingRef.current || fetchingRef.current || ids.length === 0) {
      return;
    }

    markingRef.current = true;
    setMarkingRead(true);

    const successIds: string[] = [];
    const failedIds: string[] = [];

    try {
      for (const id of ids) {
        try {
          await userNotificationApi.markAsRead(id);

          successIds.push(id);
        } catch (error) {
          console.error(`Lỗi đánh dấu thông báo ${id}:`, error);

          failedIds.push(id);
        }
      }

      if (!mountedRef.current) return;

      // Chỉ cập nhật những thông báo API đã xử lý thành công
      setNotifications((previous) =>
        previous.map((item) =>
          successIds.includes(item.id) ? { ...item, isRead: true } : item,
        ),
      );

      if (failedIds.length > 0) {
        message.error(
          successIds.length > 0
            ? `Không thể đánh dấu ${failedIds.length} thông báo`
            : "Không thể đánh dấu thông báo đã đọc",
        );
      }
    } finally {
      markingRef.current = false;

      if (mountedRef.current) {
        setMarkingRead(false);

        // Đồng bộ lại trạng thái thật từ Backend
        await fetchNotifications();
      }
    }
  };

  // Đánh dấu tất cả thông báo trong tab hiện tại
  const handleMarkAllAsRead = async () => {
    const unreadIds = filteredNotifications
      .filter((item) => !item.isRead)
      .map((item) => item.id);

    await markNotificationsAsRead(unreadIds);
  };

  // Đánh dấu khi nhấn vào một thông báo
  const handleNotificationClick = async (id: string) => {
    const notification = notifications.find((item) => item.id === id);

    if (!notification || notification.isRead) {
      return;
    }

    await markNotificationsAsRead([id]);
  };

  const handleViewMore = () => {
    setVisibleCount((previous) => previous + INITIAL_VISIBLE_COUNT);
  };

  const hasUnreadInActiveTab = filteredNotifications.some(
    (item) => !item.isRead,
  );

  const notificationContent = (
    <div className="notification-popup">
      {/* Header */}
      <div className="notification-popup-header">
        <h3>Thông báo</h3>

        <button
          type="button"
          className="notification-mark-read"
          disabled={loading || markingRead || !hasUnreadInActiveTab}
          onClick={handleMarkAllAsRead}>
          {markingRead ? "Đang xử lý..." : "Đánh dấu đã đọc"}
        </button>
      </div>

      {/* Tabs */}
      <div
        className="notification-tabs"
        role="tablist"
        aria-label="Loại thông báo">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "organization"}
          className={`notification-tab ${
            activeTab === "organization" ? "active" : ""
          }`}
          onClick={() => handleTabChange("organization")}>
          Thông báo tổ chức
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "system"}
          className={`notification-tab ${
            activeTab === "system" ? "active" : ""
          }`}
          onClick={() => handleTabChange("system")}>
          Thông báo hệ thống
        </button>
      </div>

      {/* Danh sách thông báo */}
      <div className="notification-list">
        {loading ? (
          <div className="notification-empty">Đang tải thông báo...</div>
        ) : loadFailed && notifications.length === 0 ? (
          <div className="notification-empty">
            <p>Không thể tải thông báo</p>

            <button
              type="button"
              className="notification-view-more"
              onClick={() => void fetchNotifications()}>
              Thử lại
            </button>
          </div>
        ) : visibleNotifications.length === 0 ? (
          <div className="notification-empty">Không có thông báo</div>
        ) : (
          Object.entries(groupedNotifications).map(([date, items]) => (
            <section className="notification-group" key={date}>
              <div className="notification-date">
                <span>{date}</span>

                <div className="notification-date-line" />
              </div>

              <div className="notification-group-items">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`notification-card ${
                      !item.isRead ? "unread" : "read"
                    }`}
                    disabled={markingRead}
                    onClick={() => void handleNotificationClick(item.id)}>
                    <div className="notification-card-heading">
                      <span className="notification-card-title">
                        {item.title}
                      </span>

                      <span className="notification-card-time">
                        {item.time}
                      </span>
                    </div>

                    <div className="notification-card-body">
                      <p>{item.content}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="notification-footer">
        {visibleCount < filteredNotifications.length && (
          <button
            type="button"
            className="notification-view-more"
            onClick={handleViewMore}>
            Xem thêm
          </button>
        )}
      </div>
    </div>
  );

  return (
    <Popover
      content={notificationContent}
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={handleOpenChange}
      arrow={false}
      overlayClassName="app-notification-popover">
      <Button
        type="text"
        className="header-icon-button notification-button"
        aria-label={`Thông báo, ${unreadCount} chưa đọc`}
        aria-expanded={open}>
        <Badge count={unreadCount} size="small" offset={[-2, 2]}>
          <Bell size={24} />
        </Badge>
      </Button>
    </Popover>
  );
}

export default AppNotification;
