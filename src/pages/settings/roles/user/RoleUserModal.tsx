import { useEffect, useRef, useState } from "react";
import { Form } from "antd";
import { Camera } from "lucide-react";

import AppModal from "../../../../components/common/AppModal";
import AppForm from "../../../../components/common/AppForm";
import AppInput from "../../../../components/common/AppInput";
import AppSelect from "../../../../components/common/AppSelect";
import AppButton from "../../../../components/common/AppButton";

import type { RoleUser, RoleUserFormValues } from "../../types/roleUsers.types";

import "./RoleUserModal.css";

export type RoleUserModalMode = "create" | "edit";

interface RoleUserModalProps {
  open: boolean;
  mode: RoleUserModalMode;
  user: RoleUser | null;
  existingUsers: RoleUser[];
  roleOptions: {
    label: string;
    value: string;
  }[];
  isSystemUser: boolean;
  onSave: (values: RoleUserFormValues) => void | Promise<void>;
  onCancel: () => void;
}

const statusOptions = [
  {
    label: "Đang hoạt động",
    value: "active",
  },
  {
    label: "Ngưng hoạt động",
    value: "inactive",
  },
];

const timezoneOptions = [
  {
    label: "Hà Nội (GMT+07:00)",
    value: "Asia/Ho_Chi_Minh",
  },
  {
    label: "Bangkok (GMT+07:00)",
    value: "Asia/Bangkok",
  },
  {
    label: "Singapore (GMT+08:00)",
    value: "Asia/Singapore",
  },
];

