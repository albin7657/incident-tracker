const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// "25 Dec 2026, 14:05" in the browser's own locale; "" for a missing or invalid date
export function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateTime.format(date);
}

// A duration in milliseconds as "45s", "12m", "2h 15m" or "3d 4h".
// Each step rounds at its own unit first and then checks whether the result has outgrown
// that unit, so it rolls over instead of showing 60s, 60m or 24h:
// 59 999 ms → "1m", 3 599 999 ms → "1h", 86 399 999 ms → "1d".
export function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) return restMinutes ? `${hours}h ${restMinutes}m` : `${hours}h`;

  const totalHours = Math.round(ms / 3600000);
  const days = Math.floor(totalHours / 24);
  const restHours = totalHours % 24;
  return restHours ? `${days}d ${restHours}h` : `${days}d`;
}
