import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import { message } from "antd";
import { FileInput, Info } from "lucide-react";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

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

import type { SystemRevenueReportItem } from "../../types/revenueReport.types";

import {
  formatRevenue,
  mapSystemRevenueReports,
  filterSystemRevenueReports,
  mapRevenueChartData,
  mapRevenuePieData,
  mapCurrentPackageChartData,
} from "../../utils/revenueReportMapper";

const PAGE_SIZE = 10;

function RevenueReport() {
  const { setActions } = useActionPanel();

  const [reports, setReports] = useState<SystemRevenueReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>([
    null,
    null,
  ]);

  const [selectedOrganization, setSelectedOrganization] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);

  const [detailItem, setDetailItem] = useState<SystemRevenueReportItem | null>(
    null,
  );

  const from = dateRange[0]?.format("YYYY-MM-DD");
  const to = dateRange[1]?.format("YYYY-MM-DD");

  useEffect(() => {
    let mounted = true;

    const loadReports = async () => {
      try {
        setLoading(true);
        setLoadFailed(false);
        setDetailItem(null);

        const [referenceData, revenues] = await Promise.all([
          systemReportApi.getStorageReportData(),
          systemReportApi.getOrganizationRevenue({
            from,
            to,
          }),
        ]);

        if (!mounted) {
          return;
        }

        setReports(
          mapSystemRevenueReports(
            referenceData.organizations,
            referenceData.subscriptions,
            referenceData.packages,
            revenues,
          ),
        );
      } catch {
        if (!mounted) {
          return;
        }

        setReports([]);
        setLoadFailed(true);

        message.error("Không thể tải báo cáo doanh thu");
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
  }, [from, to]);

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
      filterSystemRevenueReports(reports, {
        organizationId: selectedOrganization,
        from,
        to,
      }),
    [reports, selectedOrganization, from, to],
  );

  const revenueChartData = useMemo(
    () => mapRevenueChartData(filteredReports),
    [filteredReports],
  );

  const revenuePieData = useMemo(
    () => mapRevenuePieData(filteredReports),
    [filteredReports],
  );

  const packageChartData = useMemo(
    () => mapCurrentPackageChartData(filteredReports),
    [filteredReports],
  );

  const packagePieData = useMemo(
    () => packageChartData.filter((item) => item.value > 0),
    [packageChartData],
  );

  const handleDateRangeChange = (dates: [Dayjs | null, Dayjs | null]) => {
    setDateRange(dates);
    setCurrentPage(1);
  };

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
      "Tổng doanh thu (VND)",
      "Số giao dịch",
      "Gói cước hiện tại",
      "Từ ngày",
      "Đến ngày",
    ];

    const rows = filteredReports.map((report, index) => [
      index + 1,
      report.organizationName,
      report.revenue,
      report.transactions,
      report.packageName ?? "Chưa xác định",
      from ?? "",
      to ?? "",
    ]);

    const filename = `Bao_cao_doanh_thu_${dayjs().format(
      "YYYYMMDD_HHmmss",
    )}.csv`;

    exportToCsv(filename, headers, rows);

    message.success("Xuất báo cáo thành công");
  }, [filteredReports, loading, loadFailed, from, to]);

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

  const columns: ColumnsType<SystemRevenueReportItem> = [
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
      title: "Tổng doanh thu",
      dataIndex: "revenue",
      key: "revenue",
      align: "center",
      render: (value: number) => formatRevenue(value),
    },
    {
      title: "Gói cước gia hạn hiện tại",
      dataIndex: "packageName",
      key: "packageName",
      align: "center",
      render: (value: string | null) => value ?? "—",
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
          key: "revenue",
          label: "Tổng doanh thu",
          value: formatRevenue(detailItem.revenue),
        },
        {
          key: "transactions",
          label: "Số giao dịch đã thanh toán",
          value: detailItem.transactions,
        },
        {
          key: "package",
          label: "Gói cước hiện tại",
          value: detailItem.packageName ?? "—",
        },
        {
          key: "from",
          label: "Từ ngày",
          value: dateRange[0]?.format("DD/MM/YYYY") ?? "Không giới hạn",
        },
        {
          key: "to",
          label: "Đến ngày",
          value: dateRange[1]?.format("DD/MM/YYYY") ?? "Không giới hạn",
        },
      ]
    : [];

  return (
    <div className="system-report">
      <h2 className="system-report__title">Báo cáo doanh thu của gói cước</h2>

      <div className="system-report__filter-section">
        <AppFilter
          showActions={false}
          gap={24}
          className="system-report__filters">
          <AppFilterField width={388}>
            <label>Chọn thời gian</label>

            <AppDateRangePicker
              value={dateRange}
              onChange={handleDateRangeChange}
              width="100%"
            />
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
              Không thể tải dữ liệu báo cáo doanh thu.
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
            Doanh thu được tính từ các hóa đơn đã thanh toán trong khoảng thời
            gian được chọn (ngày theo UTC). Gói cước được xác định theo đăng ký còn hiệu lực
            hiện tại.
          </div>
        </div>

        <div className="system-report__right">
          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Doanh thu gói cước theo tổ chức
            </h3>

            <ReportBarChart
              data={revenueChartData}
              series={[
                {
                  dataKey: "value",
                  name: "Doanh thu",
                  color: "#80ADF1",
                },
              ]}
              loading={loading}
              loadFailed={loadFailed}
              yAxisWidth={85}
              valueFormatter={formatRevenue}
              axisFormatter={(value) => value.toLocaleString("vi-VN")}
              labelFormatter={formatChartLabel}
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Số lượng tổ chức sử dụng gói cước
            </h3>

            <ReportBarChart
              data={packageChartData}
              series={[
                {
                  dataKey: "value",
                  name: "Số lượng tổ chức",
                  color: "#38952C",
                },
              ]}
              loading={loading}
              loadFailed={loadFailed}
              valueFormatter={(value) => `${value} tổ chức`}
              labelFormatter={formatChartLabel}
            />

            <div className="system-report__note">
              Thống kê các gói cước đang còn hiệu lực hiện tại.
            </div>
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ doanh thu theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={revenuePieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu doanh thu dương"
              valueFormatter={formatRevenue}
              valueName="Doanh thu"
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ sử dụng gói cước (%)
            </h3>

            <ReportPieChart
              data={packagePieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu gói cước"
              valueFormatter={(value) => `${value} tổ chức`}
              valueName="Số lượng tổ chức"
            />

            <div className="system-report__note">
              Tỷ lệ tính trên các tổ chức đã xác định được gói cước còn hiệu
              lực.
            </div>
          </div>
        </div>
      </div>

      <ReportDetailModal
        title="Chi tiết báo cáo doanh thu"
        open={detailItem !== null}
        items={detailItems}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
}

export default RevenueReport;
