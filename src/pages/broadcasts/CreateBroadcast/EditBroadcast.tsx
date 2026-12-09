import { useEffect, useState } from "react";
import {
  Alert,
  Checkbox,
  Form,
  InputNumber,
  message,
  Radio,
  Spin,
  TimePicker,
} from "antd";
import { isAxiosError } from "axios";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { CircleMinus, CirclePlus } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { broadcastApi } from "../../../api/broadcastApi";
import AppButton from "../../../components/common/AppButton";
import AppDateRangePicker from "../../../components/common/AppDateRangePicker";
import AppIconButton from "../../../components/common/AppIconButton";
import AppInput from "../../../components/common/AppInput";
import deviceApi from "../../../api/deviceApi";
import { mediaApi } from "../../../api/mediaApi";
import { playlistApi } from "../../../api/playlistApi";
import { ROUTES } from "../../../constants/route.constants";
import { useAuth } from "../../../contexts/AuthContext";
import { useFacility } from "../../../contexts/FacilityContext";
import type {
  BroadcastDetailResponseDto,
  BroadcastPlayMode,
  BroadcastScheduleDto,
  CreateBroadcastScheduleDto,
} from "../../../types/broadcast.types";
import { mapRepeatTypeToUi } from "../../../types/broadcast.types";
import BroadcastInfo from "./components/BroadcastInfo";
import {
  BroadcastMonthDaysPicker,
  getFixedEndTime,
} from "./components/BroadcastSchedule";
import BroadcastScope from "./components/BroadcastScope";
import type { BroadcastDevice } from "./components/BroadcastScope";
import DeviceSelectionModal from "./components/DeviceSelectionModal";
import { findFacilityById } from "../../facilities/utils/facility.utils";
import BroadcastContent from "./components/BroadcastContent";
import type { BroadcastSourceSelection } from "./components/BroadcastContent";

import "./CreateBroadcast.css";

interface EditFields {
  title: string;
  category?: string;
  broadcastType: "Thường" | "Ưu tiên";
  playMode: BroadcastPlayMode;
  schedules: ScheduleFields[];
}

interface ScheduleFields {
  startDate: string;
  endDate: string;
  repeatType: string;
  repeatDays: string;
  timeMode: "fixed" | "range";
  deviceIds: string[];
  timeSlots: {
    startTime: string;
    endTime: string;
    repeatCount: number;
    durationSeconds?: number;
  }[];
}

interface EditResult {
  id?: string;
  facilityId?: string;
  detail?: BroadcastDetailResponseDto;
  devices?: BroadcastDevice[];
  error?: string;
}

const dateLabel = (value: string) => {
  const date = dayjs(value);
  return date.isValid() ? date.format("DD/MM/YYYY") : "—";
};

const weekdays = [
  { value: "2", label: "Thứ 2" },
  { value: "3", label: "Thứ 3" },
  { value: "4", label: "Thứ 4" },
  { value: "5", label: "Thứ 5" },
  { value: "6", label: "Thứ 6" },
  { value: "7", label: "Thứ 7" },
  { value: "CN", label: "Chủ nhật" },
];

const repeatOptions = [
  { value: "Không lặp", label: "Không lặp" },
  { value: "Hàng ngày", label: "Lặp hằng ngày" },
  { value: "Theo tuần", label: "Lặp theo tuần vào các ngày" },
  { value: "Theo tháng", label: "Lặp theo tháng vào các ngày" },
];

function getScheduleFields(schedule: BroadcastScheduleDto): ScheduleFields {
  const slots = schedule.timeSlots ?? [];
  const fixed =
    slots.length > 0 &&
    slots.every(
      (slot) =>
        timeSeconds(slot.endTime.slice(0, 8)) -
          timeSeconds(slot.startTime.slice(0, 8)) ===
        slot.durationSeconds,
    );

  return {
    startDate: dayjs(schedule.startDate).format("YYYY-MM-DD"),
    endDate: dayjs(schedule.endDate).format("YYYY-MM-DD"),
    repeatType:
      repeatOptions[
        ["none", "daily", "weekly", "monthly"].indexOf(
          mapRepeatTypeToUi(schedule.repeatType),
        )
      ].value,
    repeatDays: schedule.repeatDays ?? "",
    timeMode: fixed ? "fixed" : "range",
    deviceIds: Array.from(
      new Set((schedule.devices ?? []).map(({ deviceId }) => deviceId)),
    ),
    timeSlots: slots.map((slot) => ({
      startTime: slot.startTime.slice(0, 8),
      endTime: slot.endTime.slice(0, 8),
      repeatCount: slot.repeatCount || 1,
      durationSeconds:
        slot.durationSeconds == null
          ? undefined
          : Math.floor(slot.durationSeconds / (slot.repeatCount || 1)),
    })),
  };
}

