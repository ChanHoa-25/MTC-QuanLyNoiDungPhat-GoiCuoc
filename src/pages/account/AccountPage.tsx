import { useEffect, useRef, useState } from "react";
import { Avatar, Form, message, Spin } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import { SquarePen } from "lucide-react";
import axios from "axios";

import avatarImage from "../../assets/images/avatar.png";
import { authApi } from "../../api/authApi";
import type { AuthUser, UpdateProfileRequest } from "../../api/authApi";
import { useAuth } from "../../contexts/AuthContext";

import AppButton from "../../components/common/AppButton/AppButton";
import AppInput from "../../components/common/AppInput";
import AppForm from "../../components/common/AppForm";
import AppActionPanel from "../../components/common/AppActionPanel/AppActionPanel";

import AccountSidebar from "./components/AccountSidebar";
import type { AccountTab } from "./components/AccountSidebar";
import AccountSecurity from "./components/AccountSecurity";
import ChangePasswordModal from "./components/ChangePasswordModal";

import "./AccountPage.css";

interface AccountData {
  fullName: string;
  username: string;
  identityNumber: string;
  phoneNumber: string;
  email: string;
  role: string;
}

interface AccountLocationState {
  activeTab?: AccountTab;
}

const emptyAccount: AccountData = {
  fullName: "",
  username: "",
  identityNumber: "",
  phoneNumber: "",
  email: "",
  role: "",
};

const mapAccountData = (user: AuthUser): AccountData => ({
  fullName: user.fullName ?? "",
  username: user.username ?? "",
  identityNumber: "",
  phoneNumber: user.phoneNumber ?? "",
  email: user.email ?? "",
  role: user.role ?? "",
});

function AccountPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const { user, loading, refreshUser } = useAuth();

  const [form] = Form.useForm<AccountData>();
  const [messageApi, contextHolder] = message.useMessage();

  const locationState = location.state as AccountLocationState | null;

  const [activeTab, setActiveTab] = useState<AccountTab>(
    locationState?.activeTab === "security" ? "security" : "information",
  );

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [account, setAccount] = useState<AccountData>(emptyAccount);

  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const savingRef = useRef(false);

  const loaded = Boolean(user);

  useEffect(() => {
    if (!user) {
      setAccount(emptyAccount);
      form.setFieldsValue(emptyAccount);
      setEditing(false);
      return;
    }

    const accountData = mapAccountData(user);

    setAccount(accountData);
    form.setFieldsValue(accountData);
  }, [user, form]);

  const handleChangeTab = (tab: AccountTab) => {
    if (savingRef.current) return;

    if (editing) {
      form.setFieldsValue(account);
      setEditing(false);
    }

    setActiveTab(tab);
  };

  const handleEdit = () => {
    if (!loaded || loading || saving || editing) return;

    form.setFieldsValue(account);
    setActiveTab("information");
    setEditing(true);
  };

  const handleCancelEdit = () => {
    if (savingRef.current) return;

    form.setFieldsValue(account);
    setEditing(false);
  };

  const handleSave = async (values: AccountData) => {
    if (!user || !editing || savingRef.current) return;

    const fullName = values.fullName.trim();

    if (!fullName) {
      messageApi.warning("Vui lòng nhập họ và tên.");
      return;
    }

    if (fullName === account.fullName.trim()) {
      setEditing(false);
      messageApi.info("Không có thông tin thay đổi.");
      return;
    }

    const payload: UpdateProfileRequest = {
      fullName,
      phoneNumber: user.phoneNumber ?? "",
      email: user.email ?? "",
    };

    savingRef.current = true;
    setSaving(true);

    try {
      const updatedUser = await authApi.updateProfile(payload);

      const updatedAccount = mapAccountData(updatedUser);

      setAccount(updatedAccount);
      form.setFieldsValue(updatedAccount);
      setEditing(false);

      messageApi.success("Cập nhật thông tin tài khoản thành công.");

      refreshUser();
    } catch (error) {
      const errorMessage = axios.isAxiosError(error)
        ? error.response?.data?.message ||
          "Không thể cập nhật thông tin tài khoản."
        : error instanceof Error
          ? error.message
          : "Không thể cập nhật thông tin tài khoản.";

      messageApi.error(errorMessage);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleTwoFactor = () => {
    navigate("/account/two-factor");
  };

  const handleChangePassword = () => {
    setChangePasswordOpen(true);
  };

  const handleLoginActivity = () => {
    navigate("/account/login-activity");
  };

  return (
    <div className="account-page">
      {contextHolder}

      <div className="account-page__layout">
        <AccountSidebar activeTab={activeTab} onChange={handleChangeTab} />

        <div className="account-page__main">
          {activeTab === "information" ? (
            <>
              <h2 className="account-page__section-title">
                Thông tin tài khoản
              </h2>

              {loading ? (
                <Spin size="large" />
              ) : !loaded ? (
                <div>Không thể tải thông tin tài khoản.</div>
              ) : (
                <div className="account-page__information">
                  <section className="account-page__profile">
                    <Avatar
                      src={avatarImage}
                      className="account-page__avatar"
                    />

                    <h3>{account.fullName}</h3>
                  </section>

                  <AppForm<AccountData>
                    form={form}
                    layout="vertical"
                    initialValues={emptyAccount}
                    onFinish={handleSave}
                    className="account-page__form">
                    <div className="account-page__form-grid">
                      <Form.Item
                        label="Họ và tên"
                        name="fullName"
                        rules={[
                          {
                            required: true,
                            whitespace: true,
                            message: "Vui lòng nhập họ và tên",
                          },
                        ]}>
                        <AppInput
                          width="100%"
                          height={48}
                          disabled={!editing || saving}
                        />
                      </Form.Item>

                      <Form.Item label="Tên đăng nhập" name="username">
                        <AppInput width="100%" height={48} disabled />
                      </Form.Item>

                      <Form.Item label="CMND/CCCD" name="identityNumber">
                        <AppInput
                          width="100%"
                          height={48}
                          placeholder="Chưa có thông tin"
                          disabled
                        />
                      </Form.Item>

                      <Form.Item label="Số điện thoại" name="phoneNumber">
                        <AppInput width="100%" height={48} disabled />
                      </Form.Item>

                      <Form.Item
                        label="Email"
                        name="email"
                        className="account-page__form-full">
                        <AppInput width="100%" height={48} disabled />
                      </Form.Item>

                      <Form.Item
                        label="Phân quyền"
                        name="role"
                        className="account-page__form-full">
                        <AppInput width="100%" height={48} disabled />
                      </Form.Item>
                    </div>

                    {editing && (
                      <div className="account-page__form-actions">
                        <AppButton
                          variant="outline"
                          width={158}
                          height={44}
                          disabled={saving}
                          onClick={handleCancelEdit}>
                          Hủy
                        </AppButton>

                        <AppButton
                          variant="primary"
                          width={166}
                          height={44}
                          disabled={saving}
                          onClick={() => form.submit()}>
                          {saving ? "Đang lưu..." : "Lưu thay đổi"}
                        </AppButton>
                      </div>
                    )}
                  </AppForm>
                </div>
              )}
            </>
          ) : (
            <AccountSecurity
              onChangePassword={handleChangePassword}
              onTwoFactor={handleTwoFactor}
              onLoginActivity={handleLoginActivity}
            />
          )}
        </div>

        {activeTab === "information" && (
          <AppActionPanel
            className="account-page__actions"
            actions={[
              {
                key: "edit",
                icon: <SquarePen />,
                tooltip: "Chỉnh sửa thông tin",
                onClick: handleEdit,
                disabled: !loaded || loading || saving || editing,
              },
            ]}
          />
        )}

        <ChangePasswordModal
          open={changePasswordOpen}
          onClose={() => setChangePasswordOpen(false)}
        />
      </div>
    </div>
  );
}

export default AccountPage;
