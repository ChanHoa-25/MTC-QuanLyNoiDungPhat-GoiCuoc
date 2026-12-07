import { useEffect, useState } from "react";
import { Alert, Button, Spin } from "antd";
import { isAxiosError } from "axios";
import { ChevronLeft, Info, MapPin } from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";

import { mediaApi } from "../../../api/mediaApi";
import type { MediaApiItem } from "../../../api/mediaApi";
import { playlistApi } from "../../../api/playlistApi";
import type { PlaylistItemResponse } from "../../../api/playlistApi";
import { reportApi } from "../../../api/reportApi";
import { templateApi } from "../../../api/templateApi";
import AppDatePicker from "../../../components/common/AppDatePicker";
import AppTable from "../../../components/common/AppTable";
import AppTimePicker from "../../../components/common/AppTimePicker";
import { ROUTES } from "../../../constants/route.constants";
import { useAuth } from "../../../contexts/AuthContext";
import { getTemplateMediaConfiguration } from "../../../utils/templateMapper";
import ReportMetricCard from "../components/ReportMetricCard/ReportMetricCard";
import type {
  SourceDetailKind,
  SourceDetailDates,
} from "../types/sourceReport.types";
import { durationLabel, fileSizeLabel } from "./SourcePerformance";
import "./SourceReportDetail.css";

type TemplateMediaStatus = "ready" | "forbidden" | "missing" | "error";

interface TemplateMediaRow {
  id: string;
  mediaName: string;
  fileSize: number | null;
  durationSeconds: number | null;
  status: TemplateMediaStatus;
}

interface PlaylistMediaRow {
  id: string;
  mediaId: string;
  mediaName: string;
  fileType: string;
  durationSeconds: number;
  fileSize: number | null;
  canViewDetail: boolean;
}

interface SourceDetailRecord {
  organizationId: string | null;
  facilityId: string | null;
  name: string;
  templateMedia?: TemplateMediaRow[];
  playlistMedia?: PlaylistMediaRow[];
}

type DetailResult =
  | {
      key: string;
      status: "ready";
      record: SourceDetailRecord;
      facilityName: string;
      mediaUsage?: {
        templates: number | null;
        playlists: number | null;
      };
    }
  | {
      key: string;
      status: "forbidden" | "missing" | "error";
    };

const SOURCE_NAMES: Record<SourceDetailKind, string> = {
  media: "Media",
  templates: "bản mẫu",
  playlists: "danh sách phát",
};

const PLAYBACK_METRICS = [
  "Tổng số lần phát",
  "Số thiết bị phát",
  "Số ngày phát",
];

const GUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";

function isSourceDetailKind(
  value: string | undefined,
): value is SourceDetailKind {
  return value === "media" || value === "templates" || value === "playlists";
}

function isValidMediaId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    GUID_REGEX.test(value) &&
    value.toLowerCase() !== EMPTY_GUID
  );
}

function getMediaErrorStatus(error: unknown): TemplateMediaStatus {
  const status = isAxiosError(error) ? error.response?.status : undefined;

  if (status === 403) {
    return "forbidden";
  }

  if (status === 404) {
    return "missing";
  }

  return "error";
}

function createUnavailableMediaRow(
  id: string,
  status: TemplateMediaStatus,
): TemplateMediaRow {
  return {
    id,
    mediaName:
      status === "forbidden"
        ? "Không có quyền xem Media"
        : status === "missing"
          ? "Không tìm thấy Media trong phạm vi được phép xem"
          : "Không thể tải thông tin Media",
    fileSize: null,
    durationSeconds: null,
    status,
  };
}

