import { useEffect, useMemo, useRef, useState } from "react";
import type { Key } from "react";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { Info, SquarePen, ChevronsUp, ChevronsDown } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SYSTEM_ROUTES } from "../../../../constants/route.constants";
import { message } from "antd";

import UpgradePackageFormModal from "../components/UpgradePackageFormModal";

import AppTable from "../../../../components/common/AppTable";
import AppTableActions from "../../../../components/common/AppTableActions";
import AppSelect from "../../../../components/common/AppSelect";
import AppSearch from "../../../../components/common/AppSearch";
import AppStatusTag from "../../../../components/common/AppStatusTag";
import axios from "axios";

import AppConfirmModal from "../../../../components/common/AppConfirmModal";

import upgradePackageApi from "../../../../api/upgradePackageApi";
import type { UpgradePackageDto } from "../../../../api/upgradePackageApi";

import "./UpgradePackages.css";

const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { label: "Tất cả", value: "ALL" },
  { label: "Đang mở bán", value: "Đang mở bán" },
  { label: "Chưa mở bán", value: "Chưa mở bán" },
  { label: "Ngưng mở bán", value: "Ngưng mở bán" },
  { label: "Đã kết thúc", value: "Đã kết thúc" },
];

const STATUS_VARIANTS: Record<string, "green" | "yellow" | "red" | "gray"> = {
  "Đang mở bán": "green",
  "Chưa mở bán": "yellow",
  "Ngưng mở bán": "red",
  "Đã kết thúc": "gray",
};

const formatDate = (value: string) => {
  const date = dayjs(value);

  return value && date.isValid() ? date.format("DD/MM/YYYY") : "—";
};

const formatDuration = (months: number) =>
  months === 12 ? "1 năm" : `${months} tháng`;

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN").format(price);
interface UpgradePackagesProps {
  createOpen: boolean;
  onCloseCreate: () => void;
  deleteVersion: number;
  onCanDeleteChange: (canDelete: boolean) => void;
}
const getDeleteErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.response?.data?.title ||
      "Không thể xóa gói nâng cấp."
    );
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Không thể xóa gói nâng cấp.";
};

