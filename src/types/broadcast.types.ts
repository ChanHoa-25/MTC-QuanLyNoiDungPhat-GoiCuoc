import dayjs from "dayjs";
import type { ApiResponse } from "./api.types";

export type BroadcastType = "priority" | "normal";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type BroadcastStatus =
  | "playing"
  | "paused"
  | "waiting"
  | "finished"
  | "not-playing"
  | "scheduled"
  | "cancelled";

export type RepeatType = "none" | "daily" | "weekly" | "monthly";

export interface BroadcastSource {
  id: string;
  name: string;
  description?: string;
  qualities: Array<"4K" | "2K" | "FHD" | "HD">;
  duration: string;
}

export interface BroadcastFacility {
  id: string;
  name: string;
  active: boolean;
}

export interface BroadcastDevice {
  id: string;
  name: string;
  facility: string;
  address: string;
}

export interface BroadcastTimeSlot {
  startTime: string;
  endTime: string;
  times: number;
}

export interface BroadcastItem {
  id: string;
  code: string;
  title: string;
  type: BroadcastType;
  approvalStatus: ApprovalStatus;
  broadcastStatus: BroadcastStatus;
  repeatType: RepeatType;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  facility: string;
  creator: string;
  isChildFacility: boolean;
  category?: string;
  sourceType?: string;
  sourceName?: string;
  rejectReason?: string;

  facilityDisplay?: "tags" | "devices";
  facilities?: BroadcastFacility[];
  devices?: BroadcastDevice[];

  sources?: BroadcastSource[];

  broadcastMode?: string;
  timeSlots?: BroadcastTimeSlot[];
  repeatDays?: string[];

  canEdit?: boolean;
  canDelete?: boolean;
  canApprove?: boolean;
  canReject?: boolean;
  canCancel?: boolean;
  canPause?: boolean;
  canResume?: boolean;
}

export const typeLabels: Record<BroadcastType, string> = {
  priority: "Tin ưu tiên",
  normal: "Tin thường",
};

export const approvalLabels: Record<ApprovalStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối duyệt",
};

export const broadcastLabels: Record<BroadcastStatus, string> = {
  playing: "Đang phát",
  paused: "Tạm ngưng",
  waiting: "Chờ phát",
  finished: "Đã kết thúc",
  "not-playing": "Chưa phát",
  scheduled: "Sắp tới lịch",
  cancelled: "Đã hủy",
};

export const repeatLabels: Record<RepeatType, string> = {
  none: "Không lặp",
  daily: "Hằng ngày",
  weekly: "Ngày trong tuần",
  monthly: "Ngày trong tháng",
};

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageIndex: number;
  pageSize: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface BroadcastListResponseDto {
  id: string;
  broadcastCode: string;
  broadcastName: string;
  description: string | null;
  broadcastType: string;
  broadcastTypeDisplay?: string | null;
  priority: number;
  status: string;
  contentType: string;
  playMode?: BroadcastPlayMode | null;
  broadcastForm?: BroadcastForm | null;
  organizationId: string;
  facilityId: string;
  facilityName: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  createdAt: string;
  totalSchedules: number;
  broadcastDates?: string | null;
  broadcastTimes?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canReject: boolean;
  canCancel: boolean;
  canPause: boolean;
  canResume: boolean;
  isFromParent: boolean;
  isPriority: boolean;
}

export interface BroadcastTimeSlotDto {
  id?: string;
  broadcastScheduleId?: string;
  startTime: string;
  endTime: string;
  durationSeconds?: number;
  repeatCount?: number;
}

export interface BroadcastDeviceDto {
  id?: string;
  broadcastScheduleId?: string;
  deviceId: string;
  deviceName?: string | null;
  deviceCode?: string | null;
  deviceStatus?: string;
  isPreempted?: boolean;
  preemptedByBroadcastId?: string | null;
}

export interface BroadcastScheduleDto {
  id: string;
  broadcastId: string;
  startDate: string;
  endDate: string;
  repeatType: string;
  repeatDays?: string | null;
  isLocked?: boolean;
  timeSlots: BroadcastTimeSlotDto[];
  devices: BroadcastDeviceDto[];
}

export interface BroadcastDetailResponseDto {
  id: string;
  broadcastCode: string;
  broadcastName: string;
  description: string | null;
  broadcastType: string;
  priority: number;
  status: string;
  rejectionReason: string | null;
  contentType: string;
  playMode?: BroadcastPlayMode | null;
  broadcastForm?: BroadcastForm | null;
  mediaId: string | null;
  mediaName: string | null;
  playlistId: string | null;
  playlistName: string | null;
  organizationId: string;
  facilityId: string;
  facilityName: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  createdAt: string;
  updatedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canReject: boolean;
  canCancel: boolean;
  canPause: boolean;
  canResume: boolean;
  isFromParent: boolean;
  isPriority: boolean;
  schedules: BroadcastScheduleDto[];
}

export interface CreateBroadcastTimeSlotDto {
  startTime: string;
  endTime: string;
  durationSeconds?: number;
  repeatCount?: number;
}

