import React, { useEffect, useState } from "react";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { message, Spin } from "antd";

import AppModal from "../../../../../components/common/AppModal";
import AppButton from "../../../../../components/common/AppButton";
import AppInput from "../../../../../components/common/AppInput";
import AppSelect from "../../../../../components/common/AppSelect";
import AppDatePicker from "../../../../../components/common/AppDatePicker";

import {
  subscriptionApi,
  type PackageItem,
  type SubscriptionItem,
  type PackageChangeItem,
  type PackageChangeRequest,
} from "../../../../../api/subscriptionApi";

import "./OrganizationPackage.css";

interface Props {
  open: boolean;
  organizationId: string | null;
  subscriptionId?: string | null;
  onClose: () => void;
  onChanged?: () => void | Promise<void>;
}

type PackageMode = "available" | "custom";
type DurationUnit = "month" | "year" | "unlimited";
interface PackageQuote {
  amount: number;
  discount: number;
  amountDue: number;
  bonusDays: number;
  changeType: string;
}

interface FormErrors {
  packageId?: string;
  name?: string;
  capacity?: string;
  maxDevices?: string;
  duration?: string;
  effectiveDate?: string;
  price?: string;
}

const formatMoney = (value: number): string =>
  new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 2,
  }).format(value);

const parseNumber = (value: string): number =>
  Number(value.replace(/[^\d]/g, "")) || 0;
const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

// Quy đổi ngày theo múi giờ Việt Nam,
// không phụ thuộc múi giờ của trình duyệt.
const getVietnamDay = (value: string): number => {
  const timestamp = new Date(value).getTime();

  return Math.floor((timestamp + 7 * 60 * 60 * 1000) / 86400000);
};

const calculatePackageQuote = (
  oldTotal: number,
  oldDays: number,
  usedDays: number,
  newTotal: number,
  newDays: number,
): PackageQuote => {
  const amount = roundMoney(newTotal);

  // Không áp dụng bù đối với gói không thời hạn.
  if (oldDays <= 0 || newDays <= 0) {
    return {
      amount,
      discount: 0,
      amountDue: amount,
      bonusDays: 0,
      changeType: "Tính phí bình thường (không áp dụng bù)",
    };
  }

  const validUsedDays = Math.min(Math.max(usedDays, 0), oldDays);

  const oldDaily = oldTotal / oldDays;
  const newDaily = newTotal / newDays;

  const credit = Math.max(0, oldTotal - validUsedDays * oldDaily);

  // Hạ gói: quy đổi giá trị còn lại thành số ngày bù.
  if (newDaily < oldDaily) {
    return {
      amount,
      discount: 0,
      amountDue: 0,
      bonusDays: newDaily <= 0 ? 0 : Math.floor(credit / newDaily),
      changeType: "Hạ gói",
    };
  }

  // Nâng gói: khấu trừ giá trị còn lại của gói cũ.
  if (newDaily > oldDaily) {
    const discount = roundMoney(credit);

    return {
      amount,
      discount,
      amountDue: roundMoney(Math.max(0, amount - discount)),
      bonusDays: 0,
      changeType: "Nâng gói",
    };
  }

  // Hai gói có cùng đơn giá ngày.
  return {
    amount,
    discount: 0,
    amountDue: amount,
    bonusDays: 0,
    changeType: "Cùng đơn giá ngày",
  };
};

const getErrorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const err = error as {
      response?: {
        data?: {
          message?: string;
        };
      };
      message?: string;
    };

    return (
      err.response?.data?.message || err.message || "Thao tác không thành công."
    );
  }

  return "Thao tác không thành công.";
};

