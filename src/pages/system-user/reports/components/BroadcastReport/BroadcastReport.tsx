import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import { message } from "antd";
import { FileInput, Info } from "lucide-react";
import dayjs from "dayjs";

import AppFilter, {
  AppFilterField,
} from "../../../../../components/common/AppFilter";

import AppDatePicker from "../../../../../components/common/AppDatePicker";
import AppTimePicker from "../../../../../components/common/AppTimePicker";
import AppSelect from "../../../../../components/common/AppSelect";
import AppTable from "../../../../../components/common/AppTable";
import AppTableActions from "../../../../../components/common/AppTableActions";

import ReportBarChart from "../ReportBarChart/ReportBarChart";
import ReportPieChart from "../ReportPieChart/ReportPieChart";
import ReportDetailModal from "../ReportDetailModal/ReportDetailModal";

import { useActionPanel } from "../../../../../contexts/ActionPanelContext";
import { systemReportApi } from "../../../../../api/systemReportApi";
import { exportToCsv } from "../../../../../utils/exportCsv";

import type { SystemBroadcastReportItem } from "../../types/broadcastReport.types";

import {
  mapSystemBroadcastReports,
  filterSystemBroadcastReports,
} from "../../utils/broadcastReportMapper";

const PAGE_SIZE = 10;

const STATUS_SERIES = [
  {
    dataKey: "pendingCount",
    name: "Chờ duyệt",
    color: "#FFCA45",
  },
  {
    dataKey: "rejectedCount",
    name: "Từ chối duyệt",
    color: "#FF8585",
  },
  {
    dataKey: "notPlayingCount",
    name: "Chưa phát",
    color: "#A99BE8",
  },
  {
    dataKey: "scheduledCount",
    name: "Sắp tới lịch",
    color: "#80ADF1",
  },
  {
    dataKey: "playingCount",
    name: "Đang phát",
    color: "#38952C",
  },
  {
    dataKey: "pausedCount",
    name: "Tạm ngưng",
    color: "#F6A86E",
  },
  {
    dataKey: "waitingCount",
    name: "Chờ phát",
    color: "#7ED6E8",
  },
  {
    dataKey: "finishedCount",
    name: "Đã kết thúc",
    color: "#2E4369",
  },
  {
    dataKey: "cancelledCount",
    name: "Đã hủy",
    color: "#999999",
  },
  {
    dataKey: "otherStatusCount",
    name: "Trạng thái khác",
    color: "#C2C2C2",
  },
];

const TYPE_SERIES = [
  {
    dataKey: "normalCount",
    name: "Bản tin thường",
    color: "#80ADF1",
  },
  {
    dataKey: "priorityCount",
    name: "Bản tin ưu tiên",
    color: "#FF8585",
  },
  {
    dataKey: "otherTypeCount",
    name: "Loại khác",
    color: "#C2C2C2",
  },
];

function formatCount(value: number | null | undefined) {
  return value == null ? "—" : value.toLocaleString("vi-VN");
}

function formatExportCount(value: number | null | undefined) {
  return value == null ? "Chưa xác định" : value;
}

function formatChartLabel(value: string) {
  return value.length > 16 ? `${value.slice(0, 16)}…` : value;
}

function getReportCount(
  report: SystemBroadcastReportItem,
  key: string,
): number | null {
  const value = report[key as keyof SystemBroadcastReportItem];

  return typeof value === "number" ? value : null;
}

