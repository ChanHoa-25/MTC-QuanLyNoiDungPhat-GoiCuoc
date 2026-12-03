import React, { useState, useMemo, useEffect, useCallback } from "react";
import { message } from "antd";
import { Info, Plus, Trash2 } from "lucide-react";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import axios from "axios";

import type { NotificationUpsertRequest } from "../../../api/notificationApi";

import { useActionPanel } from "../../../contexts/ActionPanelContext";

import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import AppSearch from "../../../components/common/AppSearch";
import AppSelect from "../../../components/common/AppSelect";
import AppConfirmModal from "../../../components/common/AppConfirmModal";
import AppStatusTag from "../../../components/common/AppStatusTag";

import type {
  NotificationFormValues,
  NotificationItem,
  ConfirmModalType,
} from "./types/notification.types";

import NotificationForm from "./components/NotificationForm";
import notificationApi from "../../../api/notificationApi";
import organizationApi from "../../../api/organizationApi";

import { mapNotificationResponse } from "./utils/notificationMapper";

import "./NotificationsPage.css";
dayjs.extend(customParseFormat);

const NotificationsPage: React.FC = () => {
  const { setActions } = useActionPanel();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [savingNotification, setSavingNotification] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [deletingNotification, setDeletingNotification] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchKeyword, setSearchKeyword] = useState<string>("");
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(
    null,
  );

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit" | "detail">(
    "create",
  );

  const [confirmType, setConfirmType] = useState<ConfirmModalType>(null);
  const [targetNotif, setTargetNotif] = useState<NotificationItem | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<NotificationItem[]>([]);
  const fetchNotifications = useCallback(async () => {
    setLoading(true);

    try {
      const [notificationResult, organizationResult] = await Promise.allSettled(
        [notificationApi.getAll(), organizationApi.getAll()],
      );

      if (notificationResult.status === "rejected") {
        throw notificationResult.reason;
      }

      const notificationData = notificationResult.value;

      if (!Array.isArray(notificationData)) {
        throw new Error("Dữ liệu thông báo không hợp lệ");
      }

      const organizationMap = new Map<string, string>();

      if (
        organizationResult.status === "fulfilled" &&
        organizationResult.value.success &&
        Array.isArray(organizationResult.value.data)
      ) {
        organizationResult.value.data.forEach((org) => {
          organizationMap.set(org.id, org.organizationName);
        });
      } else {
        message.warning("Không thể tải danh sách tổ chức nhận thông báo");
      }

      const mappedNotifications = notificationData.map((item) =>
        mapNotificationResponse(item, organizationMap),
      );

      setNotifications(mappedNotifications);
    } catch (error) {
      console.error("Lỗi tải danh sách thông báo:", error);

      message.error("Không thể tải danh sách thông báo");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const filteredNotifs = useMemo(() => {
    return notifications.filter((item) => {
      const matchSearch =
        item.title.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        item.content.toLowerCase().includes(searchKeyword.toLowerCase());

      const matchStatus =
        statusFilter === "ALL" || item.status === statusFilter;

      return matchSearch && matchStatus;
    });
  }, [notifications, searchKeyword, statusFilter]);

  const handleConfirmAction = async () => {
    if (deletingNotification) return;

    if (confirmType !== "DELETE_NOTIF" || deleteTargets.length === 0) {
      return;
    }

    setDeletingNotification(true);

    const deletedIds: string[] = [];

    const failedNotifications: {
      title: string;
      reason: string;
    }[] = [];

    try {
      for (const notification of deleteTargets) {
        try {
          await notificationApi.delete(notification.id);

          deletedIds.push(notification.id);
        } catch (error) {
          console.error(`Lỗi xóa thông báo ${notification.id}:`, error);

          let reason = "Không thể xóa thông báo";

          if (axios.isAxiosError(error)) {
            const responseData = error.response?.data;

            if (error.response?.status === 404) {
              reason = "Thông báo không tồn tại hoặc đã bị xóa";
            } else if (typeof responseData === "string") {
              reason = responseData;
            } else if (typeof responseData?.message === "string") {
              reason = responseData.message;
            } else if (typeof responseData?.title === "string") {
              reason = responseData.title;
            }
          }

          failedNotifications.push({
            title: notification.title,
            reason,
          });
        }
      }

      // Bỏ chọn các thông báo đã xóa thành công
      setSelectedRowKeys((previous) =>
        previous.filter((key) => !deletedIds.includes(String(key))),
      );

      // Xóa thành công toàn bộ
      if (deletedIds.length > 0 && failedNotifications.length === 0) {
        message.success(
          deletedIds.length === 1
            ? "Xóa thông báo thành công"
            : `Xóa thành công ${deletedIds.length} thông báo`,
        );
      }

      // Một phần thành công, một phần thất bại
      else if (deletedIds.length > 0 && failedNotifications.length > 0) {
        message.warning(
          `Đã xóa ${deletedIds.length} thông báo. ` +
            `${failedNotifications.length} thông báo xóa thất bại.`,
        );
      }

      // Không xóa được thông báo nào
      else if (failedNotifications.length > 0) {
        message.error(
          failedNotifications.length === 1
            ? failedNotifications[0].reason
            : `Không thể xóa ${failedNotifications.length} thông báo`,
        );
      }

      if (failedNotifications.length > 0) {
        console.error("Danh sách thông báo xóa thất bại:", failedNotifications);
      }

      setConfirmType(null);
      setDeleteTargets([]);

      await fetchNotifications();
    } finally {
      setDeletingNotification(false);
    }
  };

  const openCreateModal = () => {
    if (loadingDetail || savingNotification || deletingNotification) {
      return;
    }

    setSelectedNotif(null);
    setFormMode("create");
    setIsFormModalOpen(true);
  };
  const openEditModal = async (record: NotificationItem) => {
    if (loadingDetail || savingNotification || deletingNotification) {
      return;
    }

    setLoadingDetail(true);

    try {
      const [detailResult, organizationResult] = await Promise.allSettled([
        notificationApi.getById(record.id),
        organizationApi.getAll(),
      ]);

      if (detailResult.status === "rejected") {
        throw detailResult.reason;
      }

      const detail = detailResult.value;

      if (!detail || detail.id !== record.id) {
        throw new Error("Dữ liệu chi tiết thông báo không hợp lệ");
      }

      const organizationMap = new Map<string, string>();

      if (
        organizationResult.status === "fulfilled" &&
        organizationResult.value.success &&
        Array.isArray(organizationResult.value.data)
      ) {
        organizationResult.value.data.forEach((org) => {
          organizationMap.set(org.id, org.organizationName);
        });
      } else {
        message.warning("Không thể tải tên tổ chức nhận thông báo");
      }

      const mappedDetail = mapNotificationResponse(detail, organizationMap);

      setSelectedNotif(mappedDetail);

      setFormMode(detail.isSent ? "detail" : "edit");

      setIsFormModalOpen(true);
    } catch (error) {
      console.error("Lỗi tải chi tiết thông báo:", error);

      if (axios.isAxiosError(error) && error.response?.status === 404) {
        message.error("Thông báo không tồn tại hoặc đã bị xóa");

        await fetchNotifications();
      } else {
        message.error("Không thể tải chi tiết thông báo");
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSubmitNotification = async (values: NotificationFormValues) => {
    if (savingNotification) return;

    if (formMode === "detail") return;

    const isEditing = formMode === "edit";

    if (isEditing && !selectedNotif) {
      message.error("Không tìm thấy thông báo cần chỉnh sửa");
      return;
    }

    if (isEditing && selectedNotif?.status === "sent") {
      message.warning("Thông báo đã gửi không thể chỉnh sửa");
      return;
    }

    const title = values.title.trim();
    const content = values.content.trim();

    const organizationIds = Array.from(
      new Set(values.receivers.map((id) => id.trim()).filter(Boolean)),
    );

    if (!title || title.length > 255) {
      message.error("Tiêu đề thông báo không hợp lệ");
      return;
    }

    if (!content || content.length > 510) {
      message.error("Nội dung thông báo không hợp lệ");
      return;
    }

    if (organizationIds.length === 0) {
      message.error("Vui lòng chọn tổ chức nhận thông báo");
      return;
    }

    if (values.sysNotif === values.emailNotif) {
      message.error("Kênh gửi thông báo không hợp lệ");
      return;
    }

    let scheduledAt: string | null = null;

    if ((values.date && !values.time) || (!values.date && values.time)) {
      message.error("Vui lòng chọn đầy đủ ngày và giờ gửi");
      return;
    }

    if (values.date && values.time) {
      const scheduled = dayjs(
        `${values.date} ${values.time}`,
        "DD/MM/YYYY HH:mm",
        true,
      );

      if (!scheduled.isValid() || !scheduled.isAfter(dayjs())) {
        message.error("Thời gian hẹn gửi phải ở tương lai");
        return;
      }

      scheduledAt = scheduled.toISOString();
    }

    const payload: NotificationUpsertRequest = {
      title,
      content,
      organizationIds,
      deliveryChannel: values.sysNotif ? "InApp" : "Email",
      scheduledAt,
    };

    setSavingNotification(true);

    try {
      // Cập nhật thông báo
      if (isEditing && selectedNotif) {
        const response = await notificationApi.update(
          selectedNotif.id,
          payload,
        );

        if (!response || response.id !== selectedNotif.id) {
          throw new Error("Dữ liệu thông báo sau cập nhật không hợp lệ");
        }

        message.success("Cập nhật thông báo thành công");
      }

      // Tạo thông báo mới
      else {
        const response = await notificationApi.create(payload);

        if (!response?.id) {
          throw new Error("Backend không trả về thông tin thông báo vừa tạo");
        }

        message.success("Thêm thông báo thành công");

        setStatusFilter("ALL");
        setSearchKeyword("");
      }

      setIsFormModalOpen(false);
      setSelectedNotif(null);
      setSelectedRowKeys([]);

      await fetchNotifications();
    } catch (error) {
      console.error(
        isEditing ? "Lỗi cập nhật thông báo:" : "Lỗi thêm thông báo:",
        error,
      );

      const defaultError = isEditing
        ? "Không thể cập nhật thông báo"
        : "Không thể thêm thông báo";

      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const responseData = error.response?.data;

        // Thông báo đã được gửi trong lúc chỉnh sửa
        if (isEditing && status === 409) {
          message.warning("Thông báo đã được gửi và không thể chỉnh sửa");

          if (selectedNotif) {
            try {
              const latest = await notificationApi.getById(selectedNotif.id);

              if (latest?.id === selectedNotif.id) {
                const latestDetail = mapNotificationResponse(
                  latest,
                  new Map(
                    (selectedNotif.organizationIds ?? []).map((id, index) => [
                      id,
                      selectedNotif.receiverList[index] ?? "Không xác định",
                    ]),
                  ),
                );

                setSelectedNotif(latestDetail);

                setFormMode(latest.isSent ? "detail" : "edit");
              }
            } catch (detailError) {
              console.error("Lỗi tải lại chi tiết thông báo:", detailError);

              setIsFormModalOpen(false);
              setSelectedNotif(null);
            }
          }

          await fetchNotifications();
          return;
        }

        // Thông báo không còn tồn tại
        if (isEditing && status === 404) {
          message.error("Thông báo không tồn tại hoặc đã bị xóa");

          setIsFormModalOpen(false);
          setSelectedNotif(null);
          setSelectedRowKeys([]);

          await fetchNotifications();
          return;
        }

        if (typeof responseData === "string") {
          message.error(responseData);
        } else if (typeof responseData?.message === "string") {
          message.error(responseData.message);
        } else if (typeof responseData?.title === "string") {
          message.error(responseData.title);
        } else {
          message.error(defaultError);
        }
      } else {
        message.error(defaultError);
      }
    } finally {
      setSavingNotification(false);
    }
  };

  useEffect(() => {
    setActions([
      {
        key: "add",
        icon: <Plus />,
        tooltip: "Thêm mới",
        onClick: openCreateModal,
      },
      {
        key: "trash",
        icon: <Trash2 />,
        tooltip: "Xóa",
        danger: true,

        onClick: () => {
          if (
            loading ||
            loadingDetail ||
            savingNotification ||
            deletingNotification
          ) {
            return;
          }

          if (selectedRowKeys.length === 0) {
            message.warning("Vui lòng chọn thông báo để xóa");
            return;
          }

          const selectedNotifications = notifications.filter((item) =>
            selectedRowKeys.includes(item.id),
          );

          if (selectedNotifications.length === 0) {
            message.warning("Không tìm thấy thông báo cần xóa");
            return;
          }

          if (selectedNotifications.length !== selectedRowKeys.length) {
            message.warning(
              "Danh sách thông báo đã thay đổi. Vui lòng chọn lại.",
            );

            setSelectedRowKeys([]);
            return;
          }

          setDeleteTargets(selectedNotifications);
          setConfirmType("DELETE_NOTIF");
        },
      },
    ]);

    return () => setActions([]);
  }, [
    setActions,
    notifications,
    selectedRowKeys,
    loading,
    loadingDetail,
    savingNotification,
    deletingNotification,
  ]);

  const columns = [
    {
      title: "Tiêu đề",
      dataIndex: "title",
      key: "title",
      width: 220,
      ellipsis: true,
    },
    {
      title: "Nội dung",
      dataIndex: "content",
      key: "content",
      width: 250,
      ellipsis: true,
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (status: string, record: NotificationItem) => (
        <AppStatusTag
          type="status"
          variant={status === "sent" ? "green" : "orange"}
          label={record.statusLabel}
        />
      ),
    },
    {
      title: "Tổ chức nhận thông báo",
      dataIndex: "receivers",
      key: "receivers",
      width: 200,
      ellipsis: true,
    },
    {
      title: "Thời gian gửi",
      dataIndex: "sendTime",
      key: "sendTime",
      width: 140,
    },
    {
      title: "Thời gian tạo",
      dataIndex: "createTime",
      key: "createTime",
      width: 140,
    },
    {
      title: "Người tạo",
      dataIndex: "creator",
      key: "creator",
      width: 140,
    },
    {
      title: "Chi tiết",
      key: "actions",
      width: 80,
      align: "center" as const,
      render: (_: unknown, record: NotificationItem) => (
        <AppTableActions
          actions={[
            {
              key: "detail",
              icon: <Info />,
              tooltip: "Xem chi tiết",
              onClick: () => openEditModal(record),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="notif-page-wrapper">
      <div className="notif-main-card">
        <h2 className="notif-header-title">Danh sách thông báo</h2>

        <div className="notif-filter-row">
          <div className="notif-filter-status">
            <label className="notif-filter-label">Trạng thái</label>

            <AppSelect
              width="100%"
              value={statusFilter}
              onChange={(value) => setStatusFilter((value as string) ?? "ALL")}
              options={[
                { label: "Tất cả", value: "ALL" },
                { label: "Đã gửi", value: "sent" },
                { label: "Chưa gửi", value: "unsent" },
              ]}
            />
          </div>

          <div className="notif-filter-search">
            <label className="notif-filter-label">Từ khóa</label>

            <AppSearch
              width="100%"
              placeholder="Nhập từ khóa"
              value={searchKeyword}
              onChange={(value) => setSearchKeyword(value)}
            />
          </div>
        </div>

        <div className="notif-table-wrapper">
          <AppTable
            loading={loading || loadingDetail || deletingNotification}
            columns={columns}
            dataSource={filteredNotifs}
            rowKey="id"
            selectable
            rowSelection={{
              selectedRowKeys,
              onChange: (keys) => setSelectedRowKeys([...keys]),
            }}
            pagination={{ pageSize: 10 }}
            scroll={{ x: "max-content" }}
          />
        </div>
      </div>

      <NotificationForm
        open={isFormModalOpen}
        mode={formMode}
        initialData={formMode !== "create" ? selectedNotif : null}
        loading={savingNotification}
        onClose={() => {
          if (!savingNotification) {
            setIsFormModalOpen(false);
            setSelectedNotif(null);
          }
        }}
        onSubmit={handleSubmitNotification}
      />

      {confirmType === "DELETE_NOTIF" && (
        <AppConfirmModal
          open={true}
          type="delete"
          title="Xác nhận xóa thông báo"
          description={
            deleteTargets.length === 1
              ? "Thông báo này sẽ bị xóa và không thể khôi phục."
              : `${deleteTargets.length} thông báo đã chọn sẽ bị xóa và không thể khôi phục.`
          }
          confirmText="Tiếp tục"
          confirmLoading={deletingNotification}
          onConfirm={handleConfirmAction}
          onCancel={() => {
            if (deletingNotification) return;

            setConfirmType(null);
            setDeleteTargets([]);
          }}
        />
      )}
    </div>
  );
};

export default NotificationsPage;
