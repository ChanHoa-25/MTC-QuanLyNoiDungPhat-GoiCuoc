import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Form, Switch, Spin, message } from "antd";
import { Camera, LogOut, SquarePen } from "lucide-react";

import AppHeader from "../../layouts/components/AppHeader";
import AppButton from "../../components/common/AppButton/AppButton";
import AppActionPanel from "../../components/common/AppActionPanel";
import AppInput from "../../components/common/AppInput";
import AppSelect from "../../components/common/AppSelect";

import { systemSettingApi } from "../../api/systemSettingApi";
import { subscriptionApi } from "../../api/subscriptionApi";

import type { CurrentSubscription } from "../../api/subscriptionApi";

import { ROUTES } from "../../constants/route.constants";
import { useAuth } from "../../contexts/AuthContext";

import Logo from "../../assets/images/Logo.png";
import avatarImage from "../../assets/images/avatar.png";

import "./ProfilePage.css";

interface ProfileFormData {
  lastName: string;
  firstName: string;
  birthday: string;
  phone: string;
  email: string;
  role: string;
  timezone: string;
}

interface TimezoneOption {
  label: string;
  value: string;
}

function ProfilePage() {
  const navigate = useNavigate();

  const { user, isSystemUser } = useAuth();

  const [form] = Form.useForm<ProfileFormData>();
  const [messageApi, contextHolder] = message.useMessage();

  const [timezoneOptions, setTimezoneOptions] = useState<TimezoneOption[]>([]);

  const [timezoneLoading, setTimezoneLoading] = useState(true);
  const [timezoneSaving, setTimezoneSaving] = useState(false);
  const [timezoneReady, setTimezoneReady] = useState(false);

  const [currentSubscription, setCurrentSubscription] =
    useState<CurrentSubscription | null>(null);

  const [subscriptionLoading, setSubscriptionLoading] = useState(true);

  const [subscriptionError, setSubscriptionError] = useState(false);

  const savedTimezoneRef = useRef("");
  const timezoneSavingRef = useRef(false);

  const userId = user?.userId;
  const organizationId = user?.organizationId;

  const isEndUser = Boolean(user && !isSystemUser);

  const fullName = user?.fullName || user?.username || "";

  // Đồng bộ thông tin tài khoản từ AuthContext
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
      birthday: "",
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

    if (!userId) {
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

        console.error("Không thể tải cấu hình múi giờ:", error);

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
  }, [userId, form, messageApi]);

  // Lấy gói cước hiện tại của End User
  useEffect(() => {
    let active = true;

    setCurrentSubscription(null);
    setSubscriptionError(false);

    if (!isEndUser || !organizationId) {
      setSubscriptionLoading(false);
      return;
    }

    setSubscriptionLoading(true);

    const fetchSubscription = async () => {
      try {
        const result =
          await subscriptionApi.getCurrentSubscription(organizationId);

        if (!active) return;

        setCurrentSubscription(result);
      } catch (error) {
        if (!active) return;

        console.error("Không thể tải thông tin gói cước:", error);

        setSubscriptionError(true);
      } finally {
        if (active) {
          setSubscriptionLoading(false);
        }
      }
    };

    void fetchSubscription();

    return () => {
      active = false;
    };
  }, [isEndUser, organizationId]);

  // Cập nhật múi giờ
  const handleTimezoneChange = async (newTimezone: string) => {
    const previousTimezone = savedTimezoneRef.current;

    if (!userId || !timezoneReady || timezoneSavingRef.current) {
      form.setFieldsValue({
        timezone: previousTimezone,
      });

      return;
    }

    if (!newTimezone || newTimezone === previousTimezone) {
      return;
    }

    timezoneSavingRef.current = true;
    setTimezoneSaving(true);

    try {
      const updatedSetting =
        await systemSettingApi.updateCurrentUserPersonalSetting({
          timezone: newTimezone,
        });

      savedTimezoneRef.current = updatedSetting.timezone;

      form.setFieldsValue({
        timezone: updatedSetting.timezone,
      });

      messageApi.success("Đã cập nhật múi giờ.");
    } catch (error) {
      console.error("Không thể cập nhật múi giờ:", error);

      form.setFieldsValue({
        timezone: previousTimezone,
      });

      messageApi.error("Không thể cập nhật múi giờ.");
    } finally {
      timezoneSavingRef.current = false;
      setTimezoneSaving(false);
    }
  };

  // Quay lại trang trước
  const handleBack = () => {
    navigate(-1);
  };

  return (
    <div
      className={`profile-page ${isEndUser ? "profile-page--end-user" : ""}`}>
      {contextHolder}

      {/* Header */}
      <header className="profile-page-header">
        <AppHeader variant="profile" />
      </header>

      {/* Logo và tiêu đề */}
      <div className="profile-heading">
        <img src={Logo} alt="MTC" className="profile-logo" />

        <h1>Thông tin cơ bản</h1>
      </div>

      {/* Nội dung chính */}
      <main className="profile-content">
        <div className="profile-card">
          {/* Thông tin avatar */}
          <section className="profile-user">
            <div className="profile-avatar-wrapper">
              <Avatar src={avatarImage} className="profile-avatar" />

              <button
                type="button"
                className="profile-camera-btn"
                disabled
                title="Chưa hỗ trợ cập nhật ảnh đại diện"
                aria-label="Thay đổi ảnh đại diện">
                <Camera size={20} color="#ffffff" />
              </button>
            </div>

            <h2 className="profile-user-name">{fullName}</h2>
          </section>

          {/* Form thông tin cá nhân */}
          <section className="profile-form-section">
            <Form<ProfileFormData>
              form={form}
              layout="vertical"
              className="profile-form">
              <div className="profile-form-grid">
                <Form.Item label="Họ" name="lastName">
                  <AppInput width="100%" height={44} disabled />
                </Form.Item>

                <Form.Item label="Tên" name="firstName">
                  <AppInput width="100%" height={44} disabled />
                </Form.Item>

                <Form.Item label="Ngày sinh" name="birthday">
                  <AppInput
                    width="100%"
                    height={44}
                    placeholder="Chưa có thông tin"
                    disabled
                  />
                </Form.Item>

                <Form.Item label="Số điện thoại" name="phone">
                  <AppInput width="100%" height={44} disabled />
                </Form.Item>

                <Form.Item
                  label="Email"
                  name="email"
                  className="profile-form-full">
                  <AppInput width="100%" height={44} disabled />
                </Form.Item>

                <Form.Item label="Phân quyền" name="role">
                  <AppInput width="100%" height={44} disabled />
                </Form.Item>

                <Form.Item label="Múi giờ" name="timezone">
                  <AppSelect
                    width="100%"
                    options={timezoneOptions}
                    placeholder={
                      timezoneLoading ? "Đang tải..." : "Chọn múi giờ"
                    }
                    disabled={
                      timezoneLoading || timezoneSaving || !timezoneReady
                    }
                    onChange={(value) =>
                      void handleTimezoneChange(String(value))
                    }
                  />
                </Form.Item>
              </div>
            </Form>
          </section>

          {/* Thông tin gói cước dành cho End User */}
          {isEndUser && (
            <section className="profile-subscription-area">
              <div className="profile-subscription">
                <div className="profile-package-header">
                  <span>Gói cước hiện tại</span>

                  {currentSubscription &&
                    !subscriptionLoading &&
                    !subscriptionError && (
                      <div className="profile-package-capacity">
                        <strong>
                          {currentSubscription.storageGB !== null
                            ? `${currentSubscription.storageGB}GB`
                            : "—"}
                        </strong>

                        <span>
                          {currentSubscription.durationMonths === 1
                            ? "/Tháng"
                            : currentSubscription.durationMonths !== null
                              ? `/${currentSubscription.durationMonths} tháng`
                              : ""}
                        </span>
                      </div>
                    )}
                </div>

                <div className="profile-package-details">
                  {subscriptionLoading ? (
                    <div className="profile-package-state">
                      <Spin />
                      <span>Đang tải gói cước...</span>
                    </div>
                  ) : subscriptionError ? (
                    <div className="profile-package-state">
                      Không thể tải thông tin gói cước.
                    </div>
                  ) : !currentSubscription ? (
                    <div className="profile-package-state">
                      Chưa có gói cước hiện tại.
                    </div>
                  ) : (
                    <>
                      <div className="profile-package-row">
                        <span>Thời gian hết hạn:</span>

                        <strong>
                          {new Date(
                            currentSubscription.subscription.endDate,
                          ).toLocaleDateString("vi-VN", {
                            timeZone: "Asia/Ho_Chi_Minh",
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                          })}
                        </strong>
                      </div>

                      <div className="profile-package-row">
                        <span>Gia hạn tự động:</span>

                        <Switch
                          size="small"
                          checked={currentSubscription.subscription.autoRenew}
                          disabled
                        />
                      </div>

                      <div className="profile-package-row">
                        <span>Gia hạn ngay:</span>

                        <AppButton
                          width={80}
                          height={36}
                          className="profile-package-button"
                          onClick={() =>
                            messageApi.info(
                              "Backend chưa hỗ trợ chức năng gia hạn ngay.",
                            )
                          }>
                          Gia hạn
                        </AppButton>
                      </div>

                      <div className="profile-package-row">
                        <span>Nâng cấp gói cước:</span>

                        <AppButton
                          width={80}
                          height={36}
                          className="profile-package-button"
                          onClick={() =>
                            messageApi.info(
                              "Chưa hỗ trợ nâng cấp gói cước dành cho End User.",
                            )
                          }>
                          Nâng cấp
                        </AppButton>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <AppButton
                width={132}
                height={36}
                className="profile-history-button"
                onClick={() => navigate("/profile/renewal-history")}>
                Lịch sử gia hạn
              </AppButton>
            </section>
          )}
        </div>
      </main>

      {/* Các icon thao tác */}
      <AppActionPanel
        className="profile-action-panel"
        actions={[
          ...(isEndUser
            ? [
                {
                  key: "edit",
                  icon: <SquarePen size={24} />,
                  tooltip: "Chỉnh sửa thông tin",
                  onClick: () => navigate(`${ROUTES.PROFILE}/edit`),
                },
              ]
            : []),
          {
            key: "back",
            icon: <LogOut size={24} />,
            tooltip: "Quay lại",
            onClick: handleBack,
          },
        ]}
      />

      {/* Footer */}
      <footer className="profile-footer">
        Powered by <em>AltaSoftware</em>
      </footer>
    </div>
  );
}

export default ProfilePage;
