export interface SystemBroadcastReportItem {
  id: string;
  organizationName: string;

  audioBroadcastCount: number | null;
  electronicBroadcastCount: number | null;
  actualPlaybackCount: number | null;

  totalBroadcastCount: number;

  pendingCount: number;
  rejectedCount: number;
  notPlayingCount: number;
  scheduledCount: number;
  playingCount: number;
  pausedCount: number;
  waitingCount: number;
  finishedCount: number;
  cancelledCount: number;
  otherStatusCount: number;

  normalCount: number;
  priorityCount: number;
  otherTypeCount: number;
}

export interface SystemBroadcastReportFilters {
  organizationId: string;
}

export interface SystemBroadcastReportSummary extends Omit<
  SystemBroadcastReportItem,
  "id" | "organizationName"
> {}
