import { useEffect, useMemo, useState } from "react";
import { Alert, Empty, Spin } from "antd";
import { isAxiosError } from "axios";
import { Undo2, Trash2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import { useAuth } from "../../../contexts/AuthContext";
import { loadFacilityMediaBroadcasts } from "../../facilities/FacilityMedia/FacilityMediaDetail/facilityMediaUsage";
import AppTabs from "../../../components/common/AppTabs";
import type { AppTabItem } from "../../../components/common/AppTabs";
import MediaOverview from "../../../components/media/MediaOverview/MediaOverview";
import type { MediaOverviewDisplay } from "../../../components/media/MediaOverview/MediaOverview";
import MediaBroadcastList from "../../../components/media/MediaBroadcastList/MediaBroadcastList";
import type { BroadcastItem } from "../../../components/media/MediaBroadcastList/MediaBroadcastList";
import MediaSharedFacilities from "../../../components/media/MediaSharedFacilities/MediaSharedFacilities";
import type { SharedFacility } from "../../../components/media/MediaSharedFacilities/MediaSharedFacilities";
import { ROUTES } from "../../../constants/route.constants";
import { useActionPanel } from "../../../contexts/ActionPanelContext";
import mediaApi from "../../../api/mediaApi";
import mediaCategoryApi from "../../../api/mediaCategoryApi";
import { mapMediaApiItemToSourceMediaItem } from "./utils/mediaMapper";
import type { SourceMediaItem } from "./types/sourceMedia.types";
import "./SourceMediaDetailPage.css";

const TABS: AppTabItem[] = [
  { key: "broadcasts", label: "Danh sách bản tin sử dụng" },
  { key: "shared-facilities", label: "Danh sách cơ sở được chia sẻ" },
];

const approvalLabels: Record<string, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối duyệt",
};

function SourceMediaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { setActions } = useActionPanel();
  const { user, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [media, setMedia] = useState<SourceMediaItem | null>(null);

  const [activeTab, setActiveTab] = useState("broadcasts");

  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [broadcastsLoading, setBroadcastsLoading] = useState(true);
  const [broadcastsError, setBroadcastsError] = useState("");
  const [broadcastsRetry, setBroadcastsRetry] = useState(0);

  // Nạp chi tiết media từ API
  useEffect(() => {
    if (!id) {
      setMedia(null);
      setLoading(false);
      return;
    }

    let isMounted = true;

    setLoading(true);
    setMedia(null);

    const loadData = async () => {
      try {
        const [item, categories] = await Promise.all([
          mediaApi.getById(id),
          mediaCategoryApi.getAll().catch(() => []),
        ]);

        const categoryMap: Record<string, string> = {};

        categories.forEach((category) => {
          categoryMap[category.id] = category.categoryName;
        });

        if (isMounted && item?.id === id) {
          setMedia(mapMediaApiItemToSourceMediaItem(item, categoryMap));
        }
      } catch (error) {
        console.error("Không thể tải chi tiết Media:", error);

        if (isMounted) {
          setMedia(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const overview = useMemo<MediaOverviewDisplay | null>(() => {
    if (!media) return null;

    return {
      name: media.title,
      url: media.url || media.sourceUrl || media.thumbnail,
      fileType: media.type,
      durationLabel: media.duration,
      sizeLabel: media.detailSizeLabel,

      approvalStatus: approvalLabels[media.status] ?? media.status,

      resolutions: media.resolutions.map((item) => item.label),

      category: media.category,
      attachmentOrLink: media.attachmentOrLink,
      approvedBy: media.approvedBy,
      createdBy: media.createdBy,
      createdAt: media.createdAt,
      sharedArea: media.sharedArea,
    };
  }, [media]);

  const sharedFacilities = useMemo<SharedFacility[]>(
    () =>
      (media?.sharedFacilityNames ?? []).map((facilityName, index) => ({
        id: `${media?.id ?? "media"}-shared-${index}`,
        facilityName,
        // MediaResponse hiện chỉ có tên cơ sở, chưa có thời điểm chia sẻ hay trạng thái tiếp nhận.
        sharedAt: null,
      })),
    [media?.id, media?.sharedFacilityNames],
  );

  const mediaId = media?.id;
  const organizationId = media?.organizationId;
  const facilityId = media?.facilityId;
  const requestingFacilityId = user?.facilityId;
  const userOrganizationId = user?.organizationId;
  const userId = user?.userId;

  useEffect(() => {
    if (activeTab !== "broadcasts") return;

    setBroadcasts([]);
    setBroadcastsError("");
    setBroadcastsLoading(true);
    if (authLoading || !mediaId || mediaId !== id) return;

    if (!userId || !organizationId || !facilityId || organizationId !== userOrganizationId) {
      setBroadcastsError("Không xác định được phạm vi xem bản tin của Media.");
      setBroadcastsLoading(false);
      return;
    }

    let current = true;
    void loadFacilityMediaBroadcasts(
      mediaId, organizationId, facilityId, requestingFacilityId, () => current,
    ).then((rows) => {
      if (current) setBroadcasts(rows);
    }).catch((error: unknown) => {
      if (!current) return;
      setBroadcastsError(isAxiosError(error) && error.response?.status === 403
        ? "Bạn không có quyền xem đầy đủ bản tin hoặc danh sách phát liên quan."
        : "Không thể tải đầy đủ danh sách bản tin sử dụng Media.");
    }).finally(() => {
      if (current) setBroadcastsLoading(false);
    });

    return () => { current = false; };
  }, [activeTab, authLoading, id, mediaId, organizationId, facilityId, requestingFacilityId, userOrganizationId, userId, broadcastsRetry]);

  useEffect(() => {
    if (!media || media.id !== id) {
      setActions([]);
      return;
    }

    setActions([
      {
        key: "back-media-detail",
        icon: <Undo2 />,
        tooltip: "Quay lại",
        onClick: () => navigate(ROUTES.SOURCE_MEDIA),
      },
      {
        key: "delete-media-detail",
        icon: <Trash2 />,
        tooltip: "Xóa file media (API chưa hỗ trợ)",
        danger: true,
        disabled: true,
      },
    ]);

    return () => setActions([]);
  }, [media, id, navigate, setActions]);

  useEffect(() => {
    setActiveTab("broadcasts");
  }, [id]);

  if (loading || (media && media.id !== id)) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 400,
        }}>
        <Spin size="large" tip="Đang tải chi tiết media..." />
      </div>
    );
  }

  if (!media || !overview || !id) {
    return (
      <div className="source-media-detail source-media-detail--empty">
        <Empty description="Không tìm thấy thông tin file media" />
        <button type="button" onClick={() => navigate(ROUTES.SOURCE_MEDIA)}>
          Quay lại danh sách
        </button>
      </div>
    );
  }

  return (
    <div className="source-media-detail source-media-detail--shared">
      <section className="source-media-detail__overview">
        <MediaOverview media={overview} />
      </section>

      <section className="source-media-detail__bottom">
        <AppTabs items={TABS} activeKey={activeTab} onChange={setActiveTab} />

        {activeTab === "broadcasts" ? (
          broadcastsLoading ? (
            <div role="status"><Spin /> Đang tải bản tin sử dụng Media…</div>
          ) : broadcastsError ? (
            <Alert
              type="error"
              showIcon
              message={broadcastsError}
              action={<button type="button" onClick={() => setBroadcastsRetry((n) => n + 1)}>Thử lại</button>}
            />
          ) : (
            <MediaBroadcastList
              key={`broadcasts-${media.id}`}
              mediaId={media.id}
              data={broadcasts}
              readOnly
              onView={(item) => navigate(`${ROUTES.BROADCASTS}/${encodeURIComponent(item.id)}`)}
            />
          )
        ) : (
          <MediaSharedFacilities
            key={`facilities-${media.id}`}
            mediaId={media.id}
            data={sharedFacilities}
            hasShareDetails={false}
          />
        )}
      </section>

    </div>
  );
}

export default SourceMediaDetailPage;
