import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Empty, Spin, TreeSelect, message } from "antd";
import dayjs from "dayjs";
import { FileInput, MapPin } from "lucide-react";

import { reportApi } from "../../../api/reportApi";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import type { DateRangeValue } from "../../../components/common/AppDateRangePicker";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import type { Facility } from "../../../types/facility.types";
import { exportToCsv } from "../../../utils/exportCsv";

import ReportBarChart from "../../system-user/reports/components/ReportBarChart/ReportBarChart";
import type { ReportBarData } from "../../system-user/reports/components/ReportBarChart/ReportBarChart";
import ReportMetricCard from "../components/ReportMetricCard/ReportMetricCard";
import type { BroadcastScheduleStatistics } from "../types/broadcastReport.types";

import "./BroadcastReport.css";

const SCHEDULE_SERIES = [
  {
    dataKey: "count",
    name: "Số lịch phát",
    color: "#9cc3ff",
  },
];

interface FacilityLoadResult {
  key: string;
  data: Facility[] | null;
}

interface StatisticsLoadResult {
  key: string;
  data: BroadcastScheduleStatistics | null;
}

interface ScheduleFacilityRow extends ReportBarData {
  id: string;
  name: string;
  count: number;
}

function BroadcastReport() {
  const { user } = useAuth();
  const { setActions } = useActionPanel();

  const organizationId = user?.organizationId;
  const assignedFacilityId = user?.facilityId ?? null;

  const scopeKey = JSON.stringify([organizationId, assignedFacilityId]);

  const [dateRange, setDateRange] = useState<DateRangeValue>([null, null]);

  const [selection, setSelection] = useState<{
    scopeKey: string;
    id: string;
  }>();

  const [facilityResult, setFacilityResult] = useState<FacilityLoadResult>();

  const [statisticsResult, setStatisticsResult] =
    useState<StatisticsLoadResult>();

  const facilityId =
    selection?.scopeKey === scopeKey ? selection.id : undefined;

  const from = dateRange[0]?.format("YYYY-MM-DD");
  const to = dateRange[1]?.format("YYYY-MM-DD");

  const invalidDateRange = Boolean(
    dateRange[0] && dateRange[1] && dateRange[0].isAfter(dateRange[1], "day"),
  );

  const statisticsKey = JSON.stringify([scopeKey, facilityId, from, to]);

  useEffect(() => {
    if (!organizationId) {
      return;
    }

    let active = true;

    reportApi
      .getFacilityManagementReportFacilities(organizationId, assignedFacilityId)
      .then((data) => {
        if (active) {
          setFacilityResult({
            key: scopeKey,
            data,
          });
        }
      })
      .catch(() => {
        if (active) {
          setFacilityResult({
            key: scopeKey,
            data: null,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [organizationId, assignedFacilityId, scopeKey]);

  useEffect(() => {
    if (!organizationId || invalidDateRange) {
      return;
    }

    let active = true;

    reportApi
      .getBroadcastScheduleStatistics({
        facilityId,
        from,
        to,
      })
      .then((data) => {
        if (active) {
          setStatisticsResult({
            key: statisticsKey,
            data,
          });
        }
      })
      .catch(() => {
        if (active) {
          setStatisticsResult({
            key: statisticsKey,
            data: null,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [organizationId, facilityId, from, to, statisticsKey, invalidDateRange]);

  const facilities =
    facilityResult?.key === scopeKey ? facilityResult.data : undefined;

  const statistics =
    statisticsResult?.key === statisticsKey ? statisticsResult.data : undefined;

  const loading =
    Boolean(organizationId) &&
    !invalidDateRange &&
    (facilities === undefined || statistics === undefined);

  const failed = !organizationId || facilities === null || statistics === null;

  const { treeData, facilityNames, permittedFacilityIds } = useMemo(() => {
    const items = facilities ?? [];

    const names = new Map(
      items.map(({ id, facilityName }) => [id, facilityName]),
    );

    const treeData = items.map(({ id, parentId, facilityName }) => ({
      id,
      pId: parentId && names.has(parentId) ? parentId : null,
      value: id,
      title: facilityName,
    }));

    const permittedFacilityIds = new Set<string>();

    if (!facilityId) {
      items.forEach((item) => {
        permittedFacilityIds.add(item.id);
      });
    } else {
      permittedFacilityIds.add(facilityId);

      let changed = true;

      while (changed) {
        changed = false;

        for (const item of items) {
          if (
            item.parentId &&
            permittedFacilityIds.has(item.parentId) &&
            !permittedFacilityIds.has(item.id)
          ) {
            permittedFacilityIds.add(item.id);
            changed = true;
          }
        }
      }
    }

    return {
      treeData,
      facilityNames: names,
      permittedFacilityIds,
    };
  }, [facilities, facilityId]);

  const { rows, hasUnresolvedFacilities } = useMemo(() => {
    const rows: ScheduleFacilityRow[] = [];
    let hasUnresolvedFacilities = false;

    if (!statistics || !facilities) {
      return { rows, hasUnresolvedFacilities };
    }

    for (const item of statistics.schedulesByFacility ?? []) {
      const knownName = facilityNames.get(item.facilityId);

      if (!knownName) {
        hasUnresolvedFacilities = true;
        continue;
      }

      if (!permittedFacilityIds.has(item.facilityId)) {
        continue;
      }

      rows.push({
        id: item.facilityId,
        name: knownName,
        count: item.count,
      });
    }

    rows.sort((a, b) => a.name.localeCompare(b.name, "vi"));

    return { rows, hasUnresolvedFacilities };
  }, [statistics, facilities, facilityNames, permittedFacilityIds]);

  const total = useMemo(
    () => rows.reduce((sum, item) => sum + item.count, 0),
    [rows],
  );

  const metricsAvailable =
    !loading && !failed && !invalidDateRange && !hasUnresolvedFacilities;

  // BE đếm các lịch theo trạng thái của bản tin, không phải kết quả thiết bị.
  const finished = statistics?.status.reduce(
    (count, row) => count + (row.status === "Đã kết thúc" ? row.count : 0),
    0,
  );

  const exportDisabled = !metricsAvailable || rows.length === 0;

  const handleExport = useCallback(() => {
    if (exportDisabled) {
      return;
    }

    exportToCsv(
      `Bao_cao_lich_phat_${dayjs().format("YYYYMMDD_HHmmss")}.csv`,
      ["Cơ sở", "Số lịch phát"],
      [...rows.map(({ name, count }) => [name, count]), ["Tổng cộng", total]],
    );

    message.success("Xuất báo cáo lịch phát thành công.");
  }, [exportDisabled, rows, total]);

  useEffect(() => {
    setActions([
      {
        key: "export",
        icon: <FileInput size={24} color="#f26d21" />,
        tooltip: "Xuất báo cáo lịch phát",
        disabled: exportDisabled,
        onClick: handleExport,
      },
    ]);

    return () => {
      setActions([]);
    };
  }, [setActions, exportDisabled, handleExport]);

  return (
    <section className="broadcast-report" aria-label="Báo cáo bản tin">
      <div className="broadcast-report__filters">
        <div
          className="broadcast-report__dates"
          role="group"
          aria-labelledby="broadcast-report-dates">
          <span id="broadcast-report-dates" className="broadcast-report__label">
            Khoảng ngày bắt đầu lịch phát (UTC)
          </span>

          <AppDateRangePicker
            width="100%"
            value={dateRange}
            onChange={setDateRange}
          />
        </div>

        <div className="broadcast-report__facility">
          <label
            htmlFor="broadcast-report-facility"
            className="broadcast-report__label">
            Cơ sở
          </label>

          <TreeSelect<string>
            id="broadcast-report-facility"
            placeholder="Tất cả"
            treeData={treeData}
            treeDataSimpleMode
            showSearch={{
              treeNodeFilterProp: "title",
            }}
            allowClear
            value={facilityId}
            loading={facilities === undefined}
            disabled={
              facilities === undefined ||
              facilities === null ||
              treeData.length === 0
            }
            onChange={(id) => {
              setSelection(
                id
                  ? {
                      scopeKey,
                      id,
                    }
                  : undefined,
              );
            }}
          />
        </div>
      </div>

      {invalidDateRange && (
        <Alert
          type="warning"
          showIcon
          title="Ngày kết thúc phải bằng hoặc sau ngày bắt đầu."
        />
      )}

      {failed && (
        <Alert
          type="error"
          showIcon
          title={
            !organizationId
              ? "Tài khoản chưa được gán tổ chức."
              : "Không tải được báo cáo bản tin."
          }
        />
      )}

      {hasUnresolvedFacilities && (
        <Alert
          type="warning"
          showIcon
          title="Dữ liệu cơ sở chưa đầy đủ"
          description="API báo cáo trả về lịch phát của cơ sở chưa có trong danh sách cơ sở được phép xem. Tổng số lịch phát tạm không hiển thị để tránh thống kê sai."
        />
      )}

      <div className="broadcast-report__section">
        <div className="broadcast-report__metrics" aria-busy={loading}>
          <Spin spinning={loading}>
            <div className="broadcast-report__metric-grid">
              <ReportMetricCard
                label="Tổng số lịch phát"
                value={metricsAvailable ? total : null}
                icon={<MapPin />}
              />

              <ReportMetricCard
                label="Số lịch thuộc bản tin đã kết thúc"
                value={metricsAvailable ? (finished ?? null) : null}
                icon={<MapPin />}
              />
            </div>
          </Spin>

          <p className="broadcast-report__note">
            Theo trạng thái bản tin, không phải số lượt phát thành công trên thiết bị.
          </p>
        </div>

        <section className="broadcast-report__chart">
          <h2>Số lượng bản tin theo loại</h2>

          <Empty description="API báo cáo chưa cung cấp thống kê theo loại bản tin" />
        </section>
      </div>

      <div className="broadcast-report__section">
        <section className="broadcast-report__chart">
          <h2>Biểu đồ số lịch phát theo cơ sở</h2>

          {hasUnresolvedFacilities ? (
            <Empty description="Chưa thể thống kê đầy đủ số lịch phát theo cơ sở" />
          ) : (
            <ReportBarChart
              data={rows}
              series={SCHEDULE_SERIES}
              loading={loading}
              loadFailed={failed || invalidDateRange}
              emptyMessage="Không có lịch phát trong phạm vi đã chọn"
              height={270}
            />
          )}
        </section>

        <section className="broadcast-report__chart">
          <h2>Số lượng bản tin theo kiểu lặp</h2>

          <Empty description="API báo cáo chưa cung cấp thống kê theo kiểu lặp lịch phát" />
        </section>
      </div>
    </section>
  );
}

export default BroadcastReport;
