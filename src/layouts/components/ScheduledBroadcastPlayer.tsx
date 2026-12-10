import { useEffect, useState } from "react";
import { Modal } from "antd";
import { isAxiosError } from "axios";

import { broadcastApi } from "../../api/broadcastApi";
import { mediaApi } from "../../api/mediaApi";
import { playlistApi } from "../../api/playlistApi";
import HlsPlayer from "../../components/common/AppHlsPlayer/AppHlsPlayer";
import type { BroadcastDetailResponseDto } from "../../types/broadcast.types";

// Chỉ bật khung phát mô phỏng trên bản FE có bật cấu hình demo.
export const playbackDemoEnabled =
  process.env.REACT_APP_ENABLE_PLAYBACK_DEMO === "true";

const playbackChanged = "mtc:scheduled-broadcast-demo";
const vietnamOffsetMs = 7 * 60 * 60 * 1000;
const blockedStatuses = [
  "Chờ duyệt",
  "Từ chối duyệt",
  "Đã hủy",
  "Tạm ngưng",
  "Đã kết thúc",
];

function storageKey(userId: string): string {
  return `${playbackChanged}:${userId}`;
}

function dateInVietnam(timestamp: number): string {
  // Đổi sang ngày lịch tại Việt Nam trước khi cắt YYYY-MM-DD để tránh lệch ngày từ UTC.
  return new Date(timestamp + vietnamOffsetMs).toISOString().slice(0, 10);
}

function isDemoRepeatType(repeatType: string): boolean {
  return ["Không lặp", "Hàng ngày", "Lặp hàng ngày"].includes(repeatType);
}

// Nhận dữ liệu BE trả về sau khi duyệt để xác định bản tin và thiết bị cần mô phỏng.
export function armScheduledBroadcast(
  userId: string,
  broadcast: BroadcastDetailResponseDto,
  requestingFacilityId?: string,
) {
  const schedules = broadcast.schedules ?? [];
  const deviceIds = new Set(
    schedules.flatMap((schedule) =>
      schedule.devices.map((device) => device.deviceId),
    ),
  );
  if (
    !playbackDemoEnabled ||
    broadcast.playMode !== "Phát theo lịch" ||
    !sourceKey(broadcast) ||
    deviceIds.size === 0 ||
    !schedules.some((schedule) => isDemoRepeatType(schedule.repeatType))
  ) {
    return;
  }

  // Nếu bản tin gán cho nhiều thiết bị, lấy thiết bị có lượt phát sắp tới gần nhất.
  // Laptop chỉ mở một khung phát mô phỏng cho lượt này.
  const now = Date.now();
  const [next] = [...deviceIds]
    .flatMap((deviceId) =>
      readTodaySlots(broadcast, deviceId)
        .filter(({ startsAt }) => startsAt >= now)
        .map(({ startsAt }) => ({ deviceId, startsAt })),
    )
    .sort((a, b) => a.startsAt - b.startsAt);
  const deviceId = next?.deviceId ?? [...deviceIds][0];
  // Giữ lựa chọn theo tài khoản trong cùng tab để tải lại trang vẫn tìm được lịch.
  sessionStorage.setItem(
    storageKey(userId),
    [broadcast.id, deviceId, requestingFacilityId].join("|"),
  );
  // Báo cho MainLayout tải lịch ngay sau khi duyệt thành công.
  window.dispatchEvent(new Event(playbackChanged));
}

function sourceKey(broadcast: BroadcastDetailResponseDto): string | null {
  if (broadcast.contentType === "Playlist" && broadcast.playlistId) {
    return "playlist:" + broadcast.playlistId;
  }
  return broadcast.mediaId ? "media:" + broadcast.mediaId : null;
}

function readTodaySlots(
  broadcast: BroadcastDetailResponseDto,
  deviceId: string,
) {
  const source = sourceKey(broadcast);
  if (
    !broadcast.approvedAt ||
    !source ||
    broadcast.playMode !== "Phát theo lịch" ||
    blockedStatuses.includes(broadcast.status)
  ) {
    return [];
  }

  const today = dateInVietnam(Date.now());
  const { broadcastName: title } = broadcast;
  return (broadcast.schedules ?? []).flatMap((schedule) => {
    const device = schedule.devices.find((item) => item.deviceId === deviceId);
    if (
      !isDemoRepeatType(schedule.repeatType) ||
      !device ||
      device.isPreempted ||
      device.deviceStatus === "Tạm ngưng"
    ) {
      return [];
    }

    const firstDay = Date.parse(schedule.startDate);
    const lastDay = Date.parse(schedule.endDate);
    if (!Number.isFinite(firstDay) || !Number.isFinite(lastDay)) return [];

    const firstLocalDate = dateInVietnam(firstDay);
    const lastLocalDate = dateInVietnam(lastDay);
    // Lịch hằng ngày có hiệu lực suốt khoảng đã đặt. Lịch không lặp chỉ dùng ngày bắt đầu.
    if (
      today < firstLocalDate ||
      today > lastLocalDate ||
      (schedule.repeatType === "Không lặp" && today !== firstLocalDate)
    ) {
      return [];
    }

    // Ghép ngày Việt Nam với giờ BE trả về thành ISO 8601 có offset +07:00.
    return schedule.timeSlots
      .map((slot) => ({
        title,
        source,
        startsAt: Date.parse(`${today}T${slot.startTime}+07:00`),
        endsAt: Date.parse(`${today}T${slot.endTime}+07:00`),
      }))
      .filter(
        ({ startsAt, endsAt }) =>
          Number.isFinite(startsAt) &&
          Number.isFinite(endsAt) &&
          endsAt > startsAt,
      );
  });
}