function RoleUserModal({
  open,
  mode,
  user,
  existingUsers,
  roleOptions,
  isSystemUser,
  onSave,
  onCancel,
}: RoleUserModalProps) {
  const [form] = Form.useForm<RoleUserFormValues>();
  const [saving, setSaving] = useState(false);

  const [usernameReadOnly, setUsernameReadOnly] = useState(true);
  const [passwordReadOnly, setPasswordReadOnly] = useState(true);

  const savingRef = useRef(false);

  const isEdit = mode === "edit";
  const isSystemEdit = isSystemUser && isEdit;

  useEffect(() => {
    if (!open) {
      setUsernameReadOnly(true);
      setPasswordReadOnly(true);
      return;
    }

    setUsernameReadOnly(true);
    setPasswordReadOnly(true);

    form.resetFields();

    if (isEdit && user) {
      const currentRole = user.roleId
        ? roleOptions.find(
            (option) =>
              option.value === user.role || option.label === user.role,
          )
        : undefined;

      form.setFieldsValue({
        username: user.username,
        fullName: user.fullName,
        identityNumber: user.identityNumber,
        phone: user.phone,
        email: user.email,
        role: currentRole?.value,
        status: user.status,
        timezone: user.timezone || undefined,
      });
    } else {
      form.setFieldsValue({
        username: "",
        password: "",
        fullName: "",
        identityNumber: "",
        phone: "",
        email: "",
        role: undefined,
        status: "active",
        timezone: "Asia/Ho_Chi_Minh",
      });
    }
  }, [open, isEdit, user, roleOptions, form]);

  const handleSave = async () => {
    if (savingRef.current) return;

    savingRef.current = true;

    try {
      const values = await form.validateFields();

      setSaving(true);

      await onSave({
        ...values,
        username: (values.username ?? "").trim(),
        fullName: (values.fullName ?? "").trim(),
        identityNumber: (values.identityNumber ?? "").trim(),
        phone: (values.phone ?? "").trim(),
        email: (values.email ?? "").trim(),
        timezone: values.timezone ?? "",
      });
    } catch {
      return;
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  };

  const handleCancel = () => {
    if (savingRef.current) return;

    onCancel();
  };

  const modalTitle = isEdit
    ? isSystemEdit
      ? "Cập nhật tài khoản"
      : "Cập nhật"
    : "Thêm tài khoản quản trị";

  return (
    <AppModal
      open={open}
      width={isSystemEdit ? 430 : 525}
      title={null}
      onCancel={handleCancel}
      className={`role-user-modal ${
        isSystemEdit ? "role-user-modal--system" : ""
      }`}
      footer={
        <div className="role-user-modal__footer">
          <AppButton
            variant="outline"
            width={120}
            height={44}
            disabled={saving}
            onClick={handleCancel}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={120}
            height={44}
            disabled={saving}
            onClick={handleSave}>
            {saving ? "Đang lưu..." : "Lưu"}
          </AppButton>
        </div>
      }>
      <h2 className="role-user-modal__title">{modalTitle}</h2>

      <AppForm<RoleUserFormValues>
        form={form}
        className="role-user-modal__form">
        <Form.Item
          name="username"
          label="Tên đăng nhập"
          className="role-user-modal__username"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập tên đăng nhập",
            },
            {
              validator: async (_, value: string | undefined) => {
                if (isEdit) return;

                const username = value?.trim().toLowerCase();

                if (!username) return;

                const exists = existingUsers.some(
                  (item) =>
                    item.username.toLowerCase() === username &&
                    item.id !== user?.id,
                );

                if (exists) {
                  throw new Error("Tên đăng nhập đã tồn tại");
                }
              },
            },
          ]}>
          <AppInput
            width="100%"
            disabled={isEdit}
            placeholder="Nhập tên đăng nhập"
            autoComplete="off"
            readOnly={!isEdit && usernameReadOnly}
            onFocus={() => setUsernameReadOnly(false)}
          />
        </Form.Item>

        {!isEdit && (
          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[
              {
                required: true,
                message: "Vui lòng nhập mật khẩu",
              },
              {
                min: 8,
                message: "Mật khẩu phải có ít nhất 8 ký tự",
              },
            ]}>
            <AppInput
              type="password"
              width="100%"
              placeholder="Nhập mật khẩu"
              autoComplete="new-password"
              readOnly={passwordReadOnly}
              onFocus={() => setPasswordReadOnly(false)}
            />
          </Form.Item>
        )}

        {isEdit ? (
          <>
            <Form.Item name="phone" label="Số điện thoại">
              <AppInput width="100%" disabled placeholder="—" />
            </Form.Item>

            <Form.Item name="identityNumber" label="CMND/CCCD">
              <AppInput width="100%" disabled placeholder="—" />
            </Form.Item>

            <Form.Item name="fullName" label="Họ và tên">
              <AppInput width="100%" disabled placeholder="—" />
            </Form.Item>

            <Form.Item name="email" label="Email">
              <AppInput width="100%" disabled placeholder="—" />
            </Form.Item>
          </>
        ) : (
          <>
            <Form.Item
              name="fullName"
              label="Tên người dùng"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: "Vui lòng nhập tên người dùng",
                },
              ]}>
              <AppInput width="100%" placeholder="Nhập tên người dùng" />
            </Form.Item>

            <Form.Item name="identityNumber" label="Số CMND/CCCD">
              <AppInput width="100%" disabled placeholder="—" />
            </Form.Item>

            <Form.Item
              name="phone"
              label="Số điện thoại"
              rules={[
                {
                  pattern: /^0\d{9}$/,
                  message: "Số điện thoại phải gồm 10 chữ số",
                },
              ]}>
              <AppInput width="100%" placeholder="Nhập số điện thoại" />
            </Form.Item>

            <Form.Item
              name="email"
              label="Email"
              rules={[
                {
                  required: true,
                  message: "Vui lòng nhập email",
                },
                {
                  type: "email",
                  message: "Email không hợp lệ",
                },
              ]}>
              <AppInput width="100%" placeholder="Nhập email" />
            </Form.Item>
          </>
        )}

        <Form.Item
          name="role"
          label={
            isSystemEdit ? (
              <span>
                Vai trò
                <span className="role-user-modal__required">*</span>
              </span>
            ) : (
              "Vai trò"
            )
          }
          rules={[
            {
              required: true,
              message: "Vui lòng chọn vai trò",
            },
          ]}>
          <AppSelect
            width="100%"
            placeholder="Chọn vai trò"
            options={roleOptions}
          />
        </Form.Item>

        <Form.Item
          name="status"
          label={
            isSystemEdit ? (
              <span>
                Trạng thái
                <span className="role-user-modal__required">*</span>
              </span>
            ) : (
              "Trạng thái"
            )
          }
          rules={[
            {
              required: true,
              message: "Vui lòng chọn trạng thái",
            },
          ]}>
          <AppSelect
            width="100%"
            placeholder="Chọn trạng thái"
            options={statusOptions}
          />
        </Form.Item>

        {!isSystemUser && (
          <Form.Item name="timezone" label="Múi giờ">
            <AppSelect
              width="100%"
              placeholder="Chọn múi giờ"
              options={timezoneOptions}
              disabled
            />
          </Form.Item>
        )}

        {isSystemEdit && (
          <div className="role-user-modal__avatar-section">
            <label className="role-user-modal__avatar-label">
              Hình đại diện
            </label>

            <div className="role-user-modal__avatar">
              <svg
                width="54"
                height="54"
                viewBox="0 0 54 54"
                fill="none"
                aria-hidden="true">
                <circle cx="27" cy="16" r="13" fill="#FFB38A" />

                <ellipse cx="27" cy="43" rx="19" ry="9" fill="#FFB38A" />
              </svg>

              <button
                type="button"
                className="role-user-modal__avatar-camera"
                disabled
                title="Chưa hỗ trợ cập nhật ảnh đại diện"
                aria-label="Cập nhật ảnh đại diện">
                <Camera size={13} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </AppForm>

      <p className="role-user-modal__note">
        <span>*</span> là những trường thông tin bắt buộc
      </p>
    </AppModal>
  );
}

export default RoleUserModal;
