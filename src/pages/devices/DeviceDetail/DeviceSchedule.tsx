import { useEffect, useMemo, useRef, useState } from "react";
import { message } from "antd";
import { ChevronLeft, ChevronRight, Clock3, Star, Radio } from "lucide-react";

import { broadcastApi } from "../../../api/broadcastApi";
import type { BroadcastDetailResponseDto } from "../../../types/broadcast.types";
import "./DeviceSchedule.css";

interface DeviceScheduleProps {
  deviceId: string;
}

type ScheduleGroup = "normal" | "priority";
type ScheduleStatus = "playing" | "scheduled" | "completed";

interface DeviceScheduleEntry {
  id: string;
  deviceId: string;
  title: string;
  group: ScheduleGroup;
  startTime: string;
  endTime: string;
  date: string;
  priority: boolean;
  status: ScheduleStatus;
}

interface PositionedScheduleEntry {
  item: DeviceScheduleEntry;
  left: number;
  width: number;
  top: number;
}

interface ScheduleTimelineRow {
  key: ScheduleGroup;
  label: string;
  minHeight: number;
  events: PositionedScheduleEntry[];
}

const scheduleGroups: { key: ScheduleGroup; label: string }[] = [
  { key: "normal", label: "Tin thường" },
  { key: "priority", label: "Tin ưu tiên" },
];

function scheduleOccursOnDate(
  schedule: BroadcastDetailResponseDto["schedules"][number],
  date: string,
): boolean {
  const startDate = schedule.startDate.slice(0, 10);
  const endDate = schedule.endDate.slice(0, 10);
  if (date < startDate || date > endDate) return false;

  const repeat = (schedule.repeatType ?? "").toLowerCase();
  if (repeat.includes("daily") || repeat.includes("hàng ngày")) return true;

  const selected = new Date(`${date}T00:00:00`);
  if (repeat.includes("weekly") || repeat.includes("tuần")) {
    const weekday = selected.getDay() === 0 ? "CN" : String(selected.getDay() + 1);
    return (schedule.repeatDays ?? "")
      .split(",")
      .map((value) => value.trim().toUpperCase())
      .includes(weekday);
  }

  if (repeat.includes("monthly") || repeat.includes("tháng")) {
    return (schedule.repeatDays ?? "")
      .split(",")
      .map((value) => value.trim())
      .includes(String(selected.getDate()));
  }

  return date === startDate;
}

function mapBroadcastSchedules(
  broadcast: BroadcastDetailResponseDto,
  deviceId: string,
  rangeStart: string,
  rangeEnd: string,
): DeviceScheduleEntry[] {
  const status = (broadcast.status ?? "").toLowerCase();
  const mappedStatus = status.includes("play") || status.includes("đang phát")
    ? "playing"
    : status.includes("finish") || status.includes("hoàn thành")
      ? "completed"
      : "scheduled";

  return (broadcast.schedules ?? []).flatMap((schedule) => {
    const assigned = schedule.devices?.some((device) => device.deviceId === deviceId);
    if (!assigned) return [];

    const startDate = schedule.startDate.slice(0, 10) < rangeStart
      ? rangeStart
      : schedule.startDate.slice(0, 10);
    const scheduleEndDate = schedule.endDate.slice(0, 10);
    const endDate = scheduleEndDate > rangeEnd ? rangeEnd : scheduleEndDate;
    const visibleDates: string[] = [];
    const cursor = new Date(`${startDate}T00:00:00`);
    const last = new Date(`${endDate}T00:00:00`);

    while (cursor <= last) {
      const date = formatDate(cursor);
      if (scheduleOccursOnDate(schedule, date)) visibleDates.push(date);
      cursor.setDate(cursor.getDate() + 1);
    }

    return visibleDates.flatMap((date) =>
      (schedule.timeSlots ?? []).map((slot, index) => ({
        id: `${schedule.id}-${date}-${slot.id ?? index}`,
        deviceId,
        title: broadcast.broadcastName,
        group: broadcast.isPriority ? "priority" : "normal",
        startTime: slot.startTime,
        endTime: slot.endTime,
        date,
        priority: broadcast.isPriority,
        status: mappedStatus,
      })),
    );
  });
}

const START_HOUR = 6;
const END_HOUR = 14;
const MIN_HOUR_WIDTH = 100;
const CATEGORY_WIDTH = 150;

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseTime(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours + minutes / 60;
}

