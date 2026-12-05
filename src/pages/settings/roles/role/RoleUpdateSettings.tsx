import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Checkbox, Form, message } from "antd";
import { Check, X } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import AppForm from "../../../../components/common/AppForm";
import AppInput from "../../../../components/common/AppInput";

import { useAuth } from "../../../../contexts/AuthContext";
import { useActionPanel } from "../../../../contexts/ActionPanelContext";
import { usePermission } from "../../../../contexts/PermissionContext";

import type { AppActionPanelItem } from "../../../../components/common/AppActionPanel";

import {
  rolesApi,
  type Permission,
  type RoleDetail,
} from "../../../../api/rolesApi";

import { ROUTES } from "../../../../constants/route.constants";
import { canEditRole } from "../../../../utils/roleScope";

import "./RoleUpdateSettings.css";

interface RoleFormValues {
  name: string;
  code: string;
  description: string;
}

interface RolePermissionGroup {
  id: string;
  name: string;
  permissions: {
    id: string;
    name: string;
  }[];
}

interface RoleUpdateSettingsProps {
  roleId?: string;
  onCancel?: () => void;
  onSaved?: (values: RoleFormValues, permissions: string[]) => void;
}

function RoleUpdateSettings({
  roleId,
  onCancel,
  onSaved,
}: RoleUpdateSettingsProps) {
  const navigate = useNavigate();
  const params = useParams<{ id: string }>();

  const { user, isSystemUser } = useAuth();
  const { setActions } = useActionPanel();
  const { hasPermission } = usePermission();

  const canManageRoles =
    isSystemUser || hasPermission("ROLES_MANAGE");

  const [form] = Form.useForm<RoleFormValues>();

  const organizationId = user?.organizationId;

  const currentRoleId = roleId ?? params.id;
  const isCreate = !currentRoleId || currentRoleId === "create";

  const [role, setRole] = useState<RoleDetail | null>(null);

  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);

  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const [createdRoleId, setCreatedRoleId] = useState<string | null>(null);

  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      setLoading(true);
      setLoadFailed(false);
      setRole(null);
      setAllPermissions([]);
      setSelectedPermissions([]);
      setCreatedRoleId(null);

      form.resetFields();

      try {
        if (!canManageRoles) {
          return;
        }

        if (!isSystemUser && !organizationId) {
          throw new Error("Không xác định được tổ chức.");
        }

        const permissions = await rolesApi.getPermissions();

        if (!Array.isArray(permissions) || permissions.length === 0) {
          throw new Error("Không có danh mục quyền hợp lệ.");
        }

        if (!active) return;

        setAllPermissions(permissions);

        if (!isCreate && currentRoleId) {
          const roleData = await rolesApi.getRoleById(currentRoleId);

          if (!active) return;

          if (!roleData) {
            throw new Error("Không tìm thấy vai trò.");
          }
          const canEdit = canEditRole(roleData, isSystemUser, organizationId);
          if (!canEdit) {
            throw new Error("Bạn không được chỉnh sửa vai trò này.");
          }

          if (!Array.isArray(roleData.permissions)) {
            throw new Error("Không thể xác định quyền hiện tại của vai trò.");
          }

          const assignedIds = roleData.permissions
            .filter((permission) => permission.isAssigned)
            .map((permission) => permission.id);

          const permissionIds = new Set(
            permissions.map((permission) => permission.id),
          );

          if (assignedIds.some((id) => !permissionIds.has(id))) {
            throw new Error(
              "Danh mục quyền không đồng nhất với quyền hiện tại.",
            );
          }

          setRole(roleData);

          form.setFieldsValue({
            name: roleData.roleName,
            code: roleData.roleCode,
            description: roleData.description ?? "",
          });

          setSelectedPermissions(assignedIds);
        }
      } catch (error) {
        if (!active) return;

        setLoadFailed(true);

        console.error("Lỗi khi tải thông tin vai trò:", error);

        message.error(
          error instanceof Error
            ? error.message
            : "Không thể tải thông tin vai trò.",
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchData();

    return () => {
      active = false;
    };
  }, [
    currentRoleId,
    isCreate,
    isSystemUser,
    organizationId,
    form,
    canManageRoles,
  ]);

  const permissionGroups = useMemo<RolePermissionGroup[]>(() => {
    const map = new Map<string, RolePermissionGroup>();

    for (const permission of allPermissions) {
      const groupName = permission.moduleGroup || "Chức năng chung";

      if (!map.has(groupName)) {
        map.set(groupName, {
          id: groupName,
          name: groupName,
          permissions: [],
        });
      }

      map.get(groupName)!.permissions.push({
        id: permission.id,
        name: permission.permissionName || permission.permissionCode,
      });
    }

    return Array.from(map.values());
  }, [allPermissions]);

  const handleCancel = useCallback(() => {
    if (savingRef.current) return;

    if (createdRoleId) {
      message.warning(
        "Vai trò đã được tạo. Bạn có thể cập nhật phân quyền sau.",
      );
    }

    if (onCancel) {
      onCancel();
      return;
    }

    navigate(ROUTES.SETTINGS_ROLES);
  }, [navigate, onCancel, createdRoleId]);

  const handleSave = useCallback(async () => {
    if (
      !canManageRoles ||
      savingRef.current ||
      loading ||
      loadFailed ||
      allPermissions.length === 0
    ) {
      return;
    }

    savingRef.current = true;
    setSaving(true);

    let savedRoleId = createdRoleId;

    try {
      const values = await form.validateFields();

      const normalizedValues: RoleFormValues = {
        name: values.name.trim(),
        code: values.code.trim().toUpperCase(),
        description: values.description?.trim() ?? "",
      };

      if (onSaved) {
        onSaved(normalizedValues, selectedPermissions);
        return;
      }

      if (!isSystemUser && !organizationId) {
        throw new Error("Không xác định được tổ chức.");
      }

      if (isCreate) {
        if (!savedRoleId) {
          const newRole = await rolesApi.createRole({
            roleCode: normalizedValues.code,
            roleName: normalizedValues.name,
            description: normalizedValues.description,
            organizationId: isSystemUser ? null : organizationId,
          });

          if (!newRole?.id) {
            throw new Error("Không xác định được ID vai trò vừa tạo.");
          }

          savedRoleId = newRole.id;
          setCreatedRoleId(newRole.id);
        }

        if (selectedPermissions.length > 0) {
          await rolesApi.assignPermissions(savedRoleId, {
            permissionIds: selectedPermissions,
          });
        }

        message.success("Tạo vai trò thành công.");
      } else {
        if (!currentRoleId || !role) {
          throw new Error("Không tìm thấy vai trò.");
        }

        const canEdit = canEditRole(role, isSystemUser, organizationId);

        if (!canEdit) {
          throw new Error("Bạn không được chỉnh sửa vai trò này.");
        }

        await rolesApi.assignPermissions(currentRoleId, {
          permissionIds: selectedPermissions,
        });

        message.success("Cập nhật phân quyền vai trò thành công.");
      }

      navigate(ROUTES.SETTINGS_ROLES);
    } catch (error) {
      console.error("Lỗi khi lưu vai trò:", error);

      if (isCreate && savedRoleId) {
        message.error(
          "Vai trò đã được tạo nhưng chưa lưu được phân quyền. Vui lòng thử lưu lại.",
        );
      } else {
        const apiError = error as {
          response?: {
            data?: {
              message?: string;
            };
          };
          errorFields?: unknown[];
        };

        if (apiError?.errorFields) {
          message.warning("Vui lòng kiểm tra thông tin bắt buộc.");
        } else {
          message.error(
            apiError?.response?.data?.message ||
              (error instanceof Error
                ? error.message
                : "Thao tác vai trò thất bại."),
          );
        }
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [
    form,
    isCreate,
    isSystemUser,
    organizationId,
    currentRoleId,
    createdRoleId,
    role,
    selectedPermissions,
    allPermissions,
    loading,
    loadFailed,
    onSaved,
    navigate,
    canManageRoles,
  ]);

  const actions = useMemo<AppActionPanelItem[]>(
    () => [
      {
        key: "save-role",
        icon: <Check size={24} color="#52C41A" />,
        tooltip: saving ? "Đang lưu" : "Lưu thay đổi",
        disabled:
          !canManageRoles ||
          loading ||
          loadFailed ||
          saving ||
          allPermissions.length === 0,
        onClick: handleSave,
      },
      {
        key: "cancel-role",
        icon: <X size={24} color="#FF4D4F" />,
        tooltip: "Hủy",
        disabled: saving,
        onClick: handleCancel,
      },
    ],
    [
      loading,
      loadFailed,
      saving,
      allPermissions.length,
      canManageRoles,
      handleSave,
      handleCancel,
    ],
  );

  useEffect(() => {
    setActions(actions);

    return () => {
      setActions([]);
    };
  }, [actions, setActions]);

  const togglePermission = (permissionId: string, checked: boolean) => {
    if (!canManageRoles || saving) return;

    setSelectedPermissions((previous) =>
      checked
        ? [...new Set([...previous, permissionId])]
        : previous.filter((id) => id !== permissionId),
    );
  };

  const toggleGroup = (group: RolePermissionGroup, checked: boolean) => {
    if (!canManageRoles || saving) return;

    const groupIds = group.permissions.map((permission) => permission.id);

    setSelectedPermissions((previous) =>
      checked
        ? [...new Set([...previous, ...groupIds])]
        : previous.filter((id) => !groupIds.includes(id)),
    );
  };

  if (!canManageRoles) {
    return (
      <div style={{ padding: 24 }}>
        Bạn không có quyền quản lý vai trò.
      </div>
    );
  }

  if (loading) {
    return <div style={{ padding: 24 }}>Đang tải thông tin vai trò...</div>;
  }

  if (loadFailed) {
    return (
      <div style={{ padding: 24 }}>
        Không thể tải thông tin hoặc danh mục quyền của vai trò. Vui lòng tải
        lại trang.
      </div>
    );
  }

  if (!isCreate && !role) {
    return (
      <div style={{ padding: 24 }}>Không tìm thấy vai trò cần cập nhật.</div>
    );
  }

  const informationDisabled =
    !canManageRoles ||
    !isCreate ||
    saving ||
    createdRoleId !== null;

  return (
    <div className="role-update-settings">
      <section className="role-update-settings__info">
        <h2 className="role-update-settings__title">
          {isCreate ? "Thêm mới vai trò" : "Cập nhật vai trò"}
        </h2>

        <AppForm<RoleFormValues>
          form={form}
          className="role-update-settings__form">
          <Form.Item
            name="name"
            label="Tên vai trò"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Vui lòng nhập tên vai trò",
              },
              {
                max: 100,
                message: "Tên vai trò tối đa 100 ký tự",
              },
            ]}>
            <AppInput
              width="100%"
              placeholder="Tên vai trò"
              disabled={informationDisabled}
            />
          </Form.Item>

          <Form.Item
            name="code"
            label="Mã vai trò"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Vui lòng nhập mã vai trò",
              },
              {
                max: 50,
                message: "Mã vai trò tối đa 50 ký tự",
              },
            ]}>
            <AppInput
              width="100%"
              placeholder="Mã vai trò"
              disabled={informationDisabled}
            />
          </Form.Item>

          <Form.Item
            name="description"
            label="Mô tả"
            rules={[
              {
                max: 500,
                message: "Mô tả tối đa 500 ký tự",
              },
            ]}>
            <AppInput
              width="100%"
              placeholder="Nhập mô tả"
              disabled={informationDisabled}
            />
          </Form.Item>
        </AppForm>

        {isCreate && !createdRoleId && (
          <p className="role-update-settings__note">
            <span>*</span> là những trường thông tin bắt buộc
          </p>
        )}

        {!isCreate && (
          <p className="role-update-settings__note">
            Hiện chỉ hỗ trợ cập nhật phân quyền chức năng.
          </p>
        )}

        {createdRoleId && (
          <p className="role-update-settings__note">
            Vai trò đã được tạo. Tiếp tục lưu phân quyền.
          </p>
        )}
      </section>

      <section className="role-update-settings__permissions">
        <h2 className="role-update-settings__title">Phân quyền chức năng</h2>

        <div className="role-update-settings__permission-table">
          <div className="role-update-settings__table-head">
            <span>STT</span>
            <span>Nhóm chức năng</span>
            <span>Chức năng</span>
          </div>

          <div className="role-update-settings__table-body">
            {permissionGroups.map((group, index) => {
              const groupIds = group.permissions.map(
                (permission) => permission.id,
              );

              const selectedCount = groupIds.filter((id) =>
                selectedPermissions.includes(id),
              ).length;

              const allChecked =
                groupIds.length > 0 && selectedCount === groupIds.length;

              const indeterminate =
                selectedCount > 0 && selectedCount < groupIds.length;

              return (
                <div
                  className="role-update-settings__permission-row"
                  key={group.id}>
                  <div className="role-update-settings__row-index">
                    {index + 1}
                  </div>

                  <div className="role-update-settings__group-name">
                    {group.name}
                  </div>

                  <div className="role-update-settings__permission-list">
                    <Checkbox
                      checked={allChecked}
                      indeterminate={indeterminate}
                      disabled={!canManageRoles || saving}
                      onChange={(event) =>
                        toggleGroup(group, event.target.checked)
                      }>
                      Chọn tất cả
                    </Checkbox>

                    {group.permissions.map((permission) => (
                      <Checkbox
                        key={permission.id}
                        checked={selectedPermissions.includes(permission.id)}
                        disabled={!canManageRoles || saving}
                        onChange={(event) =>
                          togglePermission(permission.id, event.target.checked)
                        }>
                        {permission.name}
                      </Checkbox>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

export default RoleUpdateSettings;
