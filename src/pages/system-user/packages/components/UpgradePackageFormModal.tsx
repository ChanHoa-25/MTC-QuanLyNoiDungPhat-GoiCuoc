import { useEffect, useRef, useState } from "react";
import { InputNumber, Modal, Spin, Switch } from "antd";
import axios from "axios";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { FilePlus } from "lucide-react";

import AppInput from "../../../../components/common/AppInput";
import AppTextArea from "../../../../components/common/AppTextArea";
import AppSelect from "../../../../components/common/AppSelect";
import AppDatePicker from "../../../../components/common/AppDatePicker";
import AppButton from "../../../../components/common/AppButton";

import { packageApi } from "../../../../api/packageApi";
import { upgradePackageApi } from "../../../../api/upgradePackageApi";

import "./UpgradePackageFormModal.css";

interface UpgradePackageFormModalProps {
  open: boolean;
  editId?: string | null;
  onCancel: () => void;
  onSuccess: () => void;
}

interface FormData {
  packageId: string;
  upgradeName: string;
  additionalStorageGB: number | null;
  additionalDevices: number | null;
  durationMonths: string;
  salesStartsAt: Dayjs | null;
  salesEndsAt: Dayjs | null;
  price: number | null;
  description: string;
  imageUrl: string | null;
  isActive: boolean;
}

type FormErrors = Partial<Record<keyof FormData | "form", string>>;

const DURATION_OPTIONS = [
  { label: "1 tháng", value: "1" },
  { label: "6 tháng", value: "6" },
  { label: "1 năm", value: "12" },
];

const MAX_INTEGER = 2147483647;

const createInitialForm = (): FormData => ({
  packageId: "",
  upgradeName: "",
  additionalStorageGB: null,
  additionalDevices: null,
  durationMonths: "1",
  salesStartsAt: null,
  salesEndsAt: null,
  price: null,
  description: "",
  imageUrl: null,
  isActive: true,
});

