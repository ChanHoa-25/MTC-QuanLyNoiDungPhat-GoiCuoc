import { useEffect } from "react";
import { Form } from "antd";
import { MapPin } from "lucide-react";

import AppModal from "../../../../components/common/AppModal";
import AppForm from "../../../../components/common/AppForm";
import AppInput from "../../../../components/common/AppInput";
import AppSelect from "../../../../components/common/AppSelect";
import AppButton from "../../../../components/common/AppButton";

import type {
  FacilityDevice,
  FacilityDeviceFormValues,
} from "../../types/facilityDevice.types";

import "./FacilityDeviceFormModal.css";

interface FacilityDeviceFormModalProps {
  open: boolean;
  mode?: "create" | "edit";
  initialValues?: Partial<FacilityDevice> | null;
  loading?: boolean;
  providers?: { label: string; value: string }[];
  onCancel: () => void;
  onSubmit: (values: FacilityDeviceFormValues) => void | Promise<void>;
}

function FacilityDeviceFormModal({
  open,
  mode = "create",
  initialValues,
  loading = false,
  providers = [],
  onCancel,
  onSubmit,
}: FacilityDeviceFormModalProps) {
  const [form] = Form.useForm<FacilityDeviceFormValues>();
  const isEdit = mode === "edit";
  const passwordId = isEdit ? "facility-device-edit-password" : "facility-device-password";

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({
      name: initialValues?.name ?? "",
      identifier: initialValues?.identifier ?? "",
      ipAddress: initialValues?.ipAddress ?? "",
      tag: initialValues?.tag ?? "",
      provider: initialValues?.provider || undefined,
      simSerial: initialValues?.simSerial ?? "",
      simPhoneNumber: initialValues?.simPhoneNumber ?? "",
    });
  }, [open, initialValues, form]);

  return (
    <AppModal
      open={open}
      title={isEdit ? "Cập nhật thiết bị" : "Thêm mới thiết bị"}
      width={969}
      className={isEdit ? "facility-device-form-modal facility-device-form-modal--edit" : "facility-device-form-modal"}
      onCancel={onCancel}
      footer={null}>
      <AppForm<FacilityDeviceFormValues>
        form={form}
        className="facility-device-form-modal__form"
        onFinish={(values) => !loading && onSubmit(values)}
        onFinishFailed={({ errorFields }) => {
          const field = errorFields[0]?.name;
          if (!field) return;
          form.scrollToField(field, { focus: true });
        }}>
        <div className="facility-device-form-modal__grid">
          <div className="facility-device-form-modal__column">
            <Form.Item label="Tên thiết bị" name="name" rules={[
              { required: true, whitespace: true, message: "Vui lòng nhập tên thiết bị" },
            ]}>
              <AppInput width="100%" height={44} maxLength={255} placeholder="Nhập tên thiết bị" />
            </Form.Item>
            <Form.Item label="Tên đăng nhập (Địa chỉ IP)" name="ipAddress" rules={[
              { required: true, whitespace: true, message: "Vui lòng nhập địa chỉ IP" },
            ]}>
              <AppInput width="100%" height={44} maxLength={50} placeholder="Nhập tên đăng nhập (Địa chỉ IP)" />
            </Form.Item>
            <Form.Item label="Mã định danh thiết bị" name="identifier" rules={[
              { required: true, whitespace: true, message: "Vui lòng nhập mã định danh thiết bị" },
            ]}>
              <AppInput width="100%" height={44} maxLength={50} placeholder="Nhập mã định danh thiết bị" readOnly={isEdit} className={isEdit ? "facility-device-form-modal__readonly" : undefined} />
            </Form.Item>
            <Form.Item label="Mật khẩu" htmlFor={passwordId} required>
              {/* Display only: the device API does not accept a device password. */}
              <span title="API chưa hỗ trợ lưu mật khẩu thiết bị">
                <AppInput
                  id={passwordId}
                  width="100%"
                  height={44}
                  type="password"
                  autoComplete="off"
                  placeholder="Nhập mật khẩu"
                  disabled
                />
              </span>
            </Form.Item>
            {isEdit && (
              <>
                <Form.Item label="Cơ sở" htmlFor="facility-device-edit-facility">
                  <AppInput
                    id="facility-device-edit-facility"
                    width="100%"
                    height={44}
                    value={initialValues?.facilityName ?? ""}
                    placeholder="Chưa có cơ sở"
                    suffix={<MapPin size={18} className="facility-device-form-modal__pin" aria-hidden="true" />}
                    readOnly
                  />
                </Form.Item>
                <Form.Item label="Địa chỉ" htmlFor="facility-device-edit-address" required>
                  <AppInput
                    id="facility-device-edit-address"
                    width="100%"
                    height={44}
                    value={initialValues?.address ?? ""}
                    placeholder="Chưa có địa chỉ"
                    className="facility-device-form-modal__readonly"
                    readOnly
                  />
                </Form.Item>
              </>
            )}
          </div>
          <div className="facility-device-form-modal__column">
            {isEdit && (
              <>
                <Form.Item label="Kinh độ" htmlFor="facility-device-edit-longitude" required>
                  <AppInput
                    id="facility-device-edit-longitude"
                    width="100%"
                    height={44}
                    value={initialValues?.longitude ?? ""}
                    placeholder="Chưa có kinh độ"
                    className="facility-device-form-modal__readonly"
                    readOnly
                  />
                </Form.Item>
                <Form.Item label="Vĩ độ" htmlFor="facility-device-edit-latitude" required>
                  <AppInput
                    id="facility-device-edit-latitude"
                    width="100%"
                    height={44}
                    value={initialValues?.latitude ?? ""}
                    placeholder="Chưa có vĩ độ"
                    className="facility-device-form-modal__readonly"
                    readOnly
                  />
                </Form.Item>
              </>
            )}
            <Form.Item label="Nhà cung cấp" name="provider" rules={[
              { required: true, message: "Vui lòng chọn nhà cung cấp" },
            ]}>
              <AppSelect width="100%" placeholder="Chọn nhà cung cấp" options={providers} />
            </Form.Item>
            <Form.Item label="Số thuê bao SIM" name="simPhoneNumber">
              <AppInput width="100%" height={44} maxLength={20} placeholder="Nhập số thuê bao SIM" />
            </Form.Item>
            <Form.Item label="Số seri SIM" name="simSerial">
              <AppInput width="100%" height={44} maxLength={50} placeholder="Nhập số seri SIM" />
            </Form.Item>
            <Form.Item label="Tag" name="tag">
              <AppInput width="100%" height={44} maxLength={100} placeholder="Nhập tag" />
            </Form.Item>
          </div>
        </div>

        <div className="facility-device-form-modal__required-note">
          <span>*</span>
          <span>là những trường thông tin bắt buộc</span>
        </div>
        <div className="app-form-actions facility-device-form-modal__actions">
          <AppButton variant="outline" width={120} height={44} disabled={loading} onClick={onCancel}>
            Hủy
          </AppButton>
          <AppButton width={120} height={44} htmlType="submit" loading={loading}>
            Lưu
          </AppButton>
        </div>
      </AppForm>
    </AppModal>
  );
}

export default FacilityDeviceFormModal;
