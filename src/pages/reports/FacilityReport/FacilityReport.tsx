import { useEffect, useMemo, useState } from "react";
import { Alert, Empty, Spin, TreeSelect } from "antd";
import type { TreeSelectProps } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { reportApi } from "../../../api/reportApi";
import AppDatePicker from "../../../components/common/AppDatePicker";
import AppTimePicker from "../../../components/common/AppTimePicker";
import { useAuth } from "../../../contexts/AuthContext";
import type { Facility } from "../../../types/facility.types";
import ReportBarChart from "../../system-user/reports/components/ReportBarChart/ReportBarChart";

import "./FacilityReport.css";

interface FacilityReportResult {
  scopeKey: string;
  facilities: Facility[];
  summary?: Awaited<ReturnType<typeof reportApi.getFacilityStatistics>>;
  loadFailed?: boolean;
}

const FACILITY_COUNT_SERIES = [
  { dataKey: "count", name: "Số cơ sở con", color: "#9cc3ff" },
];

const FACILITY_STATUS_SERIES = [
  { dataKey: "active", name: "Đang hoạt động", color: "#f26d21" },
  { dataKey: "inactive", name: "Ngưng hoạt động", color: "#a0a0a0" },
];

function creationBoundary(
  date: Dayjs | null,
  time: Dayjs | null,
  end: boolean,
) {
  if (!date) return null;

  if (!time) return end ? date.endOf("day") : date.startOf("day");

  const minute = date.startOf("day").hour(time.hour()).minute(time.minute());
  return end ? minute.endOf("minute") : minute;
}

function createdFacilitiesByMonth(
  facilities: Facility[],
  from: Dayjs | null,
  to: Dayjs | null,
) {
  const counts = new Map<string, number>();

  for (const facility of facilities) {
    if (!facility.createdAt) continue;

    const date = dayjs(facility.createdAt);
    if (
      !date.isValid() ||
      (from && date.isBefore(from)) ||
      (to && date.isAfter(to))
    ) {
      continue;
    }

    const month = date.format("YYYY-MM");
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }

  const months = Array.from(counts.keys()).sort();
  if (months.length === 0) return [];

  const lastMonth = months[months.length - 1];
  const points = [];

  for (let date = dayjs(`${months[0]}-01`); ; date = date.add(1, "month")) {
    const month = date.format("YYYY-MM");
    if (month > lastMonth) break;
    points.push({
      month: date.format("MM/YYYY"),
      count: counts.get(month) ?? 0,
    });
  }

  return points;
}