function UpgradePackageFormModal({
  open,
  editId,
  onCancel,
  onSuccess,
}: UpgradePackageFormModalProps) {
  const isEditMode = Boolean(editId);

  const [form, setForm] = useState<FormData>(createInitialForm);
  const [errors, setErrors] = useState<FormErrors>({});

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [loadingPackages, setLoadingPackages] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [packageLoadError, setPackageLoadError] = useState("");
  const [detailLoadError, setDetailLoadError] = useState("");

  const [imageError, setImageError] = useState(false);

  const originalDatesRef = useRef<{
    salesStartsAt: string;
    salesEndsAt: string;
  } | null>(null);

  const [packageOptions, setPackageOptions] = useState<
    { label: string; value: string }[]
  >([]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    setForm(createInitialForm());
    setErrors({});
    setPackageOptions([]);
    setPackageLoadError("");
    setDetailLoadError("");
    setImageError(false);

    originalDatesRef.current = null;

    setLoadingPackages(true);
    setLoadingDetail(Boolean(editId));

    packageApi
      .getAll()
      .then((packages) => {
        if (cancelled) return;

        setPackageOptions(
          packages
            .filter((item) => !item.isCustom)
            .map((item) => ({
              label: item.packageName,
              value: item.id,
            })),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setPackageLoadError("Không thể tải danh sách gói cước cơ sở.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPackages(false);
        }
      });

    if (editId) {
      upgradePackageApi
        .getById(editId)
        .then((item) => {
          if (cancelled) return;

          originalDatesRef.current = {
            salesStartsAt: item.salesStartsAt,
            salesEndsAt: item.salesEndsAt,
          };

          setForm({
            packageId: item.packageId,
            upgradeName: item.upgradeName || "",
            additionalStorageGB: item.additionalStorageGB,
            additionalDevices: item.additionalDevices,
            durationMonths: String(item.durationMonths),
            salesStartsAt: item.salesStartsAt
              ? dayjs(item.salesStartsAt)
              : null,
            salesEndsAt: item.salesEndsAt ? dayjs(item.salesEndsAt) : null,
            price: item.price,
            description: item.description || "",
            imageUrl: item.imageUrl || null,
            isActive: item.isActive,
          });
        })
        .catch(() => {
          if (!cancelled) {
            setDetailLoadError("Không thể tải thông tin gói nâng cấp.");
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingDetail(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [open, editId]);

  const updateField = <K extends keyof FormData>(
    key: K,
    value: FormData[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [key]: undefined,
      form: undefined,
      ...(key === "salesStartsAt" ? { salesEndsAt: undefined } : {}),
    }));
  };

  const validate = () => {
    const nextErrors: FormErrors = {};

    if (!form.packageId) {
      nextErrors.packageId = "Vui lòng chọn gói cước cơ sở.";
    } else if (!packageOptions.some((item) => item.value === form.packageId)) {
      nextErrors.packageId = "Gói cước cơ sở không còn khả dụng.";
    }

    if (!form.upgradeName.trim()) {
      nextErrors.upgradeName = "Vui lòng nhập tên gói nâng cấp.";
    }

    if (
      form.additionalStorageGB === null ||
      !Number.isInteger(form.additionalStorageGB) ||
      form.additionalStorageGB < 0 ||
      form.additionalStorageGB > MAX_INTEGER
    ) {
      nextErrors.additionalStorageGB =
        "Dung lượng phải là số nguyên không âm hợp lệ.";
    }

    if (
      form.additionalDevices === null ||
      !Number.isInteger(form.additionalDevices) ||
      form.additionalDevices < 0 ||
      form.additionalDevices > MAX_INTEGER
    ) {
      nextErrors.additionalDevices =
        "Số lượng thiết bị phải là số nguyên không âm hợp lệ.";
    }

    if (!["1", "6", "12"].includes(form.durationMonths)) {
      nextErrors.durationMonths = "Vui lòng chọn thời hạn gói cước.";
    }

    if (!form.salesStartsAt?.isValid()) {
      nextErrors.salesStartsAt = "Vui lòng chọn ngày bắt đầu.";
    }

    if (!form.salesEndsAt?.isValid()) {
      nextErrors.salesEndsAt = "Vui lòng chọn ngày kết thúc.";
    }

    if (
      form.salesStartsAt?.isValid() &&
      form.salesEndsAt?.isValid() &&
      form.salesEndsAt.isBefore(form.salesStartsAt, "day")
    ) {
      nextErrors.salesEndsAt = "Ngày kết thúc không được trước ngày bắt đầu.";
    }

    if (form.price === null || !Number.isFinite(form.price) || form.price < 0) {
      nextErrors.price = "Vui lòng nhập giá gói hợp lệ.";
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleCancel = () => {
    if (savingRef.current) return;

    onCancel();
  };

  const handleSubmit = async () => {
    if (
      savingRef.current ||
      loadingPackages ||
      loadingDetail ||
      packageLoadError ||
      detailLoadError
    ) {
      return;
    }

    if (!validate()) return;

    savingRef.current = true;
    setSaving(true);

    try {
      const originalDates = originalDatesRef.current;

      const salesStartsAt =
        editId &&
        originalDates &&
        form.salesStartsAt!.isSame(dayjs(originalDates.salesStartsAt), "day")
          ? originalDates.salesStartsAt
          : form.salesStartsAt!.startOf("day").toISOString();

      const salesEndsAt =
        editId &&
        originalDates &&
        form.salesEndsAt!.isSame(dayjs(originalDates.salesEndsAt), "day")
          ? originalDates.salesEndsAt
          : form.salesEndsAt!.endOf("day").toISOString();

      if (dayjs(salesEndsAt).isBefore(dayjs(salesStartsAt))) {
        setErrors((previous) => ({
          ...previous,
          salesEndsAt: "Thời điểm kết thúc không được trước thời điểm bắt đầu.",
        }));

        return;
      }

      const payload = {
        packageId: form.packageId,
        upgradeName: form.upgradeName.trim(),
        additionalStorageGB: form.additionalStorageGB!,
        additionalDevices: form.additionalDevices!,
        durationMonths: Number(form.durationMonths),
        salesStartsAt,
        salesEndsAt,
        price: form.price!,
        description: form.description.trim() || null,
        imageUrl: form.imageUrl,
        isActive: form.isActive,
      };

      if (editId) {
        await upgradePackageApi.update(editId, payload);
      } else {
        await upgradePackageApi.create(payload);
      }

      onSuccess();
    } catch (error) {
      let errorMessage = isEditMode
        ? "Không thể cập nhật gói nâng cấp."
        : "Không thể tạo gói nâng cấp.";

      if (axios.isAxiosError(error)) {
        errorMessage =
          error.response?.data?.message ||
          error.response?.data?.title ||
          errorMessage;
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }

      setErrors((previous) => ({
        ...previous,
        form: errorMessage,
      }));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const renderError = (field: keyof FormErrors) =>
    errors[field] ? (
      <span className="upgrade-form-error">{errors[field]}</span>
    ) : null;

  return (
    <Modal
      open={open}
      title={isEditMode ? "Cập nhật gói nâng cấp" : "Tạo mới gói nâng cấp"}
      width={540}
      centered
      footer={null}
      maskClosable={false}
      closable={!saving}
      keyboard={!saving}
      onCancel={handleCancel}
      className="upgrade-form-modal">
      {loadingDetail ? (
        <div className="upgrade-form-loading">
          <Spin />
        </div>
      ) : detailLoadError ? (
        <div className="upgrade-form">
          <span className="upgrade-form-error">{detailLoadError}</span>

          <div className="upgrade-form-footer">
            <AppButton variant="outline" onClick={handleCancel}>
              Đóng
            </AppButton>
          </div>
        </div>
      ) : (
        <div className="upgrade-form">
          <div className="upgrade-form-image-row">
            <span className="upgrade-form-label">Hình ảnh</span>

            <div className="upgrade-form-image">
              {form.imageUrl && !imageError ? (
                <img
                  src={form.imageUrl}
                  alt="Gói nâng cấp"
                  onError={() => setImageError(true)}
                />
              ) : (
                <FilePlus size={32} />
              )}
            </div>
          </div>

          <div className="upgrade-form-field">
            <label>
              Gói cước cơ sở <span>*</span>
            </label>

            <AppSelect
              value={form.packageId || undefined}
              options={packageOptions}
              placeholder="Chọn gói cước cơ sở"
              disabled={saving || loadingPackages || !!packageLoadError}
              onChange={(value) =>
                updateField("packageId", String(value ?? ""))
              }
            />

            {loadingPackages && (
              <span className="upgrade-form-hint">
                Đang tải danh sách gói cước...
              </span>
            )}

            {packageLoadError && (
              <span className="upgrade-form-error">{packageLoadError}</span>
            )}

            {!loadingPackages &&
              !packageLoadError &&
              packageOptions.length === 0 && (
                <span className="upgrade-form-hint">
                  Chưa có gói cước cơ sở khả dụng.
                </span>
              )}

            {renderError("packageId")}
          </div>

          <div className="upgrade-form-field">
            <label>
              Tên gói nâng cấp <span>*</span>
            </label>

            <AppInput
              value={form.upgradeName}
              placeholder="Nhập tên gói nâng cấp"
              disabled={saving}
              onChange={(event) =>
                updateField("upgradeName", event.target.value)
              }
            />

            {renderError("upgradeName")}
          </div>

          <div className="upgrade-form-field">
            <label>
              Dung lượng <span>*</span>
            </label>

            <div className="upgrade-form-unit-row">
              <InputNumber
                value={form.additionalStorageGB}
                placeholder="Nhập dung lượng"
                min={0}
                max={MAX_INTEGER}
                precision={0}
                controls={false}
                disabled={saving}
                onChange={(value) => updateField("additionalStorageGB", value)}
              />

              <div className="upgrade-form-unit">GB</div>
            </div>

            {renderError("additionalStorageGB")}
          </div>

          <div className="upgrade-form-field">
            <label>
              Số lượng thiết bị <span>*</span>
            </label>

            <InputNumber
              value={form.additionalDevices}
              placeholder="Nhập số lượng thiết bị"
              min={0}
              max={MAX_INTEGER}
              precision={0}
              controls={false}
              disabled={saving}
              onChange={(value) => updateField("additionalDevices", value)}
            />

            {renderError("additionalDevices")}
          </div>

          <div className="upgrade-form-field">
            <label>
              Thời hạn gói cước <span>*</span>
            </label>

            <AppSelect
              value={form.durationMonths}
              options={DURATION_OPTIONS}
              disabled={saving}
              onChange={(value) =>
                updateField("durationMonths", String(value ?? ""))
              }
            />

            {renderError("durationMonths")}
          </div>

          <div className="upgrade-form-field">
            <label>
              Thời hạn mở bán <span>*</span>
            </label>

            <div className="upgrade-form-date-row">
              <div className="upgrade-form-date-field">
                <AppDatePicker
                  value={form.salesStartsAt}
                  placeholder="Ngày bắt đầu"
                  format="DD/MM/YYYY"
                  disabled={saving}
                  onChange={(value) => updateField("salesStartsAt", value)}
                />

                {renderError("salesStartsAt")}
              </div>

              <span>–</span>

              <div className="upgrade-form-date-field">
                <AppDatePicker
                  value={form.salesEndsAt}
                  placeholder="Ngày kết thúc"
                  format="DD/MM/YYYY"
                  disabled={saving}
                  onChange={(value) => updateField("salesEndsAt", value)}
                />

                {renderError("salesEndsAt")}
              </div>
            </div>
          </div>

          <div className="upgrade-form-field">
            <label>
              Giá gói <span>*</span>
            </label>

            <InputNumber
              value={form.price}
              placeholder="Nhập giá gói nâng cấp"
              min={0}
              controls={false}
              disabled={saving}
              onChange={(value) => updateField("price", value)}
            />

            {renderError("price")}
          </div>

          <div className="upgrade-form-field">
            <label>Mở bán</label>
            <div>
              <Switch
                aria-label="Mở bán gói nâng cấp"
                checked={form.isActive}
                checkedChildren="Bật"
                unCheckedChildren="Tắt"
                disabled={saving}
                onChange={(checked) => updateField("isActive", checked)}
              />
            </div>
          </div>

          <div className="upgrade-form-field">
            <label>Mô tả</label>

            <AppTextArea
              value={form.description}
              placeholder="Nhập mô tả"
              rows={3}
              disabled={saving}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
            />
          </div>

          {renderError("form")}

          <div className="upgrade-form-footer">
            <AppButton
              variant="outline"
              disabled={saving}
              onClick={handleCancel}>
              Hủy
            </AppButton>

            <AppButton
              variant="primary"
              loading={saving}
              disabled={
                saving ||
                loadingPackages ||
                loadingDetail ||
                !!packageLoadError ||
                !!detailLoadError ||
                packageOptions.length === 0
              }
              onClick={handleSubmit}>
              {isEditMode ? "Lưu" : "Tạo mới"}
            </AppButton>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default UpgradePackageFormModal;
