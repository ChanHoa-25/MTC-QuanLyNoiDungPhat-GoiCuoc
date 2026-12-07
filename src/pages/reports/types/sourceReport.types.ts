import type { Dayjs } from "dayjs";
import type { Facility } from "../../../types/facility.types";

export type SourceDetailKind = "media" | "templates" | "playlists";

export interface SourceDetailDates {
  startDate: Dayjs | null;
  startTime: Dayjs | null;
  endDate: Dayjs | null;
  endTime: Dayjs | null;
}

export interface SourceReportItem {
  id: string;
  facilityName: string;
  mediaCount: number;
}

export interface SourceReportMediaType {
  key: string;
  name: string;
}

export interface SourceReportCategory {
  id: string;
  name: string;
}

export interface SourceCategoryStatistic {
  facilityId: string;
  facilityName: string;
  categoryCounts: Record<string, number>;
  uncategorizedCount: number;
  mediaTypeStats: SourceMediaTypeStatistic[];
  mediaSizeCounts?: number[];
}

export interface SourceMediaTypeStatistic {
  key: string;
  name: string;
  count: number;
}

export interface SourceCircleStatistic {
  id: string;
  facilityName: string;
  value: number;
  color: string;
  backgroundColor: string;
}

export interface SourceMediaMetadata {
  mediaId: string;
  mediaName: string;
  facilityId: string;
  fileSize: number;
  durationSeconds: number | null;
}

export interface SourceReportResult {
  supportsDateTimeFilter: boolean;
  facilities: Facility[];
  mediaMetadata: SourceMediaMetadata[] | null;
  items: SourceReportItem[];
  categories: SourceReportCategory[];
  categoryStats: SourceCategoryStatistic[];
  mediaTypeStats: SourceMediaTypeStatistic[];
  circleStats: SourceCircleStatistic[];
}
