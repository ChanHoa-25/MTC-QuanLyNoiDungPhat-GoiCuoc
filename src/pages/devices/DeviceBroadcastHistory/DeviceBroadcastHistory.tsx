import { useCallback, useEffect, useMemo, useState } from "react";
import type { Key } from "react";
import { message } from "antd";
import type { TableColumnsType } from "antd";

import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { Trash2 } from "lucide-react";

import AppTable from "../../../components/common/AppTable";
import AppSearch from "../../../components/common/AppSearch";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import AppConfirmModal from "../../../components/common/AppConfirmModal";

import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { usePermission } from "../../../contexts/PermissionContext";
import type { AppActionPanelItem } from "../../../components/common/AppActionPanel";
import deviceHistoryApi, {
  type DevicePlayHistoryItem,
} from "../../../api/deviceHistoryApi";

import "./DeviceBroadcastHistory.css";

interface DeviceBroadcastHistoryProps {
  deviceId: string;
}

interface BroadcastHistoryRow {
  id: string;
  deviceId: string;
  title: string;
  isOffline: boolean;
  duration: string;
  startTime: string;
  endTime: string;
}

type DateRange = [Dayjs | null, Dayjs | null];

const PAGE_SIZE = 10;

function formatDuration(start: string, end: string): string {
  const seconds = Math.max(0, dayjs(end).diff(dayjs(start), "second"));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) return `${hours} giờ ${minutes} phút`;
  if (minutes > 0) return `${minutes} phút ${remainingSeconds} giây`;
  return `${remainingSeconds} giây`;
}

function mapHistory(item: DevicePlayHistoryItem): BroadcastHistoryRow {
  const isOffline = item.playResult === "Thiết bị offline";
  const endTime = isOffline ? "" : (item.endedAt ?? "");
  const duration = endTime
    ? formatDuration(item.startedAt, endTime)
    : item.playResult === "Đang phát"
      ? "Chưa kết thúc"
      : "—";

  return {
    id: item.id,
    deviceId: item.deviceId,
    title: item.broadcastName || item.broadcastCode,
    isOffline,
    duration,
    startTime: item.startedAt,
    endTime,
  };
}

