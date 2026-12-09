import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Descriptions, Spin, message } from "antd";
import AppConfirmModal from "../../../../components/common/AppConfirmModal";
import {
  invoiceApi,
  getInvoiceError,
  type Invoice,
} from "../../../../api/invoiceApi";
import { organizationApi } from "../../../../api/organizationApi";

interface Props {
  invoiceId: string;
  organizationId: string;
  allowConfirm: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const money = (amount: number) => `${amount.toLocaleString("vi-VN")} VND`;

export default function OrganizationInvoiceModal({
  invoiceId,
  organizationId,
  allowConfirm,
  onClose,
  onUpdated,
}: Props) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [received, setReceived] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setInvoice(null);
    setReceived(false);
    void invoiceApi
      .getById(invoiceId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (
          result.id !== invoiceId ||
          result.organizationId !== organizationId
        ) {
          throw new Error("Hóa đơn không thuộc tổ chức đang xem.");
        }
        setInvoice(result);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(getInvoiceError(cause, "Không thể tải hóa đơn."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [invoiceId, organizationId, reloadKey]);

  const canConfirm =
    allowConfirm &&
    invoice?.transactionType === "Gia hạn" &&
    (invoice.status === "Chờ thanh toán" || invoice.status === "Đang xử lý") &&
    invoice.paymentMethod === "Chuyển khoản ngân hàng";

  const handleConfirm = async () => {
    if (saving) return;
    if (!canConfirm) {
      onClose();
      return;
    }
    if (!received || !invoice) return;
    setSaving(true);
    setError("");
    try {
      const org = await organizationApi.getById(organizationId);
      if (
        !org.success ||
        !org.data?.status ||
        org.data.id !== organizationId ||
        /hủy|cancel/i.test(org.data.status)
      ) {
        throw new Error("Tổ chức không còn đủ điều kiện xác nhận gia hạn.");
      }
      const current = await invoiceApi.getById(invoice.id);
      if (
        current.id !== invoice.id ||
        current.organizationId !== organizationId ||
        current.amountDue !== invoice.amountDue ||
        current.transactionType !== "Gia hạn" ||
        current.paymentMethod !== invoice.paymentMethod ||
        current.status !== invoice.status
      ) {
        setReloadKey((value) => value + 1);
        message.warning(
          "Hóa đơn đã thay đổi. Vui lòng kiểm tra lại trước khi xác nhận.",
        );
        return;
      }
      const updated = await invoiceApi.confirmPayment(invoice.id);
      if (
        updated.id !== invoice.id ||
        updated.organizationId !== organizationId ||
        updated.transactionType !== "Gia hạn" ||
        updated.status !== "Đã thanh toán"
      ) {
        throw new Error(
          "Chưa xác nhận được trạng thái hóa đơn. Vui lòng tải lại trước khi thử lại.",
        );
      }
      setInvoice(updated);
      setReceived(false);
      message.success("Đã xác nhận thanh toán hóa đơn gia hạn.");
      await onUpdated();
    } catch (cause) {
      setReceived(false);
      setError(
        getInvoiceError(
          cause,
          "Chưa xác nhận được thanh toán. Vui lòng tải lại hóa đơn.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppConfirmModal
      open
      type="security"
      showIcon={false}
      width={620}
      title={invoice ? `Hóa đơn ${invoice.invoiceCode}` : "Chi tiết hóa đơn"}
      confirmText={canConfirm ? "Xác nhận đã nhận tiền" : "Đóng"}
      cancelText="Quay lại"
      confirmLoading={saving}
      confirmDisabled={loading || (canConfirm && (!received || Boolean(error)))}
      onConfirm={() => void handleConfirm()}
      onCancel={onClose}
      description={
        <div style={{ textAlign: "left" }}>
          {loading && <Spin />}
          {error && (
            <Alert
              type="error"
              showIcon
              message={error}
              action={
                <Button
                  size="small"
                  onClick={() => setReloadKey((value) => value + 1)}
                  disabled={saving}>
                  Tải lại
                </Button>
              }
            />
          )}
          {invoice && (
            <>
              <Descriptions size="small" column={1}>
                <Descriptions.Item label="Tổ chức">
                  {invoice.organizationName || "—"}
                </Descriptions.Item>
                <Descriptions.Item label="Loại giao dịch">
                  {invoice.transactionType}
                </Descriptions.Item>
                <Descriptions.Item label="Gói cước">
                  {invoice.targetPackageName || "—"}
                </Descriptions.Item>
                <Descriptions.Item label="Số tiền">
                  {money(invoice.amountDue)}
                </Descriptions.Item>
                <Descriptions.Item label="Trạng thái">
                  {invoice.status}
                </Descriptions.Item>
                {invoice.paymentInstruction && (
                  <>
                    <Descriptions.Item label="Ngân hàng">
                      {invoice.paymentInstruction.bankName}
                    </Descriptions.Item>
                    <Descriptions.Item label="Số tài khoản">
                      {invoice.paymentInstruction.accountNumber}
                    </Descriptions.Item>
                    <Descriptions.Item label="Chủ tài khoản">
                      {invoice.paymentInstruction.accountHolder}
                    </Descriptions.Item>
                    <Descriptions.Item label="Nội dung chuyển khoản">
                      {invoice.paymentInstruction.transferContent}
                    </Descriptions.Item>
                  </>
                )}
              </Descriptions>
              {canConfirm && (
                <Checkbox
                  checked={received}
                  disabled={saving || Boolean(error)}
                  onChange={(event) => setReceived(event.target.checked)}>
                  Tôi đã đối chiếu và thực nhận đúng số tiền của hóa đơn này.
                </Checkbox>
              )}
            </>
          )}
        </div>
      }
    />
  );
}
