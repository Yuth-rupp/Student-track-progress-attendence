/**
 * Strict device-local date & time utilities.
 * Never derives YYYY-MM-DD keys from UTC (toISOString).
 */

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Returns device local date as "YYYY-MM-DD". */
export function getLocalDateStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Returns device local month as "YYYY-MM". */
export function getLocalMonthStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/** Returns device local time as "HH:mm". */
export function getLocalTimeHHMM(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Returns a local ISO-like timestamp without UTC shift ("YYYY-MM-DDTHH:mm:ss"). */
export function getLocalTimestamp(date: Date = new Date()): string {
  return `${getLocalDateStr(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/** Parses "YYYY-MM-DD" into a Date at local noon to avoid DST boundary flips. */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Adds days to a "YYYY-MM-DD" local date string. */
export function addDays(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return getLocalDateStr(dt);
}

/** Day of week: 0 = Sunday ... 6 = Saturday. */
export function getDayOfWeek(dateStr: string): number {
  return parseLocalDate(dateStr).getDay();
}

/** Converts "HH:mm" to minutes since midnight. */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Compares two YYYY-MM-DD date strings: -1, 0, or 1. */
export function compareDates(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Returns true if dateStr is within [startDate, endDate] inclusive. */
export function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}

/** Enumerates every local date string between startDate and endDate inclusive (capped for safety). */
export function expandDateRange(startDate: string, endDate: string, maxDays = 180): string[] {
  const dates: string[] = [];
  if (startDate > endDate) return dates;
  let current = startDate;
  while (current <= endDate && dates.length < maxDays) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}

/** Returns natural Khmer day period: morning (<12), afternoon (12-16), evening (>=17). */
export function getKhmerDayPeriod(hour24: number): string {
  if (hour24 < 12) return 'ព្រឹក';
  if (hour24 <= 16) return 'រសៀល';
  return 'ល្ងាច';
}

/** Formats "HH:mm" to friendly local 12h clock (or natural Khmer day period). */
export function formatTimeRange(startTime: string, endTime: string, lang: 'en' | 'km'): string {
  const fmt = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    const period = lang === 'km' ? getKhmerDayPeriod(h) : h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${pad2(m || 0)} ${period}`;
  };
  return `${fmt(startTime)} – ${fmt(endTime)}`;
}

/** Formats a local timestamp string into short "h:mm AM" / natural Khmer period. */
export function formatSavedTime(timestamp: string, lang: 'en' | 'km'): string {
  const timePart = timestamp.split('T')[1] || '';
  const [hStr, mStr] = timePart.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const period = lang === 'km' ? getKhmerDayPeriod(h) : h >= 12 ? 'PM' : 'AM';
  return `${hour12}:${pad2(m)} ${period}`;
}

export const KH_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
] as const;

export const KH_WEEKDAYS_LONG = [
  'អាទិត្យ',
  'ចន្ទ',
  'អង្គារ',
  'ពុធ',
  'ព្រហស្បតិ៍',
  'សុក្រ',
  'សៅរ៍',
] as const;

export const KH_WEEKDAYS_SHORT = ['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស'] as const;

export const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getWeekdayShortHeaders(lang: 'en' | 'km'): readonly string[] {
  return lang === 'km' ? KH_WEEKDAYS_SHORT : EN_WEEKDAYS_SHORT;
}

/** Formats YYYY-MM-DD into a human readable date in EN or KH without relying on Intl for Khmer. */
export function formatDisplayDate(dateStr: string, lang: 'en' | 'km', style: 'long' | 'short' = 'long'): string {
  const dt = parseLocalDate(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr;

  if (lang === 'km') {
    const monthName = KH_MONTHS[dt.getMonth()];
    const day = dt.getDate();
    if (style === 'short') {
      return `${day} ${monthName}`;
    }
    const weekday = KH_WEEKDAYS_SHORT[dt.getDay()];
    return `${weekday} ${day} ${monthName} ${dt.getFullYear()}`;
  }

  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: style === 'long' ? 'short' : undefined,
      month: 'short',
      day: 'numeric',
      year: style === 'long' ? 'numeric' : undefined,
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Shifts a YYYY-MM month string by delta months. */
export function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + delta, 1, 12, 0, 0, 0);
  return getLocalMonthStr(dt);
}

/** Returns all local YYYY-MM-DD dates in a given YYYY-MM month. */
export function getMonthDates(monthStr: string): string[] {
  const [y, m] = monthStr.split('-').map(Number);
  const totalDays = new Date(y, m || 1, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= totalDays; d += 1) {
    out.push(`${y}-${pad2(m || 1)}-${pad2(d)}`);
  }
  return out;
}

/** Formats YYYY-MM as a localized month label without relying on Intl for Khmer. */
export function formatMonthLabel(monthStr: string, lang: 'en' | 'km'): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthStr;

  if (lang === 'km') {
    return `${KH_MONTHS[m - 1]} ${y}`;
  }

  const dt = new Date(y, m - 1, 1, 12, 0, 0, 0);
  try {
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(dt);
  } catch {
    return monthStr;
  }
}

/** Returns whole days elapsed since a local ISO-like timestamp, or null if invalid. */
export function daysSinceTimestamp(ts: string | null): number | null {
  if (!ts) return null;
  const parsed = new Date(ts);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.floor((Date.now() - parsed.getTime()) / (24 * 60 * 60 * 1000));
}
