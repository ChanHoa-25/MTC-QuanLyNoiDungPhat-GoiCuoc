import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Empty } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { ChevronLeft, FileInput, MapPin } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DevicePlayHistoryItem } from "../../../api/deviceHistoryApi";
import AppDatePicker from "../../../components/common/AppDatePicker";
import AppTimePicker from "../../../components/common/AppTimePicker";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { exportToCsv } from "../../../utils/exportCsv";
import ReportMetricCard from "../components/ReportMetricCard/ReportMetricCard";

interface DeviceReportDetailProps {
  deviceName: string;
  facilityName: string;
  history: DevicePlayHistoryItem[] | null;
  from?: string;
  to?: string;
  onBack: () => void;
}

interface HourlyPlayCount {
  hour: string;
  count: number;
}

const UNAVAILABLE = "—";

function DeviceReportDetail({
  deviceName,
  facilityName,
  history,
  from,
  to,
  onBack,
}: DeviceReportDetailProps) {
  const { setActions } = useActionPanel();

  const [startDate, setStartDate] = useState<Dayjs | null>(() =>
    from ? dayjs(from) : null,
  );

  const [endDate, setEndDate] = useState<Dayjs | null>(() =>
    to ? dayjs(to) : null,
  );

  const [startTime, setStartTime] = useState<Dayjs | null>(null);

  const [endTime, setEndTime] = useState<Dayjs | null>(null);

  const start = useMemo(() => {
    if (!startDate) {
      return Number.NEGATIVE_INFINITY;
    }

    const date = startDate.format("YYYY-MM-DD");
    const time = startTime ? startTime.format("HH:mm:ss") : "00:00:00";

    return Date.parse(`${date}T${time}.000Z`);
  }, [startDate, startTime]);

  const end = useMemo(() => {
    if (!endDate) {
      return Number.POSITIVE_INFINITY;
    }

    const date = endDate.format("YYYY-MM-DD");
    const time = endTime ? endTime.format("HH:mm:ss") : "23:59:59";

    return Date.parse(`${date}T${time}.999Z`);
  }, [endDate, endTime]);

  const invalidRange = Number.isNaN(start) || Number.isNaN(end) || start > end;

  const entries = useMemo(() => {
    if (!history || invalidRange) {
      return [];
    }

    return history.filter((entry) => {
      if (!entry.startedAt) {
        return false;
      }

      const timestamp = Date.parse(entry.startedAt);

      if (!Number.isFinite(timestamp)) {
        return false;
      }

      return timestamp >= start && timestamp <= end;
    });
  }, [history, invalidRange, start, end]);

  const hourlyCounts = useMemo<HourlyPlayCount[]>(() => {
    const hours: HourlyPlayCount[] = Array.from({ length: 24 }, (_, hour) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      count: 0,
    }));

    entries.forEach((entry) => {
      const startedAt = new Date(entry.startedAt);
      const hour = startedAt.getUTCHours();

      hours[hour].count += 1;
    });

    return hours;
  }, [entries]);

  const validPlayCount =
    history !== null && !invalidRange ? entries.length : null;

  const handleExport = useCallback(() => {
    if (!history || invalidRange || entries.length === 0) {
      return;
    }

    exportToCsv(
      `Lich_su_phat_${dayjs().format("YYYYMMDD_HHmmss")}.csv`,
      [
        "Thiết bị",
        "Cơ sở",
        "Bản tin",
        "Bắt đầu (UTC)",
        "Kết thúc (UTC)",
        "Kết quả",
      ],
      entries.map((entry) => {
        const startedTimestamp = Date.parse(entry.startedAt);

        const endedTimestamp = entry.endedAt ? Date.parse(entry.endedAt) : NaN;

        return [
          deviceName,
          facilityName,
          entry.broadcastName || UNAVAILABLE,
          Number.isFinite(startedTimestamp)
            ? new Date(startedTimestamp).toISOString()
            : "",
          Number.isFinite(endedTimestamp)
            ? new Date(endedTimestamp).toISOString()
            : "",
          entry.playResult || UNAVAILABLE,
        ];
      }),
    );
  }, [history, invalidRange, entries, deviceName, facilityName]);

  useEffect(() => {
    setActions([
      {
        key: "export-device-history",
        icon: <FileInput size={24} color="#f26d21" />,
        tooltip: "Xuất lịch sử phát thiết bị",
        disabled: history === null || invalidRange || entries.length === 0,
        onClick: handleExport,
      },
    ]);

    return () => {
      setActions([]);
    };
  }, [setActions, handleExport, history, invalidRange, entries.length]);
  const handleStartDateChange = (date: Dayjs | null) => {
    setStartDate(date);

    if (!date) {
      setStartTime(null);
    }
  };

  const handleEndDateChange = (date: Dayjs | null) => {
    setEndDate(date);

    if (!date) {
      setEndTime(null);
    }
  };

  return (
    <section className="device-report__performance device-report__detail">
      <div className="device-report__detail-heading">
        <Button
          type="text"
          icon={<ChevronLeft size={20} />}
          aria-label="Quay lại báo cáo thiết bị"
          onClick={onBack}
        />

        <h2>
          Báo cáo của {deviceName} - {facilityName}
        </h2>
      </div>

      <div className="device-report__detail-filters">
        <div
          className="device-report__detail-filter"
          role="group"
          aria-labelledby="device-detail-start">
          <span id="device-detail-start">Chọn thời gian bắt đầu (UTC)</span>

          <div className="device-report__detail-pickers">
            <AppTimePicker
              aria-label="Giờ bắt đầu (UTC)"
              width="100%"
              value={startTime}
              onChange={setStartTime}
              disabled={!startDate}
            />

            <AppDatePicker
              aria-label="Ngày bắt đầu (UTC)"
              width="100%"
              value={startDate}
              onChange={handleStartDateChange}
            />
          </div>
        </div>

        <div
          className="device-report__detail-filter"
          role="group"
          aria-labelledby="device-detail-end">
          <span id="device-detail-end">Chọn thời gian kết thúc (UTC)</span>

          <div className="device-report__detail-pickers">
            <AppTimePicker
              aria-label="Giờ kết thúc (UTC)"
              width="100%"
              value={endTime}
              onChange={setEndTime}
              disabled={!endDate}
            />

            <AppDatePicker
              aria-label="Ngày kết thúc (UTC)"
              width="100%"
              value={endDate}
              onChange={handleEndDateChange}
            />
          </div>
        </div>
      </div>

      {invalidRange && (
        <Alert
          type="error"
          showIcon
          title="Thời gian kết thúc phải bằng hoặc sau thời gian bắt đầu"
        />
      )}

      {history === null && (
        <Alert
          type="warning"
          showIcon
          title="Không tải được lịch sử phát"
          description="Dữ liệu lịch sử phát chưa khả dụng. Không thể xác định số lượt phát thực tế của thiết bị."
        />
      )}

      <div className="device-report__metrics">
        <ReportMetricCard
          label="Tổng số lần phát"
          value={validPlayCount}
          icon={<MapPin size={72} />}
        />

        <ReportMetricCard
          label="Tổng media phát"
          value={null}
          icon={<MapPin size={72} />}
        />

        <ReportMetricCard
          label="Tổng dung lượng ghi nhận lịch sử"
          value={null}
          icon={<MapPin size={72} />}
        />
      </div>

      <div className="device-report__detail-charts">
        <section className="device-report__history-chart">
          <h2>Số lượt phát theo khung giờ (UTC)</h2>

          {history && !invalidRange && entries.length > 0 ? (
            <div className="device-report__history-chart-content">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart
                  data={hourlyCounts}
                  margin={{
                    top: 14,
                    right: 20,
                    bottom: 4,
                    left: 0,
                  }}>
                  <CartesianGrid stroke="#e5e5e5" strokeDasharray="3 3" />

                  <XAxis dataKey="hour" minTickGap={15} fontSize={12} />

                  <YAxis allowDecimals={false} width={36} fontSize={12} />

                  <Tooltip
                    formatter={(value) => [
                      Number(value).toLocaleString("vi-VN"),
                      "Số lượt phát",
                    ]}
                  />

                  <Line
                    type="linear"
                    dataKey="count"
                    name="Số lượt phát"
                    stroke="#777dfa"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : history && !invalidRange ? (
            <Empty description="Không có lượt phát trong khoảng thời gian đã chọn" />
          ) : (
            <Empty description="Chưa có dữ liệu biểu đồ lượt phát" />
          )}
        </section>

        <section className="device-report__history-chart">
          <h2>Biểu đồ số băng thông sử dụng theo thời gian</h2>

          <div className="device-report__history-chart-empty">
            <Empty description="Backend chưa cung cấp số liệu băng thông sử dụng theo thiết bị" />
          </div>
        </section>

        <section className="device-report__history-chart">
          <h2>Số media theo dung lượng phát trên thiết bị</h2>

          <div className="device-report__history-chart-empty">
            <Empty description="API lịch sử phát chưa cung cấp dung lượng Media đã phát" />
          </div>
        </section>
      </div>

      <p className="device-report__detail-note">
        Số lượt phát được tính theo bản ghi lịch sử có thời gian bắt đầu hợp lệ,
        chưa phân biệt kết quả thành công hoặc thất bại. Bộ lọc và biểu đồ sử
        dụng múi giờ UTC. Các chỉ tiêu Media và băng thông chưa có dữ liệu API
        phù hợp nên không hiển thị số liệu minh họa.
      </p>
    </section>
  );
}

export default DeviceReportDetail;
