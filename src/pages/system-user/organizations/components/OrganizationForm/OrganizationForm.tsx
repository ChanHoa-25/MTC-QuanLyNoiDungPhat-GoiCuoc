import React, { useEffect, useState } from "react";
import { Switch } from "antd";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import type { Dayjs } from "dayjs";

import AppModal from "../../../../../components/common/AppModal";
import AppButton from "../../../../../components/common/AppButton";
import AppInput from "../../../../../components/common/AppInput";
import AppSelect from "../../../../../components/common/AppSelect";
import AppDatePicker from "../../../../../components/common/AppDatePicker";

import type { OrganizationItem } from "../../types/organization.types";
import {
  subscriptionApi,
  type PackageItem,
} from "../../../../../api/subscriptionApi";
import {
  systemSettingApi,
  type TimezoneItemDto,
} from "../../../../../api/systemSettingApi";

import "./OrganizationForm.css";

dayjs.extend(customParseFormat);

type PackageType = "available" | "other";

interface OrganizationFormData {
  code: string;
  name: string;
  lastName: string;
  firstName: string;
  phone: string;
  birthday: string;
  username: string;
  password: string;
  email: string;
  timezone: string;
  packageType: PackageType;
  capacity: string;
  duration: string;
  effectiveDate: string;
  expiryDate: string;
  price: string;
  packageId: string;
  customPackageName: string;
  autoRenew: boolean;
}

interface Props {
  open: boolean;
  mode: "create" | "edit";
  initialData?: OrganizationItem | null;
  loading?: boolean;
  onClose: () => void;
  onSubmit: (data: OrganizationFormData) => Promise<void>;
}

type FormErrors = Partial<Record<keyof OrganizationFormData, string>>;

const initialForm: OrganizationFormData = {
  code: "",
  name: "",
  lastName: "",
  firstName: "",
  phone: "",
  birthday: "",
  username: "",
  password: "",
  email: "",
  timezone: "SE Asia Standard Time",
  packageType: "other",
  capacity: "",
  duration: "",
  effectiveDate: "",
  expiryDate: "",
  price: "",
  packageId: "",
  customPackageName: "",
  autoRenew: true,
};

const parseDate = (value: string): Dayjs | null => {
  if (!value || value === "—") return null;

  const parsed = dayjs(value, "DD/MM/YYYY", true);

  return parsed.isValid() ? parsed : null;
};

const formatDate = (value: Dayjs | null): string => {
  return value ? value.format("DD/MM/YYYY") : "";
};

