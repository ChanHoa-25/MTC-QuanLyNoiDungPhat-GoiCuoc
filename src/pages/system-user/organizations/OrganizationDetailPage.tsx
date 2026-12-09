import React, { useEffect, useMemo, useState } from "react";
import type { ColumnsType } from "antd/es/table";
import type { DateRangeValue } from "../../../components/common/AppDateRangePicker";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { Alert, Button, message } from "antd";
import { X } from "lucide-react";
import AppConfirmModal from "../../../components/common/AppConfirmModal";

import "./OrganizationDetailPage.css";

import AppButton from "../../../components/common/AppButton";
import AppStatusTag from "../../../components/common/AppStatusTag";
import AppTable from "../../../components/common/AppTable";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import AppSearch from "../../../components/common/AppSearch";

import type {
  OrganizationItem,
  TransactionRecord,
} from "./types/organization.types";

import { userApi } from "../../../api/userApi";
import { invoiceApi, getInvoiceError, type Invoice } from "../../../api/invoiceApi";
import { systemSettingApi } from "../../../api/systemSettingApi";
import {
  subscriptionApi,
  type PackageChangeItem,
} from "../../../api/subscriptionApi";

dayjs.extend(customParseFormat);

interface OrganizationAccountInfo {
  fullName: string;
  username: string;
  email: string;
  phone: string;
  timezone: string;
}

interface OrganizationPackageInfo {
  storageGB: number | null;
  effectiveDate: string;
  expiryDate: string;
  remainingDays: number | null;
  isActive: boolean | null;
  autoRenew: boolean | null;
}
interface PendingPackageInfo {
  change: PackageChangeItem;
  storageGB: number | null;
  effectiveDate: string;
  expiryDate: string;
  durationMonths: number | null;
  remainingDays: number | null;
}

interface Props {
  org: OrganizationItem;
  onBack: () => void;
  onEdit: () => void;
  onChangePackage: () => void;
  onOpenInvoice: (invoice: Invoice) => void;
  invoiceReloadKey: number;
}

type TransactionStatusVariant = "green" | "orange" | "blue" | "red";

const statusVariantMap: Record<string, TransactionStatusVariant> = {
  success: "green",
  cancelled: "orange",
  pending: "blue",
  failed: "red",
};

const transactionColumns: ColumnsType<TransactionRecord> = [
  {
    title: "Thời gian gia hạn",
    dataIndex: "time",
    key: "time",
    width: 160,
  },
  {
    title: "Dung lượng",
    dataIndex: "storage",
    key: "storage",
    width: 90,
  },
  {
    title: "Thời gian hiệu lực",
    dataIndex: "validity",
    key: "validity",
    width: 180,
  },
  {
    title: "Giá gói cước",
    dataIndex: "price",
    key: "price",
    width: 115,
  },
  {
    title: "Người gia hạn",
    dataIndex: "handler",
    key: "handler",
    width: 125,
  },
  {
    title: "Số điện thoại",
    dataIndex: "phone",
    key: "phone",
    width: 115,
  },
  {
    title: "Trạng thái",
    dataIndex: "status",
    key: "status",
    width: 120,
    render: (status: string, record: TransactionRecord) => (
      <AppStatusTag
        type="status"
        variant={statusVariantMap[status] ?? "gray"}
        label={record.statusLabel}
      />
    ),
  },
  {
    title: "Phương thức",
    dataIndex: "method",
    key: "method",
    width: 120,
  },
];

