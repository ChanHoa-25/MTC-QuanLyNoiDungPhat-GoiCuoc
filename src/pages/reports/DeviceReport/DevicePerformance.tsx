import { useEffect, useMemo, useState } from "react";
import { Alert } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Info } from "lucide-react";

import { deviceApi } from "../../../api/deviceApi";
import { deviceHistoryApi } from "../../../api/deviceHistoryApi";
import type { DevicePlayHistoryItem } from "../../../api/deviceHistoryApi";

import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";

import type { DeviceResponse } from "../../../types/device.types";
import type { Facility } from "../../../types/facility.types";

import DeviceReportDetail from "./DeviceReportDetail";

const UNAVAILABLE = "—";
const PAGE_SIZE = 10;

interface DevicePerformanceProps {
  organizationId: string;
  assignedFacilityId: string | null;
  selectedFacilityId?: string;
  selectedGroupId?: string;
  facilities: Facility[];
  devices?: DeviceResponse[];
  deviceLoadFailed: boolean;
  from?: string;
  to?: string;
  detailId?: string;
  onDetailChange: (id?: string) => void;
}

interface DevicePerformanceRow {
  id: string;
  deviceName: string;
  facilityName: string;
  groupName: string;
  plays: number | null;
}

function DevicePerformance({
  organizationId,
  assignedFacilityId,
  selectedFacilityId,
  selectedGroupId,
  facilities,
  devices,
  deviceLoadFailed,
  from,
  to,
  detailId,
  onDetailChange,
}: DevicePerformanceProps) {
  const [history, setHistory] = useState<
    DevicePlayHistoryItem[] | null | undefined
  >(undefined);

  const [facilityDevices, setFacilityDevices] = useState<
    DeviceResponse[] | null | undefined
  >(undefined);

  const [page, setPage] = useState(1);

  const facilityNames = useMemo(() => {
    return new Map(
      facilities.map(({ id, facilityName }) => [id, facilityName]),
    );
  }, [facilities]);

  const selectedFacilityIsKnown =
    !selectedFacilityId || facilityNames.has(selectedFacilityId);

  const selectedChildUnavailable = Boolean(
    assignedFacilityId &&
    selectedFacilityId &&
    selectedFacilityId !== assignedFacilityId &&
    selectedFacilityIsKnown,
  );

  useEffect(() => {
    let active = true;

    setHistory(undefined);

    const loadHistory = async () => {
      try {
        const data = await deviceHistoryApi.getPlayHistories();

        if (!active) return;

        setHistory(data);
      } catch {
        if (!active) return;

        setHistory(null);
      }
    };

    loadHistory();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!assignedFacilityId) {
      setFacilityDevices(undefined);
      return;
    }

    let active = true;

    setFacilityDevices(undefined);

    const loadFacilityDevices = async () => {
      try {
        const data = await deviceApi.getAll({
          organizationId,
          facilityId: assignedFacilityId,
        });

        if (!active) return;

        setFacilityDevices(data);
      } catch {
        if (!active) return;

        setFacilityDevices(null);
      }
    };

    loadFacilityDevices();

    return () => {
      active = false;
    };
  }, [organizationId, assignedFacilityId]);

  useEffect(() => {
    setPage(1);
  }, [selectedFacilityId, selectedGroupId, from, to]);

  const histories = useMemo(() => {
    const byDevice = new Map<string, DevicePlayHistoryItem[]>();

    if (!history) {
      return byDevice;
    }

    for (const item of history) {
      if (!item.deviceId || !item.startedAt) {
        continue;
      }

      const timestamp = new Date(item.startedAt);

      if (Number.isNaN(timestamp.getTime())) {
        continue;
      }

      const date = timestamp.toISOString().slice(0, 10);

      if (from && date < from) {
        continue;
      }

      if (to && date > to) {
        continue;
      }

      const key = item.deviceId.toLowerCase();

      const entries = byDevice.get(key) ?? [];

      entries.push(item);
      byDevice.set(key, entries);
    }

    return byDevice;
  }, [history, from, to]);

  const detailHistory = useMemo(() => {
    if (!detailId || history === undefined) {
      return null;
    }

    if (history === null) {
      return null;
    }

    return history.filter(
      (item) => item.deviceId?.toLowerCase() === detailId.toLowerCase(),
    );
  }, [detailId, history]);

  const availableDevices = assignedFacilityId ? facilityDevices : devices;

  const isDeviceLoading = availableDevices === undefined && !deviceLoadFailed;

  const isDeviceFailed = assignedFacilityId
    ? facilityDevices === null
    : deviceLoadFailed;

  const rows = useMemo<DevicePerformanceRow[]>(() => {
    if (selectedChildUnavailable || !selectedFacilityIsKnown) {
      return [];
    }

    return (availableDevices ?? []).flatMap(
      (device): DevicePerformanceRow[] => {
        const facilityName = facilityNames.get(device.facilityId);

        if (!facilityName) {
          return [];
        }

        if (assignedFacilityId && device.facilityId !== assignedFacilityId) {
          return [];
        }

        if (selectedFacilityId && device.facilityId !== selectedFacilityId) {
          return [];
        }

        if (selectedGroupId && device.deviceGroupId !== selectedGroupId) {
          return [];
        }

        const recordedPlays =
          history === null || history === undefined
            ? null
            : (histories.get(device.id.toLowerCase())?.length ?? 0);

        return [
          {
            id: device.id,
            deviceName: device.deviceName || device.deviceCode || UNAVAILABLE,
            facilityName,
            groupName: device.deviceGroupName || "Chưa phân nhóm",
            plays: recordedPlays,
          },
        ];
      },
    );
  }, [
    availableDevices,
    facilityNames,
    assignedFacilityId,
    selectedFacilityId,
    selectedGroupId,
    selectedChildUnavailable,
    selectedFacilityIsKnown,
    history,
    histories,
  ]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));

  const currentPage = Math.min(page, totalPages);

  const selectedDetailDevice = detailId
    ? rows.find((item) => item.id === detailId)
    : undefined;

  if (detailId && selectedDetailDevice) {
    return (
      <DeviceReportDetail
        key={selectedDetailDevice.id}
        deviceName={selectedDetailDevice.deviceName}
        facilityName={selectedDetailDevice.facilityName}
        history={detailHistory}
        from={from}
        to={to}
        onBack={() => onDetailChange()}
      />
    );
  }

  const columns: ColumnsType<DevicePerformanceRow> = [
    {
      title: "STT",
      key: "index",
      width: 60,
      align: "center",
      render: (_value, _row, index) =>
        (currentPage - 1) * PAGE_SIZE + index + 1,
    },
    {
      title: "Thiết bị",
      dataIndex: "deviceName",
      key: "deviceName",
    },
    {
      title: "Cơ sở",
      dataIndex: "facilityName",
      key: "facilityName",
    },
    {
      title: "Nhóm thiết bị",
      dataIndex: "groupName",
      key: "groupName",
    },
    {
      title: "Tổng số lần phát",
      dataIndex: "plays",
      key: "plays",
      align: "right",
      render: (value: number | null) =>
        value === null ? UNAVAILABLE : value.toLocaleString("vi-VN"),
    },
    {
      title: "Tổng số media phát",
      key: "media",
      align: "right",
      render: () => (
        <span
          aria-label="API chưa cung cấp số media phát"
          title="Chưa có dữ liệu Media phát theo thiết bị">
          {UNAVAILABLE}
        </span>
      ),
    },
    {
      title: "Chi tiết báo cáo",
      key: "detail",
      align: "center",
      render: (_value, row) => (
        <AppTableActions
          actions={[
            {
              key: "detail",
              icon: <Info size={20} color="#f26d21" />,
              tooltip: `Xem chi tiết ${row.deviceName}`,
              onClick: () => onDetailChange(row.id),
              disabled: history === undefined,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <section className="device-report__performance">
      <h2>Hiệu suất hoạt động của thiết bị</h2>

      {selectedChildUnavailable && (
        <Alert
          type="warning"
          showIcon
          title="Chưa có dữ liệu thiết bị chi tiết cho cơ sở con"
          description={
            "Cơ sở đã chọn nằm trong danh sách cơ sở được phép xem, nhưng API danh sách thiết bị hiện chỉ trả dữ liệu tại cơ sở được gán. Báo cáo tổng hợp vẫn sử dụng API báo cáo riêng."
          }
        />
      )}

      {!selectedFacilityIsKnown && (
        <Alert
          type="warning"
          showIcon
          title="Cơ sở được chọn không thuộc danh sách cơ sở được phép xem"
        />
      )}

      {assignedFacilityId && !selectedFacilityId && (
        <p>
          Danh sách hiệu suất chi tiết hiện chỉ bao gồm thiết bị tại cơ sở được
          gán. Dữ liệu các cơ sở con cần API báo cáo hỗ trợ.
        </p>
      )}

      {(from || to) && (
        <p>Lọc lượt phát theo khoảng ngày đã chọn, tính theo UTC.</p>
      )}

      {history === null && (
        <Alert
          type="warning"
          showIcon
          title="Không thể tải lịch sử phát thiết bị"
          description={
            "API lịch sử phát có thể chưa cho phép tài khoản truy cập hoặc đang gặp lỗi. Không thể xác định số lượt phát, nên các giá trị liên quan được hiển thị bằng dấu —."
          }
        />
      )}

      {isDeviceFailed && (
        <Alert type="error" showIcon title="Không thể tải danh sách thiết bị" />
      )}

      {!isDeviceFailed && (
        <AppTable<DevicePerformanceRow>
          rowKey="id"
          dataSource={rows}
          columns={columns}
          loading={isDeviceLoading || history === undefined}
          scroll={{ x: "max-content" }}
          pagination={{
            pageSize: PAGE_SIZE,
            current: currentPage,
            total: rows.length,
            onChange: setPage,
          }}
          locale={{
            emptyText: selectedChildUnavailable
              ? "Chưa có API cung cấp thiết bị chi tiết thuộc cơ sở con"
              : !selectedFacilityIsKnown
                ? "Cơ sở không thuộc phạm vi được phép xem"
                : "Không có thiết bị trong phạm vi đang xem",
          }}
        />
      )}
    </section>
  );
}

export default DevicePerformance;