type Clip = { src: string; durationSeconds: number };
type ActiveClip = {
  title: string;
  clips: Clip[];
  index: number;
  endsAt: number;
};

async function getDemoMedia(mediaId: string): Promise<string> {
  // Media cần được duyệt và chuyển HLS xong thì trình phát mới có URL sử dụng.
  const media = await mediaApi.getById(mediaId);
  if (
    media.fileType !== "Video" ||
    media.approvalStatus !== "Đã duyệt" ||
    media.hlsProcessingStatus !== "Ready" ||
    !media.hlsPlaybackUrl
  ) {
    throw new Error("Chỉ phát video đã duyệt và đã sẵn sàng HLS.");
  }
  return media.hlsPlaybackUrl;
}

async function readPlaylist(playlistId: string) {
  try {
    const playlist = await playlistApi.getById(playlistId);
    if (!playlist.isActive || !playlist.items.length) {
      throw new Error("Danh sách phát trống hoặc không hoạt động.");
    }
    const items = playlist.items
      .slice()
      .sort((a, b) => a.displayOrder - b.displayOrder);
    if (items.some((item) => item.fileType !== "Video")) {
      throw new Error("Demo hiện chỉ hỗ trợ danh sách phát gồm các video.");
    }
    return { mode: playlist.playMode, items };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 403) {
      throw new Error(
        "Tài khoản này không có quyền đọc danh sách phát. Hãy dùng tài khoản quản trị có quyền duyệt và xem danh sách phát.",
      );
    }
    throw error;
  }
}

function playlistSignature(
  playlist: Awaited<ReturnType<typeof readPlaylist>>,
): string {
  // So sánh chế độ, thứ tự và thời lượng từng mục trước khi dùng lại nguồn đã tải.
  return JSON.stringify([
    playlist.mode,
    playlist.items.map(({ mediaId, displayOrder, durationSeconds }) => [
      mediaId,
      displayOrder,
      durationSeconds,
    ]),
  ]);
}

async function loadClips(source: string) {
  if (source.startsWith("media:")) {
    return {
      clips: [{ src: await getDemoMedia(source.slice(6)), durationSeconds: 0 }],
    };
  }
  const playlistId = source.slice(9);
  const playlist = await readPlaylist(playlistId);
  const signature = playlistSignature(playlist);
  const order = playlist.items.slice();
  if (playlist.mode === "Ngẫu nhiên") {
    for (let index = order.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
    }
  }
  const clips = await Promise.all(
    order.map(async (item) => ({
      src: await getDemoMedia(item.mediaId),
      durationSeconds: item.durationSeconds,
    })),
  );
  return { clips, playlistId, signature };
}

function advanceClip(current: ActiveClip): ActiveClip | null {
  return current.index + 1 < current.clips.length && Date.now() < current.endsAt
    ? { ...current, index: current.index + 1 }
    : null;
}

async function fetchDeviceBroadcastSchedule(
  deviceId: string,
  broadcastId: string,
  requestingFacilityId: string | undefined,
  isCurrent: () => boolean,
): Promise<BroadcastDetailResponseDto | null> {
  const today = dateInVietnam(Date.now());
  // Giữ lịch lặp bắt đầu trước hôm nay để readTodaySlots kiểm tra ngày hiệu lực.
  const query = {
    deviceId,
    requestingFacilityId,
    startDateTo: `${today}T23:59:59+07:00`,
    pageSize: 100,
  };

  let pageIndex = 1;
  while (isCurrent()) {
    const page = await broadcastApi.getList({ ...query, pageIndex });
    if (!isCurrent()) return null;

    if (page.items.some((item) => item.id === broadcastId)) {
      return broadcastApi.getById(broadcastId, requestingFacilityId);
    }
    if (pageIndex >= page.totalPages) return null;
    pageIndex += 1;
  }
  return null;
}

function findNextSlot(
  broadcast: BroadcastDetailResponseDto,
  deviceId: string,
  now: number,
) {
  const [slot] = readTodaySlots(broadcast, deviceId)
    .filter((item) => item.startsAt >= now)
    .sort((a, b) => a.startsAt - b.startsAt);
  return slot;
}

