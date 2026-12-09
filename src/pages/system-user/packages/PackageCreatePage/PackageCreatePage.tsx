import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { InputNumber, message, Radio, Spin } from "antd";
import axios from "axios";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { PlusCircle, Trash2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import AppButton from "../../../../components/common/AppButton";
import AppInput from "../../../../components/common/AppInput";
import AppSelect from "../../../../components/common/AppSelect";
import AppDatePicker from "../../../../components/common/AppDatePicker";

import packageApi from "../../../../api/packageApi";
import type { PackageDto, PackageUpsertRequest } from "../../../../api/packageApi";

import { SYSTEM_ROUTES } from "../../../../constants/route.constants";

import "./PackageCreatePage.css";

type DeviceLimitMode = "unlimited" | "limited";
type VisibilityMode = "private" | "public" | "scheduled";
type PackageStatus = "active" | "stopped";
interface PackageFormErrors {
  capacity?: string;
  name?: string;
  price?: string;
  duration?: string;
  status?: string;
  deviceLimit?: string;
  visibilityMode?: string;
  startDate?: string;
  endDate?: string;
  registrationPeriod?: string;
  form?: string;
}

interface PackageDuration {
  id: number;
  name: string;
  price: number | null;
  duration: string;
  status: PackageStatus;
  deviceLimitMode: DeviceLimitMode;
  deviceLimit: number | null;
  visibilityMode: VisibilityMode;
  startDate: Dayjs | null;
  endDate: Dayjs | null;
}

const DURATION_OPTIONS = [
  { label: "1 tháng", value: "1 tháng" },
  { label: "6 tháng", value: "6 tháng" },
  { label: "1 năm", value: "1 năm" },
];

const DURATION_MONTHS: Record<string, number> = {
  "1 tháng": 1,
  "6 tháng": 6,
  "1 năm": 12,
};

const STATUS_OPTIONS = [
  { label: "Kinh doanh", value: "active" },
  { label: "Ngưng kinh doanh", value: "stopped" },
];

const MAX_INTEGER = 2147483647;

const createPackageDuration = (): PackageDuration => ({
  id: 1,
  name: "",
  price: null,
  duration: "1 tháng",
  status: "active",
  deviceLimitMode: "limited",
  deviceLimit: null,
  visibilityMode: "scheduled",
  startDate: null,
  endDate: null,
});

const getErrorMessage = (error: unknown): string => {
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

  return "Không thể cập nhật gói cước. Vui lòng thử lại.";
};

function PackageCreatePage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const isEditMode = Boolean(id);

  const [capacity, setCapacity] = useState<number | null>(null);

  const [durations, setDurations] = useState<PackageDuration[]>([
    createPackageDuration(),
  ]);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [errors, setErrors] = useState<PackageFormErrors>({});
  const [loading, setLoading] = useState(isEditMode);
  const [loadError, setLoadError] = useState("");
  const [originalPackage, setOriginalPackage] = useState<PackageDto | null>(null);

  useEffect(() => {
    let cancelled = false;

    setErrors({});
    setLoadError("");
    setOriginalPackage(null);

    if (!id) {
      setCapacity(null);
      setDurations([createPackageDuration()]);
      setLoading(false);
      return;
    }

    const loadPackage = async () => {
      setLoading(true);

      try {
        const data = await packageApi.getById(id);

        if (cancelled) return;

        if (data.isCustom) {
          throw new Error("Không thể chỉnh sửa gói cước tùy chỉnh tại đây");
        }

        const duration = Object.keys(DURATION_MONTHS).find(
          (key) => DURATION_MONTHS[key] === data.durationMonths,
        );

        if (!duration) {
          throw new Error("Thời hạn gói cước không được hỗ trợ");
        }

        const startDate = dayjs(data.registrationStartsAt);

        const endDate = dayjs(data.registrationEndsAt);

        if (!startDate.isValid() || !endDate.isValid()) {
          throw new Error("Thời gian đăng ký gói cước không hợp lệ");
        }

        setCapacity(data.maxStorageGB);
        setOriginalPackage(data);

        setDurations([
          {
            id: 1,
            name: data.packageName,
            price: data.pricePerMonth,
            duration,
            status: data.isActive ? "active" : "stopped",
            deviceLimitMode: "limited",
            deviceLimit: data.maxDevices,
            visibilityMode: "scheduled",
            startDate,
            endDate,
          },
        ]);
      } catch (error) {
        if (!cancelled) {
          setLoadError(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadPackage();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const clearErrors = (...fields: (keyof PackageFormErrors)[]) => {
    setErrors((previous) => {
      const next = { ...previous };

      fields.forEach((field) => {
        delete next[field];
      });

      delete next.form;

      return next;
    });
  };

  const updateDuration = (id: number, changes: Partial<PackageDuration>) => {
    if (savingRef.current) return;

    setDurations((previous) =>
      previous.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    );

    const fields: (keyof PackageFormErrors)[] = [];

    if ("name" in changes) fields.push("name");
    if ("price" in changes) fields.push("price");

    if ("duration" in changes) {
      fields.push("duration", "registrationPeriod");
    }

    if ("status" in changes) fields.push("status");

    if ("deviceLimit" in changes || "deviceLimitMode" in changes) {
      fields.push("deviceLimit");
    }

    if ("visibilityMode" in changes) {
      fields.push(
        "visibilityMode",
        "startDate",
        "endDate",
        "registrationPeriod",
      );
    }

    if ("startDate" in changes) {
      fields.push("startDate", "endDate", "registrationPeriod");
    }

    if ("endDate" in changes) {
      fields.push("endDate", "registrationPeriod");
    }

    clearErrors(...fields);
  };
  const handleStartDateChange = (
    item: PackageDuration,
    value: Dayjs | null,
  ) => {
    const shouldResetEndDate =
      !value || (item.endDate !== null && item.endDate.isBefore(value, "day"));

    updateDuration(item.id, {
      startDate: value,
      endDate: shouldResetEndDate ? null : item.endDate,
    });
  };

  const handleEndDateChange = (item: PackageDuration, value: Dayjs | null) => {
    if (value && item.startDate && value.isBefore(item.startDate, "day")) {
      setErrors((previous) => ({
        ...previous,
        endDate: "Ngày kết thúc không được trước ngày bắt đầu",
      }));

      return;
    }

    updateDuration(item.id, {
      endDate: value,
    });
  };

  const handleCancel = () => {
    if (savingRef.current) return;

    navigate(SYSTEM_ROUTES.PACKAGES);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (savingRef.current || loading || loadError) return;

    if (
      !id ||
      !originalPackage ||
      originalPackage.id.toLowerCase() !== id.toLowerCase()
    ) {
      setErrors({
        form: "Không xác định được mã gói cước cần chỉnh sửa",
      });
      return;
    }

    const nextErrors: PackageFormErrors = {};

    if (
      capacity === null ||
      !Number.isInteger(capacity) ||
      capacity <= 0 ||
      capacity > MAX_INTEGER
    ) {
      nextErrors.capacity = "Vui lòng nhập số dung lượng hợp lệ";
    }

    if (durations.length !== 1) {
      setErrors({
        ...nextErrors,
        form: "Hệ thống hiện chỉ hỗ trợ tạo một gói cước cho mỗi dung lượng",
      });
      return;
    }

    const item = durations[0];
    const packageName = item.name.trim();
    const durationMonths = DURATION_MONTHS[item.duration];

    if (!packageName) {
      nextErrors.name = "Vui lòng nhập tên gói cước";
    } else if (packageName.length > 255) {
      nextErrors.name = "Tên gói cước không được vượt quá 255 ký tự";
    }

    if (item.price === null) {
      nextErrors.price = "Vui lòng nhập giá gói cước";
    } else if (!Number.isFinite(item.price) || item.price < 0) {
      nextErrors.price = "Giá gói cước không hợp lệ";
    }

    if (!durationMonths) {
      nextErrors.duration = "Vui lòng chọn thời hạn";
    }

    if (item.status !== "active" && item.status !== "stopped") {
      nextErrors.status = "Vui lòng chọn trạng thái";
    }

    if (item.deviceLimitMode !== "limited") {
      nextErrors.deviceLimit = "Hệ thống chưa hỗ trợ thiết bị không giới hạn";
    } else if (item.deviceLimit === null) {
      nextErrors.deviceLimit = "Vui lòng nhập số lượng thiết bị";
    } else if (
      !Number.isInteger(item.deviceLimit) ||
      item.deviceLimit <= 0 ||
      item.deviceLimit > MAX_INTEGER
    ) {
      nextErrors.deviceLimit = "Số lượng thiết bị không hợp lệ";
    }

    if (item.visibilityMode !== "scheduled") {
      nextErrors.visibilityMode = "Vui lòng chọn công khai có thời hạn";
    }

    if (!item.startDate || !item.startDate.isValid()) {
      nextErrors.startDate = "Vui lòng chọn ngày bắt đầu";
    }

    if (!item.endDate || !item.endDate.isValid()) {
      nextErrors.endDate = "Vui lòng chọn ngày kết thúc";
    }

    if (
      item.startDate &&
      item.endDate &&
      item.startDate.isValid() &&
      item.endDate.isValid() &&
      item.endDate.isBefore(item.startDate, "day")
    ) {
      nextErrors.endDate = "Ngày kết thúc không được trước ngày bắt đầu";
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    if (
      capacity === null ||
      item.price === null ||
      item.deviceLimit === null ||
      !item.startDate ||
      !item.endDate
    ) {
      return;
    }

    // Keep the API timestamp for each calendar day left unchanged in the form.
    const registrationStartsAt = item.startDate.isSame(
      originalPackage.registrationStartsAt,
      "day",
    )
      ? originalPackage.registrationStartsAt
      : item.startDate.startOf("day").toISOString();
    const registrationEndsAt = item.endDate.isSame(
      originalPackage.registrationEndsAt,
      "day",
    )
      ? originalPackage.registrationEndsAt
      : item.endDate.endOf("day").toISOString();

    const startDate = dayjs(registrationStartsAt);
    const endDate = dayjs(registrationEndsAt);
    if (endDate.isBefore(startDate)) {
      setErrors({ endDate: "Thời điểm kết thúc không được trước thời điểm bắt đầu" });
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const existingPackages = await packageApi.getAll();

      const catalogPackages = existingPackages.filter(
        (pkg) => !pkg.isCustom && pkg.id !== id,
      );

      const duplicateCapacity = catalogPackages.some(
        (pkg) => pkg.maxStorageGB === capacity,
      );

      if (duplicateCapacity) {
        setErrors((previous) => ({
          ...previous,
          capacity: `Dung lượng ${capacity}GB đã tồn tại`,
        }));

        return;
      }

      const overlappingPackage = catalogPackages.find((pkg) => {
        if (pkg.durationMonths !== durationMonths) {
          return false;
        }

        const existingStart = dayjs(pkg.registrationStartsAt);

        const existingEnd = dayjs(pkg.registrationEndsAt);

        if (!existingStart.isValid() || !existingEnd.isValid()) {
          return false;
        }

        return (
          !startDate.isAfter(existingEnd) && !endDate.isBefore(existingStart)
        );
      });

      if (overlappingPackage) {
        setErrors((previous) => ({
          ...previous,
          registrationPeriod: `Thời gian đăng ký bị trùng với gói "${overlappingPackage.packageName}" cùng thời hạn`,
        }));

        return;
      }

      const payload: PackageUpsertRequest = {
        packageCode: originalPackage.packageCode,
        packageName,
        description: originalPackage.description ?? null,
        pricePerMonth: item.price,
        maxDevices: item.deviceLimit,
        maxStorageGB: capacity,
        durationMonths,
        registrationStartsAt,
        registrationEndsAt,
        isActive: item.status === "active",
        isCustom: false,
      };

      await packageApi.update(id, payload);
      message.success("Cập nhật gói cước thành công");

      navigate(SYSTEM_ROUTES.PACKAGES, {
        replace: true,
      });
    } catch (error) {
      const errorMessage = getErrorMessage(error);
      const normalizedMessage = errorMessage.toLowerCase();

      if (
        normalizedMessage.includes("dung lượng") &&
        (normalizedMessage.includes("đã được dùng") ||
          normalizedMessage.includes("đã tồn tại") ||
          normalizedMessage.includes("trùng"))
      ) {
        setErrors((previous) => ({
          ...previous,
          capacity: errorMessage,
        }));
      } else if (
        normalizedMessage.includes("thời gian") &&
        normalizedMessage.includes("trùng")
      ) {
        setErrors((previous) => ({
          ...previous,
          registrationPeriod: errorMessage,
        }));
      } else {
        setErrors((previous) => ({
          ...previous,
          form: errorMessage,
        }));
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  if (loading) {
    return (
      <div className="package-create-page">
        <div className="package-create-card">
          <h2 className="package-create-title">Chỉnh sửa gói cước</h2>

          <div className="package-create-loading">
            <Spin />
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="package-create-page">
        <div className="package-create-card">
          <h2 className="package-create-title">Chỉnh sửa gói cước</h2>

          <div className="package-create-form-error" role="alert">
            {loadError}
          </div>

          <div className="package-create-footer">
            <AppButton variant="outline" onClick={handleCancel}>
              Quay lại
            </AppButton>
          </div>
        </div>
      </div>
    );
  }
  return (
    <form className="package-create-page" onSubmit={handleSave}>
      <div className="package-create-card">
        <h2 className="package-create-title">
          {isEditMode ? "Chỉnh sửa gói cước" : "Thêm gói cước"}
        </h2>

        <div className="package-create-capacity">
          <div className="package-create-field">
            <label>
              Số dung lượng:
              <span className="package-create-required">*</span>
            </label>

            <InputNumber
              min={1}
              max={MAX_INTEGER}
              precision={0}
              value={capacity}
              disabled={saving || isEditMode}
              status={errors.capacity ? "error" : undefined}
              onChange={(value) => {
                setCapacity(value);
                clearErrors("capacity");
              }}
              placeholder="Nhập số dung lượng"
              addonAfter="GB"
              style={{ width: "100%" }}
            />

            {errors.capacity && (
              <span className="package-create-error">{errors.capacity}</span>
            )}
          </div>

          <div className="package-create-field">
            <label>Tên dung lượng:</label>

            <div title="Backend chưa hỗ trợ tên dung lượng">
              <AppInput
                width="100%"
                value=""
                disabled
                placeholder="Chưa hỗ trợ"
              />
            </div>
          </div>
        </div>

        <div className="package-create-duration-list">
          {durations.map((item) => (
            <div className="package-create-duration" key={item.id}>
              <button
                type="button"
                className="package-create-remove"
                title="Cần có ít nhất một gói cước"
                disabled>
                <Trash2 size={19} />
              </button>

              <div className="package-create-content">
                <div className="package-create-left">
                  <div className="package-create-field">
                    <label>
                      Tên gói cước:
                      <span className="package-create-required">*</span>
                    </label>

                    <div
                      className={errors.name ? "package-create-invalid" : ""}>
                      <AppInput
                        width="100%"
                        value={item.name}
                        disabled={saving}
                        onChange={(event) =>
                          updateDuration(item.id, {
                            name: event.target.value,
                          })
                        }
                        placeholder="Nhập tên gói cước"
                      />
                    </div>

                    {errors.name && (
                      <span className="package-create-error">
                        {errors.name}
                      </span>
                    )}
                  </div>

                  <div className="package-create-field">
                    <label>Giá gói cước:</label>

                    <InputNumber
                      min={0}
                      precision={0}
                      value={item.price}
                      disabled={saving}
                      status={errors.price ? "error" : undefined}
                      onChange={(value) =>
                        updateDuration(item.id, {
                          price: value,
                        })
                      }
                      placeholder="Nhập giá gói cước"
                      addonAfter="VND/tháng"
                      style={{ width: "100%" }}
                    />

                    {errors.price && (
                      <span className="package-create-error">
                        {errors.price}
                      </span>
                    )}
                  </div>

                  <div className="package-create-field">
                    <label>
                      Thời hạn:
                      <span className="package-create-required">*</span>
                    </label>

                    <div
                      className={
                        errors.duration ? "package-create-invalid" : ""
                      }>
                      <AppSelect
                        width="100%"
                        value={item.duration}
                        disabled={saving || isEditMode}
                        onChange={(value) =>
                          updateDuration(item.id, {
                            duration: String(value),
                          })
                        }
                        options={DURATION_OPTIONS}
                      />
                    </div>

                    {errors.duration && (
                      <span className="package-create-error">
                        {errors.duration}
                      </span>
                    )}
                  </div>

                  <div className="package-create-field">
                    <label>
                      Trạng thái:
                      <span className="package-create-required">*</span>
                    </label>

                    <div
                      className={errors.status ? "package-create-invalid" : ""}>
                      <AppSelect
                        width="100%"
                        value={item.status}
                        disabled={saving}
                        onChange={(value) =>
                          updateDuration(item.id, {
                            status: value as PackageStatus,
                          })
                        }
                        options={STATUS_OPTIONS}
                      />
                    </div>

                    {errors.status && (
                      <span className="package-create-error">
                        {errors.status}
                      </span>
                    )}
                  </div>
                </div>

                <div className="package-create-right">
                  <div className="package-create-option-section">
                    <h3>Giới hạn số lượng thiết bị kết nối</h3>

                    <Radio.Group
                      value={item.deviceLimitMode}
                      disabled={saving}
                      onChange={(event) =>
                        updateDuration(item.id, {
                          deviceLimitMode: event.target.value,
                        })
                      }>
                      <div
                        className="package-create-radio-option"
                        title="Chưa xác nhận quy ước không giới hạn thiết bị từ Backend">
                        <Radio value="unlimited" disabled>
                          Không giới hạn
                        </Radio>
                      </div>

                      <div className="package-create-radio-option">
                        <Radio value="limited">Giới hạn số lượng</Radio>

                        <div className="package-create-device-field">
                          <InputNumber
                            min={1}
                            max={MAX_INTEGER}
                            precision={0}
                            value={item.deviceLimit}
                            status={errors.deviceLimit ? "error" : undefined}
                            disabled={
                              saving || isEditMode || item.deviceLimitMode !== "limited"
                            }
                            onChange={(value) =>
                              updateDuration(item.id, {
                                deviceLimit: value,
                              })
                            }
                            placeholder="Nhập số lượng"
                            addonAfter="Thiết bị/Tổ chức"
                          />

                          {errors.deviceLimit && (
                            <span className="package-create-error">
                              {errors.deviceLimit}
                            </span>
                          )}
                        </div>
                      </div>
                    </Radio.Group>
                  </div>

                  <div className="package-create-option-section">
                    <h3>Công khai lên trang bán gói cước</h3>

                    <Radio.Group
                      value={item.visibilityMode}
                      disabled={saving}
                      onChange={(event) =>
                        updateDuration(item.id, {
                          visibilityMode: event.target.value,
                        })
                      }>
                      <div
                        className="package-create-radio-option"
                        title="Backend chưa hỗ trợ trạng thái công khai riêng">
                        <Radio value="private" disabled>
                          Không công khai
                        </Radio>
                      </div>

                      <div
                        className="package-create-radio-option"
                        title="Chờ xác nhận quy ước công khai không thời hạn">
                        <Radio value="public" disabled>
                          Công khai không thời hạn
                        </Radio>
                      </div>

                      <div className="package-create-radio-option">
                        <Radio value="scheduled">Công khai có thời hạn</Radio>

                        <div className="package-create-date-range">
                          <div className="package-create-date-field">
                            <AppDatePicker
                              width={125}
                              placeholder="Từ ngày"
                              value={item.startDate}
                              status={
                                errors.startDate || errors.registrationPeriod
                                  ? "error"
                                  : undefined
                              }
                              onChange={(value) =>
                                handleStartDateChange(item, value)
                              }
                              disabled={
                                saving || item.visibilityMode !== "scheduled"
                              }
                            />

                            {errors.startDate && (
                              <span className="package-create-error">
                                {errors.startDate}
                              </span>
                            )}
                          </div>

                          <span className="package-create-date-arrow">›</span>

                          <div className="package-create-date-field">
                            <AppDatePicker
                              width={125}
                              placeholder="Đến ngày"
                              value={item.endDate}
                              status={
                                errors.endDate || errors.registrationPeriod
                                  ? "error"
                                  : undefined
                              }
                              onChange={(value) =>
                                handleEndDateChange(item, value)
                              }
                              disabled={
                                saving ||
                                item.visibilityMode !== "scheduled" ||
                                !item.startDate
                              }
                              disabledDate={(current) =>
                                Boolean(
                                  item.startDate &&
                                  current.isBefore(item.startDate, "day"),
                                )
                              }
                            />

                            {errors.endDate && (
                              <span className="package-create-error">
                                {errors.endDate}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Radio.Group>
                    {errors.visibilityMode && (
                      <span className="package-create-error">
                        {errors.visibilityMode}
                      </span>
                    )}

                    {errors.registrationPeriod && (
                      <span className="package-create-error">
                        {errors.registrationPeriod}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {errors.form && (
          <div className="package-create-form-error" role="alert">
            {errors.form}
          </div>
        )}

        <button
          type="button"
          className="package-create-add-duration"
          title="Backend chưa hỗ trợ nhiều gói cùng dung lượng"
          disabled>
          <PlusCircle size={18} />
          Thêm gói cước cho thời hạn khác
        </button>

        <div className="package-create-footer">
          <AppButton variant="outline" disabled={saving} onClick={handleCancel}>
            Hủy
          </AppButton>

          <button
            type="submit"
            className="package-create-save"
            disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default PackageCreatePage;
