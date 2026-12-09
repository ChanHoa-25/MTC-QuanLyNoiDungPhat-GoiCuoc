import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Alert, Spin, message } from "antd";
import { Download, Trash2 } from "lucide-react";
import { isAxiosError } from "axios";
import { useAuth } from "../../../../contexts/AuthContext";

import mediaApi from "../../../../api/mediaApi";
import type { MediaApiItem } from "../../../../api/mediaApi";
import mediaCategoryApi from "../../../../api/mediaCategoryApi";

import AppTabs from "../../../../components/common/AppTabs";
import { useActionPanel } from "../../../../contexts/ActionPanelContext";
import type { AppActionPanelItem } from "../../../../components/common/AppActionPanel";

import MediaOverview from "../../../../components/media/MediaOverview/MediaOverview";
import MediaBroadcastList, { type BroadcastItem } from "../../../../components/media/MediaBroadcastList/MediaBroadcastList";
import { loadFacilityMediaBroadcasts, mapSharedFacilities } from "./facilityMediaUsage";
import MediaSharedFacilities from "../../../../components/media/MediaSharedFacilities/MediaSharedFacilities";

import { downloadMedia } from "../../../../utils/downloadMedia";

import "./FacilityMediaDetail.css";

type DetailTab = "broadcasts" | "shared";

const tabItems = [
  { key: "broadcasts", label: "Danh sách bản tin sử dụng" },
  { key: "shared", label: "Danh sách cơ sở được chia sẻ" },
];

