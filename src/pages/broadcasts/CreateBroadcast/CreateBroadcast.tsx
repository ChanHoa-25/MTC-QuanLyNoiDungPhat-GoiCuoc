import { useEffect, useState } from "react";
import { Alert, Form, message } from "antd";
import { isAxiosError } from "axios";
import type { Dayjs } from "dayjs";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";

import { broadcastApi } from "../../../api/broadcastApi";
import deviceApi from "../../../api/deviceApi";
import AppButton from "../../../components/common/AppButton";
import { ROUTES } from "../../../constants/route.constants";
import { useAuth } from "../../../contexts/AuthContext";
import { useFacility } from "../../../contexts/FacilityContext";
import { findFacilityById } from "../../facilities/utils/facility.utils";
import type {
  CheckConflictRequestDto,
  ConflictCheckResultDto,
  CreateBroadcastDto,
  CreateBroadcastScheduleDto,
  CreateBroadcastTimeSlotDto,
} from "../../../types/broadcast.types";

import BroadcastConflictModal from "./components/BroadcastConflictModal";
import BroadcastContent from "./components/BroadcastContent";
import type { BroadcastSourceSelection } from "./components/BroadcastContent";
import BroadcastInfo from "./components/BroadcastInfo";
import BroadcastSchedule, {
  getFixedEndTime,
} from "./components/BroadcastSchedule";
import type {
  BroadcastMode,
  BroadcastRepeat,
  BroadcastScheduleErrors,
  BroadcastTimeMode,
  BroadcastTimeSlot,
} from "./components/BroadcastSchedule";
import BroadcastScope from "./components/BroadcastScope";
import type { BroadcastDevice } from "./components/BroadcastScope";
import DeviceSelectionModal from "./components/DeviceSelectionModal";

import "./CreateBroadcast.css";

interface BroadcastFormValues {
  code: string;
  title: string;
  category: string;
  broadcastType: "Thường" | "Ưu tiên";
}
interface ScheduleConflictSession {
  result: ConflictCheckResultDto;
  request: CheckConflictRequestDto;
  payload: CreateBroadcastDto;
}

const getErrorMessage = (error: unknown): string => {
  if (isAxiosError<{ message?: unknown; title?: unknown }>(error)) {
    const response = error.response;
    const responseMessage = response?.data?.message;

    if (typeof responseMessage === "string" && responseMessage.trim()) {
      return responseMessage.trim();
    }

    if (response?.status === 409) {
      return "Backend báo xung đột dữ liệu khi xử lý yêu cầu (409).";
    }

    const title = response?.data?.title;
    if (typeof title === "string" && title.trim()) return title.trim();

    return response
      ? `Máy chủ không xử lý được yêu cầu (${response.status}).`
      : "Không nhận được phản hồi từ máy chủ. Vui lòng thử lại.";
  }

  if (error instanceof Error && error.message.trim()) return error.message;

  return "Thao tác không thành công.";
};

const getConflictSignature = (result: ConflictCheckResultDto): string => {
  const rows = result.conflictingBroadcasts.map((row) =>
    JSON.stringify([
      row.broadcastId,
      row.deviceId,
      row.startTime,
      row.endTime,
      row.nearestConflictTime,
      row.nearestConflictDurationMinutes ?? row.conflictDurationMinutes,
    ]),
  );

  return JSON.stringify([result.broadcastMode, rows.sort()]);
};

