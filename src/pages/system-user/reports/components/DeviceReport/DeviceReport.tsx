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

import type { SystemDeviceReportItem } from "../../types/deviceReport.types";

import {
  mapSystemDeviceReports,
  filterSystemDeviceReports,
} from "../../utils/deviceReportMapper";

const PAGE_SIZE = 10;

const DEVICE_SERIES = [
  {
    dataKey: "active",
    name: "Đang hoạt động",
    color: "#80ADF1",
  },
  {
    dataKey: "inactive",
    name: "Không hoạt động",
    color: "#FF8585",
  },
];

function formatCount(value: number | null) {
  return value === null ? "—" : value.toLocaleString("vi-VN");
}

function formatExportCount(value: number | null) {
  return value === null ? "Chưa xác định" : value;
}

function formatChartLabel(value: string) {
  return value.length > 16 ? `${value.slice(0, 16)}…` : value;
}

function DeviceReport() {
  const { setActions } = useActionPanel();

  const [reports, setReports] = useState<SystemDeviceReportItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [selectedOrganization, setSelectedOrganization] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);

  const [detailItem, setDetailItem] = useState<SystemDeviceReportItem | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;

    const loadReports = async () => {
      try {
        setLoading(true);
        setLoadFailed(false);

        const { organizations, devices } =
          await systemReportApi.getDeviceReportData();

        if (!mounted) {
          return;
        }

        setReports(mapSystemDeviceReports(organizations, devices));
      } catch {
        if (!mounted) {
          return;
        }

        setReports([]);
        setLoadFailed(true);

        message.error("Không thể tải báo cáo thiết bị");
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
    () => filterSystemDeviceReports(reports, selectedOrganization),
    [reports, selectedOrganization],
  );

  const chartData = useMemo(
    () =>
      filteredReports.map((report) => ({
        name: report.organizationName,
        active: report.activeDeviceCount,
        inactive: report.inactiveDeviceCount,
      })),
    [filteredReports],
  );

  const audioPieData = useMemo(
    () =>
      filteredReports
        .filter(
          (report) =>
            report.audioDeviceCount !== null && report.audioDeviceCount > 0,
        )
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: report.audioDeviceCount ?? 0,
        })),
    [filteredReports],
  );

  const electronicPieData = useMemo(
    () =>
      filteredReports
        .filter(
          (report) =>
            report.electronicDeviceCount !== null &&
            report.electronicDeviceCount > 0,
        )
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: report.electronicDeviceCount ?? 0,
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
      "Số lượng thiết bị truyền thanh",
      "Số lượng thiết bị điện tử",
      "Số thiết bị đang hoạt động",
      "Số thiết bị không hoạt động",
      "Tổng số thiết bị",
    ];

    const rows = filteredReports.map((report, index) => [
      index + 1,
      report.organizationName,
      formatExportCount(report.audioDeviceCount),
      formatExportCount(report.electronicDeviceCount),
      formatExportCount(report.activeDeviceCount),
      formatExportCount(report.inactiveDeviceCount),
      formatExportCount(report.totalDeviceCount),
    ]);

    const filename = `Bao_cao_thiet_bi_${dayjs().format(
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

  const columns: ColumnsType<SystemDeviceReportItem> = [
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
      title: "Số lượng thiết bị truyền thanh",
      dataIndex: "audioDeviceCount",
      key: "audioDeviceCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Số lượng thiết bị điện tử",
      dataIndex: "electronicDeviceCount",
      key: "electronicDeviceCount",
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
          key: "audio",
          label: "Số lượng thiết bị truyền thanh",
          value: formatCount(detailItem.audioDeviceCount),
        },
        {
          key: "electronic",
          label: "Số lượng thiết bị điện tử",
          value: formatCount(detailItem.electronicDeviceCount),
        },
        {
          key: "active",
          label: "Số thiết bị đang hoạt động",
          value: formatCount(detailItem.activeDeviceCount),
        },
        {
          key: "inactive",
          label: "Số thiết bị không hoạt động",
          value: formatCount(detailItem.inactiveDeviceCount),
        },
        {
          key: "total",
          label: "Tổng số thiết bị",
          value: formatCount(detailItem.totalDeviceCount),
        },
      ]
    : [];

  return (
    <div className="system-report">
      <h2 className="system-report__title">
        Báo cáo số lượng thiết bị theo tổ chức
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
              Không thể tải dữ liệu báo cáo thiết bị.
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
            Dấu — biểu thị dữ liệu chưa xác định. Hiện chưa có dữ liệu phân loại
            thiết bị truyền thanh và thiết bị điện tử theo từng tổ chức.
          </div>
        </div>

        <div className="system-report__right">
          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Số lượng thiết bị theo tổ chức
            </h3>

            <ReportBarChart
              data={chartData}
              series={DEVICE_SERIES}
              stacked
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu thiết bị"
              labelFormatter={formatChartLabel}
              valueFormatter={(value) =>
                `${value.toLocaleString("vi-VN")} thiết bị`
              }
            />

            <div className="system-report__note">
              Thống kê theo trạng thái hoạt động của thiết bị từ dữ liệu API
              hiện tại.
            </div>
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ thiết bị truyền thanh theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={audioPieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu thiết bị truyền thanh"
              valueFormatter={(value) =>
                `${value.toLocaleString("vi-VN")} thiết bị`
              }
              valueName="Thiết bị truyền thanh"
            />
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ thiết bị điện tử theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={electronicPieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu thiết bị điện tử"
              valueFormatter={(value) =>
                `${value.toLocaleString("vi-VN")} thiết bị`
              }
              valueName="Thiết bị điện tử"
            />
          </div>
        </div>
      </div>

      <ReportDetailModal
        title="Chi tiết báo cáo thiết bị"
        open={detailItem !== null}
        items={detailItems}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
}

export default DeviceReport;
