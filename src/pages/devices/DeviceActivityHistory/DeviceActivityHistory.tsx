import { useEffect, useMemo, useState } from "react";
import { message } from "antd";
import type { TableColumnsType } from "antd";

import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

import AppTable from "../../../components/common/AppTable";
import AppSelect from "../../../components/common/AppSelect";
import AppSearch from "../../../components/common/AppSearch";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";

import activityLogApi from "../../../api/activityLogApi";
import type { DeviceActivityLogResponse } from "../../../api/activityLogApi";
import type { DeviceConnectionFilter } from "../types/deviceActivityHistory.types";

import "./DeviceActivityHistory.css";

interface DeviceActivityHistoryProps {
  deviceId: string;
}

interface ActivityRow {
  id: string;
  actionType: string;
  time: string;
  activity: string;
  note: string;
}

type DateRange = [Dayjs | null, Dayjs | null];

const PAGE_SIZE = 10;

const connectionOptions = [
  { label: "Tất cả", value: "all" },
  { label: "Đang kết nối", value: "online" },
  { label: "Mất kết nối", value: "offline" },
];

const activityLabels: Record<string, string> = {
  DeviceCreated: "Thêm thiết bị",
  DeviceUpdated: "Cập nhật thiết bị",
  DeviceDeleted: "Xóa thiết bị",
  DeviceConnected: "Thiết bị kết nối",
  DeviceTransportDisconnected: "Thiết bị mất kết nối",
  HeartbeatTimeout: "Thiết bị mất kết nối do quá thời gian phản hồi",
  SetVolume: "Điều chỉnh âm lượng",
  Reboot: "Khởi động lại thiết bị",
  GenerateActivationCode: "Tạo mã kích hoạt thiết bị",
  StopBroadcast: "Dừng phát bản tin",
  CommandAck: "Thiết bị phản hồi lệnh",
};

