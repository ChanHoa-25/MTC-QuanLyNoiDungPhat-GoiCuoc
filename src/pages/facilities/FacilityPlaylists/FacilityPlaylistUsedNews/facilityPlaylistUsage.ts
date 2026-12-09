import { broadcastApi } from "../../../../api/broadcastApi";
import {
  approvalLabels,
  broadcastLabels,
  mapStatusToUi,
  mapRepeatTypeToUi,
  repeatLabels,
} from "../../../../types/broadcast.types";
import type { BroadcastDetailResponseDto, BroadcastListResponseDto } from "../../../../types/broadcast.types";

export interface FacilityPlaylistUsage {
  id: string;
  code: string;
  title: string;
  newsType: string;
  approvalStatus: string;
  broadcastStatus?: string;
  repeatType?: string;
  startDay?: string;
  broadcastDate: string;
  broadcastTime: string;
  facilityName: string;
  createdBy: string;
}

const statusesWithPlayback = new Set([
  "Chưa phát", "Sắp tới lịch", "Đang phát", "Chờ phát", "Tạm ngưng", "Đã kết thúc", "Đã hủy",
]);

function scheduleDay(value?: string) {
  return value?.match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0];
}

function formatDay(day?: string) {
  return day?.split("-").reverse().join("/");
}

function mapUsage(item: BroadcastDetailResponseDto, summary: BroadcastListResponseDto): FacilityPlaylistUsage {
  const status = item.status?.trim();
  const mappedStatus = mapStatusToUi(status);
  const firstSchedule = [...(item.schedules ?? [])].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  )[0];
  const startDay = scheduleDay(firstSchedule?.startDate);
  const endDay = scheduleDay(firstSchedule?.endDate);
  const date = formatDay(startDay);
  const end = formatDay(endDay);
  const rawType = item.broadcastType?.trim() || "";
  const priority = item.isPriority || item.priority === 1 ||
    ["khẩn cấp", "ưu tiên", "tin ưu tiên"].includes(rawType.toLowerCase());
  const newsType = summary.broadcastTypeDisplay?.trim() ||
    (priority ? "Tin ưu tiên" : ["thường", "tin thường"].includes(rawType.toLowerCase())
      ? "Tin thường"
      : rawType || "Chưa xác định");

  return {
    id: item.id,
    code: item.broadcastCode || "—",
    title: item.broadcastName,
    newsType,
    approvalStatus: status === "Chờ duyệt" || status === "Từ chối duyệt"
      ? approvalLabels[mappedStatus.approvalStatus]
      : item.approvedAt || status === "Đã duyệt" || (status !== "Đã hủy" && statusesWithPlayback.has(status))
        ? "Đã duyệt"
        : "—",
    broadcastStatus: statusesWithPlayback.has(status) ? broadcastLabels[mappedStatus.broadcastStatus] : undefined,
    repeatType: firstSchedule?.repeatType ? repeatLabels[mapRepeatTypeToUi(firstSchedule.repeatType)] : undefined,
    startDay,
    broadcastDate: date ? (end && end !== date ? `${date} - ${end}` : date) : "—",
    broadcastTime: (firstSchedule?.timeSlots ?? [])
      .filter(({ startTime, endTime }) => startTime && endTime)
      .map(({ startTime, endTime }) => `${startTime.slice(0, 5)} - ${endTime.slice(0, 5)}`)
      .join(", ") || "—",
    facilityName: item.facilityName || summary.facilityName || "—",
    createdBy: summary.createdBy ? summary.createdByName?.trim() || "—" : "—",
  };
}

export async function loadFacilityPlaylistUsage(
  playlistId: string,
  organizationId: string,
  facilityId: string,
  requestingFacilityId: string | null | undefined,
  isCurrent: () => boolean,
): Promise<FacilityPlaylistUsage[]> {
  const candidates = new Map<string, BroadcastListResponseDto>();
  let lastPage = 1;

  for (let pageIndex = 1; pageIndex <= lastPage && isCurrent(); pageIndex++) {
    const page = await broadcastApi.getList({
      organizationId, facilityId, requestingFacilityId: requestingFacilityId || undefined,
      pageIndex, pageSize: 100,
    });
    if (!isCurrent()) return [];
    if (
      !Array.isArray(page?.items) || !Number.isInteger(page.totalPages) ||
      page.totalPages < 0 || page.pageIndex !== pageIndex ||
      (page.totalPages >= pageIndex && page.items.length === 0)
    ) throw new Error("API trả về danh sách bản tin không đầy đủ.");
    if (pageIndex === 1) lastPage = page.totalPages;

    for (const item of page.items) {
      if (item.organizationId === organizationId && item.facilityId === facilityId &&
          item.contentType?.trim().toLowerCase() === "playlist") {
        candidates.set(item.id, item);
      }
    }
  }

  const rows: FacilityPlaylistUsage[] = [];
  const summaries = [...candidates.values()];
  for (let offset = 0; offset < summaries.length && isCurrent(); offset += 6) {
    const batch = summaries.slice(offset, offset + 6);
    const details = await Promise.all(batch.map(({ id }) =>
      broadcastApi.getById(id, requestingFacilityId || undefined),
    ));
    if (!isCurrent()) return [];
    details.forEach((item, index) => {
      if (!item || item.id !== batch[index].id ||
          item.organizationId !== organizationId || item.facilityId !== facilityId) {
        throw new Error("Không xác nhận được phạm vi của một bản tin.");
      }
      if (item.playlistId === playlistId) rows.push(mapUsage(item, batch[index]));
    });
  }
  return rows;
}