function CreateBroadcast() {
  const navigate = useNavigate();
  const [form] = Form.useForm<BroadcastFormValues>();
  const { user } = useAuth();
  const { facilities, selectedFacilityId, selectedFacility } = useFacility();
  const organizationId = selectedFacility?.organizationId;

  const [saving, setSaving] = useState(false);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [scheduleConflict, setScheduleConflict] =
    useState<ScheduleConflictSession | null>(null);
  const [deviceResult, setDeviceResult] = useState<{
    organizationId: string;
    items: BroadcastDevice[];
  } | null>(null);
  const currentDeviceResult =
    deviceResult?.organizationId === organizationId ? deviceResult : null;
  const devices = currentDeviceResult?.items ?? [];
  const loadingDevices = Boolean(organizationId && !currentDeviceResult);

  const [mode, setMode] = useState<BroadcastMode>("scheduled");
  const [repeat, setRepeat] = useState<BroadcastRepeat>("daily");
  const [timeMode, setTimeMode] = useState<BroadcastTimeMode>("fixed");
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>([
    null,
    null,
  ]);
  const [selectedMonthDays, setSelectedMonthDays] = useState<number[]>([]);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([]);
  const [timeSlots, setTimeSlots] = useState<BroadcastTimeSlot[]>(() => [
    { id: crypto.randomUUID(), start: "", end: "" },
  ]);
  const [playCount, setPlayCount] = useState(1);

  const [selectedSource, setSelectedSource] =
    useState<BroadcastSourceSelection | null>(null);

  const source =
    selectedSource &&
    selectedSource.facilityId === selectedFacilityId &&
    selectedSource.organizationId === selectedFacility?.organizationId
      ? selectedSource
      : null;

  const sourceDurationSeconds = source?.durationSeconds ?? 0;

  const [listedDeviceIds, setListedDeviceIds] = useState<string[]>([]);
  const [deviceIds, setDeviceIds] = useState<string[]>([]);
  const [deviceKeyword, setDeviceKeyword] = useState("");
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);

  useEffect(() => {
    setDeviceResult(null);
    if (!organizationId) return;

    let active = true;

    const loadDevices = async () => {
      try {
        const response = await deviceApi.getAll({ organizationId });
        if (!active) return;

        const items = response.map((device) => ({
          id: device.id,
          name: device.deviceName || device.deviceCode,
          facilityId: device.facilityId,
          facility: findFacilityById(facilities, device.facilityId)?.facilityName ?? "",
          address: device.installationAddress ?? "",
        }));

        setDeviceResult({ organizationId, items });
      } catch {
        if (!active) return;

        setDeviceResult({ organizationId, items: [] });
        message.error("Không thể tải danh sách thiết bị");
      }
    };

    void loadDevices();
    return () => {
      active = false;
    };
  }, [facilities, organizationId]);

  useEffect(() => {
    setSelectedSource(null);
    setListedDeviceIds([]);
    setDeviceIds([]);
    setDeviceKeyword("");
    setDeviceModalOpen(false);
  }, [selectedFacilityId]);

  const [startDate, endDate] = dateRange;
  const facilityError =
    !selectedFacilityId || !organizationId
      ? "Vui lòng chọn cơ sở hợp lệ trước khi tạo bản tin."
      : undefined;
  const sourceError =
    !facilityError && !source ? "Vui lòng chọn nguồn phát bản tin." : undefined;
  const durationError =
    source &&
    (!Number.isSafeInteger(sourceDurationSeconds) || sourceDurationSeconds <= 0)
      ? source.contentType === "Playlist"
        ? "Danh sách phát chưa có tổng thời lượng hợp lệ. Vui lòng kiểm tra danh sách phát."
        : "Nhập thời lượng lớn hơn 0 theo định dạng HH:mm:ss, ví dụ 00:00:10."
      : undefined;

  const devicesById = new Map(devices.map((device) => [device.id, device]));
  const listedDevices = listedDeviceIds.flatMap((id) => {
    const device = devicesById.get(id);
    return device ? [device] : [];
  });
  const listedIds = new Set(listedDeviceIds);
  const validDeviceIds = deviceIds.filter((id) => listedIds.has(id) && devicesById.has(id));

  let scopeError: string | undefined;
  if (!facilityError) {
    if (loadingDevices) {
      scopeError = "Đang tải thiết bị. Vui lòng đợi tải xong.";
    } else if (validDeviceIds.length !== deviceIds.length) {
      scopeError =
        "Danh sách thiết bị đã thay đổi. Vui lòng chọn lại thiết bị.";
    } else if (listedDevices.length === 0) {
      scopeError = "Bấm nút bút chì để thêm thiết bị vào danh sách.";
    } else if (validDeviceIds.length === 0) {
      scopeError = "Tích chọn ít nhất một thiết bị phát trong bảng.";
    }
  }

  const slots: CreateBroadcastTimeSlotDto[] = timeSlots.map((slot) => {
    const fixedEnd =
      timeMode === "fixed"
        ? getFixedEndTime(slot.start, sourceDurationSeconds, playCount)
        : null;

    return {
      startTime: slot.start ? slot.start + ":00" : "",
      endTime:
        timeMode === "fixed"
          ? (fixedEnd?.format("HH:mm:ss") ?? "")
          : slot.end
            ? slot.end + ":00"
            : "",
      durationSeconds: sourceDurationSeconds,
      repeatCount: playCount,
    };
  });

  const selectedRepeatDays = repeat === "weekly" ? selectedWeekdays : selectedMonthDays;

  const matchesRepeatDay = (date: Dayjs): boolean =>
    repeat === "none" || repeat === "daily" ||
    selectedRepeatDays.includes(repeat === "weekly" ? date.day() : date.date());

  const getScheduleErrors = (): BroadcastScheduleErrors => {
    if (mode === "immediate") {
      return {
        mode: "Chưa thể lưu chế độ này vì luồng lưu phạm vi thiết bị phát ngay chưa được tích hợp.",
      };
    }

    const errors: BroadcastScheduleErrors = {};

    if (!startDate || !endDate || !startDate.isValid() || !endDate.isValid()) {
      errors.dates = "Vui lòng chọn ngày bắt đầu và ngày kết thúc hợp lệ.";
    } else if (startDate.isBefore(dayjs(), "day")) {
      errors.dates = "Ngày bắt đầu không được trước ngày hiện tại.";
    } else if (endDate.isBefore(startDate, "day")) {
      errors.dates = "Ngày kết thúc phải từ ngày bắt đầu trở đi.";
    } else if (repeat === "none" && !startDate.isSame(endDate, "day")) {
      errors.dates = "Lịch không lặp phải có ngày bắt đầu và ngày kết thúc trùng nhau.";
    }

    if (repeat === "weekly" || repeat === "monthly") {
      const isWeekly = repeat === "weekly";

      if (selectedRepeatDays.length === 0) {
        errors.repeat = isWeekly
          ? "Vui lòng chọn ít nhất một thứ trong tuần."
          : "Vui lòng chọn ít nhất một ngày trong tháng.";
      } else if (startDate && endDate && !errors.dates) {
        let hasMatchingDay = false;

        for (
          let date = startDate.startOf("day");
          !date.isAfter(endDate, "day");
          date = date.add(1, "day")
        ) {
          if (matchesRepeatDay(date)) {
            hasMatchingDay = true;
            break;
          }
        }

        if (!hasMatchingDay) {
          errors.repeat = isWeekly
            ? "Khoảng hiệu lực không có thứ nào trong các thứ đã chọn."
            : "Khoảng hiệu lực không có ngày nào trong các ngày đã chọn.";
        }
      }
    }

    if (!Number.isInteger(playCount) || playCount < 1 || playCount > 999) {
      errors.playCount = "Số lần phát phải là số nguyên từ 1 đến 999.";
    }

    if (slots.length === 0) {
      errors.times = "Vui lòng thêm ít nhất một giờ phát.";
      return errors;
    }

    const clockPattern = /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
    const waitingForFixedEnd =
      timeMode === "fixed" &&
      (!source || Boolean(durationError || errors.playCount));

    for (const [index, slot] of slots.entries()) {
      const row = "Dòng " + (index + 1) + ": ";

      if (!clockPattern.test(slot.startTime)) {
        errors.times = row + "Vui lòng chọn giờ bắt đầu.";
        return errors;
      }

      if (
        !waitingForFixedEnd &&
        (!clockPattern.test(slot.endTime) || slot.endTime <= slot.startTime)
      ) {
        errors.times =
          row +
          (timeMode === "fixed"
            ? "Không tính được giờ kết thúc trong cùng ngày. Kiểm tra giờ bắt đầu, thời lượng và số lần phát."
            : "Chọn giờ kết thúc sau giờ bắt đầu trong cùng ngày.");
        return errors;
      }
    }

    if (waitingForFixedEnd) return errors;

    const orderedSlots = slots
      .map((slot, index) => ({ ...slot, row: index + 1 }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const overlapIndex = orderedSlots.findIndex(
      (slot, index) =>
        index > 0 && slot.startTime < orderedSlots[index - 1].endTime,
    );

    if (overlapIndex > 0) {
      const previous = orderedSlots[overlapIndex - 1];
      const current = orderedSlots[overlapIndex];
      errors.times =
        "Khung giờ ở dòng " +
        previous.row +
        " và dòng " +
        current.row +
        " bị trùng nhau.";
    }

    return errors;
  };

  const scheduleErrors = validationAttempted ? getScheduleErrors() : undefined;

  const handleModeChange = (nextMode: BroadcastMode) => {
    if (saving || nextMode === mode) return;

    setMode(nextMode);
    setValidationAttempted(false);
    setSaveError(null);
  };

  const validateDeviceScope = (broadcastMode: string, request: CheckConflictRequestDto) => {
    if (broadcastMode !== "Phát theo cơ sở") return;

    const facilityDeviceIds = new Set(
      devices.filter(({ facilityId }) => facilityId === request.facilityId).map(({ id }) => id),
    );
    const checkedIds = new Set(request.deviceIds ?? []);
    if (
      checkedIds.size !== facilityDeviceIds.size ||
      [...checkedIds].some((id) => !facilityDeviceIds.has(id))
    ) {
      throw new Error(
        "Tổ chức đang dùng chế độ Phát theo cơ sở. Hãy tích toàn bộ thiết bị của cơ sở hiện tại hoặc đổi sang Phát theo thiết bị để chọn riêng từng thiết bị.",
      );
    }
  };

  const handleSave = async () => {
    if (saving) return;

    setValidationAttempted(true);
    setSaveError(null);
    const currentScheduleErrors = getScheduleErrors();

    let values: BroadcastFormValues;

    try {
      values = await form.validateFields();
    } catch {
      return;
    }

    if (
      facilityError ||
      sourceError ||
      durationError ||
      scopeError ||
      Object.keys(currentScheduleErrors).length > 0 ||
      !selectedFacilityId ||
      !organizationId ||
      !source ||
      !startDate ||
      !endDate
    ) {
      return;
    }

    const dateFormat = "YYYY-MM-DDTHH:mm:ss.SSSZ";
    const startIso = startDate.startOf("day").format(dateFormat);
    const endIso = endDate.endOf("day").format(dateFormat);

    const repeatType = {
      none: "Không lặp",
      daily: "Hàng ngày",
      weekly: "Theo tuần",
      monthly: "Theo tháng",
    }[repeat];

    let repeatDays: string | undefined;

    if (repeat === "weekly") {
      repeatDays = [...new Set(selectedWeekdays)]
        .sort((a, b) => a - b)
        .map((day) => (day === 0 ? "CN" : String(day + 1)))
        .join(",");
    }

    if (repeat === "monthly") {
      repeatDays = [...new Set(selectedMonthDays)]
        .sort((a, b) => a - b)
        .join(",");
    }

    const schedule: CreateBroadcastScheduleDto = {
      startDate: startIso,
      endDate: endIso,
      repeatType,
      repeatDays,
      timeSlots: slots,
      deviceIds: validDeviceIds,
      overwrite: false,
    };

    const schedules: CreateBroadcastScheduleDto[] = [];
    if (values.broadcastType === "Ưu tiên" || startDate.isSame(endDate, "day")) {
      schedules.push(schedule);
    } else {
      for (
        let date = startDate.startOf("day");
        !date.isAfter(endDate, "day");
        date = date.add(1, "day")
      ) {
        if (matchesRepeatDay(date)) {
          schedules.push({
            ...schedule,
            startDate: date.format(dateFormat),
            endDate: date.endOf("day").format(dateFormat),
          });
        }
      }
    }

    const payload: CreateBroadcastDto = {
      broadcastCode: values.code.trim(),
      broadcastName: values.title.trim(),
      description: values.category,
      broadcastType: values.broadcastType,
      priority: values.broadcastType === "Ưu tiên" ? 1 : 2,
      contentType: source.contentType,
      ...(source.contentType === "File"
        ? { mediaId: source.id }
        : { playlistId: source.id }),
      organizationId,
      facilityId: selectedFacilityId,
      createdBy: user?.userId || undefined,
      playMode: "Phát theo lịch",
      overwrite: false,
      schedules,
    };

    const request: CheckConflictRequestDto = {
      organizationId: payload.organizationId,
      facilityId: payload.facilityId,
      deviceIds: validDeviceIds,
      startDate: startIso,
      endDate: endIso,
      repeatType,
      repeatDays,
      timeSlots: slots,
    };

    setSaving(true);
    let checkingConflict = true;

    try {
      const result = await broadcastApi.checkConflict(request);
      checkingConflict = false;
      validateDeviceScope(result.broadcastMode, request);

      if (result.hasConflict) {
        setScheduleConflict({ result, request, payload });
        return;
      }

      await broadcastApi.create(payload);
      message.success("Thêm bản tin thành công");
      navigate(ROUTES.BROADCASTS);
    } catch (error) {
      const action = checkingConflict
        ? "Không thể kiểm tra trùng lịch."
        : "Không thể lưu bản tin.";

      setSaveError(`${action} ${getErrorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const refreshScheduleConflict = async () => {
    const session = scheduleConflict;

    if (!session || selectedFacilityId !== session.payload.facilityId) {
      throw new Error("Cơ sở đã thay đổi. Vui lòng kiểm tra lại lịch phát.");
    }

    const result = await broadcastApi.checkConflict(session.request);

    if (result.hasConflict) {
      setScheduleConflict({ ...session, result });
      return;
    }

    setScheduleConflict(null);
    message.info("Lịch hiện tại đã hết trùng. Bấm Lưu để tạo bản tin.");
  };

  const overwriteScheduleConflict = async () => {
    const session = scheduleConflict;

    if (!session || selectedFacilityId !== session.payload.facilityId) {
      throw new Error("Cơ sở đã thay đổi. Vui lòng kiểm tra lại lịch phát.");
    }

    const latest = await broadcastApi.checkConflict(session.request);
    validateDeviceScope(latest.broadcastMode, session.request);

    if (
      latest.hasConflict &&
      getConflictSignature(latest) !== getConflictSignature(session.result)
    ) {
      setScheduleConflict({ ...session, result: latest });
      message.warning(
        "Danh sách trùng đã thay đổi. Vui lòng xem lại trước khi ghi đè.",
      );
      return;
    }

    const overwrite = latest.hasConflict;

    try {
      await broadcastApi.create({
        ...session.payload,
        overwrite,
        schedules: session.payload.schedules?.map((schedule) => ({
          ...schedule,
          overwrite,
        })),
      });
    } catch (error) {
      throw new Error(getErrorMessage(error));
    }

    setScheduleConflict(null);
    message.success("Thêm bản tin thành công");
    navigate(ROUTES.BROADCASTS);
  };

  return (
    <div className="create-broadcast">
      <h1 className="create-broadcast__title">Thêm bản tin điện tử</h1>

      <Form
        form={form}
        layout="vertical"
        className="create-broadcast__form"
        initialValues={{
          code: "",
          title: "",
          category: undefined,
          broadcastType: "Thường",
        }}>
        <div className="create-broadcast__main-grid">
          <div className="create-broadcast__left-column">
            <BroadcastInfo />

            <BroadcastScope
              devices={listedDevices}
              loading={loadingDevices}
              disabled={saving}
              checkedDeviceIds={validDeviceIds}
              onCheckedDeviceIdsChange={setDeviceIds}
              error={validationAttempted ? scopeError : undefined}
              deviceKeyword={deviceKeyword}
              onDeviceKeywordChange={setDeviceKeyword}
              onOpenDeviceModal={() => setDeviceModalOpen(true)}
            />
          </div>

          <div className="create-broadcast__right-column">
            <BroadcastContent
              key={selectedFacilityId ?? ""}
              facilityId={selectedFacilityId ?? undefined}
              organizationId={selectedFacility?.organizationId ?? undefined}
              value={source}
              onChange={setSelectedSource}
              sourceError={validationAttempted ? sourceError : undefined}
              durationError={validationAttempted ? durationError : undefined}
            />

            <BroadcastSchedule
              errors={scheduleErrors}
              mode={mode}
              onModeChange={handleModeChange}
              modeDisabled={saving}
              repeat={repeat}
              onRepeatChange={setRepeat}
              timeMode={timeMode}
              onTimeModeChange={setTimeMode}
              dateRange={dateRange}
              onDateRangeChange={setDateRange}
              selectedMonthDays={selectedMonthDays}
              onSelectedMonthDaysChange={setSelectedMonthDays}
              sourceDurationSeconds={sourceDurationSeconds}
              selectedWeekdays={selectedWeekdays}
              onSelectedWeekdaysChange={setSelectedWeekdays}
              timeSlots={timeSlots}
              onTimeSlotsChange={setTimeSlots}
              playCount={playCount}
              onPlayCountChange={setPlayCount}
            />
          </div>
        </div>

        {validationAttempted && facilityError && (
          <Alert type="error" showIcon message={facilityError} />
        )}

        {saveError && <Alert type="error" showIcon message={saveError} />}

        <div className="create-broadcast__footer">
          <AppButton
            variant="outline"
            width={150}
            onClick={() => navigate(ROUTES.BROADCASTS)}>
            Hủy
          </AppButton>

          <AppButton
            variant="primary"
            width={150}
            loading={saving}
            onClick={handleSave}>
            Lưu
          </AppButton>
        </div>
      </Form>

      {scheduleConflict && (
        <BroadcastConflictModal
          conflict={scheduleConflict.result}
          facilityId={scheduleConflict.payload.facilityId}
          isPriority={scheduleConflict.payload.broadcastType === "Ưu tiên"}
          onClose={() => setScheduleConflict(null)}
          onRefresh={refreshScheduleConflict}
          onOverwrite={overwriteScheduleConflict}
        />
      )}

      <DeviceSelectionModal
        open={deviceModalOpen}
        devices={devices}
        loading={loadingDevices}
        selectedIds={listedDeviceIds}
        onCancel={() => setDeviceModalOpen(false)}
        onSave={(ids) => {
          const retainedIds = new Set(ids);
          setListedDeviceIds(ids);
          setDeviceIds((current) => current.filter((id) => retainedIds.has(id)));
          setDeviceKeyword("");
          setDeviceModalOpen(false);
        }}
      />
    </div>
  );
}

export default CreateBroadcast;
