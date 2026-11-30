import React, { useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { message } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import "./OrganizationPackage.css";

import { packageApi } from "../../../../../api/packageApi";
import type { SubscriptionDto } from "../../../../../api/subscriptionApi";

import AppModal from "../../../../../components/common/AppModal";
import AppButton from "../../../../../components/common/AppButton";
import AppInput from "../../../../../components/common/AppInput";
import AppSelect from "../../../../../components/common/AppSelect";
import AppDatePicker from "../../../../../components/common/AppDatePicker";

interface Props {
  open: boolean;
  onClose: () => void;
  onSave?: (data: PackageFormData) => void | Promise<void>;
  saving?: boolean;
  currentSubscription?: SubscriptionDto | null;
}

type PackageMode = "available" | "custom";
type DurationUnit = "month" | "year";

interface AvailablePackage {
  id: string;
  name: string;
  capacity: string;
  duration: number;
  durationUnit: DurationUnit;
  price: number;
  maxDevices: number;
}

export interface PackageFormData {
  mode: PackageMode;
  packageId?: string;
  packageName?: string;
  capacity: string;
  duration: number;
  durationUnit: DurationUnit;
  effectiveDate: string;
  expiryDate: string;
  price: number;
  maxDevices?: number;
  bonusDays?: number;
  amountDue?: number;
}

interface FormErrors {
  packageId?: string;
  capacity?: string;
  duration?: string;
  effectiveDate?: string;
  price?: string;
}

const formatMoney = (value: number): string => {
  return new Intl.NumberFormat("vi-VN").format(value);
};

const parseMoney = (value: string): number => {
  return Number(value.replace(/[^\d]/g, "")) || 0;
};

const calculateExpiryDate = (
  startDate: Dayjs | null,
  duration: number,
  unit: DurationUnit,
): Dayjs | null => {
  if (!startDate || duration <= 0) return null;

  return startDate.add(duration, unit === "year" ? "year" : "month");
};

const OrganizationPackage: React.FC<Props> = ({
  open,
  onClose,
  onSave,
  saving = false,
  currentSubscription = null,
}) => {
  const [availablePackages, setAvailablePackages] = useState<
    AvailablePackage[]
  >([]);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [mode, setMode] = useState<PackageMode>("available");
  const [packageId, setPackageId] = useState<string>();
  const [capacity, setCapacity] = useState("");
  const [duration, setDuration] = useState("");
  const [durationUnit, setDurationUnit] = useState<DurationUnit>("month");
  const [effectiveDate, setEffectiveDate] = useState<Dayjs | null>(null);
  const [price, setPrice] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});

  const selectedPackage = availablePackages.find(
    (item) => item.id === packageId,
  );

  const isAvailable = mode === "available";

  const currentCapacity = isAvailable
    ? selectedPackage?.capacity || ""
    : capacity;

  const currentDuration = isAvailable
    ? selectedPackage?.duration || 0
    : Number(duration);

  const currentDurationUnit = isAvailable
    ? selectedPackage?.durationUnit || "month"
    : durationUnit;

  const currentPrice = isAvailable
    ? selectedPackage?.price || 0
    : parseMoney(price);

  const expiryDate = calculateExpiryDate(
    effectiveDate,
    currentDuration,
    currentDurationUnit,
  );

  const quoteSummary = (() => {
    if (!currentSubscription || !effectiveDate || currentPrice <= 0) {
      return {
        discount: 0,
        amountDue: currentPrice,
        bonusDays: 0,
      };
    }

    const oldPkg = currentSubscription.packageId
      ? availablePackages.find((p) => p.id === currentSubscription.packageId)
      : undefined;
    const oldTotal = oldPkg
      ? oldPkg.price
      : Number(currentSubscription.customPrice ?? currentSubscription.actualPrice ?? 0);

    const oldStart = dayjs(currentSubscription.startDate).startOf("day");
    const oldEnd = dayjs(currentSubscription.endDate).startOf("day");
    const oldDays = Math.max(0, oldEnd.diff(oldStart, "day"));

    const newMonths =
      currentDurationUnit === "year" ? currentDuration * 12 : currentDuration;
    const newStart = effectiveDate.startOf("day");
    const newDays =
      newMonths > 0
        ? Math.max(1, newStart.add(newMonths, "month").diff(newStart, "day"))
        : 0;

    if (oldDays <= 0 || newDays <= 0 || oldTotal <= 0) {
      return {
        discount: 0,
        amountDue: currentPrice,
        bonusDays: 0,
      };
    }

    const usedDays = Math.min(
      oldDays,
      Math.max(0, newStart.diff(oldStart, "day")),
    );
    const credit = Math.max(0, oldTotal - usedDays * (oldTotal / oldDays));
    const oldDaily = oldTotal / oldDays;
    const newDaily = currentPrice / newDays;

    if (newDaily < oldDaily) {
      const bonusDays = newDaily <= 0 ? 0 : Math.floor(credit / newDaily);
      return { discount: 0, amountDue: 0, bonusDays };
    }

    if (newDaily > oldDaily) {
      const discount = Math.round(credit);
      return {
        discount,
        amountDue: Math.max(0, Math.round(currentPrice - discount)),
        bonusDays: 0,
      };
    }

    return {
      discount: 0,
      amountDue: currentPrice,
      bonusDays: 0,
    };
  })();

  useEffect(() => {
    if (!open) return;

    setMode("available");
    setPackageId(undefined);
    setCapacity("");
    setDuration("");
    setDurationUnit("month");
    setEffectiveDate(dayjs());
    setPrice("");
    setErrors({});

    let active = true;
    const loadPackages = async () => {
      try {
        setLoadingPackages(true);
        const res = await packageApi.getAll();
        if (active && res.success && Array.isArray(res.data)) {
          const mapped: AvailablePackage[] = res.data
            .filter((pkg) => !pkg.isCustom && pkg.isActive)
            .map((pkg) => ({
              id: pkg.id,
              name: pkg.packageName,
              capacity: String(pkg.maxStorageGB),
              duration: pkg.durationMonths,
              durationUnit: "month" as const,
              price: Number(pkg.pricePerMonth) * (pkg.durationMonths || 1),
              maxDevices: pkg.maxDevices,
            }));
          setAvailablePackages(mapped);
        }
      } catch {
        if (active) {
          message.error("Không thể tải danh sách gói cước.");
        }
      } finally {
        if (active) {
          setLoadingPackages(false);
        }
      }
    };

    void loadPackages();
    return () => {
      active = false;
    };
  }, [open]);

  const handleModeChange = (value: PackageMode) => {
    setMode(value);
    setErrors({});
  };

  const handleCapacityChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value.replace(/[^\d]/g, "");
    setCapacity(value);
    setErrors((prev) => ({ ...prev, capacity: undefined }));
  };

  const handleDurationChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value.replace(/[^\d]/g, "");
    setDuration(value);
    setErrors((prev) => ({ ...prev, duration: undefined }));
  };

  const handlePriceChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value.replace(/[^\d]/g, "");
    setPrice(value);
    setErrors((prev) => ({ ...prev, price: undefined }));
  };

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    if (isAvailable) {
      if (!packageId) {
        nextErrors.packageId = "Vui lòng chọn gói cước";
      } else if (
        currentSubscription?.packageId &&
        packageId === currentSubscription.packageId
      ) {
        nextErrors.packageId = "Không được chọn trùng gói cước đang sử dụng";
      }
    }

    if (!isAvailable) {
      if (!capacity || Number(capacity) <= 0) {
        nextErrors.capacity = "Vui lòng nhập dung lượng hợp lệ";
      }

      if (!duration || Number(duration) <= 0) {
        nextErrors.duration = "Vui lòng nhập thời hạn hợp lệ";
      }

      if (!price || parseMoney(price) <= 0) {
        nextErrors.price = "Vui lòng nhập giá tiền hợp lệ";
      }

      const durMonths =
        durationUnit === "year" ? Number(duration) * 12 : Number(duration);
      if (
        currentSubscription &&
        !currentSubscription.packageId &&
        Number(capacity) === currentSubscription.customStorageGB &&
        durMonths === currentSubscription.customDurationMonths
      ) {
        nextErrors.capacity = "Không được chọn trùng gói cước đang sử dụng";
      }
    }

    if (!effectiveDate) {
      nextErrors.effectiveDate = "Vui lòng chọn thời gian hiệu lực";
    } else if (effectiveDate.isBefore(dayjs(), "day")) {
      nextErrors.effectiveDate = "Không được chọn ngày trong quá khứ";
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const finalExpiryDate =
    expiryDate && quoteSummary.bonusDays > 0
      ? expiryDate.add(quoteSummary.bonusDays, "day")
      : expiryDate;

  const handleSave = async () => {
    if (!validateForm() || !effectiveDate || !finalExpiryDate) {
      return;
    }

    const payload: PackageFormData = {
      mode,
      packageId: isAvailable ? packageId : undefined,
      packageName: isAvailable ? selectedPackage?.name : undefined,
      capacity: currentCapacity,
      duration: currentDuration,
      durationUnit: currentDurationUnit,
      effectiveDate: effectiveDate.format("DD/MM/YYYY"),
      expiryDate: finalExpiryDate.format("DD/MM/YYYY"),
      price: currentPrice,
      maxDevices: isAvailable ? selectedPackage?.maxDevices : 10,
      bonusDays: quoteSummary.bonusDays,
      amountDue: quoteSummary.amountDue,
    };

    if (onSave) {
      await onSave(payload);
    } else {
      onClose();
    }
  };

  return (
    <AppModal
      open={open}
      title="Thay đổi gói cước"
      width={560}
      onCancel={onClose}
      footer={
        <div className="org-pkg-footer">
          <AppButton
            variant="outline"
            width={120}
            onClick={onClose}
            disabled={saving}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={120}
            onClick={handleSave}
            loading={saving}>
            Lưu
          </AppButton>
        </div>
      }>
      <div className="org-pkg-modal">
        <div className="org-pkg-radio-group">
          <label className="org-pkg-radio-label">
            <input
              type="radio"
              name="organizationPackageMode"
              className="org-pkg-radio"
              checked={isAvailable}
              onChange={() => handleModeChange("available")}
            />
            <span>Gói có sẵn</span>
          </label>

          <label className="org-pkg-radio-label">
            <input
              type="radio"
              name="organizationPackageMode"
              className="org-pkg-radio"
              checked={!isAvailable}
              onChange={() => handleModeChange("custom")}
            />
            <span>Gói khác</span>
          </label>
        </div>

        {isAvailable ? (
          <>
            <div className="org-pkg-field org-pkg-field--half">
              <label className="org-pkg-label">
                Gói cước
                <sup className="org-pkg-required">*</sup>
              </label>

              <AppSelect
                width="100%"
                placeholder={
                  loadingPackages ? "Đang tải gói cước..." : "Chọn gói cước"
                }
                loading={loadingPackages}
                value={packageId}
                onChange={(value) => {
                  setPackageId(
                    value === undefined || value === null
                      ? undefined
                      : String(value),
                  );
                  setErrors((prev) => ({
                    ...prev,
                    packageId: undefined,
                  }));
                }}
                options={availablePackages.map((item) => {
                  const isCurrent = item.id === currentSubscription?.packageId;
                  return {
                    label: isCurrent
                      ? `${item.name} (Đang sử dụng)`
                      : item.name,
                    value: item.id,
                    disabled: isCurrent,
                  };
                })}
              />

              {errors.packageId && (
                <span className="org-pkg-error">{errors.packageId}</span>
              )}
            </div>

            <div className="org-pkg-grid-2">
              <div className="org-pkg-field">
                <label className="org-pkg-label">
                  Dung lượng
                  <sup className="org-pkg-required">*</sup>
                </label>

                <AppInput
                  width="100%"
                  value={
                    selectedPackage ? `${selectedPackage.capacity} GB` : ""
                  }
                  placeholder="Dung lượng"
                  disabled
                />
              </div>

              <div className="org-pkg-field">
                <label className="org-pkg-label">
                  Thời hạn
                  <sup className="org-pkg-required">*</sup>
                </label>

                <AppInput
                  width="100%"
                  value={
                    selectedPackage
                      ? `${selectedPackage.duration} ${
                          selectedPackage.durationUnit === "year"
                            ? "Năm"
                            : "Tháng"
                        }`
                      : ""
                  }
                  placeholder="Thời hạn"
                  disabled
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="org-pkg-field org-pkg-field--half">
              <label className="org-pkg-label">
                Dung lượng
                <sup className="org-pkg-required">*</sup>
              </label>

              <AppInput
                width="100%"
                placeholder="Nhập số GB"
                value={capacity}
                onChange={handleCapacityChange}
                suffix="GB"
              />

              {errors.capacity && (
                <span className="org-pkg-error">{errors.capacity}</span>
              )}
            </div>

            <div className="org-pkg-field">
              <label className="org-pkg-label">
                Thời hạn
                <sup className="org-pkg-required">*</sup>
              </label>

              <div className="org-pkg-grid-2">
                <AppSelect
                  width="100%"
                  placeholder="Chọn loại"
                  value={durationUnit}
                  onChange={(value) => {
                    setDurationUnit(value as DurationUnit);
                  }}
                  options={[
                    { label: "Tháng", value: "month" },
                    { label: "Năm", value: "year" },
                  ]}
                />

                <AppInput
                  width="100%"
                  placeholder="Nhập thời hạn"
                  value={duration}
                  onChange={handleDurationChange}
                  suffix={durationUnit === "year" ? "Năm" : "Tháng"}
                />
              </div>

              {errors.duration && (
                <span className="org-pkg-error">{errors.duration}</span>
              )}
            </div>
          </>
        )}

        <div className="org-pkg-grid-2">
          <div className="org-pkg-field">
            <label className="org-pkg-label">
              Thời gian hiệu lực
              <sup className="org-pkg-required">*</sup>
            </label>

            <AppDatePicker
              width="100%"
              value={effectiveDate}
              disabledDate={(current) =>
                Boolean(current && current.isBefore(dayjs().startOf("day")))
              }
              onChange={(value) => {
                setEffectiveDate(value);
                setErrors((prev) => ({
                  ...prev,
                  effectiveDate: undefined,
                }));
              }}
              placeholder="DD/MM/YYYY"
            />

            {errors.effectiveDate && (
              <span className="org-pkg-error">{errors.effectiveDate}</span>
            )}
          </div>

          <div className="org-pkg-field">
            <label className="org-pkg-label">Thời gian hết hạn</label>

            <AppInput
              width="100%"
              value={finalExpiryDate ? finalExpiryDate.format("DD/MM/YYYY") : ""}
              placeholder="DD/MM/YYYY"
              disabled
            />
          </div>
        </div>

        <div className="org-pkg-field org-pkg-field--half">
          <label className="org-pkg-label">
            Giá tiền
            <sup className="org-pkg-required">*</sup>
          </label>

          <AppInput
            width="100%"
            value={
              isAvailable
                ? selectedPackage
                  ? formatMoney(selectedPackage.price)
                  : ""
                : price
                  ? formatMoney(parseMoney(price))
                  : ""
            }
            onChange={isAvailable ? undefined : handlePriceChange}
            placeholder="Nhập số tiền"
            suffix="VND"
            disabled={isAvailable}
          />

          {errors.price && (
            <span className="org-pkg-error">{errors.price}</span>
          )}
        </div>

        {(currentPrice > 0 || quoteSummary.discount > 0 || quoteSummary.bonusDays > 0) && (
          <div className="org-pkg-summary">
            {quoteSummary.bonusDays > 0 ? (
              <>
                <div>+ {quoteSummary.bonusDays} ngày sử dụng (Hạ gói)</div>
                <div className="org-pkg-summary-total">Tổng thực thu 0 VND</div>
              </>
            ) : (
              <>
                <div>- {formatMoney(quoteSummary.discount)} VND</div>
                <div className="org-pkg-summary-total">
                  Tổng thực thu {formatMoney(quoteSummary.amountDue)} VND
                </div>
              </>
            )}
          </div>
        )}

        <p className="org-pkg-required-note">
          <span>*</span> là những trường thông tin bắt buộc
        </p>
      </div>
    </AppModal>
  );
};

export default OrganizationPackage;
