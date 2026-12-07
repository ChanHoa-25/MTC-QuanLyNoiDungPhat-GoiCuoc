import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import type { ColumnsType } from "antd/es/table";
import { Form, message } from "antd";
import { SquarePen } from "lucide-react";
import { useParams } from "react-router-dom";

import AppTable from "../../../../components/common/AppTable";
import AppTableActions from "../../../../components/common/AppTableActions";
import AppModal from "../../../../components/common/AppModal";
import AppButton from "../../../../components/common/AppButton";
import AppForm from "../../../../components/common/AppForm";
import AppSelect from "../../../../components/common/AppSelect";

import { useAuth } from "../../../../contexts/AuthContext";
import { useActionPanel } from "../../../../contexts/ActionPanelContext";
import { usePermission } from "../../../../contexts/PermissionContext";

import { rolesApi, type RoleDetail, type Role } from "../../../../api/rolesApi";

import { userApi, type UserDto } from "../../../../api/userApi";
import { canViewRole, canAssignRole } from "../../../../utils/roleScope";
import {
  getAllowedFacilityIds,
  isUserInScope,
} from "../../../../utils/userScope";

import "./RoleDetailSettings.css";

interface RoleDetailSettingsProps {
  roleId?: string;
}

interface EditUserRoleValues {
  roleId: string;
}

