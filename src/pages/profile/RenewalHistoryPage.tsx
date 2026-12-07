import { useEffect, useState } from "react";
import type { Dayjs } from "dayjs";
import { Switch, Spin, message } from "antd";
import type { TableProps } from "antd";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";

import AppHeader from "../../layouts/components/AppHeader";
import AppButton from "../../components/common/AppButton/AppButton";
import AppSearch from "../../components/common/AppSearch";
import AppDatePicker from "../../components/common/AppDatePicker";
import AppTable from "../../components/common/AppTable/AppTable";
import AppActionPanel from "../../components/common/AppActionPanel";

import { subscriptionApi } from "../../api/subscriptionApi";
import type { CurrentSubscription } from "../../api/subscriptionApi";

import { useAuth } from "../../contexts/AuthContext";
import { ROUTES } from "../../constants/route.constants";

import Logo from "../../assets/images/Logo.png";

import "./RenewalHistoryPage.css";

interface RenewalHistory {
  id: string;
  renewer: string;
  phone: string;
  renewedAt: string;
  packageName: string;
  price: string;
  paymentMethod: string;
}

const columns: TableProps<RenewalHistory>["columns"] = [
  {
    title: "Người gia hạn",
    dataIndex: "renewer",
    key: "renewer",
    width: "18%",
  },
  {
    title: "Số điện thoại",
    dataIndex: "phone",
    key: "phone",
    width: "15%",
  },
  {
    title: "Thời gian gia hạn",
    dataIndex: "renewedAt",
    key: "renewedAt",
    width: "17%",
  },
  {
    title: "Gói cước gia hạn",
    dataIndex: "packageName",
    key: "packageName",
    width: "16%",
  },
  {
    title: "Giá gói cước",
    dataIndex: "price",
    key: "price",
    width: "16%",
  },
  {
    title: "Phương thức thanh toán",
    dataIndex: "paymentMethod",
    key: "paymentMethod",
    width: "18%",
  },
];

function RenewalHistoryPage() {
  const navigate = useNavigate();

  const { user, isSystemUser } = useAuth();

  const [messageApi, contextHolder] = message.useMessage();

  const [currentSubscription, setCurrentSubscription] =
    useState<CurrentSubscription | null>(null);

  const [loading, setLoading] = useState(true);
  const [subscriptionError, setSubscriptionError] = useState(false);

  const [searchInput, setSearchInput] = useState("");

  const [renewalDate, setRenewalDate] = useState<Dayjs | null>(null);

  const organizationId = user?.organizationId;

  useEffect(() => {
    if (user && isSystemUser) {
      navigate(ROUTES.PROFILE, {
        replace: true,
      });
    }
  }, [user, isSystemUser, navigate]);

  useEffect(() => {
    let active = true;

    setCurrentSubscription(null);
    setSubscriptionError(false);

    if (!organizationId || isSystemUser) {
      setLoading(false);
      return;
    }

    setLoading(true);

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

        messageApi.error("Không thể tải thông tin gói cước.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchSubscription();

    return () => {
      active = false;
    };
  }, [organizationId, isSystemUser, messageApi]);

  const handleRenew = () => {
    messageApi.info("Backend chưa hỗ trợ chức năng gia hạn ngay.");
  };

  const handleUpgrade = () => {
    messageApi.info("Chưa hỗ trợ nâng cấp gói cước dành cho End User.");
  };

  const handleSearch = () => {
    messageApi.info("Backend chưa hỗ trợ dữ liệu lịch sử gia hạn.");
  };

  const handleBack = () => {
    navigate(ROUTES.PROFILE, {
      replace: true,
    });
  };

  if (!user || isSystemUser) {
    return null;
  }

  return (
    <div className="renewal-history-page">
      {contextHolder}

      <header className="renewal-history-header">
        <AppHeader variant="profile" />
      </header>

      <div className="renewal-history-logo">
        <img src={Logo} alt="MTC" />
      </div>

      <main className="renewal-history-content">
        <section className="renewal-package-card">
          <h2>Thông tin gói cước</h2>

          {loading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: 32,
              }}>
              <Spin />
            </div>
          ) : subscriptionError ? (
            <div>Không thể tải thông tin gói cước.</div>
          ) : !currentSubscription ? (
            <div>Chưa có gói cước hiện tại.</div>
          ) : (
            <>
              <div className="renewal-package-description">
                Gói cước trong tháng:
              </div>

              <div className="renewal-package-capacity">
                <strong>
                  {currentSubscription.storageGB !== null
                    ? `${currentSubscription.storageGB}GB`
                    : "—"}
                </strong>

                <span>
                  {currentSubscription.durationMonths === 1
                    ? "/Tháng"
                    : currentSubscription.durationMonths === 0
                      ? "/Không thời hạn"
                      : currentSubscription.durationMonths !== null
                        ? `/${currentSubscription.durationMonths} tháng`
                        : ""}
                </span>
              </div>

              <div className="renewal-package-details">
                <div className="renewal-package-row">
                  <span>Thời gian gia hạn:</span>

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

                <div className="renewal-package-row">
                  <span>Gia hạn tự động:</span>

                  <Switch
                    size="small"
                    checked={currentSubscription.subscription.autoRenew}
                    disabled
                  />
                </div>

                <div className="renewal-package-row">
                  <span>Gia hạn ngay:</span>

                  <AppButton
                    width={80}
                    height={36}
                    className="renewal-package-button"
                    onClick={handleRenew}>
                    Gia hạn
                  </AppButton>
                </div>

                <div className="renewal-package-row">
                  <span>Nâng cấp gói cước:</span>

                  <AppButton
                    width={80}
                    height={36}
                    className="renewal-package-button"
                    onClick={handleUpgrade}>
                    Nâng cấp
                  </AppButton>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="renewal-history-card">
          <h2>Lịch sử gia hạn gói cước</h2>

          <div className="renewal-history-toolbar">
            <div className="renewal-history-date">
              <label>Thời gian gia hạn</label>

              <AppDatePicker
                width={180}
                placeholder="Chọn ngày"
                value={renewalDate}
                onChange={(date) => {
                  setRenewalDate(Array.isArray(date) ? null : date);
                }}
              />
            </div>

            <div className="renewal-history-search">
              <label>Từ khóa</label>

              <AppSearch
                width={301}
                placeholder="Nhập từ khóa"
                value={searchInput}
                onChange={setSearchInput}
                onSearch={handleSearch}
              />
            </div>
          </div>

          <div
            style={{
              marginBottom: 16,
              color: "#8c8c8c",
              fontSize: 14,
            }}>
            Backend chưa hỗ trợ dữ liệu lịch sử gia hạn.
          </div>

          <AppTable<RenewalHistory>
            className="renewal-history-table"
            rowKey="id"
            columns={columns}
            dataSource={[]}
            selectable={false}
            pagination={{
              current: 1,
              pageSize: 10,
              total: 0,
            }}
          />
        </section>
      </main>

      <AppActionPanel
        actions={[
          {
            key: "back",
            icon: <LogOut size={24} />,
            tooltip: "Quay lại",
            onClick: handleBack,
          },
        ]}
        style={{
          position: "fixed",
          top: 172,
          right: 0,
          zIndex: 100,
        }}
      />

      <footer className="renewal-history-footer">
        Powered by AltaSoftware
      </footer>
    </div>
  );
}

export default RenewalHistoryPage;
