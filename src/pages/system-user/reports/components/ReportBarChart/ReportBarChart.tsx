import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

import "./ReportBarChart.css";

export interface ReportBarData {
  name: string;
  [key: string]: string | number | null;
}

export interface ReportBarSeries {
  dataKey: string;
  name: string;
  color: string;
  stackId?: string;
}

interface ReportBarChartProps {
  data: ReportBarData[];
  series: ReportBarSeries[];
  stacked?: boolean;
  loading?: boolean;
  loadFailed?: boolean;
  hasData?: boolean;
  emptyMessage?: string;
  height?: number;
  barSize?: number;
  yAxisWidth?: number;
  legendWidth?: number;
  allowDecimals?: boolean;
  valueFormatter?: (value: number) => string;
  axisFormatter?: (value: number) => string;
  labelFormatter?: (value: string) => string;
}

function ReportBarChart({
  data,
  series,
  stacked = false,
  loading = false,
  loadFailed = false,
  hasData,
  emptyMessage = "Chưa có dữ liệu thống kê",
  height = 280,
  barSize = 30,
  yAxisWidth = 40,
  legendWidth = 120,
  allowDecimals = false,
  valueFormatter,
  axisFormatter,
  labelFormatter,
}: ReportBarChartProps) {
  const hasChartData = hasData ?? data.length > 0;

  if (loading || loadFailed || !hasChartData) {
    return (
      <div className="system-report-bar-chart" style={{ height }}>
        <div className="system-report-bar-chart__empty">
          {loading
            ? "Đang tải dữ liệu..."
            : loadFailed
              ? "Không thể tải dữ liệu"
              : emptyMessage}
        </div>
      </div>
    );
  }

  return (
    <div className="system-report-bar-chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          barSize={barSize}
          margin={{
            top: 10,
            right: 8,
            left: 0,
            bottom: 10,
          }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#E0E0E0"
            vertical={false}
          />

          <XAxis
            dataKey="name"
            tick={{
              fontSize: 12,
              fill: "#666666",
            }}
            tickFormatter={(value) =>
              labelFormatter ? labelFormatter(String(value)) : String(value)
            }
          />

          <YAxis
            width={yAxisWidth}
            allowDecimals={allowDecimals}
            tick={{
              fontSize: 12,
              fill: "#666666",
            }}
            tickFormatter={(value) =>
              axisFormatter ? axisFormatter(Number(value)) : String(value)
            }
          />

          <Tooltip
            formatter={(value, name) => {
              if (value === null || value === undefined) {
                return ["—", name];
              }

              return [
                valueFormatter
                  ? valueFormatter(Number(value))
                  : Number(value).toLocaleString("vi-VN"),
                name,
              ];
            }}
          />

          <Legend
            layout="vertical"
            align="right"
            verticalAlign="top"
            iconType="square"
            iconSize={12}
            wrapperStyle={{
              width: legendWidth,
              fontSize: 12,
              paddingLeft: 12,
              lineHeight: "18px",
            }}
          />

          {series.map((item) => (
            <Bar
              key={item.dataKey}
              dataKey={item.dataKey}
              name={item.name}
              fill={item.color}
              stackId={item.stackId ?? (stacked ? "total" : undefined)}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default ReportBarChart;
