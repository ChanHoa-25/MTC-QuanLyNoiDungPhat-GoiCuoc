import React, { useEffect, useRef, useState } from "react";
import { Checkbox, message } from "antd";
import dayjs, { Dayjs } from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { X } from "lucide-react";

import AppModal from "../../../../../components/common/AppModal";
import AppButton from "../../../../../components/common/AppButton";
import AppInput from "../../../../../components/common/AppInput";
import AppTextarea from "../../../../../components/common/AppTextArea";
import AppSelect from "../../../../../components/common/AppSelect";
import AppDatePicker from "../../../../../components/common/AppDatePicker";

import organizationApi from "../../../../../api/organizationApi";

import type { OrganizationItem } from "../../../../../api/organizationApi";

import type {
  NotificationFormValues,
  NotificationItem,
} from "../../types/notification.types";

import "./NotificationForm.css";

dayjs.extend(customParseFormat);

interface Props {
  open: boolean;
  mode: "create" | "edit" | "detail";
  initialData?: NotificationItem | null;
  onClose: () => void;
  onSubmit: (data: NotificationFormValues) => void | Promise<void>;
  loading?: boolean;
}

interface NotificationFormErrors {
  title?: string;
  content?: string;
  receivers?: string;
  scheduledAt?: string;
  deliveryChannel?: string;
}

const createEmptyForm = (): NotificationFormValues => ({
  title: "",
  content: "",
  receivers: [],
  time: "",
  date: "",
  sysNotif: true,
  emailNotif: false,
});

const normalizeForm = (
  values: NotificationFormValues,
): NotificationFormValues => ({
  ...values,
  title: values.title.trim(),
  content: values.content.trim(),
  receivers: Array.from(
    new Set(
      values.receivers.map((receiver) => receiver.trim()).filter(Boolean),
    ),
  ),
});

const validateForm = (
  values: NotificationFormValues,
  organizations: OrganizationItem[],
): NotificationFormErrors => {
  const errors: NotificationFormErrors = {};
  const normalized = normalizeForm(values);

  // Kiểm tra tiêu đề
  if (!normalized.title) {
    errors.title = "Vui lòng nhập tiêu đề thông báo";
  } else if (normalized.title.length > 255) {
    errors.title = "Tiêu đề không được vượt quá 255 ký tự";
  }

  // Kiểm tra nội dung
  if (!normalized.content) {
    errors.content = "Vui lòng nhập nội dung thông báo";
  } else if (normalized.content.length > 510) {
    errors.content = "Nội dung không được vượt quá 510 ký tự";
  }

  // Kiểm tra tổ chức nhận
  if (normalized.receivers.length === 0) {
    errors.receivers = "Vui lòng chọn ít nhất một tổ chức nhận";
  } else if (
    normalized.receivers.some(
      (id) => !organizations.some((org) => org.id === id),
    )
  ) {
    errors.receivers = "Danh sách tổ chức nhận không hợp lệ";
  }

  // Kiểm tra thời gian gửi
  if (
    (normalized.date && !normalized.time) ||
    (!normalized.date && normalized.time)
  ) {
    errors.scheduledAt = "Vui lòng chọn đầy đủ ngày và giờ gửi";
  } else if (normalized.date && normalized.time) {
    const scheduled = dayjs(
      `${normalized.date} ${normalized.time}`,
      "DD/MM/YYYY HH:mm",
      true,
    );

    if (!scheduled.isValid()) {
      errors.scheduledAt = "Ngày hoặc giờ gửi không hợp lệ";
    } else if (!scheduled.isAfter(dayjs())) {
      errors.scheduledAt = "Thời gian hẹn gửi phải lớn hơn thời gian hiện tại";
    }
  }

  // Kiểm tra kênh gửi
  if (normalized.sysNotif === normalized.emailNotif) {
    errors.deliveryChannel = "Vui lòng chọn một kênh gửi thông báo";
  }

  return errors;
};

