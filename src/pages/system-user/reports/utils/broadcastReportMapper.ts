import type { BroadcastListResponseDto } from "../../../../types/broadcast.types";
import type { OrganizationItem } from "../../../../api/organizationApi";

import type {
  SystemBroadcastReportItem,
  SystemBroadcastReportFilters,
  SystemBroadcastReportSummary,
} from "../types/broadcastReport.types";

function createEmptySummary(): SystemBroadcastReportSummary {
  return {
    audioBroadcastCount: null,
    electronicBroadcastCount: null,
    actualPlaybackCount: null,

    totalBroadcastCount: 0,

    pendingCount: 0,
    rejectedCount: 0,
    notPlayingCount: 0,
    scheduledCount: 0,
    playingCount: 0,
    pausedCount: 0,
    waitingCount: 0,
    finishedCount: 0,
    cancelledCount: 0,
    otherStatusCount: 0,

    normalCount: 0,
    priorityCount: 0,
    otherTypeCount: 0,
  };
}

function normalizeValue(value?: string | null): string {
  return (value ?? "").trim().normalize("NFC").toLowerCase();
}

function countBroadcastStatus(
  report: SystemBroadcastReportItem,
  status: string,
): void {
  switch (normalizeValue(status)) {
    case "chờ duyệt":
      report.pendingCount++;
      break;

    case "từ chối duyệt":
      report.rejectedCount++;
      break;

    case "chưa phát":
    case "đã duyệt":
      report.notPlayingCount++;
      break;

    case "sắp tới lịch":
      report.scheduledCount++;
      break;

    case "đang phát":
      report.playingCount++;
      break;

    case "tạm ngưng":
      report.pausedCount++;
      break;

    case "chờ phát":
      report.waitingCount++;
      break;

    case "đã kết thúc":
      report.finishedCount++;
      break;

    case "đã hủy":
      report.cancelledCount++;
      break;

    default:
      report.otherStatusCount++;
      break;
  }
}

function countBroadcastType(
  report: SystemBroadcastReportItem,
  broadcast: BroadcastListResponseDto,
): void {
  const broadcastType = normalizeValue(broadcast.broadcastType);

  const isPriority =
    broadcast.isPriority === true ||
    broadcast.priority === 1 ||
    broadcastType === "ưu tiên" ||
    broadcastType === "tin ưu tiên" ||
    broadcastType === "khẩn cấp";

  if (isPriority) {
    report.priorityCount++;
    return;
  }

  if (broadcastType === "thường" || broadcastType === "tin thường") {
    report.normalCount++;
    return;
  }

  report.otherTypeCount++;
}

export function mapSystemBroadcastReports(
  organizations: OrganizationItem[],
  broadcasts: BroadcastListResponseDto[],
  playbacks: { id: string; broadcastId: string }[] | null = null,
): SystemBroadcastReportItem[] {
  const reportMap = new Map<string, SystemBroadcastReportItem>();

  organizations.forEach((organization) => {
    reportMap.set(organization.id, {
      id: organization.id,
      organizationName: organization.organizationName,
      ...createEmptySummary(),
      actualPlaybackCount: playbacks === null ? null : 0,
    });
  });

  const processedBroadcastIds = new Set<string>();

  broadcasts.forEach((broadcast) => {
    if (processedBroadcastIds.has(broadcast.id)) {
      return;
    }

    const report = reportMap.get(broadcast.organizationId);

    if (!report) {
      return;
    }

    processedBroadcastIds.add(broadcast.id);

    report.totalBroadcastCount++;

    countBroadcastStatus(report, broadcast.status);
    countBroadcastType(report, broadcast);
  });

  if (playbacks !== null) {
    const organizationByBroadcast = new Map(
      broadcasts.map(({ id, organizationId }) => [id, organizationId]),
    );
    const countedPlaybackIds = new Set<string>();
    for (const playback of playbacks) {
      const organizationId = organizationByBroadcast.get(playback.broadcastId);
      const report = organizationId ? reportMap.get(organizationId) : undefined;
      if (report && report.actualPlaybackCount !== null && !countedPlaybackIds.has(playback.id)) {
        countedPlaybackIds.add(playback.id);
        report.actualPlaybackCount++;
      }
    }
  }

  return Array.from(reportMap.values());
}

export function filterSystemBroadcastReports(
  reports: SystemBroadcastReportItem[],
  filters: SystemBroadcastReportFilters,
): SystemBroadcastReportItem[] {
  if (!filters.organizationId || filters.organizationId === "all") {
    return reports;
  }

  return reports.filter((report) => report.id === filters.organizationId);
}

export function summarizeSystemBroadcastReports(
  reports: SystemBroadcastReportItem[],
): SystemBroadcastReportSummary {
  return reports.reduce<SystemBroadcastReportSummary>((summary, report) => {
    summary.totalBroadcastCount += report.totalBroadcastCount;

    summary.pendingCount += report.pendingCount;
    summary.rejectedCount += report.rejectedCount;
    summary.notPlayingCount += report.notPlayingCount;
    summary.scheduledCount += report.scheduledCount;
    summary.playingCount += report.playingCount;
    summary.pausedCount += report.pausedCount;
    summary.waitingCount += report.waitingCount;
    summary.finishedCount += report.finishedCount;
    summary.cancelledCount += report.cancelledCount;
    summary.otherStatusCount += report.otherStatusCount;

    summary.normalCount += report.normalCount;
    summary.priorityCount += report.priorityCount;
    summary.otherTypeCount += report.otherTypeCount;

    return summary;
  }, createEmptySummary());
}