function UpgradePackages({
  createOpen,
  onCloseCreate,
  deleteVersion,
  onCanDeleteChange,
}: UpgradePackagesProps) {
  const navigate = useNavigate();
  const [packages, setPackages] = useState<UpgradePackageDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [keyword, setKeyword] = useState("");

  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [deleteTargets, setDeleteTargets] = useState<UpgradePackageDto[]>([]);

  const [deleting, setDeleting] = useState(false);

  const deletingRef = useRef(false);

  const handledDeleteVersionRef = useRef(deleteVersion);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  useEffect(() => {
    onCanDeleteChange(
      selectedRowKeys.length > 0 &&
        !loading &&
        !deleting &&
        !deleteOpen &&
        !createOpen &&
        !editId,
    );

    return () => {
      onCanDeleteChange(false);
    };
  }, [
    selectedRowKeys.length,
    loading,
    deleting,
    deleteOpen,
    createOpen,
    editId,
    onCanDeleteChange,
  ]);
  useEffect(() => {
    if (handledDeleteVersionRef.current === deleteVersion) {
      return;
    }

    handledDeleteVersionRef.current = deleteVersion;

    if (loading || deletingRef.current || deleteOpen || createOpen || editId) {
      return;
    }

    if (selectedRowKeys.length === 0) {
      return;
    }

    const selectedPackages = packages.filter((item) =>
      selectedRowKeys.includes(item.id),
    );

    if (selectedPackages.length !== selectedRowKeys.length) {
      message.warning("Danh sách gói nâng cấp đã thay đổi. Vui lòng chọn lại.");

      setSelectedRowKeys([]);
      return;
    }

    const purchasedPackages = selectedPackages.filter(
      (item) => item.purchaseCount > 0,
    );

    if (purchasedPackages.length > 0) {
      message.warning("Không thể xóa gói nâng cấp đã có tổ chức mua.");

      return;
    }

    setDeleteTargets(selectedPackages);
    setDeleteOpen(true);
  }, [
    deleteVersion,
    loading,
    deleteOpen,
    createOpen,
    editId,
    selectedRowKeys,
    packages,
  ]);
  useEffect(() => {
    let cancelled = false;

    const loadPackages = async () => {
      setLoading(true);
      setLoadError("");

      try {
        const data = await upgradePackageApi.getAll();

        if (cancelled) return;

        setPackages(data);
        setSelectedRowKeys([]);
        setCurrentPage(1);
      } catch (error) {
        if (cancelled) return;

        setPackages([]);
        setSelectedRowKeys([]);

        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách gói nâng cấp",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadPackages();

    return () => {
      cancelled = true;
    };
  }, [reloadVersion]);

  const resetPagination = () => {
    setCurrentPage(1);
    setSelectedRowKeys([]);
  };

  const filteredPackages = useMemo(() => {
    const search = keyword.trim().toLowerCase();

    return packages.filter((item) => {
      const matchStatus =
        statusFilter === "ALL" || item.salesStatus === statusFilter;

      const matchKeyword =
        !search || (item.upgradeName ?? "").toLowerCase().includes(search);

      return matchStatus && matchKeyword;
    });
  }, [packages, statusFilter, keyword]);

  const tableData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;

    return filteredPackages.slice(startIndex, startIndex + pageSize);
  }, [filteredPackages, currentPage, pageSize]);

  const columns = useMemo<ColumnsType<UpgradePackageDto>>(
    () => [
      {
        title: "STT",
        key: "index",
        width: 50,
        render: (_value, _record, index) =>
          (currentPage - 1) * pageSize + index + 1,
      },
      {
        title: "Tên gói",
        dataIndex: "upgradeName",
        key: "upgradeName",
        width: 180,
        render: (value: string | null) => value || "—",
      },
      {
        title: "Dung lượng",
        dataIndex: "additionalStorageGB",
        key: "additionalStorageGB",
        width: 110,
        render: (value: number) => `${value} GB`,
      },
      {
        title: "Số lượng thiết bị giới hạn",
        dataIndex: "additionalDevices",
        key: "additionalDevices",
        width: 145,
        render: (value: number) => `${value} Thiết bị`,
      },
      {
        title: "Thời hạn gói",
        dataIndex: "durationMonths",
        key: "durationMonths",
        width: 110,
        render: (value: number) => formatDuration(value),
      },
      {
        title: "Giá gói",
        dataIndex: "price",
        key: "price",
        width: 120,
        render: (value: number) => formatPrice(value),
      },
      {
        title: "Thời gian mở bán",
        key: "salesPeriod",
        width: 190,
        render: (_value, record) =>
          `${formatDate(record.salesStartsAt)} - ${formatDate(
            record.salesEndsAt,
          )}`,
      },
      {
        title: "Số lượt nâng cấp",
        dataIndex: "purchaseCount",
        key: "purchaseCount",
        width: 130,
      },
      {
        title: "Trạng thái",
        dataIndex: "salesStatus",
        key: "salesStatus",
        width: 135,
        render: (value: string | null) => (
          <AppStatusTag
            type="status"
            variant={STATUS_VARIANTS[value ?? ""] ?? "gray"}
            label={value || "Chưa xác định"}
          />
        ),
      },
      {
        title: "Thao tác",
        key: "actions",
        width: 150,
        align: "center",
        render: (_, record) => (
          <AppTableActions
            actions={[
              {
                key: "detail",
                icon: <Info />,
                tooltip: "Xem chi tiết",
                disabled: loading || deleting || deleteOpen,
                onClick: () =>
                  navigate(
                    `${SYSTEM_ROUTES.PACKAGES}/upgrade/${encodeURIComponent(record.id)}`,
                  ),
              },
              {
                key: "edit",
                icon: <SquarePen />,
                tooltip: "Cập nhật gói nâng cấp",
                disabled: loading || deleting || deleteOpen,
                onClick: () => setEditId(record.id),
              },
              {
                key: "move-up",
                icon: <ChevronsUp />,
                tooltip: "Di chuyển lên",
                disabled: true,
              },
              {
                key: "move-down",
                icon: <ChevronsDown />,
                tooltip: "Di chuyển xuống",
                disabled: true,
              },
            ]}
          />
        ),
      },
    ],
    [currentPage, pageSize, navigate, loading, deleting, deleteOpen],
  );
  const handleFormSuccess = () => {
    const wasEditing = Boolean(editId);

    setEditId(null);
    onCloseCreate();

    setSelectedRowKeys([]);
    setCurrentPage(1);
    setKeyword("");
    setStatusFilter("ALL");

    setReloadVersion((previous) => previous + 1);

    message.success(
      wasEditing
        ? "Cập nhật gói nâng cấp thành công"
        : "Tạo gói nâng cấp thành công",
    );
  };
  const handleCancelDelete = () => {
    if (deletingRef.current) return;

    setDeleteOpen(false);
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
      for (const item of deleteTargets) {
        try {
          await upgradePackageApi.remove(item.id);

          successCount += 1;
        } catch (error) {
          failedPackages.push(
            `${item.upgradeName || item.id}: ${getDeleteErrorMessage(error)}`,
          );
        }
      }

      setDeleteOpen(false);
      setDeleteTargets([]);
      setSelectedRowKeys([]);
      setCurrentPage(1);

      if (failedPackages.length === 0) {
        message.success(
          successCount === 1
            ? "Xóa gói nâng cấp thành công."
            : `Đã xóa ${successCount} gói nâng cấp.`,
        );
      } else if (successCount > 0) {
        message.warning(
          `Đã xóa ${successCount} gói nâng cấp. ${failedPackages.length} gói không thể xóa.`,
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

  return (
    <div className="upgrade-packages">
      <h2 className="upgrade-packages-title">Danh sách gói nâng cấp</h2>

      <div className="upgrade-packages-filters">
        <div className="upgrade-packages-filter-field">
          <label>Trạng thái</label>

          <AppSelect
            width="100%"
            value={statusFilter}
            options={STATUS_OPTIONS}
            disabled={loading || deleting || deleteOpen}
            onChange={(value) => {
              setStatusFilter((value as string) ?? "ALL");
              resetPagination();
            }}
          />
        </div>

        <div className="upgrade-packages-filter-search">
          <label>Từ khóa</label>

          <AppSearch
            width="100%"
            placeholder="Nhập từ khóa"
            value={keyword}
            disabled={loading || deleting || deleteOpen}
            onChange={(value) => {
              setKeyword(value);
              resetPagination();
            }}
          />
        </div>
      </div>

      {loadError && (
        <div className="upgrade-packages-error" role="alert">
          {loadError}
        </div>
      )}

      <div className="upgrade-packages-table-area">
        <AppTable<UpgradePackageDto>
          className="upgrade-packages-table"
          rowKey="id"
          columns={columns}
          dataSource={tableData}
          loading={loading}
          selectable
          showSelectedCount={false}
          rowSelection={{
            selectedRowKeys,
            preserveSelectedRowKeys: false,
            columnWidth: 40,
            getCheckboxProps: () => ({
              disabled: loading || deleting || deleteOpen,
            }),
            onChange: (keys) => {
              setSelectedRowKeys(keys);
            },
          }}
          scroll={{ x: "max-content" }}
          serverSidePagination
          pagination={{
            current: currentPage,
            pageSize,
            total: filteredPackages.length,
            onChange: (page, size) => {
              setCurrentPage(size !== pageSize ? 1 : page);
              setPageSize(size);
              setSelectedRowKeys([]);
            },
          }}
        />
      </div>
      <UpgradePackageFormModal
        open={createOpen || Boolean(editId)}
        editId={editId}
        onCancel={() => {
          setEditId(null);
          onCloseCreate();
        }}
        onSuccess={handleFormSuccess}
      />
      <AppConfirmModal
        open={deleteOpen}
        type="delete"
        title="Xóa gói nâng cấp"
        description={
          deleteTargets.length === 1
            ? `Bạn có chắc chắn muốn xóa gói nâng cấp "${deleteTargets[0]?.upgradeName}" không?`
            : `Bạn có chắc chắn muốn xóa ${deleteTargets.length} gói nâng cấp đã chọn không?`
        }
        confirmText="Xóa"
        cancelText="Hủy"
        confirmLoading={deleting}
        confirmDisabled={deleting || deleteTargets.length === 0}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </div>
  );
}

export default UpgradePackages;