const NotificationForm: React.FC<Props> = ({
  open,
  mode,
  initialData,
  onClose,
  onSubmit,
  loading = false,
}) => {
  const isEdit = mode === "edit";
  const isDetail = mode === "detail";
  const isReadOnly = isDetail;

  const [form, setForm] = useState<NotificationFormValues>(createEmptyForm);

  const [errors, setErrors] = useState<NotificationFormErrors>({});

  const [hasSubmitted, setHasSubmitted] = useState(false);

  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);

  const [loadingOrganizations, setLoadingOrganizations] = useState(false);

  const [organizationLoadFailed, setOrganizationLoadFailed] = useState(false);

  const submittingRef = useRef(false);

  // Khởi tạo và reset biểu mẫu
  useEffect(() => {
    if (!open) return;

    setErrors({});
    setHasSubmitted(false);

    if ((isEdit || isDetail) && initialData) {
      const scheduled = initialData.scheduledAt
        ? dayjs(initialData.scheduledAt)
        : null;

      setForm({
        title: initialData.title,
        content: initialData.content,

        receivers: [...(initialData.organizationIds ?? [])],

        date:
          scheduled && scheduled.isValid()
            ? scheduled.format("DD/MM/YYYY")
            : "",

        time: scheduled && scheduled.isValid() ? scheduled.format("HH:mm") : "",

        sysNotif: initialData.deliveryChannel === "InApp",
        emailNotif: initialData.deliveryChannel === "Email",
      });
    } else {
      setForm(createEmptyForm());
    }
  }, [open, isEdit, isDetail, initialData]);

  // Lấy danh sách tổ chức từ API
  useEffect(() => {
    if (!open) return;

    let active = true;

    const fetchOrganizations = async () => {
      setLoadingOrganizations(true);
      setOrganizationLoadFailed(false);
      setOrganizations([]);

      try {
        const response = await organizationApi.getAll();

        if (!response.success || !Array.isArray(response.data)) {
          throw new Error("Dữ liệu tổ chức không hợp lệ");
        }

        if (active) {
          setOrganizations(response.data);
        }
      } catch (error) {
        if (active) {
          console.error("Lỗi tải danh sách tổ chức:", error);

          setOrganizationLoadFailed(true);

          message.error("Không thể tải danh sách tổ chức nhận thông báo");
        }
      } finally {
        if (active) {
          setLoadingOrganizations(false);
        }
      }
    };

    void fetchOrganizations();

    return () => {
      active = false;
    };
  }, [open]);

  // Tự kiểm tra lại khi người dùng sửa dữ liệu
  useEffect(() => {
    if (
      !open ||
      !hasSubmitted ||
      loadingOrganizations ||
      organizationLoadFailed
    ) {
      return;
    }

    setErrors(validateForm(form, organizations));
  }, [
    open,
    form,
    organizations,
    hasSubmitted,
    loadingOrganizations,
    organizationLoadFailed,
  ]);

  // Cập nhật dữ liệu biểu mẫu
  const updateForm = (patch: Partial<NotificationFormValues>) => {
    if (isReadOnly || loading || submittingRef.current) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      ...patch,
    }));
  };
  // Lấy tên tổ chức từ ID
  const getOrganizationName = (id: string): string => {
    return (
      organizations.find((org) => org.id === id)?.organizationName ??
      "Không xác định"
    );
  };

  // Bỏ tổ chức đã chọn
  const handleRemoveTag = (id: string) => {
    updateForm({
      receivers: form.receivers.filter((receiverId) => receiverId !== id),
    });
  };

  // Thêm tổ chức nhận
  const handleAddReceiver = (id: string) => {
    if (
      !id ||
      form.receivers.includes(id) ||
      !organizations.some((org) => org.id === id)
    ) {
      return;
    }

    updateForm({
      receivers: [...form.receivers, id],
    });
  };

  const selectedDate: Dayjs | null = form.date
    ? dayjs(form.date, "DD/MM/YYYY", true)
    : null;

  const handleDateChange = (date: Dayjs | null) => {
    updateForm({
      date: date ? date.format("DD/MM/YYYY") : "",
    });
  };

  // Đóng biểu mẫu
  const handleClose = () => {
    if (loading || submittingRef.current) return;

    setErrors({});
    setHasSubmitted(false);

    onClose();
  };

  // Xử lý lưu thông báo
  const handleSubmit = async () => {
    if (
      isReadOnly ||
      loading ||
      submittingRef.current ||
      loadingOrganizations
    ) {
      return;
    }

    if (organizationLoadFailed) {
      message.error(
        "Chưa tải được danh sách tổ chức. Vui lòng mở lại biểu mẫu.",
      );
      return;
    }

    const finalPayload = normalizeForm(form);

    const validationErrors = validateForm(finalPayload, organizations);

    setHasSubmitted(true);
    setErrors(validationErrors);

    // Không gọi API nếu biểu mẫu còn lỗi
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    submittingRef.current = true;

    try {
      await onSubmit(finalPayload);
    } finally {
      submittingRef.current = false;
    }
  };

  // Class hiển thị trạng thái lỗi
  const getFieldClassName = (error?: string) => {
    return `notif-form-field${error ? " notif-form-field--error" : ""}`;
  };

  // Hiển thị nội dung lỗi
  const renderError = (error?: string) => {
    if (!error) return null;

    return (
      <span className="notif-form-error-message" role="alert">
        {error}
      </span>
    );
  };

  return (
    <AppModal
      open={open}
      title={
        isDetail
          ? "Chi tiết thông báo"
          : isEdit
            ? "Chỉnh sửa thông báo"
            : "Thêm thông báo"
      }
      width={540}
      onCancel={handleClose}
      footer={
        <div className="notif-form-footer">
          <AppButton
            variant="outline"
            width={120}
            onClick={handleClose}
            disabled={loading}>
            {isDetail ? "Đóng" : "Hủy"}
          </AppButton>

          {!isDetail && (
            <AppButton
              variant="primary"
              width={140}
              onClick={handleSubmit}
              disabled={
                loading || loadingOrganizations || organizationLoadFailed
              }>
              {loading ? "Đang lưu..." : isEdit ? "Cập nhật" : "Tạo mới"}
            </AppButton>
          )}
        </div>
      }>
      <div
        className={`notif-modal-scroll${
          isReadOnly ? " notif-modal-scroll--readonly" : ""
        }`}>
        {/* Tiêu đề */}
        <div className={getFieldClassName(errors.title)}>
          <label className="notif-form-label">
            Tiêu đề <span className="notif-required">*</span>
          </label>

          {isReadOnly ? (
            <div className="notif-readonly-value">{form.title}</div>
          ) : (
            <AppInput
              width="100%"
              value={form.title}
              placeholder="Nhập tiêu đề"
              onChange={(event) =>
                updateForm({
                  title: event.target.value,
                })
              }
            />
          )}

          {renderError(errors.title)}
        </div>

        {/* Nội dung */}
        <div className={getFieldClassName(errors.content)}>
          <label className="notif-form-label">
            Nội dung <span className="notif-required">*</span>
          </label>

          {isReadOnly ? (
            <div className="notif-readonly-value notif-readonly-content">
              {form.content}
            </div>
          ) : (
            <AppTextarea
              width="100%"
              value={form.content}
              placeholder="Nhập nội dung thông báo"
              onChange={(event) =>
                updateForm({
                  content: event.target.value,
                })
              }
            />
          )}

          {renderError(errors.content)}
        </div>

        {/* Tổ chức nhận thông báo */}
        <div className={getFieldClassName(errors.receivers)}>
          <label className="notif-form-label">
            Tổ chức nhận thông báo <span className="notif-required">*</span>
          </label>

          <div className="notif-tag-container">
            {form.receivers.length === 0 ? (
              <span className="notif-tag-placeholder">
                Chưa chọn tổ chức nào
              </span>
            ) : (
              form.receivers.map((id) => (
                <div className="notif-tag" key={id}>
                  <span>{getOrganizationName(id)}</span>

                  {!isReadOnly && (
                    <button
                      type="button"
                      className="notif-tag-close"
                      aria-label={`Bỏ ${getOrganizationName(id)}`}
                      disabled={loading}
                      onClick={() => handleRemoveTag(id)}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {!isReadOnly && (
            <div className="notif-org-select">
              <AppSelect
                width="100%"
                placeholder={
                  loadingOrganizations
                    ? "Đang tải tổ chức..."
                    : "Chọn thêm tổ chức nhận thông báo..."
                }
                value={undefined}
                onChange={(value) => handleAddReceiver(String(value ?? ""))}
                options={organizations
                  .filter((org) => !form.receivers.includes(org.id))
                  .map((org) => ({
                    label: org.organizationName,
                    value: org.id,
                  }))}
              />
            </div>
          )}

          {renderError(errors.receivers)}
        </div>

        {/* Hẹn thời gian gửi */}
        <div className={getFieldClassName(errors.scheduledAt)}>
          <label className="notif-form-label">Hẹn thời gian gửi</label>
          {isReadOnly ? (
            <div className="notif-readonly-value">
              {form.date && form.time
                ? `${form.time} - ${form.date}`
                : "Không hẹn thời gian gửi"}
            </div>
          ) : (
            <div className="notif-time-row">
              <input
                type="time"
                className="notif-time-input"
                value={form.time}
                disabled={loading}
                onChange={(event) =>
                  updateForm({
                    time: event.target.value,
                  })
                }
              />

              <AppDatePicker
                width={180}
                value={selectedDate}
                onChange={handleDateChange}
                placeholder="DD/MM/YYYY"
              />
            </div>
          )}

          {renderError(errors.scheduledAt)}
        </div>

        {/* Kênh gửi thông báo */}
        <div className={getFieldClassName(errors.deliveryChannel)}>
          <label className="notif-form-label">
            Kênh gửi thông báo <span className="notif-required">*</span>
          </label>

          <div className="notif-checkbox-group">
            <Checkbox
              checked={form.sysNotif}
              disabled={loading || isReadOnly}
              onChange={(event) =>
                updateForm({
                  sysNotif: event.target.checked,
                  emailNotif: !event.target.checked,
                })
              }>
              Thông báo hệ thống
            </Checkbox>

            <Checkbox
              checked={form.emailNotif}
              disabled={loading || isReadOnly}
              onChange={(event) =>
                updateForm({
                  emailNotif: event.target.checked,
                  sysNotif: !event.target.checked,
                })
              }>
              Email
            </Checkbox>
          </div>

          {renderError(errors.deliveryChannel)}
        </div>

        {!isReadOnly && (
          <p className="notif-required-note">
            <span className="notif-required">*</span> là trường bắt buộc
          </p>
        )}
      </div>
    </AppModal>
  );
};

export default NotificationForm;
