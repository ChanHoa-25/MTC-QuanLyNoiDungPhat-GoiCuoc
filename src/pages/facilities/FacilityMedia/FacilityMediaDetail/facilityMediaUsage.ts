import { broadcastApi } from "../../../../api/broadcastApi";
import { playlistApi } from "../../../../api/playlistApi";
import type { BroadcastItem } from "../../../../components/media/MediaBroadcastList/MediaBroadcastList";
import type { SharedFacility } from "../../../../components/media/MediaSharedFacilities/MediaSharedFacilities";
import type { BroadcastDetailResponseDto, BroadcastListResponseDto } from "../../../../types/broadcast.types";

const playbackStates = new Set([
  "Chưa phát", "Sắp tới lịch", "Đang phát", "Chờ phát", "Tạm ngưng", "Đã kết thúc", "Đã hủy",
]);

export function mapSharedFacilities(names: string[]): SharedFacility[] {
  return names
    .filter((name) => typeof name === "string" && name.trim())
    .map((name, index) => ({ id: String(index), facilityName: name.trim(), sharedAt: null }));
}

function toRow(item: BroadcastDetailResponseDto, summary: BroadcastListResponseDto): BroadcastItem {
  const status = item.status?.trim() || "";
  const first = [...(item.schedules ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const label = item.broadcastType?.trim().toLowerCase();
  const isPriority = item.isPriority || item.priority === 1 ||
    label === "tin ưu tiên" || label === "ưu tiên" || label === "khẩn cấp";

  return {
    id: item.id,
    name: item.broadcastName,
    type: isPriority ? "Tin ưu tiên" : "Tin thường",
    approvalStatus: ["Chờ duyệt", "Từ chối duyệt"].includes(status)
      ? status
      : item.approvedAt || status === "Đã duyệt" || (status !== "Đã hủy" && playbackStates.has(status)) ? "Đã duyệt" : "-",
    playStatus: playbackStates.has(status) ? status : "-",
    startDate: first?.startDate?.slice(0, 10) || null,
    endDate: first?.endDate?.slice(0, 10) || null,
    broadcastTime: (first?.timeSlots ?? []).map((slot) => `${slot.startTime.slice(0, 5)} - ${slot.endTime.slice(0, 5)}`).join(", ") || "-",
    location: item.facilityName || summary.facilityName || "-",
  };
}

export async function loadFacilityMediaBroadcasts(
  mediaId: string,
  organizationId: string,
  facilityId: string,
  requestingFacilityId: string | null | undefined,
  isCurrent: () => boolean,
): Promise<BroadcastItem[]> {
  const summaries = new Map<string, BroadcastListResponseDto>();
  let lastPage = 1;
  for (let pageIndex = 1; pageIndex <= lastPage && isCurrent(); pageIndex++) {
    const page = await broadcastApi.getList({
      organizationId, facilityId, requestingFacilityId: requestingFacilityId || undefined,
      pageIndex, pageSize: 100,
    });
    if (!isCurrent()) return [];
    if (!Array.isArray(page?.items) || !Number.isInteger(page.totalPages) ||
        page.totalPages < 0 || page.pageIndex !== pageIndex ||
        (page.totalPages >= pageIndex && page.items.length === 0)) {
      throw new Error("Danh sách bản tin trả về không đầy đủ.");
    }
    if (pageIndex === 1) lastPage = page.totalPages;
    for (const item of page.items) {
      if (item.id && item.organizationId === organizationId && item.facilityId === facilityId) {
        summaries.set(item.id, item);
      }
    }
  }

  const playlists = new Map<string, Promise<boolean>>();
  const usesPlaylist = (playlistId: string): Promise<boolean> => {
    let result = playlists.get(playlistId);
    if (!result) {
      result = playlistApi.getById(playlistId).then((playlist) => {
        if (playlist?.id !== playlistId || playlist.organizationId !== organizationId || !Array.isArray(playlist.items)) {
          throw new Error("Không xác nhận được dữ liệu danh sách phát.");
        }
        return playlist.items.some((item) => item.mediaId === mediaId);
      });
      playlists.set(playlistId, result);
    }
    return result;
  };

  const rows: BroadcastItem[] = [];
  const candidates = [...summaries.values()];
  for (let i = 0; i < candidates.length && isCurrent(); i += 6) {
    const batch = candidates.slice(i, i + 6);
    const detail = await Promise.all(batch.map(({ id }) => broadcastApi.getById(id, requestingFacilityId || undefined)));
    if (!isCurrent()) return [];
    const found = await Promise.all(detail.map(async (item, index) => {
      const summary = batch[index];
      if (item?.id !== summary.id || item.organizationId !== organizationId || item.facilityId !== facilityId) {
        throw new Error("Không xác nhận được phạm vi của bản tin.");
      }
      if (item.mediaId === mediaId || (item.playlistId && await usesPlaylist(item.playlistId))) {
        return toRow(item, summary);
      }
      return null;
    }));
    if (!isCurrent()) return [];
    for (const row of found) if (row) rows.push(row);
  }
  return rows;
}
