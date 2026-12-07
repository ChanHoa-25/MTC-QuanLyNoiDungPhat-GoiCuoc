import { useCallback, useEffect, useMemo, useState } from "react";
import type { Key } from "react";
import type { ColumnsType } from "antd/es/table";
import { message } from "antd";
import { Info, Plus, SquarePen, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { usePermission } from "../../../contexts/PermissionContext";

import { ROUTES } from "../../../constants/route.constants";

import AppTabs from "../../../components/common/AppTabs";
import AppSearch from "../../../components/common/AppSearch";
import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";

import { useAuth } from "../../../contexts/AuthContext";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import type { AppActionPanelItem } from "../../../components/common/AppActionPanel";

import type { Role } from "../types/roles.types";
import { rolesApi } from "../../../api/rolesApi";
import { canViewRole } from "../../../utils/roleScope";

import RoleUsersSettings from "./user/RoleUsersSettings";

import "./RolesSettings.css";

type RoleTab = "roles" | "users";

function RolesSettings() {
  const { user, isSystemUser } = useAuth();
  const { setActions } = useActionPanel();
  const { hasPermission } = usePermission();

  const canViewUsers = isSystemUser || hasPermission("USERS_VIEW");

  const roleTabs = useMemo(
    () => [
      { key: "roles", label: "Danh sách vai trò" },
      ...(canViewUsers ? [{ key: "users", label: "Người dùng" }] : []),
    ],
    [canViewUsers],
  );

  const navigate = useNavigate();
  const rolesBasePath = ROUTES.SETTINGS_ROLES;

  const organizationId = user?.organizationId;

  const [activeTab, setActiveTab] = useState<RoleTab>("roles");
  useEffect(() => {
    if (!canViewUsers && activeTab === "users") {
      setActiveTab("roles");
    }
  }, [canViewUsers, activeTab]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [keyword, setKeyword] = useState("");
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    let active = true;

    const fetchRoles = async () => {
      setLoading(true);
      setLoadFailed(false);
      setRoles([]);
      setSelectedRowKeys([]);

      try {
        if (!isSystemUser && !organizationId) {
          throw new Error("Không xác định được tổ chức.");
        }

        const data = await rolesApi.getRoles(
          isSystemUser ? undefined : organizationId,
        );

        if (!Array.isArray(data)) {
          throw new Error("Dữ liệu vai trò không hợp lệ.");
        }

        const scopedRoles = data.filter((item) =>
          canViewRole(item, isSystemUser, organizationId),
        );

        const mapped: Role[] = scopedRoles.map((item) => ({
          id: item.id,
          name: item.roleName,
          code: item.roleCode,
          description: item.description ?? "",
          updatedAt: "",
          isSystemRole: item.isSystemRole,
        }));

        if (!active) return;

        setRoles([...mapped].reverse());
        setCurrentPage(1);
      } catch (error) {
        if (!active) return;

        console.error("Lỗi khi tải danh sách vai trò:", error);

        setRoles([]);
        setLoadFailed(true);

        message.error("Không thể tải danh sách vai trò");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchRoles();

    return () => {
      active = false;
    };
  }, [isSystemUser, organizationId]);

  const filteredRoles = useMemo(() => {
    const search = keyword.trim().toLowerCase();

    if (!search) {
      return roles;
    }

    return roles.filter((role) =>
      [role.name, role.code, role.description].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(search),
      ),
    );
  }, [roles, keyword]);

  const openCreateRole = useCallback(() => {
    navigate(`${rolesBasePath}/create`);
  }, [navigate, rolesBasePath]);

  const handleDeleteRole = useCallback(() => {
    message.warning("Backend chưa hỗ trợ chức năng xóa vai trò.");
  }, []);

  const actions = useMemo<AppActionPanelItem[]>(
    () => [
      {
        key: "add-role",
        icon: <Plus size={24} />,
        tooltip: "Thêm vai trò",
        disabled: loading || loadFailed,
        onClick: openCreateRole,
      },
      {
        key: "delete-role",
        icon: <Trash2 size={24} />,
        tooltip: "Xóa vai trò - Backend chưa hỗ trợ",
        danger: true,
        disabled: loading || loadFailed || selectedRowKeys.length === 0,
        onClick: handleDeleteRole,
      },
    ],
    [
      loading,
      loadFailed,
      selectedRowKeys.length,
      openCreateRole,
      handleDeleteRole,
    ],
  );

  useEffect(() => {
    if (activeTab !== "roles") return;

    setActions(actions);

    return () => {
      setActions([]);
    };
  }, [activeTab, actions, setActions]);

  const columns = useMemo<ColumnsType<Role>>(() => {
    const result: ColumnsType<Role> = [];

    result.push(
      {
        title: "Tên vai trò",
        dataIndex: "name",
        key: "name",
        width: 200,
      },
      {
        title: "Mã vai trò",
        dataIndex: "code",
        key: "code",
        width: 180,
      },
      {
        title: "Mô tả vai trò",
        dataIndex: "description",
        key: "description",
        render: (value: string) => value || "—",
      },
    );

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
      title: "Hành động",
      key: "actions",
      width: 120,
      align: "center",
      render: (_value, record) => (
        <AppTableActions
          actions={[
            ...(isSystemUser || !record.isSystemRole
              ? [
                  {
                    key: "edit",
                    icon: <SquarePen size={24} color="#F26D21" />,
                    tooltip: "Chỉnh sửa",
                    onClick: () =>
                      navigate(`${rolesBasePath}/${record.id}/edit`),
                  },
                ]
              : []),
            {
              key: "view",
              icon: <Info size={24} color="#F26D21" />,
              tooltip: "Xem chi tiết",
              onClick: () => navigate(`${rolesBasePath}/${record.id}`),
            },
          ]}
        />
      ),
    });

    return result;
  }, [isSystemUser, currentPage, pageSize, navigate, rolesBasePath]);

  return (
    <div className="roles-settings">
      <AppTabs
        items={roleTabs}
        activeKey={activeTab}
        onChange={(key) => {
          if (key === "users" && !canViewUsers) {
            return;
          }

          setActiveTab(key as RoleTab);
          setSelectedRowKeys([]);
        }}
      />

      {activeTab === "roles" ? (
        <section className="roles-settings__content">
          <h2 className="roles-settings__title">Danh sách vai trò</h2>

          <div className="roles-settings__filter">
            <label htmlFor="roles-search">Từ khóa</label>

            <AppSearch
              id="roles-search"
              placeholder="Nhập từ khóa"
              width={345}
              value={keyword}
              onChange={(value) => {
                setKeyword(value);
                setCurrentPage(1);
                setSelectedRowKeys([]);
              }}
            />
          </div>

          {loadFailed && (
            <div className="roles-settings__placeholder">
              Không thể tải danh sách vai trò. Vui lòng tải lại trang.
            </div>
          )}

          <div className="roles-settings__table">
            <AppTable<Role>
              columns={columns}
              dataSource={filteredRoles}
              rowKey="id"
              loading={loading}
              selectable
              rowSelection={{
                selectedRowKeys,
                onChange: setSelectedRowKeys,
              }}
              selectedLabel="vai trò"
              showSelectedCount
              pagination={{
                current: currentPage,
                pageSize,
                total: filteredRoles.length,
                onChange: (page, size) => {
                  setCurrentPage(page);
                  setPageSize(size);
                },
              }}
            />
          </div>
        </section>
      ) : canViewUsers ? (
        <RoleUsersSettings />
      ) : null}
    </div>
  );
}

export default RolesSettings;
