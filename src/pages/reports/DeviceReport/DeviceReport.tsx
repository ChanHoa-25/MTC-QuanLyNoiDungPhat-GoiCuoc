import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Empty,
  Segmented,
  Select,
  Spin,
  TreeSelect,
  message,
} from "antd";
import dayjs from "dayjs";
import { FileInput } from "lucide-react";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { reportApi } from "../../../api/reportApi";
import { deviceApi } from "../../../api/deviceApi";
import type { DeviceResponse } from "../../../types/device.types";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import type { DateRangeValue } from "../../../components/common/AppDateRangePicker";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import { exportToCsv } from "../../../utils/exportCsv";
import ReportBarChart from "../../system-user/reports/components/ReportBarChart/ReportBarChart";
import type { ReportBarData } from "../../system-user/reports/components/ReportBarChart/ReportBarChart";
import type {
  DeviceFacilityReportItem,
  DeviceOverviewReport,
  DeviceReportStatistics,
} from "../types/deviceReport.types";
import DevicePerformance from "./DevicePerformance";

import "./DeviceReport.css";

const OS_NAMES: Record<string, string> = {
  android: "Android",
  linux: "Linux",
  windows: "Windows",
  window: "Windows",
};

const OS_COLORS: Record<string, string> = {
  Android: "#2869d0",
  Linux: "#f04747",
  Windows: "#a0a0a0",
  "Chưa xác định": "#595959",
};

const DEVICE_COUNT_SERIES = [
  {
    dataKey: "count",
    name: "Số thiết bị",
    color: "#9cc3ff",
  },
];

interface DeviceReportLoad {
  scopeKey: string;
  data: DeviceOverviewReport | null;
}

interface DeviceResult {
  scopeKey: string;
  data: DeviceResponse[] | null;
}

interface StatisticsResult {
  key: string;
  data: DeviceReportStatistics | null;
}

function getOsName(os: string | null) {
  const value = os?.trim() || "Chưa xác định";
  return OS_NAMES[value.toLowerCase()] ?? value;
}

