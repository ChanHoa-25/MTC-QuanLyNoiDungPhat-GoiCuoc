import { useEffect, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { ArrowRight } from "lucide-react";

import AppFilter, {
  AppFilterField,
} from "../../../../components/common/AppFilter";
import AppTimePicker from "../../../../components/common/AppTimePicker";
import AppDatePicker from "../../../../components/common/AppDatePicker";
import AppSelect from "../../../../components/common/AppSelect";
import AppSearch from "../../../../components/common/AppSearch";
import AppTable from "../../../../components/common/AppTable";
import AppStatusTag from "../../../../components/common/AppStatusTag";
import AppButton from "../../../../components/common/AppButton";
import { invoiceApi } from "../../../../api/invoiceApi";
import type { Invoice } from "../../../../api/invoiceApi";

import PackageHistoryStats from "../PackageHistoryStats/PackageHistoryStats";

import type {
  PackageHistoryItem,
  PaymentStatus,
} from "../types/packageHistory.types";

import "./PackageHistory.css";

const PAGE_SIZE = 10;

const ALL_OPTIONS = [{ label: "Tất cả", value: "ALL" }];

const PAYMENT_STATUS_OPTIONS = [
  { label: "Tất cả", value: "ALL" },
  { label: "Đã thanh toán", value: "success" },
  { label: "Đã hủy", value: "cancelled" },
  { label: "Đang xử lý", value: "processing" },
  { label: "Chờ thanh toán", value: "pending" },
];

const paymentLabels: Record<PaymentStatus, string> = {
  success: "Đã thanh toán",
  cancelled: "Đã hủy",
  processing: "Đang xử lý",
  pending: "Chờ thanh toán",
  unknown: "—",
};

const paymentVariants: Record<
  PaymentStatus,
  "green" | "yellow" | "red" | "gray"
> = {
  success: "green",
  cancelled: "yellow",
  processing: "gray",
  pending: "yellow",
  unknown: "gray",
};

const toPaymentStatus = (status: string): PaymentStatus => {
  switch (status?.trim()) {
    case "Đã thanh toán":
      return "success";
    case "Đã hủy":
      return "cancelled";
    case "Đang xử lý":
      return "processing";
    case "Chờ thanh toán":
      return "pending";
    default:
      return "unknown";
  }
};

const toHistoryRow = (invoice: Invoice): PackageHistoryItem => ({
  id: invoice.id,
  identifier: invoice.invoiceCode || "—",
  organizationId: invoice.organizationId,
  organization: invoice.organizationName || "—",
  renewedAt: invoice.paidAt ?? "",
  capacity: "—",
  duration: "—",
  effectivePeriod: "—",
  price: invoice.amountDue,
  payer: "—",
  paymentMethod: invoice.paymentMethod || "—",
  paymentStatus: toPaymentStatus(invoice.status),
});

const moneyFormatter = new Intl.NumberFormat("vi-VN");
const formatMoney = (value: number) => `${moneyFormatter.format(value)} VND`;

const formatDateTime = (value: string) => {
  const date = dayjs(value);

  return value && date.isValid() ? date.format("DD/MM/YYYY HH:mm:ss") : "—";
};

const getPaymentBoundary = (
  date: Dayjs | null,
  time: Dayjs | null,
  edge: "start" | "end",
): Dayjs | null => {
  if (!date?.isValid()) return null;

  if (!time?.isValid()) {
    return edge === "start" ? date.startOf("day") : date.endOf("day");
  }

  const minute = date.startOf("day").hour(time.hour()).minute(time.minute());
  return edge === "start" ? minute : minute.endOf("minute");
};

const columns: ColumnsType<PackageHistoryItem> = [
  {
    title: "Mã hóa đơn",
    dataIndex: "identifier",
    key: "identifier",
    width: 130,
  },
  {
    title: "Tên tổ chức",
    dataIndex: "organization",
    key: "organization",
    width: 190,
  },
  {
    title: "Thời gian gia hạn",
    dataIndex: "renewedAt",
    key: "renewedAt",
    width: 170,
    render: (value: string) => formatDateTime(value),
  },
  {
    title: "Dung lượng",
    dataIndex: "capacity",
    key: "capacity",
    width: 110,
  },
  {
    title: "Thời hạn",
    dataIndex: "duration",
    key: "duration",
    width: 110,
  },
  {
    title: "Thời gian hiệu lực",
    dataIndex: "effectivePeriod",
    key: "effectivePeriod",
    width: 210,
  },
  {
    title: "Số tiền phải trả",
    dataIndex: "price",
    key: "price",
    width: 145,
    render: (value: number) => formatMoney(value),
  },
  {
    title: "Người thanh toán",
    dataIndex: "payer",
    key: "payer",
    width: 160,
  },
  {
    title: "Phương thức",
    dataIndex: "paymentMethod",
    key: "paymentMethod",
    width: 150,
  },
  {
    title: "Trạng thái thanh toán",
    dataIndex: "paymentStatus",
    key: "paymentStatus",
    width: 185,
    render: (status: PaymentStatus) => (
      <AppStatusTag
        type="status"
        variant={paymentVariants[status]}
        label={paymentLabels[status]}
      />
    ),
  },
];

function PackageHistory() {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [rows, setRows] = useState<PackageHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [reloadKey, setReloadKey] = useState(0);
  const [organizationFilter, setOrganizationFilter] = useState("ALL");
  const [keyword, setKeyword] = useState("");
  const [fromDate, setFromDate] = useState<Dayjs | null>(null);
  const [fromTime, setFromTime] = useState<Dayjs | null>(null);
  const [toDate, setToDate] = useState<Dayjs | null>(null);
  const [toTime, setToTime] = useState<Dayjs | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setLoadError("");

    void invoiceApi
      .getAll({ transactionType: "Gia hạn" }, controller.signal)
      .then((invoices) => {
        if (!controller.signal.aborted) {
          setRows(invoices.map(toHistoryRow));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRows([]);
          setLoadError("Không thể tải lịch sử gia hạn gói cước.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [reloadKey]);

  const filtersDisabled = loading || !!loadError;
  const organizations = new Map<string, string>();
  for (const row of rows) {
    if (row.organizationId) organizations.set(row.organizationId, row.organization);
  }
  const organizationOptions = [
    ...ALL_OPTIONS,
    ...Array.from(organizations, ([value, label]) => ({ label, value })).sort(
      (a, b) => a.label.localeCompare(b.label, "vi"),
    ),
  ];

  const start = getPaymentBoundary(fromDate, fromTime, "start");
  const end = getPaymentBoundary(toDate, toTime, "end");
  const invalidRange = start !== null && end !== null && start.isAfter(end);
  const search = keyword.trim().toLocaleLowerCase("vi");
  const visibleRows = invalidRange ? [] : rows.filter((row) => {
    if (statusFilter !== "ALL" && row.paymentStatus !== statusFilter) return false;
    if (organizationFilter !== "ALL" && row.organizationId !== organizationFilter) return false;
    if (search && ![row.identifier, row.organization].some((value) => value.toLocaleLowerCase("vi").includes(search))) return false;
    if (!start && !end) return true;
    if (!row.renewedAt) return false;

    const paidAt = dayjs(row.renewedAt);
    return paidAt.isValid() &&
      (!start || !paidAt.isBefore(start)) &&
      (!end || !paidAt.isAfter(end));
  });

  const paidRows = rows.filter((row) => row.paymentStatus === "success");
  const totalPaidInvoiceAmount = paidRows.every((row) => Number.isFinite(row.price))
    ? moneyFormatter.format(paidRows.reduce((total, row) => total + row.price, 0))
    : "—";

  const handleRetry = () => {
    setCurrentPage(1);
    setLoading(true);
    setLoadError("");
    setReloadKey((key) => key + 1);
  };

  return (
    <div className="package-history">
      <h2 className="package-history-title">Lịch sử gia hạn gói cước</h2>

      <PackageHistoryStats
        totalTransactions={loading || loadError ? "—" : String(rows.length)}
        totalPaidInvoiceAmount={filtersDisabled ? "—" : totalPaidInvoiceAmount}
      />

      <AppFilter
        className="package-history-filters"
        showActions={false}
        gap={16}>
        <AppFilterField width="auto" className="package-history-filter-date">
          <label className="package-history-filter-label">
            Thời gian thanh toán
          </label>

          <div className="package-history-date-range">
            <div className="package-history-date-group">
              <AppTimePicker
                width={110}
                value={fromTime}
                format="HH:mm"
                placeholder="00:00"
                allowClear
                disabled={filtersDisabled || !fromDate}
                onChange={(value) => {
                  setFromTime(value);
                  setCurrentPage(1);
                }}
              />

              <AppDatePicker
                width={150}
                value={fromDate}
                placeholder="Từ ngày"
                allowClear
                disabled={filtersDisabled}
                onChange={(value) => {
                  setFromDate(value);
                  if (!value) setFromTime(null);
                  setCurrentPage(1);
                }}
              />
            </div>

            <ArrowRight size={18} className="package-history-date-arrow" />

            <div className="package-history-date-group">
              <AppTimePicker
                width={110}
                value={toTime}
                format="HH:mm"
                placeholder="23:59"
                allowClear
                disabled={filtersDisabled || !toDate}
                onChange={(value) => {
                  setToTime(value);
                  setCurrentPage(1);
                }}
              />

              <AppDatePicker
                width={150}
                value={toDate}
                placeholder="Đến ngày"
                allowClear
                disabled={filtersDisabled}
                onChange={(value) => {
                  setToDate(value);
                  if (!value) setToTime(null);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
        </AppFilterField>

        <AppFilterField width="auto" className="package-history-filter-select">
          <label className="package-history-filter-label">Tổ chức</label>

          <AppSelect
            width="100%"
            value={organizationFilter}
            options={organizationOptions}
            disabled={filtersDisabled}
            onChange={(value) => {
              setOrganizationFilter(String(value ?? "ALL"));
              setCurrentPage(1);
            }}
          />
        </AppFilterField>

        <AppFilterField width="auto" className="package-history-filter-select">
          <label className="package-history-filter-label">Dung lượng</label>

          <AppSelect width="100%" value="ALL" options={ALL_OPTIONS} disabled />
        </AppFilterField>

        <AppFilterField width="auto" className="package-history-filter-select">
          <label className="package-history-filter-label">
            Trạng thái thanh toán
          </label>

          <AppSelect
            width="100%"
            value={statusFilter}
            options={PAYMENT_STATUS_OPTIONS}
            disabled={filtersDisabled}
            onChange={(value) => {
              setStatusFilter(String(value ?? "ALL"));
              setCurrentPage(1);
            }}
          />
        </AppFilterField>

        <AppFilterField width="auto" className="package-history-filter-search">
          <label className="package-history-filter-label">Từ khóa</label>

          <AppSearch
            width="100%"
            placeholder="Mã hóa đơn hoặc tên tổ chức"
            value={keyword}
            disabled={filtersDisabled}
            onChange={(value) => {
              setKeyword(value);
              setCurrentPage(1);
            }}
          />
        </AppFilterField>
      </AppFilter>

      <div className="package-history-table-area">
        {invalidRange && !filtersDisabled && (
          <div className="package-history-notice" role="alert">
            Thời gian kết thúc không được trước thời gian bắt đầu.
          </div>
        )}

        {loadError && (
          <div className="package-history-notice">
            <p role="alert">{loadError}</p>
            <AppButton variant="outline" onClick={handleRetry}>
              Thử lại
            </AppButton>
          </div>
        )}

        <AppTable<PackageHistoryItem>
          className="package-history-table"
          rowKey="id"
          columns={columns}
          dataSource={visibleRows}
          loading={loading}
          locale={{
            emptyText: loading
              ? "Đang tải lịch sử gia hạn…"
              : loadError
                ? "Không thể hiển thị dữ liệu"
                : rows.length === 0
                  ? "Chưa có giao dịch gia hạn"
                  : "Không có giao dịch khớp bộ lọc",
          }}
          scroll={{ x: "max-content" }}
          pagination={{
            current: currentPage,
            pageSize,
            total: visibleRows.length,
            onChange: (page, size) => {
              setCurrentPage(size === pageSize ? page : 1);
              setPageSize(size);
            },
          }}
        />
      </div>
    </div>
  );
}

export default PackageHistory;