const OrganizationPackage: React.FC<Props> = ({
  open,
  organizationId,
  subscriptionId,
  onClose,
  onChanged,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [subscription, setSubscription] = useState<SubscriptionItem | null>(
    null,
  );

  const [packages, setPackages] = useState<PackageItem[]>([]);

  const [changes, setChanges] = useState<PackageChangeItem[]>([]);

  const [mode, setMode] = useState<PackageMode>("available");
  const [packageId, setPackageId] = useState<string>();

  const [customName, setCustomName] = useState("");
  const [capacity, setCapacity] = useState("");
  const [maxDevices, setMaxDevices] = useState("");
  const [duration, setDuration] = useState("");

  const [durationUnit, setDurationUnit] = useState<DurationUnit>("month");

  const [effectiveDate, setEffectiveDate] = useState<Dayjs | null>(null);

  const [price, setPrice] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [loadError, setLoadError] = useState("");

  const isAvailable = mode === "available";

  const selectedPackage = packages.find((item) => item.id === packageId);

  const hasPendingChange = changes.some((item) => item.status === "Đã đặt");

  const currentDurationMonths = isAvailable
    ? (selectedPackage?.durationMonths ?? 0)
    : durationUnit === "unlimited"
      ? 0
      : parseNumber(duration) * (durationUnit === "year" ? 12 : 1);

  const isUnlimited = isAvailable
    ? Boolean(selectedPackage && selectedPackage.durationMonths === 0)
    : durationUnit === "unlimited";

  const currentPrice = isAvailable
    ? selectedPackage
      ? selectedPackage.pricePerMonth * selectedPackage.durationMonths
      : 0
    : parseNumber(price);

  // Gói cước hiện tại của tổ chức.
  const oldPackage = packages.find(
    (item) => item.id === subscription?.packageId,
  );

  const oldDurationMonths = subscription?.packageId
    ? (oldPackage?.durationMonths ?? 0)
    : (subscription?.customDurationMonths ?? 0);

  // Sử dụng cùng cách xác định giá với Backend.
  const oldTotalPrice = subscription?.packageId
    ? oldPackage
      ? oldPackage.pricePerMonth * oldPackage.durationMonths
      : 0
    : (subscription?.customPrice ?? 0);

  const baseExpiryDate =
    effectiveDate && currentDurationMonths > 0
      ? effectiveDate.add(currentDurationMonths, "month")
      : null;

  const quote: PackageQuote | null = (() => {
    if (
      !subscription ||
      !effectiveDate ||
      !effectiveDate.isValid() ||
      hasPendingChange
    ) {
      return null;
    }

    // Không tính khi thiếu dữ liệu gói cũ.
    if (subscription.packageId && !oldPackage) {
      return null;
    }

    if (
      !subscription.packageId &&
      (subscription.customDurationMonths == null ||
        subscription.customPrice == null)
    ) {
      return null;
    }

    const effectiveAt = effectiveDate.format("YYYY-MM-DD") + "T12:00:00+07:00";

    const effectiveDay = getVietnamDay(effectiveAt);
    const today = getVietnamDay(new Date().toISOString());

    const startDay = getVietnamDay(subscription.startDate);

    const endDay = getVietnamDay(subscription.endDate);

    if (
      !Number.isFinite(startDay) ||
      !Number.isFinite(endDay) ||
      effectiveDay <= today ||
      effectiveDay > endDay + 1
    ) {
      return null;
    }

    if (isAvailable) {
      if (
        !selectedPackage ||
        !selectedPackage.isActive ||
        selectedPackage.id === subscription.packageId
      ) {
        return null;
      }

      const effectiveTimestamp = new Date(effectiveAt).getTime();

      if (
        effectiveTimestamp <
          new Date(selectedPackage.registrationStartsAt).getTime() ||
        effectiveTimestamp >
          new Date(selectedPackage.registrationEndsAt).getTime()
      ) {
        return null;
      }
    } else {
      const storageGB = parseNumber(capacity);

      if (
        storageGB <= 0 ||
        !price.trim() ||
        (!isUnlimited && currentDurationMonths <= 0)
      ) {
        return null;
      }

      const duplicatedPackage = packages.some(
        (item) =>
          !item.isCustom &&
          item.maxStorageGB === storageGB &&
          item.durationMonths === currentDurationMonths,
      );

      const duplicatedCurrentPackage =
        !subscription.packageId &&
        subscription.customStorageGB === storageGB &&
        subscription.customDurationMonths === currentDurationMonths;

      if (duplicatedPackage || duplicatedCurrentPackage) {
        return null;
      }
    }

    if (
      !Number.isFinite(currentPrice) ||
      !Number.isFinite(oldTotalPrice) ||
      currentPrice < 0 ||
      oldTotalPrice < 0 ||
      !Number.isInteger(currentDurationMonths) ||
      currentDurationMonths < 0
    ) {
      return null;
    }

    const oldDays =
      oldDurationMonths === 0 ? 0 : Math.max(1, endDay - startDay);

    const newDays =
      currentDurationMonths === 0
        ? 0
        : baseExpiryDate
          ? Math.max(
              1,
              getVietnamDay(
                baseExpiryDate.format("YYYY-MM-DD") + "T12:00:00+07:00",
              ) - effectiveDay,
            )
          : 0;

    const usedDays = effectiveDay - startDay;

    return calculatePackageQuote(
      oldTotalPrice,
      oldDays,
      usedDays,
      currentPrice,
      newDays,
    );
  })();

  // Khi hạ gói, cộng số ngày bù vào ngày hết hạn.
  const expiryDate = baseExpiryDate
    ? baseExpiryDate.add(quote?.bonusDays ?? 0, "day")
    : null;

  const formDisabled = loading || saving || hasPendingChange;

  useEffect(() => {
    if (!open) return;

    let active = true;

    setLoading(false);
    setMode("available");
    setPackageId(undefined);
    setCustomName("");
    setCapacity("");
    setMaxDevices("");
    setDuration("");
    setDurationUnit("month");
    setEffectiveDate(null);
    setPrice("");
    setErrors({});
    setLoadError("");
    setSubscription(null);
    setPackages([]);
    setChanges([]);

    const loadData = async () => {
      if (!organizationId) {
        setLoadError("Chưa xác định được tổ chức cần thay đổi gói cước.");
        return;
      }

      setLoading(true);

      try {
        const [allSubscriptions, allPackages] = await Promise.all([
          subscriptionApi.getSubscriptions(),
          subscriptionApi.getPackages(),
        ]);

        if (!active) return;

        const orgSubscriptions = allSubscriptions
          .filter((item) => item.organizationId === organizationId)
          .sort(
            (a, b) =>
              new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
          );

        const now = Date.now();

        const current = subscriptionId
          ? orgSubscriptions.find((item) => item.id === subscriptionId)
          : orgSubscriptions.find((item) => {
              const status = item.status.trim().toLowerCase();

              return (
                ["còn hạn", "hoạt động", "đang hoạt động", "active"].includes(
                  status,
                ) &&
                new Date(item.startDate).getTime() <= now &&
                (!item.endDate || new Date(item.endDate).getTime() > now)
              );
            });

        if (!current) {
          throw new Error("Không tìm thấy thuê bao phù hợp của tổ chức.");
        }

        const packageChanges = await subscriptionApi.getPackageChanges(
          current.id,
        );

        if (!active) return;

        setSubscription(current);

        // Giữ cả gói ngưng kinh doanh để kiểm tra trùng.
        setPackages(allPackages);

        setChanges(packageChanges);
      } catch (error) {
        if (active) {
          setLoadError(getErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      active = false;
    };
  }, [open, organizationId, subscriptionId]);

  const clearError = (field: keyof FormErrors) => {
    setErrors((prev) => ({
      ...prev,
      [field]: undefined,
    }));
  };

  const handleModeChange = (value: PackageMode) => {
    if (formDisabled) return;

    setMode(value);
    setPackageId(undefined);
    setCustomName("");
    setCapacity("");
    setMaxDevices("");
    setDuration("");
    setDurationUnit("month");
    setEffectiveDate(null);
    setPrice("");
    setErrors({});
  };

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    if (isAvailable) {
      if (!packageId || !selectedPackage) {
        nextErrors.packageId = "Vui lòng chọn gói cước.";
      } else if (packageId === subscription?.packageId) {
        nextErrors.packageId = "Không được chọn trùng gói hiện tại.";
      } else if (!selectedPackage.isActive) {
        nextErrors.packageId = "Gói cước đã ngưng kinh doanh.";
      }
    } else {
      if (!customName.trim()) {
        nextErrors.name = "Vui lòng nhập tên gói cước.";
      }

      const storageGB = parseNumber(capacity);

      if (!Number.isSafeInteger(storageGB) || storageGB <= 0) {
        nextErrors.capacity = "Vui lòng nhập dung lượng hợp lệ.";
      }

      if (
        !maxDevices.trim() ||
        !Number.isSafeInteger(Number(maxDevices)) ||
        Number(maxDevices) < 0
      ) {
        nextErrors.maxDevices = "Vui lòng nhập số thiết bị hợp lệ.";
      }

      if (
        !isUnlimited &&
        (!Number.isSafeInteger(currentDurationMonths) ||
          currentDurationMonths <= 0)
      ) {
        nextErrors.duration = "Vui lòng nhập thời hạn hợp lệ.";
      }

      // SYS-ORG-10: Không tạo gói khác trùng
      // dung lượng và thời hạn với gói có sẵn.
      if (!nextErrors.capacity && !nextErrors.duration) {
        const duplicatedPackage = packages.some(
          (item) =>
            item.maxStorageGB === storageGB &&
            item.durationMonths === currentDurationMonths,
        );

        const duplicatedCurrentPackage =
          subscription !== null &&
          !subscription.packageId &&
          subscription.customStorageGB === storageGB &&
          subscription.customDurationMonths === currentDurationMonths;

        if (duplicatedCurrentPackage) {
          nextErrors.capacity = "Không được chọn trùng gói cước hiện tại.";
        } else if (duplicatedPackage) {
          nextErrors.capacity =
            "Dung lượng và thời hạn này đã tồn tại trong danh sách gói có sẵn.";
        }
      }

      if (
        !price.trim() ||
        !Number.isSafeInteger(currentPrice) ||
        currentPrice < 0
      ) {
        nextErrors.price = "Vui lòng nhập giá tiền hợp lệ.";
      }
    }

    // SYS-ORG-10: Ngày hiệu lực phải sau hôm nay.
    if (!effectiveDate) {
      nextErrors.effectiveDate = "Vui lòng chọn thời gian hiệu lực.";
    } else if (!effectiveDate.startOf("day").isAfter(dayjs().startOf("day"))) {
      nextErrors.effectiveDate = "Ngày hiệu lực phải sau ngày hiện tại.";
    } else if (
      subscription?.endDate &&
      dayjs(subscription.endDate).isValid() &&
      effectiveDate
        .startOf("day")
        .isAfter(dayjs(subscription.endDate).add(1, "day").startOf("day"))
    ) {
      nextErrors.effectiveDate =
        "Ngày hiệu lực không được quá ngày hết hạn gói cũ cộng 1 ngày.";
    } else if (isAvailable && selectedPackage) {
      const registrationStart = selectedPackage.registrationStartsAt;

      const registrationEnd = selectedPackage.registrationEndsAt;

      if (
        (registrationStart &&
          effectiveDate
            .startOf("day")
            .isBefore(dayjs(registrationStart).startOf("day"))) ||
        (registrationEnd &&
          effectiveDate
            .startOf("day")
            .isAfter(dayjs(registrationEnd).startOf("day")))
      ) {
        nextErrors.effectiveDate =
          "Gói cước không mở đăng ký tại thời điểm đã chọn.";
      }
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async () => {
    if (loading || saving || hasPendingChange || !subscription) {
      return;
    }

    if (!validateForm() || !effectiveDate) {
      return;
    }

    const payload: PackageChangeRequest = {
      // Chuyển sang UTC để tránh lỗi PostgreSQL.
      effectiveAt: new Date(
        effectiveDate.format("YYYY-MM-DD") + "T12:00:00+07:00",
      ).toISOString(),

      ...(isAvailable
        ? {
            newPackageId: packageId,
          }
        : {
            customPackageName: customName.trim(),
            customStorageGB: parseNumber(capacity),
            customMaxDevices: Number(maxDevices),
            customDurationMonths: currentDurationMonths,
            customPrice: currentPrice,
          }),
    };

    setSaving(true);

    try {
      const result = await subscriptionApi.schedulePackageChange(
        subscription.id,
        payload,
      );

      if (
        quote &&
        (result.discount !== quote.discount ||
          result.amountDue !== quote.amountDue ||
          result.bonusDays !== quote.bonusDays)
      ) {
        message.warning(
          `Kết quả chính thức từ hệ thống: ` +
            `Tổng thực thu ${formatMoney(result.amountDue)} VND, ` +
            `số ngày bù ${result.bonusDays} ngày.`,
          8,
        );
      }
    } catch (error) {
      message.error(getErrorMessage(error));
      setSaving(false);
      return;
    }

    message.success("Đặt lịch thay đổi gói cước thành công.");

    setSaving(false);
    onClose();

    try {
      await onChanged?.();
    } catch {
      message.warning(
        "Đã đặt lịch thành công nhưng chưa tải lại được danh sách tổ chức.",
      );
    }
  };

  return (
    <AppModal
      open={open}
      title="Thay đổi gói cước"
      width={560}
      onCancel={saving ? undefined : onClose}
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
            onClick={() => void handleSave()}
            disabled={formDisabled || !subscription || Boolean(loadError)}>
            {saving ? "Đang lưu..." : "Lưu"}
          </AppButton>
        </div>
      }>
      <div className="org-pkg-modal">
        {loading ? (
          <div
            style={{
              textAlign: "center",
              padding: 24,
            }}>
            <Spin />
          </div>
        ) : loadError ? (
          <p className="org-pkg-error">{loadError}</p>
        ) : (
          <>
            {hasPendingChange && (
              <div className="org-pkg-error">
                Tổ chức đã có lịch thay đổi gói cước đang chờ áp dụng.
              </div>
            )}

            <div className="org-pkg-radio-group">
              <label className="org-pkg-radio-label">
                <input
                  type="radio"
                  name="organizationPackageMode"
                  className="org-pkg-radio"
                  checked={isAvailable}
                  onChange={() => handleModeChange("available")}
                  disabled={formDisabled}
                />

                <span>Gói có sẵn</span>
              </label>

              {/* Tạm ẩn Gói khác vì API chỉ hỗ trợ gói mặc định.
              <label className="org-pkg-radio-label">
                <input
                  type="radio"
                  name="organizationPackageMode"
                  className="org-pkg-radio"
                  checked={!isAvailable}
                  onChange={() => handleModeChange("custom")}
                  disabled={formDisabled}
                />

                <span>Gói khác</span>
              </label>
              */}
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
                    placeholder="Chọn gói cước"
                    value={packageId}
                    disabled={formDisabled}
                    onChange={(value) => {
                      setPackageId(
                        value === null || value === undefined
                          ? undefined
                          : String(value),
                      );

                      clearError("packageId");
                      clearError("effectiveDate");
                    }}
                    options={packages
                      .filter(
                        (item) =>
                          item.isActive &&
                          !item.isCustom &&
                          item.id !== subscription?.packageId,
                      )
                      .map((item) => ({
                        label: item.packageName,
                        value: item.id,
                      }))}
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
                        selectedPackage
                          ? `${selectedPackage.maxStorageGB} GB`
                          : ""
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
                          ? selectedPackage.durationMonths === 0
                            ? "Không thời hạn"
                            : `${selectedPackage.durationMonths} Tháng`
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
                <div className="org-pkg-field">
                  <label className="org-pkg-label">
                    Tên gói cước
                    <sup className="org-pkg-required">*</sup>
                  </label>

                  <AppInput
                    width="100%"
                    value={customName}
                    placeholder="Nhập tên gói cước"
                    disabled={formDisabled}
                    onChange={(event) => {
                      setCustomName(event.target.value);
                      clearError("name");
                    }}
                  />

                  {errors.name && (
                    <span className="org-pkg-error">{errors.name}</span>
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
                      placeholder="Nhập số GB"
                      value={capacity}
                      suffix="GB"
                      disabled={formDisabled}
                      onChange={(event) => {
                        setCapacity(event.target.value.replace(/[^\d]/g, ""));

                        clearError("capacity");
                      }}
                    />

                    {errors.capacity && (
                      <span className="org-pkg-error">{errors.capacity}</span>
                    )}
                  </div>

                  <div className="org-pkg-field">
                    <label className="org-pkg-label">
                      Số thiết bị
                      <sup className="org-pkg-required">*</sup>
                    </label>

                    <AppInput
                      width="100%"
                      placeholder="Nhập số thiết bị"
                      value={maxDevices}
                      disabled={formDisabled}
                      onChange={(event) => {
                        setMaxDevices(event.target.value.replace(/[^\d]/g, ""));

                        clearError("maxDevices");
                      }}
                    />

                    {errors.maxDevices && (
                      <span className="org-pkg-error">{errors.maxDevices}</span>
                    )}
                  </div>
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
                      disabled={formDisabled}
                      onChange={(value) => {
                        const nextUnit = value as DurationUnit;

                        setDurationUnit(nextUnit);

                        if (nextUnit === "unlimited") {
                          setDuration("");
                        }

                        clearError("duration");
                        clearError("capacity");
                      }}
                      options={[
                        {
                          label: "Tháng",
                          value: "month",
                        },
                        {
                          label: "Năm",
                          value: "year",
                        },
                        {
                          label: "Không thời hạn",
                          value: "unlimited",
                        },
                      ]}
                    />

                    <AppInput
                      width="100%"
                      placeholder={isUnlimited ? "Không thời hạn" : "Thời hạn"}
                      value={isUnlimited ? "" : duration}
                      disabled={formDisabled || isUnlimited}
                      suffix={
                        isUnlimited
                          ? undefined
                          : durationUnit === "year"
                            ? "Năm"
                            : "Tháng"
                      }
                      onChange={(event) => {
                        setDuration(event.target.value.replace(/[^\d]/g, ""));

                        clearError("duration");
                        clearError("capacity");
                      }}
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
                  placeholder="Chọn ngày hiệu lực"
                  disabled={formDisabled}
                  onChange={(value) => {
                    setEffectiveDate(value);
                    clearError("effectiveDate");
                  }}
                />

                {errors.effectiveDate && (
                  <span className="org-pkg-error">{errors.effectiveDate}</span>
                )}
              </div>

              <div className="org-pkg-field">
                <label className="org-pkg-label">Thời gian hết hạn</label>

                <AppInput
                  width="100%"
                  value={
                    isUnlimited
                      ? "Không thời hạn"
                      : expiryDate
                        ? expiryDate.format("DD/MM/YYYY")
                        : ""
                  }
                  placeholder="Thời gian hết hạn"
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
                      ? formatMoney(currentPrice)
                      : ""
                    : price
                      ? formatMoney(currentPrice)
                      : ""
                }
                placeholder="Nhập số tiền"
                suffix="VND"
                disabled={isAvailable || formDisabled}
                onChange={
                  isAvailable
                    ? undefined
                    : (event) => {
                        setPrice(event.target.value.replace(/[^\d]/g, ""));

                        clearError("price");
                      }
                }
              />

              {errors.price && (
                <span className="org-pkg-error">{errors.price}</span>
              )}
            </div>

            {quote && (
              <div className="org-pkg-quote">
                {quote.changeType === "Nâng gói" && (
                  <div className="org-pkg-quote__discount">
                    - {formatMoney(quote.discount)} VND
                  </div>
                )}

                {quote.changeType === "Hạ gói" && (
                  <div className="org-pkg-quote__bonus">
                    Số ngày bù: +{quote.bonusDays} ngày
                  </div>
                )}

                <div className="org-pkg-quote__total">
                  Tổng thực thu {formatMoney(quote.amountDue)} VND
                </div>
              </div>
            )}

            <p className="org-pkg-required-note">
              <span>*</span> là những trường thông tin bắt buộc
            </p>
          </>
        )}
      </div>
    </AppModal>
  );
};

export default OrganizationPackage;
