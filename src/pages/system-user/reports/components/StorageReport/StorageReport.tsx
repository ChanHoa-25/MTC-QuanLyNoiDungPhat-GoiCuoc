import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import { message } from "antd";
import { FileInput, Info } from "lucide-react";
import dayjs from "dayjs";

import AppFilter, {
  AppFilterField,
} from "../../../../../components/common/AppFilter";

import AppDateRangePicker from "../../../../../components/common/AppDateRangePicker";
import AppSelect from "../../../../../components/common/AppSelect";
import AppTable from "../../../../../components/common/AppTable";
import AppTableActions from "../../../../../components/common/AppTableActions";

import ReportBarChart from "../ReportBarChart/ReportBarChart";
import ReportPieChart from "../ReportPieChart/ReportPieChart";
import ReportDetailModal from "../ReportDetailModal/ReportDetailModal";

import { useActionPanel } from "../../../../../contexts/ActionPanelContext";
import { systemReportApi } from "../../../../../api/systemReportApi";
import { exportToCsv } from "../../../../../utils/exportCsv";

import type { SystemStorageReportItem, SystemStorageReportOverview } from "../../types/storageReport.types";

import {
  mapSystemStorageReports,
  filterSystemStorageReports,
  formatStorageGB,
  bytesToGB,
} from "../../utils/storageReportMapper";

const PAGE_SIZE = 10;

function formatExportStorage(value: number | null) {
  return value === null ? "Chưa xác định" : Number(bytesToGB(value).toFixed(2));
}

function formatChartStorage(value: number) {
  return `${value.toLocaleString("vi-VN", {
    maximumFractionDigits: 2,
  })} GB`;
}