function FacilityReport() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const assignedFacilityId = user?.facilityId ?? null;
  const scopeKey = `${organizationId ?? ""}:${assignedFacilityId ?? ""}`;

  const [result, setResult] = useState<FacilityReportResult | null>(null);
  const [selection, setSelection] = useState<{
    scopeKey: string;
    facilityId: string;
  } | null>(null);
  const [startDate, setStartDate] = useState<Dayjs | null>(null);
  const [startTime, setStartTime] = useState<Dayjs | null>(null);
  const [endDate, setEndDate] = useState<Dayjs | null>(null);
  const [endTime, setEndTime] = useState<Dayjs | null>(null);

  useEffect(() => {
    if (!organizationId) return;

    let active = true;

    Promise.all([
      reportApi.getFacilityManagementReportFacilities(organizationId, assignedFacilityId),
      reportApi.getFacilityStatistics().catch(() => undefined),
    ])
      .then(([facilities, summary]) => {
        if (active) setResult({ scopeKey, facilities, summary });
      })
      .catch(() => {
        if (active) setResult({ scopeKey, facilities: [], loadFailed: true });
      });

    return () => {
      active = false;
    };
  }, [organizationId, assignedFacilityId, scopeKey]);

  const currentResult = result?.scopeKey === scopeKey ? result : null;
  const loading = Boolean(organizationId) && !currentResult;
  const loadFailed = !organizationId || Boolean(currentResult?.loadFailed);
  const selectedFacilityId =
    selection?.scopeKey === scopeKey ? selection.facilityId : undefined;

  const {
    treeData,
    selectedFacility,
    scopedFacilities,
    childData,
    statusData,
  } = useMemo(() => {
    const facilities = currentResult?.facilities ?? [];
    const byId = new Map(facilities.map((facility) => [facility.id, facility]));
    const byParent = new Map<string | null, Facility[]>();

    for (const facility of facilities) {
      const parentId =
        facility.parentId && byId.has(facility.parentId)
          ? facility.parentId
          : null;
      const siblings = byParent.get(parentId) ?? [];
      siblings.push(facility);
      byParent.set(parentId, siblings);
    }

    const childrenOf = (parentId: string | null) =>
      byParent.get(parentId) ?? [];
    const roots = childrenOf(null);
    const treeData: TreeSelectProps<string>["treeData"] = facilities.map(
      (facility) => ({
        id: facility.id,
        pId:
          facility.parentId && byId.has(facility.parentId)
            ? facility.parentId
            : null,
        value: facility.id,
        title: facility.facilityName,
      }),
    );

    function collectBranch(root: Facility): Facility[] {
      const branch = [root];
      for (let index = 0; index < branch.length; index += 1) {
        branch.push(...childrenOf(branch[index].id));
      }
      return branch;
    }

    const selectedFacility = selectedFacilityId
      ? byId.get(selectedFacilityId)
      : undefined;

    const scopedFacilities = selectedFacility
      ? collectBranch(selectedFacility)
      : facilities;
    const directFacilities = selectedFacility
      ? childrenOf(selectedFacility.id)
      : assignedFacilityId
        ? childrenOf(assignedFacilityId)
        : roots;
    const childData = directFacilities.map((facility) => ({
      name: facility.facilityName,
      count: collectBranch(facility).length - 1,
    }));
    // facilityId trong API tổng hợp chỉ lọc đúng một cơ sở, không gồm cơ sở
    // con. Khi chọn một nhánh, giữ thống kê dựa trên danh sách cơ sở có quyền.
    const summary = !selectedFacility ? currentResult?.summary : undefined;
    const active = summary
      ? summary.status.reduce((count, row) => count + (row.active ? row.count : 0), 0)
      : scopedFacilities.filter((facility) => facility.isActive).length;
    const total = summary?.descendants ?? scopedFacilities.length;
    const statusData =
      total > 0
        ? [
            {
              name: selectedFacility?.facilityName ?? "Tất cả",
              active,
              inactive: total - active,
            },
          ]
        : [];

    return {
      treeData,
      selectedFacility,
      scopedFacilities,
      childData,
      statusData,
    };
  }, [currentResult, selectedFacilityId, assignedFacilityId]);

  const from = useMemo(
    () => creationBoundary(startDate, startTime, false),
    [startDate, startTime],
  );
  const to = useMemo(
    () => creationBoundary(endDate, endTime, true),
    [endDate, endTime],
  );
  const invalidRange = Boolean(from && to && from.isAfter(to));
  const createdData = useMemo(
    () =>
      invalidRange ? [] : createdFacilitiesByMonth(scopedFacilities, from, to),
    [scopedFacilities, from, to, invalidRange],
  );

  return (
    <section
      className="facility-report"
      aria-label="Báo cáo tình hình quản lý cơ sở">
      <div className="facility-report__filters">
        <div
          className="facility-report__date-filter"
          role="group"
          aria-labelledby="facility-report-start-label">
          <span
            id="facility-report-start-label"
            className="facility-report__filter-label">
            Thời gian bắt đầu
          </span>
          <div className="facility-report__date-fields">
            <AppTimePicker
              aria-label="Giờ bắt đầu"
              format="HH:mm"
              placeholder="Giờ"
              value={startTime}
              disabled={!startDate}
              width="100%"
              onChange={setStartTime}
            />
            <AppDatePicker
              aria-label="Ngày bắt đầu"
              width="100%"
              value={startDate}
              onChange={(date) => {
                setStartDate(date);
                if (!date) setStartTime(null);
              }}
            />
          </div>
        </div>

        <div
          className="facility-report__date-filter"
          role="group"
          aria-labelledby="facility-report-end-label">
          <span
            id="facility-report-end-label"
            className="facility-report__filter-label">
            Thời gian kết thúc
          </span>
          <div className="facility-report__date-fields">
            <AppTimePicker
              aria-label="Giờ kết thúc"
              format="HH:mm"
              placeholder="Giờ"
              value={endTime}
              disabled={!endDate}
              width="100%"
              onChange={setEndTime}
            />
            <AppDatePicker
              aria-label="Ngày kết thúc"
              width="100%"
              value={endDate}
              onChange={(date) => {
                setEndDate(date);
                if (!date) setEndTime(null);
              }}
            />
          </div>
        </div>

        <div className="facility-report__tree-filter">
          <label
            className="facility-report__filter-label"
            htmlFor="facility-report-tree">
            Cơ sở
          </label>
          <TreeSelect<string>
            id="facility-report-tree"
            allowClear
            disabled={loading || loadFailed || treeData.length === 0}
            loading={loading}
            placeholder="Tất cả"
            showSearch={{ treeNodeFilterProp: "title" }}
            treeData={treeData}
            treeDataSimpleMode
            value={selectedFacility?.id}
            onChange={(facilityId) =>
              setSelection(facilityId ? { scopeKey, facilityId } : null)
            }
          />
        </div>
      </div>

      {loadFailed ? (
        <Alert
          type="error"
          showIcon
          title={
            organizationId
              ? "Không thể tải dữ liệu báo cáo cơ sở."
              : "Tài khoản chưa được gán tổ chức."
          }
        />
      ) : (
        <>
          <div className="facility-report__overview">
            <section className="facility-report__chart">
              <h2>Số cơ sở được tạo theo thời gian</h2>
              <div className="facility-report__area">
                {loading ? (
                  <Spin />
                ) : invalidRange ? (
                  <Alert
                    type="warning"
                    showIcon
                    title="Thời gian kết thúc phải từ thời gian bắt đầu trở đi."
                  />
                ) : createdData.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Không có cơ sở được tạo trong phạm vi đang xem"
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={createdData}
                      margin={{ top: 8, right: 16 }}>
                      <CartesianGrid stroke="#e0e0e0" strokeDasharray="3 3" />
                      <XAxis dataKey="month" minTickGap={20} fontSize={12} />
                      <YAxis allowDecimals={false} width={40} fontSize={12} />
                      <Tooltip />
                      <Area
                        type="linear"
                        dataKey="count"
                        name="Số cơ sở được tạo"
                        stroke="#f26d21"
                        fill="#f26d21"
                        fillOpacity={0.75}
                        dot={createdData.length === 1}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="facility-report__chart">
              <h2>Số cơ sở trực thuộc</h2>
              <ReportBarChart
                data={childData}
                series={FACILITY_COUNT_SERIES}
                loading={loading}
                emptyMessage="Có cơ sở đang chọn không có cơ sở trực thuộc"
                height={280}
              />
            </section>
          </div>

          <section className="facility-report__chart facility-report__status">
            <h2>Tình trạng hoạt động của cơ sở</h2>
            <ReportBarChart
              data={statusData}
              series={FACILITY_STATUS_SERIES}
              loading={loading}
              emptyMessage="Không có cơ sở trong phạm vi đang xem"
              legendWidth={155}
              height={250}
            />
          </section>
        </>
      )}
    </section>
  );
}

export default FacilityReport;
