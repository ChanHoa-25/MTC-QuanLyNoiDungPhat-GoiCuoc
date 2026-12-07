import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Spin } from "antd";

import packageApi from "../../../../api/packageApi";

import { mapPackageGroups } from "../utils/packageMapper";

import type { PackageGroup } from "../types/package.types";

import { PACKAGE_STATUS_LABELS } from "../types/package.types";

import "./PackageDetail.css";

interface DetailFieldProps {
  label: string;
  value: string | number;
}

const formatPrice = (price: number | null): string =>
  price === null ? "—" : `${price.toLocaleString("vi-VN")} VND/tháng`;

function DetailField({ label, value }: DetailFieldProps) {
  return (
    <div className="package-detail-field">
      <span className="package-detail-field-label">{label}:</span>

      <span className="package-detail-field-value">{value}</span>
    </div>
  );
}

function PackageDetail() {
  const { id } = useParams<{ id: string }>();

  const [group, setGroup] = useState<PackageGroup | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchDetail = async () => {
      setLoading(true);
      setError("");
      setGroup(null);

      try {
        if (!id) {
          throw new Error("Không tìm thấy gói cước.");
        }

        if (id.startsWith("capacity-")) {
          const packages = await packageApi.getAll();

          const mappedGroups = mapPackageGroups(packages);

          const matchedGroup = mappedGroups.find((item) => item.id === id);

          if (!matchedGroup) {
            throw new Error("Không tìm thấy nhóm gói cước.");
          }

          if (!cancelled) {
            setGroup(matchedGroup);
          }
        } else {
          const response = await packageApi.getById(id);

          if (response.isCustom) {
            throw new Error("Gói cước không thuộc danh sách gói bán sẵn.");
          }

          const mappedGroups = mapPackageGroups([response]);

          const matchedGroup = mappedGroups[0];

          if (!matchedGroup) {
            throw new Error("Không tìm thấy gói cước.");
          }

          if (!cancelled) {
            setGroup(matchedGroup);
          }
        }
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải chi tiết gói cước.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchDetail();

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="package-detail-page">
      <h2 className="package-detail-title">Chi tiết gói cước</h2>

      {loading ? (
        <div className="package-detail-empty">
          <Spin />
        </div>
      ) : error || !group ? (
        <div className="package-detail-empty" role="alert">
          {error || "Không tìm thấy gói cước."}
        </div>
      ) : (
        <>
          <div className="package-detail-capacity">
            <div className="package-detail-capacity-item">
              <span>Dung lượng:</span>
              <strong>{group.capacity}</strong>
            </div>

            <div className="package-detail-capacity-item">
              <span>Tên dung lượng:</span>
              <strong>—</strong>
            </div>
          </div>

          <div className="package-detail-packages">
            {group.packages.map((item) => (
              <div className="package-detail-info" key={item.id}>
                <DetailField label="Tên gói cước" value={item.name} />

                <DetailField label="Thời hạn" value={item.duration} />

                <DetailField
                  label="Giá gói cước"
                  value={formatPrice(item.price)}
                />

                <DetailField
                  label="Giới hạn thiết bị"
                  value={`${item.deviceLimit} Thiết bị/Tổ chức`}
                />

                <DetailField
                  label="Công khai gói cước"
                  value={item.visibility}
                />

                <DetailField
                  label="Số lượt đăng ký"
                  value={item.registrations ?? "—"}
                />

                <DetailField
                  label="Trạng thái"
                  value={PACKAGE_STATUS_LABELS[item.status]}
                />

                <DetailField label="Người tạo" value="—" />

                <DetailField label="Thời gian tạo" value={item.createdAt} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default PackageDetail;
