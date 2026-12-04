import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Key } from "react";
import { Table, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Info, Minus, Plus, SquarePen, Trash2 } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SYSTEM_ROUTES } from "../../../constants/route.constants";

import { useActionPanel } from "../../../contexts/ActionPanelContext";

import AppTabs from "../../../components/common/AppTabs";
import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import AppSelect from "../../../components/common/AppSelect";
import AppSearch from "../../../components/common/AppSearch";
import AppStatusTag from "../../../components/common/AppStatusTag";
import AppConfirmModal from "../../../components/common/AppConfirmModal";

import packageApi from "../../../api/packageApi";
import { mapPackageGroups } from "./utils/packageMapper";
import axios from "axios";

import type {
  PackageGroup,
  PackageItem,
  PackageStatus,
} from "./types/package.types";

import { PACKAGE_STATUS_LABELS } from "./types/package.types";

import PackageHistory from "./PackageHistory/PackageHistory";
import UpgradePackages from "./UpgradePackages/UpgradePackages";

import "./PackagesPage.css";

type PackageTab = "list" | "upgrade" | "history";

type PackageTableRow = {
  key: string;
  id: string;
  capacity: string;
  name: string;
  duration: string;
  deviceLimit: string;
  price: number | null;
  visibility: string;
  registrations: number | null;
  createdAt: string;
  status: PackageStatus | null;
  isGroup: boolean;
  isSingle?: boolean;
  children?: PackageTableRow[];
};

const PAGE_SIZE = 10;

const STATUS_VARIANTS: Record<
  PackageStatus,
  "green" | "yellow" | "red" | "gray"
> = {
  active: "green",
  inactive: "yellow",
  stopped: "red",
  expired: "gray",
  unknown: "gray",
};

const STATUS_OPTIONS = [
  { label: "Tất cả", value: "ALL" },
  { label: "Đang kinh doanh", value: "active" },
  { label: "Chưa kinh doanh", value: "inactive" },
  { label: "Ngưng kinh doanh", value: "stopped" },
  { label: "Đã kết thúc", value: "expired" },
];

const DURATION_OPTIONS = [
  { label: "Tất cả", value: "ALL" },
  { label: "1 tháng", value: "1 tháng" },
  { label: "6 tháng", value: "6 tháng" },
  { label: "1 năm", value: "1 năm" },
];

const formatPrice = (price: number | null): string => {
  if (price === null) return "";

  return `${new Intl.NumberFormat("vi-VN").format(price)} VND/tháng`;
};

const toTableRow = (item: PackageItem): PackageTableRow => ({
  key: item.id,
  id: item.id,
  capacity: item.capacity,
  name: item.name,
  duration: item.duration,
  deviceLimit: item.deviceLimit,
  price: item.price,
  visibility: item.visibility,
  registrations: item.registrations,
  createdAt: item.createdAt,
  status: item.status,
  isGroup: false,
  isSingle: false,
});
const DELETABLE_PACKAGE_STATUSES: PackageStatus[] = [
  "inactive",
  "stopped",
  "expired",
];

const canDeletePackage = (status: PackageStatus | null): boolean => {
  return status !== null && DELETABLE_PACKAGE_STATUSES.includes(status);
};

const getPackageDeleteError = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;

    if (typeof data?.message === "string") {
      return data.message;
    }

    if (typeof data?.title === "string") {
      return data.title;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Không thể xóa gói cước";
};

