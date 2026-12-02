import { useEffect, useRef, useState } from "react";
import { Avatar, DatePicker, Form, message } from "antd";
import { useNavigate } from "react-router-dom";
import { Camera } from "lucide-react";

import AppHeader from "../../layouts/components/AppHeader";
import AppButton from "../../components/common/AppButton/AppButton";
import AppIconButton from "../../components/common/AppIconButton";
import AppInput from "../../components/common/AppInput";
import AppSelect from "../../components/common/AppSelect";

import { authApi } from "../../api/authApi";
import { systemSettingApi } from "../../api/systemSettingApi";
import { useAuth } from "../../contexts/AuthContext";
import { ROUTES } from "../../constants/route.constants";

import Logo from "../../assets/images/Logo.png";
import avatarImage from "../../assets/images/avatar.png";

import "./EditProfile.css";

interface EditProfileFormData {
  lastName: string;
  firstName: string;
  phone: string;
  email: string;
  role: string;
  timezone: string;
}

interface TimezoneOption {
  label: string;
  value: string;
}

function EditProfile() {
  const navigate = useNavigate();

  const { user, isSystemUser, refreshUser } = useAuth();

  const [form] = Form.useForm<EditProfileFormData>();
  const [messageApi, contextHolder] = message.useMessage();

  const [timezoneOptions, setTimezoneOptions] = useState<TimezoneOption[]>([]);

  const [timezoneLoading, setTimezoneLoading] = useState(true);
  const [timezoneReady, setTimezoneReady] = useState(false);
  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);
  const savedTimezoneRef = useRef("");

  const userId = user?.userId;

  const fullName = user?.fullName || user?.username || "";

  // Không cho System User truy cập trang chỉnh sửa này
  useEffect(() => {
    if (user && isSystemUser) {
      navigate(ROUTES.PROFILE, {
        replace: true,
      });
    }
  }, [user, isSystemUser, navigate]);

  // Lấy thông tin tài khoản hiện tại
  useEffect(() => {
    if (!user) {
      form.resetFields();
      return;
    }

    const parts = (user.fullName || "").trim().split(/\s+/).filter(Boolean);

    const firstName = parts.length > 0 ? parts[parts.length - 1] : "";

    const lastName = parts.slice(0, -1).join(" ");

    form.setFieldsValue({
      lastName,
      firstName,
      phone: user.phoneNumber || "",
      email: user.email || "",
      role: user.role || "",
    });
  }, [user, form]);

  // Lấy danh sách múi giờ và cấu hình cá nhân
  useEffect(() => {
    let active = true;

    setTimezoneLoading(true);
    setTimezoneReady(false);
    setTimezoneOptions([]);

    savedTimezoneRef.current = "";

    form.setFieldsValue({
      timezone: "",
    });

    if (!userId || isSystemUser) {
      setTimezoneLoading(false);
      return;
    }

    const fetchTimezone = async () => {
      try {
        const [timezones, personalSetting] = await Promise.all([
          systemSettingApi.getTimezones(),
          systemSettingApi.getCurrentUserPersonalSetting(),
        ]);

        if (!active) return;

        const options = timezones.map((item) => ({
          label: item.displayName,
          value: item.id,
        }));

        const currentTimezone = personalSetting.timezone || "";

        if (
          currentTimezone &&
          !options.some((item) => item.value === currentTimezone)
        ) {
          options.push({
            label: currentTimezone,
            value: currentTimezone,
          });
        }

        setTimezoneOptions(options);

        savedTimezoneRef.current = currentTimezone;

        form.setFieldsValue({
          timezone: currentTimezone,
        });

        setTimezoneReady(true);
      } catch (error) {
        if (!active) return;

        console.error("Không thể tải thông tin múi giờ:", error);

        messageApi.error("Không thể tải thông tin múi giờ.");
      } finally {
        if (active) {
          setTimezoneLoading(false);
        }
      }
    };

    void fetchTimezone();

    return () => {
      active = false;
    };
  }, [userId, isSystemUser, form, messageApi]);

  // Hủy chỉnh sửa
  const handleCancel = () => {
    if (savingRef.current) return;

    navigate(ROUTES.PROFILE, {
      replace: true,
    });
  };

  // Lưu thông tin cá nhân
  const handleSave = async (values: EditProfileFormData) => {
    if (
      !userId ||
      !user ||
      isSystemUser ||
      !timezoneReady ||
      savingRef.current
    ) {
      return;
    }

    const updatedFullName = [values.lastName.trim(), values.firstName.trim()]
      .filter(Boolean)
      .join(" ");

    const updatedPhone = (values.phone || "").trim();
    const updatedEmail = values.email.trim();

    const profileChanged =
      updatedFullName !== (user.fullName || "") ||
      updatedPhone !== (user.phoneNumber || "") ||
      updatedEmail !== (user.email || "");

    const timezoneChanged = values.timezone !== savedTimezoneRef.current;

    if (!profileChanged && !timezoneChanged) {
      messageApi.info("Thông tin chưa có thay đổi.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    let profileSaved = false;

    try {
      if (profileChanged) {
        await authApi.updateProfile({
          fullName: updatedFullName,
          phoneNumber: updatedPhone,
          email: updatedEmail,
        });

        profileSaved = true;
      }

      if (timezoneChanged) {
        const updatedSetting =
          await systemSettingApi.updateCurrentUserPersonalSetting({
            timezone: values.timezone,
          });

        savedTimezoneRef.current = updatedSetting.timezone;

        form.setFieldsValue({
          timezone: updatedSetting.timezone,
        });
      }

      refreshUser();

      messageApi.success("Cập nhật thông tin thành công.");

      navigate(ROUTES.PROFILE, {
        replace: true,
      });
    } catch (error) {
      console.error("Không thể cập nhật thông tin:", error);

      if (profileSaved) {
        refreshUser();

        messageApi.warning(
          "Thông tin cá nhân đã được cập nhật nhưng chưa lưu được múi giờ. Vui lòng thử lại.",
        );
      } else {
        messageApi.error("Không thể cập nhật thông tin. Vui lòng thử lại.");
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!user || isSystemUser) {
    return null;
  }

  return (
    <div className="edit-profile-page">
      {contextHolder}

      {/* Header */}
      <header className="edit-profile-header">
        <AppHeader variant="profile" />
      </header>

      {/* Logo và tiêu đề */}
      <div className="edit-profile-heading">
        <img src={Logo} alt="MTC" className="edit-profile-logo" />

        <h1>Thông tin cơ bản</h1>
      </div>

      {/* Nội dung chính */}
      <main className="edit-profile-content">
        <div className="edit-profile-card">
          {/* Thông tin avatar */}
          <section className="edit-profile-user">
            <div className="edit-profile-avatar-wrapper">
              <Avatar src={avatarImage} className="edit-profile-avatar" />

              <div className="edit-profile-camera-position">
                <AppIconButton
                  icon={<Camera size={30} />}
                  tooltip="Chưa hỗ trợ cập nhật ảnh đại diện"
                  size={45}
                  iconSize={30}
                  className="edit-profile-camera-button"
                  disabled
                />
              </div>
            </div>

            <h2>{fullName}</h2>
          </section>

          {/* Form chỉnh sửa thông tin */}
          <Form<EditProfileFormData>
            form={form}
            layout="vertical"
            onFinish={handleSave}
            className="edit-profile-form">
            <div className="edit-profile-form-grid">
              <Form.Item
                label="Họ"
                name="lastName"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: "Vui lòng nhập họ",
                  },
                ]}>
                <AppInput
                  width="100%"
                  height={48}
                  placeholder="Nhập họ"
                  disabled={saving}
                />
              </Form.Item>

              <Form.Item
                label="Tên"
                name="firstName"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: "Vui lòng nhập tên",
                  },
                ]}>
                <AppInput
                  width="100%"
                  height={48}
                  placeholder="Nhập tên"
                  disabled={saving}
                />
              </Form.Item>

              <Form.Item label="Ngày sinh">
                <DatePicker
                  format="DD/MM/YYYY"
                  placeholder="Chưa có thông tin"
                  className="edit-profile-date-picker"
                  disabled
                />
              </Form.Item>

              <Form.Item label="Số điện thoại" name="phone">
                <AppInput
                  width="100%"
                  height={48}
                  placeholder="Nhập số điện thoại"
                  disabled={saving}
                />
              </Form.Item>

              <Form.Item
                label="Email"
                name="email"
                className="edit-profile-form-full"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: "Vui lòng nhập email",
                  },
                  {
                    type: "email",
                    message: "Email không hợp lệ",
                  },
                ]}>
                <AppInput
                  width="100%"
                  height={48}
                  placeholder="Nhập email"
                  disabled={saving}
                />
              </Form.Item>

              <Form.Item label="Phân quyền" name="role">
                <AppInput width="100%" height={48} readOnly disabled />
              </Form.Item>

              <Form.Item
                label="Múi giờ"
                name="timezone"
                rules={[
                  {
                    required: true,
                    message: "Vui lòng chọn múi giờ",
                  },
                ]}>
                <AppSelect
                  width="100%"
                  options={timezoneOptions}
                  placeholder={timezoneLoading ? "Đang tải..." : "Chọn múi giờ"}
                  disabled={timezoneLoading || !timezoneReady || saving}
                />
              </Form.Item>
            </div>
          </Form>
        </div>

        {/* Nút thao tác */}
        <div className="edit-profile-actions">
          <AppButton
            variant="outline"
            width={158}
            height={44}
            onClick={handleCancel}
            disabled={saving}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={166}
            height={44}
            onClick={() => form.submit()}
            disabled={saving || timezoneLoading || !timezoneReady}>
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </AppButton>
        </div>
      </main>

      <footer className="edit-profile-footer">Powered by AltaSoftware</footer>
    </div>
  );
}

export default EditProfile;
