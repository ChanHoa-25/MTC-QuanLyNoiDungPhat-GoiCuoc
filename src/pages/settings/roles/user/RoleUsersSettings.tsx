import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Key } from "react";
import type { ColumnsType } from "antd/es/table";
import { message } from "antd";
import { Plus, SquarePen, Trash2 } from "lucide-react";

import { useAuth } from "../../../../contexts/AuthContext";
import { useActionPanel } from "../../../../contexts/ActionPanelContext";
import { usePermission } from "../../../../contexts/PermissionContext";

import AppSelect from "../../../../components/common/AppSelect";
import AppSearch from "../../../../components/common/AppSearch";
import AppTable from "../../../../components/common/AppTable";
import AppTableActions from "../../../../components/common/AppTableActions";
import AppStatusTag from "../../../../components/common/AppStatusTag";
import AppConfirmModal from "../../../../components/common/AppConfirmModal";

import type { AppActionPanelItem } from "../../../../components/common/AppActionPanel";

import RoleUserModal from "./RoleUserModal";
import type { RoleUserModalMode } from "./RoleUserModal";
import { canViewRole, canAssignRole } from "../../../../utils/roleScope";
import {
  getAllowedFacilityIds,
  isUserInScope,
} from "../../../../utils/userScope";

import type {
  RoleUser,
  RoleUserFormValues,
  RoleUserStatus,
} from "../../types/roleUsers.types";

import { userApi, type UserDto } from "../../../../api/userApi";
import { rolesApi, type Role } from "../../../../api/rolesApi";

import "./RoleUsersSettings.css";

type PermissionTab = "assigned" | "unassigned";

const getAssignedStatus = (user: RoleUser): boolean => {
  return Boolean(user.roleId);
};

