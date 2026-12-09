import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button, Empty, message, Modal, Spin } from "antd";
import { isAxiosError } from "axios";
import dayjs from "dayjs";
import type { TableColumnsType } from "antd";
import { Info, Play, Plus, CopyPlus } from "lucide-react";

import AppTabs from "../../../components/common/AppTabs";
import AppStatusTag from "../../../components/common/AppStatusTag";
import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";

import { useActionPanel } from "../../../contexts/ActionPanelContext";
import { useAuth } from "../../../contexts/AuthContext";
import { useFacility } from "../../../contexts/FacilityContext";
import { broadcastApi } from "../../../api/broadcastApi";
import { mediaApi } from "../../../api/mediaApi";
import { playlistApi } from "../../../api/playlistApi";
import { mediaCategoryApi } from "../../../api/mediaCategoryApi";
import { mapDetailDtoToBroadcastItem, mapRepeatTypeToUi } from "../../../types/broadcast.types";
import type { BroadcastDetailItem } from "../../../types/broadcast.types";

import {
  typeLabels,
  approvalLabels,
  broadcastLabels,
  repeatLabels,
} from "../../../types/broadcast.types";

import type {
  BroadcastSource,
  BroadcastDevice,
  BroadcastStatus,
} from "../../../types/broadcast.types";

import type { AppStatusVariant } from "../../../components/common/AppStatusTag";

import "./BroadcastDetailPage.css";
import BroadcastHistory from "../BroadcastHistory/BroadcastHistory";
import BroadcastSourcePreview from "./BroadcastSourcePreview";

type DetailTab = "information" | "history";

const broadcastVariants: Record<BroadcastStatus, AppStatusVariant> = {
  playing: "blue",
  paused: "yellow",
  waiting: "outlineOrange",
  finished: "gray",
  "not-playing": "green",
  scheduled: "orange",
  cancelled: "red",
};

const formatDate = (date?: string | null): string => {
  return date && dayjs(date).isValid() ? dayjs(date).format("DD/MM/YYYY") : "-";
};

const formatDuration = (seconds?: number | null): string => {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "-";

  const wholeSeconds = Math.floor(seconds);
  return [
    Math.floor(wholeSeconds / 3600),
    Math.floor((wholeSeconds % 3600) / 60),
    wholeSeconds % 60,
  ].map((value) => String(value).padStart(2, "0")).join(":");
};

interface InfoRowProps {
  label: string;
  children: ReactNode;
}

function InfoRow({ label, children }: InfoRowProps) {
  return (
    <div className="broadcast-detail__info-row">
      <span className="broadcast-detail__label">{label}</span>
      <div className="broadcast-detail__value">{children}</div>
    </div>
  );
}

function BroadcastDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { selectedFacilityId } = useFacility();
  const { user } = useAuth();

  const isChildFacility = searchParams.get("tab") === "child-facility";

  const backToList = isChildFacility
    ? "/broadcasts?tab=child-facility"
    : "/broadcasts";
  const { setActions } = useActionPanel();

  const [activeTab, setActiveTab] = useState<DetailTab>("information");
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState("");
  const [preview, setPreview] = useState<{ source: BroadcastSource; play: boolean }>();
  const [dispatching, setDispatching] = useState(false);

  const [broadcast, setBroadcast] = useState<BroadcastDetailItem | undefined>(undefined);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
    setLoadError("");
    setPreview(undefined);
    setBroadcast(undefined);
    if (isChildFacility && !selectedFacilityId) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const detailRequest = isChildFacility && selectedFacilityId
      ? broadcastApi.getSubFacilityBroadcastDetail(selectedFacilityId, id)
      : broadcastApi.getById(id, selectedFacilityId || undefined);

    detailRequest.then(async (detail) => {
        if (!isMounted) return;

        const item = mapDetailDtoToBroadcastItem(detail);
        setBroadcast(item);

        const categoryId = detail.description?.trim();
        const hasCategoryId = categoryId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(categoryId);
        const categoryRequest = hasCategoryId
          ? mediaCategoryApi.getById(categoryId).catch(() => null)
          : Promise.resolve(null);
        const durationRequest = detail.mediaId
          ? mediaApi.getById(detail.mediaId).then((media) => media.durationSeconds)
          : detail.playlistId
            ? playlistApi.getById(detail.playlistId).then((playlist) => playlist.totalDurationSeconds)
            : Promise.resolve(null);

        const [category, duration] = await Promise.all([
          categoryRequest,
          durationRequest.catch(() => null),
        ]);
        if (isMounted) {
          setBroadcast({
            ...item,
            category: category?.categoryName,
            sources: item.sources?.map((source) => ({ ...source, duration: formatDuration(duration) })),
          });
        }
      })
      .catch((err) => {
        console.error("Lỗi khi tải chi tiết bản tin từ API:", err);
        if (isMounted) {
          setLoadError(isAxiosError(err) && err.response?.status === 403
            ? "Bạn không có quyền xem bản tin này."
            : err instanceof Error ? err.message : "Không tải được bản tin.");
          setBroadcast(undefined);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, selectedFacilityId, isChildFacility]);

  const role = user?.role?.trim().toUpperCase();
  const canCreate = role === "ADMINISTRATOR" || role === "CREATOR";
  const canDispatch = Boolean(broadcast && !isChildFacility && !broadcast.isChildFacility &&
    (canCreate || role === "IT") && broadcast.devices?.length &&
    broadcast.approvalStatus === "approved" &&
    ["not-playing", "scheduled", "waiting", "playing"].includes(broadcast.broadcastStatus));

  const requestDispatch = useCallback(() => {
    if (!id || !canDispatch || dispatching) return;
    Modal.confirm({
      title: "Điều phối bản tin ngay?",
      content: `Gửi lệnh phát bản tin tới các thiết bị trực tuyến được phân công? Thao tác này sẽ phát trên thiết bị thật.`,
      okText: "Điều phối",
      cancelText: "Hủy",
      onOk: async () => {
        setDispatching(true);
        try {
          const current = await broadcastApi.getById(id, selectedFacilityId || undefined);
          if (!current.approvedAt || current.isFromParent ||
              !["Chưa phát", "Sắp tới lịch", "Đang phát", "Chờ phát", "Đã duyệt"].includes(current.status) ||
              !current.schedules.some((schedule) => schedule.devices.length > 0)) {
            throw new Error("Bản tin không còn đủ điều kiện điều phối.");
          }
          const { dispatchedCount } = await broadcastApi.dispatch(id);
          if (dispatchedCount > 0) message.success(`Đã gửi lệnh phát tới ${dispatchedCount} thiết bị.`);
          else message.warning("BE chưa gửi lệnh phát tới thiết bị nào.");
        } catch (error) {
          message.error(isAxiosError(error) ? error.response?.data?.message || "Không điều phối được bản tin."
            : error instanceof Error ? error.message : "Không điều phối được bản tin.");
          throw error;
        } finally {
          setDispatching(false);
        }
      },
    });
  }, [id, canDispatch, dispatching, selectedFacilityId]);

  // ActionPanel dùng chung từ MainLayout
  useEffect(() => {
    if (isChildFacility || !broadcast || activeTab === "history") {
      setActions([]);
      return;
    }

    setActions([
      ...(canCreate ? [{
        key: "create",
        icon: <Plus />,
        tooltip: "Thêm bản tin",
        onClick: () => navigate("/broadcasts/create"),
      }] : []),
      {
        key: "duplicate",
        icon: <CopyPlus />,
        tooltip: "Sao chép bản tin",
        disabled: true,
      },
      ...(canDispatch ? [{
        key: "dispatch",
        icon: <Play />,
        tooltip: "Điều phối tới thiết bị ngay",
        onClick: requestDispatch,
        disabled: dispatching,
      }] : []),
    ]);

    return () => {
      setActions([]);
    };
  }, [broadcast, activeTab, navigate, setActions, isChildFacility, canCreate, canDispatch, dispatching, requestDispatch]);

  if (loading && !broadcast) {
    return (
      <div className="broadcast-detail__empty-page" style={{ padding: "60px 0" }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!broadcast) {
    return (
      <div className="broadcast-detail__empty-page">
        <Empty description={loadError || "Không tìm thấy bản tin"} />
        <Button onClick={() => navigate(backToList)}>
          Quay lại danh sách bản tin
        </Button>
      </div>
    );
  }

  const approvalVariant: AppStatusVariant =
    broadcast.approvalStatus === "approved"
      ? "green"
      : broadcast.approvalStatus === "rejected"
        ? "red"
        : "yellow";

  // Cột danh sách nguồn tin
  const sourceColumns: TableColumnsType<BroadcastSource> = [
    {
      title: "STT",
      key: "index",
      width: 55,
      align: "center",
      render: (_value, _record, index) => index + 1,
    },
    {
      title: "Nguồn tin",
      dataIndex: "name",
      key: "name",
      render: (_value, record) => (
        <div className="broadcast-detail__source">
          <span className="broadcast-detail__source-icon">
            <Play size={18} />
          </span>

          <div>
            <div className="broadcast-detail__source-name">{record.name}</div>
            {record.description && (
              <div className="broadcast-detail__source-description">
                {record.description}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      title: "Chất lượng",
      dataIndex: "qualities",
      key: "qualities",
      width: 155,
      render: (qualities: BroadcastSource["qualities"]) => qualities.length ? (
        <div className="broadcast-detail__qualities">
          {qualities.map((quality) => (
            <span
              key={quality}
              className={`broadcast-detail__quality broadcast-detail__quality--${quality.toLowerCase()}`}>
              {quality}
            </span>
          ))}
        </div>
      ) : "-",
    },
    {
      title: "Thời lượng",
      dataIndex: "duration",
      key: "duration",
      width: 95,
      align: "center",
    },
    {
      title: "Thao tác",
      key: "actions",
      width: 100,
      align: "center",
      render: (_value, record) => (
        <AppTableActions
          actions={[
            {
              key: "detail",
              icon: <Info size={16} />,
              tooltip: "Thông tin nguồn tin",
              onClick: () => setPreview({ source: record, play: false }),
            },
            {
              key: "play",
              icon: <Play size={16} />,
              tooltip: "Xem thử nguồn tin",
              onClick: () => setPreview({ source: record, play: true }),
            },
          ]}
        />
      ),
    },
  ];

  // Cột danh sách thiết bị
  const deviceColumns: TableColumnsType<BroadcastDevice> = [
    {
      title: "STT",
      key: "index",
      width: 55,
      align: "center",
      render: (_value, _record, index) => index + 1,
    },
    {
      title: "Tên thiết bị",
      dataIndex: "name",
      key: "name",
      width: 140,
    },
  ];

  return (
    <div className="broadcast-detail">
      <AppTabs
        className="broadcast-detail__tabs"
        items={[
          {
            key: "information",
            label: "Thông tin bản tin",
          },
          {
            key: "history",
            label: "Lịch sử phát bản tin",
          },
        ]}
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as DetailTab)}
      />

      <main className="broadcast-detail__panel">
        {activeTab === "history" ? (
          <BroadcastHistory key={broadcast.id} broadcastId={broadcast.id} />
        ) : (
          <>
            <h2>Thông tin bản tin</h2>

            <div className="broadcast-detail__grid">
              {/* Cột bên trái */}
              <div className="broadcast-detail__column">
                <section className="broadcast-detail__section">
                  <h3>1. Thông tin cơ bản</h3>

                  <InfoRow label="Mã bản tin:">{broadcast.code}</InfoRow>

                  <InfoRow label="Tiêu đề:">{broadcast.title}</InfoRow>

                  <InfoRow label="Loại bản tin:">
                    {typeLabels[broadcast.type]}
                  </InfoRow>

                  <InfoRow label="Lĩnh vực:">
                    {broadcast.category || "-"}
                  </InfoRow>

                  <InfoRow label="Loại nguồn tin:">
                    {broadcast.sourceType || "-"}
                  </InfoRow>

                  <InfoRow label="Nguồn phát bản tin:">
                    {broadcast.sourceName || "-"}
                  </InfoRow>

                  <InfoRow label="Trạng thái phê duyệt:">
                    <AppStatusTag
                      type="status"
                      variant={approvalVariant}
                      label={approvalLabels[broadcast.approvalStatus]}
                    />
                  </InfoRow>

                  {broadcast.approvalStatus === "rejected" ? (
                    <InfoRow label="Lý do từ chối:">
                      {broadcast.rejectReason || "-"}
                    </InfoRow>
                  ) : (
                    <InfoRow label="Trạng thái phát:">
                      <AppStatusTag
                        type="status"
                        variant={broadcastVariants[broadcast.broadcastStatus]}
                        label={broadcastLabels[broadcast.broadcastStatus]}
                      />
                    </InfoRow>
                  )}
                </section>

                <section className="broadcast-detail__section">
                  <h3>2. Cơ sở</h3>

                  <InfoRow label="Cơ sở phát:">
                    {broadcast.facility || "-"}
                  </InfoRow>

                  {broadcast.facilityDisplay === "tags" ? (
                    <>
                      <InfoRow label="Trạng thái cơ sở:">
                        <div className="broadcast-detail__status-list">
                          <AppStatusTag
                            type="status"
                            variant="green"
                            label="Đang hoạt động"
                          />
                          <AppStatusTag
                            type="status"
                            variant="red"
                            label="Ngưng hoạt động"
                          />
                        </div>
                      </InfoRow>

                      <div className="broadcast-detail__facility-list">
                        {(broadcast.facilities ?? []).map((facility) => (
                          <AppStatusTag
                            key={facility.id}
                            type="label"
                            variant={facility.active ? "green" : "orange"}
                            label={facility.name}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <AppTable<BroadcastDevice>
                      rowKey="id"
                      columns={deviceColumns}
                      dataSource={broadcast.devices ?? []}
                      pagination={false}
                      scroll={{ x: 260 }}
                      locale={{
                        emptyText: "Chưa có thiết bị",
                      }}
                    />
                  )}
                </section>
              </div>

              {/* Cột bên phải */}
              <div className="broadcast-detail__column">
                <section className="broadcast-detail__section">
                  <h3>3. Danh sách nguồn tin</h3>

                  <AppTable<BroadcastSource>
                    rowKey="id"
                    columns={sourceColumns}
                    dataSource={broadcast.sources ?? []}
                    pagination={false}
                    scroll={{ x: 580 }}
                    locale={{
                      emptyText: "Chưa có dữ liệu nguồn tin",
                    }}
                  />
                </section>

                <section className="broadcast-detail__section">
                  <h3>4. Lịch phát bản tin</h3>

                  <InfoRow label="Chế độ phát bản tin:">
                    {broadcast.broadcastMode || "-"}
                  </InfoRow>

                  {broadcast.schedules.length === 0 ? (
                    <p className="broadcast-detail__note">Chưa có lịch phát.</p>
                  ) : (
                    broadcast.schedules.map((schedule) => (
                      <div key={schedule.id}>
                        <InfoRow label="Ngày phát:">
                          {formatDate(schedule.startDate)}
                          {" - "}
                          {formatDate(schedule.endDate)}
                        </InfoRow>
                        <InfoRow label="Giờ phát:">
                          <div className="broadcast-detail__time-list">
                            {schedule.timeSlots?.length ? schedule.timeSlots.map((slot) => (
                              <div key={slot.id ?? `${slot.startTime}-${slot.endTime}`}>
                                {slot.startTime} - {slot.endTime}
                              </div>
                            )) : "-"}
                          </div>
                        </InfoRow>
                        <InfoRow label="Kiểu lặp lại bản tin:">
                          {repeatLabels[mapRepeatTypeToUi(schedule.repeatType)]}
                          {schedule.repeatDays && ` (${schedule.repeatDays})`}
                        </InfoRow>
                      </div>
                    ))
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
      {id && preview && (
        <BroadcastSourcePreview
          broadcastId={id}
          facilityId={selectedFacilityId || undefined}
          sourceId={preview.source.id}
          title={preview.source.name}
          isPlaylist={broadcast.sourceType === "Playlist"}
          play={preview.play}
          onClose={() => setPreview(undefined)}
        />
      )}
    </div>
  );
}

export default BroadcastDetailPage;