function RoleDetailSettings({ roleId }: RoleDetailSettingsProps) {
  const params = useParams<{ id: string }>();

  const { user, isSystemUser } = useAuth();
  const { setActions } = useActionPanel();
  const { hasPermission } = usePermission();

  const canViewUsers =
    isSystemUser || hasPermission("USERS_VIEW");

  const canManageUsers =
    isSystemUser ||
    (canViewUsers && hasPermission("USERS_MANAGE"));

  const organizationId = user?.organizationId;
  const rootFacilityId = user?.facilityId;
  const currentRoleId = roleId ?? params.id;

  const [role, setRole] = useState<RoleDetail | null>(null);
  const [allRoles, setAllRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [editingUser, setEditingUser] = useState<UserDto | null>(null);

  const [form] = Form.useForm<EditUserRoleValues>();

  const requestRef = useRef(0);
  const savingRef = useRef(false);

  useEffect(() => {
    setActions([]);

    return () => {
      setActions([]);
    };
  }, [setActions]);

  const fetchData = useCallback(async () => {
    const requestId = ++requestRef.current;

    setLoading(true);
    setLoadFailed(false);
    setRole(null);
    setUsers([]);
    setAllRoles([]);

    try {
      if (!currentRoleId) {
        throw new Error("Không xác định được vai trò.");
      }

      if (!isSystemUser && !organizationId) {
        throw new Error("Không xác định được tổ chức.");
      }
      const roleData = await rolesApi.getRoleById(currentRoleId);

      if (requestId !== requestRef.current) return;

      if (!roleData) {
        throw new Error("Không tìm thấy vai trò.");
      }

      const canView = canViewRole(roleData, isSystemUser, organizationId);

      if (!canView) {
        throw new Error("Bạn không được truy cập vai trò này.");
      }

      if (!canViewUsers) {
        setRole(roleData);
        setCurrentPage(1);
        return;
      }

      const allowedFacilityIds =
        !isSystemUser && organizationId && rootFacilityId
          ? await getAllowedFacilityIds(organizationId, rootFacilityId)
          : null;

      if (requestId !== requestRef.current) return;

      const query = {
        RoleId: currentRoleId,
        OrganizationId: isSystemUser
          ? undefined
          : (organizationId ?? undefined),
        PageSize: 100,
      };

      const [rolesList, firstPage] = await Promise.all([
        rolesApi.getRoles(isSystemUser ? undefined : organizationId),
        userApi.getAll({
          ...query,
          Page: 1,
        }),
      ]);

      if (requestId !== requestRef.current) return;

      if (!Array.isArray(rolesList) || !Array.isArray(firstPage.items)) {
        throw new Error("Dữ liệu trả về không hợp lệ.");
      }

      const userMap = new Map<string, UserDto>();

      firstPage.items.forEach((item) => {
        userMap.set(item.id, item);
      });

      const totalPages = firstPage.totalPages || 1;

      for (let page = 2; page <= totalPages; page++) {
        const result = await userApi.getAll({
          ...query,
          Page: page,
        });

        if (requestId !== requestRef.current) return;

        if (!Array.isArray(result.items)) {
          throw new Error("Không thể tải đầy đủ danh sách người dùng.");
        }

        result.items.forEach((item) => {
          userMap.set(item.id, item);
        });
      }

      const scopedRoles = rolesList.filter((item) =>
        isSystemUser
          ? item.organizationId === null
          : item.organizationId === null ||
            item.organizationId === organizationId,
      );

      const scopedUsers = Array.from(userMap.values()).filter(
        (item) =>
          item.roleId === roleData.id &&
          isUserInScope(
            item,
            isSystemUser,
            organizationId,
            rootFacilityId,
            allowedFacilityIds,
          ),
      );

      if (requestId !== requestRef.current) return;

      setRole(roleData);
      setAllRoles(scopedRoles);
      setUsers(scopedUsers);
      setCurrentPage(1);
    } catch (error) {
      if (requestId !== requestRef.current) return;

      console.error("Lỗi khi tải chi tiết vai trò:", error);

      setRole(null);
      setUsers([]);
      setAllRoles([]);
      setLoadFailed(true);

      message.error(
        error instanceof Error
          ? error.message
          : "Không thể tải thông tin vai trò.",
      );
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, [
    currentRoleId,
    isSystemUser,
    organizationId,
    rootFacilityId,
    canViewUsers,
  ]);

  useEffect(() => {
    void fetchData();

    return () => {
      requestRef.current += 1;
    };
  }, [fetchData]);

  const roleOptions = useMemo(
    () =>
      allRoles
        .filter((item) => canAssignRole(item, isSystemUser, organizationId))
        .map((item) => ({
          label: item.roleName,
          value: item.id,
        })),
    [allRoles, isSystemUser, organizationId],
  );

  const openEditUser = useCallback(
    (record: UserDto) => {
      if (!canManageUsers) return;

      if (record.id === user?.userId) {
        message.warning(
          "Không thể thay đổi vai trò của tài khoản đang đăng nhập.",
        );
        return;
      }

      form.setFieldsValue({
        roleId: record.roleId ?? "",
      });

      setEditingUser(record);
    },
    [form, user?.userId, canManageUsers],
  );

  const closeEditUser = () => {
    if (savingRef.current) return;

    setEditingUser(null);
    form.resetFields();
  };

  const handleSaveUserRole = async () => {
    if (
      !canManageUsers ||
      savingRef.current ||
      !editingUser ||
      loading ||
      loadFailed
    ) {
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const values = await form.validateFields();

      const selectedRole = allRoles.find((item) => item.id === values.roleId);

      if (!selectedRole) {
        throw new Error("Vai trò được chọn không hợp lệ.");
      }

      const canAssign = canAssignRole(
        selectedRole,
        isSystemUser,
        organizationId,
      );

      if (!canAssign) {
        throw new Error("Không thể gán vai trò ngoài phạm vi quản lý.");
      }

      const latestUser = await userApi.getById(editingUser.id);

      const allowedFacilityIds =
        !isSystemUser && organizationId && rootFacilityId
          ? await getAllowedFacilityIds(organizationId, rootFacilityId)
          : null;

      const canEditUser = isUserInScope(
        latestUser,
        isSystemUser,
        organizationId,
        rootFacilityId,
        allowedFacilityIds,
      );

      if (!canEditUser || latestUser.id === user?.userId) {
        throw new Error("Không được cập nhật tài khoản này.");
      }

      if (latestUser.roleId !== currentRoleId) {
        throw new Error(
          "Vai trò của người dùng đã thay đổi. Vui lòng tải lại trang.",
        );
      }

      if (latestUser.roleId === values.roleId) {
        message.info("Vai trò chưa thay đổi.");
        return;
      }

      await userApi.update(latestUser.id, {
        fullName: latestUser.fullName,
        email: latestUser.email,
        phoneNumber: latestUser.phoneNumber,
        organizationId: latestUser.organizationId,
        facilityId: latestUser.facilityId,
        roleId: values.roleId,
        isActive: latestUser.isActive,
      });

      message.success("Cập nhật vai trò người dùng thành công.");

      setEditingUser(null);
      form.resetFields();

      await fetchData();
    } catch (error) {
      const apiError = error as {
        response?: {
          data?: {
            message?: string;
          };
        };
        errorFields?: unknown[];
      };

      if (apiError?.errorFields) {
        message.warning("Vui lòng chọn vai trò.");
      } else {
        message.error(
          apiError?.response?.data?.message ||
            (error instanceof Error
              ? error.message
              : "Cập nhật vai trò thất bại."),
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const columns = useMemo<ColumnsType<UserDto>>(
    () => [
      {
        title: "STT",
        key: "stt",
        width: 70,
        align: "center",
        render: (_value, _record, index) =>
          (currentPage - 1) * pageSize + index + 1,
      },
      {
        title: "Tên người dùng",
        dataIndex: "fullName",
        key: "fullName",
        render: (value: string) => value || "—",
      },
      {
        title: "Vai trò",
        key: "role",
        width: "35%",
        render: (_value, record) => record.roleName || record.roleCode || "—",
      },
      {
        title: "Cập nhật",
        key: "actions",
        width: "20%",
        align: "center",
        render: (_value, record) =>
          record.id === user?.userId ? (
            "—"
          ) : (
            <AppTableActions
              actions={[
                {
                  key: "edit",
                  icon: <SquarePen size={24} color="#F26D21" />,
                  tooltip: "Chỉnh sửa vai trò",
                  disabled: !canManageUsers,
                  onClick: () => openEditUser(record),
                },
              ]}
            />
          ),
      },
    ],
    [
      currentPage,
      pageSize,
      openEditUser,
      user?.userId,
      canManageUsers,
    ],
  );
  if (loading) {
    return <div style={{ padding: 24 }}>Đang tải chi tiết vai trò...</div>;
  }

  if (loadFailed || !role) {
    return (
      <div style={{ padding: 24 }}>
        Không thể tải chi tiết vai trò. Vui lòng tải lại trang.
      </div>
    );
  }

  return (
    <div className="role-detail-settings">
      <section className="role-detail-settings__header">
        <h2 className="role-detail-settings__title">Chi tiết vai trò</h2>

        <div className="role-detail-settings__meta">
          <div className="role-detail-settings__field">
            <span className="role-detail-settings__label">Tên vai trò:</span>
            <span className="role-detail-settings__value">
              {role.roleName || "—"}
            </span>
          </div>

          <div className="role-detail-settings__field">
            <span className="role-detail-settings__label">Mã vai trò:</span>
            <span className="role-detail-settings__value">
              {role.roleCode || "—"}
            </span>
          </div>

          <div className="role-detail-settings__field">
            <span className="role-detail-settings__label">
              Cập nhật lần cuối:
            </span>
            <span className="role-detail-settings__value">—</span>
          </div>

          <div className="role-detail-settings__field">
            <span className="role-detail-settings__label">Mô tả</span>
            <span className="role-detail-settings__value">
              {role.description || "—"}
            </span>
          </div>
        </div>
      </section>

      {canViewUsers && (
      <section className="role-detail-settings__table">
        <h2 className="role-detail-settings__title">
          Chỉnh sửa vai trò người dùng
        </h2>

        <div className="role-detail-settings__table-content">
          <AppTable<UserDto>
            columns={columns}
            dataSource={users}
            rowKey="id"
            loading={loading}
            selectable={false}
            pagination={{
              current: currentPage,
              pageSize,
              total: users.length,
              onChange: (page, size) => {
                setCurrentPage(page);
                setPageSize(size);
              },
            }}
          />
        </div>
      </section>
      )}

      <AppModal
        open={Boolean(editingUser) && canManageUsers}
        title="Chỉnh sửa vai trò người dùng"
        onCancel={closeEditUser}
        footer={
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 12,
            }}>
            <AppButton
              variant="outline"
              disabled={saving}
              onClick={closeEditUser}>
              Hủy
            </AppButton>

            <AppButton
              variant="primary"
              disabled={
                !canManageUsers ||
                saving ||
                roleOptions.length === 0
              }
              onClick={handleSaveUserRole}>
              {saving ? "Đang lưu..." : "Lưu"}
            </AppButton>
          </div>
        }>
        <AppForm form={form} layout="vertical">
          <Form.Item label="Người dùng">
            <div>
              <strong>{editingUser?.fullName}</strong> ({editingUser?.username})
            </div>
          </Form.Item>

          <Form.Item
            name="roleId"
            label="Chọn vai trò mới"
            rules={[
              {
                required: true,
                message: "Vui lòng chọn vai trò",
              },
            ]}>
            <AppSelect
              options={roleOptions}
              width="100%"
              disabled={!canManageUsers || saving}
            />
          </Form.Item>
        </AppForm>
      </AppModal>
    </div>
  );
}

export default RoleDetailSettings;