function PackagesPage() {
  const navigate = useNavigate();
  const { setActions } = useActionPanel();

  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get("tab");

  const activeTab: PackageTab =
    tabParam === "upgrade" || tabParam === "history" ? tabParam : "list";
  const [groups, setGroups] = useState<PackageGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [durationFilter, setDurationFilter] = useState("ALL");
  const [keyword, setKeyword] = useState("");

  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);

  const [expandedRowKeys, setExpandedRowKeys] = useState<Key[]>([]);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [deleteTargets, setDeleteTargets] = useState<PackageTableRow[]>([]);

  const [deleting, setDeleting] = useState(false);

  const deletingRef = useRef(false);

  const [reloadVersion, setReloadVersion] = useState(0);
  const [upgradeCreateOpen, setUpgradeCreateOpen] = useState(false);
  const [upgradeDeleteVersion, setUpgradeDeleteVersion] = useState(0);

  const [upgradeCanDelete, setUpgradeCanDelete] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);

  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;

    const fetchPackages = async () => {
      setLoading(true);
      setLoadError("");

      try {
        const response = await packageApi.getAll();

        if (cancelled) return;

        const mappedGroups = mapPackageGroups(response);

        setGroups(mappedGroups);

        setExpandedRowKeys(
          mappedGroups
            .filter((group) => group.packages.length > 1)
            .map((group) => group.id),
        );

        setSelectedRowKeys([]);
        setCurrentPage(1);
      } catch (error) {
        if (cancelled) return;

        setGroups([]);
        setExpandedRowKeys([]);
        setSelectedRowKeys([]);

        const errorMessage =
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách gói cước";

        setLoadError(errorMessage);
        message.error(errorMessage);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchPackages();

    return () => {
      cancelled = true;
    };
  }, [reloadVersion]);

  const filteredGroups = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();

    return groups
      .map((group) => {
        const packages = group.packages.filter((item) => {
          const matchesStatus =
            statusFilter === "ALL" || item.status === statusFilter;

          const matchesDuration =
            durationFilter === "ALL" || item.duration === durationFilter;

          const matchesKeyword =
            normalizedKeyword.length === 0 ||
            [group.capacity, group.name, item.name, item.visibility].some(
              (value) => value.toLowerCase().includes(normalizedKeyword),
            );

          return matchesStatus && matchesDuration && matchesKeyword;
        });

        return {
          ...group,
          packages,
        };
      })
      .filter((group) => group.packages.length > 0);
  }, [groups, statusFilter, durationFilter, keyword]);

  const filteredPackages = useMemo(
    () => filteredGroups.flatMap((group) => group.packages),
    [filteredGroups],
  );

  const tableData = useMemo<PackageTableRow[]>(() => {
    const startIndex = (currentPage - 1) * pageSize;

    const pageIds = new Set(
      filteredPackages
        .slice(startIndex, startIndex + pageSize)
        .map((item) => item.id),
    );

    return filteredGroups.flatMap((group): PackageTableRow[] => {
      const children = group.packages
        .filter((item) => pageIds.has(item.id))
        .map(toTableRow);

      if (children.length === 0) {
        return [];
      }

      const originalGroup = groups.find((item) => item.id === group.id);

      if (originalGroup?.packages.length === 1) {
        return [
          {
            ...children[0],
            key: group.id,
            isGroup: true,
            isSingle: true,
          },
        ];
      }

      return [
        {
          key: group.id,
          id: group.id,
          capacity: group.capacity,
          name: group.name,
          duration: "",
          deviceLimit: "",
          price: null,
          visibility: "",
          registrations: null,
          createdAt: "",
          status: null,
          isGroup: true,
          isSingle: false,
          children,
        },
      ];
    });
  }, [groups, filteredGroups, filteredPackages, currentPage, pageSize]);

  const resetPagination = () => {
    setCurrentPage(1);
    setSelectedRowKeys([]);
  };

  const handleToggleGroup = useCallback((groupId: string) => {
    setExpandedRowKeys((previous) =>
      previous.includes(groupId)
        ? previous.filter((key) => key !== groupId)
        : [...previous, groupId],
    );
  }, []);

  const handleAdd = useCallback(() => {
    navigate(`${SYSTEM_ROUTES.PACKAGES}/create`);
  }, [navigate]);
  const handleEdit = useCallback(
    (row: PackageTableRow) => {
      if (row.id.startsWith("capacity-")) {
        message.warning("Hệ thống chưa hỗ trợ chỉnh sửa nhóm nhiều gói cước");
        return;
      }

      navigate(`${SYSTEM_ROUTES.PACKAGES}/${encodeURIComponent(row.id)}/edit`);
    },
    [navigate],
  );
  const handleDetail = useCallback(
    (row: PackageTableRow) => {
      navigate(`${SYSTEM_ROUTES.PACKAGES}/${encodeURIComponent(row.id)}`);
    },
    [navigate],
  );

  const handleRequestDelete = useCallback(() => {
    if (loading || deletingRef.current) return;

    if (selectedRowKeys.length === 0) {
      message.warning("Vui lòng chọn gói cước cần xóa");
      return;
    }

    const selectedRows = tableData.filter((row) =>
      selectedRowKeys.includes(row.key),
    );

    if (selectedRows.length === 0) {
      message.warning("Không tìm thấy gói cước đã chọn");
      return;
    }

    const unsupportedRows = selectedRows.filter(
      (row) => !row.isSingle || row.id.startsWith("capacity-"),
    );

    if (unsupportedRows.length > 0) {
      message.warning("Hệ thống chưa hỗ trợ xóa nhóm nhiều gói cước");
      return;
    }

    const invalidRows = selectedRows.filter(
      (row) => !canDeletePackage(row.status),
    );

    if (invalidRows.length > 0) {
      message.warning(
        "Chỉ được xóa gói cước Chưa kinh doanh, Ngưng kinh doanh hoặc Đã kết thúc",
      );
      return;
    }

    setDeleteTargets(selectedRows);
    setDeleteModalOpen(true);
  }, [loading, selectedRowKeys, tableData]);

  const handleCancelDelete = () => {
    if (deletingRef.current) return;

    setDeleteModalOpen(false);
    setDeleteTargets([]);
  };

  const handleConfirmDelete = async () => {
    if (deletingRef.current || deleteTargets.length === 0) {
      return;
    }

    deletingRef.current = true;
    setDeleting(true);

    let successCount = 0;

    const failedPackages: string[] = [];

    try {
      for (const row of deleteTargets) {
        try {
          await packageApi.remove(row.id);

          successCount += 1;
        } catch (error) {
          failedPackages.push(`${row.name}: ${getPackageDeleteError(error)}`);
        }
      }

      setDeleteModalOpen(false);
      setDeleteTargets([]);
      setSelectedRowKeys([]);

      if (failedPackages.length === 0) {
        message.success(
          successCount === 1
            ? "Xóa gói cước thành công"
            : `Xóa thành công ${successCount} gói cước`,
        );
      } else if (successCount > 0) {
        message.warning(
          `Đã xóa ${successCount} gói cước. ${failedPackages.length} gói xóa thất bại.`,
        );

        message.error(failedPackages.join("; "));
      } else {
        message.error(failedPackages.join("; "));
      }
    } finally {
      setReloadVersion((previous) => previous + 1);

      deletingRef.current = false;
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (activeTab === "upgrade") {
      setActions([
        {
          key: "add",
          icon: <Plus />,
          tooltip: "Thêm gói nâng cấp",
          onClick: () => setUpgradeCreateOpen(true),
        },
        {
          key: "delete",
          icon: <Trash2 />,
          tooltip: "Xóa gói nâng cấp",
          danger: true,
          disabled: !upgradeCanDelete,
          onClick: () => setUpgradeDeleteVersion((previous) => previous + 1),
        },
      ]);

      return () => {
        setActions([]);
      };
    }

    if (activeTab !== "list") {
      setActions([]);
      return;
    }
    setActions([
      {
        key: "add",
        icon: <Plus />,
        tooltip: "Thêm gói cước",
        onClick: handleAdd,
      },
      {
        key: "delete",
        icon: <Trash2 />,
        tooltip: "Xóa gói cước",
        danger: true,
        disabled: loading || deleting || selectedRowKeys.length === 0,
        onClick: handleRequestDelete,
      },
    ]);

    return () => setActions([]);
  }, [
    activeTab,
    setActions,
    handleAdd,
    handleRequestDelete,
    loading,
    deleting,
    selectedRowKeys.length,
    upgradeCanDelete,
  ]);

  const columns: ColumnsType<PackageTableRow> = useMemo(
    () => [
      {
        title: "",
        key: "expander",
        width: 32,
        className: "packages-expander-col",
        render: (_: unknown, row: PackageTableRow) => {
          if (!row.isGroup || row.isSingle) {
            return null;
          }

          const expanded = expandedRowKeys.includes(row.key);

          return (
            <button
              type="button"
              className="packages-expand-button"
              aria-label={
                expanded
                  ? `Thu gọn nhóm ${row.capacity}`
                  : `Mở rộng nhóm ${row.capacity}`
              }
              aria-expanded={expanded}
              onClick={(event) => {
                event.stopPropagation();
                handleToggleGroup(row.key);
              }}>
              {expanded ? <Minus size={12} /> : <Plus size={12} />}
            </button>
          );
        },
      },
      Table.SELECTION_COLUMN,
      {
        title: "Dung lượng",
        dataIndex: "capacity",
        key: "capacity",
        width: 110,
        render: (value: string, row: PackageTableRow) =>
          row.isGroup ? value : null,
      },
      {
        title: "Tên",
        dataIndex: "name",
        key: "name",
        width: 125,
      },
      {
        title: "Thời hạn",
        dataIndex: "duration",
        key: "duration",
        width: 95,
      },
      {
        title: "GH thiết bị",
        dataIndex: "deviceLimit",
        key: "deviceLimit",
        width: 115,
      },
      {
        title: "Giá gói cước",
        dataIndex: "price",
        key: "price",
        width: 120,
        render: (value: number | null) => formatPrice(value),
      },
      {
        title: "Công khai gói cước",
        dataIndex: "visibility",
        key: "visibility",
        width: 170,
      },
      {
        title: "Lượt đăng ký",
        dataIndex: "registrations",
        key: "registrations",
        width: 100,
        render: (value: number | null, row: PackageTableRow) =>
          row.isGroup && !row.isSingle ? "" : (value ?? "—"),
      },
      {
        title: "Thời gian tạo",
        dataIndex: "createdAt",
        key: "createdAt",
        width: 110,
      },
      {
        title: "Trạng thái",
        dataIndex: "status",
        key: "status",
        width: 145,
        render: (status: PackageStatus | null) => {
          if (!status) return null;

          return (
            <AppStatusTag
              type="status"
              variant={STATUS_VARIANTS[status]}
              label={PACKAGE_STATUS_LABELS[status]}
            />
          );
        },
      },
      {
        title: "Hành động",
        key: "actions",
        width: 100,
        align: "center",
        render: (_: unknown, row: PackageTableRow) => {
          if (!row.isGroup) return null;

          return (
            <AppTableActions
              actions={[
                {
                  key: "edit",
                  icon: <SquarePen />,
                  tooltip: "Chỉnh sửa",
                  onClick: () => handleEdit(row),
                },

                {
                  key: "detail",
                  icon: <Info />,
                  tooltip: "Xem chi tiết",
                  onClick: () => handleDetail(row),
                },
              ]}
            />
          );
        },
      },
    ],
    [expandedRowKeys, handleToggleGroup, handleEdit, handleDetail],
  );

  return (
    <div className="packages-page">
      <AppTabs
        className="packages-tabs"
        activeKey={activeTab}
        onChange={(key) => {
          const nextParams = new URLSearchParams(searchParams);

          if (key === "list") {
            nextParams.delete("tab");
          } else {
            nextParams.set("tab", key);
          }

          setSearchParams(nextParams, { replace: true });

          setUpgradeCreateOpen(false);
          setUpgradeCanDelete(false);
          setSelectedRowKeys([]);
        }}
        items={[
          {
            key: "list",
            label: "Quản lý gói cước",
          },
          {
            key: "upgrade",
            label: "Quản lý gói nâng cấp",
          },
          {
            key: "history",
            label: "Lịch sử thanh toán gói cước",
          },
        ]}
        ariaLabel="Quản lý gói cước"
      />

      <div className="packages-card">
        {activeTab === "list" ? (
          <>
            <h2 className="packages-title">Danh sách gói cước</h2>

            <div className="packages-filters">
              <div className="packages-filter-left">
                <div className="packages-filter-field">
                  <label>Trạng thái</label>

                  <AppSelect
                    width="100%"
                    value={statusFilter}
                    onChange={(value) => {
                      setStatusFilter((value as string) ?? "ALL");
                      resetPagination();
                    }}
                    options={STATUS_OPTIONS}
                  />
                </div>

                <div className="packages-filter-field">
                  <label>Thời hạn</label>

                  <AppSelect
                    width="100%"
                    value={durationFilter}
                    onChange={(value) => {
                      setDurationFilter((value as string) ?? "ALL");
                      resetPagination();
                    }}
                    options={DURATION_OPTIONS}
                  />
                </div>
              </div>

              <div className="packages-filter-search">
                <label>Từ khóa</label>

                <AppSearch
                  width="100%"
                  placeholder="Nhập từ khóa"
                  value={keyword}
                  onChange={(value) => {
                    setKeyword(value);
                    resetPagination();
                  }}
                />
              </div>
            </div>

            {loadError && (
              <div
                role="alert"
                style={{
                  color: "#d4380d",
                  marginBottom: 12,
                }}>
                {loadError}
              </div>
            )}

            <div className="packages-table-area">
              <AppTable<PackageTableRow>
                className="packages-table"
                rowKey="key"
                columns={columns}
                dataSource={tableData}
                loading={loading}
                selectable
                showSelectedCount={false}
                rowSelection={{
                  selectedRowKeys,
                  checkStrictly: true,
                  preserveSelectedRowKeys: false,
                  columnWidth: 46,
                  getCheckboxProps: (row) => ({
                    disabled: !row.isGroup || loading,
                    className: !row.isGroup ? "packages-hidden-checkbox" : "",
                  }),
                  renderCell: (_checked, row, _index, originNode) =>
                    row.isGroup ? originNode : null,
                  onChange: (keys) => {
                    const groupIds = new Set(
                      tableData.map((group) => group.key),
                    );

                    setSelectedRowKeys(
                      keys.filter((key) => groupIds.has(String(key))),
                    );
                  },
                }}
                expandable={{
                  expandedRowKeys,
                  onExpandedRowsChange: (keys) => {
                    setExpandedRowKeys([...keys]);
                  },
                  childrenColumnName: "children",
                  indentSize: 0,
                  expandRowByClick: false,
                  showExpandColumn: false,
                  expandIcon: () => null,
                }}
                rowClassName={(row) =>
                  row.isGroup && !row.isSingle
                    ? "packages-table__group-row"
                    : "packages-table__child-row"
                }
                scroll={{ x: "max-content" }}
                serverSidePagination
                pagination={{
                  current: currentPage,
                  pageSize,
                  total: filteredPackages.length,
                  onChange: (page, size) => {
                    setCurrentPage(page);
                    setPageSize(size);
                    setSelectedRowKeys([]);
                  },
                }}
              />

              {selectedRowKeys.length > 0 && (
                <div className="packages-selected-count" aria-live="polite">
                  {String(selectedRowKeys.length).padStart(2, "0")} mục đã được
                  chọn
                </div>
              )}
            </div>
          </>
        ) : activeTab === "upgrade" ? (
          <UpgradePackages
            createOpen={upgradeCreateOpen}
            onCloseCreate={() => setUpgradeCreateOpen(false)}
            deleteVersion={upgradeDeleteVersion}
            onCanDeleteChange={setUpgradeCanDelete}
          />
        ) : (
          <PackageHistory />
        )}
      </div>

      <AppConfirmModal
        open={deleteModalOpen}
        type="delete"
        title="Xóa gói cước"
        description={
          deleteTargets.length === 1
            ? `Bạn có chắc chắn muốn xóa gói cước "${deleteTargets[0].name}" không?`
            : `Bạn có chắc chắn muốn xóa ${deleteTargets.length} gói cước đã chọn không?`
        }
        confirmText="Xóa"
        cancelText="Hủy"
        confirmLoading={deleting}
        confirmDisabled={deleteTargets.length === 0}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </div>
  );
}

export default PackagesPage;
