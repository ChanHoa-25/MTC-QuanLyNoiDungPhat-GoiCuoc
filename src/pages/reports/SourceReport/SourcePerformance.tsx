import { useEffect, useState } from "react";
import { Alert, Empty } from "antd";
import type { ColumnsType } from "antd/es/table";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Info } from "lucide-react";

import { playlistApi } from "../../../api/playlistApi";
import type { PlaylistResponse } from "../../../api/playlistApi";
import { templateApi } from "../../../api/templateApi";
import type { TemplateResponse } from "../../../api/templateApi";
import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import { ROUTES } from "../../../constants/route.constants";
import { getTemplateMediaConfiguration } from "../../../utils/templateMapper";
import type { SourceDetailKind, SourceMediaMetadata } from "../types/sourceReport.types";

interface SourcePerformanceProps {
  organizationId: string;
  selectedFacility: string;
  facilities: ReadonlyMap<string, string>;
  media: SourceMediaMetadata[] | null;
  mediaLoading: boolean;
}

interface ContentRow {
  id: string;
  name: string;
  metadata: { label: string; value: string | number }[];
}

interface ContentTableProps {
  title: string;
  nameLabel: string;
  rows: ContentRow[];
  metadataLabels: string[];
  playbackLabels: string[];
  kind: SourceDetailKind;
  loading?: boolean;
  unavailable?: string;
  note: string;
}

type ListResult<T> =
  | { status: "loading" }
  | { status: "ready"; data: T[] }
  | { status: "forbidden" }
  | { status: "error" };

const UNAVAILABLE = "—";
const PLAYBACK_UNAVAILABLE = "Chưa có dữ liệu từ Backend";
const COMMON_PLAYBACK_LABELS = ["Số lần phát", "Số thiết bị phát"];
const MEDIA_PLAYBACK_LABELS = [
  ...COMMON_PLAYBACK_LABELS,
  "Số cơ sở phát",
  "Số nhóm thiết bị phát",
];

