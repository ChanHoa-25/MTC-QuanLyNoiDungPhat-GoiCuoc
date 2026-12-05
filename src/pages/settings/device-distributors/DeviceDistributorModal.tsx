import { useEffect, useRef, useState } from "react";
import { Form } from "antd";

import AppModal from "../../../components/common/AppModal";
import AppForm from "../../../components/common/AppForm";
import AppInput from "../../../components/common/AppInput";
import AppTextArea from "../../../components/common/AppTextArea";
import AppButton from "../../../components/common/AppButton";

import type { DeviceDistributor } from "../types/deviceDistributors.types";

import "./DeviceDistributorModal.css";

export type DeviceDistributorFormValues = Pick<
  DeviceDistributor,
  "code" | "name"
>;

type DistributorFormRecord = DeviceDistributorFormValues &
  Pick<DeviceDistributor, "id">;

interface DeviceDistributorModalProps {
  open: boolean;
  mode: "create" | "edit";
  distributor?: DistributorFormRecord | null;
  distributors: DistributorFormRecord[];
  onSave: (values: DeviceDistributorFormValues) => Promise<void>;
  onCancel: () => void;
}

function DeviceDistributorModal({
  open,
  mode,
  distributor,
  distributors,
  onSave,
  onCancel,
}: DeviceDistributorModalProps) {
  const [form] = Form.useForm<DeviceDistributorFormValues>();

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!open || savingRef.current) return;

    if (mode === "edit" && distributor) {
      form.setFieldsValue({
        code: distributor.code,
        name: distributor.name,
      });
    } else {
      form.resetFields();
    }
  }, [open, mode, distributor, form]);

  const handleSave = async () => {
    if (savingRef.current) return;

    savingRef.current = true;
    setSaving(true);

    try {
      const values = await form.validateFields();

      await onSave({
        code: values.code.trim(),
        name: values.name.trim(),
      });
    } catch {
      // Ant Design Form hiển thị lỗi xác thực tại trường tương ứng.
      // Lỗi API được component cha xử lý và thông báo.
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (savingRef.current) return;

    onCancel();
  };

  return (
    <AppModal
      open={open}
      width={700}
      title={null}
      onCancel={handleCancel}
      className="device-distributor-modal"
      footer={
        <div className="device-distributor-modal__footer">
          <AppButton
            variant="outline"
            width={126}
            height={44}
            onClick={handleCancel}
            disabled={saving}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={126}
            height={44}
            onClick={handleSave}
            disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu"}
          </AppButton>
        </div>
      }>
      <h2 className="device-distributor-modal__title">
        {mode === "create"
          ? "Thêm thông tin nhà phân phối"
          : "Cập nhật thông tin nhà phân phối"}
      </h2>

      <AppForm<DeviceDistributorFormValues>
        form={form}
        layout="vertical"
        requiredMark
        className="device-distributor-modal__form">
        <Form.Item
          label="Mã nhà phân phối"
          name="code"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập mã nhà phân phối",
            },
            {
              validator: async (_, value: string | undefined) => {
                const code = value?.trim();
                if (!code) return;

                if (code.length > 50) {
                  throw new Error("Mã nhà phân phối tối đa 50 ký tự");
                }

                if (!/^[A-Za-z0-9_-]+$/.test(code)) {
                  throw new Error(
                    "Mã nhà phân phối chỉ được chứa chữ cái không dấu, số, dấu gạch ngang hoặc gạch dưới",
                  );
                }

                const normalizedCode = code.toLowerCase();

                const exists = distributors.some(
                  (item) =>
                    item.code.toLowerCase() === normalizedCode &&
                    item.id !== distributor?.id,
                );

                if (exists) {
                  throw new Error("Mã nhà phân phối đã tồn tại");
                }
              },
            },
          ]}>
          <AppInput
            width="100%"
            placeholder="Nhập mã nhà phân phối"
            disabled={saving}
          />
        </Form.Item>

        <Form.Item
          label="Tên nhà phân phối"
          name="name"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập tên nhà phân phối",
            },
            {
              max: 255,
              transform: (value: string | undefined) => value?.trim(),
              message: "Tên nhà phân phối tối đa 255 ký tự",
            },
          ]}>
          <AppInput
            width="100%"
            placeholder="Nhập tên nhà phân phối"
            disabled={saving}
          />
        </Form.Item>

        <Form.Item label="Mô tả">
          <AppTextArea
            width="100%"
            height={176}
            disabled
            placeholder="API chưa hỗ trợ lưu mô tả"
          />
        </Form.Item>
      </AppForm>

      <p className="device-distributor-modal__note">
        <span>*</span> là những trường thông tin bắt buộc
      </p>
    </AppModal>
  );
}

export default DeviceDistributorModal;