export interface CreateBroadcastScheduleDto {
  startDate: string;
  endDate: string;
  repeatType?: string | null;
  repeatDays?: string | null;
  overwrite?: boolean;
  timeSlots: CreateBroadcastTimeSlotDto[];
  deviceIds?: string[];
}

export interface CreateBroadcastDto {
  broadcastCode?: string | null;
  broadcastName: string;
  description?: string | null;
  broadcastType?: string | null;
  priority?: number;
  contentType: string;
  mediaId?: string | null;
  playlistId?: string | null;
  organizationId: string;
  facilityId: string;
  playMode?: BroadcastPlayMode | null;
  overwrite?: boolean;
  schedules?: CreateBroadcastScheduleDto[];
  createdBy?: string | null;
}
export interface UpdateBroadcastDto {
  broadcastName: string;
  description?: string | null;
  broadcastType?: string | null;
  priority?: number;
  playMode?: BroadcastPlayMode | null;
  contentType: string;
  mediaId?: string | null;
  playlistId?: string | null;
  schedules?: CreateBroadcastScheduleDto[];
}
export interface ApproveBroadcastDto {
  approvedBy?: string;
  overwrite?: boolean;
}

export interface RejectBroadcastDto {
  rejectionReason: string;
  rejectedBy?: string;
}

export interface CancelBroadcastDto {
  reason?: string;
}

export interface PauseBroadcastDto {
  reason?: string;
}

export interface CheckConflictRequestDto {
  organizationId: string;
  facilityId: string;
  deviceIds?: string[];
  startDate: string;
  endDate: string;
  repeatType?: string | null;
  repeatDays?: string | null;
  timeSlots: CreateBroadcastTimeSlotDto[];
  excludeBroadcastId?: string;
}

export interface ConflictingBroadcastItemDto {
  broadcastId: string;
  broadcastCode: string;
  broadcastName: string;
  broadcastType: string;
  priority: number;
  deviceId: string;
  deviceName?: string;
  deviceCode?: string;
  facilityName?: string;
  startTime: string;
  endTime: string;
  conflictStartDate: string;
  conflictEndDate: string;
  conflictDurationMinutes: number;
  nearestConflictTime?: string | null;
  nearestConflictDurationMinutes?: number;
}

export interface ConflictCheckResultDto {
  hasConflict: boolean;
  broadcastMode: string;
  facilityName?: string;
  summaryMessage: string;
  totalConflictingBroadcasts: number;
  conflictingBroadcasts: ConflictingBroadcastItemDto[];
}

export interface GetBroadcastListParams {
  facilityId?: string;
  organizationId?: string;
  status?: string;
  broadcastType?: string;
  search?: string;
  pageIndex?: number;
  pageSize?: number;
  requestingFacilityId?: string;
  deviceId?: string;
  startDateFrom?: string;
  startDateTo?: string;
  fromDate?: string;
  toDate?: string;
  broadcastForm?: BroadcastForm;
}
export interface UpdateBroadcastScheduleDto {
  startDate?: string;
  endDate?: string;
  repeatType?: string | null;
  repeatDays?: string | null;
  overwrite?: boolean;
  timeSlots?: CreateBroadcastTimeSlotDto[];
  deviceIds?: string[];
}

export type BroadcastPlayMode =
  | "Phát theo lịch"
  | "Phát ngay sau khi phê duyệt";

export type BroadcastForm = "Bản tin nhanh" | "Bản tin tiêu chuẩn";

export type BroadcastContentType = "File" | "Playlist";
export type BroadcastListApiResponse = ApiResponse<
  PagedResult<BroadcastListResponseDto>
>;
export type BroadcastDetailApiResponse =
  ApiResponse<BroadcastDetailResponseDto>;
export type ConflictCheckApiResponse = ApiResponse<ConflictCheckResultDto>;

// Helper functions for mapping between Backend DTOs and Frontend models
export function mapStatusToUi(backendStatus?: string | null): {
  approvalStatus: ApprovalStatus;
  broadcastStatus: BroadcastStatus;
} {
  switch (backendStatus) {
    case "Chờ duyệt":
      return { approvalStatus: "pending", broadcastStatus: "waiting" };
    case "Từ chối duyệt":
      return { approvalStatus: "rejected", broadcastStatus: "not-playing" };
    case "Đã duyệt":
    case "Chưa phát":
      return { approvalStatus: "approved", broadcastStatus: "not-playing" };
    case "Sắp tới lịch":
      return { approvalStatus: "approved", broadcastStatus: "scheduled" };
    case "Đang phát":
      return { approvalStatus: "approved", broadcastStatus: "playing" };
    case "Chờ phát":
      return { approvalStatus: "approved", broadcastStatus: "waiting" };
    case "Tạm ngưng":
      return { approvalStatus: "approved", broadcastStatus: "paused" };
    case "Đã kết thúc":
      return { approvalStatus: "approved", broadcastStatus: "finished" };
    case "Đã hủy":
      return { approvalStatus: "approved", broadcastStatus: "cancelled" };
    default:
      return { approvalStatus: "pending", broadcastStatus: "waiting" };
  }
}

