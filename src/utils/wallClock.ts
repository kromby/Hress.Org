const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Formats a local Date as wall-clock time ("2026-11-20T20:00:00"), with no time zone.
 * Events are in Iceland, so the picked date and time stay as chosen regardless of the
 * browser's time zone. Sending a Date via toISOString() would shift it for anyone abroad.
 */
export const toWallClockString = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
  `T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
