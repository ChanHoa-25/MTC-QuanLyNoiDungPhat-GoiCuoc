import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Key } from "react";
import { Form, message } from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";

import {
  Plus,
  Trash2,
  createLucideIcon,
  SquarePen,
  FileCheck,
  ListX,
  Info,
  FileX,
  X,
} from "lucide-react";

import AppFilter, {
  AppFilterField,
} from "../../../components/common/AppFilter";
import AppSelect from "../../../components/common/AppSelect";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import type { DateRangeValue } from "../../../components/common/AppDateRangePicker";
import AppSearch from "../../../components/common/AppSearch";
import AppTable from "../../../components/common/AppTable";
import AppTableActions from "../../../components/common/AppTableActions";
import AppActionPanel from "../../../components/common/AppActionPanel";
import AppConfirmModal from "../../../components/common/AppConfirmModal";
import AppStatusTag from "../../../components/common/AppStatusTag";

import type {
  AppStatusVariant,
  AppStatusLabelVariant,
} from "../../../components/common/AppStatusTag";
import MediaRejectModal from "../../../components/media/MediaRejectModal/MediaRejectModal";
import { useAuth } from "../../../contexts/AuthContext";
import { armScheduledBroadcast } from "../../../layouts/components/ScheduledBroadcastPlayer";
import { useFacility } from "../../../contexts/FacilityContext";
import { broadcastApi } from "../../../api/broadcastApi";
import {
  mapDtoToBroadcastItem,
  mapRepeatTypeToUi,
} from "../../../types/broadcast.types";
import type { BroadcastListItem } from "../../../types/broadcast.types";

import {
  typeLabels,
  approvalLabels,
  broadcastLabels,
  repeatLabels,
} from "../../../types/broadcast.types";

import type {
  BroadcastItem,
  BroadcastType,
  ApprovalStatus,
  BroadcastStatus,
  RepeatType,
} from "../../../types/broadcast.types";

import "./FacilityBroadcasts.css";

interface FacilityBroadcastsProps {
  isChildFacility?: boolean;
  showActions?: boolean;
}

const ListPauseIcon = createLucideIcon("ListPause", [
  ["path", { d: "M4 6h16M4 11h16M4 16h7M15 15v5m5-5v5", key: "list-pause" }],
]);

const ListPlayIcon = createLucideIcon("ListPlay", [
  ["path", { d: "M4 6h16M4 11h16M4 16h7", key: "list" }],
  ["path", { d: "m15 14 5 3.5-5 3.5z", key: "play" }],
]);

type ConfirmAction =
  | "delete"
  | "approve"
  | "reject"
  | "cancel"
  | "pause"
  | "resume";

const allFilterOption = { value: "all", label: "Tất cả" };

interface BroadcastFilters {
  type?: BroadcastType;
  approvalStatus?: ApprovalStatus;
  broadcastStatus?: BroadcastStatus;
  repeatType?: RepeatType;
  dateRange: DateRangeValue;
  keyword: string;
}

const typeVariants: Record<BroadcastType, AppStatusLabelVariant> = {
  priority: "green",
  normal: "blue",
};

const approvalVariants: Record<ApprovalStatus, AppStatusVariant> = {
  pending: "yellow",
  approved: "blue",
  rejected: "red",
};

const broadcastVariants: Record<BroadcastStatus, AppStatusVariant> = {
  playing: "blue",
  paused: "yellow",
  waiting: "outlineOrange",
  finished: "gray",
  "not-playing": "green",
  scheduled: "orange",
  cancelled: "red",
};

const repeatVariants: Record<RepeatType, AppStatusLabelVariant> = {
  none: "green",
  daily: "yellow",
  weekly: "blue",
  monthly: "orange",
};

const formatDate = (date: string | null) => {
  if (!date) return "-";

  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
};

