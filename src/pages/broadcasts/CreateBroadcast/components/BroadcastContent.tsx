import { useEffect, useState } from "react";
import { Alert, Button, Descriptions } from "antd";
import type { TableColumnsType } from "antd";
import { Info, ListFilter, Play } from "lucide-react";

import mediaApi from "../../../../api/mediaApi";
import type { MediaApiItem } from "../../../../api/mediaApi";
import { playlistApi } from "../../../../api/playlistApi";
import type { PlaylistResponse } from "../../../../api/playlistApi";
import AppIconButton from "../../../../components/common/AppIconButton";
import AppInput from "../../../../components/common/AppInput";
import AppModal from "../../../../components/common/AppModal";
import AppSelect from "../../../../components/common/AppSelect";
import AppTable from "../../../../components/common/AppTable";
import AppTableActions from "../../../../components/common/AppTableActions";
import PlaylistPreviewModal from "../../../../components/playlists/PlaylistPreviewModal";

type BroadcastContentType = "File" | "Playlist";

export interface BroadcastSourceSelection {
  id: string;
  name?: string;
  facilityId: string;
  organizationId: string;
  contentType: BroadcastContentType;
  durationSeconds: number;
}

interface BroadcastContentProps {
  facilityId?: string;
  organizationId?: string;
  value: BroadcastSourceSelection | null;
  onChange: (value: BroadcastSourceSelection | null) => void;
  sourceError?: string;
  durationError?: string;
}

type SourceCatalog =
  | { type: "File"; items: MediaApiItem[] }
  | { type: "Playlist"; items: PlaylistResponse[] };

interface SourceRow {
  id: string;
  mediaId: string;
  name: string;
  fileType: string | null;
  durationSeconds: number | null;
}

const sourceTypes = [
  { value: "File", label: "Media" },
  { value: "Playlist", label: "Danh sách phát" },
];

const unsupportedHlsStatuses = new Set(["Pending", "Processing", "Failed"]);

const formatDuration = (seconds: number | null): string => {
  if (seconds === null || !Number.isSafeInteger(seconds) || seconds < 0) {
    return "00:00:00";
  }

  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
};

const parseDuration = (value: string): number => {
  const match = /^(\d{2,}):([0-5]\d):([0-5]\d)$/.exec(value.trim());
  if (!match) return 0;

  const seconds =
    Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);

  return Number.isSafeInteger(seconds) ? seconds : 0;
};