function DeviceReport() {
  const { user } = useAuth();
  const { setActions } = useActionPanel();

  const organizationId = user?.organizationId;
  const assignedFacilityId = user?.facilityId ?? null;
  const scopeKey = `${organizationId ?? ""}:${assignedFacilityId ?? ""}`;

  const scrollRef = useRef<HTMLElement>(null);

  const [result, setResult] = useState<DeviceReportLoad | null>(null);

  const [deviceResult, setDeviceResult] = useState<DeviceResult | null>(null);

  const [statisticsResult, setStatisticsResult] =
    useState<StatisticsResult | null>(null);

  const [detail, setDetail] = useState<{
    scopeKey: string;
    id: string;
  }>();

  const [selection, setSelection] = useState<{
    scopeKey: string;
    facilityId: string;
  } | null>(null);

  const [group, setGroup] = useState<{
    scopeKey: string;
    id: string;
  }>();

  const [dateRange, setDateRange] = useState<DateRangeValue>([null, null]);

  const [period, setPeriod] = useState<"day" | "month">("month");

  const detailId = detail?.scopeKey === scopeKey ? detail.id : undefined;

  const selectedFacilityId =
    selection?.scopeKey === scopeKey ? selection.facilityId : undefined;

  const selectedGroupId = group?.scopeKey === scopeKey ? group.id : undefined;

  const from = dateRange[0]?.format("YYYY-MM-DD");

  const to = dateRange[1]?.format("YYYY-MM-DD");

  const invalidDateRange = Boolean(
    dateRange[0] && dateRange[1] && dateRange[0].isAfter(dateRange[1], "day"),
  );

  useEffect(() => {
    if (!organizationId) {
      return;
    }

    let active = true;

    reportApi
      .getDeviceOverview(organizationId, assignedFacilityId)
      .then((data) => {
        if (!active) return;

        setResult({
          scopeKey,
          data,
        });
      })
      .catch(() => {
        if (!active) return;

        setResult({
          scopeKey,
          data: null,
        });
      });

    return () => {
      active = false;
    };
  }, [organizationId, assignedFacilityId, scopeKey]);

  const currentResult = result?.scopeKey === scopeKey ? result : null;

  const report = currentResult?.data;

  const loading = Boolean(organizationId) && !currentResult;

  const loadFailed = !organizationId || Boolean(currentResult && !report);

  useEffect(() => {
    if (!report || !organizationId || assignedFacilityId) {
      return;
    }

    let active = true;

    deviceApi
      .getAll({ organizationId })
      .then((data) => {
        if (!active) return;

        const permittedIds = new Set(report.facilities.map((item) => item.id));

        setDeviceResult({
          scopeKey,
          data: data.filter(
            (device) =>
              device.organizationId === organizationId &&
              permittedIds.has(device.facilityId),
          ),
        });
      })
      .catch(() => {
        if (!active) return;

        setDeviceResult({
          scopeKey,
          data: null,
        });
      });

    return () => {
      active = false;
    };
  }, [report, organizationId, assignedFacilityId, scopeKey]);

  const currentDeviceResult =
    deviceResult?.scopeKey === scopeKey ? deviceResult : null;

  const hasDeviceDetails =
    !assignedFacilityId && Array.isArray(currentDeviceResult?.data);

  const detailedLoading =
    loading || Boolean(report && !assignedFacilityId && !currentDeviceResult);

  const facilityNames = useMemo(() => {
    return new Map(
      (report?.facilities ?? []).map(({ id, facilityName }) => [
        id,
        facilityName,
      ]),
    );
  }, [report]);

  const {
    groupOptions,
    facilityBars,
    groupBars,
    series,
    groupedStats,
    counts,
  } = useMemo(() => {
    const groupOptionsMap = new Map<string, string>();

    const facilityBarsMap = new Map<string, ReportBarData>();

    const groupBarsMap = new Map<string | null, ReportBarData>();

    const osKeys = new Map<string, string>();

    const counts = new Map<string, number>();

    const created = new Map<string, number>();

    const osTotals = new Map<string, number>();

    if (!hasDeviceDetails) {
      return {
        groupOptions: [] as {
          value: string;
          label: string;
        }[],
        facilityBars: [] as ReportBarData[],
        groupBars: [] as ReportBarData[],
        series: [] as {
          name: string;
          dataKey: string;
          color: string;
          stackId: string;
        }[],
        groupedStats: undefined,
        counts,
      };
    }

    const devices = currentDeviceResult?.data ?? [];

    for (const device of devices) {
      const facilityName = facilityNames.get(device.facilityId);

      if (!facilityName) {
        continue;
      }

      if (selectedFacilityId && device.facilityId !== selectedFacilityId) {
        continue;
      }

      const groupName =
        device.deviceGroupName?.trim() ||
        (device.deviceGroupId ? "Nhóm chưa có tên" : "Chưa gán nhóm");

      if (device.deviceGroupId) {
        groupOptionsMap.set(device.deviceGroupId, groupName);
      }

      if (selectedGroupId && device.deviceGroupId !== selectedGroupId) {
        continue;
      }

      const os = getOsName(device.osType);

      const osKey = osKeys.get(os) ?? `os${osKeys.size}`;

      osKeys.set(os, osKey);

      const facilityRow = facilityBarsMap.get(device.facilityId) ?? {
        name: facilityName,
      };

      const groupRow = groupBarsMap.get(device.deviceGroupId) ?? {
        name: groupName,
      };

      for (const row of [facilityRow, groupRow]) {
        row[osKey] = Number(row[osKey] ?? 0) + 1;
      }

      facilityBarsMap.set(device.facilityId, facilityRow);

      groupBarsMap.set(device.deviceGroupId, groupRow);

      counts.set(device.facilityId, (counts.get(device.facilityId) ?? 0) + 1);

      osTotals.set(os, (osTotals.get(os) ?? 0) + 1);

      const timestamp = new Date(device.createdAt);

      if (Number.isNaN(timestamp.getTime())) {
        continue;
      }

      const date = timestamp.toISOString().slice(0, 10);

      if ((!from || date >= from) && (!to || date <= to)) {
        created.set(date, (created.get(date) ?? 0) + 1);
      }
    }

    const groupOptions = Array.from(groupOptionsMap, ([value, label]) => ({
      value,
      label,
    })).sort((a, b) => a.label.localeCompare(b.label, "vi"));

    const series = Array.from(osKeys, ([name, dataKey]) => ({
      name,
      dataKey,
      color: OS_COLORS[name] ?? "#a855c2",
      stackId: "os",
    }));

    const groupedStats = selectedGroupId
      ? {
          operatingSystems: Array.from(osTotals, ([os, count]) => ({
            os,
            count,
          })),
          created: Array.from(created, ([date, count]) => ({
            date,
            count,
          })),
        }
      : undefined;

    return {
      groupOptions,
      facilityBars: Array.from(facilityBarsMap.values()),
      groupBars: Array.from(groupBarsMap.values()),
      series,
      groupedStats,
      counts,
    };
  }, [
    hasDeviceDetails,
    currentDeviceResult,
    facilityNames,
    selectedFacilityId,
    selectedGroupId,
    from,
    to,
  ]);

  useEffect(() => {
    if (!selectedGroupId) {
      return;
    }

    const exists = groupOptions.some((item) => item.value === selectedGroupId);

    if (!exists && !detailedLoading) {
      setGroup(undefined);
    }
  }, [selectedGroupId, groupOptions, detailedLoading]);

  const needsStatisticsRequest =
    Boolean(selectedFacilityId || from || to) && !invalidDateRange;

  const statisticsKey = JSON.stringify([
    scopeKey,
    selectedFacilityId,
    from,
    to,
  ]);

  useEffect(() => {
    if (!report || !needsStatisticsRequest || invalidDateRange) {
      return;
    }

    let active = true;

    reportApi
      .getDeviceStatistics({
        facilityId: selectedFacilityId,
        from,
        to,
      })
      .then((data) => {
        if (!active) return;

        setStatisticsResult({
          key: statisticsKey,
          data,
        });
      })
      .catch(() => {
        if (!active) return;

        setStatisticsResult({
          key: statisticsKey,
          data: null,
        });
      });

    return () => {
      active = false;
    };
  }, [
    report,
    needsStatisticsRequest,
    invalidDateRange,
    selectedFacilityId,
    from,
    to,
    statisticsKey,
  ]);

  const selectedStatistics =
    needsStatisticsRequest && statisticsResult?.key === statisticsKey
      ? statisticsResult
      : null;

  const statistics =
    groupedStats ??
    (needsStatisticsRequest ? selectedStatistics?.data : report);

  const statisticsLoading =
    !groupedStats &&
    (loading ||
      Boolean(report && needsStatisticsRequest && !selectedStatistics));

  const statisticsFailed =
    !groupedStats && Boolean(selectedStatistics && !selectedStatistics.data);

  const osData = useMemo(() => {
    const totals = new Map<string, number>();

    for (const { os, count } of statistics?.operatingSystems ?? []) {
      const label = getOsName(os);

      totals.set(label, (totals.get(label) ?? 0) + count);
    }

    return Array.from(totals, ([name, value]) => ({
      name,
      value,
      color: OS_COLORS[name] ?? "#a855c2",
    })).filter((item) => item.value > 0);
  }, [statistics]);

  const createdData = useMemo(() => {
    const created = new Map<string, number>();

    const format = period === "month" ? "YYYY-MM" : "YYYY-MM-DD";

    for (const { date, count } of statistics?.created ?? []) {
      const key = date.slice(0, period === "month" ? 7 : 10);

      created.set(key, (created.get(key) ?? 0) + count);
    }

    const keys = Array.from(created.keys()).sort();

    if (keys.length === 0) {
      return [];
    }

    const first = dayjs(keys[0]);
    const last = dayjs(keys[keys.length - 1]);

    if (!first.isValid() || !last.isValid()) {
      return [];
    }

    const points: {
      name: string;
      count: number;
    }[] = [];

    for (
      let date = first;
      !date.isAfter(last, period);
      date = date.add(1, period)
    ) {
      points.push({
        name: date.format(period === "month" ? "MM/YYYY" : "DD/MM/YYYY"),
        count: created.get(date.format(format)) ?? 0,
      });
    }

    return points;
  }, [statistics, period]);

  const { treeData, items } = useMemo(() => {
    const facilities = report?.facilities ?? [];

    const facilityIds = new Set(facilities.map((facility) => facility.id));

    const countsByFacility = new Map(
      (report?.byFacility ?? []).map(({ facilityId, count }) => [
        facilityId,
        count,
      ]),
    );

    const treeData = facilities.map((facility) => ({
      id: facility.id,
      pId:
        facility.parentId && facilityIds.has(facility.parentId)
          ? facility.parentId
          : null,
      title: facility.facilityName,
      value: facility.id,
    }));

    const items: DeviceFacilityReportItem[] = facilities.map((facility) => ({
      id: facility.id,
      facilityCode: facility.facilityCode,
      facilityName: facility.facilityName,
      deviceCount: countsByFacility.get(facility.id) ?? 0,
    }));

    return {
      treeData,
      items,
    };
  }, [report]);

  const visibleItems = useMemo(() => {
    return items
      .filter(({ id }) => !selectedFacilityId || id === selectedFacilityId)
      .map((item) => {
        if (selectedGroupId && hasDeviceDetails) {
          return {
            ...item,
            deviceCount: counts.get(item.id) ?? 0,
          };
        }

        return item;
      });
  }, [items, selectedFacilityId, selectedGroupId, hasDeviceDetails, counts]);

  const chartData = useMemo(() => {
    return visibleItems.map((item) => ({
      name: item.facilityName,
      count: item.deviceCount,
    }));
  }, [visibleItems]);

  const total = visibleItems.reduce((sum, item) => sum + item.deviceCount, 0);

  const handleExport = useCallback(() => {
    if (
      loading ||
      loadFailed ||
      invalidDateRange ||
      visibleItems.length === 0
    ) {
      return;
    }

    const rows: (string | number)[][] = visibleItems.map((item, index) => [
      index + 1,
      item.facilityCode,
      item.facilityName,
      item.deviceCount,
    ]);

    rows.push(["", "", "Tổng cộng", total]);

    exportToCsv(
      `Bao_cao_thiet_bi_${dayjs().format("YYYYMMDD_HHmmss")}.csv`,
      ["STT", "Mã cơ sở", "Tên cơ sở", "Số lượng thiết bị"],
      rows,
    );

    message.success("Xuất báo cáo thiết bị thành công.");
  }, [loading, loadFailed, invalidDateRange, visibleItems, total]);

  useEffect(() => {
    if (detailId) {
      return;
    }

    setActions([
      {
        key: "export",
        icon: <FileInput size={24} color="#f26d21" />,
        tooltip: "Xuất báo cáo",
        disabled:
          loading ||
          loadFailed ||
          invalidDateRange ||
          visibleItems.length === 0,
        onClick: handleExport,
      },
    ]);

    return () => {
      setActions([]);
    };
  }, [
    setActions,
    handleExport,
    loading,
    loadFailed,
    invalidDateRange,
    visibleItems.length,
    detailId,
  ]);

  return (
    <section
      ref={scrollRef}
      className="device-report"
      aria-label="Báo cáo thiết bị">
      {!detailId && (
        <div className="device-report__filters">
          <div className="device-report__filter device-report__dates">
            <label id="device-report-dates">Khoảng ngày báo cáo (UTC)</label>

            <div role="group" aria-labelledby="device-report-dates">
              <AppDateRangePicker
                width="100%"
                value={dateRange}
                onChange={setDateRange}
                disabled={loadFailed}
              />
            </div>
          </div>

          <div className="device-report__filter">
            <label htmlFor="device-report-facility">Cơ sở</label>

            <TreeSelect<string>
              id="device-report-facility"
              placeholder="Tất cả"
              treeData={treeData}
              treeDataSimpleMode
              showSearch={{
                treeNodeFilterProp: "title",
              }}
              allowClear
              value={selectedFacilityId}
              loading={loading}
              disabled={loading || loadFailed || treeData.length === 0}
              onChange={(facilityId) => {
                setSelection(
                  facilityId
                    ? {
                        scopeKey,
                        facilityId,
                      }
                    : null,
                );

                setGroup(undefined);
              }}
            />
          </div>

          <div className="device-report__filter">
            <label htmlFor="device-report-group">Nhóm thiết bị</label>

            <Select<string>
              id="device-report-group"
              placeholder={
                assignedFacilityId ? "Chưa hỗ trợ theo nhánh" : "Tất cả"
              }
              options={groupOptions}
              allowClear
              value={selectedGroupId}
              loading={detailedLoading}
              disabled={
                Boolean(assignedFacilityId) ||
                detailedLoading ||
                !hasDeviceDetails ||
                groupOptions.length === 0
              }
              onChange={(id) =>
                setGroup(
                  id
                    ? {
                        scopeKey,
                        id,
                      }
                    : undefined,
                )
              }
            />
          </div>
        </div>
      )}

      {!detailId && invalidDateRange && (
        <Alert
          type="error"
          showIcon
          title="Ngày kết thúc phải bằng hoặc sau ngày bắt đầu"
        />
      )}

      {!detailId &&
        currentDeviceResult?.data === null &&
        !assignedFacilityId && (
          <Alert
            type="warning"
            showIcon
            title="Không tải được danh sách thiết bị chi tiết"
            description="Các thống kê tổng hợp vẫn được lấy từ API báo cáo. Bộ lọc nhóm thiết bị tạm không khả dụng."
          />
        )}

      {loadFailed ? (
        <Alert
          type="error"
          showIcon
          title={
            organizationId
              ? "Không thể tải báo cáo thiết bị."
              : "Tài khoản chưa được gán tổ chức."
          }
        />
      ) : !detailId && !invalidDateRange ? (
        <>
          <div className="device-report__overview device-report__overview--top">
            <section className="device-report__chart">
              <h2>Tỷ lệ thiết bị theo hệ điều hành</h2>

              <div className="device-report__plot">
                {statisticsLoading ? (
                  <Spin />
                ) : statisticsFailed ? (
                  <Empty description="Không thể tải tỷ lệ hệ điều hành" />
                ) : osData.length === 0 ? (
                  <Empty description="Chưa có dữ liệu hệ điều hành" />
                ) : (
                  <div className="device-report__pie-layout">
                    <div className="device-report__pie">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={osData}
                            dataKey="value"
                            nameKey="name"
                            outerRadius="83%">
                            {osData.map((item) => (
                              <Cell key={item.name} fill={item.color} />
                            ))}
                          </Pie>

                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <ul className="device-report__legend">
                      {osData.map((item) => (
                        <li key={item.name}>
                          <span
                            style={{
                              background: item.color,
                            }}
                            aria-hidden="true"
                          />
                          {item.name} ({item.value.toLocaleString("vi-VN")})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            <section className="device-report__chart">
              <div className="device-report__chart-title">
                <h2>Số lượng thiết bị được tạo theo thời gian</h2>

                <Segmented<"day" | "month">
                  aria-label="Đơn vị thời gian"
                  size="small"
                  value={period}
                  options={[
                    {
                      label: "Ngày",
                      value: "day",
                    },
                    {
                      label: "Tháng",
                      value: "month",
                    },
                  ]}
                  onChange={setPeriod}
                />
              </div>

              <div className="device-report__plot">
                {statisticsLoading ? (
                  <Spin />
                ) : statisticsFailed ? (
                  <Empty description="Không thể tải số thiết bị được tạo" />
                ) : createdData.length === 0 ? (
                  <Empty description="Không có thiết bị được tạo trong phạm vi này" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={createdData}
                      margin={{
                        top: 10,
                        right: 18,
                      }}>
                      <CartesianGrid stroke="#e5e5e5" />

                      <XAxis dataKey="name" minTickGap={16} fontSize={12} />

                      <YAxis allowDecimals={false} width={40} fontSize={12} />

                      <Tooltip />

                      <Line
                        type="linear"
                        dataKey="count"
                        name="Số thiết bị được tạo"
                        stroke="#2669b7"
                        strokeWidth={2}
                        dot={createdData.length < 40}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>

          <div className="device-report__overview device-report__overview--top">
            <section className="device-report__chart">
              <h2>Biểu đồ số thiết bị theo cơ sở</h2>

              <ReportBarChart
                data={
                  selectedGroupId && hasDeviceDetails ? facilityBars : chartData
                }
                series={
                  selectedGroupId && hasDeviceDetails
                    ? series
                    : DEVICE_COUNT_SERIES
                }
                stacked={Boolean(selectedGroupId && hasDeviceDetails)}
                loading={detailedLoading && !report}
                emptyMessage="Không có thiết bị trong phạm vi đang xem"
                height={300}
              />
            </section>

            <section className="device-report__chart">
              <h2>Biểu đồ thiết bị theo nhóm thiết bị</h2>

              {assignedFacilityId ? (
                <Empty description="API chưa cung cấp thống kê nhóm thiết bị cho toàn bộ nhánh cơ sở" />
              ) : (
                <ReportBarChart
                  data={groupBars}
                  series={series}
                  stacked
                  loading={detailedLoading}
                  loadFailed={currentDeviceResult?.data === null}
                  emptyMessage="Không có thiết bị trong phạm vi đang xem"
                  height={300}
                />
              )}
            </section>
          </div>
        </>
      ) : null}

      {report && organizationId && !invalidDateRange && (
        <DevicePerformance
          key={scopeKey}
          organizationId={organizationId}
          assignedFacilityId={assignedFacilityId}
          selectedFacilityId={selectedFacilityId}
          selectedGroupId={selectedGroupId}
          facilities={report.facilities}
          devices={currentDeviceResult?.data ?? undefined}
          deviceLoadFailed={currentDeviceResult?.data === null}
          from={from}
          to={to}
          detailId={detailId}
          onDetailChange={(id) => {
            setDetail(
              id
                ? {
                    scopeKey,
                    id,
                  }
                : undefined,
            );

            scrollRef.current?.scrollTo({
              top: 0,
            });
          }}
        />
      )}
    </section>
  );
}

export default DeviceReport;
