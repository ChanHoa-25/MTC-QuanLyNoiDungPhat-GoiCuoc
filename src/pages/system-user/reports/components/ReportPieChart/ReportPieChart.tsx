import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

import "./ReportPieChart.css";

export interface ReportPieData {
  id: string;
  name: string;
  value: number;
  color?: string;
}

interface ReportPieChartProps {
  data: ReportPieData[];
  loading?: boolean;
  loadFailed?: boolean;
  emptyMessage?: string;
  height?: number;
  colors?: string[];
  legendWidth?: number;
  minLabelPercent?: number;
  valueFormatter?: (value: number) => string;
  valueName?: string;
}

const DEFAULT_COLORS = [
  "#2E4369",
  "#38952C",
  "#A99BE8",
  "#FFCA45",
  "#80ADF1",
  "#FF8585",
  "#7ED6E8",
  "#F6A86E",
];

function ReportPieChart({
  data,
  loading = false,
  loadFailed = false,
  emptyMessage = "Chưa có dữ liệu thống kê",
  height = 280,
  colors = DEFAULT_COLORS,
  legendWidth = 140,
  minLabelPercent = 3,
  valueFormatter,
  valueName = "Số lượng",
}: ReportPieChartProps) {
  const chartData = data.filter(
    (item) => Number.isFinite(item.value) && item.value > 0,
  );

  const chartColors = colors.length > 0 ? colors : DEFAULT_COLORS;

  if (loading || loadFailed || !chartData.length) {
    return (
      <div
        className="system-report-pie-chart__empty"
        style={{ minHeight: height }}>
        <div className="system-report-pie-chart__empty-ring">—</div>

        <span>
          {loading
            ? "Đang tải dữ liệu..."
            : loadFailed
              ? "Không thể tải dữ liệu"
              : emptyMessage}
        </span>
      </div>
    );
  }

  return (
    <div className="system-report-pie-chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="42%"
            cy="50%"
            outerRadius="85%"
            stroke="none"
            labelLine={false}
            label={({
              cx,
              cy,
              midAngle,
              innerRadius,
              outerRadius,
              percent,
            }) => {
              const angle = Number(midAngle ?? 0);
              const percentage = Number(percent ?? 0);

              if (percentage * 100 < minLabelPercent) {
                return null;
              }

              const radius =
                Number(innerRadius ?? 0) +
                (Number(outerRadius ?? 0) - Number(innerRadius ?? 0)) * 0.65;

              const x =
                Number(cx) + radius * Math.cos((-angle * Math.PI) / 180);

              const y =
                Number(cy) + radius * Math.sin((-angle * Math.PI) / 180);

              return (
                <text
                  x={x}
                  y={y}
                  fill="#FFFFFF"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={16}
                  fontWeight={500}>
                  {(percentage * 100).toFixed(1)}%
                </text>
              );
            }}>
            {chartData.map((item, index) => (
              <Cell
                key={item.id}
                fill={item.color ?? chartColors[index % chartColors.length]}
              />
            ))}
          </Pie>

          <Tooltip
            formatter={(value) => [
              valueFormatter
                ? valueFormatter(Number(value))
                : Number(value).toLocaleString("vi-VN"),
              valueName,
            ]}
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
              lineHeight: "20px",
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export default ReportPieChart;