const timeSeconds = (value: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return NaN;
  const [hour, minute, second = 0] = value.split(":").map(Number);
  return hour * 3600 + minute * 60 + second;
};

function schedulePayload(
  draft: ScheduleFields,
  priority: boolean,
  sourceDuration?: number,
  defaultDuration?: number,
): CreateBroadcastScheduleDto {
  const { startDate, endDate, repeatType, repeatDays, deviceIds } = draft;
  const timeSlots = draft.timeSlots.map((slot) =>
    draft.timeMode === "fixed"
      ? {
          ...slot,
          endTime:
            getFixedEndTime(
              slot.startTime,
              sourceDuration ?? slot.durationSeconds ?? defaultDuration ?? 0,
              slot.repeatCount,
            )?.format("HH:mm:ss") ?? "",
        }
      : slot,
  );
  if (
    !startDate ||
    !endDate ||
    endDate < startDate ||
    (!priority && startDate !== endDate)
  ) {
    throw new Error("Khoảng ngày phát không hợp lệ với loại bản tin đã chọn.");
  }
  const days = (repeatDays ?? "")
    .split(",")
    .map((day) => day.trim().toUpperCase())
    .filter(Boolean);
  if (
    (repeatType === "Theo tuần" &&
      (!days.length || days.some((day) => !/^(?:[2-7]|CN)$/.test(day)))) ||
    (repeatType === "Theo tháng" &&
      (!days.length ||
        days.some((day) => !/^(?:[1-9]|[12]\d|3[01])$/.test(day))))
  ) {
    throw new Error("Ngày lặp không hợp lệ.");
  }
  if (!deviceIds.length || !timeSlots.length)
    throw new Error("Cần có thiết bị và ít nhất một khung giờ phát.");
  const intervals = timeSlots
    .flatMap(({ startTime, endTime }) => {
      const start = timeSeconds(startTime);
      const end = timeSeconds(endTime);
      return end < start && priority
        ? [
            { start, end: 86400 },
            { start: 0, end },
          ]
        : [{ start, end }];
    })
    .filter(({ start, end }) => end > start)
    .sort((a, b) => a.start - b.start);
  if (
    intervals.some(
      ({ start }, index) => index > 0 && start < intervals[index - 1].end,
    )
  ) {
    throw new Error("Các khung giờ của bản tin bị trùng nhau.");
  }
  return {
    startDate: dayjs(startDate).startOf("day").format(),
    endDate: dayjs(endDate).endOf("day").format(),
    repeatType,
    repeatDays:
      repeatType === "Theo tuần" || repeatType === "Theo tháng"
        ? [...new Set(days)].join(",")
        : null,
    deviceIds,
    timeSlots: timeSlots.map(
      ({ startTime, endTime, repeatCount, durationSeconds }) => {
        let window = timeSeconds(endTime) - timeSeconds(startTime);
        if (window < 0 && priority) window += 86400;
        if (
          !Number.isFinite(window) ||
          window <= 0 ||
          !Number.isInteger(repeatCount) ||
          repeatCount < 1 ||
          repeatCount > 999
        ) {
          throw new Error(
            "Giờ phát, giờ kết thúc hoặc số lần phát không hợp lệ.",
          );
        }
        const duration =
          sourceDuration ??
          durationSeconds ??
          (draft.timeMode === "fixed" ? defaultDuration : undefined) ??
          Math.floor(window / repeatCount);
        if (!duration || duration * repeatCount > window)
          throw new Error(
            "Khung giờ không đủ cho thời lượng nguồn và số lần phát.",
          );
        return {
          startTime: startTime.length === 5 ? `${startTime}:00` : startTime,
          endTime: endTime.length === 5 ? `${endTime}:00` : endTime,
          repeatCount,
          durationSeconds: duration,
        };
      },
    ),
  };
}

interface EditDeviceScopeProps {
  devices: BroadcastDevice[];
  disabled: boolean;
  title?: string;
  value?: string[];
  onChange?: (value: string[]) => void;
}

