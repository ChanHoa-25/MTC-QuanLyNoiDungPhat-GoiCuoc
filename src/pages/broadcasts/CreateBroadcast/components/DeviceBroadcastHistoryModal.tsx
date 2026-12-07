import { useEffect, useMemo, useState } from "react";
import { Alert } from "antd";
import type { TableColumnsType } from "antd";
import { Play } from "lucide-react";

import { broadcastApi } from "../../../../api/broadcastApi";
import { deviceHistoryApi } from "../../../../api/deviceHistoryApi";
import AppModal from "../../../../components/common/AppModal";
import AppSearch from "../../../../components/common/AppSearch";
import AppTable from "../../../../components/common/AppTable";

import type { BroadcastDetailResponseDto } from "../../../../types/broadcast.types";

interface DeviceBroadcastHistoryModalProps {
  deviceId: string;
  deviceName: string;
  onClose: () => void;
}

interface HistoryRow {
  id: string;
  broadcastName: string;
  sourceName: string | null;
  sourceType: string | null;
  duration: string;
  detailUnavailable: boolean;
}

function formatPlayedDuration(
  startedAt: string,
  endedAt?: string | null,
): string {
  if (!startedAt || !endedAt) {
    return "—";
  }

  const started = Date.parse(startedAt);
  const ended = Date.parse(endedAt);

  if (!Number.isFinite(started) || !Number.isFinite(ended)) {
    return "—";
  }

  const elapsed = ended - started;

  if (elapsed < 0) {
    return "—";
  }

  const seconds = Math.floor(elapsed / 1000);

  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

const columns: TableColumnsType<HistoryRow> = [
  {
    title: "Tên nguồn thông tin",
    key: "source",
    render: (_value, row) => (
      <div className="create-broadcast__media-name">
        <span className="create-broadcast__play-icon" aria-hidden="true">
          <Play size={16} />
        </span>

        <div>
          <strong>
            {row.sourceName || row.broadcastName || "Chưa xác định nguồn phát"}
          </strong>

          <span>
            {row.sourceType ||
              (row.detailUnavailable
                ? "Không tải được thông tin nguồn"
                : "Chưa xác định loại nguồn")}
          </span>
        </div>
      </div>
    ),
  },
  {
    title: "Thời lượng",
    dataIndex: "duration",
    key: "duration",
    width: 130,
    align: "center",
    render: (duration: string) => duration || "—",
  },
  {
    title: "Độ phân giải tương thích nhất",
    key: "resolution",
    width: 230,
    align: "center",
    render: () => (
      <span aria-label="Chưa có dữ liệu độ phân giải tương thích">—</span>
    ),
  },
];

function DeviceBroadcastHistoryModal({
  deviceId,
  deviceName,
  onClose,
}: DeviceBroadcastHistoryModalProps) {
  const [keyword, setKeyword] = useState("");

  const [rows, setRows] = useState<HistoryRow[] | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);

  const [unavailableDetailCount, setUnavailableDetailCount] = useState(0);

  useEffect(() => {
    let active = true;

    setKeyword("");
    setRows(null);
    setLoadFailed(false);
    setUnavailableDetailCount(0);

    const loadHistory = async () => {
      try {
        const response = await deviceHistoryApi.getPlayHistories({
          deviceId,
        });

        if (!active) {
          return;
        }

        const history = response.filter((entry) => entry.deviceId === deviceId);

        if (history.length === 0) {
          setRows([]);
          return;
        }

        const broadcastIds = Array.from(
          new Set(
            history
              .map((entry) => entry.broadcastId)
              .filter(
                (id): id is string => typeof id === "string" && id.length > 0,
              ),
          ),
        );

        const broadcasts = new Map<string, BroadcastDetailResponseDto>();

        const failedBroadcastIds = new Set<string>();
        const batchSize = 8;

        for (let index = 0; index < broadcastIds.length; index += batchSize) {
          const batch = broadcastIds.slice(index, index + batchSize);

          const results = await Promise.allSettled(
            batch.map((id) => broadcastApi.getById(id)),
          );

          if (!active) {
            return;
          }

          results.forEach((result, position) => {
            const broadcastId = batch[position];

            if (result.status === "fulfilled") {
              broadcasts.set(broadcastId, result.value);
            } else {
              failedBroadcastIds.add(broadcastId);
            }
          });
        }

        if (!active) {
          return;
        }

        const mappedRows: HistoryRow[] = history.map((entry) => {
          const broadcast = broadcasts.get(entry.broadcastId);

          const playlistName = broadcast?.playlistName?.trim() || null;

          const mediaName = broadcast?.mediaName?.trim() || null;

          const sourceName = playlistName || mediaName;

          let sourceType: string | null = null;

          if (playlistName) {
            sourceType = "Danh sách phát";
          } else if (mediaName) {
            sourceType = "Media";
          }

          return {
            id: entry.id,
            broadcastName: entry.broadcastName || "Chưa xác định bản tin",
            sourceName,
            sourceType,
            duration: formatPlayedDuration(entry.startedAt, entry.endedAt),
            detailUnavailable: failedBroadcastIds.has(entry.broadcastId),
          };
        });

        setRows(mappedRows);
        setUnavailableDetailCount(
          mappedRows.filter((row) => row.detailUnavailable).length,
        );
      } catch (error) {
        if (!active) {
          return;
        }

        console.error("Không thể tải lịch sử phát của thiết bị:", error);

        setLoadFailed(true);
        setRows([]);
      }
    };

    void loadHistory();

    return () => {
      active = false;
    };
  }, [deviceId]);

  const filteredRows = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase("vi");

    if (!query) {
      return rows ?? [];
    }

    return (rows ?? []).filter(({ sourceName, sourceType, broadcastName }) =>
      [sourceName ?? "", sourceType ?? "", broadcastName].some((value) =>
        value.toLocaleLowerCase("vi").includes(query),
      ),
    );
  }, [rows, keyword]);

  return (
    <AppModal
      open
      title="Chi tiết lịch bản tin đã phát trên thiết bị"
      width={900}
      onCancel={onClose}>
      <div className="create-broadcast__history-modal">
        <div className="create-broadcast__history-search">
          <label htmlFor="device-broadcast-history-search">
            Nguồn thông tin đã chọn
          </label>

          <AppSearch
            id="device-broadcast-history-search"
            width="100%"
            value={keyword}
            placeholder="Nhập tên nguồn thông tin"
            onChange={setKeyword}
            onSearch={setKeyword}
            allowClear
            disabled={rows === null || loadFailed}
          />
        </div>

        <div className="create-broadcast__history-device">
          Thiết bị: {deviceName}
        </div>

        {loadFailed && (
          <Alert
            type="error"
            showIcon
            message="Không tải được lịch sử phát của thiết bị."
          />
        )}

        {!loadFailed && unavailableDetailCount > 0 && (
          <Alert
            type="warning"
            showIcon
            message={`Có ${unavailableDetailCount} lượt phát chưa tải được thông tin nguồn.`}
          />
        )}

        {!loadFailed && (
          <div className="create-broadcast__table-wrap">
            <AppTable<HistoryRow>
              rowKey="id"
              className="create-broadcast__history-table"
              columns={columns}
              dataSource={filteredRows}
              loading={rows === null}
              pagination={{
                pageSize: 10,
                showSizeChanger: false,
              }}
              size="small"
              scroll={{ x: 650, y: 420 }}
              selectable={false}
              showSelectedCount={false}
              locale={{
                emptyText: keyword.trim()
                  ? "Không tìm thấy nguồn thông tin phù hợp"
                  : "Thiết bị chưa có lịch sử phát",
              }}
            />
          </div>
        )}
      </div>
    </AppModal>
  );
}

export default DeviceBroadcastHistoryModal;