function DeviceBroadcastHistory({ deviceId }: DeviceBroadcastHistoryProps) {
  const { setActions } = useActionPanel();
  const { hasPermission } = usePermission();
  const canManageDevices = hasPermission("DEVICE_MANAGE");

  const [historyData, setHistoryData] = useState<BroadcastHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    setLoading(true);
    deviceHistoryApi
      .getPlayHistories({ deviceId })
      .then((items) => {
        if (active) setHistoryData(items.map(mapHistory));
      })
      .catch((error: unknown) => {
        if (!active) return;

        setHistoryData([]);
        message.error(
          error instanceof Error
            ? error.message
            : "Không thể tải lịch sử phát bản tin.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [deviceId]);

  const filteredData = useMemo(() => {
    const search = keyword.trim().toLowerCase();
    const [startDate, endDate] = dateRange;

    return historyData.filter((item) => {
      const matchDevice = item.deviceId === deviceId;
      const matchKeyword = !search || item.title.toLowerCase().includes(search);
      const broadcastStart = dayjs(item.startTime);
      const matchStartDate =
        !startDate || !broadcastStart.isBefore(startDate.startOf("day"));
      const matchEndDate =
        !endDate || !broadcastStart.isAfter(endDate.endOf("day"));

      return matchDevice && matchKeyword && matchStartDate && matchEndDate;
    });
  }, [historyData, deviceId, keyword, dateRange]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const openDeleteModal = useCallback(() => {
    if (selectedRowKeys.length === 0) {
      message.warning("Vui lòng chọn lịch sử phát cần xóa.");
      return;
    }

    setDeleteModalOpen(true);
  }, [selectedRowKeys.length]);

  const handleConfirmDelete = async () => {
    if (deleteLoading || selectedRowKeys.length === 0) return;

    setDeleteLoading(true);
    const deletedIds = new Set<string>();
    let firstError: unknown;

    for (const id of selectedRowKeys.map(String)) {
      try {
        await deviceHistoryApi.deletePlayHistory(id);
        deletedIds.add(id);
      } catch (error) {
        firstError ??= error;
      }
    }

    if (deletedIds.size > 0) {
      setHistoryData((previous) =>
        previous.filter((item) => !deletedIds.has(item.id)),
      );
    }

    setSelectedRowKeys([]);
    setCurrentPage(1);
    setDeleteModalOpen(false);
    setDeleteLoading(false);

    if (firstError) {
      message.error(
        firstError instanceof Error
          ? firstError.message
          : "Một số lịch sử phát chưa thể xóa.",
      );
    } else {
      message.success("Đã xóa lịch sử phát bản tin.");
    }
  };

  const actions = useMemo<AppActionPanelItem[]>(
    () => canManageDevices ? [
      {
        key: "delete-broadcast-history",
        icon: <Trash2 size={24} />,
        tooltip: "Xóa lịch sử phát bản tin",
        danger: true,
        disabled: selectedRowKeys.length === 0 || deleteLoading,
        onClick: openDeleteModal,
      },
    ] : [],
    [canManageDevices, openDeleteModal, selectedRowKeys.length, deleteLoading],
  );

  useEffect(() => {
    setActions(actions);
    return () => setActions([]);
  }, [actions, setActions]);

  const columns = useMemo<TableColumnsType<BroadcastHistoryRow>>(
    () => [
      {
        title: "STT",
        key: "stt",
        width: 70,
        align: "center",
        render: (_, __, index) => (safeCurrentPage - 1) * PAGE_SIZE + index + 1,
      },
      {
        title: "Tên bản tin",
        dataIndex: "title",
        key: "title",
        width: 220,
        ellipsis: true,
      },
      {
        title: "Thời lượng",
        dataIndex: "duration",
        key: "duration",
        width: 180,
      },
      {
        title: "Thời gian bắt đầu phát",
        dataIndex: "startTime",
        key: "startTime",
        width: 240,
        render: (value: string, row) =>
          row.isOffline
            ? "Không phát (mất kết nối)"
            : dayjs(value).format("DD/MM/YYYY HH:mm:ss"),
      },
      {
        title: "Thời gian kết thúc phát",
        dataIndex: "endTime",
        key: "endTime",
        width: 240,
        render: (value: string) =>
          value ? dayjs(value).format("DD/MM/YYYY HH:mm:ss") : "—",
      },
    ],
    [safeCurrentPage],
  );

  return (
    <div className="device-broadcast-history">
      <h2 className="device-broadcast-history__title">
        Lịch sử phát bản tin điện tử trên thiết bị
      </h2>

      <div className="device-broadcast-history__filters">
        <div className="device-broadcast-history__date">
          <label>Thời gian</label>
          <AppDateRangePicker
            value={dateRange}
            onChange={(value) => {
              setDateRange(value ?? [null, null]);
              setCurrentPage(1);
              setSelectedRowKeys([]);
            }}
          />
        </div>

        <div className="device-broadcast-history__search">
          <label>Từ khóa</label>
          <AppSearch
            width="100%"
            placeholder="Tiêu đề bản tin"
            value={keyword}
            onChange={(value) => {
              setKeyword(value);
              setCurrentPage(1);
              setSelectedRowKeys([]);
            }}
          />
        </div>
      </div>

      <div className="device-broadcast-history__table-area">
        <AppTable<BroadcastHistoryRow>
          className="device-broadcast-history__table"
          rowKey="id"
          columns={columns}
          dataSource={filteredData}
          loading={loading}
          tableLayout="fixed"
          scroll={{ x: "max-content" }}
          selectable={canManageDevices}
          showSelectedCount={false}
          rowSelection={{
            selectedRowKeys,
            columnWidth: 60,
            onChange: (keys) => setSelectedRowKeys([...keys]),
          }}
          selectedLabel="bản tin"
          pagination={{
            current: safeCurrentPage,
            pageSize: PAGE_SIZE,
            total: filteredData.length,
            onChange: (page) => setCurrentPage(page),
            showSizeChanger: false,
          }}
        />

        <div className="device-broadcast-history__selection" aria-live="polite">
          {selectedRowKeys.length > 0 && (
            <span>
              {String(selectedRowKeys.length).padStart(2, "0")} bản tin đã được
              chọn
            </span>
          )}
        </div>
      </div>

      <AppConfirmModal
        open={deleteModalOpen}
        type="delete"
        title="Xác nhận xóa lịch sử phát bản tin"
        description={`Bạn có chắc chắn muốn xóa ${selectedRowKeys.length} bản tin đã chọn?`}
        confirmText="Tiếp tục"
        cancelText="Hủy"
        showIcon={false}
        width={500}
        confirmLoading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteModalOpen(false)}
      />
    </div>
  );
}

export default DeviceBroadcastHistory;