const OrganizationDetailPage: React.FC<Props> = ({
  org,
  onEdit,
  onChangePackage,
  onOpenInvoice,
  invoiceReloadKey,
}) => {
  const [dateRange, setDateRange] = useState<DateRangeValue>([null, null]);

  const [keyword, setKeyword] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceRetry, setInvoiceRetry] = useState(0);
  const [invoicePage, setInvoicePage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingInvoices(true);
    setInvoiceError("");
    void invoiceApi.getAll({ organizationId: org.id }, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setInvoices(rows.filter((invoice) => invoice.organizationId === org.id));
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setInvoices([]);
          setInvoiceError(getInvoiceError(cause, "Không thể tải lịch sử giao dịch."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingInvoices(false);
      });

    return () => controller.abort();
  }, [org.id, invoiceReloadKey, invoiceRetry]);

  const [accountInfo, setAccountInfo] =
    useState<OrganizationAccountInfo | null>(null);

  const [loadingAccount, setLoadingAccount] = useState(true);

  const [packageInfo, setPackageInfo] =
    useState<OrganizationPackageInfo | null>(null);

  const [loadingPackage, setLoadingPackage] = useState(true);
  const [pendingPackage, setPendingPackage] =
    useState<PendingPackageInfo | null>(null);

  const [loadingPending, setLoadingPending] = useState(true);

  const [pendingLoadError, setPendingLoadError] = useState(false);

  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const [cancellingPackage, setCancellingPackage] = useState(false);

  const [packageReloadKey, setPackageReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchPackageInfo = async () => {
      setLoadingPackage(true);
      setPackageInfo(null);

      try {
        if (!org.subscriptionId) return;

        const subscription = await subscriptionApi.getSubscriptionById(
          org.subscriptionId,
        );

        if (
          subscription.id !== org.subscriptionId ||
          subscription.organizationId !== org.id
        ) {
          return;
        }

        const packages = subscription.packageId
          ? await subscriptionApi.getPackages()
          : [];

        const selectedPackage = packages.find(
          (item) => item.id === subscription.packageId,
        );

        const startDate = subscription.startDate
          ? dayjs(subscription.startDate)
          : null;

        const endDate = subscription.endDate
          ? dayjs(subscription.endDate)
          : null;

        const storageGB = subscription.packageId
          ? (selectedPackage?.maxStorageGB ?? null)
          : (subscription.customStorageGB ?? null);

        if (!cancelled) {
          setPackageInfo({
            storageGB,

            effectiveDate: startDate?.isValid()
              ? startDate.format("DD/MM/YYYY")
              : "—",

            expiryDate: endDate?.isValid() ? endDate.format("DD/MM/YYYY") : "—",

            remainingDays: endDate?.isValid()
              ? Math.max(
                  0,
                  endDate.startOf("day").diff(dayjs().startOf("day"), "day"),
                )
              : null,

            isActive: selectedPackage?.isActive ?? null,

            autoRenew:
              typeof subscription.autoRenew === "boolean"
                ? subscription.autoRenew
                : null,
          });
        }
      } catch {
        if (!cancelled) {
          setPackageInfo(null);
        }
      } finally {
        if (!cancelled) {
          setLoadingPackage(false);
        }
      }
    };

    void fetchPackageInfo();

    return () => {
      cancelled = true;
    };
  }, [org]);

  useEffect(() => {
    let cancelled = false;

    const fetchPendingPackage = async () => {
      setLoadingPending(true);
      setPendingLoadError(false);
      setPendingPackage(null);
      setCancelConfirmOpen(false);

      try {
        if (!org.subscriptionId) return;

        const changes = await subscriptionApi.getPackageChanges(
          org.subscriptionId,
        );

        const pendingChange = changes.find(
          (item) =>
            item.subscriptionId === org.subscriptionId &&
            item.status === "Đã đặt",
        );

        if (!pendingChange || cancelled) return;

        const packages = pendingChange.newPackageId
          ? await subscriptionApi.getPackages()
          : [];

        const newPackage = packages.find(
          (item) => item.id === pendingChange.newPackageId,
        );

        const storageGB = newPackage?.maxStorageGB ?? null;

        const durationMonths = newPackage?.durationMonths ?? null;

        const effectiveDate = dayjs(pendingChange.effectiveAt);

        const expiryDate =
          effectiveDate.isValid() &&
          durationMonths != null &&
          durationMonths > 0
            ? effectiveDate
                .add(durationMonths, "month")
                .add(pendingChange.bonusDays ?? 0, "day")
            : null;

        const remainingDays = expiryDate?.isValid()
          ? Math.max(
              0,
              expiryDate
                .startOf("day")
                .diff(effectiveDate.startOf("day"), "day"),
            )
          : null;

        if (!cancelled) {
          setPendingPackage({
            change: pendingChange,
            storageGB,

            effectiveDate: effectiveDate.isValid()
              ? effectiveDate.format("DD/MM/YYYY")
              : "—",

            expiryDate:
              durationMonths === 0
                ? "Không thời hạn"
                : expiryDate?.isValid()
                  ? expiryDate.format("DD/MM/YYYY")
                  : "—",

            remainingDays,
            durationMonths,
          });
        }
      } catch {
        if (!cancelled) {
          setPendingLoadError(true);
        }
      } finally {
        if (!cancelled) {
          setLoadingPending(false);
        }
      }
    };

    void fetchPendingPackage();

    return () => {
      cancelled = true;
    };
  }, [org, packageReloadKey]);

  useEffect(() => {
    let cancelled = false;

    const fetchAccountInfo = async () => {
      setLoadingAccount(true);
      setAccountInfo(null);

      try {
        const users = await userApi.getAll({
          OrganizationId: org.id,
          Page: 1,
          PageSize: 100,
        });

        const administrators = users.items.filter(
          (user) =>
            user.organizationId === org.id &&
            user.roleCode === "ADMINISTRATOR" &&
            !user.facilityId,
        );

        if (users.totalPages > 1 || administrators.length !== 1) {
          return;
        }

        const representative = administrators[0];

        let timezone = "";

        try {
          const [setting, timezones] = await Promise.all([
            systemSettingApi.getUserPersonalSetting(representative.id),
            systemSettingApi.getTimezones(),
          ]);

          if (setting.userId === representative.id) {
            timezone =
              timezones.find((item) => item.id === setting.timezone)
                ?.displayName ??
              setting.timezone ??
              "";
          }
        } catch {
          timezone = "";
        }

        if (!cancelled) {
          setAccountInfo({
            fullName: representative.fullName ?? "",
            username: representative.username ?? "",
            email: representative.email ?? "",
            phone: representative.phoneNumber ?? "",
            timezone,
          });
        }
      } catch {
        if (!cancelled) {
          setAccountInfo(null);
        }
      } finally {
        if (!cancelled) {
          setLoadingAccount(false);
        }
      }
    };

    void fetchAccountInfo();

    return () => {
      cancelled = true;
    };
  }, [org]);

  const displayAccountValue = (value?: string) => {
    if (loadingAccount) return "Đang tải...";

    return value?.trim() || "—";
  };

  const handleCancelPackageChange = async () => {
    if (!pendingPackage || !org.subscriptionId || cancellingPackage) {
      return;
    }

    if (pendingPackage.change.subscriptionId !== org.subscriptionId) {
      message.error("Thông tin lịch thay đổi gói không hợp lệ");
      return;
    }

    setCancellingPackage(true);

    try {
      await subscriptionApi.cancelPackageChange(
        org.subscriptionId,
        pendingPackage.change.id,
      );

      message.success("Hủy lịch thay đổi gói cước thành công");

      setCancelConfirmOpen(false);
      setPendingPackage(null);
      setLoadingPending(true);

      setPackageReloadKey((previous) => previous + 1);
    } catch (error: any) {
      message.error(
        error?.response?.data?.message ||
          error?.message ||
          "Không thể hủy lịch thay đổi gói cước",
      );
    } finally {
      setCancellingPackage(false);
    }
  };

  const dateFormatter = useMemo(() => new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }), []);
  const dateKeyFormatter = useMemo(() => new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  }), []);
  const invoiceById = useMemo(() => new Map(invoices.map((row) => [row.id, row])), [invoices]);
  const filteredTransactions: TransactionRecord[] = useMemo(() => {
    const from = dateRange[0]?.format("YYYY-MM-DD");
    const to = dateRange[1]?.format("YYYY-MM-DD");
    const term = keyword.trim().toLocaleLowerCase("vi-VN");
    return invoices.flatMap((invoice) => {
      const at = new Date(invoice.paidAt ?? invoice.createdAt);
      const validDate = Number.isFinite(at.getTime());
      const dateKey = validDate ? dateKeyFormatter.format(at) : "";
      if (((from || to) && !dateKey) || (from && dateKey < from) || (to && dateKey > to)) return [];
      const searchable = [invoice.invoiceCode, invoice.targetPackageName, invoice.transactionType, invoice.status, invoice.paymentMethod]
        .filter(Boolean).join(" ").toLocaleLowerCase("vi-VN");
      if (term && !searchable.includes(term)) return [];
      const variant = invoice.status === "Đã thanh toán" ? "success"
        : invoice.status === "Đã hủy" ? "cancelled"
        : invoice.status === "Chờ thanh toán" || invoice.status === "Đang xử lý" ? "pending" : "";
      return [{
        id: invoice.id,
        time: validDate ? dateFormatter.format(at) : "—",
        storage: "—",
        validity: "—",
        price: Number.isFinite(invoice.amountDue) ? `${invoice.amountDue.toLocaleString("vi-VN")} VND` : "—",
        handler: "—",
        phone: "—",
        status: variant,
        statusLabel: invoice.status || "—",
        method: invoice.paymentMethod || "—",
      }];
    });
  }, [invoices, dateRange, keyword, dateFormatter, dateKeyFormatter]);

  const historyColumns = useMemo<ColumnsType<TransactionRecord>>(() => transactionColumns.map((column) => {
    if (column.key !== "time") return column;
    return {
      ...column,
      title: "Thời gian giao dịch",
      render: (time: string, record: TransactionRecord) => {
        const invoice = invoiceById.get(record.id);
        if (!invoice) return time;
        return (
          <div>
            <div>{time}</div>
            <Button size="small" type="link" style={{ padding: 0 }} onClick={() => onOpenInvoice(invoice)}>
              {invoice.invoiceCode}
            </Button>
            <div>{invoice.transactionType}</div>
          </div>
        );
      },
    };
  }), [invoiceById, onOpenInvoice]);

  return (
    <div className="org-detail-container">
      <div className="org-detail-grid">
        <section className="org-detail-card org-detail-card--info">
          <div className="org-detail-card-content">
            <h3 className="org-detail-title">Thông tin tổ chức</h3>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Mã định danh tổ chức:</span>

              <span className="org-detail-value">{org.code}</span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Tên tổ chức:</span>

              <span className="org-detail-value">{org.name}</span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Trạng thái:</span>

              <AppStatusTag
                type="status"
                variant={
                  org.status === "green" ||
                  org.status === "orange" ||
                  org.status === "blue" ||
                  org.status === "red" ||
                  org.status === "yellow" ||
                  org.status === "darkRed" ||
                  org.status === "gray" ||
                  org.status === "outlineOrange"
                    ? org.status
                    : "gray"
                }
                label={org.statusLabel || "Chưa xác định"}
              />
            </div>

            <div className="org-detail-info-row org-detail-info-row--storage">
              <span className="org-detail-label">Dung lượng sử dụng:</span>

              <strong>
                {loadingPackage
                  ? "Đang tải..."
                  : `— / ${
                      packageInfo?.storageGB != null
                        ? `${packageInfo.storageGB}GB`
                        : "—"
                    }`}
              </strong>
            </div>

            <div
              className="org-progress-bg"
              title="Chưa có dữ liệu dung lượng đã sử dụng">
              <div className="org-progress-fill" style={{ width: "0%" }} />
            </div>

            <h3 className="org-detail-title org-detail-title--account">
              Thông tin tài khoản
            </h3>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Họ và tên:</span>

              <span className="org-detail-value">
                {displayAccountValue(accountInfo?.fullName)}
              </span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Tên đăng nhập:</span>

              <span className="org-detail-value">
                {displayAccountValue(accountInfo?.username)}
              </span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Email:</span>

              <span className="org-detail-value">
                {displayAccountValue(accountInfo?.email)}
              </span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Số điện thoại:</span>

              <span className="org-detail-value">
                {displayAccountValue(accountInfo?.phone)}
              </span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Ngày sinh:</span>

              <span className="org-detail-value">—</span>
            </div>

            <div className="org-detail-info-row">
              <span className="org-detail-label">Múi giờ:</span>

              <span className="org-detail-value">
                {displayAccountValue(accountInfo?.timezone)}
              </span>
            </div>
          </div>

          <div className="org-detail-actions">
            <AppButton variant="primary" width={136} onClick={onEdit}>
              Chỉnh sửa
            </AppButton>
          </div>
        </section>

        <section className="org-detail-card org-detail-card--package">
          <h3 className="org-detail-title">Thông tin gói cước</h3>

          <div
            className={`org-package-banner ${
              pendingPackage ? "org-package-banner--has-pending" : ""
            }`}>
            <div className="org-package-box">
              <span className="org-package-box-gb">
                {loadingPackage
                  ? "..."
                  : packageInfo?.storageGB != null
                    ? `${packageInfo.storageGB}GB`
                    : "—"}
              </span>

              <div className="org-package-box-info">
                <span className="org-package-box-date">
                  {loadingPackage
                    ? "Đang tải..."
                    : packageInfo
                      ? `${packageInfo.effectiveDate} - ${packageInfo.expiryDate}`
                      : "—"}
                </span>

                <div className="org-package-box-tags">
                  {packageInfo?.remainingDays != null && (
                    <span className="org-package-tag warning">
                      {packageInfo.remainingDays} ngày
                    </span>
                  )}

                  {packageInfo?.isActive === false && (
                    <span className="org-package-tag danger">
                      Ngừng kinh doanh
                    </span>
                  )}
                </div>
              </div>
            </div>

            {loadingPending ? (
              <span className="org-package-loading">Đang tải...</span>
            ) : pendingLoadError ? (
              <button
                type="button"
                className="org-package-retry"
                onClick={() => setPackageReloadKey((previous) => previous + 1)}>
                Tải lại lịch đổi gói
              </button>
            ) : pendingPackage ? (
              <div className="org-package-box org-package-box--pending">
                <span className="org-package-box-gb">
                  {pendingPackage.storageGB != null
                    ? `${pendingPackage.storageGB}GB`
                    : "—"}
                </span>

                <div className="org-package-box-info">
                  <span className="org-package-box-date">
                    {pendingPackage.effectiveDate}
                    {" - "}
                    {pendingPackage.expiryDate}
                  </span>

                  <div className="org-package-box-tags">
                    {pendingPackage.remainingDays != null && (
                      <span className="org-package-tag warning">
                        {pendingPackage.remainingDays} ngày
                      </span>
                    )}

                    {pendingPackage.expiryDate === "Không thời hạn" && (
                      <span className="org-package-tag warning">
                        Không thời hạn
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="org-package-cancel-button"
                  title="Hủy lịch thay đổi gói cước"
                  aria-label="Hủy lịch thay đổi gói cước"
                  disabled={cancellingPackage}
                  onClick={() => setCancelConfirmOpen(true)}>
                  <X size={24} strokeWidth={2} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="org-detail-add-package"
                onClick={onChangePackage}
                disabled={!org.subscriptionId || loadingPackage}
                aria-label="Thay đổi gói cước">
                <span className="org-detail-add-package-icon">+</span>
              </button>
            )}
          </div>

          <h3 className="org-detail-title org-detail-title--history">
            Lịch sử giao dịch
          </h3>

          <div className="org-detail-filter-row">
            <div className="org-detail-filter-date">
              <label className="org-detail-filter-label">
                Thời gian giao dịch
              </label>

              <AppDateRangePicker
                width="100%"
                value={dateRange}
                onChange={(value) => { setDateRange(value); setInvoicePage(1); }}
                startPlaceholder="02/02/2000"
                endPlaceholder="00/00/0000"
              />
            </div>

            <div className="org-detail-filter-search">
              <label className="org-detail-filter-label">Từ khóa</label>

              <AppSearch
                width="100%"
                placeholder="Từ khóa"
                value={keyword}
                onChange={(value) => { setKeyword(value); setInvoicePage(1); }}
              />
            </div>
          </div>

          <div className="org-detail-table-wrapper">
            {invoiceError && (
              <Alert type="error" showIcon message={invoiceError} action={
                <Button size="small" onClick={() => setInvoiceRetry((value) => value + 1)}>Thử lại</Button>
              } />
            )}
            {!invoiceError && (
              <AppTable<TransactionRecord>
                className="org-detail-table"
                columns={historyColumns}
                dataSource={loadingInvoices ? [] : filteredTransactions}
                loading={loadingInvoices}
                locale={{ emptyText: invoices.length ? "Không có giao dịch khớp bộ lọc." : "Chưa có giao dịch." }}
                rowKey="id"
                pagination={{
                  pageSize: 10,
                  current: Math.min(invoicePage, Math.max(1, Math.ceil(filteredTransactions.length / 10))),
                  onChange: setInvoicePage,
                }}
                scroll={{ x: 1025 }}
              />
            )}
          </div>
        </section>
      </div>

      <AppConfirmModal
        open={cancelConfirmOpen && !!pendingPackage}
        type="delete"
        showIcon={false}
        title="Xác nhận hủy gói cước thay đổi"
        description={
          <>
            Gói cước thay đổi{" "}
            {pendingPackage?.storageGB != null
              ? `${pendingPackage.storageGB}GB`
              : "—"}
            /
            {pendingPackage?.durationMonths != null
              ? pendingPackage.durationMonths === 0
                ? "Không thời hạn"
                : pendingPackage.durationMonths % 12 === 0
                  ? `${pendingPackage.durationMonths / 12} năm`
                  : `${pendingPackage.durationMonths} tháng`
              : "—"}{" "}
            sẽ hủy bỏ.
          </>
        }
        confirmText="Đồng ý"
        cancelText="Hủy"
        confirmLoading={cancellingPackage}
        confirmDisabled={!pendingPackage}
        className="org-cancel-package-modal"
        onConfirm={() => {
          void handleCancelPackageChange();
        }}
        onCancel={() => {
          if (!cancellingPackage) {
            setCancelConfirmOpen(false);
          }
        }}
      />
    </div>
  );
};

export default OrganizationDetailPage;
