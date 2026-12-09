import { useId, useRef, useState } from "react";
import {
  Alert,
  Checkbox,
  InputNumber,
  message,
  Popover,
  Radio,
  TimePicker,
} from "antd";
import type { Dayjs } from "dayjs";
import dayjs from "dayjs";
import { CalendarDays, CircleMinus, CirclePlus } from "lucide-react";

import AppDateRangePicker from "../../../../components/common/AppDateRangePicker";
import AppIconButton from "../../../../components/common/AppIconButton";

export type BroadcastMode = "scheduled" | "immediate";
export type BroadcastRepeat = "none" | "daily" | "weekly" | "monthly";
export type BroadcastTimeMode = "fixed" | "range";

export interface BroadcastTimeSlot {
  id: string;
  start: string;
  end: string;
}

export interface BroadcastScheduleErrors {
  mode?: string;
  dates?: string;
  times?: string;
  repeat?: string;
  playCount?: string;
}

interface BroadcastScheduleProps {
  errors?: BroadcastScheduleErrors;
  mode: BroadcastMode;
  modeDisabled?: boolean;
  onModeChange: (value: BroadcastMode) => void;

  repeat: BroadcastRepeat;
  onRepeatChange: (value: BroadcastRepeat) => void;

  timeMode: BroadcastTimeMode;
  onTimeModeChange: (value: BroadcastTimeMode) => void;

  dateRange: [Dayjs | null, Dayjs | null];
  onDateRangeChange: (value: [Dayjs | null, Dayjs | null]) => void;

  selectedMonthDays: number[];
  onSelectedMonthDaysChange: (values: number[]) => void;

  sourceDurationSeconds: number;

  selectedWeekdays: number[];
  onSelectedWeekdaysChange: (values: number[]) => void;

  timeSlots: BroadcastTimeSlot[];
  onTimeSlotsChange: (values: BroadcastTimeSlot[]) => void;

  playCount: number;
  onPlayCountChange: (value: number) => void;
}

const weekdays = [
  { value: 1, label: "Thứ 2" },
  { value: 2, label: "Thứ 3" },
  { value: 3, label: "Thứ 4" },
  { value: 4, label: "Thứ 5" },
  { value: 5, label: "Thứ 6" },
  { value: 6, label: "Thứ 7" },
  { value: 0, label: "Chủ nhật" },
];

const monthDays = Array.from({ length: 31 }, (_, index) => index + 1);

const parseTime = (value: string): Dayjs | null => {
  if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) {
    return null;
  }

  const time = value.length === 5 ? `${value}:00` : value;

  const result = dayjs(`2000-01-01T${time}`);

  return result.isValid() ? result : null;
};

export function getFixedEndTime(
  start: string,
  sourceDurationSeconds: number,
  playCount: number,
): Dayjs | null {
  const startTime = parseTime(start);

  if (
    !startTime ||
    !Number.isSafeInteger(sourceDurationSeconds) ||
    sourceDurationSeconds <= 0 ||
    !Number.isInteger(playCount) ||
    playCount < 1 ||
    playCount > 999
  ) {
    return null;
  }

  const totalSeconds = sourceDurationSeconds * playCount;

  if (!Number.isSafeInteger(totalSeconds) || totalSeconds <= 0) {
    return null;
  }

  const endTime = startTime.add(totalSeconds, "second");

  if (!endTime.isSame(startTime, "day")) {
    return null;
  }

  return endTime;
}

