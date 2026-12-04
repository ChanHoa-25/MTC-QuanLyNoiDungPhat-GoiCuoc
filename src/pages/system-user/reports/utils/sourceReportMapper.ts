import type { OrganizationItem } from "../../../../api/organizationApi";
import type { PlaylistResponse } from "../../../../api/playlistApi";

import type {
  SystemSourceReportItem,
  SystemSourceReportFilters,
  SystemSourceReportSummary,
} from "../types/sourceReport.types";

const createEmptySummary = (): SystemSourceReportSummary => ({
  mediaPlaybackCount: null,
  templatePlaybackCount: null,
  relayChannelPlaybackCount: null,
  fmChannelPlaybackCount: null,

  playlistCount: 0,
  playlistMediaCount: 0,
  playlistTemplateCount: null,
  playlistRelayChannelCount: null,
  playlistFmChannelCount: null,
});

export const mapSystemSourceReports = (
  organizations: OrganizationItem[],
  playlists: PlaylistResponse[],
): SystemSourceReportItem[] => {
  const reportMap = new Map<string, SystemSourceReportItem>();

  organizations.forEach((organization) => {
    reportMap.set(organization.id, {
      id: organization.id,
      organizationName: organization.organizationName,
      ...createEmptySummary(),
    });
  });

  const processedPlaylistIds = new Set<string>();

  playlists.forEach((playlist) => {
    if (processedPlaylistIds.has(playlist.id)) {
      return;
    }

    processedPlaylistIds.add(playlist.id);

    const report = reportMap.get(playlist.organizationId);

    if (!report) {
      return;
    }

    report.playlistCount = (report.playlistCount ?? 0) + 1;

    if (!Array.isArray(playlist.items)) {
      report.playlistMediaCount = null;
      return;
    }

    if (report.playlistMediaCount !== null) {
      report.playlistMediaCount += playlist.items.filter((item) =>
        Boolean(item.mediaId),
      ).length;
    }
  });

  return Array.from(reportMap.values());
};

export const filterSystemSourceReports = (
  reports: SystemSourceReportItem[],
  filters: SystemSourceReportFilters,
): SystemSourceReportItem[] => {
  if (!filters.organizationId || filters.organizationId === "all") {
    return reports;
  }

  return reports.filter((report) => report.id === filters.organizationId);
};

const sumNullable = (
  current: number | null,
  next: number | null,
): number | null => {
  if (current === null || next === null) {
    return null;
  }

  return current + next;
};

export const summarizeSystemSourceReports = (
  reports: SystemSourceReportItem[],
): SystemSourceReportSummary => {
  return reports.reduce<SystemSourceReportSummary>(
    (summary, report) => ({
      mediaPlaybackCount: sumNullable(
        summary.mediaPlaybackCount,
        report.mediaPlaybackCount,
      ),

      templatePlaybackCount: sumNullable(
        summary.templatePlaybackCount,
        report.templatePlaybackCount,
      ),

      relayChannelPlaybackCount: sumNullable(
        summary.relayChannelPlaybackCount,
        report.relayChannelPlaybackCount,
      ),

      fmChannelPlaybackCount: sumNullable(
        summary.fmChannelPlaybackCount,
        report.fmChannelPlaybackCount,
      ),

      playlistCount: sumNullable(summary.playlistCount, report.playlistCount),

      playlistMediaCount: sumNullable(
        summary.playlistMediaCount,
        report.playlistMediaCount,
      ),

      playlistTemplateCount: sumNullable(
        summary.playlistTemplateCount,
        report.playlistTemplateCount,
      ),

      playlistRelayChannelCount: sumNullable(
        summary.playlistRelayChannelCount,
        report.playlistRelayChannelCount,
      ),

      playlistFmChannelCount: sumNullable(
        summary.playlistFmChannelCount,
        report.playlistFmChannelCount,
      ),
    }),
    createEmptySummary(),
  );
};
