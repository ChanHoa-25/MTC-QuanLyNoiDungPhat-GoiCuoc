import { useEffect, useRef, useState } from "react";
import { Alert, Form, message } from "antd";

import AppModal from "../../../components/common/AppModal";
import AppForm from "../../../components/common/AppForm";
import AppInput from "../../../components/common/AppInput";
import AppSelect from "../../../components/common/AppSelect";
import AppButton from "../../../components/common/AppButton";

import { useAuth } from "../../../contexts/AuthContext";
import { rolesApi } from "../../../api/rolesApi";

import type {
  CategoryUser,
  CategoryUserFormValues,
} from "../types/categoryUsers.types";

import "./CategoryUserModal.css";

interface RoleOption {
  label: string;
  value: string;
}

interface CategoryUserModalProps {
  open: boolean;
  user: CategoryUser | null;
  saving?: boolean;
  canSave?: boolean;
  onSave: (values: CategoryUserFormValues) => Promise<void>;
  onCancel: () => void;
}

function CategoryUserModal({
  open,
  user,
  saving = false,
  canSave = false,
  onSave,
  onCancel,
}: CategoryUserModalProps) {
  const [form] = Form.useForm<CategoryUserFormValues>();
  const { user: currentUser } = useAuth();

  const [roleOptions, setRoleOptions] = useState<RoleOption[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [rolesError, setRolesError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const busy = saving || submitting;

  useEffect(() => {
    if (!open) return;

    form.resetFields();

    if (user) {
      form.setFieldsValue({
        username: user.username || "",
        fullName: user.fullName || "",
        identityNumber: user.identityNumber || "",
        phone: user.phone || "",
        email: user.email || "",
        role: user.role || undefined,
      });
    }
  }, [open, user, form]);

  useEffect(() => {
    if (!open) return;

    let active = true;

    const fetchRoles = async () => {
      setRoleOptions([]);
      setRolesError("");
      setRolesLoading(true);

      if (!currentUser?.organizationId) {
        setRolesError("Không xác định được tổ chức của tài khoản");
        setRolesLoading(false);
        return;
      }

      try {
        const roles = await rolesApi.getRoles(currentUser.organizationId);

        if (!active) return;

        const options = (roles || [])
          .filter((role) => Boolean(role.id))
          .map((role) => ({
            label: role.roleName,
            value: role.id,
          }));

        setRoleOptions(options);

        if (options.length === 0) {
          setRolesError("Không có danh sách vai trò khả dụng");
        }
      } catch {
        if (!active) return;

        setRoleOptions([]);
        setRolesError("Không thể tải danh sách vai trò");
      } finally {
        if (active) {
          setRolesLoading(false);
        }
      }
    };

    void fetchRoles();

    return () => {
      active = false;
    };
  }, [open, currentUser?.organizationId]);

  const handleCancel = () => {
    if (busy || submittingRef.current) return;

    onCancel();
  };

  const handleSave = async () => {
    if (
      !user ||
      !canSave ||
      busy ||
      submittingRef.current ||
      rolesLoading ||
      rolesError
    ) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const values = await form.validateFields();

      const selectedRole = roleOptions.find(
        (role) => role.value === values.role,
      );

      if (!selectedRole) {
        message.warning("Vui lòng chọn vai trò hợp lệ");
        return;
      }

      await onSave({
        username: user.username,
        fullName: (values.fullName || "").trim(),
        identityNumber: user.identityNumber || "",
        phone: (values.phone || "").trim(),
        email: (values.email || "").trim(),
        role: selectedRole.value,
      });
    } catch (err: unknown) {
      if (err instanceof Error) {
        message.error(err.message);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      open={open}
      title={null}
      width={525}
      onCancel={handleCancel}
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      className="category-user-modal"
      footer={
        <div className="category-user-modal__footer">
          <AppButton
            variant="outline"
            width={120}
            height={44}
            disabled={busy}
            onClick={handleCancel}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={120}
            height={44}
            loading={busy}
            disabled={
              !user || !canSave || busy || rolesLoading || Boolean(rolesError)
            }
            onClick={handleSave}>
            Lưu
          </AppButton>
        </div>
      }>
      <h2 className="category-user-modal__title">
        Cập nhật tài khoản quản trị
      </h2>

      <AppForm<CategoryUserFormValues>
        form={form}
        layout="vertical"
        requiredMark
        className="category-user-modal__form">
        <Form.Item name="username" label="Tên đăng nhập" required>
          <AppInput width="100%" placeholder="Nhập tên đăng nhập" readOnly />
        </Form.Item>

        <Form.Item
          name="fullName"
          label="Tên người dùng"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập tên người dùng",
            },
            {
              max: 255,
              message: "Tên người dùng tối đa 255 ký tự",
            },
          ]}>
          <AppInput
            width="100%"
            placeholder="Nhập tên người dùng"
            maxLength={255}
            disabled={busy}
          />
        </Form.Item>

        <Form.Item name="identityNumber" label="Số CMND/CCCD">
          <AppInput width="100%" placeholder="Chưa có dữ liệu" readOnly />
        </Form.Item>

        <Form.Item
          name="phone"
          label="Số điện thoại"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập số điện thoại",
            },
            {
              pattern: /^0\d{9}$/,
              message: "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0",
            },
          ]}>
          <AppInput
            width="100%"
            placeholder="Nhập số điện thoại"
            maxLength={10}
            disabled={busy}
          />
        </Form.Item>

        <Form.Item
          name="email"
          label="Email"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Vui lòng nhập email",
            },
            {
              type: "email",
              message: "Email không hợp lệ",
            },
          ]}>
          <AppInput width="100%" placeholder="Nhập email" disabled={busy} />
        </Form.Item>

        <Form.Item
          name="role"
          label="Vai trò"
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
            loading={rolesLoading}
            disabled={busy || rolesLoading || Boolean(rolesError)}
          />
        </Form.Item>
      </AppForm>

      <p className="category-user-modal__note">
        <span>*</span> là những trường thông tin bắt buộc
      </p>

      {rolesError && (
        <Alert
          type="error"
          showIcon
          message={rolesError}
          style={{ marginTop: 12 }}
        />
      )}

      {!canSave && (
        <Alert
          type="info"
          showIcon
          message="Chưa hỗ trợ cập nhật tài khoản từ lĩnh vực"
          style={{ marginTop: 12 }}
        />
      )}
    </AppModal>
  );
}

export default CategoryUserModal;