function FacilityBroadcasts({
  isChildFacility = false,
  showActions = true,
}: FacilityBroadcastsProps) {
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { selectedFacilityId, selectedFacility } = useFacility();
  const { user } = useAuth();
  const role = user?.role?.trim().toUpperCase();
  const canReview = role === "ADMINISTRATOR" || role === "APPROVER";
  const canRemove = role === "ADMINISTRATOR" || role === "CREATOR";

  const [broadcasts, setBroadcasts] = useState<BroadcastListItem[]>([]);
  const listRequestId = useRef(0);
  const [loading, setLoading] = useState(false);
  const [totalItems, setTotalItems] = useState(0);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  // Bộ lọc
  const [filters, setFilters] = useState<BroadcastFilters>({
    dateRange: [null, null],
    keyword: "",
  });

  // Chọn bản tin và phân trang
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Popup xác nhận
  const [confirmAction, setConfirmAction] = useState<Exclude<
    ConfirmAction,
    "reject"
  > | null>(null);
  const [actionIds, setActionIds] = useState<string[]>([]);

  const broadcastType = filters.type ? typeLabels[filters.type] : undefined;
  const fromDate = filters.dateRange[0]?.format("YYYY-MM-DD");
  const toDate = filters.dateRange[1]?.format("YYYY-MM-DD");
  const { approvalStatus, broadcastStatus, repeatType, keyword } = filters;

  // Tải dữ liệu từ API
  const fetchBroadcasts = useCallback(async () => {
    const requestId = ++listRequestId.current;
    setLoading(true);
    try {
      if (isChildFacility && !selectedFacilityId) {
        setBroadcasts([]);
        setTotalItems(0);
        return;
      }
      const status =
        approvalStatus && approvalStatus !== "approved"
          ? approvalLabels[approvalStatus]
          : broadcastStatus && broadcastStatus !== "not-playing"
            ? broadcastLabels[broadcastStatus]
            : undefined;
      // BE only filters by one status and uses UTC start dates for its date query.
      // Read candidate pages before applying the remaining UI filters.
      const filterSchedules = Boolean(repeatType || fromDate || toDate);
      const filterAll =
        filterSchedules ||
        approvalStatus === "approved" ||
        broadcastStatus === "not-playing" ||
        Boolean(approvalStatus && broadcastStatus);
      const fetchPage = (pageIndex: number) => {
        const params = {
          search: keyword.trim() || undefined,
          status,
          broadcastType,
          startDateTo: toDate
            ? `${dayjs(toDate).add(1, "day").format("YYYY-MM-DD")}T00:00:00Z`
            : undefined,
          pageIndex,
          pageSize: filterAll ? 50 : pageSize,
        };
        return isChildFacility && selectedFacilityId
          ? broadcastApi.getSubFacilityBroadcasts(selectedFacilityId, params)
          : broadcastApi.getList({
              ...params,
              facilityId: selectedFacilityId || undefined,
              organizationId: selectedFacility?.organizationId || undefined,
              requestingFacilityId: selectedFacilityId || undefined,
            });
      };
      const res = await fetchPage(filterAll ? 1 : currentPage);

      if (requestId !== listRequestId.current) return;

      const mapItems = (items: typeof res.items) =>
        Promise.all(
          items.map(async (dto) => {
            const item = mapDtoToBroadcastItem(dto);
            if (
              (approvalStatus && item.approvalStatus !== approvalStatus) ||
              (broadcastStatus && item.broadcastStatus !== broadcastStatus)
            )
              return null;
            if (!dto.totalSchedules && !item.startDate)
              return filterSchedules ? null : item;

            try {
              const detail =
                isChildFacility && selectedFacilityId
                  ? await broadcastApi.getSubFacilityBroadcastDetail(
                      selectedFacilityId,
                      dto.id,
                    )
                  : await broadcastApi.getById(
                      dto.id,
                      selectedFacilityId || undefined,
                    );
              const schedules =
                detail.schedules
                  ?.slice()
                  .sort(
                    (a, b) => Date.parse(a.startDate) - Date.parse(b.startDate),
                  ) ?? [];
              const matchingSchedule = schedules.find((schedule) => {
                const start = dayjs(schedule.startDate).format("YYYY-MM-DD");
                const end = dayjs(schedule.endDate).format("YYYY-MM-DD");
                return (
                  (!repeatType ||
                    mapRepeatTypeToUi(schedule.repeatType) === repeatType) &&
                  (!fromDate || end >= fromDate) &&
                  (!toDate || start <= toDate)
                );
              });
              if (filterSchedules && !matchingSchedule) return null;
              return {
                ...item,
                ...(matchingSchedule && {
                  startDate: dayjs(matchingSchedule.startDate).format(
                    "YYYY-MM-DD",
                  ),
                  endDate: dayjs(matchingSchedule.endDate).format("YYYY-MM-DD"),
                  scheduleRepeatType: mapRepeatTypeToUi(
                    matchingSchedule.repeatType,
                  ),
                  broadcastTimes:
                    matchingSchedule.timeSlots
                      ?.map(
                        ({ startTime, endTime }) =>
                          `${startTime.slice(0, 5)} - ${endTime.slice(0, 5)}`,
                      )
                      .join(", ") || undefined,
                }),
              };
            } catch (error) {
              if (filterSchedules) throw error;
              return item;
            }
          }),
        );
      const mappedItems = await mapItems(res.items);
      for (let page = 2; filterAll && page <= res.totalPages; page += 1) {
        if (requestId !== listRequestId.current) return;
        mappedItems.push(...(await mapItems((await fetchPage(page)).items)));
      }
      if (requestId !== listRequestId.current) return;
      const matches = mappedItems.filter(
        (item): item is BroadcastListItem => item !== null,
      );
      const offset = (currentPage - 1) * pageSize;
      setBroadcasts(
        filterAll ? matches.slice(offset, offset + pageSize) : matches,
      );
      setTotalItems(filterAll ? matches.length : res.totalCount);
    } catch (error) {
      if (requestId !== listRequestId.current) return;

      console.error("Lỗi khi tải danh sách bản tin từ API:", error);
      message.error("Không thể kết nối danh sách bản tin từ Backend");
      setBroadcasts([]);
      setTotalItems(0);
    } finally {
      if (requestId === listRequestId.current) setLoading(false);
    }
  }, [
    isChildFacility,
    selectedFacilityId,
    selectedFacility?.organizationId,
    approvalStatus,
    broadcastStatus,
    keyword,
    repeatType,
    broadcastType,
    fromDate,
    toDate,
    currentPage,
    pageSize,
  ]);

  useEffect(() => {
    void fetchBroadcasts();
    return () => {
      listRequestId.current += 1;
    };
  }, [fetchBroadcasts]);

  // Cập nhật bộ lọc
  const updateFilters = (next: Partial<BroadcastFilters>) => {
    setFilters((prev) => ({
      ...prev,
      ...next,
    }));

    setSelectedRowKeys([]);
    setCurrentPage(1);
  };

  // Mở popup xác nhận
  const openConfirm = (action: ConfirmAction, ids: string[]) => {
    if (loading || actionLoading) return;

    if (ids.length === 0) {
      message.warning("Vui lòng chọn bản tin");
      return;
    }

    setActionIds(ids);

    if (action === "reject") {
      setRejectOpen(true);
      return;
    }

    setConfirmAction(action);
  };

  // Xử lý xác nhận
  const handleConfirm = async () => {
    if (actionLoading || !confirmAction || actionIds.length === 0) {
      return;
    }

    setActionLoading(true);
    try {
      if (confirmAction === "delete") {
        await Promise.all(
          actionIds.map((id) =>
            broadcastApi.delete(id, selectedFacilityId || undefined),
          ),
        );
        message.success(
          actionIds.length === 1
            ? "Xóa bản tin thành công"
            : `Đã xóa ${actionIds.length} bản tin thành công`,
        );
      }

      if (confirmAction === "cancel") {
        await Promise.all(
          actionIds.map((id) =>
            broadcastApi.cancel(id, {}, selectedFacilityId || undefined),
          ),
        );
        message.success(
          actionIds.length === 1
            ? "Đã hủy bản tin"
            : `Đã hủy ${actionIds.length} bản tin`,
        );
      }

      if (confirmAction === "pause") {
        await broadcastApi.pause(
          actionIds[0],
          {},
          selectedFacilityId || undefined,
        );
        message.success("Đã dừng phát bản tin");
      }

      if (confirmAction === "resume") {
        await broadcastApi.resume(
          actionIds[0],
          selectedFacilityId || undefined,
        );
        message.success("Đã tiếp tục phát bản tin");
      }

      if (confirmAction === "approve") {
        const approvedBroadcasts = await Promise.all(
          actionIds.map((id) =>
            broadcastApi.approve(
              id,
              { overwrite: false },
              selectedFacilityId || undefined,
            ),
          ),
        );
        message.success(
          actionIds.length === 1
            ? "Duyệt bản tin thành công"
            : `Đã duyệt ${actionIds.length} bản tin thành công`,
        );
        // Chuyển bản tin vừa duyệt cho khung demo khi người dùng duyệt từng bản tin.
        if (user?.userId && approvedBroadcasts.length === 1) {
          armScheduledBroadcast(
            user.userId,
            approvedBroadcasts[0],
            selectedFacilityId || undefined,
          );
        }
      }
    } catch (err: any) {
      console.error("Thao tác bản tin thất bại:", err);
      message.error(
        err?.response?.data?.message || err?.message || "Thao tác thất bại",
      );
    } finally {
      setActionLoading(false);
      setSelectedRowKeys([]);
      setCurrentPage(1);
      setActionIds([]);
      setConfirmAction(null);
      fetchBroadcasts();
    }
  };

  const handleRejectConfirm = async (reason: string): Promise<void> => {
    if (actionLoading || actionIds.length === 0) return;

    setActionLoading(true);
    try {
      await Promise.all(
        actionIds.map((id) =>
          broadcastApi.reject(
            id,
            { rejectionReason: reason },
            selectedFacilityId || undefined,
          ),
        ),
      );
      message.success(
        actionIds.length === 1
          ? "Từ chối duyệt bản tin thành công"
          : `Đã từ chối duyệt ${actionIds.length} bản tin thành công`,
      );
      setSelectedRowKeys([]);
      setCurrentPage(1);
      setActionIds([]);
      setRejectOpen(false);
      fetchBroadcasts();
    } catch (err: any) {
      console.error("Từ chối duyệt bản tin thất bại:", err);
      message.error(
        err?.response?.data?.message ||
          err?.message ||
          "Từ chối duyệt thất bại",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const canEdit = (item: BroadcastItem) =>
    canRemove && item.approvalStatus === "pending" && item.canEdit === true;
  const canApprove = (item: BroadcastItem) =>
    canReview && item.approvalStatus === "pending" && item.canApprove === true;
  const canReject = (item: BroadcastItem) =>
    canReview && item.approvalStatus === "pending" && item.canReject === true;
  const canDelete = (item: BroadcastItem) =>
    canRemove &&
    item.canDelete === true &&
    (item.approvalStatus === "pending" ||
      item.approvalStatus === "rejected" ||
      item.broadcastStatus === "cancelled");

  const canCancel = (item: BroadcastItem) =>
    (canReview || canRemove) &&
    item.approvalStatus === "approved" &&
    item.canCancel === true;

  const canPause = (item: BroadcastItem) =>
    (canReview || canRemove) &&
    item.type === "normal" &&
    item.broadcastStatus === "playing" &&
    item.canPause === true;
  const canResume = (item: BroadcastItem) =>
    (canReview || canRemove) &&
    item.type === "normal" &&
    item.broadcastStatus === "paused" &&
    item.canResume === true;

  const selectedItems = broadcasts.filter((item) =>
    selectedRowKeys.includes(item.id),
  );
  const selectedIds = selectedItems.map(({ id }) => id);
  const canActOnSelection = (isAllowed: (item: BroadcastItem) => boolean) =>
    !loading &&
    !actionLoading &&
    selectedItems.length > 0 &&
    selectedItems.length === selectedRowKeys.length &&
    selectedItems.every(isAllowed);

  // Cấu hình bảng
  const columns: TableColumnsType<BroadcastListItem> = [
    {
      title: "Mã bản tin",
      dataIndex: "code",
      key: "code",
      width: 100,
    },
    {
      title: "Tiêu đề",
      dataIndex: "title",
      key: "title",
      width: 190,
      ellipsis: true,
    },
    {
      title: "Loại bản tin",
      dataIndex: "type",
      key: "type",
      width: 115,
      render: (value: BroadcastType) => (
        <AppStatusTag
          type="label"
          variant={typeVariants[value]}
          label={typeLabels[value]}
        />
      ),
    },
    {
      title: "Trạng thái duyệt",
      dataIndex: "approvalStatus",
      key: "approvalStatus",
      width: 140,
      render: (value: ApprovalStatus) => (
        <AppStatusTag
          type="status"
          variant={approvalVariants[value]}
          label={approvalLabels[value]}
        />
      ),
    },
    {
      title: "Trạng thái phát",
      dataIndex: "broadcastStatus",
      key: "broadcastStatus",
      width: 140,
      render: (value: BroadcastStatus | null) =>
        value ? (
          <AppStatusTag
            type="status"
            variant={broadcastVariants[value]}
            label={broadcastLabels[value]}
          />
        ) : (
          "-"
        ),
    },
    {
      title: "Kiểu lặp",
      dataIndex: "scheduleRepeatType",
      key: "repeatType",
      width: 130,
      render: (value: RepeatType | undefined) =>
        !value ? (
          "-"
        ) : (
          <AppStatusTag
            type="label"
            variant={repeatVariants[value]}
            label={repeatLabels[value]}
          />
        ),
    },
    {
      title: "Ngày phát",
      key: "dates",
      width: 170,
      render: (_, record) =>
        record.startDate && record.endDate ? (
          <span className="facility-broadcasts__date">
            {formatDate(record.startDate)}
            {" - "}
            {formatDate(record.endDate)}
          </span>
        ) : (
          "-"
        ),
    },
    {
      title: "Giờ phát",
      key: "times",
      width: 150,
      dataIndex: "broadcastTimes",
      render: (value?: string) => value || "-",
    },
    {
      title: "Cơ sở phát",
      dataIndex: "facility",
      key: "facility",
      width: 150,
      ellipsis: true,
    },
    {
      title: "Người tạo",
      dataIndex: "creator",
      key: "creator",
      width: 125,
    },

    {
      title: "Hành động",
      key: "actions",
      width: 224,
      fixed: "right",
      render: (_, record) => {
        return (
          <AppTableActions
            actions={[
              ...(!isChildFacility && showActions && canEdit(record)
                ? [
                    {
                      key: "edit",
                      icon: <SquarePen size={20} />,
                      tooltip: "Sửa bản tin",
                      disabled: loading || actionLoading,
                      onClick: () =>
                        navigate(
                          `/broadcasts/${encodeURIComponent(record.id)}/edit`,
                        ),
                    },
                  ]
                : []),
              ...(!isChildFacility && showActions && canApprove(record)
                ? [
                    {
                      key: "approve",
                      icon: (
                        <FileCheck
                          size={20}
                          className="facility-broadcasts__approve-icon"
                        />
                      ),
                      tooltip: "Duyệt bản tin",
                      disabled: loading || actionLoading,
                      onClick: () => openConfirm("approve", [record.id]),
                    },
                  ]
                : []),
              ...(!isChildFacility && showActions && canReject(record)
                ? [
                    {
                      key: "reject",
                      icon: <ListX size={20} />,
                      tooltip: "Từ chối duyệt",
                      danger: true,
                      disabled: loading || actionLoading,
                      onClick: () => openConfirm("reject", [record.id]),
                    },
                  ]
                : []),
              {
                key: "detail",
                icon: <Info size={20} />,
                tooltip: "Xem chi tiết",
                onClick: () =>
                  navigate(
                    `/broadcasts/${record.id}?tab=${
                      isChildFacility ? "child-facility" : "facility"
                    }`,
                  ),
              },
              ...(!isChildFacility && showActions && canPause(record)
                ? [
                    {
                      key: "pause",
                      icon: <ListPauseIcon size={20} />,
                      tooltip: "Dừng phát",
                      disabled: loading || actionLoading,
                      onClick: () => openConfirm("pause", [record.id]),
                    },
                  ]
                : []),
              ...(!isChildFacility && showActions && canResume(record)
                ? [
                    {
                      key: "resume",
                      icon: <ListPlayIcon size={20} />,
                      tooltip: "Tiếp tục phát",
                      disabled: loading || actionLoading,
                      onClick: () => openConfirm("resume", [record.id]),
                    },
                  ]
                : []),
              ...(!isChildFacility && showActions && canCancel(record)
                ? [
                    {
                      key: "cancel",
                      icon: <FileX size={20} />,
                      tooltip: "Hủy bản tin",
                      danger: true,
                      disabled: loading || actionLoading,
                      onClick: () => openConfirm("cancel", [record.id]),
                    },
                  ]
                : []),
            ]}
          />
        );
      },
    },
  ];

  const selectedBroadcastLabel =
    actionIds.length === 1
      ? "Bản tin bạn chọn"
      : `${actionIds.length} bản tin bạn chọn`;
  const confirmationCopy = {
    pause: {
      title: "Xác nhận dừng phát bản tin",
      description: "Bản tin bạn chọn sẽ tạm ngưng phát.",
      confirmText: "Đồng ý",
    },
    resume: {
      title: "Xác nhận tiếp tục phát bản tin",
      description: "Bản tin bạn chọn sẽ tiếp tục phát.",
      confirmText: "Đồng ý",
    },
    approve: {
      title: "Xác nhận duyệt bản tin",
      description: `${selectedBroadcastLabel} sẽ được phê duyệt`,
      confirmText: "Tiếp tục",
    },
    delete: {
      title: "Xác nhận xóa bản tin",
      description: `Bạn có chắc chắn muốn xóa ${actionIds.length} bản tin đã chọn?`,
      confirmText: "Xác nhận",
    },
    cancel: {
      title: "Xác nhận hủy bản tin",
      description: `${selectedBroadcastLabel} sẽ bị hủy`,
      confirmText: "Đồng ý",
    },
  };
  const confirmation = confirmAction ? confirmationCopy[confirmAction] : null;
  const isPlaybackConfirmation =
    confirmAction === "pause" || confirmAction === "resume";

  return (
    <div className="facility-broadcasts">
      <section className="facility-broadcasts__content">
        <h2 className="facility-broadcasts__title">
          {isChildFacility
            ? "Danh sách bản tin cơ sở con"
            : "Danh sách bản tin của cơ sở"}
        </h2>

        {/* Bộ lọc và tìm kiếm */}
        <AppFilter
          form={form}
          className="facility-broadcasts__filters"
          gap={16}>
          <AppFilterField width={180}>
            <Form.Item label="Loại bản tin">
              <AppSelect
                width="100%"
                value={filters.type ?? allFilterOption.value}
                options={[
                  allFilterOption,
                  ...Object.entries(typeLabels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
                onChange={(value: BroadcastType | "all") =>
                  updateFilters({ type: value === "all" ? undefined : value })
                }
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width={180}>
            <Form.Item label="Trạng thái duyệt">
              <AppSelect
                width="100%"
                value={filters.approvalStatus ?? allFilterOption.value}
                options={[
                  allFilterOption,
                  ...Object.entries(approvalLabels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
                onChange={(value: ApprovalStatus | "all") =>
                  updateFilters({
                    approvalStatus: value === "all" ? undefined : value,
                  })
                }
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width={180}>
            <Form.Item label="Trạng thái phát">
              <AppSelect
                width="100%"
                value={filters.broadcastStatus ?? allFilterOption.value}
                options={[
                  allFilterOption,
                  ...Object.entries(broadcastLabels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
                onChange={(value: BroadcastStatus | "all") =>
                  updateFilters({
                    broadcastStatus: value === "all" ? undefined : value,
                  })
                }
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width={180}>
            <Form.Item label="Kiểu lặp">
              <AppSelect
                width="100%"
                value={filters.repeatType ?? allFilterOption.value}
                options={[
                  allFilterOption,
                  ...Object.entries(repeatLabels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
                onChange={(value: RepeatType | "all") =>
                  updateFilters({
                    repeatType: value === "all" ? undefined : value,
                  })
                }
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField width={388}>
            <Form.Item label="Thời gian bắt đầu phát">
              <AppDateRangePicker
                width="100%"
                value={filters.dateRange}
                onChange={(dates) => updateFilters({ dateRange: dates })}
              />
            </Form.Item>
          </AppFilterField>

          <AppFilterField
            width={260}
            className="facility-broadcasts__search-field">
            <Form.Item label="Từ khóa">
              <AppSearch
                width="100%"
                placeholder="Nhập từ khóa"
                value={filters.keyword}
                onChange={(value) => updateFilters({ keyword: value })}
              />
            </Form.Item>
          </AppFilterField>
        </AppFilter>

        {/* Bảng danh sách bản tin */}
        <AppTable<BroadcastListItem>
          className="facility-broadcasts__table"
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={broadcasts}
          selectable={showActions}
          selectedLabel="bản tin"
          rowSelection={
            showActions
              ? {
                  selectedRowKeys,
                  onChange: (keys) => setSelectedRowKeys([...keys]),
                }
              : undefined
          }
          scroll={{ x: 1600 }}
          serverSidePagination
          pagination={{
            current: currentPage,
            pageSize,
            total: totalItems,
            onChange: (page, size) => {
              setSelectedRowKeys([]);
              setCurrentPage(page);
              setPageSize(size);
            },
          }}
        />
      </section>

      {/* Thanh thao tác bên phải */}

      {showActions && (
        <aside className="facility-broadcasts__actions">
          <AppActionPanel
            actions={[
              {
                key: "create",
                icon: <Plus />,
                tooltip: "Thêm bản tin",
                disabled: !canRemove || actionLoading,
                onClick: () => navigate("/broadcasts/create"),
              },
              {
                key: "delete",
                icon: <Trash2 />,
                tooltip: "Xóa bản tin",
                danger: true,
                disabled: !canActOnSelection(canDelete),
                onClick: () => openConfirm("delete", selectedIds),
              },
              {
                key: "approve",
                icon: (
                  <FileCheck className="facility-broadcasts__approve-icon" />
                ),
                tooltip: "Duyệt bản tin",
                disabled: !canActOnSelection(canApprove),
                onClick: () => openConfirm("approve", selectedIds),
              },
              {
                key: "cancel",
                icon: <ListX />,
                tooltip: "Hủy bản tin",
                danger: true,
                disabled: !canActOnSelection(canCancel),
                onClick: () => openConfirm("cancel", selectedIds),
              },
            ]}
          />
        </aside>
      )}

      {/* Popup xác nhận */}
      <AppConfirmModal
        open={confirmAction !== null}
        type={
          isPlaybackConfirmation
            ? "restart"
            : confirmAction === "approve"
              ? "success"
              : "delete"
        }
        showIcon={!isPlaybackConfirmation}
        icon={
          confirmAction === "cancel" ? (
            <X size={42} strokeWidth={2} />
          ) : undefined
        }
        title={confirmation?.title}
        description={confirmation?.description}
        className={
          confirmAction === "approve" || confirmAction === "cancel"
            ? "broadcast-action-confirm"
            : undefined
        }
        confirmText={confirmation?.confirmText}
        confirmLoading={actionLoading}
        onConfirm={handleConfirm}
        onCancel={() => {
          setConfirmAction(null);
          setActionIds([]);
        }}
      />
      <MediaRejectModal
        open={rejectOpen}
        loading={actionLoading}
        subject="bản tin"
        className="broadcast-reject-confirm"
        onCancel={() => {
          setRejectOpen(false);
          setActionIds([]);
        }}
        onConfirm={handleRejectConfirm}
      />
    </div>
  );
}

export default FacilityBroadcasts;