function BroadcastReport() {
  const { setActions } = useActionPanel();

  const [reports, setReports] = useState<SystemBroadcastReportItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [selectedOrganization, setSelectedOrganization] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);

  const [detailItem, setDetailItem] =
    useState<SystemBroadcastReportItem | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadReports = async () => {
      try {
        setLoading(true);
        setLoadFailed(false);

        const [{ organizations, broadcasts }, playbacks] = await Promise.all([
          systemReportApi.getBroadcastReportData(),
          systemReportApi.getCompletedBroadcastPlaybacks().catch(() => null),
        ]);

        if (!mounted) {
          return;
        }

        setReports(mapSystemBroadcastReports(organizations, broadcasts, playbacks));
      } catch {
        if (!mounted) {
          return;
        }

        setReports([]);
        setLoadFailed(true);

        message.error("Không thể tải báo cáo bản tin");
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void loadReports();

    return () => {
      mounted = false;
    };
  }, []);

  const organizationOptions = useMemo(
    () => [
      {
        label: "Tất cả",
        value: "all",
      },
      ...reports.map((report) => ({
        label: report.organizationName,
        value: report.id,
      })),
    ],
    [reports],
  );

  const filteredReports = useMemo(
    () =>
      filterSystemBroadcastReports(reports, {
        organizationId: selectedOrganization,
      }),
    [reports, selectedOrganization],
  );

  const statusChartData = useMemo(
    () =>
      filteredReports.map((report) => {
        const item: {
          name: string;
          [key: string]: string | number | null;
        } = {
          name: report.organizationName,
        };

        STATUS_SERIES.forEach((series) => {
          item[series.dataKey] = getReportCount(report, series.dataKey);
        });

        return item;
      }),
    [filteredReports],
  );

  const typeChartData = useMemo(
    () =>
      filteredReports.map((report) => ({
        name: report.organizationName,
        normalCount: report.normalCount,
        priorityCount: report.priorityCount,
        otherTypeCount: report.otherTypeCount,
      })),
    [filteredReports],
  );

  const audioPieData = useMemo(
    () =>
      filteredReports
        .filter(
          (report) =>
            report.audioBroadcastCount !== null &&
            report.audioBroadcastCount > 0,
        )
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: report.audioBroadcastCount ?? 0,
        })),
    [filteredReports],
  );

  const electronicPieData = useMemo(
    () =>
      filteredReports
        .filter(
          (report) =>
            report.electronicBroadcastCount !== null &&
            report.electronicBroadcastCount > 0,
        )
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: report.electronicBroadcastCount ?? 0,
        })),
    [filteredReports],
  );

  const handleOrganizationChange = (value: string) => {
    setSelectedOrganization(value);
    setCurrentPage(1);
  };

  const handleExport = useCallback(() => {
    if (loading) {
      message.warning("Dữ liệu đang được tải");
      return;
    }

    if (loadFailed) {
      message.error("Không thể xuất báo cáo");
      return;
    }

    if (!filteredReports.length) {
      message.warning("Không có dữ liệu để xuất báo cáo");
      return;
    }

    const headers = [
      "STT",
      "Tổ chức",
      "Số lượng bản tin truyền thanh",
      "Số lượng bản tin điện tử",
      "Số lượt phát thực tế",
      "Tổng số bản tin",
      ...STATUS_SERIES.map((item) => item.name),
      ...TYPE_SERIES.map((item) => item.name),
    ];

    const rows = filteredReports.map((report, index) => [
      index + 1,
      report.organizationName,
      formatExportCount(report.audioBroadcastCount),
      formatExportCount(report.electronicBroadcastCount),
      formatExportCount(report.actualPlaybackCount),
      formatExportCount(report.totalBroadcastCount),
      ...STATUS_SERIES.map((item) =>
        formatExportCount(getReportCount(report, item.dataKey)),
      ),
      ...TYPE_SERIES.map((item) =>
        formatExportCount(getReportCount(report, item.dataKey)),
      ),
    ]);

    const filename = `Bao_cao_ban_tin_${dayjs().format("YYYYMMDD_HHmmss")}.csv`;

    exportToCsv(filename, headers, rows);

    message.success("Xuất báo cáo thành công");
  }, [filteredReports, loading, loadFailed]);

  useEffect(() => {
    setActions([
      {
        key: "export",
        tooltip: "Xuất báo cáo",
        icon: <FileInput size={24} color="#F26D21" />,
        onClick: handleExport,
      },
    ]);

    return () => {
      setActions([]);
    };
  }, [setActions, handleExport]);

  const columns: ColumnsType<SystemBroadcastReportItem> = [
    {
      title: "STT",
      key: "index",
      width: 50,
      align: "center",
      render: (_, __, index) => (currentPage - 1) * PAGE_SIZE + index + 1,
    },
    {
      title: "Tổ chức",
      dataIndex: "organizationName",
      key: "organizationName",
      width: 160,
    },
    {
      title: "Bản tin truyền thanh",
      dataIndex: "audioBroadcastCount",
      key: "audioBroadcastCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Bản tin điện tử",
      dataIndex: "electronicBroadcastCount",
      key: "electronicBroadcastCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Số lượt phát thực tế",
      dataIndex: "actualPlaybackCount",
      key: "actualPlaybackCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Chi tiết",
      key: "actions",
      width: 75,
      align: "center",
      render: (_, record) => (
        <AppTableActions
          actions={[
            {
              key: "detail",
              tooltip: "Xem chi tiết",
              icon: <Info size={24} color="#F26D21" />,
              onClick: () => setDetailItem(record),
            },
          ]}
        />
      ),
    },
  ];

  const detailItems = detailItem
    ? [
        {
          key: "organization",
          label: "Tổ chức",
          value: detailItem.organizationName,
        },
        {
          key: "audioBroadcast",
          label: "Số lượng bản tin truyền thanh",
          value: formatCount(detailItem.audioBroadcastCount),
        },
        {
          key: "electronicBroadcast",
          label: "Số lượng bản tin điện tử",
          value: formatCount(detailItem.electronicBroadcastCount),
        },
        {
          key: "actualPlayback",
          label: "Số lượt phát thực tế",
          value: formatCount(detailItem.actualPlaybackCount),
        },
        {
          key: "totalBroadcast",
          label: "Tổng số bản tin",
          value: formatCount(detailItem.totalBroadcastCount),
        },
        ...STATUS_SERIES.map((item) => ({
          key: item.dataKey,
          label: item.name,
          value: formatCount(getReportCount(detailItem, item.dataKey)),
        })),
        ...TYPE_SERIES.map((item) => ({
          key: item.dataKey,
          label: item.name,
          value: formatCount(getReportCount(detailItem, item.dataKey)),
        })),
      ]
    : [];

  return (
    <div className="system-report">
      <h2 className="system-report__title">
        Báo cáo số lượng bản tin theo tổ chức
      </h2>

      <div className="system-report__filter-section">
        <AppFilter
          showActions={false}
          gap={24}
          className="system-report__filters">
          <AppFilterField width={210}>
            <label>Chọn ngày</label>

            <AppDatePicker value={null} disabled style={{ width: "100%" }} />
          </AppFilterField>

          <AppFilterField width={210}>
            <label>Chọn giờ</label>

            <AppTimePicker value={null} disabled style={{ width: "100%" }} />
          </AppFilterField>

          <AppFilterField width={210}>
            <label>Tổ chức</label>

            <AppSelect
              value={selectedOrganization}
              options={organizationOptions}
              onChange={handleOrganizationChange}
              style={{ width: "100%" }}
            />
          </AppFilterField>
        </AppFilter>
      </div>

      <div className="system-report__layout">
        <div className="system-report__left">
          {loadFailed && (
            <div className="system-report__error">
              Không thể tải dữ liệu báo cáo bản tin.
            </div>
          )}

          <AppTable
            columns={columns}
            dataSource={filteredReports}
            rowKey="id"
            selectable={false}
            loading={loading}
            pagination={{
              current: currentPage,
              pageSize: PAGE_SIZE,
              total: filteredReports.length,
              onChange: setCurrentPage,
            }}
          />

          <div className="system-report__note">
            Dấu — biểu thị dữ liệu chưa xác định. API chưa phân loại bản tin
            truyền thanh và bản tin điện tử. Lượt phát thực tế chỉ đếm các lượt
            đã hoàn thành hoặc thành công của những bản tin trong báo cáo.
          </div>
        </div>

        <div className="system-report__right">
          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Số lượng bản tin theo trạng thái
            </h3>

            <ReportBarChart
              data={statusChartData}
              series={STATUS_SERIES}
              stacked
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu bản tin"
              labelFormatter={formatChartLabel}
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Số lượng bản tin theo loại
            </h3>

            <ReportBarChart
              data={typeChartData}
              series={TYPE_SERIES}
              stacked
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu loại bản tin"
              labelFormatter={formatChartLabel}
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ bản tin truyền thanh theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={audioPieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu bản tin truyền thanh"
              valueFormatter={(value) =>
                `${value.toLocaleString("vi-VN")} bản tin`
              }
              valueName="Bản tin truyền thanh"
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ bản tin điện tử theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={electronicPieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu bản tin điện tử"
              valueFormatter={(value) =>
                `${value.toLocaleString("vi-VN")} bản tin`
              }
              valueName="Bản tin điện tử"
            />
          </div>
        </div>
      </div>

      <ReportDetailModal
        title="Chi tiết báo cáo bản tin"
        open={detailItem !== null}
        items={detailItems}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
}

export default BroadcastReport;
