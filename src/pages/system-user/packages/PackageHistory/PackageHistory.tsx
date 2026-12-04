import { useState } from "react";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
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

import PackageHistoryStats from "../PackageHistoryStats/PackageHistoryStats";

import type {
  PackageHistoryItem,
  PaymentStatus,
} from "../types/packageHistory.types";

import "./PackageHistory.css";

const PAGE_SIZE = 10;

const EMPTY_PACKAGE_HISTORY: PackageHistoryItem[] = [];

const ALL_OPTIONS = [{ label: "Tất cả", value: "ALL" }];

const PAYMENT_STATUS_OPTIONS = [
  { label: "Tất cả", value: "ALL" },
  { label: "Thành công", value: "success" },
  { label: "Đã hủy", value: "cancelled" },
  { label: "Đang xử lý", value: "processing" },
  { label: "Thất bại", value: "failed" },
];

const paymentLabels: Record<PaymentStatus, string> = {
  success: "Thành công",
  cancelled: "Đã hủy",
  processing: "Đang xử lý",
  failed: "Thất bại",
};

const paymentVariants: Record<
  PaymentStatus,
  "green" | "yellow" | "red" | "gray"
> = {
  success: "green",
  cancelled: "yellow",
  processing: "gray",
  failed: "red",
};

const formatMoney = (value: number) =>
  `${new Intl.NumberFormat("vi-VN").format(value)} VND`;

const formatDateTime = (value: string) => {
  const date = dayjs(value);

  return value && date.isValid() ? date.format("DD/MM/YYYY HH:mm:ss") : "—";
};

const columns: ColumnsType<PackageHistoryItem> = [
  {
    title: "Mã định danh",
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
    title: "Giá gói cước",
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

  return (
    <div className="package-history">
      <h2 className="package-history-title">Lịch sử gia hạn gói cước</h2>

      <PackageHistoryStats totalTransactions="—" totalRevenue="—" />

      <AppFilter
        className="package-history-filters"
        showActions={false}
        gap={16}>
        <AppFilterField width="auto" className="package-history-filter-date">
          <label className="package-history-filter-label">
            Thời gian gia hạn
          </label>

          <div className="package-history-date-range">
            <div className="package-history-date-group">
              <AppTimePicker
                width={110}
                value={null}
                format="HH:mm"
                placeholder="00:00"
                disabled
              />

              <AppDatePicker
                width={150}
                value={null}
                placeholder="Từ ngày"
                disabled
              />
            </div>

            <ArrowRight size={18} className="package-history-date-arrow" />

            <div className="package-history-date-group">
              <AppTimePicker
                width={110}
                value={null}
                format="HH:mm"
                placeholder="00:00"
                disabled
              />

              <AppDatePicker
                width={150}
                value={null}
                placeholder="Đến ngày"
                disabled
              />
            </div>
          </div>
        </AppFilterField>

        <AppFilterField width="auto" className="package-history-filter-select">
          <label className="package-history-filter-label">Tổ chức</label>

          <AppSelect width="100%" value="ALL" options={ALL_OPTIONS} disabled />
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
            value="ALL"
            options={PAYMENT_STATUS_OPTIONS}
            disabled
          />
        </AppFilterField>

        <AppFilterField width="auto" className="package-history-filter-search">
          <label className="package-history-filter-label">Từ khóa</label>

          <AppSearch
            width="100%"
            placeholder="Nhập từ khóa"
            value=""
            disabled
          />
        </AppFilterField>
      </AppFilter>

      <div className="package-history-table-area">
        <div className="package-history-notice">
          Chưa thể tải lịch sử thanh toán do hệ thống chưa cung cấp API truy vấn
          giao dịch gói cước.
        </div>

        <AppTable<PackageHistoryItem>
          className="package-history-table"
          rowKey="id"
          columns={columns}
          dataSource={EMPTY_PACKAGE_HISTORY}
          scroll={{ x: "max-content" }}
          serverSidePagination
          pagination={{
            current: currentPage,
            pageSize,
            total: 0,
            onChange: (page, size) => {
              setCurrentPage(page);
              setPageSize(size);
            },
          }}
        />
      </div>
    </div>
  );
}

export default PackageHistory;