async function loadTemplateMedia(
  layoutConfigJson: string | null | undefined,
  organizationId: string | null,
): Promise<TemplateMediaRow[]> {
  const { mediaIds } = getTemplateMediaConfiguration(layoutConfigJson);

  if (!mediaIds?.length) {
    return [];
  }

  const responses = await Promise.allSettled(
    mediaIds.map((mediaId) => mediaApi.getById(mediaId)),
  );

  return responses.map((response, index) => {
    const mediaId = mediaIds[index];

    if (response.status === "rejected") {
      return createUnavailableMediaRow(
        mediaId,
        getMediaErrorStatus(response.reason),
      );
    }

    const media: MediaApiItem = response.value;

    if (
      media.id.toLowerCase() !== mediaId ||
      !organizationId ||
      media.organizationId !== organizationId
    ) {
      return createUnavailableMediaRow(mediaId, "forbidden");
    }

    return {
      id: media.id,
      mediaName: media.mediaName,
      fileSize: media.fileSize,
      durationSeconds: media.durationSeconds,
      status: "ready",
    };
  });
}

async function loadPlaylistMedia(
  items: PlaylistItemResponse[],
  organizationId: string | null,
): Promise<PlaylistMediaRow[]> {
  if (items.length === 0) {
    return [];
  }

  const uniqueMediaIds = [
    ...new Set(
      items
        .map((item) => item.mediaId)
        .filter(isValidMediaId)
        .map((id) => id.toLowerCase()),
    ),
  ];

  const responses = await Promise.allSettled(
    uniqueMediaIds.map((id) => mediaApi.getById(id)),
  );

  const mediaById = new Map<string, MediaApiItem>();

  responses.forEach((response, index) => {
    if (response.status !== "fulfilled") {
      return;
    }

    const media = response.value;
    const requestedId = uniqueMediaIds[index];

    if (
      media.id.toLowerCase() !== requestedId ||
      !organizationId ||
      media.organizationId !== organizationId
    ) {
      return;
    }

    mediaById.set(requestedId, media);
  });

  return items.map((item) => {
    const mediaId = item.mediaId.toLowerCase();
    const media = mediaById.get(mediaId);

    return {
      id: item.id,
      mediaId: item.mediaId,
      mediaName: item.mediaName,
      fileType: item.fileType || "—",
      durationSeconds: item.durationSeconds,
      fileSize: media?.fileSize ?? null,
      canViewDetail: isValidMediaId(item.mediaId),
    };
  });
}

async function loadSourceRecord(
  kind: SourceDetailKind,
  id: string,
): Promise<SourceDetailRecord> {
  if (kind === "media") {
    const media = await mediaApi.getById(id);

    return {
      name: media.mediaName,
      organizationId: media.organizationId,
      facilityId: media.facilityId,
    };
  }

  if (kind === "templates") {
    const template = await templateApi.getById(id);

    const templateMedia = await loadTemplateMedia(
      template.layoutConfigJson,
      template.organizationId,
    );

    return {
      name: template.templateName,
      organizationId: template.organizationId,
      facilityId: template.facilityId,
      templateMedia,
    };
  }

  const playlist = await playlistApi.getById(id);

  const playlistMedia = await loadPlaylistMedia(
    playlist.items,
    playlist.organizationId,
  );

  return {
    name: playlist.playlistName,
    organizationId: playlist.organizationId,
    facilityId: playlist.facilityId,
    playlistMedia,
  };
}

