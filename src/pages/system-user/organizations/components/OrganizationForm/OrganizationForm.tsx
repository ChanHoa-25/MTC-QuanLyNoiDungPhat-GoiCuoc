import React, { useEffect, useState } from "react";
import { Switch, message } from "antd";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import type { Dayjs } from "dayjs";

import AppModal from "../../../../../components/common/AppModal";
import AppButton from "../../../../../components/common/AppButton";
import AppInput from "../../../../../components/common/AppInput";
import AppSelect from "../../../../../components/common/AppSelect";
import AppDatePicker from "../../../../../components/common/AppDatePicker";
import { packageApi, type PackageDto } from "../../../../../api/packageApi";

import type { OrganizationItem } from "../../types/organization.types";

import "./OrganizationForm.css";

dayjs.extend(customParseFormat);

type PackageType = "available" | "other";

export interface OrganizationFormData {
  code: string;
  name: string;
  taxCode?: string;
  address?: string;
  lastName: string;
  firstName: string;
  phone: string;
  birthday: string;
  username: string;
  password: string;
  email: string;
  timezone: string;
  packageType: PackageType;
  packageId?: string;
  capacity: string;
  duration: string;
  durationUnit: "month" | "year";
  effectiveDate: string;
  expiryDate: string;
  price: string;
  autoRenew: boolean;
}

interface Props {
  open: boolean;
  mode: "create" | "edit";
  initialData?: OrganizationItem | null;
  onClose: () => void;
  onSubmit: (data: OrganizationFormData) => void | Promise<void>;
}

type FormErrors = Partial<Record<keyof OrganizationFormData, string>>;

