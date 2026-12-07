import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import type { ColumnsType } from "antd/es/table";
import { Alert, Spin } from "antd";
import axios from "axios";
import dayjs from "dayjs";

import AppTable from "../../../components/common/AppTable";
import { useActionPanel } from "../../../contexts/ActionPanelContext";

import { mediaCategoryApi } from "../../../api/mediaCategoryApi";
import type { MediaCategoryApiItem } from "../../../api/mediaCategoryApi";
import type { CategoryUser } from "../types/categoryUsers.types";

import "./CategoryDetailSettings.css";

function CategoryDetailSettings() {
  const { id } = useParams<{ id: string }>();
  const { setActions } = useActionPanel();

  const [category, setCategory] = useState<MediaCategoryApiItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setActions([]);
  }, [setActions]);

  useEffect(() => {
    let active = true;

    const fetchCategory = async () => {
      setCategory(null);
      setError("");
      setLoading(true);
      setCurrentPage(1);

      if (!id) {
        setError("Không tìm thấy mã định danh lĩnh vực");
        setLoading(false);
        return;
      }

      try {
        const data = await mediaCategoryApi.getById(id);

        if (!active) return;

        setCategory(data);
      } catch (err: unknown) {
        if (!active) return;

        if (axios.isAxiosError(err)) {
          const status = err.response?.status;
          const serverMessage = err.response?.data?.message;

          if (status === 403) {
            setError(serverMessage || "Bạn không có quyền xem lĩnh vực này");
          } else if (status === 404) {
            setError("Không tìm thấy lĩnh vực");
          } else if (!err.response) {
            setError("Không thể kết nối đến máy chủ");
          } else {
            setError(
              serverMessage || "Không thể tải thông tin chi tiết lĩnh vực",
            );
          }
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải thông tin chi tiết lĩnh vực",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchCategory();

    return () => {
      active = false;
    };
  }, [id]);

  const columns = useMemo<ColumnsType<CategoryUser>>(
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
        width: "32%",
      },
      {
        title: "Vai trò",
        dataIndex: "role",
        key: "role",
      },
      {
        title: "Cập nhật",
        key: "actions",
        width: "38%",
        align: "center",
        render: () => "—",
      },
    ],
    [currentPage, pageSize],
  );

  const updatedAt =
    category?.updatedAt && dayjs(category.updatedAt).isValid()
      ? dayjs(category.updatedAt).format("DD/MM/YYYY HH:mm:ss")
      : "—";

  return (
    <div className="category-detail">
      <div className="category-detail__info">
        <h2 className="category-detail__title">Chi tiết lĩnh vực</h2>

        {loading ? (
          <div className="category-detail__loading">
            <Spin />
          </div>
        ) : error ? (
          <Alert type="error" message={error} showIcon />
        ) : category ? (
          <>
            <div className="category-detail__field">
              <label className="category-detail__label">Tên lĩnh vực:</label>

              <span className="category-detail__value">
                {category.categoryName || "—"}
              </span>
            </div>

            <div className="category-detail__field">
              <label className="category-detail__label">Mã lĩnh vực:</label>

              <span className="category-detail__value">
                {category.description?.trim() || "—"}
              </span>
            </div>

            <div className="category-detail__field">
              <label className="category-detail__label">
                Cập nhật lần cuối:
              </label>

              <span className="category-detail__value">{updatedAt}</span>
            </div>

            <div className="category-detail__field">
              <label className="category-detail__label">Mô tả</label>

              <span className="category-detail__value">—</span>
            </div>
          </>
        ) : (
          <div className="category-detail__not-found">
            Không tìm thấy lĩnh vực
          </div>
        )}
      </div>

      <div className="category-detail__users">
        <h2 className="category-detail__title">
          Chỉnh sửa lĩnh vực người dùng
        </h2>

        {!loading && !error && category && (
          <Alert
            type="info"
            showIcon
            message="Chưa có dữ liệu liên kết người dùng với lĩnh vực"
            className="category-detail__notice"
          />
        )}

        <div className="category-detail__table">
          <AppTable<CategoryUser>
            columns={columns}
            dataSource={[]}
            rowKey="id"
            loading={loading}
            locale={{
              emptyText: "Chưa có dữ liệu",
            }}
            pagination={{
              current: currentPage,
              pageSize,
              total: 0,
              onChange: (page, size) => {
                setCurrentPage(page);
                setPageSize(size);
              },
            }}
          />
        </div>
      </div>
    </div>
  );
}

export default CategoryDetailSettings;