function BroadcastContent({
  facilityId,
  organizationId,
  value,
  onChange,
  sourceError,
  durationError,
}: BroadcastContentProps) {
  const [sourceType, setSourceType] = useState<BroadcastContentType>(value?.contentType ?? "File");
  const [catalog, setCatalog] = useState<SourceCatalog | null>(null);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [durationInput, setDurationInput] = useState(() => value ? formatDuration(value.durationSeconds) : "");
  const [detailRow, setDetailRow] = useState<SourceRow | null>(null);
  const [previewRow, setPreviewRow] = useState<SourceRow | null>(null);

  useEffect(() => {
    if (!organizationId || !facilityId) return;

    let active = true;

    const loadSources = async () => {
      try {
        if (sourceType === "File") {
          const media = await mediaApi.getAll();
          if (!active) return;

          setCatalog({
            type: "File",
            items: media.filter(
              (item) =>
                item.organizationId === organizationId &&
                item.approvalStatus === "Đã duyệt" &&
                !unsupportedHlsStatuses.has(item.hlsProcessingStatus ?? ""),
            ),
          });
          return;
        }

        const playlists = await playlistApi.getAll({
          organizationId,
          facilityId,
        });
        if (!active) return;

        setCatalog({
          type: "Playlist",
          items: playlists.filter(
            (item) =>
              item.isActive &&
              item.totalDurationSeconds > 0 &&
              item.items.length > 0,
          ),
        });
      } catch {
        if (active) setLoadError("Không thể tải danh sách nguồn phát.");
      }
    };

    void loadSources();

    return () => {
      active = false;
    };
  }, [facilityId, organizationId, retry, sourceType]);

  const currentCatalog = catalog?.type === sourceType ? catalog : null;
  const loading =
    !!organizationId && !!facilityId && !currentCatalog && !loadError;

  const sourceOptions =
    currentCatalog?.type === "File"
      ? currentCatalog.items.map((item) => ({
          value: item.id,
          label: item.mediaName,
        }))
      : (currentCatalog?.items.map((item) => ({
          value: item.id,
          label: item.playlistName,
        })) ?? []);

  const displayOptions = value?.name && !sourceOptions.some((option) => option.value === value.id)
    ? [{ value: value.id, label: value.name }, ...sourceOptions]
    : sourceOptions;

  const selectedMedia =
    value?.contentType === "File" && currentCatalog?.type === "File"
      ? currentCatalog.items.find((item) => item.id === value.id)
      : undefined;

  const selectedPlaylist =
    value?.contentType === "Playlist" && currentCatalog?.type === "Playlist"
      ? currentCatalog.items.find((item) => item.id === value.id)
      : undefined;

  const rows: SourceRow[] = selectedMedia
    ? [
        {
          id: selectedMedia.id,
          mediaId: selectedMedia.id,
          name: selectedMedia.mediaName,
          fileType: selectedMedia.fileType,
          durationSeconds:
            value?.durationSeconds ?? selectedMedia.durationSeconds,
        },
      ]
    : (selectedPlaylist?.items ?? []).map((item) => ({
        id: item.id,
        mediaId: item.mediaId,
        name: item.mediaName,
        fileType: item.fileType,
        durationSeconds:
          item.durationSeconds > 0
            ? item.durationSeconds
            : item.mediaDurationSeconds,
      }));

  const handleSourceTypeChange = (nextType: BroadcastContentType) => {
    if (nextType === sourceType) return;

    setSourceType(nextType);
    setCatalog(null);
    setLoadError("");
    setSourceOpen(false);
    setDurationInput("");
    setDetailRow(null);
    setPreviewRow(null);
    onChange(null);
  };

  const handleSourceChange = (id?: string) => {
    setDetailRow(null);
    setPreviewRow(null);

    if (!id) {
      setDurationInput("");
      onChange(null);
      return;
    }

    if (!facilityId || !organizationId || !currentCatalog) return;
    if (!sourceOptions.some((option) => option.value === id)) return;

    const seconds =
      currentCatalog.type === "File"
        ? (currentCatalog.items.find((item) => item.id === id)
            ?.durationSeconds ?? 0)
        : (currentCatalog.items.find((item) => item.id === id)
            ?.totalDurationSeconds ?? 0);

    setDurationInput(formatDuration(seconds));

    onChange({
      id,
      facilityId,
      organizationId,
      contentType: currentCatalog.type,
      durationSeconds: seconds,
    });
  };

  const columns: TableColumnsType<SourceRow> = [
    {
      title: "STT",
      key: "index",
      width: 55,
      align: "center",
      render: (_value, _row, index) => index + 1,
    },
    {
      title: "Nguồn tin",
      key: "name",
      render: (_value, row) => (
        <div className="create-broadcast__media-name">
          <span className="create-broadcast__play-icon">
            <Play size={16} fill="currentColor" />
          </span>
          <div>
            <strong>{row.name}</strong>
            <span>{row.fileType || "—"}</span>
          </div>
        </div>
      ),
    },
    {
      title: "Độ phân giải",
      key: "resolution",
      width: 130,
      render: () => "—",
    },
    {
      title: "Thời lượng",
      key: "duration",
      width: 100,
      render: (_value, row) => formatDuration(row.durationSeconds),
    },
    {
      title: "",
      key: "actions",
      width: 90,
      render: (_value, row) => (
        <AppTableActions
          actions={[
            {
              key: "info",
              icon: <Info size={18} />,
              tooltip: "Thông tin nguồn tin",
              onClick: () => setDetailRow(row),
            },
            {
              key: "preview",
              icon: <Play size={18} />,
              tooltip: "Xem trước",
              onClick: () => setPreviewRow(row),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <section className="create-broadcast__section">
      <h2>3. Nguồn phát bản tin</h2>

      <div className="create-broadcast__media-fields">
        <div className="create-broadcast__field">
          <label htmlFor="broadcast-source-type">Loại nguồn tin</label>
          <AppSelect
            id="broadcast-source-type"
            width="100%"
            value={sourceType}
            options={sourceTypes}
            onChange={handleSourceTypeChange}
            disabled={!facilityId || !organizationId}
          />
        </div>

        <div className="create-broadcast__field">
          <label htmlFor="broadcast-source-id">Nguồn phát bản tin</label>
          <AppSelect
            id="broadcast-source-id"
            status={sourceError ? "error" : undefined}
            aria-describedby={sourceError ? "broadcast-source-error" : undefined}
            width="100%"
            value={value?.id}
            placeholder={loading ? "Đang tải nguồn phát..." : "Chọn nguồn phát"}
            options={displayOptions}
            open={sourceOpen}
            onOpenChange={setSourceOpen}
            onChange={handleSourceChange}
            showSearch={{ optionFilterProp: "label" }}
            allowClear
            disabled={loading || sourceOptions.length === 0}
          />

          {sourceError && (
            <div
              id="broadcast-source-error"
              className="create-broadcast__field-error"
              role="alert"
            >
              {sourceError}
            </div>
          )}
        </div>

        <div className="create-broadcast__field">
          <label htmlFor="broadcast-source-duration">
            Thời lượng
            <span className="required">*</span>
          </label>
          <AppInput
            id="broadcast-source-duration"
            status={durationError ? "error" : undefined}
            aria-describedby={durationError ? "broadcast-duration-error" : undefined}
            width="100%"
            value={durationInput}
            placeholder="00:00:00"
            readOnly={sourceType === "Playlist"}
            disabled={!value}
            onChange={(event) => {
              if (value?.contentType !== "File") return;

              const nextDuration = event.target.value;
              setDurationInput(nextDuration);
              onChange({
                ...value,
                durationSeconds: parseDuration(nextDuration),
              });
            }}
          />

          {durationError && (
            <div
              id="broadcast-duration-error"
              className="create-broadcast__field-error"
              role="alert"
            >
              {durationError}
            </div>
          )}
        </div>

        <AppIconButton
          icon={<ListFilter size={20} />}
          tooltip="Mở danh sách nguồn phát"
          size={44}
          iconSize={20}
          className="create-broadcast__outline-icon"
          disabled={loading || sourceOptions.length === 0}
          onClick={() => setSourceOpen(true)}
        />
      </div>

      {loadError && (
        <Alert
          type="error"
          showIcon
          message={loadError}
          action={
            <Button
              onClick={() => {
                setLoadError("");
                setRetry((current) => current + 1);
              }}>
              Thử lại
            </Button>
          }
        />
      )}

      <p className="create-broadcast__note">
        <Info size={16} />
        <span>
          {sourceType === "Playlist"
            ? "Thời lượng lấy từ danh sách phát đã chọn."
            : "Chọn Media đã duyệt để phát bản tin."}
        </span>
      </p>

      <div className="create-broadcast__table-wrap">
        <AppTable<SourceRow>
          rowKey="id"
          className="create-broadcast__media-table"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={false}
          size="small"
          scroll={{ x: 610 }}
          locale={{
            emptyText:
              currentCatalog && sourceOptions.length === 0
                ? "Không có nguồn phát phù hợp."
                : "Chưa chọn nguồn phát.",
          }}
        />
      </div>

      {detailRow && (
        <AppModal
          open
          title="Thông tin nguồn tin"
          onCancel={() => setDetailRow(null)}>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="Nguồn tin">
              {detailRow.name}
            </Descriptions.Item>
            <Descriptions.Item label="Loại">
              {detailRow.fileType || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Thời lượng">
              {formatDuration(detailRow.durationSeconds)}
            </Descriptions.Item>
          </Descriptions>
        </AppModal>
      )}

      {previewRow && (
        <PlaylistPreviewModal
          open
          mediaId={previewRow.mediaId}
          title={previewRow.name}
          onClose={() => setPreviewRow(null)}
        />
      )}
    </section>
  );
}

export default BroadcastContent;
