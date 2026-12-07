import type { ReactNode } from "react";

import "./ReportMetricCard.css";

interface ReportMetricCardProps {
  label: string;
  value: string | number | null;
  icon?: ReactNode;
  tone?: "pink" | "yellow";
}

function ReportMetricCard({
  label,
  value,
  icon,
  tone = "pink",
}: ReportMetricCardProps) {
  return (
    <dl className="report-metric-card" data-tone={tone}>
      <dt className="report-metric-card__label">{label}</dt>
      <dd className="report-metric-card__value">
        {icon && (
          <span className="report-metric-card__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <span
          className="report-metric-card__amount"
          aria-label={value === null ? "Chưa có dữ liệu" : undefined}>
          {value ?? "—"}
        </span>
      </dd>
    </dl>
  );
}

export default ReportMetricCard;
