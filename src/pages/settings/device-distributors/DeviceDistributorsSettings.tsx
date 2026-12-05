import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Key } from "react";
import { message } from "antd";
import type { ColumnsType } from "antd/es/table";
import axios from "axios";
import { Plus, SquarePen, Trash2 } from "lucide-react";

import { deviceVendorApi } from "../../../api/deviceVendorApi";
import type { AppActionPanelItem } from "../../../components/common/AppActionPanel";
import AppConfirmModal from "../../../components/common/AppConfirmModal";
import AppSearch from "../../../components/common/AppSearch";
import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import type { ApiResponse } from "../../../types/api.types";
import type { DeviceVendor } from "../../../types/deviceVendor.types";
import { authStorage } from "../../../utils/authStorage";

import type { DeviceDistributor } from "../types/deviceDistributors.types";
import DeviceDistributorModal from "./DeviceDistributorModal";
import type { DeviceDistributorFormValues } from "./DeviceDistributorModal";

import "./DeviceDistributorsSettings.css";

type DistributorRow = DeviceDistributorFormValues &
  Pick<DeviceDistributor, "id"> & {
    vendor: DeviceVendor;
  };

function getApiError(error: unknown, fallback: string): string {
  if (!axios.isAxiosError<ApiResponse<unknown>>(error)) {
    return error instanceof Error ? error.message : fallback;
  }

  const data = error.response?.data;
  const errors = data?.errors;
  const details = Array.isArray(errors)
    ? errors
        .filter((item): item is string => typeof item === "string")
        .join(". ")
    : "";

  return details || data?.message || fallback;
}

