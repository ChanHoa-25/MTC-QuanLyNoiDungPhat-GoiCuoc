import { useEffect, useState } from "react";
import { Alert, Button, Descriptions, Tag, message } from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";
import { X } from "lucide-react";

import { broadcastApi } from "../../../../api/broadcastApi";
import { facilityApi } from "../../../../api/facilityApi";
import { useAuth } from "../../../../contexts/AuthContext";
import AppButton from "../../../../components/common/AppButton";
import AppConfirmModal from "../../../../components/common/AppConfirmModal";
import AppModal from "../../../../components/common/AppModal";
import AppSearch from "../../../../components/common/AppSearch";
import AppTable from "../../../../components/common/AppTable";
import type {
  BroadcastDetailResponseDto,
  ConflictingBroadcastItemDto,
  ConflictCheckResultDto,
} from "../../../../types/broadcast.types";

import "./BroadcastConflictModal.css";

interface BroadcastConflictModalProps {
  conflict: ConflictCheckResultDto;
  facilityId: string;
  isPriority: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOverwrite: () => Promise<void>;
}

interface LoadedConflictDetails {
  conflict: ConflictCheckResultDto;
  details: Map<string, BroadcastDetailResponseDto>;
  childFacilityIds: Set<string>;
}

interface ConflictRow extends ConflictingBroadcastItemDto {
  rowId: string;
  scopeName: string;
}

const formatDate = (value?: string | null): string => {
  if (!value) return "—";

  const date = dayjs(value);
  return date.isValid() ? date.format("DD/MM/YYYY") : "—";
};

const formatConflictTime = (value?: string | null): string => {
  if (!value) return "—";

  const date = dayjs(value);
  return date.isValid() ? date.format("HH:mm DD/MM/YYYY") : "—";
};

const getMatchingSchedule = (
  row: ConflictingBroadcastItemDto,
  detail?: BroadcastDetailResponseDto,
) => {
  if (!detail || !row.nearestConflictTime) return undefined;

  const conflictDate = dayjs(row.nearestConflictTime);
  if (!conflictDate.isValid()) return undefined;

  const matches = detail.schedules.filter((schedule) => {
    const startDate = dayjs(schedule.startDate);
    const endDate = dayjs(schedule.endDate);

    return (
      startDate.isValid() &&
      endDate.isValid() &&
      !conflictDate.isBefore(startDate, "day") &&
      !conflictDate.isAfter(endDate, "day") &&
      schedule.devices.some((device) => device.deviceId === row.deviceId) &&
      schedule.timeSlots.some(
        (slot) =>
          slot.startTime === row.startTime && slot.endTime === row.endTime,
      )
    );
  });

  return matches.length === 1 ? matches[0] : undefined;
};