function SourceReportDetail() {
  const { kind, sourceId } = useParams();
  const { user } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const dates = useOutletContext<SourceDetailDates>();

  const [result, setResult] = useState<DetailResult | null>(null);

  const organizationId = user?.organizationId;
  const accountFacilityId = user?.facilityId ?? null;

  const key =
    `${organizationId ?? ""}:` +
    `${accountFacilityId ?? ""}:` +
    `${kind}:${sourceId}`;

  const validPath = isSourceDetailKind(kind) && Boolean(sourceId);

  const currentResult = result?.key === key ? result : null;

  const sourceName = isSourceDetailKind(kind)
    ? SOURCE_NAMES[kind]
    : "nguồn tin";

  useEffect(() => {
    if (!organizationId || !isSourceDetailKind(kind) || !sourceId) {
      return;
    }

    let active = true;

    Promise.all([
      loadSourceRecord(kind, sourceId),
      reportApi.getFacilityManagementReportFacilities(
        organizationId,
        accountFacilityId,
      ),
    ])
      .then(async ([record, facilities]) => {
        if (!active) return;

        const facility = facilities.find((item) => item.id === record.facilityId);

        if (record.organizationId !== organizationId || !facility) {
          setResult({ key, status: "forbidden" });
          return;
        }

        const detail: DetailResult = {
          key,
          status: "ready",
          record,
          facilityName: facility.facilityName,
        };

        setResult(detail);

        if (kind !== "media") return;

        const allowedIds = new Set(facilities.map((item) => item.id));
        const mediaId = sourceId.toLowerCase();

        const [templatesResult, playlistsResult] = await Promise.allSettled([
          templateApi.getAll({ organizationId }),
          playlistApi.getAll({ organizationId }),
        ]);

        if (!active) return;

        let templates: number | null = null;
        let playlists: number | null = null;

        if (templatesResult.status === "fulfilled") {
          const configs = templatesResult.value
            .filter(
              (item) =>
                item.organizationId === organizationId &&
                allowedIds.has(item.facilityId),
            )
            .map((item) => getTemplateMediaConfiguration(item.layoutConfigJson));

          if (configs.every((config) => config.mediaIds !== null)) {
            templates = configs.filter((config) =>
              config.mediaIds?.includes(mediaId),
            ).length;
          }
        }

        if (playlistsResult.status === "fulfilled") {
          playlists = playlistsResult.value.filter(
            (item) =>
              item.organizationId === organizationId &&
              allowedIds.has(item.facilityId) &&
              item.items.some((entry) => entry.mediaId.toLowerCase() === mediaId),
          ).length;
        }

        setResult({ ...detail, mediaUsage: { templates, playlists } });
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        const status = isAxiosError(error) ? error.response?.status : undefined;

        setResult({
          key,
          status:
            status === 403 ? "forbidden" : status === 404 ? "missing" : "error",
        });
      });

    return () => {
      active = false;
    };
  }, [organizationId, accountFacilityId, kind, sourceId, key]);

  const metrics =
    kind === "media"
      ? [
          ...PLAYBACK_METRICS,
          "Số bản mẫu sử dụng",
          "Số danh sách phát sử dụng",
          "Số bản tin sử dụng",
        ]
      : [...PLAYBACK_METRICS, "Số bản tin sử dụng"];

  const errorMessage =
    !validPath || currentResult?.status === "missing"
      ? "Không tìm thấy báo cáo nguồn tin."
      : !organizationId || currentResult?.status === "forbidden"
        ? "Bạn không có quyền xem báo cáo này."
        : currentResult?.status === "error"
          ? "Không thể tải chi tiết báo cáo nguồn tin."
          : null;

  const goBack = () => {
    if (state?.fromSourceReport === true) {
      navigate(-1);
    } else {
      navigate(ROUTES.REPORTS_SOURCE_OVERVIEW, { replace: true });
    }
  };

  const templateMedia =
    currentResult?.status === "ready"
      ? (currentResult.record.templateMedia ?? [])
      : [];

  const playlistMedia =
    currentResult?.status === "ready"
      ? (currentResult.record.playlistMedia ?? [])
      : [];

  const unavailableMediaCount = templateMedia.filter(
    (item) => item.status !== "ready",
  ).length;

  return (
    <section
      className="source-report__detail"
      data-kind={kind}
      aria-labelledby="source-detail-title">
      <header className="source-report__detail-header">
        <Button
          type="text"
          className="source-report__detail-back"
          icon={<ChevronLeft size={20} />}
          aria-label="Quay lại báo cáo nguồn tin"
          onClick={goBack}
        />

        <h1 id="source-detail-title">
          {currentResult?.status === "ready"
            ? `Báo cáo của ${currentResult.record.name} – ${currentResult.facilityName}`
            : `Chi tiết báo cáo ${sourceName}`}
        </h1>
      </header>

      {errorMessage ? (
        <Alert type="error" showIcon title={errorMessage} />
      ) : currentResult?.status === "ready" ? (
        <>
          <div
            className="source-report__filter source-report__detail-filter"
            aria-describedby="source-detail-playback-note">
            <div
              className="source-report__time-filter"
              role="group"
              aria-label="Thời gian bắt đầu">
              <span className="source-report__label">Thời gian bắt đầu</span>

              <div className="source-report__date-fields">
                <AppTimePicker
                  aria-label="Giờ bắt đầu"
                  format="HH:mm"
                  width="100%"
                  value={dates?.startTime}
                  disabled
                />

                <AppDatePicker
                  aria-label="Ngày bắt đầu"
                  width="100%"
                  value={dates?.startDate}
                  disabled
                />
              </div>
            </div>

            <div
              className="source-report__time-filter"
              role="group"
              aria-label="Thời gian kết thúc">
              <span className="source-report__label">Thời gian kết thúc</span>

              <div className="source-report__date-fields">
                <AppTimePicker
                  aria-label="Giờ kết thúc"
                  format="HH:mm"
                  width="100%"
                  value={dates?.endTime}
                  disabled
                />

                <AppDatePicker
                  aria-label="Ngày kết thúc"
                  width="100%"
                  value={dates?.endDate}
                  disabled
                />
              </div>
            </div>
          </div>

          <div className="source-report__detail-metrics" data-kind={kind}>
            {metrics.map((label, index) => (
              <ReportMetricCard
                key={label}
                label={label}
                value={
                  label === "Số bản mẫu sử dụng"
                    ? currentResult.mediaUsage?.templates ?? null
                    : label === "Số danh sách phát sử dụng"
                      ? currentResult.mediaUsage?.playlists ?? null
                      : null
                }
                tone={index < 3 ? "pink" : "yellow"}
                icon={<MapPin strokeWidth={1.6} />}
              />
            ))}
          </div>

          <section className="source-report__detail-table source-report__detail-table--schedule">
            <div className="source-report__detail-table-heading">
              <h2>Khung giờ phát Media</h2>

              <span id="source-detail-playback-note">
                Chưa có lịch sử phát. Bộ lọc thời gian phát hiện chưa sử dụng
                được.
              </span>
            </div>

            <AppTable
              rowKey="id"
              dataSource={[]}
              pagination={false}
              scroll={{ x: "max-content" }}
              locale={{
                emptyText: "Chưa có lịch sử phát theo khung giờ.",
              }}
              columns={[
                {
                  title: "STT",
                  key: "index",
                },
                {
                  title: "Khung giờ",
                  key: "hour",
                },
                {
                  title: "Số lần phát",
                  key: "count",
                },
                {
                  title: "Số thiết bị phát",
                  key: "devices",
                },
                {
                  title: "Nhóm thiết bị phát",
                  key: "groups",
                },
                {
                  title: "Cơ sở phát",
                  key: "facilities",
                },
              ]}
            />
          </section>

          {kind === "templates" && (
            <section className="source-report__detail-table">
              <h2>Danh sách Media</h2>

              {unavailableMediaCount > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  title={`Có ${unavailableMediaCount} Media chưa thể tải đầy đủ thông tin do thiếu quyền, đã bị xóa hoặc gặp lỗi kết nối.`}
                  style={{ marginBottom: 12 }}
                />
              )}

              <AppTable<TemplateMediaRow>
                rowKey="id"
                dataSource={templateMedia}
                pagination={false}
                scroll={{ x: "max-content" }}
                locale={{
                  emptyText: "Bản mẫu chưa có Media được gán vào các khu vực.",
                }}
                columns={[
                  {
                    title: "STT",
                    key: "index",
                    width: 64,
                    render: (_value, _record, index) => index + 1,
                  },
                  {
                    title: "Media",
                    dataIndex: "mediaName",
                    key: "media",
                    width: 180,
                  },
                  {
                    title: "Kích thước",
                    key: "fileSize",
                    width: 120,
                    render: (_value, item) =>
                      item.status === "ready" && item.fileSize !== null
                        ? fileSizeLabel(item.fileSize)
                        : "—",
                  },
                  {
                    title: "Thời lượng",
                    key: "duration",
                    width: 120,
                    render: (_value, item) =>
                      item.status === "ready"
                        ? durationLabel(item.durationSeconds)
                        : "—",
                  },
                  {
                    title: "Số lần đã phát",
                    key: "playbackCount",
                    width: 140,
                    render: () => "—",
                  },
                  {
                    title: "Số thiết bị đã phát",
                    key: "deviceCount",
                    width: 160,
                    render: () => "—",
                  },
                  {
                    title: "Chi tiết báo cáo",
                    key: "details",
                    width: 140,
                    align: "center",
                    render: (_value, item) =>
                      item.status === "ready" ? (
                        <Link
                          to={`${ROUTES.REPORTS_SOURCE_OVERVIEW}/media/${encodeURIComponent(item.id)}`}
                          state={{
                            fromSourceReport: true,
                          }}
                          aria-label={`Xem báo cáo Media ${item.mediaName}`}
                          title={`Xem báo cáo Media ${item.mediaName}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#e86b20",
                          }}>
                          <Info size={19} />
                        </Link>
                      ) : (
                        "—"
                      ),
                  },
                ]}
              />
            </section>
          )}

          {kind === "playlists" && (
            <section className="source-report__detail-table">
              <h2>Danh sách nguồn tin</h2>

              <AppTable<PlaylistMediaRow>
                key={sourceId}
                rowKey="id"
                dataSource={playlistMedia}
                scroll={{ x: "max-content" }}
                locale={{
                  emptyText: "Danh sách phát chưa có nguồn tin.",
                }}
                pagination={false}
                columns={[
                  {
                    title: "STT",
                    key: "index",
                    width: 65,
                    render: (_value, _record, index) => index + 1,
                  },
                  {
                    title: "Nguồn tin",
                    dataIndex: "mediaName",
                    key: "name",
                    width: 230,
                  },
                  {
                    title: "Loại",
                    dataIndex: "fileType",
                    key: "type",
                    width: 125,
                  },
                  {
                    title: "Kích thước",
                    key: "fileSize",
                    width: 125,
                    render: (_value, item) =>
                      item.fileSize !== null
                        ? fileSizeLabel(item.fileSize)
                        : "—",
                  },
                  {
                    title: "Thời lượng",
                    key: "duration",
                    width: 125,
                    render: (_value, item) =>
                      durationLabel(item.durationSeconds),
                  },
                  {
                    title: "Số lần đã phát",
                    key: "playbackCount",
                    width: 145,
                    align: "center",
                    render: () => "—",
                  },
                  {
                    title: "Số thiết bị đã phát",
                    key: "deviceCount",
                    width: 165,
                    align: "center",
                    render: () => "—",
                  },
                  {
                    title: "Chi tiết báo cáo",
                    key: "detail",
                    width: 145,
                    align: "center",
                    render: (_value, item) =>
                      item.canViewDetail ? (
                        <Link
                          to={`${ROUTES.REPORTS_SOURCE_OVERVIEW}/media/${encodeURIComponent(item.mediaId)}`}
                          state={{
                            fromSourceReport: true,
                          }}
                          aria-label={`Xem báo cáo ${item.mediaName}`}
                          title={`Xem báo cáo ${item.mediaName}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#e86b20",
                          }}>
                          <Info size={19} />
                        </Link>
                      ) : (
                        "—"
                      ),
                  },
                ]}
              />
            </section>
          )}
        </>
      ) : (
        <div className="source-report__detail-loading">
          <Spin />
        </div>
      )}
    </section>
  );
}

export default SourceReportDetail;