function EditDeviceScope({
  devices,
  disabled,
  title,
  value = [],
  onChange,
}: EditDeviceScopeProps) {
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
  const [listedIds, setListedIds] = useState(() => value);

  return (
    <div>
      {title && <div className="create-broadcast__field-label">{title}</div>}
      <BroadcastScope
        showTitle={false}
        devices={devices.filter(({ id }) => listedIds.includes(id))}
        disabled={disabled}
        checkedDeviceIds={value}
        onCheckedDeviceIdsChange={(ids) => onChange?.(ids)}
        deviceKeyword={keyword}
        onDeviceKeywordChange={setKeyword}
        onOpenDeviceModal={() => setOpen(true)}
      />
      <DeviceSelectionModal
        open={open}
        devices={devices}
        selectedIds={listedIds}
        onCancel={() => setOpen(false)}
        onSave={(ids) => {
          setListedIds(ids);
          onChange?.(value.filter((id) => ids.includes(id)));
          setKeyword("");
          setOpen(false);
        }}
      />
    </div>
  );
}

function EditBroadcast() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm<EditFields>();
  const activePlayMode = Form.useWatch("playMode", form);
  const { user } = useAuth();
  const { facilities, selectedFacilityId } = useFacility();
  const facilityId = selectedFacilityId || undefined;
  const role = user?.role?.trim().toUpperCase();
  const canEdit = role === "ADMINISTRATOR" || role === "CREATOR";
  const [result, setResult] = useState<EditResult>();
  const [saving, setSaving] = useState(false);
  const [source, setSource] = useState<BroadcastSourceSelection | null>(null);
  const [sourceModified, setSourceModified] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [removedSchedules, setRemovedSchedules] = useState<string[]>([]);
  const [needsReload, setNeedsReload] = useState(false);

  useEffect(() => {
    if (!id || !canEdit) return;

    let active = true;
    setSaveError(undefined);
    setRemovedSchedules([]);
    setNeedsReload(false);
    void broadcastApi
      .getById(id, facilityId)
      .then(async (detail) => {
        if (!active) return;
        if (!detail.canEdit || detail.status !== "Chờ duyệt") {
          setResult({
            id,
            facilityId,
            error: "Bản tin hiện không thể chỉnh sửa.",
          });
          return;
        }

        const sourceId = detail.mediaId || detail.playlistId;
        const sourceDuration = detail.mediaId
          ? mediaApi
              .getById(detail.mediaId)
              .then((media) => media.durationSeconds)
          : detail.playlistId
            ? playlistApi
                .getById(detail.playlistId)
                .then((playlist) => playlist.totalDurationSeconds)
            : Promise.resolve(null);
        const [availableDevices, durationSeconds] = await Promise.all([
          deviceApi
            .getAll({ organizationId: detail.organizationId })
            .catch(() => []),
          sourceDuration.catch(() => null),
        ]);
        if (!active) return;

        const devices = new Map<string, BroadcastDevice>();
        for (const schedule of detail.schedules ?? []) {
          for (const device of schedule.devices ?? []) {
            devices.set(device.deviceId, {
              id: device.deviceId,
              name: device.deviceName || device.deviceCode || "—",
              facilityId: "",
              facility: "",
              address: "",
            });
          }
        }
        for (const device of availableDevices) {
          devices.set(device.id, {
            id: device.id,
            name: device.deviceName || device.deviceCode,
            facilityId: device.facilityId,
            facility: "",
            address: device.installationAddress ?? "",
          });
        }
        const savedSlot = detail.schedules?.flatMap(
          (schedule) => schedule.timeSlots ?? [],
        )[0];
        const savedDuration = Math.floor(
          (savedSlot?.durationSeconds ?? 0) / (savedSlot?.repeatCount || 1),
        );
        setSource(
          sourceId &&
            (detail.contentType === "File" || detail.contentType === "Playlist")
            ? {
                id: sourceId,
                name: detail.mediaName || detail.playlistName || undefined,
                facilityId: detail.facilityId,
                organizationId: detail.organizationId,
                contentType: detail.contentType,
                durationSeconds: savedDuration || durationSeconds || 0,
              }
            : null,
        );
        setSourceModified(false);
        setResult({ id, facilityId, detail, devices: [...devices.values()] });
      })
      .catch(() => {
        if (active)
          setResult({
            id,
            facilityId,
            error: "Không tải được thông tin bản tin.",
          });
      });

    return () => {
      active = false;
    };
  }, [id, facilityId, canEdit]);

  const currentResult =
    result?.id === id && result?.facilityId === facilityId ? result : undefined;
  const detail = currentResult?.detail;
  const description = detail?.description?.trim();
  const categoryId =
    description &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(description)
      ? description
      : undefined;

  const save = async ({
    title,
    category,
    broadcastType,
    playMode,
    schedules: drafts,
  }: EditFields) => {
    if (!detail || !canEdit || saving || needsReload) return;

    setSaving(true);
    setSaveError(undefined);
    let saved = false;
    let savedSchedules = 0;
    try {
      if (
        sourceModified &&
        (!source ||
          !Number.isSafeInteger(source.durationSeconds) ||
          source.durationSeconds <= 0)
      ) {
        throw new Error("Vui lòng chọn nguồn phát và thời lượng hợp lệ.");
      }
      const priority = broadcastType === "Ưu tiên";
      const oldPriority = detail.isPriority || detail.priority === 1;
      if (playMode === "Phát theo lịch" && !detail.schedules.some(({ id }) => !removedSchedules.includes(id))) {
        throw new Error("Bản tin phát theo lịch phải còn ít nhất một lịch phát.");
      }
      const changes = (detail.schedules ?? []).flatMap((schedule, index) => {
        if (removedSchedules.includes(schedule.id)) return [];
        const original = getScheduleFields(schedule);
        const draft = drafts?.[index] ?? original;
        const scopeChanged =
          original.deviceIds.length !== draft.deviceIds.length ||
          original.deviceIds.some(
            (deviceId) => !draft.deviceIds.includes(deviceId),
          );
        const changed =
          sourceModified ||
          priority !== oldPriority ||
          scopeChanged ||
          original.startDate !== draft.startDate ||
          original.endDate !== draft.endDate ||
          original.repeatType !== draft.repeatType ||
          original.repeatDays !== (draft.repeatDays ?? "") ||
          original.timeMode !== draft.timeMode ||
          original.timeSlots.length !== draft.timeSlots.length ||
          original.timeSlots.some((slot, slotIndex) => {
            const next = draft.timeSlots[slotIndex];
            return (
              slot.startTime !== next.startTime ||
              slot.endTime !== next.endTime ||
              slot.repeatCount !== next.repeatCount
            );
          });
        if (!changed) return [];
        if (schedule.isLocked) throw new Error("Bản tin có lịch phát đã khóa.");
        return [
          {
            id: schedule.id,
            scopeChanged,
            data: schedulePayload(
              draft,
              priority,
              sourceModified ? source?.durationSeconds : undefined,
              source?.durationSeconds,
            ),
          },
        ];
      });

      for (const { data, scopeChanged } of changes) {
        const conflict = await broadcastApi.checkConflict({
          ...data,
          organizationId: detail.organizationId,
          facilityId: detail.facilityId,
          excludeBroadcastId: detail.id,
        });
        if (scopeChanged && conflict.broadcastMode === "Phát theo cơ sở") {
          throw new Error(
            "Chế độ phát theo cơ sở sử dụng danh sách thiết bị của cơ sở.",
          );
        }
        if (conflict.hasConflict)
          throw new Error(conflict.summaryMessage || "Lịch phát bị trùng.");
      }

      await broadcastApi.update(
        detail.id,
        {
          broadcastName: title.trim(),
          description: category ?? detail.description,
          broadcastType:
            priority === oldPriority ? detail.broadcastType : broadcastType,
          priority:
            priority === oldPriority ? detail.priority : priority ? 1 : 2,
          playMode,
          contentType:
            sourceModified && source ? source.contentType : detail.contentType,
          mediaId: sourceModified
            ? source?.contentType === "File"
              ? source.id
              : null
            : detail.mediaId,
          playlistId: sourceModified
            ? source?.contentType === "Playlist"
              ? source.id
              : null
            : detail.playlistId,
          schedules: changes.length
            ? changes.map(({ data }) => data)
            : undefined,
        },
        facilityId,
      );
      saved = true;
      for (const { id: scheduleId, data } of changes) {
        await broadcastApi.updateSchedule(scheduleId, data);
        savedSchedules += 1;
      }
      for (const scheduleId of removedSchedules) {
        await broadcastApi.deleteSchedule(scheduleId);
        savedSchedules += 1;
      }
      message.success("Đã cập nhật bản tin");
      navigate(ROUTES.BROADCASTS);
    } catch (error) {
      const responseMessage = isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      const reason =
        responseMessage ||
        (error instanceof Error
          ? error.message
          : "Không thể cập nhật bản tin.");
      setSaveError(
        saved
          ? `Thông tin bản tin đã lưu. Đã xác nhận ${savedSchedules} thay đổi lịch. Hãy tải lại để đối chiếu phần còn lại. ${reason}`
          : reason,
      );
      if (saved) setNeedsReload(true);
    } finally {
      setSaving(false);
    }
  };

  const schedules = detail?.schedules ?? [];
  const devices = (currentResult?.devices ?? []).map((device) => ({
    ...device,
    facility:
      findFacilityById(facilities, device.facilityId)?.facilityName ?? "",
  }));
  const immediate =
    (activePlayMode ?? detail?.playMode) === "Phát ngay sau khi phê duyệt";

  return (
    <div className="create-broadcast create-broadcast--edit">
      <h1 className="create-broadcast__title">Chỉnh sửa bản tin điện tử</h1>
      {!canEdit || !id || currentResult?.error ? (
        <>
          <Alert
            type="warning"
            showIcon
            message={
              currentResult?.error || "Bạn không có quyền chỉnh sửa bản tin."
            }
          />
          <Link to={ROUTES.BROADCASTS}>Quay lại danh sách bản tin</Link>
        </>
      ) : !detail ? (
        <Spin />
      ) : (
        <Form<EditFields>
          key={detail.id}
          form={form}
          layout="vertical"
          className="create-broadcast__form"
          initialValues={{
            code: detail.broadcastCode,
            title: detail.broadcastName,
            category: categoryId,
            broadcastType:
              detail.isPriority || detail.priority === 1 ? "Ưu tiên" : "Thường",
            playMode: detail.playMode || "Phát theo lịch",
            schedules: schedules.map(getScheduleFields),
          }}
          disabled={saving || needsReload}
          onFinish={save}>
          <div className="create-broadcast__main-grid">
            <BroadcastInfo
              edit={{
                organizationId: detail.organizationId,
                legacyDescription: categoryId ? undefined : description,
              }}
            />

            <section className="create-broadcast__section create-broadcast__schedule-section">
              <h2>2. Lịch phát bản tin</h2>
              <Form.Item name="playMode" label="Chế độ phát">
                <Radio.Group
                  className="create-broadcast__segmented create-broadcast__broadcast-mode"
                  optionType="button"
                  buttonStyle="solid">
                  <Radio.Button value="Phát theo lịch">
                    Phát theo lịch
                  </Radio.Button>
                  <Radio.Button value="Phát ngay sau khi phê duyệt">
                    Phát ngay sau khi phê duyệt
                  </Radio.Button>
                </Radio.Group>
              </Form.Item>
              {!immediate && schedules.length === 0 && (
                <p>Chưa có lịch phát.</p>
              )}
              {schedules.map((schedule, index) => removedSchedules.includes(schedule.id) ? (
                <div key={schedule.id}>
                  <p>Lịch {index + 1} sẽ được xóa khi lưu.</p>
                  <AppButton variant="outline" width="auto" disabled={saving || needsReload} onClick={() =>
                    setRemovedSchedules((items) => items.filter((item) => item !== schedule.id))}>
                    Giữ lịch
                  </AppButton>
                </div>
              ) : (
                <fieldset
                  key={schedule.id}
                  className="create-broadcast__schedule-box"
                  hidden={immediate}
                  disabled={schedule.isLocked}>
                  {schedules.length > 1 && (
                    <legend>
                      Lịch {index + 1} · {dateLabel(schedule.startDate)}
                    </legend>
                  )}
                  {schedule.isLocked && <p>Lịch phát đã khóa.</p>}
                  {!schedule.isLocked && (
                    <AppButton variant="outline" width="auto" disabled={saving || needsReload} onClick={() =>
                      setRemovedSchedules((items) => [...items, schedule.id])}>
                      Xóa lịch phát
                    </AppButton>
                  )}
                  <div className="create-broadcast__schedule-grid">
                    <div className="create-broadcast__schedule-left">
                      <div className="create-broadcast__field-label">
                        Thời gian áp dụng
                      </div>
                      <Form.Item
                        name={["schedules", index, "startDate"]}
                        hidden>
                        <input />
                      </Form.Item>
                      <Form.Item name={["schedules", index, "endDate"]} hidden>
                        <input />
                      </Form.Item>
                      <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                          const start = getFieldValue([
                            "schedules",
                            index,
                            "startDate",
                          ]);
                          const end = getFieldValue([
                            "schedules",
                            index,
                            "endDate",
                          ]);
                          return (
                            <AppDateRangePicker
                              className="create-broadcast__date-range"
                              width={530}
                              startPlaceholder="Ngày bắt đầu"
                              endPlaceholder="Ngày kết thúc"
                              disabled={saving || schedule.isLocked}
                              value={[
                                start ? dayjs(start) : null,
                                end ? dayjs(end) : null,
                              ]}
                              onChange={([from, to]) => {
                                form.setFieldValue(
                                  ["schedules", index, "startDate"],
                                  from?.format("YYYY-MM-DD") ?? "",
                                );
                                form.setFieldValue(
                                  ["schedules", index, "endDate"],
                                  to?.format("YYYY-MM-DD") ?? "",
                                );
                              }}
                            />
                          );
                        }}
                      </Form.Item>
                      <Form.Item name={["schedules", index, "timeMode"]}>
                        <Radio.Group
                          className="create-broadcast__segmented create-broadcast__time-mode"
                          optionType="button"
                          buttonStyle="solid"
                          disabled={saving || schedule.isLocked}>
                          <Radio.Button value="fixed">Giờ phát</Radio.Button>
                          <Radio.Button value="range">
                            Phát theo khung giờ
                          </Radio.Button>
                        </Radio.Group>
                      </Form.Item>
                      <Form.List name={["schedules", index, "timeSlots"]}>
                        {(fields, { add, remove }) => (
                          <>
                            <div className="create-broadcast__time-list">
                              {fields.map(({ key, name }) => (
                                <div
                                  key={key}
                                  className="create-broadcast__time-row">
                                  <Form.Item
                                    name={[name, "startTime"]}
                                    getValueProps={(value?: string) => ({
                                      value: value
                                        ? dayjs(`2000-01-01T${value}`)
                                        : null,
                                    })}
                                    getValueFromEvent={(value: Dayjs | null) =>
                                      value?.format("HH:mm:ss") ?? ""
                                    }>
                                    <TimePicker
                                      className="create-broadcast__start-time"
                                      format="HH:mm:ss"
                                      placeholder="Giờ bắt đầu"
                                      aria-label="Giờ bắt đầu"
                                      disabled={saving || schedule.isLocked}
                                    />
                                  </Form.Item>
                                  <Form.Item noStyle shouldUpdate>
                                    {({ getFieldValue }) => {
                                      if (
                                        getFieldValue([
                                          "schedules",
                                          index,
                                          "timeMode",
                                        ]) === "fixed"
                                      ) {
                                        const slot = getFieldValue([
                                          "schedules",
                                          index,
                                          "timeSlots",
                                          name,
                                        ]) as
                                          | ScheduleFields["timeSlots"][number]
                                          | undefined;
                                        const duration =
                                          (sourceModified
                                            ? source?.durationSeconds
                                            : (slot?.durationSeconds ??
                                              source?.durationSeconds)) ?? 0;
                                        return (
                                          <TimePicker
                                            className="create-broadcast__end-time"
                                            value={
                                              slot?.startTime
                                                ? getFixedEndTime(
                                                    slot.startTime,
                                                    duration,
                                                    slot.repeatCount,
                                                  )
                                                : null
                                            }
                                            format="HH:mm:ss"
                                            placeholder="Tự tính"
                                            aria-label="Giờ kết thúc tự tính"
                                            disabled
                                          />
                                        );
                                      }
                                      return (
                                        <Form.Item
                                          name={[name, "endTime"]}
                                          getValueProps={(value?: string) => ({
                                            value: value
                                              ? dayjs(`2000-01-01T${value}`)
                                              : null,
                                          })}
                                          getValueFromEvent={(
                                            value: Dayjs | null,
                                          ) => value?.format("HH:mm:ss") ?? ""}>
                                          <TimePicker
                                            className="create-broadcast__start-time"
                                            format="HH:mm:ss"
                                            placeholder="Giờ kết thúc"
                                            aria-label="Giờ kết thúc"
                                            disabled={
                                              saving || schedule.isLocked
                                            }
                                          />
                                        </Form.Item>
                                      );
                                    }}
                                  </Form.Item>
                                  <AppIconButton
                                    icon={<CircleMinus size={22} />}
                                    tooltip="Bỏ khung giờ"
                                    className="create-broadcast__remove-time"
                                    onClick={() => remove(name)}
                                    disabled={
                                      saving ||
                                      schedule.isLocked ||
                                      fields.length <= 1
                                    }
                                  />
                                  <div className="create-broadcast__play-count">
                                    <Form.Item
                                      name={[name, "repeatCount"]}
                                      label="Số lần phát">
                                      <InputNumber
                                        min={1}
                                        max={999}
                                        precision={0}
                                        disabled={saving || schedule.isLocked}
                                      />
                                    </Form.Item>
                                  </div>
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              className="create-broadcast__add-time"
                              onClick={() => add({ repeatCount: 1 })}
                              disabled={saving || schedule.isLocked}>
                              <CirclePlus size={20} /> Thêm giờ phát
                            </button>
                          </>
                        )}
                      </Form.List>
                    </div>
                    <div className="create-broadcast__schedule-right">
                      <Form.Item
                        name={["schedules", index, "repeatType"]}
                        label="Kiểu lặp lại bản tin">
                        <Radio.Group
                          className="create-broadcast__segmented create-broadcast__repeat-mode"
                          optionType="button"
                          buttonStyle="solid"
                          options={repeatOptions}
                          disabled={saving || schedule.isLocked}
                        />
                      </Form.Item>
                      <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                          const repeat = getFieldValue([
                            "schedules",
                            index,
                            "repeatType",
                          ]);
                          if (repeat !== "Theo tuần" && repeat !== "Theo tháng")
                            return null;

                          const normalize = (values: (string | number)[]) =>
                            values.join(",");
                          const getValueProps = (value?: string) => {
                            const days =
                              value
                                ?.split(",")
                                .map((day) => day.trim().toUpperCase())
                                .filter(Boolean) ?? [];
                            return {
                              value:
                                repeat === "Theo tháng"
                                  ? days.map(Number)
                                  : days,
                            };
                          };
                          return (
                            <Form.Item
                              name={["schedules", index, "repeatDays"]}
                              label="Ngày lặp"
                              normalize={normalize}
                              getValueProps={getValueProps}>
                              {repeat === "Theo tuần" ? (
                                <Checkbox.Group
                                  className="create-broadcast__weekdays"
                                  options={weekdays}
                                  disabled={saving || schedule.isLocked}
                                />
                              ) : (
                                <BroadcastMonthDaysPicker
                                  disabled={saving || schedule.isLocked}
                                />
                              )}
                            </Form.Item>
                          );
                        }}
                      </Form.Item>
                    </div>
                  </div>
                </fieldset>
              ))}
            </section>

            <BroadcastContent
              facilityId={detail.facilityId}
              organizationId={detail.organizationId}
              value={source}
              onChange={(value) => {
                setSource(value);
                setSourceModified(true);
              }}
            />

            <section className="create-broadcast__section create-broadcast__scope-section">
              <h2>4. Phạm vi phát</h2>
              <Form.Item label="Cơ sở phát">
                <AppInput
                  width="100%"
                  value={detail.facilityName || "—"}
                  readOnly
                />
              </Form.Item>
              {schedules.map((schedule, index) => !removedSchedules.includes(schedule.id) && (
                <Form.Item
                  key={schedule.id}
                  name={["schedules", index, "deviceIds"]}
                  noStyle>
                  <EditDeviceScope
                    devices={devices}
                    disabled={saving || schedule.isLocked === true}
                    title={
                      schedules.length > 1 ? `Lịch ${index + 1}` : undefined
                    }
                  />
                </Form.Item>
              ))}
            </section>
          </div>

          {saveError && <Alert type="error" showIcon message={saveError} />}
          {needsReload && (
            <AppButton variant="outline" width="auto" disabled={false} onClick={() => window.location.reload()}>
              Tải lại bản tin
            </AppButton>
          )}
          <div className="create-broadcast__footer">
            <AppButton
              variant="outline"
              width={150}
              disabled={saving}
              onClick={() => navigate(ROUTES.BROADCASTS)}>
              Hủy
            </AppButton>
            <AppButton
              variant="primary"
              width={150}
              htmlType="submit"
              loading={saving}>
              Lưu
            </AppButton>
          </div>
        </Form>
      )}
    </div>
  );
}

export default EditBroadcast;
