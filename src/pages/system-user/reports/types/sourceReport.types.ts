export interface SystemSourceReportItem {
  id: string;
  organizationName: string;

  mediaPlaybackCount: number | null;
  templatePlaybackCount: number | null;
  relayChannelPlaybackCount: number | null;
  fmChannelPlaybackCount: number | null;

  playlistCount: number | null;
  playlistMediaCount: number | null;
  playlistTemplateCount: number | null;
  playlistRelayChannelCount: number | null;
  playlistFmChannelCount: number | null;
}

export interface SystemSourceReportFilters {
  organizationId: string;
}

export interface SystemSourceReportSummary extends Omit<
  SystemSourceReportItem,
  "id" | "organizationName"
> {}