function DeviceDistributorsSettings() {
  const { setActions } = useActionPanel();
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const canManage =
    Boolean(organizationId) &&
    ["ADMINISTRATOR", "Administrator", "IT"].includes(user?.role ?? "");

  const [distributors, setDistributors] = useState<DistributorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);

  const requestVersion = useRef(0);
  const deletingRef = useRef(false);
  const savingRef = useRef(false);

  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingDistributor, setEditingDistributor] =
    useState<DistributorRow | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const canEdit = useCallback(
    ({ vendor }: DistributorRow) =>
      canManage &&
      vendor.organizationId === organizationId &&
      !vendor.isDefault,
    [canManage, organizationId],
  );

  const fetchDistributors = useCallback(
    async (preserveRowsOnError = false) => {
      const version = ++requestVersion.current;

      if (!canManage || !organizationId) {
        setDistributors([]);
        setSelectedRowKeys([]);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const data = await deviceVendorApi.getAll({ organizationId });

        if (version !== requestVersion.current) return;

        const rows: DistributorRow[] = data
          .filter(
            (item) =>
              item.organizationId === null ||
              item.organizationId === organizationId,
          )
          .map((item) => ({
            id: item.id,
            code: item.vendorCode,
            name: item.vendorName,
            vendor: item,
          }));

        const selectableIds = new Set<Key>(
          rows
            .filter(
              ({ vendor }) =>
                vendor.organizationId === organizationId && !vendor.isDefault,
            )
            .map((row) => row.id),
        );

        setDistributors(rows);
        setSelectedRowKeys((keys) =>
          keys.filter((key) => selectableIds.has(key)),
        );
      } catch (error) {
        if (version !== requestVersion.current) return;

        message.error(
          getApiError(error, "Không thể tải danh sách nhà phân phối"),
        );

        if (!preserveRowsOnError) {
          setDistributors([]);
          setSelectedRowKeys([]);
        }
      } finally {
        if (version === requestVersion.current) {
          setLoading(false);
        }
      }
    },
    [canManage, organizationId],
  );

  useEffect(() => {
    void fetchDistributors();

    return () => {
      requestVersion.current += 1;
    };
  }, [fetchDistributors]);

  const filteredDistributors = useMemo(() => {
    if (!canManage) return [];

    const search = keyword.trim().toLowerCase();
    if (!search) return distributors;

    return distributors.filter((item) =>
      [item.code, item.name].some((value) =>
        value.toLowerCase().includes(search),
      ),
    );
  }, [canManage, distributors, keyword]);

  const handleSelectionChange = (keys: Key[]) => {
    if (!canManage || loading || savingRef.current || deletingRef.current) {
      return;
    }

    const allowedKeys = keys.filter((key) =>
      distributors.some((item) => item.id === key && canEdit(item)),
    );

    setSelectedRowKeys(allowedKeys);
  };

  const openCreateModal = useCallback(() => {
    if (!canManage || loading || savingRef.current || deletingRef.current) {
      return;
    }

    setEditingDistributor(null);
    setModalMode("create");
    setModalOpen(true);
  }, [canManage, loading]);

  const openEditModal = useCallback(
    (distributor: DistributorRow) => {
      if (
        !canEdit(distributor) ||
        loading ||
        savingRef.current ||
        deletingRef.current
      ) {
        return;
      }

      setEditingDistributor(distributor);
      setModalMode("edit");
      setModalOpen(true);
    },
    [canEdit, loading],
  );

  const closeModal = useCallback(() => {
    if (savingRef.current) return;

    setModalOpen(false);
    setEditingDistributor(null);
  }, []);

  const handleSaveDistributor = async (
    values: DeviceDistributorFormValues,
  ): Promise<void> => {
    if (
      !modalOpen ||
      !canManage ||
      !organizationId ||
      loading ||
      deletingRef.current ||
      savingRef.current
    ) {
      message.warning("Không thể thực hiện thao tác lúc này.");
      return;
    }

    if (
      modalMode === "edit" &&
      (!editingDistributor || !canEdit(editingDistributor))
    ) {
      message.warning("Bạn không có quyền chỉnh sửa nhà phân phối này.");
      throw new Error("Nhà phân phối không được phép chỉnh sửa.");
    }

    const sessionVersion = authStorage.getSessionVersion();

    savingRef.current = true;
    setSaving(true);

    try {
      if (modalMode === "create") {
        await deviceVendorApi.create({
          organizationId,
          vendorCode: values.code.trim(),
          vendorName: values.name.trim(),
        });

        if (authStorage.getSessionVersion() !== sessionVersion) return;

        message.success("Thêm nhà phân phối thành công");
      } else if (editingDistributor) {
        const vendor = await deviceVendorApi.getById(
          editingDistributor.vendor.id,
        );

        if (authStorage.getSessionVersion() !== sessionVersion) return;

        if (
          vendor.id !== editingDistributor.vendor.id ||
          vendor.organizationId !== organizationId ||
          vendor.isDefault
        ) {
          throw new Error(
            "Nhà phân phối không còn thuộc phạm vi được chỉnh sửa hoặc đã trở thành bản ghi mặc định.",
          );
        }

        await deviceVendorApi.update(vendor.id, {
          organizationId: vendor.organizationId,
          vendorCode: values.code.trim(),
          vendorName: values.name.trim(),
          contactEmail: vendor.contactEmail,
          contactPhone: vendor.contactPhone,
          website: vendor.website,
          address: vendor.address,
          isDefault: vendor.isDefault,
        });

        if (authStorage.getSessionVersion() !== sessionVersion) return;

        message.success("Cập nhật nhà phân phối thành công");
      }

      setModalOpen(false);
      setEditingDistributor(null);
      await fetchDistributors(true);
    } catch (error) {
      if (authStorage.getSessionVersion() === sessionVersion) {
        message.error(getApiError(error, "Thao tác nhà phân phối thất bại"));
      }

      throw error;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const openDeleteModal = useCallback(() => {
    if (!canManage || loading || savingRef.current || deletingRef.current) {
      return;
    }

    const selected = distributors.filter((item) =>
      selectedRowKeys.includes(item.id),
    );

    if (selectedRowKeys.length === 0) {
      message.warning("Vui lòng chọn nhà phân phối cần xóa");
      return;
    }

    if (
      selected.length !== selectedRowKeys.length ||
      selected.some((item) => !canEdit(item))
    ) {
      message.warning("Danh sách đã chọn có nhà phân phối không thể xóa.");
      return;
    }

    setDeleteModalOpen(true);
  }, [canManage, loading, distributors, selectedRowKeys, canEdit]);

  const handleConfirmDelete = async () => {
    if (
      !deleteModalOpen ||
      !canManage ||
      !organizationId ||
      loading ||
      savingRef.current ||
      deletingRef.current
    ) {
      return;
    }

    const selected = distributors.filter((item) =>
      selectedRowKeys.includes(item.id),
    );

    if (selectedRowKeys.length === 0) return;

    if (
      selected.length !== selectedRowKeys.length ||
      selected.some((item) => !canEdit(item))
    ) {
      message.warning("Danh sách đã chọn có nhà phân phối không thể xóa.");
      return;
    }

    const sessionVersion = authStorage.getSessionVersion();
    const deletedIds = new Set<Key>();
    const failedIds: Key[] = [];
    let firstError = "";

    deletingRef.current = true;
    setDeleting(true);

    try {
      for (const item of selected) {
        if (authStorage.getSessionVersion() !== sessionVersion) return;

        try {
          const vendor = await deviceVendorApi.getById(item.vendor.id);

          if (authStorage.getSessionVersion() !== sessionVersion) return;

          if (
            vendor.id !== item.vendor.id ||
            vendor.organizationId !== organizationId ||
            vendor.isDefault
          ) {
            throw new Error(
              `Nhà phân phối ${item.code} không còn thuộc phạm vi được xóa.`,
            );
          }

          await deviceVendorApi.delete(vendor.id);

          if (authStorage.getSessionVersion() !== sessionVersion) return;

          deletedIds.add(item.id);
        } catch (error) {
          if (authStorage.getSessionVersion() !== sessionVersion) return;

          failedIds.push(item.id);
          if (!firstError) {
            firstError = getApiError(error, "Không thể xóa nhà phân phối.");
          }
        }
      }

      if (authStorage.getSessionVersion() !== sessionVersion) return;

      setDistributors((rows) => rows.filter((row) => !deletedIds.has(row.id)));
      setSelectedRowKeys(failedIds);
      setCurrentPage(1);
      setDeleteModalOpen(false);

      if (failedIds.length > 0) {
        const result =
          `Đã xóa ${deletedIds.size}/${selected.length} nhà phân phối. ` +
          firstError;

        if (deletedIds.size > 0) {
          message.warning(result);
        } else {
          message.error(result);
        }
      } else {
        message.success(`Đã xóa ${deletedIds.size} nhà phân phối`);
      }

      await fetchDistributors(true);
    } catch (error) {
      if (authStorage.getSessionVersion() === sessionVersion) {
        message.error(
          getApiError(error, "Không thể hoàn tất thao tác xóa nhà phân phối"),
        );

        await fetchDistributors(true);
      }
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const actions = useMemo<AppActionPanelItem[]>(() => {
    if (!canManage) return [];

    return [
      {
        key: "add-distributor",
        icon: <Plus size={24} />,
        tooltip: "Thêm nhà phân phối",
        onClick: openCreateModal,
        disabled: loading || deleting || saving,
      },
      {
        key: "delete-distributor",
        icon: <Trash2 size={24} color="#F26D21" />,
        tooltip: "Xóa nhà phân phối",
        onClick: openDeleteModal,
        disabled: loading || deleting || saving || selectedRowKeys.length === 0,
      },
    ];
  }, [
    canManage,
    loading,
    deleting,
    saving,
    selectedRowKeys.length,
    openCreateModal,
    openDeleteModal,
  ]);

  useEffect(() => {
    setActions(actions);
  }, [actions, setActions]);

  useEffect(() => {
    return () => {
      setActions([]);
    };
  }, [setActions]);

  const columns = useMemo<ColumnsType<DistributorRow>>(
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
        title: "Mã nhà phân phối",
        dataIndex: "code",
        key: "code",
        width: 170,
      },
      {
        title: "Tên nhà phân phối",
        dataIndex: "name",
        key: "name",
        width: 250,
      },
      {
        title: "Mô tả",
        key: "description",
      },
      {
        title: "Cập nhật",
        key: "actions",
        width: 100,
        align: "center",
        render: (_value, record) => (
          <AppTableActions
            actions={[
              {
                key: "edit",
                icon: <SquarePen size={24} color="#F26D21" />,
                tooltip: "Chỉnh sửa",
                onClick: () => openEditModal(record),
                disabled: deleting || loading || saving || !canEdit(record),
              },
            ]}
          />
        ),
      },
    ],
    [currentPage, pageSize, canEdit, deleting, loading, saving, openEditModal],
  );

  return (
    <div className="device-distributors-settings">
      <h2 className="device-distributors-settings__title">
        Nhà phân phối thiết bị
      </h2>

      <div className="device-distributors-settings__filter">
        <AppSearch
          placeholder="Tìm kiếm theo mã, tên"
          width={320}
          value={keyword}
          onChange={(value) => {
            setKeyword(value);
            setCurrentPage(1);
          }}
        />
      </div>

      <div className="device-distributors-settings__table">
        <AppTable<DistributorRow>
          columns={columns}
          dataSource={filteredDistributors}
          rowKey="id"
          loading={loading}
          rowSelection={
            canManage
              ? {
                  selectedRowKeys,
                  onChange: handleSelectionChange,
                  getCheckboxProps: (record) => ({
                    disabled: loading || saving || deleting || !canEdit(record),
                  }),
                }
              : undefined
          }
          pagination={{
            current: currentPage,
            pageSize,
            total: filteredDistributors.length,
            onChange: (page, size) => {
              setCurrentPage(page);
              setPageSize(size);
            },
          }}
        />
      </div>

      <DeviceDistributorModal
        open={modalOpen}
        mode={modalMode}
        distributor={editingDistributor}
        distributors={distributors}
        onSave={handleSaveDistributor}
        onCancel={closeModal}
      />

      <AppConfirmModal
        open={deleteModalOpen}
        type="delete"
        title="Xác nhận xóa"
        description={`Bạn có chắc chắn muốn xóa ${selectedRowKeys.length} nhà phân phối đã chọn không?`}
        confirmText="Xóa"
        cancelText="Hủy"
        confirmLoading={deleting}
        confirmDisabled={
          !canManage ||
          loading ||
          saving ||
          deleting ||
          selectedRowKeys.length === 0
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (deletingRef.current) return;
          setDeleteModalOpen(false);
        }}
      />
    </div>
  );
}

export default DeviceDistributorsSettings;
