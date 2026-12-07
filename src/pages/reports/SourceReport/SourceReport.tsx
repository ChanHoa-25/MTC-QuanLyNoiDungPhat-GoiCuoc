import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useOutlet } from "react-router-dom";
import type { Dayjs } from "dayjs";

import dayjs from "dayjs";
import { Alert, Empty, Spin, TreeSelect, message } from "antd";
import type { TreeSelectProps } from "antd";
import { isCancel } from "axios";
import { FileInput } from "lucide-react";

import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Line,
  LineChart,
} from "recharts";

import AppDatePicker from "../../../components/common/AppDatePicker";
import AppTimePicker from "../../../components/common/AppTimePicker";

import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import { reportApi, SOURCE_MEDIA_SIZE_BUCKETS } from "../../../api/reportApi";
import type { Facility } from "../../../types/facility.types";
import { exportToCsv } from "../../../utils/exportCsv";

import SourcePerformance from "./SourcePerformance";

import type {
  SourceReportItem,
  SourceReportResult,
  SourceReportCategory,
  SourceCategoryStatistic,
  SourceMediaTypeStatistic,
  SourceMediaMetadata,
  SourceDetailDates,
} from "../types/sourceReport.types";

import "./SourceReport.css";
const MEDIA_TYPE_COLORS = new Map<string, string>([
  ["image", "#2869d0"],
  ["video", "#f04747"],
  ["audio", "#8c8c8c"],
  ["livestream", "#22a06b"],
  ["frequency", "#a855c2"],
]);

const getMediaTypeColor = (key: string) =>
  MEDIA_TYPE_COLORS.get(key) ?? "#595959";
const MEDIA_TYPE_LABELS: Record<string, string> = {
  image: "Hình ảnh",
  video: "Video",
  audio: "Âm thanh",
  livestream: "Phát trực tiếp",
  frequency: "Tần số",
};

const UNKNOWN_CATEGORY_LABEL = "Chưa xác định lĩnh vực";

function mediaCreationBoundary(
  date: Dayjs | null,
  time: Dayjs | null,
  end: boolean,
) {
  if (!date) return undefined;

  if (!time) {
    return (end ? date.endOf("day") : date.startOf("day")).valueOf();
  }

  const minute = date.startOf("day").hour(time.hour()).minute(time.minute());

  return (end ? minute.endOf("minute") : minute).valueOf();
}

