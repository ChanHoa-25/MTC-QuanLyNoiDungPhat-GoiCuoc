import { useEffect, useState } from "react";
import { Alert, Select, Spin } from "antd";
import { isAxiosError } from "axios";
import { broadcastApi } from "../../../api/broadcastApi";
import { mediaApi } from "../../../api/mediaApi";
import type { MediaApiItem } from "../../../api/mediaApi";
import { playlistApi } from "../../../api/playlistApi";
import type { PlaylistResponse } from "../../../api/playlistApi";
import AppHlsPlayer from "../../../components/common/AppHlsPlayer";
import AppModal from "../../../components/common/AppModal";

interface PreviewProps {
  broadcastId: string;
  facilityId?: string;
  sourceId: string;
  title: string;
  isPlaylist: boolean;
  play: boolean;
  onClose: () => void;
}

function errorMessage(error: unknown): string {
  if (isAxiosError(error) && error.response?.status === 403) {
    return "Bạn không có quyền xem nguồn phát của bản tin này.";
  }
  return error instanceof Error ? error.message : "Không tải được nguồn phát.";
}

export default function BroadcastSourcePreview({
  broadcastId, facilityId, sourceId, title, isPlaylist, play, onClose,
}: PreviewProps) {
  const [playlist, setPlaylist] = useState<PlaylistResponse>();
  const [mediaId, setMediaId] = useState(isPlaylist ? "" : sourceId);
  const [media, setMedia] = useState<MediaApiItem>();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isPlaylist) return;
    let active = true;
    broadcastApi.getContent(broadcastId, facilityId)
      .then(({ playlistId }) => {
        if (!playlistId) throw new Error("Bản tin chưa có danh sách phát.");
        return playlistApi.getById(playlistId);
      })
      .then((data) => {
        if (!active) return;
        const items = data.items.slice().sort((a, b) => a.displayOrder - b.displayOrder);
        setPlaylist({ ...data, items });
        if (play && items.length) setMediaId(items[0].mediaId);
        else setLoading(false);
      })
      .catch((err: unknown) => {
        if (active) { setError(errorMessage(err)); setLoading(false); }
      });
    return () => { active = false; };
  }, [broadcastId, facilityId, isPlaylist, play]);

  useEffect(() => {
    if (!mediaId) return;
    const controller = new AbortController();
    let objectUrl = "";
    setLoading(true);
    setError("");
    setMedia(undefined);
    setUrl("");

    async function loadMedia() {
      try {
        const item = await mediaApi.getById(mediaId, controller.signal);
        if (controller.signal.aborted) return;
        setMedia(item);
        if (!play) return;
        if (item.approvalStatus !== "Đã duyệt") throw new Error("Media chưa được duyệt.");
        if (item.hlsProcessingStatus === "Ready" && item.hlsPlaybackUrl) {
          setUrl(item.hlsPlaybackUrl);
          return;
        }
        if (!["Audio", "Video", "Image"].includes(item.fileType ?? "")) {
          throw new Error("Nguồn này chưa có luồng xem thử phù hợp.");
        }
        const blob = isPlaylist
          ? await mediaApi.getStream(mediaId, controller.signal)
          : await broadcastApi.getContentStream(broadcastId, facilityId, controller.signal);
        if (controller.signal.aborted) return;
        if (!blob.size || blob.type.includes("json")) throw new Error("API không trả về nội dung phát.");
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch (err) {
        if (!controller.signal.aborted) setError(errorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadMedia();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [broadcastId, facilityId, isPlaylist, mediaId, play]);

  return (
    <AppModal open title={title} width={720} onCancel={onClose}>
      {playlist && (
        <>
          <p>{playlist.items.length} mục · {playlist.playMode}</p>
          {play && playlist.items.length > 0 && (
            <Select
              aria-label="Chọn nội dung xem thử"
              value={mediaId}
              onChange={setMediaId}
              style={{ width: "100%", marginBottom: 12 }}
              options={playlist.items.map((item, index) => ({
                value: item.mediaId, label: `${index + 1}. ${item.mediaName}`,
              }))}
            />
          )}
          {!playlist.items.length && <p>Danh sách phát chưa có nội dung.</p>}
        </>
      )}
      {loading && <Spin />}
      {error && <Alert type="error" showIcon message={error} />}
      {media && !play && (
        <dl>
          <dt>Loại nội dung</dt><dd>{media.fileType ?? "—"}</dd>
          <dt>Tệp</dt><dd>{media.fileName ?? "—"}</dd>
          <dt>Trạng thái</dt><dd>{media.approvalStatus}</dd>
        </dl>
      )}
      {media && url && (
        url === media.hlsPlaybackUrl ? (
          <AppHlsPlayer src={url} type={media.fileType === "Audio" ? "audio" : "video"} />
        ) : media.fileType === "Audio" ? (
          <audio src={url} controls />
        ) : media.fileType === "Image" ? (
          <img src={url} alt={media.mediaName} style={{ maxWidth: "100%" }} />
        ) : (
          <video src={url} controls playsInline style={{ width: "100%" }} />
        )
      )}
    </AppModal>
  );
}