function getActionDetail(item: DeviceActivityLogResponse): Record<string, unknown> | null {
  if (!item.actionDetail) return null;

  try {
    const value: unknown = JSON.parse(item.actionDetail);
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function formatDeviceUpdate(detail: Record<string, unknown> | null): string {
  const before = detail?.before;
  const after = detail?.after;
  if (!before || !after || typeof before !== "object" || typeof after !== "object") {
    return "Thông tin thiết bị đã được cập nhật.";
  }

  const oldValue = before as Record<string, unknown>;
  const newValue = after as Record<string, unknown>;
  const labels: Record<string, string> = {
    DeviceCode: "Mã thiết bị",
    DeviceName: "Tên thiết bị",
    ActiveStatus: "Trạng thái hoạt động",
    Volume: "Âm lượng",
  };
  const changes = Object.entries(labels)
    .filter(([key]) => oldValue[key] !== newValue[key])
    .map(([key, label]) => {
      const formatValue = (value: unknown) => {
        if (key === "ActiveStatus") return value ? "Đang hoạt động" : "Ngưng hoạt động";
        if (key === "Volume") return `${String(value)}%`;
        return String(value ?? "—");
      };
      return `${label}: ${formatValue(oldValue[key])} → ${formatValue(newValue[key])}`;
    });

  if (oldValue.FacilityId !== newValue.FacilityId) changes.push("Đã đổi cơ sở quản lý");
  if (oldValue.DeviceVendorId !== newValue.DeviceVendorId) changes.push("Đã đổi nhà cung cấp");

  return changes.length > 0
    ? changes.join("; ")
    : "Thông tin thiết bị đã được cập nhật.";
}

function formatActionNote(item: DeviceActivityLogResponse): string {
  const detail = getActionDetail(item);

  switch (item.actionType) {
    case "DeviceUpdated":
      return formatDeviceUpdate(detail);
    case "DeviceCreated":
    case "DeviceDeleted": {
      const code = detail?.DeviceCode;
      const name = detail?.DeviceName;
      return [code && `Mã: ${String(code)}`, name && `Tên: ${String(name)}`]
        .filter(Boolean)
        .join("; ") || item.result || "Không có ghi chú bổ sung.";
    }
    case "GenerateActivationCode": {
      const expiresAt = detail?.expiresAt;
      return expiresAt
        ? `Mã kích hoạt hết hạn lúc ${dayjs(String(expiresAt)).format("DD/MM/YYYY HH:mm:ss")}.`
        : "Đã tạo mã kích hoạt thiết bị.";
    }
    case "SetVolume": {
      const volume = detail?.volume;
      const delivery = detail?.sentRealtime === true
        ? "đã gửi tới thiết bị"
        : "chờ thiết bị kết nối để gửi";
      return volume == null
        ? `Lệnh điều chỉnh âm lượng ${delivery}.`
        : `Âm lượng ${String(volume)}% — ${delivery}.`;
    }
    case "Reboot":
      return detail?.sentRealtime === true
        ? "Đã gửi lệnh khởi động lại tới thiết bị."
        : "Lệnh khởi động lại đang chờ thiết bị kết nối.";
    case "CommandAck":
      return "Thiết bị đã phản hồi lệnh.";
    case "DeviceConnected":
      return "Thiết bị đã kết nối với hệ thống.";
    case "DeviceTransportDisconnected":
      return item.errorMessage || "Thiết bị đã ngắt kết nối.";
    case "HeartbeatTimeout":
      return "Thiết bị không phản hồi trong thời gian quy định.";
    default:
      return item.errorMessage || item.result || "Không có ghi chú bổ sung.";
  }
}

function mapActivityLog(item: DeviceActivityLogResponse): ActivityRow {
  return {
    id: item.id,
    actionType: item.actionType,
    time: item.createdAt,
    activity: activityLabels[item.actionType] ?? item.actionType,
    note: formatActionNote(item),
  };
}

function matchesConnection(
  actionType: string,
  connection: DeviceConnectionFilter,
): boolean {
  if (connection === "all") return true;

  const type = actionType.toLowerCase();
  const offline = type.includes("disconnect") || type.includes("timeout");
  const online = type.includes("connected") && !type.includes("disconnect");

  return connection === "online" ? online : offline;
}

function DeviceActivityHistory({ deviceId }: DeviceActivityHistoryProps) {
  const [logs, setLogs] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<DeviceConnectionFilter>("all");
  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [keyword, setKeyword] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    let active = true;

    setLoading(true);

    activityLogApi
      .getLogs({ deviceId })
      .then((items) => {
        if (active) setLogs(items.map(mapActivityLog));
      })
      .catch((error: unknown) => {
        if (!active) return;

        message.error(
          error instanceof Error
            ? error.message
            : "Không thể tải lịch sử hoạt động thiết bị.",
        );
        setLogs([]);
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

    return logs.filter((item) => {
      const matchConnection = matchesConnection(item.actionType, connection);
      const matchKeyword =
        !search ||
        item.activity.toLowerCase().includes(search) ||
        item.note.toLowerCase().includes(search);

      const activityTime = dayjs(item.time);
      const matchStartDate =
        !startDate || !activityTime.isBefore(startDate.startOf("day"));
      const matchEndDate =
        !endDate || !activityTime.isAfter(endDate.endOf("day"));

      return (
        matchConnection &&
        matchKeyword &&
        matchStartDate &&
        matchEndDate
      );
    });
  }, [logs, connection, keyword, dateRange]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const columns: TableColumnsType<ActivityRow> = [
    {
      title: "STT",
      key: "stt",
      width: 80,
      align: "center",
      render: (_, __, index) => (safeCurrentPage - 1) * PAGE_SIZE + index + 1,
    },
    {
      title: "Thời gian",
      dataIndex: "time",
      key: "time",
      width: 230,
      render: (value: string) => dayjs(value).format("DD/MM/YYYY HH:mm:ss"),
    },
    {
      title: "Hoạt động",
      dataIndex: "activity",
      key: "activity",
      width: 280,
    },
    {
      title: "Ghi chú",
      dataIndex: "note",
      key: "note",
      width: 480,
      ellipsis: true,
    },
  ];

  return (
    <div className="device-activity-history">
      <h2 className="device-activity-history__title">
        Lịch sử hoạt động của thiết bị
      </h2>

      <div className="device-activity-history__filters">
        <div className="device-activity-history__connection">
          <label>Trạng thái kết nối</label>
          <AppSelect
            width="100%"
            value={connection}
            options={connectionOptions}
            onChange={(value) => {
              setConnection(value as DeviceConnectionFilter);
              setCurrentPage(1);
            }}
          />
        </div>

        <div className="device-activity-history__date">
          <label>Thời gian</label>
          <AppDateRangePicker
            value={dateRange}
            onChange={(value) => {
              setDateRange(value ?? [null, null]);
              setCurrentPage(1);
            }}
          />
        </div>

        <div className="device-activity-history__search">
          <label>Từ khóa</label>
          <AppSearch
            width="100%"
            placeholder="Tìm kiếm hoạt động hoặc ghi chú"
            value={keyword}
            onChange={(value) => {
              setKeyword(value);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      <AppTable<ActivityRow>
        className="device-activity-history__table"
        rowKey="id"
        columns={columns}
        dataSource={filteredData}
        loading={loading}
        scroll={{ x: "max-content" }}
        tableLayout="fixed"
        pagination={{
          current: safeCurrentPage,
          pageSize: PAGE_SIZE,
          total: filteredData.length,
          showSizeChanger: false,
          onChange: (page) => setCurrentPage(page),
        }}
      />
    </div>
  );
}

export default DeviceActivityHistory;