function SourceReport() {
  const { setActions } = useActionPanel();
  const { user } = useAuth();

  const organizationId = user?.organizationId;
  const accountFacilityId = user?.facilityId ?? null;

  const [reports, setReports] = useState<SourceReportItem[]>([]);
  const [reportFacilities, setReportFacilities] = useState<Facility[]>([]);
  const [categories, setCategories] = useState<SourceReportCategory[]>([]);
  const [categoryStats, setCategoryStats] = useState<SourceCategoryStatistic[]>(
    [],
  );

  const [mediaTypeStats, setMediaTypeStats] = useState<
    SourceMediaTypeStatistic[]
  >([]);

  const [mediaMetadata, setMediaMetadata] = useState<
    SourceMediaMetadata[] | null
  >(null);

  const [loading, setLoading] = useState(true);

  const [supportsDateTimeFilter, setSupportsDateTimeFilter] = useState<
    boolean | null
  >(null);

  const [loadError, setLoadError] = useState<string | null>(null);

  const [startDate, setStartDate] = useState<Dayjs | null>(null);
  const [startTime, setStartTime] = useState<Dayjs | null>(null);
  const [endDate, setEndDate] = useState<Dayjs | null>(null);
  const [endTime, setEndTime] = useState<Dayjs | null>(null);

  const [selectedFacility, setSelectedFacility] = useState("all");

  const { pathname } = useLocation();

  const detail = useOutlet({
    startDate,
    startTime,
    endDate,
    endTime,
  } satisfies SourceDetailDates);

  const viewingDetail = Boolean(detail);

  const listRef = useRef<HTMLDivElement>(null);
  const listScrollTop = useRef(0);

  useLayoutEffect(() => {
    if (!viewingDetail && listRef.current) {
      listRef.current.scrollTop = listScrollTop.current;
    }
  }, [viewingDetail]);

  const createdFrom = mediaCreationBoundary(startDate, startTime, false);

  const createdTo = mediaCreationBoundary(endDate, endTime, true);

  const invalidRange =
    createdFrom !== undefined &&
    createdTo !== undefined &&
    createdFrom > createdTo;

  const disableDateTime =
    (loading && !invalidRange) || supportsDateTimeFilter === false;

  // Tai bao cao tu API theo pham vi tai khoan
  useEffect(() => {
    if (invalidRange) return;

    let active = true;

    setLoadError(null);
    setReports([]);
    setReportFacilities([]);
    setCategories([]);
    setCategoryStats([]);
    setMediaTypeStats([]);
    setMediaMetadata(null);
    setSupportsDateTimeFilter(null);

    if (!organizationId) {
      setLoading(false);
      setLoadError("Tài khoản chưa được gán tổ chức để xem báo cáo.");

      return () => {
        active = false;
      };
    }

    setLoading(true);

    reportApi
      .getSourceReports({
        organizationId,
        facilityId: accountFacilityId,
        createdFrom,
        createdTo,
      })
      .then((data: SourceReportResult) => {
        if (!active) return;

        setReports(data.items);

        setSelectedFacility((current) =>
          data.facilities.some((item) => item.id === current) ? current : "all",
        );

        setCategories(data.categories);
        setCategoryStats(data.categoryStats);
        setMediaTypeStats(data.mediaTypeStats);
        setReportFacilities(data.facilities);
        setMediaMetadata(data.mediaMetadata);
        setSupportsDateTimeFilter(data.supportsDateTimeFilter);
      })
      .catch((error: unknown) => {
        if (!active || isCancel(error)) return;

        console.error("Lỗi khi tải báo cáo nguồn tin:", error);

        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải báo cáo nguồn tin.",
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [organizationId, accountFacilityId, createdFrom, createdTo, invalidRange]);

  // Tao cay co so trong pham vi tai khoan duoc phep xem
  const facilityTreeData = useMemo(() => {
    const allowedIds = new Set(reportFacilities.map((facility) => facility.id));

    const treeData: TreeSelectProps<string>["treeData"] = reportFacilities.map(
      (facility) => ({
        id: facility.id,
        pId:
          facility.parentId && allowedIds.has(facility.parentId)
            ? facility.parentId
            : null,
        value: facility.id,
        title: facility.facilityName,
      }),
    );

    return treeData;
  }, [reportFacilities]);

  // Lay co so duoc chon va toan bo co so con nhieu cap
  const selectedFacilityIds = useMemo(() => {
    if (selectedFacility === "all") {
      return null;
    }

    const childrenByParent = new Map<string, string[]>();

    for (const facility of reportFacilities) {
      if (!facility.parentId) continue;

      const children = childrenByParent.get(facility.parentId) ?? [];

      children.push(facility.id);
      childrenByParent.set(facility.parentId, children);
    }

    const allowedIds = new Set(reportFacilities.map((facility) => facility.id));

    if (!allowedIds.has(selectedFacility)) {
      return new Set<string>();
    }

    const selectedIds = new Set<string>([selectedFacility]);
    const pendingIds = [selectedFacility];

    for (let index = 0; index < pendingIds.length; index += 1) {
      const children = childrenByParent.get(pendingIds[index]) ?? [];

      for (const childId of children) {
        if (!allowedIds.has(childId) || selectedIds.has(childId)) {
          continue;
        }

        selectedIds.add(childId);
        pendingIds.push(childId);
      }
    }

    return selectedIds;
  }, [reportFacilities, selectedFacility]);

  // Loc thong ke theo toan bo nhanh co so
  const filteredReports = useMemo(() => {
    if (selectedFacilityIds === null) {
      return reports;
    }

    return reports.filter((item) => selectedFacilityIds.has(item.id));
  }, [reports, selectedFacilityIds]);

  const visibleFacilities = useMemo(
    () => new Map(filteredReports.map((item) => [item.id, item.facilityName])),
    [filteredReports],
  );

  const filteredCategoryStats = useMemo(
    () =>
      categoryStats.filter((item) => visibleFacilities.has(item.facilityId)),
    [categoryStats, visibleFacilities],
  );

  const hasUncategorized = filteredCategoryStats.some(
    (item) => item.uncategorizedCount > 0,
  );

  const categoryBarData = useMemo(() => {
    const data = categories.map((category) => ({
      name: category.name,
      count: filteredCategoryStats.reduce(
        (sum, item) => sum + (item.categoryCounts[category.id] ?? 0),
        0,
      ),
    }));

    if (hasUncategorized) {
      data.push({
        name: UNKNOWN_CATEGORY_LABEL,
        count: filteredCategoryStats.reduce(
          (sum, item) => sum + item.uncategorizedCount,
          0,
        ),
      });
    }

    return data.filter((row) => row.count > 0);
  }, [categories, filteredCategoryStats, hasUncategorized]);

  const sizeData = useMemo(
    () =>
      SOURCE_MEDIA_SIZE_BUCKETS.map(({ label }, index) => ({
        name: label,
        count: filteredCategoryStats.reduce(
          (sum, item) => sum + (item.mediaSizeCounts?.[index] ?? 0),
          0,
        ),
      })),
    [filteredCategoryStats],
  );

  const mediaTypePieData = useMemo(() => {
    if (selectedFacility === "all") {
      return mediaTypeStats
        .filter((item) => item.count > 0)
        .map((item) => ({
          key: item.key,
          name: MEDIA_TYPE_LABELS[item.key] ?? item.name,
          value: item.count,
        }));
    }

    const counts = new Map<string, { name: string; count: number }>();

    for (const statistic of filteredCategoryStats) {
      for (const item of statistic.mediaTypeStats) {
        const existing = counts.get(item.key);

        counts.set(item.key, {
          name: item.name,
          count: (existing?.count ?? 0) + item.count,
        });
      }
    }

    return Array.from(counts, ([key, item]) => ({
      key,
      name: MEDIA_TYPE_LABELS[key] ?? item.name,
      value: item.count,
    })).filter((item) => item.value > 0);
  }, [selectedFacility, mediaTypeStats, filteredCategoryStats]);

  const totalMediaByType = useMemo(
    () => mediaTypePieData.reduce((sum, item) => sum + item.value, 0),
    [mediaTypePieData],
  );

  const mediaWithFileSize = sizeData.reduce((sum, item) => sum + item.count, 0);

  const totalMediaInScope = filteredReports.reduce(
    (sum, item) => sum + item.mediaCount,
    0,
  );

  // Xuat bao cao nguon tin theo linh vuc
  const handleExport = useCallback(() => {
    if (invalidRange || loadError || loading) return;

    if (filteredReports.length === 0) {
      message.warning("Không có dữ liệu nguồn tin để xuất báo cáo.");
      return;
    }

    const headers = [
      "STT",
      "Mã cơ sở",
      "Tên cơ sở",
      "Số lượng Media",
      ...categories.map((category) => category.name),
      ...(hasUncategorized ? [UNKNOWN_CATEGORY_LABEL] : []),
    ];

    const facilityCodeById = new Map(
      reportFacilities.map((facility) => [facility.id, facility.facilityCode]),
    );

    const rows = filteredReports.map((item, index) => {
      const statistic = categoryStats.find(
        (entry) => entry.facilityId === item.id,
      );

      return [
        index + 1,
        facilityCodeById.get(item.id) ?? "",
        item.facilityName,
        item.mediaCount,
        ...categories.map(
          (category) => statistic?.categoryCounts[category.id] ?? 0,
        ),
        ...(hasUncategorized ? [statistic?.uncategorizedCount ?? 0] : []),
      ];
    });

    const filename = `Bao_cao_nguon_tin_${dayjs().format(
      "YYYYMMDD_HHmmss",
    )}.csv`;

    exportToCsv(filename, headers, rows);

    message.success("Xuất báo cáo nguồn tin thành công!");
  }, [
    filteredReports,
    reportFacilities,
    categoryStats,
    categories,
    hasUncategorized,
    invalidRange,
    loadError,
    loading,
  ]);

  // Nut xuat tong quan chi xuat hien tai danh sach
  useEffect(() => {
    if (viewingDetail) return;

    setActions([
      {
        key: "export",
        icon: <FileInput size={24} color="#F26D21" />,
        tooltip: "Xuất báo cáo",
        onClick: handleExport,
      },
    ]);

    return () => {
      setActions([]);
    };
  }, [setActions, handleExport, viewingDetail]);

  return (
    <>
      <div
        className="source-report__scroll"
        hidden={viewingDetail}
        ref={listRef}
        onScroll={(event) => {
          if (!viewingDetail) {
            listScrollTop.current = event.currentTarget.scrollTop;
          }
        }}>
        <section className="source-report" aria-label="Báo cáo nguồn tin">
          <div className="source-report__filter">
            <div
              className="source-report__time-filter"
              role="group"
              aria-labelledby="source-start-label">
              <span id="source-start-label" className="source-report__label">
                Thời gian bắt đầu
              </span>

              <div className="source-report__date-fields">
                <AppTimePicker
                  aria-label="Giờ bắt đầu"
                  width="100%"
                  format="HH:mm"
                  placeholder="Giờ"
                  value={startTime}
                  disabled={disableDateTime || !startDate}
                  onChange={setStartTime}
                />

                <AppDatePicker
                  aria-label="Ngày bắt đầu"
                  width="100%"
                  value={startDate}
                  disabled={disableDateTime}
                  onChange={(date) => {
                    setStartDate(date);
                    if (!date) {
                      setStartTime(null);
                    }
                  }}
                />
              </div>
            </div>

            <div
              className="source-report__time-filter"
              role="group"
              aria-labelledby="source-end-label">
              <span id="source-end-label" className="source-report__label">
                Thời gian kết thúc
              </span>

              <div className="source-report__date-fields">
                <AppTimePicker
                  aria-label="Giờ kết thúc"
                  width="100%"
                  format="HH:mm"
                  placeholder="Giờ"
                  value={endTime}
                  disabled={disableDateTime || !endDate}
                  onChange={setEndTime}
                />

                <AppDatePicker
                  aria-label="Ngày kết thúc"
                  width="100%"
                  value={endDate}
                  disabled={disableDateTime}
                  onChange={(date) => {
                    setEndDate(date);
                    if (!date) {
                      setEndTime(null);
                    }
                  }}
                />
              </div>
            </div>

            <div className="source-report__facility-filter">
              <label
                className="source-report__label"
                htmlFor="source-report-facility">
                Cơ sở
              </label>

              <TreeSelect<string>
                id="source-report-facility"
                style={{ width: "100%" }}
                treeData={facilityTreeData}
                treeDataSimpleMode
                value={
                  selectedFacility === "all" ? undefined : selectedFacility
                }
                placeholder="Tất cả"
                allowClear
                showSearch={{
                  treeNodeFilterProp: "title",
                }}
                loading={loading}
                disabled={
                  loading || !!loadError || reportFacilities.length === 0
                }
                onChange={(value) => {
                  setSelectedFacility(value ?? "all");
                }}
              />
            </div>
          </div>

          {invalidRange ? (
            <Alert
              type="warning"
              showIcon
              title="Thời gian kết thúc phải từ thời gian bắt đầu trở đi."
            />
          ) : loadError ? (
            <Alert type="error" showIcon title={loadError} />
          ) : (
            <>
              {!loading && supportsDateTimeFilter === false && (
                <Alert
                  type="info"
                  showIcon
                  title="Nguồn dữ liệu tổng hợp hỗ trợ lọc theo cơ sở. Lọc ngày và giờ cần dữ liệu Media chi tiết."
                />
              )}

              <div className="source-report__overview">
                <section className="source-report__chart">
                  <h2>Tỷ lệ loại media</h2>

                  <div className="source-report__plot">
                    {loading ? (
                      <Spin />
                    ) : totalMediaByType === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa có dữ liệu loại Media"
                      />
                    ) : (
                      <div className="source-report__pie-layout">
                        <div className="source-report__pie">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={mediaTypePieData}
                                dataKey="value"
                                nameKey="name"
                                outerRadius="86%">
                                {mediaTypePieData.map((item) => (
                                  <Cell
                                    key={item.key}
                                    fill={getMediaTypeColor(item.key)}
                                  />
                                ))}
                              </Pie>

                              <Tooltip
                                formatter={(value) => {
                                  const count = Number(value);

                                  return `${count} Media (${(
                                    (count / totalMediaByType) *
                                    100
                                  ).toFixed(1)}%)`;
                                }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>

                        <ul className="source-report__pie-legend">
                          {mediaTypePieData.map((item) => (
                            <li key={item.key}>
                              <span
                                className="source-report__legend-color"
                                style={{
                                  backgroundColor: getMediaTypeColor(item.key),
                                }}
                                aria-hidden="true"
                              />

                              <span>
                                {item.name} ·{" "}
                                {(
                                  (item.value / totalMediaByType) *
                                  100
                                ).toFixed(1)}
                                %
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </section>

                <section className="source-report__chart">
                  <h2>Số media theo lĩnh vực</h2>

                  <div className="source-report__plot">
                    {loading ? (
                      <Spin />
                    ) : categoryBarData.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa có dữ liệu lĩnh vực"
                      />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={categoryBarData}
                          barSize={32}
                          margin={{
                            top: 8,
                            right: 12,
                          }}>
                          <CartesianGrid
                            strokeDasharray="4 4"
                            vertical={false}
                          />

                          <XAxis
                            dataKey="name"
                            minTickGap={12}
                            fontSize={12}
                            tickFormatter={(label: string) =>
                              label.length > 18
                                ? `${label.slice(0, 18)}…`
                                : label
                            }
                          />

                          <YAxis
                            allowDecimals={false}
                            width={36}
                            fontSize={12}
                          />

                          <Tooltip />

                          <Bar dataKey="count" name="Số media" fill="#9cc3ff" />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </section>

                <section className="source-report__chart">
                  <h2>Số media theo dung lượng</h2>

                  <div className="source-report__plot">
                    {loading ? (
                      <Spin />
                    ) : mediaWithFileSize === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={
                          supportsDateTimeFilter === false
                            ? "API tổng hợp chưa có số Media theo khoảng dung lượng"
                            : "Chưa có Media với dung lượng tệp trong phạm vi này"
                        }
                      />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={sizeData}
                          margin={{
                            top: 8,
                            right: 12,
                          }}>
                          <CartesianGrid strokeDasharray="4 4" />

                          <XAxis dataKey="name" minTickGap={10} fontSize={11} />

                          <YAxis
                            allowDecimals={false}
                            width={36}
                            fontSize={12}
                          />

                          <Tooltip />

                          <Line
                            type="linear"
                            dataKey="count"
                            name="Số media"
                            stroke="#7d82ff"
                            strokeWidth={2}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  {!loading &&
                    supportsDateTimeFilter &&
                    totalMediaInScope > 0 && (
                      <p className="source-report__size-note">
                        {mediaWithFileSize.toLocaleString("vi-VN")}/
                        {totalMediaInScope.toLocaleString("vi-VN")} Media có
                        dung lượng tệp
                      </p>
                    )}
                </section>
              </div>

              {organizationId && (
                <SourcePerformance
                  key={`${organizationId}:${accountFacilityId ?? ""}`}
                  organizationId={organizationId}
                  selectedFacility={selectedFacility}
                  facilities={visibleFacilities}
                  media={mediaMetadata}
                  mediaLoading={loading}
                />
              )}
            </>
          )}
        </section>
      </div>

      {detail && (
        <div className="source-report__scroll" key={pathname}>
          {detail}
        </div>
      )}
    </>
  );
}

export default SourceReport;
