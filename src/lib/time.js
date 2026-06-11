// School-day time helpers. Times are stored as minutes since midnight.
// Input like "9:10" or "1:25" has no AM/PM — hours 1-6 are treated as PM,
// which matches a typical school day (roughly 7:00 AM to 6:55 PM).

export function parseTime(str) {
  if (!str) return null;
  const m = String(str).trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h > 23 || min > 59) return null;
  const suffix = m[3] ? m[3].toLowerCase() : null;
  if (suffix === 'pm' && h !== 12) h += 12;
  else if (suffix === 'am' && h === 12) h = 0;
  else if (!suffix && h >= 1 && h <= 6) h += 12;
  return h * 60 + min;
}

export function formatTime(mins) {
  if (mins == null) return '';
  let h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function formatRange(start, end) {
  return `${formatTime(start)} - ${formatTime(end)}`;
}

// Snap minutes down/up to a 5-minute boundary.
export const snapDown = (mins) => Math.floor(mins / 5) * 5;
export const snapUp = (mins) => Math.ceil(mins / 5) * 5;