function BroadcastConflictModal({
  conflict,
  facilityId,
  isPriority,
  onClose,
  onRefresh,
  onOverwrite,
}: BroadcastConflictModalProps) {
  const { user } = useAuth();
  const role = user?.role.trim().toLowerCase();
  const canCancelByRole =
    role === "administrator" || role === "approver" || role === "creator";

  const [loaded, setLoaded] = useState<LoadedConflictDetails | null>(null);
  const [keyword, setKeyword] = useState("");
  const [scopeFilter, setScopeFilter] = useState<string[] | null>(null);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<BroadcastDetailResponseDto | null>(null);
  const [cancelTarget, setCancelTarget] =
    useState<BroadcastDetailResponseDto | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);

  useEffect(() => {
    let active = true;
    const ids = [
      ...new Set(conflict.conflictingBroadcasts.map((row) => row.broadcastId)),
    ];

    const loadDetails = async () => {
      const [results, childIds] = await Promise.all([
        Promise.allSettled(
          ids.map((id) => broadcastApi.getById(id, facilityId)),
        ),
        facilityApi.getDescendantIds(facilityId).catch(() => [] as string[]),
      ]);

      if (!active) return;

      const details = new Map<string, BroadcastDetailResponseDto>();

      for (const result of results) {
        if (result.status === "fulfilled") {
          details.set(result.value.id, result.value);
        }
      }

      setLoaded({
        conflict,
        details,
        childFacilityIds: new Set(childIds.filter((id) => id !== facilityId)),
      });
      setPage(1);
    };

    void loadDetails();

    return () => {
      active = false;
    };
  }, [conflict, facilityId]);

  const currentData = loaded?.conflict === conflict ? loaded : null;
  const isFacilityMode = conflict.broadcastMode === "Phát theo cơ sở";
  const scopeLabel = isFacilityMode ? "Cơ sở phát" : "Thiết bị phát";

  const rows: ConflictRow[] = conflict.conflictingBroadcasts.map(
    (row, index) => ({
      ...row,
      rowId: `${row.broadcastId}:${row.deviceId}:${index}`,
      scopeName: isFacilityMode
        ? row.facilityName || conflict.facilityName || "—"
        : row.deviceName || row.deviceCode || "—",
    }),
  );

  const scopes = [...new Set(rows.map((row) => row.scopeName))]
    .filter((name) => name !== "—")
    .sort((a, b) => a.localeCompare(b, "vi"));

  const visibleScopes = scopeFilter ?? scopes;
  const search = keyword.trim().toLocaleLowerCase("vi");

  const filteredRows = rows.filter((row) => {
    const item = currentData?.details.get(row.broadcastId);

    return (
      (scopeFilter === null || visibleScopes.includes(row.scopeName)) &&
      [
        row.broadcastName,
        row.broadcastCode,
        item?.facilityName,
        row.scopeName,
      ].some((value) => value?.toLocaleLowerCase("vi").includes(search))
    );
  });

  const conflictsOnlyWithChildFacilities =
    currentData !== null &&
    rows.every((row) => {
      const creatorFacilityId = currentData.details.get(
        row.broadcastId,
      )?.facilityId;

      return (
        creatorFacilityId !== undefined &&
        currentData.childFacilityIds.has(creatorFacilityId)
      );
    });

  const canOverwrite =
    !needsRefresh &&
    rows.length > 0 &&
    (isPriority || conflictsOnlyWithChildFacilities);

  const refresh = async () => {
    setBusy(true);

    try {
      await onRefresh();
      setNeedsRefresh(false);
    } catch {
      setNeedsRefresh(true);
      message.error("Không thể kiểm tra lại lịch. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBroadcast = async () => {
    if (!cancelTarget || busy || needsRefresh) return;

    setBusy(true);

    try {
      await broadcastApi.cancel(cancelTarget.id, {}, facilityId);
      setCancelTarget(null);
      setNeedsRefresh(true);
      message.success("Đã hủy bản tin.");
    } catch {
      message.error(
        "Không thể hủy bản tin. Kiểm tra quyền và trạng thái hiện tại.",
      );
      setBusy(false);
      return;
    }

    await refresh();
  };

  const handleOverwrite = async () => {
    if (!canOverwrite || busy) return;

    setBusy(true);

    try {
      await onOverwrite();
      setConfirmOverwrite(false);
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : "Không thể ghi đè lịch phát.",
      );
    } finally {
      setBusy(false);
    }
  };

  const columns: TableColumnsType<ConflictRow> = [
    {
      title: "STT",
      key: "index",
      width: 54,
      render: (_value, _row, index) => (page - 1) * 5 + index + 1,
    },
    {
      title: "Bản tin",
      key: "broadcast",
      width: 160,
      render: (_value, row) => row.broadcastName || row.broadcastCode || "—",
    },
    {
      title: "Cơ sở tạo",
      key: "creatorFacility",
      width: 150,
      render: (_value, row) =>
        currentData?.details.get(row.broadcastId)?.facilityName ||
        (currentData ? "—" : "Đang tải"),
    },
    {
      title: scopeLabel,
      dataIndex: "scopeName",
      key: "scopeName",
      width: 145,
    },
    {
      title: "Thời gian phát",
      key: "schedule",
      width: 185,
      render: (_value, row) => {
        const schedule = getMatchingSchedule(
          row,
          currentData?.details.get(row.broadcastId),
        );

        return (
          <div className="broadcast-conflict__cell">
            <span>
              {schedule
                ? `${formatDate(schedule.startDate)} – ${formatDate(schedule.endDate)}`
                : `${row.startTime} – ${row.endTime}`}
            </span>
            {schedule && <em>{schedule.repeatType}</em>}
          </div>
        );
      },
    },
    {
      title: "Lần trùng gần nhất",
      key: "nearestConflict",
      width: 175,
      render: (_value, row) => {
        const minutes =
          row.nearestConflictDurationMinutes ?? row.conflictDurationMinutes;

        return (
          <div className="broadcast-conflict__cell">
            <span>{formatConflictTime(row.nearestConflictTime)}</span>
            {minutes > 0 && <span>Trùng {minutes} phút</span>}
          </div>
        );
      },
    },
    {
      title: "Thao tác",
      key: "actions",
      width: 195,
      render: (_value, row) => {
        const item = currentData?.details.get(row.broadcastId);

        return (
          <div className="broadcast-conflict__actions">
            {item?.canCancel && canCancelByRole && (
              <Button
                type="link"
                disabled={busy || needsRefresh}
                onClick={() => setCancelTarget(item)}>
                Hủy bản tin
              </Button>
            )}
            <Button
              type="link"
              disabled={!item || busy}
              onClick={() => item && setDetail(item)}>
              Xem chi tiết
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <AppModal
        open
        className="broadcast-conflict"
        width={1210}
        title="Danh sách bản tin bị trùng lịch"
        onCancel={() => {
          if (!busy) onClose();
        }}
        footer={
          <div className="broadcast-conflict__footer">
            <AppButton
              variant="outline"
              width={160}
              disabled={busy}
              onClick={onClose}>
              Trở về
            </AppButton>
            <AppButton
              variant="primary"
              width={150}
              disabled={busy || !canOverwrite}
              onClick={() => setConfirmOverwrite(true)}>
              Ghi đè
            </AppButton>
          </div>
        }>
        <div className="broadcast-conflict__filters">
          <div>
            <div className="broadcast-conflict__label">{scopeLabel}</div>
            <div className="broadcast-conflict__tags">
              {visibleScopes.map((name) => (
                <Tag
                  key={name}
                  closable
                  onClose={(event) => {
                    event.preventDefault();
                    setScopeFilter(
                      visibleScopes.filter((item) => item !== name),
                    );
                    setPage(1);
                  }}>
                  {name}
                </Tag>
              ))}
              {scopeFilter !== null && (
                <Button
                  type="link"
                  onClick={() => {
                    setScopeFilter(null);
                    setPage(1);
                  }}>
                  Bỏ lọc
                </Button>
              )}
            </div>
          </div>

          <div className="broadcast-conflict__search">
            <label
              className="broadcast-conflict__label"
              htmlFor="conflict-search">
              Tìm kiếm
            </label>
            <AppSearch
              id="conflict-search"
              width="100%"
              value={keyword}
              placeholder="Nhập tên hoặc mã bản tin"
              onChange={(value) => {
                setKeyword(value);
                setPage(1);
              }}
              allowClear
            />
          </div>
        </div>

        {needsRefresh && (
          <Alert
            type="warning"
            showIcon
            message="Kết quả kiểm tra cần được cập nhật."
            action={
              <Button loading={busy} onClick={() => void refresh()}>
                Kiểm tra lại
              </Button>
            }
          />
        )}

        <AppTable<ConflictRow>
          rowKey="rowId"
          dataSource={filteredRows}
          columns={columns}
          pagination={{ current: page, pageSize: 5, onChange: setPage }}
          scroll={{ x: 1064 }}
          locale={{ emptyText: "Không có bản tin phù hợp." }}
        />
      </AppModal>

      {detail && (
        <AppModal
          open
          width={650}
          title="Chi tiết bản tin bị trùng"
          onCancel={() => setDetail(null)}
          footer={
            <AppButton variant="outline" onClick={() => setDetail(null)}>
              Đóng
            </AppButton>
          }>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="Mã bản tin">
              {detail.broadcastCode}
            </Descriptions.Item>
            <Descriptions.Item label="Bản tin">
              {detail.broadcastName}
            </Descriptions.Item>
            <Descriptions.Item label="Cơ sở tạo">
              {detail.facilityName || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Trạng thái">
              {detail.status}
            </Descriptions.Item>
            <Descriptions.Item label="Lịch phát">
              {detail.schedules.length === 0 ? (
                "—"
              ) : (
                <ul className="broadcast-conflict__detail-schedules">
                  {detail.schedules.map((schedule) => (
                    <li key={schedule.id}>
                      {formatDate(schedule.startDate)} –{" "}
                      {formatDate(schedule.endDate)}
                      {" · "}
                      {schedule.repeatType}
                      {schedule.repeatDays ? ` (${schedule.repeatDays})` : ""}
                      <div>
                        {schedule.timeSlots
                          .map((slot) => `${slot.startTime} – ${slot.endTime}`)
                          .join(", ")}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Descriptions.Item>
          </Descriptions>
        </AppModal>
      )}

      {cancelTarget && (
        <AppConfirmModal
          open
          type="delete"
          className="broadcast-action-confirm"
          icon={<X size={42} strokeWidth={2} />}
          title="Xác nhận hủy bản tin"
          description="Bản tin bạn chọn sẽ bị hủy"
          confirmText="Đồng ý"
          confirmLoading={busy}
          onConfirm={() => void handleCancelBroadcast()}
          onCancel={() => setCancelTarget(null)}
        />
      )}

      {confirmOverwrite && (
        <AppConfirmModal
          open
          type="security"
          showIcon={false}
          title="Xác nhận ghi đè lịch phát"
          description="Ghi đè sẽ thay đổi lịch phát hiện có trên các thiết bị trùng. Bạn có muốn tiếp tục?"
          confirmText="Ghi đè"
          cancelText="Trở về"
          confirmLoading={busy}
          confirmDisabled={!canOverwrite}
          onConfirm={() => void handleOverwrite()}
          onCancel={() => setConfirmOverwrite(false)}
        />
      )}
    </>
  );
}

export default BroadcastConflictModal;