const OrganizationForm: React.FC<Props> = ({
  open,
  mode,
  loading = false,
  initialData,
  onClose,
  onSubmit,
}) => {
  const isEdit = mode === "edit";
  const canEditAccount = !isEdit || Boolean(initialData?.representativeUserId);

  const [form, setForm] = useState<OrganizationFormData>({
    ...initialForm,
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [timezones, setTimezones] = useState<TimezoneItemDto[]>([]);
  const [loadingTimezones, setLoadingTimezones] = useState(false);
  useEffect(() => {
    if (!open) return;

    setErrors({});

    if (isEdit && initialData) {
      setForm({
        ...initialForm,
        code: initialData.code || "",
        name: initialData.name || "",
        lastName: initialData.representativeLastName || "",
        firstName: initialData.representativeFirstName || "",
        phone: initialData.phone || "",
        birthday: initialData.birthday || "",
        username: initialData.username || "",
        email: initialData.email || "",
        timezone: initialData.timezone || "",
        autoRenew: initialData?.autoRenew ?? false,
        effectiveDate: initialData.effectiveDate || "",
        expiryDate: initialData.expiryDate || "",
      });
    } else {
      setForm({ ...initialForm });
    }
  }, [open, isEdit, initialData]);
  useEffect(() => {
    if (!open || isEdit) return;

    let cancelled = false;

    const fetchPackages = async () => {
      setLoadingPackages(true);

      try {
        const data = await subscriptionApi.getPackages();

        if (!cancelled) {
          setPackages(data.filter((item) => item.isActive));
        }
      } finally {
        if (!cancelled) {
          setLoadingPackages(false);
        }
      }
    };

    void fetchPackages();

    return () => {
      cancelled = true;
    };
  }, [open, isEdit]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    const fetchTimezones = async () => {
      setLoadingTimezones(true);
      setTimezones([]);

      try {
        const data = await systemSettingApi.getTimezones();

        if (!cancelled) {
          setTimezones(data);
        }
      } catch {
        if (!cancelled) {
          setTimezones([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingTimezones(false);
        }
      }
    };

    void fetchTimezones();

    return () => {
      cancelled = true;
    };
  }, [open]);
  useEffect(() => {
    if (!open || isEdit) return;

    const startDate = parseDate(form.effectiveDate);
    const duration = Number(form.duration);

    const expiryDate =
      startDate && Number.isInteger(duration) && duration > 0
        ? startDate.add(duration, "month").format("DD/MM/YYYY")
        : "";

    setForm((prev) => ({
      ...prev,
      expiryDate,
    }));
  }, [open, isEdit, form.effectiveDate, form.duration]);
  const updateField = <K extends keyof OrganizationFormData>(
    field: K,
    value: OrganizationFormData[K],
  ) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));

    setErrors((prev) => ({
      ...prev,
      [field]: undefined,
    }));
  };
  const handleSelectPackage = (packageId: string) => {
    const selectedPackage = packages.find((item) => item.id === packageId);

    if (!selectedPackage) return;

    setForm((prev) => {
      const startDate = parseDate(prev.effectiveDate) ?? dayjs().startOf("day");

      const duration = selectedPackage.durationMonths;

      return {
        ...prev,
        packageId: selectedPackage.id,
        customPackageName: "",
        capacity: String(selectedPackage.maxStorageGB),
        duration: String(duration),
        price: String(selectedPackage.pricePerMonth * duration),
        effectiveDate: startDate.format("DD/MM/YYYY"),
        expiryDate: startDate.add(duration, "month").format("DD/MM/YYYY"),
      };
    });

    setErrors((prev) => ({
      ...prev,
      packageId: undefined,
      capacity: undefined,
      duration: undefined,
      price: undefined,
      effectiveDate: undefined,
      expiryDate: undefined,
    }));
  };
  const handleChangePackageType = (packageType: PackageType) => {
    setForm((prev) => ({
      ...prev,
      packageType,
      packageId: "",
      customPackageName: "",
      capacity: "",
      duration: "",
      price: "",
      expiryDate: "",
    }));

    setErrors((prev) => ({
      ...prev,
      packageId: undefined,
      customPackageName: undefined,
      capacity: undefined,
      duration: undefined,
      price: undefined,
    }));
  };
  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    const requiredFields: Array<keyof OrganizationFormData> = ["code", "name"];
    if (isEdit && canEditAccount) {
      requiredFields.push("lastName", "firstName", "phone", "email");
    }

    if (!isEdit) {
      requiredFields.push(
        "lastName",
        "firstName",
        "phone",
        "username",
        "email",
        "timezone",
        "password",
        "capacity",
        "duration",
        "effectiveDate",
        "price",
      );

      if (form.packageType === "available") {
        requiredFields.push("packageId");
      } else {
        requiredFields.push("customPackageName");
      }
    }

    requiredFields.forEach((field) => {
      const value = form[field];

      if (typeof value === "string" && !value.trim()) {
        nextErrors[field] = "Vui lòng nhập thông tin bắt buộc";
      }
    });

    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      nextErrors.email = "Email không hợp lệ";
    }

    if (!isEdit) {
      if (!/^[a-zA-Z0-9_.]{3,50}$/.test(form.username.trim())) {
        nextErrors.username = "Tên đăng nhập không hợp lệ";
      }

      if (
        form.password.length < 8 ||
        !/[A-Z]/.test(form.password) ||
        !/[a-z]/.test(form.password) ||
        !/[0-9]/.test(form.password) ||
        !/[^a-zA-Z0-9\s]/.test(form.password)
      ) {
        nextErrors.password =
          "Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt";
      }

      const capacity = Number(form.capacity);
      const duration = Number(form.duration);
      const price = Number(form.price);
      const effectiveDate = parseDate(form.effectiveDate);

      if (
        !Number.isInteger(capacity) ||
        capacity <= 0 ||
        capacity > 2147483647
      ) {
        nextErrors.capacity = "Dung lượng phải là số nguyên dương hợp lệ";
      }

      if (!Number.isInteger(duration) || duration <= 0 || duration > 120) {
        nextErrors.duration = "Thời hạn phải từ 1 đến 120 tháng";
      }

      if (!Number.isFinite(price) || price < 0) {
        nextErrors.price = "Giá tiền không hợp lệ";
      }

      if (!effectiveDate || effectiveDate.isBefore(dayjs(), "day")) {
        nextErrors.effectiveDate =
          "Ngày hiệu lực không được nhỏ hơn ngày hiện tại";
      }

      if (
        form.packageType === "available" &&
        !packages.some((item) => item.id === form.packageId)
      ) {
        nextErrors.packageId = "Vui lòng chọn gói cước hợp lệ";
      }
    }
    if (canEditAccount) {
      const fullName = [form.lastName.trim(), form.firstName.trim()].join(" ");

      if (fullName.length > 255) {
        nextErrors.firstName = "Họ và tên tối đa 255 ký tự";
      }

      if (form.phone.trim() && !/^\+?[0-9\s().-]+$/.test(form.phone.trim())) {
        nextErrors.phone = "Số điện thoại không hợp lệ";
      }
    }
    const timezoneChanged =
      !isEdit || form.timezone !== (initialData?.timezone ?? "");

    if (
      canEditAccount &&
      timezoneChanged &&
      !timezones.some((item) => item.id === form.timezone)
    ) {
      nextErrors.timezone = "Vui lòng chọn múi giờ hợp lệ";
    }
    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (loading || !validateForm()) return;

    const payload: OrganizationFormData = {
      ...form,
      code: isEdit && initialData ? initialData.code : form.code.trim(),
      name: form.name.trim(),
      lastName: form.lastName.trim(),
      firstName: form.firstName.trim(),
      phone: form.phone.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
    };

    await onSubmit(payload);
  };

  const renderError = (field: keyof OrganizationFormData) => {
    if (!errors[field]) return null;

    return <span className="org-form-error">{errors[field]}</span>;
  };

  return (
    <AppModal
      open={open}
      title={isEdit ? "Cập nhật thông tin tổ chức" : "Thêm tổ chức"}
      width={560}
      onCancel={onClose}
      footer={
        <div className="org-modal-footer">
          <AppButton
            variant="outline"
            width={120}
            disabled={loading}
            onClick={onClose}>
            Hủy
          </AppButton>

          <AppButton
            type="primary"
            width={120}
            loading={loading}
            disabled={loading}
            onClick={handleSubmit}>
            {isEdit ? "Cập nhật" : "Tạo tổ chức"}
          </AppButton>
        </div>
      }>
      <div
        className={`org-modal-form-scroll ${
          isEdit ? "org-modal-form--edit" : "org-modal-form--create"
        }`}>
        <section className="org-form-section">
          <h4 className="org-form-section-title">Thông tin tổ chức</h4>

          <div className="org-form-field">
            <label className="org-form-label">
              Mã định danh tổ chức
              <span className="org-form-required">*</span>
            </label>

            <AppInput
              width="100%"
              placeholder="Nhập mã định danh tổ chức"
              value={form.code}
              disabled={isEdit}
              onChange={(e) => updateField("code", e.target.value)}
            />
            {renderError("code")}
          </div>

          <div className="org-form-field">
            <label className="org-form-label">
              Tên tổ chức
              <span className="org-form-required">*</span>
            </label>

            <AppInput
              width="100%"
              placeholder="Nhập tên tổ chức"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
            />
            {renderError("name")}
          </div>

          {isEdit && (
            <div className="org-form-auto-renew">
              <span className="org-form-auto-renew__label">
                Gia hạn tự động:
                {typeof initialData?.autoRenew !== "boolean" &&
                  " (Chưa xác định)"}
              </span>

              <Switch
                checked={form.autoRenew}
                disabled={
                  loading ||
                  (isEdit &&
                    (!initialData?.subscriptionId ||
                      typeof initialData?.autoRenew !== "boolean"))
                }
                onChange={(checked) => updateField("autoRenew", checked)}
              />
            </div>
          )}
        </section>

        <section className="org-form-section">
          <h4 className="org-form-section-title">Thông tin tài khoản</h4>

          <div className="org-form-grid-2">
            <div className="org-form-field">
              <label className="org-form-label">
                Họ
                <span className="org-form-required">*</span>
              </label>

              <AppInput
                width="100%"
                placeholder="Nhập họ"
                value={form.lastName}
                disabled={!canEditAccount || loading}
                onChange={(e) => updateField("lastName", e.target.value)}
              />
              {renderError("lastName")}
            </div>

            <div className="org-form-field">
              <label className="org-form-label">
                Tên
                <span className="org-form-required">*</span>
              </label>

              <AppInput
                width="100%"
                placeholder="Nhập tên"
                value={form.firstName}
                disabled={!canEditAccount || loading}
                onChange={(e) => updateField("firstName", e.target.value)}
              />
              {renderError("firstName")}
            </div>
          </div>

          <div className="org-form-grid-2">
            <div className="org-form-field">
              <label className="org-form-label">
                Số điện thoại
                <span className="org-form-required">*</span>
              </label>

              <AppInput
                width="100%"
                placeholder="Nhập số điện thoại"
                value={form.phone}
                disabled={!canEditAccount || loading}
                onChange={(e) => updateField("phone", e.target.value)}
              />
              {renderError("phone")}
            </div>

            <div className="org-form-field">
              <label className="org-form-label">Ngày sinh</label>

              <AppDatePicker
                width="100%"
                placeholder="Chọn ngày sinh"
                value={parseDate(form.birthday)}
                onChange={(date) => updateField("birthday", formatDate(date))}
              />
            </div>
          </div>

          <div className="org-form-grid-2">
            <div className="org-form-field">
              <label className="org-form-label">
                Tên đăng nhập
                <span className="org-form-required">*</span>
              </label>

              <AppInput
                width="100%"
                placeholder="Nhập tên đăng nhập"
                value={form.username}
                disabled={isEdit || loading}
                onChange={(e) => updateField("username", e.target.value)}
              />
              {renderError("username")}
            </div>

            {!isEdit && (
              <div className="org-form-field">
                <label className="org-form-label">
                  Mật khẩu
                  <span className="org-form-required">*</span>
                </label>

                <AppInput
                  width="100%"
                  type="password"
                  placeholder="Nhập mật khẩu"
                  value={form.password}
                  autoComplete="new-password"
                  onChange={(e) => updateField("password", e.target.value)}
                />
                {renderError("password")}
              </div>
            )}
          </div>

          <div className="org-form-field">
            <label className="org-form-label">
              Email
              <span className="org-form-required">*</span>
            </label>

            <AppInput
              width="100%"
              type="email"
              placeholder="Nhập email"
              value={form.email}
              disabled={!canEditAccount || loading}
              onChange={(e) => updateField("email", e.target.value)}
            />
            {renderError("email")}
          </div>

          <div className="org-form-field">
            <label className="org-form-label">
              Múi giờ
              <span className="org-form-required">*</span>
            </label>
            <AppSelect
              width="100%"
              placeholder={
                loadingTimezones
                  ? "Đang tải múi giờ..."
                  : timezones.length === 0
                    ? "Không tải được múi giờ"
                    : "Chọn múi giờ"
              }
              disabled={
                loading ||
                loadingTimezones ||
                !canEditAccount ||
                timezones.length === 0 ||
                (isEdit && !initialData?.timezone)
              }
              value={form.timezone || undefined}
              onChange={(value) => updateField("timezone", String(value ?? ""))}
              options={timezones.map((item) => ({
                label: item.displayName,
                value: item.id,
              }))}
            />
            {renderError("timezone")}
          </div>
        </section>

        {!isEdit && (
          <section className="org-form-section">
            <h4 className="org-form-section-title">
              Thông tin gói cước sử dụng
            </h4>

            <div className="org-form-radio-group">
              <label className="org-form-radio-label">
                <input
                  type="radio"
                  name="organization-package"
                  className="org-form-radio"
                  checked={form.packageType === "available"}
                  onChange={() => handleChangePackageType("available")}
                />
                <span>Gói có sẵn</span>
              </label>

              <label className="org-form-radio-label">
                <input
                  type="radio"
                  name="organization-package"
                  className="org-form-radio"
                  checked={form.packageType === "other"}
                  onChange={() => handleChangePackageType("other")}
                />
                <span>Gói khác</span>
              </label>
            </div>
            {form.packageType === "available" ? (
              <div className="org-form-field">
                <label className="org-form-label">
                  Gói cước
                  <span className="org-form-required">*</span>
                </label>

                <AppSelect
                  width="100%"
                  placeholder={
                    loadingPackages ? "Đang tải gói cước..." : "Chọn gói cước"
                  }
                  disabled={loadingPackages || loading}
                  value={form.packageId || undefined}
                  onChange={(value) => handleSelectPackage(String(value ?? ""))}
                  options={packages.map((item) => ({
                    label: item.packageName,
                    value: item.id,
                  }))}
                />

                {renderError("packageId")}
              </div>
            ) : (
              <div className="org-form-field">
                <label className="org-form-label">
                  Tên gói cước
                  <span className="org-form-required">*</span>
                </label>

                <AppInput
                  width="100%"
                  placeholder="Nhập tên gói cước"
                  value={form.customPackageName}
                  onChange={(e) =>
                    updateField("customPackageName", e.target.value)
                  }
                />

                {renderError("customPackageName")}
              </div>
            )}

            <div className="org-form-grid-2">
              <div className="org-form-field">
                <label className="org-form-label">
                  Dung lượng
                  <span className="org-form-required">*</span>
                </label>

                <AppInput
                  width="100%"
                  placeholder="Nhập số GB"
                  value={
                    form.packageType === "available" && form.capacity
                      ? `${form.capacity} GB`
                      : form.capacity
                  }
                  disabled={form.packageType === "available" || loading}
                  onChange={(e) => updateField("capacity", e.target.value)}
                />
                {renderError("capacity")}
              </div>

              <div className="org-form-field">
                <label className="org-form-label">
                  Thời hạn
                  <span className="org-form-required">*</span>
                </label>

                <AppSelect
                  width="100%"
                  placeholder="Chọn thời hạn"
                  disabled={form.packageType === "available" || loading}
                  value={form.duration || undefined}
                  onChange={(value) =>
                    updateField("duration", String(value ?? ""))
                  }
                  options={Array.from({ length: 120 }, (_, index) => ({
                    label: `${index + 1} tháng`,
                    value: String(index + 1),
                  }))}
                />
                {renderError("duration")}
              </div>
            </div>

            <div className="org-form-grid-2">
              <div className="org-form-field">
                <label className="org-form-label">
                  Thời gian gia hạn
                  <span className="org-form-required">*</span>
                </label>

                <AppDatePicker
                  width="100%"
                  placeholder="12/12/2023"
                  value={parseDate(form.effectiveDate)}
                  onChange={(date) =>
                    updateField("effectiveDate", formatDate(date))
                  }
                />
                {renderError("effectiveDate")}
              </div>

              <div className="org-form-field">
                <label className="org-form-label">Thời gian hết hạn</label>

                <AppInput
                  width="100%"
                  value={form.expiryDate}
                  disabled
                  placeholder="12/12/2023"
                />
              </div>
            </div>

            <div className="org-form-grid-2">
              <div className="org-form-field">
                <label className="org-form-label">
                  Giá tiền
                  <span className="org-form-required">*</span>
                </label>

                <div className="org-form-price-input">
                  <AppInput
                    width="100%"
                    placeholder="Nhập số tiền"
                    value={
                      form.packageType === "available" && form.price
                        ? Number(form.price).toLocaleString("vi-VN")
                        : form.price
                    }
                    disabled={form.packageType === "available" || loading}
                    onChange={(e) => updateField("price", e.target.value)}
                  />
                  <span className="org-form-currency">VND</span>
                </div>

                {renderError("price")}
              </div>
            </div>
          </section>
        )}

        <p className="org-form-required-note">
          <span>*</span> là những trường thông tin bắt buộc
        </p>
      </div>
    </AppModal>
  );
};

export default OrganizationForm;