function getScheduleStyle(item: DeviceScheduleEntry, hourWidth: number) {
  const start = parseTime(item.startTime);
  const end = parseTime(item.endTime);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }

  const visibleStart = Math.max(start, START_HOUR);
  const visibleEnd = Math.min(end, END_HOUR);

  if (visibleEnd <= visibleStart) {
    return null;
  }

  return {
    left: (visibleStart - START_HOUR) * hourWidth,
    width: (visibleEnd - visibleStart) * hourWidth,
  };
}

function DeviceSchedule({ deviceId }: DeviceScheduleProps) {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [scheduleData, setScheduleData] = useState<DeviceScheduleEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [timelineWidth, setTimelineWidth] = useState(
    (END_HOUR - START_HOUR) * MIN_HOUR_WIDTH,
  );
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const element = tableScrollRef.current;
    if (!element) return;

    const updateTimelineWidth = () => {
      const availableWidth = element.clientWidth - CATEGORY_WIDTH;
      setTimelineWidth(
        Math.max(
          (END_HOUR - START_HOUR) * MIN_HOUR_WIDTH,
          availableWidth,
        ),
      );
    };

    updateTimelineWidth();
    const observer = new ResizeObserver(updateTimelineWidth);
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  const selectedDateString = formatDate(selectedDate);
  const selectedYear = selectedDate.getFullYear();
  const selectedMonth = selectedDate.getMonth();

  useEffect(() => {
    let active = true;
    const monthStart = new Date(
      selectedYear,
      selectedMonth,
      1,
    );
    const monthEnd = new Date(
      selectedYear,
      selectedMonth + 1,
      0,
    );
    const rangeStart = formatDate(monthStart);
    const rangeEnd = formatDate(monthEnd);

    const loadSchedules = async () => {
      setLoading(true);
      setScheduleData([]);

      try {
        const firstPage = await broadcastApi.getList({
          deviceId,
          fromDate: `${rangeStart}T00:00:00`,
          toDate: `${rangeEnd}T23:59:59`,
          pageIndex: 1,
          pageSize: 100,
        });

        const pages = [firstPage];
        for (let pageIndex = 2; pageIndex <= firstPage.totalPages; pageIndex += 1) {
          pages.push(
            await broadcastApi.getList({
              deviceId,
              fromDate: `${rangeStart}T00:00:00`,
              toDate: `${rangeEnd}T23:59:59`,
              pageIndex,
              pageSize: 100,
            }),
          );
        }

        const broadcasts = pages.flatMap((page) => page.items);
        const details = await Promise.all(
          broadcasts.map((broadcast) => broadcastApi.getById(broadcast.id)),
        );

        if (active) {
          setScheduleData(
            details.flatMap((broadcast) =>
              mapBroadcastSchedules(broadcast, deviceId, rangeStart, rangeEnd),
            ),
          );
        }
      } catch (error) {
        if (active) {
          message.error(
            error instanceof Error
              ? error.message
              : "Không thể tải lịch phát thiết bị.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadSchedules();

    return () => {
      active = false;
    };
  }, [deviceId, selectedYear, selectedMonth]);

  const monthLabel = `Tháng ${
    selectedDate.getMonth() + 1
  } ${selectedDate.getFullYear()}`;

  const calendarDays = useMemo(() => {
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();

    const daysInMonth = new Date(year, month + 1, 0).getDate();

    return Array.from(
      { length: daysInMonth },
      (_, index) => new Date(year, month, index + 1),
    );
  }, [selectedDate]);

  const schedules = useMemo(() => {
    return scheduleData.filter(
      (item) => item.deviceId === deviceId && item.date === selectedDateString,
    );
  }, [deviceId, selectedDateString, scheduleData]);

  const hours = useMemo(
    () =>
      Array.from(
        { length: END_HOUR - START_HOUR + 1 },
        (_, index) => START_HOUR + index,
      ),
    [],
  );

  const nowInHours = now.getHours() + now.getMinutes() / 60;
  const hourWidth = timelineWidth / (END_HOUR - START_HOUR);

  const timelineRows = useMemo<ScheduleTimelineRow[]>(() =>
    scheduleGroups.map((group) => {
      const laneEnds: number[] = [];
      const events: PositionedScheduleEntry[] = [];
      const entries = schedules
        .filter((item) => item.group === group.key)
        .sort((a, b) => parseTime(a.startTime) - parseTime(b.startTime));

      entries.forEach((item) => {
        const position = getScheduleStyle(item, hourWidth);
        if (!position) return;

        // Give short broadcasts enough room for their title and time. Place
        // overlapping cards on separate lanes so their labels remain readable.
        const width = Math.min(
          Math.max(position.width, 156),
          Math.max(156, timelineWidth - position.left),
        );
        let lane = laneEnds.findIndex((laneEnd) => laneEnd <= position.left);
        if (lane < 0) lane = laneEnds.length;
        laneEnds[lane] = position.left + width + 8;
        events.push({ item, left: position.left, width, top: 8 + lane * 78 });
      });

      return {
        key: group.key,
        label: group.label,
        minHeight: Math.max(80, laneEnds.length * 78 + 16),
        events,
      };
    }), [schedules, hourWidth, timelineWidth]);

  const showCurrentTime =
    selectedDateString === formatDate(now) &&
    nowInHours >= START_HOUR &&
    nowInHours <= END_HOUR;

  const currentTimeLeft = (nowInHours - START_HOUR) * hourWidth;

  const changeMonth = (offset: number) => {
    setSelectedDate((current) => {
      const nextDate = new Date(
        current.getFullYear(),
        current.getMonth() + offset,
        1,
      );

      return nextDate;
    });
  };

  return (
    <section className="device-schedule">
      <div className="device-schedule__header">
        <h2>Lịch phát thiết bị</h2>

        <div className="device-schedule__month">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            aria-label="Tháng trước">
            <ChevronLeft size={18} />
          </button>

          <span>{monthLabel}</span>

          <button
            type="button"
            onClick={() => changeMonth(1)}
            aria-label="Tháng sau">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="device-schedule__calendar">
        {calendarDays.map((day) => {
          const dateKey = formatDate(day);
          const active = dateKey === selectedDateString;

          return (
            <button
              type="button"
              key={dateKey}
              className={[
                "device-schedule__day",
                active ? "device-schedule__day--active" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={active}
              onClick={() => setSelectedDate(day)}>
              <span className="device-schedule__weekday">
                {WEEKDAYS[day.getDay()]}
              </span>

              <span className="device-schedule__day-number">
                {day.getDate()}
              </span>
            </button>
          );
        })}
      </div>

      <div className="device-schedule__table-scroll" ref={tableScrollRef}>
        <div className="device-schedule__table">
          <div className="device-schedule__categories">
            <div className="device-schedule__category-heading">Loại bản tin</div>

            {timelineRows.map((row) => (
              <div key={row.key} className="device-schedule__category" style={{ minHeight: row.minHeight }}>
                {row.label}
              </div>
            ))}
          </div>

          <div
            className="device-schedule__timeline"
            style={{ width: timelineWidth }}>
            <div className="device-schedule__hours">
              {hours.map((hour) => (
                <span
                  key={hour}
                  className={[
                    "device-schedule__hour",
                    hour === END_HOUR ? "device-schedule__hour--last" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={{
                    left: (hour - START_HOUR) * hourWidth,
                    width: hour === END_HOUR ? undefined : hourWidth,
                  }}>
                  {hour}:00
                </span>
              ))}
            </div>

            <div
              className="device-schedule__timeline-body"
              style={{ backgroundSize: `${hourWidth}px 100%` }}>
              {timelineRows.map((row) => {
                return (
                  <div
                    key={row.key}
                    className="device-schedule__timeline-row"
                    style={{ minHeight: row.minHeight }}>
                    {row.events.map(({ item, left, width, top }) => {
                      return (
                        <div
                          key={item.id}
                          className={[
                            "device-schedule__event",
                            item.priority
                              ? "device-schedule__event--priority"
                              : "",
                            item.status === "playing"
                              ? "device-schedule__event--playing"
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          style={{
                            left,
                            width,
                            top,
                          }}
                          title={`${item.title}: ${item.startTime} - ${item.endTime}`}>
                          <div className="device-schedule__event-title">
                            {item.title}
                          </div>

                          <div className="device-schedule__event-time">
                            <Clock3 size={12} />
                            <span>
                              {item.startTime} - {item.endTime}
                            </span>
                          </div>

                          {item.priority && (
                            <div className="device-schedule__priority">
                              <Star size={12} />
                              <span>Tin ưu tiên</span>
                            </div>
                          )}

                          {item.status === "playing" && (
                            <Radio
                              className="device-schedule__playing-icon"
                              size={15}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {showCurrentTime && (
                <div
                  className="device-schedule__current-time"
                  style={{ left: currentTimeLeft }}
                  aria-label="Thời gian hiện tại"
                  title={`Hiện tại: ${now.toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`}>
                  <span className="device-schedule__current-time-dot" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {!loading && schedules.length === 0 && (
        <div className="device-schedule__empty">
          Không có lịch phát trong ngày đã chọn.
        </div>
      )}
      {loading && (
        <div className="device-schedule__empty">Đang tải lịch phát...</div>
      )}
    </section>
  );
}

export default DeviceSchedule;