export function BroadcastMonthDaysPicker({
  value: selectedMonthDays = [],
  onChange: onSelectedMonthDaysChange,
  disabled = false,
}: {
  value?: number[];
  onChange?: (days: number[]) => void;
  disabled?: boolean;
}) {
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  const monthPickerId = useId();

  const monthTriggerRef = useRef<HTMLButtonElement>(null);

  const selectedDays = [
    ...new Set(
      selectedMonthDays.filter(
        (day) => Number.isInteger(day) && day >= 1 && day <= 31,
      ),
    ),
  ].sort((a, b) => a - b);

  const monthDaysText = selectedDays.map((day) => `Ngày ${day}`).join(", ");

  const closeMonthPicker = () => {
    setMonthPickerOpen(false);
    monthTriggerRef.current?.focus();
  };

  const toggleMonthDay = (day: number) => {
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      return;
    }

    const nextDays = selectedDays.includes(day)
      ? selectedDays.filter((value) => value !== day)
      : [...selectedDays, day].sort((a, b) => a - b);

    onSelectedMonthDaysChange?.(nextDays);
  };

  return (
    <div className="create-broadcast__monthly-date-range">
      <Popover
        trigger="click"
        placement="bottomLeft"
        open={monthPickerOpen && !disabled}
        onOpenChange={setMonthPickerOpen}
        destroyOnHidden
        content={
          <div
            id={monthPickerId}
            className="create-broadcast__month-calendar"
            role="group"
            aria-label="Chọn ngày lặp trong tháng"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                closeMonthPicker();
              }
            }}>
            <div className="create-broadcast__month-calendar-title">
              Ngày lặp trong tháng
            </div>

            <div className="create-broadcast__month-calendar-grid">
              {monthDays.map((day) => (
                <button
                  key={day}
                  type="button"
                  className="create-broadcast__month-calendar-day"
                  aria-label={`Ngày ${day}`}
                  aria-pressed={selectedDays.includes(day)}
                  onClick={() => toggleMonthDay(day)}>
                  {day}
                </button>
              ))}
            </div>

            <div className="create-broadcast__month-calendar-footer">
              <button
                type="button"
                disabled={selectedDays.length === 0}
                onClick={() => onSelectedMonthDaysChange?.([])}>
                Xóa chọn
              </button>

              <button type="button" onClick={closeMonthPicker}>
                Xong
              </button>
            </div>
          </div>
        }>
        <button
          ref={monthTriggerRef}
          type="button"
          className="create-broadcast__month-calendar-trigger"
          disabled={disabled}
          data-filled={selectedDays.length > 0}
          aria-expanded={monthPickerOpen && !disabled}
          aria-controls={
            monthPickerOpen ? monthPickerId : undefined
          }
          aria-label={
            monthDaysText
              ? `Ngày lặp đã chọn: ${monthDaysText}`
              : "Chọn ngày lặp trong tháng"
          }>
          <span>
            {monthDaysText || "Chọn ngày lặp trong tháng"}
          </span>

          <CalendarDays size={20} aria-hidden="true" />
        </button>
      </Popover>
    </div>
  );
}