function RoleUsersSettings() {
  const { isSystemUser, user } = useAuth();
  const { setActions } = useActionPanel();
  const { hasPermission } = usePermission();

  const canViewUsers =
    isSystemUser || hasPermission("USERS_VIEW");

  const canManageUsers =
    isSystemUser ||
    (canViewUsers && hasPermission("USERS_MANAGE"));

  const organizationId = user?.organizationId ?? null;
  const rootFacilityId = user?.facilityId ?? null;
  const requestRef = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);

  const [users, setUsers] = useState<RoleUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);

  const [permissionTab, setPermissionTab] = useState<PermissionTab>("assigned");

  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [keyword, setKeyword] = useState("");

  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<RoleUserModalMode>("create");

  const [editingUser, setEditingUser] = useState<RoleUser | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const fetchData = useCallback(async () => {
    const requestId = ++requestRef.current;

    try {
      setLoading(true);
      setSelectedRowKeys([]);

      if (!isSystemUser && !organizationId) {
        setUsers([]);
        setRoles([]);
        return;
      }
      const allowedFacilityIds =
        !isSystemUser && organizationId && rootFacilityId
          ? await getAllowedFacilityIds(organizationId, rootFacilityId)
          : null;

      if (requestId !== requestRef.current) return;

      const query = {
        PageSize: 100,
        OrganizationId: isSystemUser
          ? undefined
          : (organizationId ?? undefined),
      };

      const [firstPage, rolesRes] = await Promise.all([
        userApi.getAll({
          ...query,
          Page: 1,
        }),
        rolesApi.getRoles(
          isSystemUser ? undefined : (organizationId ?? undefined),
        ),
      ]);

      if (requestId !== requestRef.current) return;

      const userMap = new Map<string, UserDto>();

      firstPage.items.forEach((item) => {
        userMap.set(item.id, item);
      });

      for (let page = 2; page <= firstPage.totalPages; page++) {
        const result = await userApi.getAll({
          ...query,
          Page: page,
        });

        if (requestId !== requestRef.current) return;

        result.items.forEach((item) => {
          userMap.set(item.id, item);
        });
      }

      const scopedUsers = Array.from(userMap.values()).filter((item) =>
        isUserInScope(
          item,
          isSystemUser,
          organizationId,
          rootFacilityId,
          allowedFacilityIds,
        ),
      );

      const scopedRoles = rolesRes.filter((role) =>
        canViewRole(role, isSystemUser, organizationId),
      );

      const mappedUsers: RoleUser[] = scopedUsers
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
        .map((item) => ({
          id: item.id,
          rawId: item.id,
          username: item.username,
          fullName: item.fullName,
          email: item.email ?? "",
          phone: item.phoneNumber ?? "",
          identityNumber: "",
          role: item.roleId
            ? item.roleName || item.roleCode || "—"
            : "Chưa phân quyền",
          roleId: item.roleId,
          status: item.isActive ? "active" : "inactive",
          timezone: "",
          updatedAt: "",
          organizationId: item.organizationId,
          facilityId: item.facilityId,
          isAssigned: Boolean(item.roleId),
        }));

      setRoles(scopedRoles);
      setUsers(mappedUsers);
      setCurrentPage(1);
    } catch (err: unknown) {
      if (requestId !== requestRef.current) return;

      setUsers([]);
      setRoles([]);

      message.error(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách người dùng",
      );
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, [isSystemUser, organizationId, rootFacilityId]);

  useEffect(() => {
    void fetchData();

    return () => {
      requestRef.current += 1;
    };
  }, [fetchData]);

  const roleOptions = useMemo(
    () =>
      roles.map((role) => ({
        label: role.roleName,
        value: role.roleCode,
      })),
    [roles],
  );

  const filteredUsers = useMemo(() => {
    const search = keyword.trim().toLowerCase();

    return users.filter((item) => {
      if (isSystemUser) {
        const assigned = getAssignedStatus(item);

        if (permissionTab === "assigned" && !assigned) {
          return false;
        }

        if (permissionTab === "unassigned" && assigned) {
          return false;
        }
      }

      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;

      const matchesRole =
        isSystemUser ||
        roleFilter === "all" ||
        roles.some(
          (role) => role.id === item.roleId && role.roleCode === roleFilter,
        );

      const matchesKeyword =
        !search ||
        [
          item.username,
          item.fullName,
          item.email,
          item.role,
          item.phone,
          item.identityNumber,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(search),
        );

      return matchesStatus && matchesRole && matchesKeyword;
    });
  }, [
    users,
    roles,
    isSystemUser,
    permissionTab,
    statusFilter,
    roleFilter,
    keyword,
  ]);

  const handlePermissionTabChange = (tab: PermissionTab) => {
    setPermissionTab(tab);
    setSelectedRowKeys([]);
    setCurrentPage(1);
    setStatusFilter("all");
    setKeyword("");
  };

  const openCreateModal = useCallback(() => {
    if (isSystemUser || !canManageUsers) return;

    setEditingUser(null);
    setModalMode("create");
    setModalOpen(true);
  }, [isSystemUser, canManageUsers]);

  const openEditModal = useCallback(
    (record: RoleUser) => {
      if (!canManageUsers) return;

      setEditingUser(record);
      setModalMode("edit");
      setModalOpen(true);
    },
    [canManageUsers],
  );

  const closeModal = useCallback(() => {
    if (savingRef.current) return;

    setModalOpen(false);
    setEditingUser(null);
  }, []);

  const handleSaveUser = async (values: RoleUserFormValues) => {
    if (!canManageUsers || savingRef.current) return;

    savingRef.current = true;

    try {
      const matchedRole = roles.find(
        (role) =>
          role.roleCode === values.role || role.roleName === values.role,
      );

      if (
        !matchedRole ||
        !canAssignRole(matchedRole, isSystemUser, organizationId)
      ) {
        throw new Error("Vui lòng chọn vai trò hợp lệ.");
      }

      const roleId = matchedRole.id;

      if (modalMode === "create") {
        if (isSystemUser) {
          throw new Error(
            "Không hỗ trợ thêm tài khoản System User tại trang này.",
          );
        }

        if (!organizationId) {
          throw new Error("Không xác định được tổ chức hiện tại.");
        }

        if (!values.password) {
          throw new Error("Vui lòng nhập mật khẩu.");
        }

        await userApi.create({
          username: values.username.trim(),
          password: values.password,
          fullName: values.fullName.trim(),
          email: values.email.trim() || null,
          phoneNumber: values.phone.trim() || null,
          organizationId,
          facilityId: rootFacilityId,
          roleId,
          isActive: values.status === "active",
        });

        message.success("Thêm tài khoản thành công");
      } else {
        if (!editingUser?.rawId) {
          throw new Error("Không xác định được tài khoản cần cập nhật.");
        }

        const latestUser = await userApi.getById(editingUser.rawId);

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

        if (!canEditUser) {
          throw new Error("Tài khoản không thuộc phạm vi quản lý.");
        }

        if (
          latestUser.username.toLowerCase() === user?.username?.toLowerCase()
        ) {
          throw new Error(
            "Không thể thay đổi phân quyền của tài khoản đang đăng nhập.",
          );
        }

        await userApi.update(latestUser.id, {
          fullName: latestUser.fullName,
          email: latestUser.email,
          phoneNumber: latestUser.phoneNumber,
          organizationId: latestUser.organizationId,
          facilityId: latestUser.facilityId,
          roleId,
          isActive: values.status === "active",
        });

        message.success("Cập nhật tài khoản thành công");

        if (isSystemUser) {
          setPermissionTab("assigned");
        }
      }

      setModalOpen(false);
      setEditingUser(null);
      setSelectedRowKeys([]);
      setCurrentPage(1);

      await fetchData();
    } catch (err: unknown) {
      message.error(
        err instanceof Error
          ? err.message
          : "Thao tác người dùng thất bại",
      );
    } finally {
      savingRef.current = false;
    }
  };
  const openDeleteModal = useCallback(() => {
    if (!canManageUsers) return;

    if (selectedRowKeys.length === 0) {
      message.warning("Vui lòng chọn người dùng cần xóa");
      return;
    }

    setDeleteModalOpen(true);
  }, [selectedRowKeys.length, canManageUsers]);

  const handleConfirmDelete = async () => {
    if (!canManageUsers || deletingRef.current) return;

    deletingRef.current = true;

    let successCount = 0;
    let failedCount = 0;

    try {
      const selectedUsers = filteredUsers.filter((item) =>
        selectedRowKeys.includes(item.id),
      );

      if (selectedUsers.length === 0) {
        message.warning("Vui lòng chọn người dùng cần xóa.");
        return;
      }

      const allowedFacilityIds =
        !isSystemUser && organizationId && rootFacilityId
          ? await getAllowedFacilityIds(organizationId, rootFacilityId)
          : null;

      for (const item of selectedUsers) {
        if (!item.rawId) {
          failedCount++;
          continue;
        }

        try {
          const latestUser = await userApi.getById(item.rawId);

          const canDeleteUser = isUserInScope(
            latestUser,
            isSystemUser,
            organizationId,
            rootFacilityId,
            allowedFacilityIds,
          );

          const isCurrentUser =
            latestUser.username.toLowerCase() === user?.username?.toLowerCase();

          const isAdmin = latestUser.username.toLowerCase() === "admin";

          if (!canDeleteUser || isCurrentUser || isAdmin) {
            failedCount++;
            continue;
          }

          await userApi.remove(latestUser.id);

          successCount++;
        } catch {
          failedCount++;
        }
      }

      if (successCount > 0) {
        message.success(`Đã xóa ${successCount} tài khoản người dùng.`);
      }

      if (failedCount > 0) {
        message.warning(`Không thể xóa ${failedCount} tài khoản người dùng.`);
      }
    } catch (err: unknown) {
      message.error(
        err instanceof Error
          ? err.message
          : "Không thể xóa người dùng.",
      );
    } finally {
      setSelectedRowKeys([]);
      setCurrentPage(1);
      setDeleteModalOpen(false);

      try {
        await fetchData();
      } finally {
        deletingRef.current = false;
      }
    }
  };

  const actions = useMemo<AppActionPanelItem[]>(
    () => [
      ...(!isSystemUser
        ? [
            {
              key: "add-user",
              icon: <Plus size={24} />,
              tooltip: "Thêm tài khoản quản trị",
              disabled: !canManageUsers || loading,
              onClick: openCreateModal,
            },
          ]
        : []),
      {
        key: "delete-user",
        icon: <Trash2 size={24} />,
        tooltip: "Xóa người dùng",
        danger: true,
        disabled:
          !canManageUsers ||
          loading ||
          selectedRowKeys.length === 0,
        onClick: openDeleteModal,
      },
    ],
    [
      isSystemUser,
      canManageUsers,
      loading,
      openCreateModal,
      openDeleteModal,
      selectedRowKeys.length,
    ],
  );

  useEffect(() => {
    setActions(actions);
  }, [actions, setActions]);

  useEffect(() => {
    return () => {
      setActions([]);
    };
  }, [setActions]);

  const columns = useMemo<ColumnsType<RoleUser>>(() => {
    const result: ColumnsType<RoleUser> = [
      {
        title: "Tên đăng nhập",
        dataIndex: "username",
        key: "username",
        width: 150,
        render: (value: string) => value || "—",
      },
      {
        title: "Tên người dùng",
        dataIndex: "fullName",
        key: "fullName",
        width: 180,
        render: (value: string) => value || "—",
      },
    ];

    if (isSystemUser) {
      result.push({
        title: "Số điện thoại",
        dataIndex: "phone",
        key: "phone",
        width: 150,
        render: (value: string) => value || "—",
      });
    }

    result.push({
      title: "Email",
      dataIndex: "email",
      key: "email",
      width: 220,
      render: (value: string) => value || "—",
    });

    if (isSystemUser) {
      result.push({
        title: "Số CMND/CCCD",
        dataIndex: "identityNumber",
        key: "identityNumber",
        width: 160,
        render: (value: string) => value || "—",
      });
    }

    if (!isSystemUser) {
      result.push({
        title: "Vai trò",
        dataIndex: "role",
        key: "role",
        width: 150,
        render: (value: string) => value || "—",
      });
    }

    result.push({
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      width: 170,
      render: (status: RoleUserStatus) => (
        <AppStatusTag
          type="status"
          variant={status === "active" ? "green" : "yellow"}
          label={status === "active" ? "Đang hoạt động" : "Ngưng hoạt động"}
        />
      ),
    });

    if (isSystemUser && permissionTab === "assigned") {
      result.push({
        title: "Vai trò",
        dataIndex: "role",
        key: "role",
        width: 150,
        render: (value: string) => value || "—",
      });
    }

    if (!isSystemUser) {
      result.push({
        title: "Cập nhật lần cuối",
        dataIndex: "updatedAt",
        key: "updatedAt",
        width: 190,
        render: (value: string) => value || "—",
      });
    }

    result.push({
      title: "Cập nhật",
      key: "actions",
      width: 100,
      align: "center",
      render: (_value, record) => (
        <AppTableActions
          actions={[
            {
              key: "edit",
              icon: <SquarePen size={20} />,
              tooltip: "Cập nhật người dùng",
              disabled: !canManageUsers,
              onClick: () => openEditModal(record),
            },
          ]}
        />
      ),
    });

    return result;
  }, [isSystemUser, permissionTab, openEditModal, canManageUsers]);

  return (
    <section className="role-users-settings">
      {isSystemUser && (
        <div className="role-users-settings__permission-tabs">
          <button
            type="button"
            className={permissionTab === "assigned" ? "active" : ""}
            onClick={() => handlePermissionTabChange("assigned")}>
            Đã phân quyền
          </button>

          <button
            type="button"
            className={permissionTab === "unassigned" ? "active" : ""}
            onClick={() => handlePermissionTabChange("unassigned")}>
            Chưa phân quyền
          </button>
        </div>
      )}

      <h2 className="role-users-settings__title">
        {isSystemUser && permissionTab === "unassigned"
          ? "Danh sách tài khoản chưa phân quyền"
          : "Danh sách người dùng hệ thống"}
      </h2>

      <div className="role-users-settings__filters">
        <div className="role-users-settings__filter-group">
          <label>Trạng thái</label>

          <AppSelect
            width={180}
            value={statusFilter}
            options={[
              {
                label: "Tất cả",
                value: "all",
              },
              {
                label: "Đang hoạt động",
                value: "active",
              },
              {
                label: "Ngưng hoạt động",
                value: "inactive",
              },
            ]}
            onChange={(value) => {
              setStatusFilter(String(value ?? "all"));
              setSelectedRowKeys([]);
              setCurrentPage(1);
            }}
          />
        </div>

        {!isSystemUser && (
          <div className="role-users-settings__filter-group">
            <label>Vai trò</label>

            <AppSelect
              width={180}
              value={roleFilter}
              options={[
                {
                  label: "Tất cả",
                  value: "all",
                },
                ...roleOptions,
              ]}
              onChange={(value) => {
                setRoleFilter(String(value ?? "all"));
                setSelectedRowKeys([]);
                setCurrentPage(1);
              }}
            />
          </div>
        )}

        <div className="role-users-settings__filter-group role-users-settings__search">
          <label htmlFor="role-users-search">Từ khóa</label>

          <AppSearch
            id="role-users-search"
            width={345}
            value={keyword}
            placeholder="Nhập từ khóa"
            onChange={(value) => {
              setKeyword(value);
              setSelectedRowKeys([]);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      <div className="role-users-settings__table">
        <AppTable<RoleUser>
          rowKey="id"
          columns={columns}
          dataSource={filteredUsers}
          loading={loading}
          selectable
          rowSelection={{
            selectedRowKeys: canManageUsers ? selectedRowKeys : [],
            onChange: (keys) => {
              if (!canManageUsers) return;

              setSelectedRowKeys([...keys]);
            },
            preserveSelectedRowKeys: true,
            getCheckboxProps: (record) => ({
              disabled:
                !canManageUsers ||
                record.username.toLowerCase() ===
                  user?.username?.toLowerCase() ||
                record.username.toLowerCase() === "admin",
            }),
          }}
          selectedLabel="người dùng"
          showSelectedCount
          pagination={{
            current: currentPage,
            pageSize,
            total: filteredUsers.length,
            onChange: (page, size) => {
              setCurrentPage(size !== pageSize ? 1 : page);
              setPageSize(size);
            },
          }}
        />
      </div>

      <RoleUserModal
        open={modalOpen && canManageUsers}
        mode={modalMode}
        user={editingUser}
        existingUsers={users}
        roleOptions={roleOptions}
        isSystemUser={isSystemUser}
        onSave={handleSaveUser}
        onCancel={closeModal}
      />

      <AppConfirmModal
        open={deleteModalOpen && canManageUsers}
        type="delete"
        title="Xác nhận xóa người dùng"
        description={
          <>
            Các tài khoản người dùng được chọn sẽ bị xóa.
            <br />
            Bạn có chắc chắn muốn tiếp tục?
          </>
        }
        confirmText="Tiếp tục"
        cancelText="Hủy"
        showIcon={false}
        width={500}
        className="role-users-delete-modal"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deletingRef.current) {
            setDeleteModalOpen(false);
          }
        }}
      />
    </section>
  );
}

export default RoleUsersSettings;