function StorageReport() {
  const { setActions } = useActionPanel();

  const [reports, setReports] = useState<SystemStorageReportItem[]>([]);

  const [overview, setOverview] = useState<SystemStorageReportOverview | null>(null);
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [selectedOrganization, setSelectedOrganization] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);

  const [detailItem, setDetailItem] = useState<SystemStorageReportItem | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;

    const loadReports = async () => {
      try {
        setLoading(true);
        setLoadFailed(false);

        const { organizations, subscriptions, packages } =
          await systemReportApi.getStorageReportData();

        if (!mounted) {
          return;
        }

        setReports(
          mapSystemStorageReports(organizations, subscriptions, packages),
        );
      } catch {
        if (!mounted) {
          return;
        }

        setReports([]);
        setLoadFailed(true);

        message.error("Không thể tải báo cáo dung lượng");
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void loadReports();
    // Báo cáo tổng chỉ phản ánh toàn hệ thống, không gán vào từng tổ chức.
    void systemReportApi.getStorageOverview().then(
      (data) => { if (mounted) setOverview(data); },
      () => { if (mounted) setOverviewFailed(true); },
    );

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
      filterSystemStorageReports(reports, {
        organizationId: selectedOrganization,
      }),
    [reports, selectedOrganization],
  );

  const chartData = useMemo(
    () =>
      filteredReports.map((report) => ({
        name: report.organizationName,
        used: report.usedBytes === null ? null : bytesToGB(report.usedBytes),
        remaining:
          report.remainingBytes === null
            ? null
            : bytesToGB(report.remainingBytes),
        quota: report.quotaBytes === null ? null : bytesToGB(report.quotaBytes),
      })),
    [filteredReports],
  );

  const hasChartData = chartData.some(
    (item) => item.quota !== null && item.quota > 0,
  );

  const usagePieData = useMemo(
    () =>
      filteredReports
        .filter((report) => report.usedBytes !== null && report.usedBytes > 0)
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: bytesToGB(report.usedBytes ?? 0),
        })),
    [filteredReports],
  );

  const quotaPieData = useMemo(
    () =>
      filteredReports
        .filter((report) => report.quotaBytes !== null && report.quotaBytes > 0)
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: bytesToGB(report.quotaBytes ?? 0),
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
      "Dung lượng đã sử dụng (GB)",
      "Dung lượng gói cước (GB)",
      "Dung lượng còn lại (GB)",
      "Tỷ lệ sử dụng (%)",
    ];

    const rows = filteredReports.map((report, index) => [
      index + 1,
      report.organizationName,
      formatExportStorage(report.usedBytes),
      formatExportStorage(report.quotaBytes),
      formatExportStorage(report.remainingBytes),
      report.usagePercent === null
        ? "Chưa xác định"
        : Number(report.usagePercent.toFixed(2)),
    ]);

    const filename = `Bao_cao_dung_luong_${dayjs().format(
      "YYYYMMDD_HHmmss",
    )}.csv`;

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

  const columns: ColumnsType<SystemStorageReportItem> = [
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
      title: "Dung lượng đã sử dụng",
      dataIndex: "usedBytes",
      key: "usedBytes",
      align: "center",
      render: (value: number | null) => formatStorageGB(value),
    },
    {
      title: "Gói cước gia hạn",
      dataIndex: "quotaBytes",
      key: "quotaBytes",
      align: "center",
      render: (value: number | null) => formatStorageGB(value),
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

  const formatChartLabel = (value: string) =>
    value.length > 16 ? `${value.slice(0, 16)}…` : value;

  const detailItems = detailItem
    ? [
        {
          key: "organization",
          label: "Tổ chức",
          value: detailItem.organizationName,
        },
        {
          key: "used",
          label: "Dung lượng đã sử dụng",
          value: formatStorageGB(detailItem.usedBytes),
        },
        {
          key: "quota",
          label: "Dung lượng gói cước",
          value: formatStorageGB(detailItem.quotaBytes),
        },
        {
          key: "remaining",
          label: "Dung lượng còn lại",
          value: formatStorageGB(detailItem.remainingBytes),
        },
        {
          key: "usage",
          label: "Tỷ lệ sử dụng",
          value:
            detailItem.usagePercent === null
              ? "—"
              : `${detailItem.usagePercent.toFixed(2)}%`,
        },
      ]
    : [];

  return (
    <div className="system-report">
      <h2 className="system-report__title">
        Báo cáo tình hình sử dụng dung lượng của các tổ chức
      </h2>

      <div className="system-report__filter-section">
        <AppFilter
          showActions={false}
          gap={24}
          className="system-report__filters">
          <AppFilterField width={388}>
            <label>Chọn thời gian</label>

            <AppDateRangePicker value={[null, null]} disabled width="100%" />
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
              Không thể tải dữ liệu báo cáo dung lượng.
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
            Dấu — biểu thị dữ liệu chưa xác định. Dung lượng gói cước được tính
            theo đăng ký còn hiệu lực của tổ chức.
          </div>
        </div>

        <div className="system-report__right">
          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Dung lượng gói cước theo tổ chức (GB)
            </h3>

            <ReportBarChart
              data={chartData}
              series={[
                {
                  dataKey: "quota",
                  name: "Dung lượng gói cước",
                  color: "#80ADF1",
                },
              ]}
              loading={loading}
              loadFailed={loadFailed}
              hasData={hasChartData}
              emptyMessage="Chưa có dữ liệu dung lượng gói cước"
              valueFormatter={formatChartStorage}
              labelFormatter={formatChartLabel}
              allowDecimals
            />

            <div className="system-report__note">
              {selectedOrganization === "all" && overview
                ? `Toàn hệ thống: đã dùng ${formatStorageGB(overview.usedBytes)} / hạn mức ${formatStorageGB(overview.quotaBytes)}; sử dụng trung bình ${overview.averageUsagePercent.toLocaleString("vi-VN")}%.`
                : selectedOrganization === "all" && overviewFailed
                  ? "Không tải được tổng quan dung lượng toàn hệ thống."
                  : null}
              {selectedOrganization === "all" && overview && (
                <>
                  <br />
                  Media: {formatStorageGB(overview.mediaBytes)} · Nhật ký thiết bị:{" "}
                  {formatStorageGB(overview.deviceLogBytes)} · Ảnh chụp thiết bị:{" "}
                  {formatStorageGB(overview.screenshotBytes)} · Nhật ký hệ thống:{" "}
                  {formatStorageGB(overview.auditLogBytes)}.
                </>
              )}
              {selectedOrganization === "all" && (overview || overviewFailed) && <br />}
              Chưa có dữ liệu dung lượng đã sử dụng và dung lượng còn lại theo
              từng tổ chức.
            </div>
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ sử dụng dung lượng tổ chức (%)
            </h3>

            <ReportPieChart
              data={usagePieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu dung lượng sử dụng"
              valueFormatter={formatChartStorage}
              valueName="Dung lượng đã sử dụng"
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ gói cước theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={quotaPieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu dung lượng gói cước"
              valueFormatter={formatChartStorage}
              valueName="Dung lượng gói cước"
            />

            <div className="system-report__note">
              Tỷ lệ tính trên tổng dung lượng gói cước đã xác định của các tổ
              chức được chọn.
            </div>
          </div>
        </div>
      </div>

      <ReportDetailModal
        title="Chi tiết báo cáo dung lượng"
        open={detailItem !== null}
        items={detailItems}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
}

export default StorageReport;