function BroadcastSchedule({
  errors,
  mode,
  modeDisabled = false,
  onModeChange,
  repeat,
  onRepeatChange,
  timeMode,
  onTimeModeChange,
  dateRange,
  onDateRangeChange,
  selectedMonthDays,
  onSelectedMonthDaysChange,
  sourceDurationSeconds,
  selectedWeekdays,
  onSelectedWeekdaysChange,
  timeSlots,
  onTimeSlotsChange,
  playCount,
  onPlayCountChange,
}: BroadcastScheduleProps) {
  const showMonthPicker = mode === "scheduled" && repeat === "monthly";

  const hasEnteredStartTime = timeSlots.some(
    (slot) => slot.start.trim() !== "",
  );

  const invalidSourceDuration =
    mode === "scheduled" &&
    timeMode === "fixed" &&
    hasEnteredStartTime &&
    (!Number.isSafeInteger(sourceDurationSeconds) ||
      sourceDurationSeconds <= 0);

  const invalidPlayCount =
    mode === "scheduled" &&
    (!Number.isInteger(playCount) || playCount < 1 || playCount > 999);

  const invalidFixedEnd =
    mode === "scheduled" &&
    timeMode === "fixed" &&
    hasEnteredStartTime &&
    !invalidSourceDuration &&
    !invalidPlayCount &&
    timeSlots.some(
      (slot) =>
        slot.start.trim() !== "" &&
        getFixedEndTime(slot.start, sourceDurationSeconds, playCount) === null,
    );

  const handleWeekdaysChange = (values: number[]) => {
    const nextDays = [...new Set(values)]
      .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
      .sort((a, b) => a - b);

    onSelectedWeekdaysChange(nextDays);
  };

  const updateTimeSlot = (
    id: string,
    field: "start" | "end",
    value: string,
  ) => {
    if (field === "end" && timeMode === "fixed") {
      return;
    }

    onTimeSlotsChange(
      timeSlots.map((slot) =>
        slot.id === id
          ? {
              ...slot,
              [field]: value,
            }
          : slot,
      ),
    );
  };

  const addTimeSlot = () => {
    const newSlot: BroadcastTimeSlot = {
      id: crypto.randomUUID(),
      start: "",
      end: "",
    };

    onTimeSlotsChange([...timeSlots, newSlot]);
  };

  const removeTimeSlot = (id: string) => {
    if (timeSlots.length <= 1) {
      message.warning("Cần ít nhất một giờ phát.");
      return;
    }

    onTimeSlotsChange(timeSlots.filter((slot) => slot.id !== id));
  };

  const handleModeChange = (value: BroadcastMode) => {
    onModeChange(value);
  };

  const handleRepeatChange = (value: BroadcastRepeat) => {
    onRepeatChange(value);
  };

  return (
    <section className="create-broadcast__section create-broadcast__schedule-section">
      <h2>2. Lịch phát bản tin</h2>

      <div className="create-broadcast__field-label">
        Chế độ phát:
        <span className="required">*</span>
      </div>

      <Radio.Group
        className="create-broadcast__segmented create-broadcast__broadcast-mode"
        value={mode}
        disabled={modeDisabled}
        optionType="button"
        buttonStyle="solid"
        onChange={(event) =>
          handleModeChange(event.target.value as BroadcastMode)
        }>
        <Radio.Button value="scheduled">Phát theo lịch</Radio.Button>

        <Radio.Button value="immediate">
          Phát ngay sau khi phê duyệt
        </Radio.Button>
      </Radio.Group>

      {mode === "immediate" && errors?.mode && (
        <div className="create-broadcast__field-error" role="alert">
          {errors.mode}
        </div>
      )}

      {mode === "scheduled" && (
        <div className="create-broadcast__schedule-box">
          <div className="create-broadcast__schedule-grid">
            <div className="create-broadcast__schedule-left">
              <div className="create-broadcast__field-label">
                Thời gian áp dụng:
                <span className="required">*</span>
              </div>

              <AppDateRangePicker
                width={530}
                value={dateRange}
                onChange={onDateRangeChange}
                startPlaceholder="Ngày bắt đầu"
                endPlaceholder="Ngày kết thúc"
                className="create-broadcast__date-range"
              />

              {errors?.dates && (
                <div className="create-broadcast__field-error" role="alert">
                  {errors?.dates}
                </div>
              )}


              <Radio.Group
                className="create-broadcast__segmented create-broadcast__time-mode"
                value={timeMode}
                optionType="button"
                buttonStyle="solid"
                onChange={(event) =>
                  onTimeModeChange(event.target.value as BroadcastTimeMode)
                }>
                <Radio.Button value="fixed">Giờ phát</Radio.Button>

                <Radio.Button value="range">Phát theo khung giờ</Radio.Button>
              </Radio.Group>

              <div className="create-broadcast__time-list">
                {timeSlots.map((slot, index) => {
                  const fixedEnd =
                    timeMode === "fixed"
                      ? getFixedEndTime(
                          slot.start,
                          sourceDurationSeconds,
                          playCount,
                        )
                      : null;

                  return (
                    <div key={slot.id} className="create-broadcast__time-row">
                      <TimePicker
                        format="HH:mm"
                        minuteStep={1}
                        inputReadOnly={false}
                        suffixIcon={null}
                        allowClear={false}
                        value={parseTime(slot.start)}
                        placeholder="08:30"
                        className="create-broadcast__start-time"
                        onChange={(value) =>
                          updateTimeSlot(
                            slot.id,
                            "start",
                            value?.format("HH:mm") ?? "",
                          )
                        }
                      />

                      <TimePicker
                        format={timeMode === "fixed" ? "HH:mm:ss" : "HH:mm"}
                        minuteStep={1}
                        inputReadOnly={false}
                        suffixIcon={null}
                        allowClear={false}
                        value={
                          timeMode === "fixed" ? fixedEnd : parseTime(slot.end)
                        }
                        placeholder={
                          timeMode === "fixed" ? "Tự tính" : "Giờ kết thúc"
                        }
                        disabled={timeMode === "fixed"}
                        className="create-broadcast__end-time"
                        onChange={(value) =>
                          updateTimeSlot(
                            slot.id,
                            "end",
                            value?.format("HH:mm") ?? "",
                          )
                        }
                      />

                      <AppIconButton
                        icon={<CircleMinus size={22} />}
                        tooltip="Xóa giờ phát"
                        size={36}
                        iconSize={22}
                        onClick={() => removeTimeSlot(slot.id)}
                        className="create-broadcast__remove-time"
                      />

                      {index === 0 && (
                        <div className="create-broadcast__play-count">
                          <label htmlFor="broadcast-play-count">
                            Số lần phát
                            <span className="required">*</span>
                          </label>

                          <InputNumber
                            id="broadcast-play-count"
                            status={errors?.playCount ? "error" : undefined}
                            aria-describedby={errors?.playCount ? "broadcast-play-count-error" : undefined}
                            min={1}
                            max={999}
                            precision={0}
                            controls={false}
                            value={playCount}
                            formatter={(value) =>
                              String(value ?? "").padStart(2, "0")
                            }
                            onChange={(value) => onPlayCountChange(value ?? 1)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="create-broadcast__add-time"
                onClick={addTimeSlot}>
                <CirclePlus size={22} />
                Thêm giờ phát
              </button>

              {errors?.times && (
                <div className="create-broadcast__field-error" role="alert">
                  {errors?.times}
                </div>
              )}

              {errors?.playCount && (
                <div
                  id="broadcast-play-count-error"
                  className="create-broadcast__field-error"
                  role="alert"
                >
                  {errors?.playCount}
                </div>
              )}

              {invalidPlayCount && !errors?.playCount && (
                <Alert
                  type="warning"
                  showIcon
                  style={{
                    marginTop: 12,
                  }}
                  message="Số lần phát phải là số nguyên từ 1 đến 999."
                />
              )}

              {invalidSourceDuration && !errors && (
                <Alert
                  type="warning"
                  showIcon
                  style={{
                    marginTop: 12,
                  }}
                  message="Chưa có thời lượng nguồn phát hợp lệ để tính giờ kết thúc. Vui lòng chọn nguồn phát có thời lượng lớn hơn 0."
                />
              )}

              {invalidFixedEnd && !errors?.times && (
                <Alert
                  type="error"
                  showIcon
                  style={{
                    marginTop: 12,
                  }}
                  message="Không thể tính giờ kết thúc hoặc lịch phát vượt sang ngày hôm sau. Vui lòng điều chỉnh giờ bắt đầu hoặc số lần phát."
                />
              )}
            </div>

            <div className="create-broadcast__schedule-right">
              <div className="create-broadcast__field-label">
                Kiểu lặp lại bản tin
              </div>

              <Radio.Group
                className="create-broadcast__segmented create-broadcast__repeat-mode"
                value={repeat}
                optionType="button"
                buttonStyle="solid"
                onChange={(event) =>
                  handleRepeatChange(event.target.value as BroadcastRepeat)
                }>
                <Radio.Button value="none">Không lặp</Radio.Button>
                <Radio.Button value="daily">Lặp hằng ngày</Radio.Button>

                <Radio.Button value="weekly">
                  Lặp theo tuần vào các ngày
                </Radio.Button>

                <Radio.Button value="monthly">
                  Lặp theo tháng vào các ngày
                </Radio.Button>
              </Radio.Group>

              {repeat === "weekly" && (
                <Checkbox.Group
                  className="create-broadcast__weekdays"
                  value={selectedWeekdays}
                  onChange={(values) =>
                    handleWeekdaysChange(values as number[])
                  }>
                  {weekdays.map((day) => (
                    <Checkbox key={day.value} value={day.value}>
                      {day.label}
                    </Checkbox>
                  ))}
                </Checkbox.Group>
              )}

              {showMonthPicker && (
                <BroadcastMonthDaysPicker value={selectedMonthDays} onChange={onSelectedMonthDaysChange} disabled={modeDisabled} />
              )}

              {errors?.repeat && (
                <div className="create-broadcast__field-error" role="alert">
                  {errors?.repeat}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default BroadcastSchedule;