const initialForm: OrganizationFormData = {
  code: "",
  name: "",
  taxCode: "",
  address: "",
  lastName: "",
  firstName: "",
  phone: "",
  birthday: "",
  username: "",
  password: "",
  email: "",
  timezone: "Hà Nội (GMT+07:00)",
  packageType: "available",
  packageId: undefined,
  capacity: "",
  duration: "",
  durationUnit: "month",
  effectiveDate: "",
  expiryDate: "",
  price: "",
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
  initialData,
  onClose,
  onSubmit,
}) => {
  const isEdit = mode === "edit";

  const [form, setForm] = useState<OrganizationFormData>({
    ...initialForm,
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [packages, setPackages] = useState<PackageDto[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);

  useEffect(() => {
    if (!open) return;

    setErrors({});

    if (isEdit && initialData) {
      setForm({
        ...initialForm,
        code: initialData.code || "",
        name: initialData.name || "",
        taxCode: initialData.taxCode || "",
        address: initialData.address || "",
        lastName: initialData.representativeLastName || "",
        firstName: initialData.representativeFirstName || "",
        phone: initialData.phone || "",
        birthday: initialData.birthday || "",
        username: initialData.username || "",
        email: initialData.email || "",
        timezone: initialData.timezone || "Hà Nội (GMT+07:00)",
        effectiveDate: initialData.effectiveDate || dayjs().format("DD/MM/YYYY"),
        expiryDate:
          initialData.expiryDate || dayjs().add(1, "month").format("DD/MM/YYYY"),
      });
    } else {
      setForm({
        ...initialForm,
        effectiveDate: dayjs().format("DD/MM/YYYY"),
        expiryDate: "",
      });

      let active = true;
      const loadPackages = async () => {
        try {
          setLoadingPackages(true);
          const res = await packageApi.getAll();
          if (active && res.success && Array.isArray(res.data)) {
            setPackages(res.data.filter((p) => !p.isCustom && p.isActive));
          }
        } catch {
          // Bỏ qua nếu chưa lấy được gói cước
        } finally {
          if (active) setLoadingPackages(false);
        }
      };

      void loadPackages();
      return () => {
        active = false;
      };
    }
  }, [open, isEdit, initialData]);

  const computeExpiry = (
    effectiveStr: string,
    durationStr: string,
    unit: "month" | "year",
  ): string => {
    const start = parseDate(effectiveStr);
    const num = Number(durationStr);
    if (!start || !num || num <= 0) return "";
    return formatDate(start.add(num, unit === "year" ? "year" : "month"));
  };

  const updateField = <K extends keyof OrganizationFormData>(
    field: K,
    value: OrganizationFormData[K],
  ) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (
        field === "effectiveDate" ||
        field === "duration" ||
        field === "durationUnit"
      ) {
        next.expiryDate = computeExpiry(
          next.effectiveDate,
          next.duration,
          next.durationUnit,
        );
      }
      return next;
    });

    setErrors((prev) => ({
      ...prev,
      [field]: undefined,
    }));
  };

  const handleSelectPackage = (pkgId: string | undefined) => {
    const pkg = packages.find((p) => p.id === pkgId);
    if (!pkg) {
      setForm((prev) => ({
        ...prev,
        packageId: undefined,
        capacity: "",
        duration: "",
        price: "",
        expiryDate: "",
      }));
      return;
    }

    const totalPrice = Number(pkg.pricePerMonth) * (pkg.durationMonths || 1);
    const durStr = String(pkg.durationMonths);
    setForm((prev) => ({
      ...prev,
      packageId: pkg.id,
      capacity: String(pkg.maxStorageGB),
      duration: durStr,
      durationUnit: "month",
      price: String(totalPrice),
      expiryDate: computeExpiry(prev.effectiveDate, durStr, "month"),
    }));
    setErrors((prev) => ({
      ...prev,
      packageId: undefined,
      capacity: undefined,
      duration: undefined,
      price: undefined,
    }));
  };

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!form.name.trim()) {
      nextErrors.name = "Vui lòng nhập tên tổ chức";
    }

    if (!isEdit) {
      if (!form.code.trim()) {
        nextErrors.code = "Vui lòng nhập mã định danh tổ chức";
      }
      if (!form.lastName.trim()) {
        nextErrors.lastName = "Vui lòng nhập họ";
      }
      if (!form.firstName.trim()) {
        nextErrors.firstName = "Vui lòng nhập tên";
      }
      if (!form.phone.trim()) {
        nextErrors.phone = "Vui lòng nhập số điện thoại";
      }

      const uname = form.username.trim();
      if (!uname) {
        nextErrors.username = "Vui lòng nhập tên đăng nhập";
      } else if (uname.length < 3 || !/^[a-zA-Z0-9_.]+$/.test(uname)) {
        nextErrors.username =
          "Tên đăng nhập từ 3 ký tự, chỉ gồm chữ, số, _ hoặc .";
      }

      const pwd = form.password;
      if (!pwd) {
        nextErrors.password = "Vui lòng nhập mật khẩu";
      } else if (pwd.length < 8) {
        nextErrors.password = "Mật khẩu tối thiểu 8 ký tự";
      } else if (
        !/[A-Z]/.test(pwd) ||
        !/[a-z]/.test(pwd) ||
        !/[0-9]/.test(pwd) ||
        !/[!@#$%^&*(),.?":{}|<>\-_=+]/.test(pwd)
      ) {
        nextErrors.password =
          "Mật khẩu cần có chữ hoa, chữ thường, số và ký tự đặc biệt";
      }

      if (!form.email.trim()) {
        nextErrors.email = "Vui lòng nhập email";
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        nextErrors.email = "Email không hợp lệ";
      }
    } else if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      nextErrors.email = "Email không hợp lệ";
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validateForm()) {
      message.warning("Vui lòng điền đầy đủ các thông tin bắt buộc!");
      return;
    }

    const payload: OrganizationFormData = {
      ...form,
      code: isEdit && initialData ? initialData.code : form.code.trim(),
      name: form.name.trim(),
      taxCode: form.taxCode?.trim() || "",
      address: form.address?.trim() || "",
      lastName: form.lastName.trim(),
      firstName: form.firstName.trim(),
      phone: form.phone.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
    };

    onSubmit(payload);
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
          <AppButton variant="outline" width={120} onClick={onClose}>
            Hủy
          </AppButton>

          <AppButton type="primary" width={120} onClick={handleSubmit}>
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

          <div className="org-form-field">
            <label className="org-form-label">Mã số thuế</label>

            <AppInput
              width="100%"
              placeholder="Nhập mã số thuế"
              value={form.taxCode}
              onChange={(e) => updateField("taxCode", e.target.value)}
            />
          </div>

          <div className="org-form-field">
            <label className="org-form-label">Địa chỉ</label>

            <AppInput
              width="100%"
              placeholder="Nhập địa chỉ tổ chức"
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
            />
          </div>

          {isEdit && (
            <div className="org-form-auto-renew">
              <span className="org-form-auto-renew__label">
                Gia hạn tự động:
              </span>

              <Switch
                className="org-form-auto-renew__switch"
                checked={form.autoRenew}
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
                onChange={(e) => updateField("phone", e.target.value)}
              />
              {renderError("phone")}
            </div>

            <div className="org-form-field">
              <label className="org-form-label">Ngày sinh</label>

              <AppDatePicker
                width="100%"
                placeholder="02/02/1998"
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
              value={form.timezone}
              onChange={(value) => updateField("timezone", String(value ?? ""))}
              options={[
                {
                  label: "Hà Nội (GMT+07:00)",
                  value: "Hà Nội (GMT+07:00)",
                },
              ]}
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
                  onChange={() => {
                    updateField("packageType", "available");
                    handleSelectPackage(undefined);
                  }}
                />
                <span>Gói có sẵn</span>
              </label>

              <label className="org-form-radio-label">
                <input
                  type="radio"
                  name="organization-package"
                  className="org-form-radio"
                  checked={form.packageType === "other"}
                  onChange={() => {
                    setForm((prev) => ({
                      ...prev,
                      packageType: "other",
                      packageId: undefined,
                      capacity: "",
                      duration: "",
                      price: "",
                      expiryDate: "",
                    }));
                  }}
                />
                <span>Gói khác</span>
              </label>
            </div>

            {form.packageType === "available" ? (
              <>
                <div className="org-form-field">
                  <label className="org-form-label">Gói cước</label>

                  <AppSelect
                    width="100%"
                    placeholder={
                      loadingPackages ? "Đang tải gói cước..." : "Chọn gói cước"
                    }
                    loading={loadingPackages}
                    value={form.packageId}
                    onChange={(value) =>
                      handleSelectPackage(
                        value ? String(value) : undefined,
                      )
                    }
                    options={packages.map((pkg) => ({
                      label: `${pkg.packageName} (${pkg.maxStorageGB}GB - ${pkg.durationMonths} tháng)`,
                      value: pkg.id,
                    }))}
                  />
                  {renderError("packageId")}
                </div>

                <div className="org-form-grid-2">
                  <div className="org-form-field">
                    <label className="org-form-label">Dung lượng</label>

                    <AppInput
                      width="100%"
                      placeholder="Dung lượng (GB)"
                      value={form.capacity ? `${form.capacity} GB` : ""}
                      disabled
                    />
                  </div>

                  <div className="org-form-field">
                    <label className="org-form-label">Thời hạn</label>

                    <AppInput
                      width="100%"
                      placeholder="Thời hạn"
                      value={form.duration ? `${form.duration} Tháng` : ""}
                      disabled
                    />
                  </div>
                </div>
              </>
            ) : (
              <div className="org-form-grid-2">
                <div className="org-form-field">
                  <label className="org-form-label">Dung lượng</label>

                  <AppInput
                    width="100%"
                    placeholder="Nhập số GB"
                    value={form.capacity}
                    onChange={(e) =>
                      updateField(
                        "capacity",
                        e.target.value.replace(/[^\d]/g, ""),
                      )
                    }
                  />
                  {renderError("capacity")}
                </div>

                <div className="org-form-field">
                  <label className="org-form-label">Thời hạn</label>

                  <div className="org-form-grid-2">
                    <AppSelect
                      width="100%"
                      value={form.durationUnit}
                      onChange={(value) =>
                        updateField(
                          "durationUnit",
                          (value as "month" | "year") || "month",
                        )
                      }
                      options={[
                        { label: "Tháng", value: "month" },
                        { label: "Năm", value: "year" },
                      ]}
                    />

                    <AppInput
                      width="100%"
                      placeholder="Số lượng"
                      value={form.duration}
                      onChange={(e) =>
                        updateField(
                          "duration",
                          e.target.value.replace(/[^\d]/g, ""),
                        )
                      }
                    />
                  </div>
                  {renderError("duration")}
                </div>
              </div>
            )}

            <div className="org-form-grid-2">
              <div className="org-form-field">
                <label className="org-form-label">Thời gian gia hạn</label>

                <AppDatePicker
                  width="100%"
                  placeholder="DD/MM/YYYY"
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
                  placeholder="DD/MM/YYYY"
                />
              </div>
            </div>

            <div className="org-form-grid-2">
              <div className="org-form-field">
                <label className="org-form-label">Giá tiền</label>

                <div className="org-form-price-input">
                  <AppInput
                    width="100%"
                    placeholder="Nhập số tiền"
                    disabled={form.packageType === "available"}
                    value={
                      form.price
                        ? new Intl.NumberFormat("vi-VN").format(
                            Number(form.price.replace(/[^\d]/g, "")) || 0,
                          )
                        : ""
                    }
                    onChange={(e) =>
                      updateField(
                        "price",
                        e.target.value.replace(/[^\d]/g, ""),
                      )
                    }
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
