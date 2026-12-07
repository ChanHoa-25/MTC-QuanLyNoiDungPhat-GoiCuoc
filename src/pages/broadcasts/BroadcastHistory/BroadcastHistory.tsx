import { useEffect, useMemo, useState } from "react";
import type { Key } from "react";
import { Alert, Button } from "antd";
import type { TableColumnsType } from "antd";
import { isAxiosError } from "axios";
import dayjs from "dayjs";

import AppFilter, {
  AppFilterField,
} from "../../../components/common/AppFilter";

import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import type { DateRangeValue } from "../../../components/common/AppDateRangePicker";

import AppSearch from "../../../components/common/AppSearch";
import AppTable from "../../../components/common/AppTable";
import deviceApi from "../../../api/deviceApi";
import { deviceHistoryApi } from "../../../api/deviceHistoryApi";
import type { DevicePlayHistoryItem } from "../../../api/deviceHistoryApi";
import { facilityApi } from "../../../api/facilityApi";

import "./BroadcastHistory.css";

type BroadcastHistoryItem = DevicePlayHistoryItem & { facility?: string };

function formatPlaybackTime(value: string | null | undefined) {
  const timestamp = value ? dayjs(value) : null;
  return timestamp?.isValid() ? timestamp.format("DD/MM/YYYY HH:mm:ss") : "—";
}

const columns: TableColumnsType<BroadcastHistoryItem> = [
  {
    title: "Mã thiết bị",
    dataIndex: "deviceCode",
    key: "deviceCode",
    render: (value: string) => value || "—",
    width: 150,
  },
  {
    title: "Tên thiết bị",
    dataIndex: "deviceName",
    key: "deviceName",
    render: (value: string) => value || "—",
    width: 160,
  },
  {
    title: "Thời gian bắt đầu phát",
    dataIndex: "startedAt",
    key: "startedAt",
    render: formatPlaybackTime,
    width: 200,
  },
  {
    title: "Thời gian kết thúc phát",
    dataIndex: "endedAt",
    key: "endedAt",
    render: formatPlaybackTime,
    width: 200,
  },
  {
    title: "Cơ sở",
    dataIndex: "facility",
    key: "facility",
    render: (value?: string) => value || "—",
    width: 180,
  },
];