function FacilityMediaDetail() {
  const { mediaId, facilityId } = useParams<{ mediaId: string; facilityId: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { setActions } = useActionPanel();

  const [media, setMedia] = useState<MediaApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<DetailTab>("broadcasts");
  const [downloading, setDownloading] = useState(false);
  const [categoryName, setCategoryName] = useState<string | null>(null);

  const [retryMedia, setRetryMedia] = useState(0);
  const [retryBroadcasts, setRetryBroadcasts] = useState(0);
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [broadcastsLoading, setBroadcastsLoading] = useState(true);
  const [broadcastsError, setBroadcastsError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    const { signal } = controller;

    setLoading(true);
    setError("");
    setMedia(null);
    setCategoryName(null);
    setActiveTab("broadcasts");

    async function loadMedia() {
      try {
        if (!mediaId || !facilityId || !user?.organizationId) {
          throw new Error("Không xác định được Media hoặc cơ sở.");
        }
        const result = await mediaApi.getById(mediaId, signal);
        if (signal.aborted) return;

        if (!result || result.id !== mediaId || result.facilityId !== facilityId ||
            result.organizationId !== user.organizationId) {
          throw new Error("Media không thuộc cơ sở đang chọn.");
        }

        setMedia(result);
        setLoading(false);
        if (result.categoryId) {
          try {
            const category = await mediaCategoryApi.getById(result.categoryId);
            if (!signal.aborted) setCategoryName(category.categoryName);
          } catch {
            // Thông tin lĩnh vực không chặn hiển thị chi tiết.
          }
        }
      } catch (err) {
        if (signal.aborted) return;
        const status = isAxiosError(err) ? err.response?.status : undefined;
        setError(status === 403 ? "Bạn không có quyền xem Media này."
          : status === 404 ? "Không tìm thấy Media."
          : err instanceof Error && !isAxiosError(err) ? err.message
          : "Không thể tải thông tin Media.");
        setLoading(false);
      }
    }

    void loadMedia();
    return () => controller.abort();
  }, [mediaId, facilityId, retryMedia, authLoading, user?.userId, user?.organizationId]);

  useEffect(() => {
    if (!media?.organizationId || !media.facilityId || media.id !== mediaId ||
        media.facilityId !== facilityId || media.organizationId !== user?.organizationId) return;

    let current = true;
    setBroadcasts([]);
    setBroadcastsError("");
    setBroadcastsLoading(true);
    void loadFacilityMediaBroadcasts(
      media.id, media.organizationId, media.facilityId, user?.facilityId, () => current,
    ).then((rows) => {
      if (current) setBroadcasts(rows);
    }).catch((err: unknown) => {
      if (!current) return;
      const status = isAxiosError(err) ? err.response?.status : undefined;
      setBroadcastsError(status === 403
        ? "Bạn không có quyền xem đầy đủ bản tin hoặc danh sách phát liên quan."
        : "Không tải được đầy đủ bản tin sử dụng Media.");
    }).finally(() => {
      if (current) setBroadcastsLoading(false);
    });

    return () => { current = false; };
  }, [media, mediaId, facilityId, user?.organizationId, user?.facilityId, retryBroadcasts]);

  const handleDownload = useCallback(async () => {
    if (!media || downloading) return;

    const messageKey = `download-media-${media.id}`;

    setDownloading(true);

    try {
      if (media.sourceType === 0) {
        message.loading({
          content: "Đang tải tệp Media...",
          key: messageKey,
          duration: 0,
        });
      }

      await downloadMedia({
        id: media.id,
        name: media.mediaName,
        fileName: media.fileName,
        sourceType: media.sourceType,
        sourceUrl: media.sourceUrl,
        url: media.url,
      });

      if (media.sourceType === 0) {
        message.success({
          content: "Đã chuyển tệp Media đến trình duyệt.",
          key: messageKey,
          duration: 3,
        });
      }
    } catch (error) {
      console.error("Lỗi tải Media:", error);

      message.error({
        content:
          error instanceof Error ? error.message : "Không thể tải xuống Media.",
        key: messageKey,
        duration: 3,
      });
    } finally {
      setDownloading(false);
    }
  }, [media, downloading]);

  const handleDelete = useCallback(() => {
    message.info("Chức năng xóa Media đang chờ API Backend.");
  }, []);

  const actions = useMemo<AppActionPanelItem[]>(() => {
    if (!media || loading || error || media.id !== mediaId || media.facilityId !== facilityId || media.organizationId !== user?.organizationId) {
      return [];
    }

    return [
      {
        key: "delete",
        icon: <Trash2 />,
        tooltip: "Xóa Media",
        danger: true,
        onClick: handleDelete,
      },
      {
        key: "download",
        icon: <Download />,
        tooltip: "Tải xuống Media",
        onClick: handleDownload,
      },
    ];
  }, [media, mediaId, facilityId, user?.organizationId, loading, error, handleDelete, handleDownload]);

  useEffect(() => {
    setActions(actions);

    return () => {
      setActions([]);
    };
  }, [actions, setActions]);

  if (authLoading || loading || (media && (media.id !== mediaId || media.facilityId !== facilityId || media.organizationId !== user?.organizationId))) {
    return (
      <div className="facility-media-detail__state">
        <Spin size="large" />
        <span>Đang tải thông tin Media...</span>
      </div>
    );
  }

  if (error || !media) {
    return (
      <Alert type="error" showIcon message={error || "Không tìm thấy Media."}
        action={<button type="button" onClick={() => setRetryMedia((key) => key + 1)}>Thử lại</button>} />
    );
  }

  return (
    <div className="facility-media-detail">
      <div className="facility-media-detail__top">
        <MediaOverview media={media} categoryName={categoryName} />
      </div>

      <section className="facility-media-detail__content">
        <AppTabs
          items={tabItems}
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as DetailTab)}
          ariaLabel="Thông tin liên quan đến Media"
        />

        <div className="facility-media-detail__tab-content">
          {activeTab === "broadcasts" ? (
            broadcastsLoading ? (
              <div className="facility-media-detail__state">
                <Spin />
                <span>Đang tải bản tin sử dụng Media...</span>
              </div>
            ) : broadcastsError ? (
              <Alert type="error" showIcon message={broadcastsError}
                action={<button type="button" onClick={() => setRetryBroadcasts((key) => key + 1)}>Thử lại</button>} />
            ) : (
              <MediaBroadcastList
                mediaId={media.id}
                data={broadcasts}
                readOnly
                onView={(item) => navigate(`/broadcasts/${encodeURIComponent(item.id)}`)}
              />
            )
          ) : (
            <MediaSharedFacilities
              mediaId={media.id}
              data={mapSharedFacilities(Array.isArray(media.sharedFacilityNames) ? media.sharedFacilityNames : [])}
              hasShareDetails={false}
              emptyText={Array.isArray(media.sharedFacilityNames)
                ? "Chưa có cơ sở được chia sẻ"
                : "Chưa có dữ liệu cơ sở chia sẻ"}
            />
          )}
        </div>
      </section>
    </div>
  );
}

export default FacilityMediaDetail;
