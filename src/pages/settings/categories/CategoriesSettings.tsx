import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import type { Key } from "react";
import type { ColumnsType } from "antd/es/table";
import { message } from "antd";
import { Info, Plus, SquarePen, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import AppTable from "../../../components/common/AppTable";
import AppSearch from "../../../components/common/AppSearch";
import AppTableActions from "../../../components/common/AppTableActions";
import AppConfirmModal from "../../../components/common/AppConfirmModal";

import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import { getCategoryPermissions } from "../../../utils/categoryPermission";

import type { AppActionPanelItem } from "../../../components/common/AppActionPanel";

import CategoryModal from "./CategoryModal";
import type { CategoryModalMode } from "./CategoryModal";

import type { Category, CategoryFormValues } from "../types/categories.types";
import { mediaCategoryApi } from "../../../api/mediaCategoryApi";

import "./CategoriesSettings.css";

function CategoriesSettings() {
  const { setActions } = useActionPanel();
  const navigate = useNavigate();
  const { user, loading: authLoading, error: authError } = useAuth();

  const { canView, canCreate, canUpdate, canDelete } = getCategoryPermissions(
    authLoading || authError ? null : user,
  );

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [keyword, setKeyword] = useState("");
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<CategoryModalMode>("create");

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  const fetchCategories = useCallback(async () => {
    if (!canView) {
      setCategories([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const data = await mediaCategoryApi.getAll();

      const mapped: Category[] = (data || [])
        .slice()
        .sort((a, b) => {
          const timeA = Date.parse(a.createdAt || "") || 0;
          const timeB = Date.parse(b.createdAt || "") || 0;

          return timeB - timeA;
        })
        .map((item) => ({
          id: item.id,
          code: item.description?.trim() || "",
          name: item.categoryName,
          description: item.description,
          isDefault: item.isDefault,
          organizationId: item.organizationId,
        }));

      setCategories(mapped);
    } catch (err: unknown) {
      console.error("Lỗi khi tải danh sách lĩnh vực:", err);
      message.error("Không thể tải danh sách lĩnh vực");
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [canView]);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    if (!canDelete) {
      setSelectedRowKeys([]);
      setDeleteModalOpen(false);
    }

    if (!canCreate && !canUpdate) {
      setModalOpen(false);
      setEditingCategory(null);
    }
  }, [canCreate, canUpdate, canDelete]);

  const filteredCategories = useMemo(() => {
    if (!canView) return [];

    const search = keyword.trim().toLowerCase();

    if (!search) return categories;

    return categories.filter((item) =>
      [item.code, item.name].some((value) =>
        value.toLowerCase().includes(search),
      ),
    );
  }, [categories, keyword, canView]);

  const openCreateModal = useCallback(() => {
    if (!canCreate) return;

    if (loading || savingRef.current || deletingRef.current) {
      return;
    }

    setEditingCategory(null);
    setModalMode("create");
    setModalOpen(true);
  }, [canCreate, loading]);

  const openEditModal = useCallback(
    (category: Category) => {
      if (!canUpdate) return;

      if (loading || savingRef.current || deletingRef.current) {
        return;
      }

      if (category.isDefault || !category.organizationId) {
        message.warning("Không thể chỉnh sửa lĩnh vực mặc định");
        return;
      }

      setEditingCategory(category);
      setModalMode("edit");
      setModalOpen(true);
    },
    [canUpdate, loading],
  );

  const openViewModal = useCallback(
    (category: Category) => {
      if (!canView) return;

      navigate(`/settings/categories/${category.id}`);
    },
    [navigate, canView],
  );

  const closeModal = useCallback(() => {
    if (savingRef.current) return;

    setModalOpen(false);
    setEditingCategory(null);
  }, []);

  const handleSaveCategory = async (
    values: CategoryFormValues,
  ): Promise<void> => {
    if (
      (modalMode === "create" && !canCreate) ||
      (modalMode === "edit" && !canUpdate)
    ) {
      message.error("Bạn không có quyền thực hiện thao tác này");
      return;
    }

    if (savingRef.current || deletingRef.current) return;

    const code = values.code.trim();
    const name = values.name.trim();

    if (!code || !name) {
      message.warning("Vui lòng nhập đầy đủ thông tin lĩnh vực");
      return;
    }

    if (code.length > 50 || name.length > 200) {
      message.warning("Thông tin lĩnh vực vượt quá độ dài cho phép");
      return;
    }

    if (
      modalMode === "edit" &&
      (!editingCategory ||
        editingCategory.isDefault ||
        !editingCategory.organizationId)
    ) {
      message.warning("Không thể chỉnh sửa lĩnh vực này");
      return;
    }

    const duplicateCode = categories.some(
      (item) =>
        item.id !== editingCategory?.id &&
        item.code.trim().toLowerCase() === code.toLowerCase(),
    );

    if (duplicateCode) {
      message.warning("Mã lĩnh vực đã tồn tại");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const payload = {
        categoryName: name,
        description: code,
      };

      if (modalMode === "create") {
        await mediaCategoryApi.create(payload);

        message.success("Thêm lĩnh vực thành công");
      } else if (modalMode === "edit" && editingCategory) {
        await mediaCategoryApi.update(String(editingCategory.id), payload);

        message.success("Cập nhật lĩnh vực thành công");
      } else {
        return;
      }

      setModalOpen(false);
      setEditingCategory(null);
      setSelectedRowKeys([]);
      setKeyword("");
      setCurrentPage(1);

      await fetchCategories();
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const serverMessage = err.response?.data?.message;

        if (status === 403) {
          message.error(
            serverMessage || "Bạn không có quyền thực hiện thao tác này",
          );
        } else if (status === 409) {
          message.error(serverMessage || "Thông tin lĩnh vực đã tồn tại");
        } else if (status === 400) {
          message.error(serverMessage || "Thông tin lĩnh vực không hợp lệ");
        } else if (status === 404) {
          message.error("Không tìm thấy lĩnh vực");
        } else if (!err.response) {
          message.error("Không thể kết nối đến máy chủ");
        } else {
          message.error(serverMessage || "Thao tác lĩnh vực thất bại");
        }
      } else {
        message.error(
          err instanceof Error ? err.message : "Thao tác lĩnh vực thất bại",
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const openDeleteModal = useCallback(() => {
    if (!canDelete) return;

    if (loading || savingRef.current || deletingRef.current) {
      return;
    }

    if (selectedRowKeys.length === 0) {
      message.warning("Vui lòng chọn lĩnh vực cần xóa");
      return;
    }

    const selectedCategories = categories.filter((item) =>
      selectedRowKeys.includes(item.id),
    );

    const hasInvalidCategory =
      selectedCategories.length !== selectedRowKeys.length ||
      selectedCategories.some((item) => item.isDefault || !item.organizationId);

    if (hasInvalidCategory) {
      message.warning("Danh sách đã chọn chứa lĩnh vực không thể xóa");
      return;
    }

    setDeleteModalOpen(true);
  }, [canDelete, loading, categories, selectedRowKeys]);

  const closeDeleteModal = useCallback(() => {
    if (deletingRef.current) return;

    setDeleteModalOpen(false);
  }, []);

  const handleConfirmDelete = async () => {
    if (!canDelete) {
      message.error("Bạn không có quyền xóa lĩnh vực");
      return;
    }

    if (
      loading ||
      savingRef.current ||
      deletingRef.current ||
      selectedRowKeys.length === 0
    ) {
      return;
    }

    const selectedCategories = categories.filter((item) =>
      selectedRowKeys.includes(item.id),
    );

    const hasInvalidCategory =
      selectedCategories.length !== selectedRowKeys.length ||
      selectedCategories.some((item) => item.isDefault || !item.organizationId);

    if (hasInvalidCategory) {
      message.warning("Danh sách đã chọn chứa lĩnh vực không thể xóa");
      return;
    }

    deletingRef.current = true;
    setDeleting(true);

    const deletedIds: Key[] = [];

    const failedItems: {
      id: Key;
      name: string;
      reason: string;
    }[] = [];

    try {
      for (const category of selectedCategories) {
        try {
          await mediaCategoryApi.delete(String(category.id));

          deletedIds.push(category.id);
        } catch (err: unknown) {
          let reason = "Xóa lĩnh vực thất bại";

          if (axios.isAxiosError(err)) {
            const status = err.response?.status;
            const serverMessage = err.response?.data?.message;

            if (status === 403) {
              reason = serverMessage || "Bạn không có quyền xóa lĩnh vực này";
            } else if (status === 409) {
              reason = "Lĩnh vực này đang được sử dụng, không được phép xóa!";
            } else if (status === 404) {
              reason = "Không tìm thấy lĩnh vực";
            } else if (!err.response) {
              reason = "Không thể kết nối đến máy chủ";
            } else {
              reason = serverMessage || reason;
            }
          } else if (err instanceof Error) {
            reason = err.message;
          }

          failedItems.push({
            id: category.id,
            name: category.name,
            reason,
          });
        }
      }

      if (deletedIds.length === selectedCategories.length) {
        message.success(
          deletedIds.length === 1
            ? "Xóa lĩnh vực thành công"
            : `Xóa thành công ${deletedIds.length} lĩnh vực`,
        );
      } else if (deletedIds.length > 0) {
        message.warning(
          `Đã xóa ${deletedIds.length} lĩnh vực, ${failedItems.length} lĩnh vực không thể xóa`,
        );
      }

      failedItems.forEach((item) => {
        message.error(
          selectedCategories.length === 1
            ? item.reason
            : `${item.name}: ${item.reason}`,
        );
      });

      setDeleteModalOpen(false);
      setSelectedRowKeys([]);
      setCurrentPage(1);

      await fetchCategories();
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const actions = useMemo<AppActionPanelItem[]>(
    () => [
      {
        key: "add-category",
        icon: <Plus size={24} />,
        tooltip: "Thêm mới lĩnh vực",
        disabled: !canCreate || loading || saving || deleting,
        onClick: openCreateModal,
      },
      {
        key: "delete-category",
        icon: <Trash2 size={24} color="#F26D21" />,
        tooltip: "Xóa lĩnh vực đã chọn",
        disabled:
          !canDelete ||
          loading ||
          saving ||
          deleting ||
          selectedRowKeys.length === 0,
        onClick: openDeleteModal,
      },
    ],
    [
      openCreateModal,
      openDeleteModal,
      canCreate,
      canDelete,
      loading,
      saving,
      deleting,
      selectedRowKeys.length,
    ],
  );

  useEffect(() => {
    setActions(canView ? actions : []);
  }, [actions, canView, setActions]);

  useEffect(() => {
    return () => {
      setActions([]);
    };
  }, [setActions]);

  const columns = useMemo<ColumnsType<Category>>(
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
        title: "Mã lĩnh vực",
        dataIndex: "code",
        key: "code",
        width: "27%",
        render: (value: string) => value?.trim() || "—",
      },
      {
        title: "Tên lĩnh vực",
        dataIndex: "name",
        key: "name",
      },
      {
        title: "Cập nhật",
        key: "actions",
        width: 200,
        align: "center",
        render: (_value, record) => (
          <AppTableActions
            actions={[
              {
                key: "edit",
                icon: <SquarePen size={24} color="#F26D21" />,
                tooltip:
                  record.isDefault || !record.organizationId
                    ? "Không thể chỉnh sửa lĩnh vực mặc định"
                    : "Chỉnh sửa",
                disabled:
                  !canUpdate ||
                  loading ||
                  saving ||
                  deleting ||
                  record.isDefault ||
                  !record.organizationId,
                onClick: () => openEditModal(record),
              },
              {
                key: "view",
                icon: <Info size={24} color="#F26D21" />,
                tooltip: "Chi tiết",
                disabled: !canView,
                onClick: () => openViewModal(record),
              },
            ]}
          />
        ),
      },
    ],
    [
      currentPage,
      pageSize,
      canView,
      canUpdate,
      loading,
      saving,
      deleting,
      openEditModal,
      openViewModal,
    ],
  );

  return (
    <div className="categories-settings">
      <h2 className="categories-settings__title">
        Danh sách danh mục và lĩnh vực
      </h2>

      <div className="categories-settings__filter">
        <label>Từ khóa</label>

        <AppSearch
          placeholder="Nhập từ khóa"
          width={360}
          value={keyword}
          onChange={(value) => {
            setKeyword(value);
            setCurrentPage(1);
          }}
        />
      </div>

      <div className="categories-settings__table">
        <AppTable<Category>
          columns={columns}
          dataSource={filteredCategories}
          rowKey="id"
          loading={loading}
          selectable
          rowSelection={{
            selectedRowKeys,
            onChange: (keys) => {
              if (!canDelete) {
                setSelectedRowKeys([]);
                return;
              }

              if (deletingRef.current || savingRef.current) {
                return;
              }

              const allowedKeys = keys.filter((key) =>
                categories.some(
                  (item) =>
                    item.id === key &&
                    !item.isDefault &&
                    Boolean(item.organizationId),
                ),
              );

              setSelectedRowKeys(allowedKeys);
            },
            getCheckboxProps: (record) => ({
              disabled:
                !canDelete ||
                loading ||
                saving ||
                deleting ||
                Boolean(record.isDefault) ||
                !record.organizationId,
            }),
          }}
          pagination={{
            current: currentPage,
            pageSize,
            total: filteredCategories.length,
            onChange: (page, size) => {
              setCurrentPage(page);
              setPageSize(size);
            },
          }}
        />
      </div>

      <CategoryModal
        open={
          modalOpen &&
          ((modalMode === "create" && canCreate) ||
            (modalMode === "edit" && canUpdate))
        }
        mode={modalMode}
        category={editingCategory}
        categories={categories}
        saving={saving}
        onSave={handleSaveCategory}
        onCancel={closeModal}
      />

      <AppConfirmModal
        open={deleteModalOpen && canDelete}
        type="delete"
        title="Xác nhận xóa lĩnh vực"
        description={
          selectedRowKeys.length === 1
            ? "Lĩnh vực này sẽ bị xóa khỏi hệ thống"
            : `${selectedRowKeys.length} lĩnh vực này sẽ bị xóa khỏi hệ thống`
        }
        confirmText="Tiếp tục"
        cancelText="Hủy"
        confirmLoading={deleting}
        confirmDisabled={!canDelete || selectedRowKeys.length === 0}
        onConfirm={handleConfirmDelete}
        onCancel={closeDeleteModal}
        className="categories-delete-modal"
      />
    </div>
  );
}

export default CategoriesSettings;