function BroadcastHistory({ broadcastId }: { broadcastId: string }) {
  const [dateRange, setDateRange] = useState<DateRangeValue>([null, null]);
  const [keyword, setKeyword] = useState("");
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [historyItems, setHistoryItems] = useState<BroadcastHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [facilityLookupFailed, setFacilityLookupFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(undefined);
    setFacilityLookupFailed(false);
    setSelectedRowKeys([]);
    setCurrentPage(1);

    async function loadHistory() {
      try {
        const response = await deviceHistoryApi.getPlayHistories({ broadcastId });
        if (!active) return;
        if (!Array.isArray(response)) throw new Error("Invalid play history response");

        const items = response.filter((item) => item.broadcastId === broadcastId);
        setHistoryItems(items);
        if (items.length === 0) return;

        try {
          const historyDeviceIds = new Set(items.map((item) => item.deviceId));
          const devices = (await deviceApi.getAll()).filter((device) =>
            historyDeviceIds.has(device.id),
          );
          if (!active) return;

          const facilityByDevice = new Map(devices.map((device) => [device.id, device.facilityId]));
          const organizationIds = Array.from(new Set(devices.map((device) => device.organizationId).filter(Boolean)));
          const facilityResults = await Promise.allSettled(
            organizationIds.map((id) => facilityApi.getByOrganization(id)),
          );
          if (!active) return;

          const facilityNames = new Map<string, string>();
          for (const result of facilityResults) {
            if (result.status === "fulfilled" && result.value.success) {
              for (const facility of result.value.data ?? []) {
                facilityNames.set(facility.id, facility.facilityName);
              }
            }
          }

          const enrichedItems = items.map((item) => ({
            ...item,
            facility: facilityNames.get(facilityByDevice.get(item.deviceId) ?? ""),
          }));
          setHistoryItems(enrichedItems);
          setFacilityLookupFailed(enrichedItems.some((item) => !item.facility));
        } catch {
          if (active) setFacilityLookupFailed(true);
        }
      } catch (error) {
        if (!active) return;
        const status = isAxiosError(error) ? error.response?.status : undefined;
        setHistoryItems([]);
        setLoadError(
          status === 403
            ? "Bạn không có quyền xem lịch sử phát bản tin này."
            : "Không thể tải lịch sử phát bản tin.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadHistory();
    return () => {
      active = false;
    };
  }, [broadcastId, reloadCount]);

  const filteredData = useMemo(() => {
    const searchValue = keyword.trim().toLocaleLowerCase("vi");
    const [fromDate, toDate] = dateRange;

    return historyItems.filter((item) => {
      const matchesKeyword =
        !searchValue ||
        [item.deviceCode, item.deviceName, item.facility].some((value) =>
          value?.toLocaleLowerCase("vi").includes(searchValue),
        );

      if (!fromDate && !toDate) return matchesKeyword;
      const startDate = dayjs(item.startedAt);
      return (
        matchesKeyword &&
        !!item.startedAt &&
        startDate.isValid() &&
        (!fromDate || !startDate.isBefore(fromDate, "day")) &&
        (!toDate || !startDate.isAfter(toDate, "day"))
      );
    });
  }, [historyItems, keyword, dateRange]);

  const handleDateChange = (dates: DateRangeValue) => {
    setDateRange(dates);
    setCurrentPage(1);
    setSelectedRowKeys([]);
  };

  const handleKeywordChange = (value: string) => {
    setKeyword(value);
    setCurrentPage(1);
    setSelectedRowKeys([]);
  };

  return (
    <div className="broadcast-history">
      <h2 className="broadcast-history__title">Lịch sử phát bản tin</h2>

      <AppFilter className="broadcast-history__filters" showActions={false}>
        <AppFilterField width={388} className="broadcast-history__date-field">
          <label className="broadcast-history__label">
            Thời gian bắt đầu phát
          </label>

          <AppDateRangePicker
            width="100%"
            value={dateRange}
            onChange={handleDateChange}
            startPlaceholder="Từ ngày"
            endPlaceholder="Đến ngày"
          />
        </AppFilterField>

        <AppFilterField width={345} className="broadcast-history__search-field">
          <label className="broadcast-history__label">Từ khóa</label>

          <AppSearch
            width="100%"
            value={keyword}
            placeholder="Mã, tên thiết bị hoặc cơ sở"
            onChange={handleKeywordChange}
            onSearch={handleKeywordChange}
            allowClear
          />
        </AppFilterField>
      </AppFilter>

      {loadError && (
        <Alert
          type="error"
          showIcon
          message={loadError}
          action={<Button onClick={() => setReloadCount((count) => count + 1)}>Thử lại</Button>}
        />
      )}
      {facilityLookupFailed && (
        <Alert type="warning" showIcon message="Chưa xác định được cơ sở hiện tại của một số thiết bị." />
      )}

      <div className="broadcast-history__table">
        <AppTable<BroadcastHistoryItem>
          rowKey="id"
          columns={columns}
          dataSource={filteredData}
          loading={loading}
          selectable
          rowSelection={{
            selectedRowKeys,
            onChange: (keys) => setSelectedRowKeys(keys),
          }}
          showSelectedCount
          selectedLabel="bản ghi"
          pagination={{
            current: currentPage,
            pageSize,
            total: filteredData.length,
            showSizeChanger: true,
            pageSizeOptions: ["10", "20", "50"],
            onChange: (page, size) => {
              setCurrentPage(page);
              setPageSize(size);
            },
          }}
          scroll={{ x: 900 }}
          locale={{
            emptyText: loadError
              ? "Chưa tải được dữ liệu"
              : historyItems.length > 0
                ? "Không có bản ghi phù hợp với bộ lọc"
                : "Không có lịch sử phát bản tin",
          }}
        />
      </div>
    </div>
  );
}

export default BroadcastHistory;