export default function ScheduledBroadcastPlayer({
  userId,
}: {
  userId: string;
}) {
  const [status, setStatus] = useState("");
  const [clip, setClip] = useState<ActiveClip | null>(null);

  useEffect(() => {
    let generation = 0;
    let timer: number | undefined;

    async function loadSchedule() {
      // Mỗi lần tải lịch thay bộ hẹn giờ cũ và bỏ qua kết quả từ lần tải trước.
      const request = ++generation;
      window.clearTimeout(timer);
      setClip(null);

      const saved = sessionStorage.getItem(storageKey(userId));
      if (!saved) return;

      const [broadcastId, deviceId, facilityId] = saved.split("|");
      if (!broadcastId || !deviceId) return;

      const requestingFacilityId = facilityId || undefined;
      setStatus("Đang tải lịch của thiết bị…");

      try {
        const broadcast = await fetchDeviceBroadcastSchedule(
          deviceId,
          broadcastId,
          requestingFacilityId,
          () => request === generation,
        );
        if (request !== generation) return;

        const slot = broadcast
          ? findNextSlot(broadcast, deviceId, Date.now())
          : undefined;

        if (!slot || slot.startsAt < Date.now()) {
          setStatus("Thiết bị chưa có lịch demo sắp tới hôm nay.");
          return;
        }

        // Lấy URL HLS trước để tới giờ chỉ cần kiểm tra lại lịch và gắn nguồn cho player.
        const prepared = await loadClips(slot.source);
        if (request !== generation) return;

        // Tính số mili giây còn lại từ giờ hiện tại đến mốc phát, giống mẫu của thầy.
        const delay = slot.startsAt - Date.now();
        if (delay < 0) {
          setStatus("Đã qua giờ hẹn. Hãy đặt một lịch mới.");
          return;
        }

        const displayTime = new Date(slot.startsAt).toLocaleTimeString(
          "vi-VN",
          {
            timeZone: "Asia/Ho_Chi_Minh",
            hour12: false,
          },
        );
        setStatus(`Chờ phát ${slot.title} lúc ${displayTime} (giờ Việt Nam).`);

        // Hẹn một lần cho lượt phát này. Kiểm tra lại lịch và playlist trước khi mở video.
        timer = window.setTimeout(async () => {
          try {
            const [latest, playlist] = await Promise.all([
              broadcastApi.getById(broadcastId, requestingFacilityId),
              prepared.playlistId ? readPlaylist(prepared.playlistId) : null,
            ]);
            if (request !== generation) return;

            const current = readTodaySlots(latest, deviceId).find(
              (item) =>
                item.startsAt === slot.startsAt && item.source === slot.source,
            );
            if (!current || Date.now() >= current.endsAt) {
              setStatus("Lịch phát đã thay đổi hoặc hết hiệu lực.");
              return;
            }

            if (
              playlist &&
              playlistSignature(playlist) !== prepared.signature
            ) {
              setStatus("Danh sách phát đã thay đổi sau khi hẹn giờ.");
              return;
            }
            setStatus("");
            // Có clip thì hộp phát mở và HlsPlayer nhận src của clip đầu tiên.
            setClip({
              title: current.title,
              clips: prepared.clips,
              index: 0,
              endsAt: current.endsAt,
            });
          } catch (error) {
            if (request === generation) {
              setStatus(
                error instanceof Error
                  ? error.message
                  : "Không kiểm tra được lịch phát.",
              );
            }
          }
        }, delay);
      } catch (error) {
        if (request === generation) {
          setStatus(
            error instanceof Error
              ? error.message
              : "Không tải được lịch phát.",
          );
        }
      }
    }

    void loadSchedule();
    window.addEventListener(playbackChanged, loadSchedule);

    return () => {
      // Dọn timer và listener khi khung demo rời layout hoặc tài khoản thay đổi.
      generation += 1;
      window.clearTimeout(timer);
      window.removeEventListener(playbackChanged, loadSchedule);
    };
  }, [userId]);

  useEffect(() => {
    if (!clip) return;

    // Chuyển clip khi hết thời lượng đã cấu hình hoặc dừng khi hết khung phát.
    const remaining = Math.max(0, clip.endsAt - Date.now());
    const durationMs = clip.clips[clip.index].durationSeconds * 1000;
    const nextDelay =
      durationMs > 0 ? Math.min(remaining, durationMs) : remaining;
    const timer = window.setTimeout(() => {
      setClip((current) => (current === clip ? advanceClip(current) : current));
    }, nextDelay);
    return () => window.clearTimeout(timer);
  }, [clip]);

  return (
    <>
      {status && <div role="status">{status}</div>}

      <Modal
        open={Boolean(clip)}
        title={clip?.title}
        footer={null}
        width={800}
        onCancel={() => setClip(null)}>
        {/* Tự phát ở chế độ tắt tiếng để phù hợp chính sách autoplay của trình duyệt. */}
        {clip && (
          <HlsPlayer
            key={clip.index}
            src={clip.clips[clip.index].src}
            autoPlay
            muted
            onEnded={() =>
              setClip((current) =>
                current === clip ? advanceClip(current) : current,
              )
            }
          />
        )}
      </Modal>
    </>
  );
}