export function mapBroadcastTypeToUi(
  type?: string | null,
  priority?: number | null,
): BroadcastType {
  if (type === "Khẩn cấp" || type === "Ưu tiên" || priority === 1) return "priority";
  return "normal";
}

export function mapRepeatTypeToUi(repeat?: string | null): RepeatType {
  switch (repeat?.trim().toLocaleLowerCase("vi")) {
    case "hàng ngày":
    case "lặp hàng ngày":
      return "daily";
    case "hàng tuần":
    case "theo tuần":
    case "lặp theo tuần":
      return "weekly";
    case "hàng tháng":
    case "theo tháng":
    case "lặp theo tháng":
      return "monthly";
    case "Không lặp":
    default:
      return "none";
  }
}

export interface BroadcastListItem extends BroadcastItem {
  broadcastTimes?: string;
  scheduleRepeatType?: RepeatType;
}

function parseBroadcastListDate(value?: string): string {
  const match = value?.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}

export function mapDtoToBroadcastItem(
  dto: BroadcastListResponseDto,
): BroadcastListItem {
  const { approvalStatus, broadcastStatus } = mapStatusToUi(dto.status);
  const [startDate, endDate] = dto.broadcastDates?.split(" - ") ?? [];
  const broadcastTimes = dto.broadcastTimes?.trim();
  return {
    id: dto.id,
    code: dto.broadcastCode || "",
    title: dto.broadcastName || "",
    type: mapBroadcastTypeToUi(dto.broadcastType, dto.priority),
    approvalStatus,
    broadcastStatus,
    repeatType: "none",
    startDate: parseBroadcastListDate(startDate),
    endDate: parseBroadcastListDate(endDate),
    startTime: "",
    endTime: "",
    broadcastTimes: broadcastTimes && broadcastTimes !== "-" ? broadcastTimes : undefined,
    facility: dto.facilityName || "",
    creator: dto.createdBy ? dto.createdByName?.trim() || "-" : "-",
    isChildFacility: dto.isFromParent,
    sourceType: dto.contentType,
    canEdit: dto.canEdit,
    canDelete: dto.canDelete,
    canApprove: dto.canApprove,
    canReject: dto.canReject,
    canCancel: dto.canCancel,
    canPause: dto.canPause,
    canResume: dto.canResume,
  };
}

export interface BroadcastDetailItem extends BroadcastItem {
  schedules: BroadcastScheduleDto[];
}

export function mapDetailDtoToBroadcastItem(
  dto: BroadcastDetailResponseDto,
): BroadcastDetailItem {
  const { approvalStatus, broadcastStatus } = mapStatusToUi(dto.status);
  const schedules = (dto.schedules ?? []).slice().sort(
    (a, b) => Date.parse(a.startDate) - Date.parse(b.startDate),
  );
  const firstSchedule = schedules[0];
  const devices = new Map(
    schedules.flatMap((schedule) => schedule.devices ?? []).map((device) => [device.deviceId, device]),
  );
  const sourceName = dto.mediaName || dto.playlistName || undefined;
  const sourceId = dto.mediaId || dto.playlistId;
  const firstSlot = firstSchedule?.timeSlots?.[0];

  return {
    id: dto.id,
    code: dto.broadcastCode || "",
    title: dto.broadcastName || "",
    type: mapBroadcastTypeToUi(dto.broadcastType, dto.priority),
    approvalStatus,
    broadcastStatus,
    repeatType: firstSchedule
      ? mapRepeatTypeToUi(firstSchedule.repeatType)
      : "none",
    startDate: firstSchedule?.startDate ? dayjs(firstSchedule.startDate).format("YYYY-MM-DD") : "",
    endDate: firstSchedule?.endDate ? dayjs(firstSchedule.endDate).format("YYYY-MM-DD") : "",
    startTime: firstSlot?.startTime ? firstSlot.startTime.slice(0, 5) : "",
    endTime: firstSlot?.endTime ? firstSlot.endTime.slice(0, 5) : "",
    facility: dto.facilityName || "",
    creator: "-",
    isChildFacility: dto.isFromParent,
    sourceType: dto.contentType,
    sourceName,
    sources: sourceId && sourceName
      ? [{ id: sourceId, name: sourceName, qualities: [], duration: "-" }]
      : [],
    broadcastMode: dto.playMode || undefined,
    schedules,
    rejectReason: dto.rejectionReason || undefined,
    devices: Array.from(devices.values(), (device) => ({
      id: device.deviceId,
      name: device.deviceName || device.deviceCode || "—",
      facility: "",
      address: "",
    })),
    timeSlots:
      firstSchedule?.timeSlots?.map((t) => ({
        startTime: t.startTime ? t.startTime.slice(0, 5) : "",
        endTime: t.endTime ? t.endTime.slice(0, 5) : "",
        times: t.repeatCount ?? 1,
      })) || [],
    canEdit: dto.canEdit,
    canDelete: dto.canDelete,
    canApprove: dto.canApprove,
    canReject: dto.canReject,
    canCancel: dto.canCancel,
    canPause: dto.canPause,
    canResume: dto.canResume,
  };
}