export function durationLabel(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return UNAVAILABLE;
  }

  const value = Math.floor(seconds);
  return [Math.floor(value / 3600), Math.floor(value / 60) % 60, value % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function fileSizeLabel(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return UNAVAILABLE;

  const unit = bytes >= 1_000_000_000
    ? { label: "GB", divisor: 1_000_000_000 }
    : bytes >= 1_000_000
      ? { label: "MB", divisor: 1_000_000 }
      : bytes >= 1_000
        ? { label: "KB", divisor: 1_000 }
        : { label: "B", divisor: 1 };

  return `${(bytes / unit.divisor).toLocaleString("vi-VN", {
    maximumFractionDigits: 2,
  })} ${unit.label}`;
}

function ContentTable({
  title,
  nameLabel,
  rows,
  metadataLabels,
  playbackLabels,
  kind,
  loading,
  unavailable,
  note,
}: ContentTableProps) {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const pageSize = 10;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  const columns: ColumnsType<ContentRow> = [
    {
      title: "STT",
      key: "index",
      width: 62,
      align: "center",
      render: (_value, _record, index) => (currentPage - 1) * pageSize + index + 1,
    },
    { title: nameLabel, dataIndex: "name", key: "name", width: 215 },
    ...metadataLabels.map((label, index) => ({
      title: label,
      key: label,
      width: 120,
      render: (_value: unknown, row: ContentRow) => row.metadata[index]?.value ?? UNAVAILABLE,
    })),
    ...playbackLabels.map((label) => ({
      title: label,
      key: label,
      width: 135,
      render: () => <span aria-label={PLAYBACK_UNAVAILABLE}>{UNAVAILABLE}</span>,
    })),
    {
      title: "Chi tiết báo cáo",
      key: "detail",
      width: 125,
      align: "center",
      render: (_value, row) => (
        <AppTableActions
          actions={[{
            key: "detail",
            icon: <Info size={20} color="#f26d21" />,
            tooltip: `Xem chi tiết ${row.name}`,
            onClick: () => navigate(
              `${ROUTES.REPORTS_SOURCE_OVERVIEW}/${kind}/${encodeURIComponent(row.id)}`,
              { state: { fromSourceReport: true } },
            ),
          }]}
        />
      ),
    },
  ];

  return (
    <section className="source-report__table">
      <h2>{title}</h2>
      <p className="source-report__section-note">{note}</p>

      {unavailable ? (
        <Alert type="info" showIcon title={unavailable} />
      ) : (
        <AppTable<ContentRow>
          columns={columns}
          rowKey="id"
          dataSource={rows}
          loading={loading}
          scroll={{ x: "max-content" }}
          pagination={{
            current: currentPage,
            pageSize,
            total: rows.length,
            onChange: setPage,
          }}
          locale={{ emptyText: "Không có dữ liệu trong phạm vi đang xem" }}
        />
      )}

    </section>
  );
}

function loadCatalog<T>(
  request: Promise<T[]>,
  onResult: (result: ListResult<T>) => void,
) {
  return request
    .then((data) => onResult({ status: "ready", data }))
    .catch((error: unknown) => {
      const forbidden = isAxiosError(error) && error.response?.status === 403;
      onResult({ status: forbidden ? "forbidden" : "error" });
    });
}

function SourcePerformance({
  organizationId,
  selectedFacility,
  facilities,
  media,
  mediaLoading,
}: SourcePerformanceProps) {
  const [templates, setTemplates] = useState<ListResult<TemplateResponse>>({
    status: "loading",
  });
  const [playlists, setPlaylists] = useState<ListResult<PlaylistResponse>>({
    status: "loading",
  });

  useEffect(() => {
    let active = true;
    void loadCatalog(templateApi.getAll({ organizationId }), (result) => {
      if (active) setTemplates(result);
    });
    void loadCatalog(playlistApi.getAll({ organizationId }), (result) => {
      if (active) setPlaylists(result);
    });

    return () => {
      active = false;
    };
  }, [organizationId]);

  const mediaRows: ContentRow[] = (media ?? [])
    .filter((item) => facilities.has(item.facilityId))
    .map((item) => ({
      id: item.mediaId,
      name: item.mediaName,
      metadata: [
        { label: "Kích thước", value: fileSizeLabel(item.fileSize) },
        { label: "Thời lượng", value: durationLabel(item.durationSeconds) },
      ],
    }));

  const templateRows: ContentRow[] =
    templates.status === "ready"
      ? templates.data
          .filter(
            (item) =>
              item.organizationId === organizationId &&
              facilities.has(item.facilityId),
          )
          .map((item) => {
            const config = getTemplateMediaConfiguration(item.layoutConfigJson);

            return {
              id: item.id,
              name: item.templateName,
              metadata: [
                {
                  label: "Tỷ lệ màn hình",
                  value:
                    item.width > 0 && item.height > 0
                      ? `${item.width}:${item.height}`
                      : UNAVAILABLE,
                },
                { label: "Số Media", value: config.mediaIds?.length ?? UNAVAILABLE },
                { label: "Thời lượng", value: config.duration ?? UNAVAILABLE },
              ],
            };
          })
      : [];

  const playlistRows: ContentRow[] = playlists.status === "ready"
    ? playlists.data
        .filter((item) => item.organizationId === organizationId && facilities.has(item.facilityId))
        .map((item) => ({
          id: item.id,
          name: item.playlistName,
          metadata: [
            { label: "Số Media", value: item.items.length },
            { label: "Thời lượng", value: durationLabel(item.totalDurationSeconds) },
          ],
        }))
    : [];

  return (
    <>
      <div className="source-report__performance-charts">
        <section className="source-report__chart">
          <h2>Số Media phát theo khung giờ</h2>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={PLAYBACK_UNAVAILABLE} />
        </section>
        <section className="source-report__chart">
          <h2>Số Media phát theo thời gian</h2>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={PLAYBACK_UNAVAILABLE} />
        </section>
      </div>

      <ContentTable
        key={`media:${selectedFacility}:${mediaLoading}`}
        title="Hiệu suất hoạt động của Media"
        nameLabel="Media"
        rows={mediaRows}
        metadataLabels={["Kích thước", "Thời lượng"]}
        playbackLabels={MEDIA_PLAYBACK_LABELS}
        kind="media"
        loading={mediaLoading}
        unavailable={!mediaLoading && media === null
          ? "Nguồn dữ liệu tổng hợp chưa cung cấp chi tiết từng Media."
          : undefined}
        note="Danh sách theo cơ sở và thời điểm tạo Media. Các cột lượt phát đang chờ dữ liệu lịch sử."
      />

      <section className="source-report__table">
        <h2>Biểu đồ Media theo số lần phát</h2>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={PLAYBACK_UNAVAILABLE} />
      </section>

      <ContentTable
        key={`templates:${selectedFacility}`}
        title="Hiệu suất hoạt động của bản mẫu"
        nameLabel="Bản mẫu"
        rows={templateRows}
        metadataLabels={["Tỷ lệ màn hình", "Số Media", "Thời lượng"]}
        playbackLabels={COMMON_PLAYBACK_LABELS}
        kind="templates"
        loading={templates.status === "loading"}
        unavailable={templates.status === "forbidden"
          ? "Tài khoản hiện tại chưa có quyền đọc danh sách bản mẫu."
          : templates.status === "error" ? "Không thể tải danh sách bản mẫu." : undefined}
        note="Số Media và thời lượng lấy từ cấu hình bản mẫu. Các cột lượt phát đang chờ dữ liệu lịch sử."
      />

      <ContentTable
        key={`playlists:${selectedFacility}`}
        title="Hiệu suất hoạt động của danh sách phát"
        nameLabel="Danh sách phát"
        rows={playlistRows}
        metadataLabels={["Số Media", "Thời lượng"]}
        playbackLabels={COMMON_PLAYBACK_LABELS}
        kind="playlists"
        loading={playlists.status === "loading"}
        unavailable={playlists.status === "forbidden"
          ? "Tài khoản hiện tại chưa có quyền đọc danh sách phát."
          : playlists.status === "error" ? "Không thể tải danh sách phát." : undefined}
        note="Số Media và thời lượng lấy từ cấu hình danh sách phát theo cơ sở. Các cột lượt phát đang chờ dữ liệu lịch sử."
      />
    </>
  );
}

export default SourcePerformance;
