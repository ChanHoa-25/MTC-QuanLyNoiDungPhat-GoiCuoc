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

import type { SystemSourceReportItem } from "../../types/sourceReport.types";

import {
  mapSystemSourceReports,
  filterSystemSourceReports,
} from "../../utils/sourceReportMapper";

const PAGE_SIZE = 10;

function formatCount(value: number | null) {
  return value === null ? "—" : value.toLocaleString("vi-VN");
}

function formatExportCount(value: number | null) {
  return value === null ? "Chưa xác định" : value;
}

function formatChartLabel(value: string) {
  return value.length > 16 ? `${value.slice(0, 16)}…` : value;
}

function SourceReport() {
  const { setActions } = useActionPanel();

  const [reports, setReports] = useState<SystemSourceReportItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [selectedOrganization, setSelectedOrganization] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);

  const [detailItem, setDetailItem] = useState<SystemSourceReportItem | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;

    const loadReports = async () => {
      try {
        setLoading(true);
        setLoadFailed(false);

        const { organizations, playlists } =
          await systemReportApi.getSourceReportData();

        if (!mounted) {
          return;
        }

        setReports(mapSystemSourceReports(organizations, playlists));
      } catch {
        if (!mounted) {
          return;
        }

        setReports([]);
        setLoadFailed(true);

        message.error("Không thể tải báo cáo nguồn tin");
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
      filterSystemSourceReports(reports, {
        organizationId: selectedOrganization,
      }),
    [reports, selectedOrganization],
  );

  const chartData = useMemo(
    () =>
      filteredReports.map((report) => ({
        name: report.organizationName,
        media: report.playlistMediaCount,
        template: report.playlistTemplateCount,
        relayChannel: report.playlistRelayChannelCount,
        fmChannel: report.playlistFmChannelCount,
      })),
    [filteredReports],
  );

  const hasChartData = chartData.some(
    (item) =>
      item.media !== null ||
      item.template !== null ||
      item.relayChannel !== null ||
      item.fmChannel !== null,
  );

  const pieData = useMemo(
    () =>
      filteredReports
        .filter(
          (report) => report.playlistCount !== null && report.playlistCount > 0,
        )
        .map((report) => ({
          id: report.id,
          name: report.organizationName,
          value: report.playlistCount ?? 0,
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
      "Lượt phát Media",
      "Lượt phát bản mẫu",
      "Lượt phát kênh tiếp sóng",
      "Lượt phát kênh FM",
      "Số lượng danh sách phát",
      "Media trong danh sách phát",
      "Bản mẫu trong danh sách phát",
      "Kênh tiếp sóng trong danh sách phát",
      "Kênh FM trong danh sách phát",
    ];

    const rows = filteredReports.map((report, index) => [
      index + 1,
      report.organizationName,
      formatExportCount(report.mediaPlaybackCount),
      formatExportCount(report.templatePlaybackCount),
      formatExportCount(report.relayChannelPlaybackCount),
      formatExportCount(report.fmChannelPlaybackCount),
      formatExportCount(report.playlistCount),
      formatExportCount(report.playlistMediaCount),
      formatExportCount(report.playlistTemplateCount),
      formatExportCount(report.playlistRelayChannelCount),
      formatExportCount(report.playlistFmChannelCount),
    ]);

    const filename = `Bao_cao_nguon_tin_${dayjs().format(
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

  const columns: ColumnsType<SystemSourceReportItem> = [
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
      title: "Media",
      dataIndex: "mediaPlaybackCount",
      key: "mediaPlaybackCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Bản mẫu",
      dataIndex: "templatePlaybackCount",
      key: "templatePlaybackCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Kênh tiếp sóng",
      dataIndex: "relayChannelPlaybackCount",
      key: "relayChannelPlaybackCount",
      align: "center",
      render: (value: number | null) => formatCount(value),
    },
    {
      title: "Kênh FM",
      dataIndex: "fmChannelPlaybackCount",
      key: "fmChannelPlaybackCount",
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
          key: "mediaPlayback",
          label: "Lượt phát Media",
          value: formatCount(detailItem.mediaPlaybackCount),
        },
        {
          key: "templatePlayback",
          label: "Lượt phát bản mẫu",
          value: formatCount(detailItem.templatePlaybackCount),
        },
        {
          key: "relayPlayback",
          label: "Lượt phát kênh tiếp sóng",
          value: formatCount(detailItem.relayChannelPlaybackCount),
        },
        {
          key: "fmPlayback",
          label: "Lượt phát kênh FM",
          value: formatCount(detailItem.fmChannelPlaybackCount),
        },
        {
          key: "playlist",
          label: "Số lượng danh sách phát",
          value: formatCount(detailItem.playlistCount),
        },
        {
          key: "playlistMedia",
          label: "Media trong danh sách phát",
          value: formatCount(detailItem.playlistMediaCount),
        },
        {
          key: "playlistTemplate",
          label: "Bản mẫu trong danh sách phát",
          value: formatCount(detailItem.playlistTemplateCount),
        },
        {
          key: "playlistRelay",
          label: "Kênh tiếp sóng trong danh sách phát",
          value: formatCount(detailItem.playlistRelayChannelCount),
        },
        {
          key: "playlistFm",
          label: "Kênh FM trong danh sách phát",
          value: formatCount(detailItem.playlistFmChannelCount),
        },
      ]
    : [];

  return (
    <div className="system-report">
      <h2 className="system-report__title">Báo cáo nguồn tin theo tổ chức</h2>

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
              Không thể tải dữ liệu báo cáo nguồn tin.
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
            Dấu — biểu thị dữ liệu chưa xác định. Hiện chưa có dữ liệu thống kê
            lượt phát nguồn tin theo từng tổ chức.
          </div>
        </div>

        <div className="system-report__right">
          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Số lượng nguồn tin trong danh sách phát
            </h3>

            <ReportBarChart
              data={chartData}
              series={[
                {
                  dataKey: "media",
                  name: "Media",
                  color: "#FFCA45",
                },
                {
                  dataKey: "template",
                  name: "Bản mẫu",
                  color: "#80ADF1",
                },
                {
                  dataKey: "relayChannel",
                  name: "Kênh tiếp sóng",
                  color: "#38952C",
                },
                {
                  dataKey: "fmChannel",
                  name: "Kênh FM",
                  color: "#A99BE8",
                },
              ]}
              stacked
              loading={loading}
              loadFailed={loadFailed}
              hasData={hasChartData}
              emptyMessage="Chưa có dữ liệu nguồn tin"
              labelFormatter={formatChartLabel}
            />

            <div className="system-report__note">
              Thống kê thành phần nguồn tin trong danh sách phát theo dữ liệu
              API hiện có. Các loại nguồn tin chưa xác định không được tính
              thành 0.
            </div>
          </div>

          <div className="system-report__chart-card">
            <h3 className="system-report__chart-title">
              Tỉ lệ danh sách phát theo tổ chức (%)
            </h3>

            <ReportPieChart
              data={pieData}
              loading={loading}
              loadFailed={loadFailed}
              emptyMessage="Chưa có dữ liệu danh sách phát"
              valueFormatter={(value) =>
                `${value.toLocaleString("vi-VN")} danh sách phát`
              }
              valueName="Danh sách phát"
            />

            <div className="system-report__note">
              Tỷ lệ tính trên tổng số danh sách phát của các tổ chức được chọn.
            </div>
          </div>
        </div>
      </div>

      <ReportDetailModal
        title="Chi tiết báo cáo nguồn tin"
        open={detailItem !== null}
        items={detailItems}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
}

export default SourceReport;
