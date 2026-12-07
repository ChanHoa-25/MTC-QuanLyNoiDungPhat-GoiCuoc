import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Spin } from "antd";
import type { ColumnsType } from "antd/es/table";
import { FilePlus } from "lucide-react";
import dayjs from "dayjs";

import AppInput from "../../../../components/common/AppInput";
import AppTextArea from "../../../../components/common/AppTextArea";
import AppSelect from "../../../../components/common/AppSelect";
import AppSearch from "../../../../components/common/AppSearch";
import AppTable from "../../../../components/common/AppTable";
import AppButton from "../../../../components/common/AppButton";

import upgradePackageApi from "../../../../api/upgradePackageApi";

import type {
  UpgradePackageDto,
  UpgradePurchaserDto,
} from "../../../../api/upgradePackageApi";

import { SYSTEM_ROUTES } from "../../../../constants/route.constants";

import "./UpgradePackageDetail.css";

const PAGE_SIZE = 10;

interface PurchaserTableRow extends UpgradePurchaserDto {
  key: string;
}

const STATUS_OPTIONS = [
  { label: "Tất cả", value: "ALL" },
  { label: "Còn hạn", value: "active" },
  { label: "Hết hạn", value: "expired" },
];

const formatDate = (value: string) => {
  const date = dayjs(value);

  return value && date.isValid() ? date.format("DD/MM/YYYY") : "—";
};

const formatDateTime = (value: string) => {
  const date = dayjs(value);

  return value && date.isValid() ? date.format("HH:mm:ss, DD/MM/YYYY") : "—";
};

const formatDuration = (months: number) =>
  months === 12 ? "1 năm" : `${months} tháng`;

const formatPrice = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value);

function UpgradePackageDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [upgradePackage, setUpgradePackage] =
    useState<UpgradePackageDto | null>(null);

  const [purchasers, setPurchasers] = useState<PurchaserTableRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [purchasersLoading, setPurchasersLoading] = useState(true);

  const [loadError, setLoadError] = useState("");
  const [purchasersError, setPurchasersError] = useState("");

  const [imageError, setImageError] = useState(false);

  const [keyword, setKeyword] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;

    setUpgradePackage(null);
    setPurchasers([]);
    setLoadError("");
    setPurchasersError("");
    setImageError(false);
    setKeyword("");
    setCurrentPage(1);
    setLoading(true);
    setPurchasersLoading(true);

    if (!id) {
      setLoadError("Không tìm thấy mã gói nâng cấp");
      setLoading(false);
      setPurchasersLoading(false);
      return;
    }

    const loadPackage = async () => {
      try {
        const data = await upgradePackageApi.getById(id);

        if (cancelled) return;

        setUpgradePackage(data);
      } catch (error) {
        if (cancelled) return;

        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải thông tin gói nâng cấp",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    const loadPurchasers = async () => {
      try {
        const data = await upgradePackageApi.getPurchasers(id);

        if (cancelled) return;

        setPurchasers(
          data.map((item, index) => ({
            ...item,
            key: `${item.organizationId}-${item.purchasedAt}-${index}`,
          })),
        );
      } catch (error) {
        if (cancelled) return;

        setPurchasersError(
          error instanceof Error
            ? error.message
            : "Không thể tải danh sách tổ chức đã mua",
        );
      } finally {
        if (!cancelled) {
          setPurchasersLoading(false);
        }
      }
    };

    void loadPackage();
    void loadPurchasers();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const filteredPurchasers = useMemo(() => {
    const search = keyword.trim().toLowerCase();

    if (!search) return purchasers;

    return purchasers.filter((item) =>
      (item.organizationName ?? "").toLowerCase().includes(search),
    );
  }, [purchasers, keyword]);

  const tableData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;

    return filteredPurchasers.slice(startIndex, startIndex + pageSize);
  }, [filteredPurchasers, currentPage, pageSize]);

  const columns = useMemo<ColumnsType<PurchaserTableRow>>(
    () => [
      {
        title: "STT",
        key: "index",
        width: 45,
        render: (_value, _record, index) =>
          (currentPage - 1) * pageSize + index + 1,
      },
      {
        title: "Tên tổ chức",
        dataIndex: "organizationName",
        key: "organizationName",
        width: 170,
        render: (value: string | null) => value || "—",
      },
      {
        title: "Thời gian nâng cấp",
        dataIndex: "purchasedAt",
        key: "purchasedAt",
        width: 170,
        render: (value: string) => formatDateTime(value),
      },
      {
        title: "Giá trị thanh toán",
        key: "paymentAmount",
        width: 145,
        render: () => "—",
      },
      {
        title: "Ngày hết hạn",
        key: "expiredAt",
        width: 155,
        render: () => "—",
      },
      {
        title: "Trạng thái",
        key: "status",
        width: 110,
        render: () => "—",
      },
    ],
    [currentPage, pageSize],
  );

  const handleBack = () => {
    navigate(`${SYSTEM_ROUTES.PACKAGES}?tab=upgrade`);
  };

  if (loading) {
    return (
      <div className="upgrade-detail-loading">
        <Spin size="large" />
      </div>
    );
  }

  if (loadError || !upgradePackage) {
    return (
      <div className="upgrade-detail-error-page">
        <div className="upgrade-detail-error">
          {loadError || "Không tìm thấy thông tin gói nâng cấp"}
        </div>

        <AppButton onClick={handleBack}>Quay lại</AppButton>
      </div>
    );
  }

  return (
    <div className="upgrade-detail">
      <div className="upgrade-detail-info">
        <h2 className="upgrade-detail-title">Thông tin gói nâng cấp</h2>

        <div className="upgrade-detail-fields">
          <div className="upgrade-detail-image-field">
            <label>Hình ảnh gói</label>

            <div className="upgrade-detail-image">
              {upgradePackage.imageUrl && !imageError ? (
                <img
                  src={upgradePackage.imageUrl}
                  alt={upgradePackage.upgradeName || "Gói nâng cấp"}
                  onError={() => setImageError(true)}
                />
              ) : (
                <FilePlus size={36} />
              )}
            </div>
          </div>

          <div className="upgrade-detail-field">
            <label>
              Tên gói nâng cấp
              <span>*</span>
            </label>

            <AppInput value={upgradePackage.upgradeName || "—"} disabled />
          </div>

          <div className="upgrade-detail-field">
            <label>
              Dung lượng giới hạn
              <span>*</span>
            </label>

            <AppInput
              value={`${upgradePackage.additionalStorageGB} GB`}
              disabled
            />
          </div>

          <div className="upgrade-detail-field">
            <label>
              Số lượng thiết bị giới hạn
              <span>*</span>
            </label>

            <AppInput
              value={`${upgradePackage.additionalDevices} Thiết bị`}
              disabled
            />
          </div>

          <div className="upgrade-detail-field">
            <label>
              Thời hạn gói
              <span>*</span>
            </label>

            <AppInput
              value={formatDuration(upgradePackage.durationMonths)}
              disabled
            />
          </div>

          <div className="upgrade-detail-field">
            <label>
              Thời gian mở bán
              <span>*</span>
            </label>

            <AppInput
              value={`${formatDate(
                upgradePackage.salesStartsAt,
              )} - ${formatDate(upgradePackage.salesEndsAt)}`}
              disabled
            />
          </div>

          <div className="upgrade-detail-field">
            <label>Giá gói</label>

            <AppInput value={formatPrice(upgradePackage.price)} disabled />
          </div>

          <div className="upgrade-detail-field">
            <label>Ghi chú</label>

            <AppTextArea
              value={upgradePackage.description || ""}
              placeholder="Ghi chú"
              rows={4}
              disabled
            />
          </div>
        </div>
      </div>

      <div className="upgrade-detail-purchasers">
        <h2 className="upgrade-detail-title">Danh sách tổ chức mua gói cước</h2>

        <div className="upgrade-detail-filters">
          <div className="upgrade-detail-filter-status">
            <label>Trạng thái</label>

            <AppSelect
              width="100%"
              value="ALL"
              options={STATUS_OPTIONS}
              disabled
            />
          </div>

          <div className="upgrade-detail-filter-search">
            <label>Từ khóa</label>

            <AppSearch
              width="100%"
              placeholder="Nhập từ khóa"
              value={keyword}
              disabled={purchasersLoading || !!purchasersError}
              onChange={(value) => {
                setKeyword(value);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>

        {purchasersError && (
          <div className="upgrade-detail-error" role="alert">
            {purchasersError}
          </div>
        )}

        <div className="upgrade-detail-table-area">
          <AppTable<PurchaserTableRow>
            className="upgrade-detail-table"
            rowKey="key"
            columns={columns}
            dataSource={tableData}
            loading={purchasersLoading}
            scroll={{ x: "max-content" }}
            serverSidePagination
            pagination={{
              current: currentPage,
              pageSize,
              total: filteredPurchasers.length,
              onChange: (page, size) => {
                setCurrentPage(size !== pageSize ? 1 : page);
                setPageSize(size);
              },
            }}
          />
        </div>
      </div>
    </div>
  );
}

export default UpgradePackageDetail;
