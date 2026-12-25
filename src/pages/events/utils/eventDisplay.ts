import { EventItem } from "../../../types/event";

export interface WallClockDate {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayKey: string;
}

export interface EventDayGroup {
  dayKey: string;
  label: string;
  isToday: boolean;
  events: EventItem[];
}

export interface EventLink {
  kind: "internal" | "external";
  href: string;
}

const MS_PER_DAY = 86_400_000;

const WALL_CLOCK_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/;

const ICELANDIC_MONTHS = [
  "janúar",
  "febrúar",
  "mars",
  "apríl",
  "maí",
  "júní",
  "júlí",
  "ágúst",
  "september",
  "október",
  "nóvember",
  "desember",
];

const pad = (value: number) => String(value).padStart(2, "0");

const isValidCalendarDate = (year: number, month: number, day: number) => {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
};

export const parseWallClockDate = (value: string): WallClockDate | null => {
  const match = WALL_CLOCK_RE.exec(value.trim());
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayKey: `${match[1]}-${match[2]}-${match[3]}`,
  };
};

const toUtcTimestamp = (parts: WallClockDate) =>
  Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );

export const formatEventDayLabel = (
  parts: WallClockDate,
  now: Date = new Date()
): { label: string; isToday: boolean } => {
  const todayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const eventUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day);
  const diffDays = (eventUtcMs - todayUtcMs) / MS_PER_DAY;

  if (diffDays === 0) {
    return { label: "Í dag", isToday: true };
  }
  if (diffDays === 1) {
    return { label: "Á morgun", isToday: false };
  }
  return {
    label: `${parts.day}. ${ICELANDIC_MONTHS[parts.month - 1]}`,
    isToday: false,
  };
};

export const formatEventTime = (
  event: Pick<EventItem, "date" | "startTimeString">
): string | null => {
  const explicit = event.startTimeString?.trim();
  if (explicit) {
    return explicit === "00:00" ? null : explicit;
  }

  const parsed = parseWallClockDate(event.date);
  if (!parsed || (parsed.hour === 0 && parsed.minute === 0)) {
    return null;
  }
  return `${pad(parsed.hour)}:${pad(parsed.minute)}`;
};

// Browsers drop tabs and line breaks from links, so "/<tab>/host" would lead to another site.
const hasControlCharacter = (value: string) =>
  Array.from(value).some((character) => character < " ");

export const classifyEventLink = (
  rawLink?: string | null
): EventLink | null => {
  const link = rawLink?.trim();
  if (!link || hasControlCharacter(link)) {
    return null;
  }
  if (/^\/(?![/\\])/.test(link)) {
    return { kind: "internal", href: link };
  }
  if (!/^https?:\/\//i.test(link)) {
    return null;
  }

  try {
    const parsed = new URL(link);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return { kind: "external", href: link };
    }
    return null;
  } catch {
    return null;
  }
};

export const groupEventsByDay = (
  events: EventItem[],
  now: Date = new Date()
): EventDayGroup[] => {
  const parsedItems: Array<{ event: EventItem; parsed: WallClockDate }> = [];
  for (const event of events) {
    const parsed = parseWallClockDate(event.date);
    if (parsed) {
      parsedItems.push({ event, parsed });
    }
  }

  parsedItems.sort(
    (a, b) => toUtcTimestamp(a.parsed) - toUtcTimestamp(b.parsed)
  );

  const groups: EventDayGroup[] = [];
  for (const { event, parsed } of parsedItems) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.dayKey === parsed.dayKey) {
      lastGroup.events.push(event);
    } else {
      const { label, isToday } = formatEventDayLabel(parsed, now);
      groups.push({
        dayKey: parsed.dayKey,
        label,
        isToday,
        events: [event],
      });
    }
  }

  return groups;
};
