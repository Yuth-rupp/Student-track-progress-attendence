import {
  AttendanceRecord,
  ClassRecord,
  MonthLockRecord,
  SessionRecord,
  StudentRecord,
} from '../types/models';
import { getDayOfWeek, getLocalDateStr, getLocalTimeHHMM, timeToMinutes } from './date';

export interface AttendanceCounts {
  present: number;
  late: number;
  permission: number;
  absent: number;
  unmarked: number;
  totalRoster: number;
  /** (Present + Late) / (Present + Late + Absent) * 100, or null when denominator is 0 */
  percentage: number | null;
}

export function makeSessionId(classId: string, date: string): string {
  return `${classId}_${date}`;
}

export function makeAttendanceId(classId: string, date: string, studentId: string): string {
  return `${classId}_${date}_${studentId}`;
}

/**
 * Attendance % = (Present + Late) / (Present + Late + Absent).
 * Permission and unmarked are excluded. Returns null when denominator is 0.
 */
export function calculateAttendancePct(present: number, late: number, absent: number): number | null {
  const denom = present + late + absent;
  if (denom === 0) return null;
  return Math.round(((present + late) / denom) * 100);
}

export function formatAttendancePct(pct: number | null): string {
  return pct === null ? '—' : `${pct}%`;
}

/**
 * Resolves the roster for a given class and date:
 * - Active students are always included.
 * - Archived students are excluded from new sessions,
 *   but remain included in past sessions where they have attendance records.
 */
export function getSessionRoster(
  classId: string,
  date: string,
  students: StudentRecord[],
  attendance: AttendanceRecord[],
): StudentRecord[] {
  const recordedStudentIds = new Set(
    attendance
      .filter((a) => a.classId === classId && a.date === date)
      .map((a) => a.studentId),
  );

  return students
    .filter((s) => s.classId === classId && (!s.archived || recordedStudentIds.has(s.id)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function computeSessionCounts(
  roster: StudentRecord[],
  attendanceMap: Map<string, AttendanceRecord>,
): AttendanceCounts {
  let present = 0;
  let late = 0;
  let permission = 0;
  let absent = 0;
  let unmarked = 0;

  for (const student of roster) {
    const rec = attendanceMap.get(student.id);
    if (!rec) {
      unmarked += 1;
    } else if (rec.status === 'present') {
      present += 1;
    } else if (rec.status === 'late') {
      late += 1;
    } else if (rec.status === 'permission') {
      permission += 1;
    } else if (rec.status === 'absent') {
      absent += 1;
    }
  }

  return {
    present,
    late,
    permission,
    absent,
    unmarked,
    totalRoster: roster.length,
    percentage: calculateAttendancePct(present, late, absent),
  };
}

export type SessionCompletionState = 'done' | 'pending' | 'empty' | 'cancelled' | 'holiday';

/**
 * A session is Done when every active student in that class has a status.
 * Cancelled and Holiday override completion state.
 */
export function getSessionCompletionState(
  classId: string,
  date: string,
  students: StudentRecord[],
  sessions: SessionRecord[],
  attendance: AttendanceRecord[],
): SessionCompletionState {
  const session = sessions.find((s) => s.classId === classId && s.date === date);
  if (session?.status === 'cancelled') return 'cancelled';
  if (session?.status === 'holiday') return 'holiday';

  const activeStudents = students.filter((s) => s.classId === classId && !s.archived);
  if (activeStudents.length === 0) return 'empty';

  const recordedIds = new Set(
    attendance
      .filter((a) => a.classId === classId && a.date === date)
      .map((a) => a.studentId),
  );

  const allActiveMarked = activeStudents.every((s) => recordedIds.has(s.id));
  return allActiveMarked ? 'done' : 'pending';
}

/**
 * Minutes late auto-fill rule:
 * Auto-filled ONLY when marking today's session between class start and end time.
 * Otherwise returns null (blank for the teacher to type).
 */
export function getAutoMinutesLate(cls: ClassRecord, date: string, now: Date = new Date()): number | null {
  const today = getLocalDateStr(now);
  if (date !== today) return null;

  const nowMins = timeToMinutes(getLocalTimeHHMM(now));
  const startMins = timeToMinutes(cls.startTime);
  const endMins = timeToMinutes(cls.endTime);

  if (nowMins >= startMins && nowMins <= endMins) {
    return Math.max(0, nowMins - startMins);
  }
  return null;
}

/**
 * On-Time Streak = consecutive Present sessions (ignoring Cancelled/Holiday).
 * Late or Absent resets it. Permission does not break or increment it.
 */
export function calculateOnTimeStreak(
  studentId: string,
  classId: string,
  attendance: AttendanceRecord[],
  sessions: SessionRecord[],
): number {
  const skippedDates = new Set(
    sessions
      .filter((s) => s.classId === classId && (s.status === 'cancelled' || s.status === 'holiday'))
      .map((s) => s.date),
  );

  const records = attendance
    .filter((a) => a.studentId === studentId && a.classId === classId && !skippedDates.has(a.date))
    .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));

  let streak = 0;
  for (const r of records) {
    if (r.status === 'present') {
      streak += 1;
    } else if (r.status === 'permission') {
      // Does not break or increment streak
      continue;
    } else {
      // Late or Absent resets streak
      break;
    }
  }
  return streak;
}

/**
 * Needs Attention = 3 or more Absences, or 4 or more Lates, in the selected month.
 */
export function isNeedsAttention(absences: number, lates: number): boolean {
  return absences >= 3 || lates >= 4;
}

const AVATAR_PALETTE = [
  { bg: '#6C3BFF', text: '#FFFFFF' }, // Grape
  { bg: '#FF6FB5', text: '#14121F' }, // Bubblegum
  { bg: '#22C55E', text: '#FFFFFF' }, // Fresh green
  { bg: '#38BDF8', text: '#0B2533' }, // Sky
  { bg: '#F59E0B', text: '#14121F' }, // Amber
  { bg: '#FF5A5F', text: '#FFFFFF' }, // Coral
  { bg: '#8E6BFF', text: '#FFFFFF' }, // Lavender
  { bg: '#14B8A6', text: '#FFFFFF' }, // Teal
];

export function getAvatarColors(seed: string): { bg: string; text: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function firstGrapheme(str: string): string {
  const s = str.trim();
  if (!s) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('km', { granularity: 'grapheme' });
    const first = seg.segment(s)[Symbol.iterator]().next();
    return first.value ? first.value.segment : s.slice(0, 1);
  }
  return Array.from(s)[0] || '';
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  // Khmer script combines consonant + vowel/subscript signs cleanly with grapheme clusters
  const hasKhmer = /[\u1780-\u17FF]/.test(cleaned);
  if (hasKhmer) {
    if (parts.length === 1) return firstGrapheme(parts[0]);
    return firstGrapheme(parts[0]);
  }
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (firstGrapheme(parts[0]) + firstGrapheme(parts[parts.length - 1])).toUpperCase();
}

/**
 * Class streak = consecutive recent active sessions where 100% of marked students
 * were Present or Permission (or zero absences), going backwards from the latest session.
 */
export function calculateClassStreak(
  classId: string,
  attendance: AttendanceRecord[],
  sessions: SessionRecord[],
): number {
  const skippedDates = new Set(
    sessions
      .filter((s) => s.classId === classId && (s.status === 'cancelled' || s.status === 'holiday'))
      .map((s) => s.date),
  );
  const byDate = new Map<string, AttendanceRecord[]>();
  for (const r of attendance) {
    if (r.classId !== classId || skippedDates.has(r.date)) continue;
    const list = byDate.get(r.date) || [];
    list.push(r);
    byDate.set(r.date, list);
  }
  const dates = Array.from(byDate.keys()).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
  let streak = 0;
  for (const d of dates) {
    const recs = byDate.get(d) || [];
    if (recs.length === 0) continue;
    const hasAbsent = recs.some((r) => r.status === 'absent');
    if (hasAbsent) break;
    streak += 1;
  }
  return streak;
}

/**
 * Picks the smartest default active class for a given local date (YYYY-MM-DD)
 * using existing meetingDays, startTime, and endTime fields:
 * 1. Filter active (non-archived) classes.
 * 2. Filter classes scheduled for dateStr's day of week.
 * 3. Sort scheduled classes by startTime ascending.
 * 4. If viewing today: prefer currently in-session class, else next upcoming class.
 * 5. Otherwise (past/future or after all classes ended): first scheduled class.
 * 6. Fallback when none scheduled on that day: first active class.
 */
export function pickDefaultClassForDate(
  classes: ClassRecord[],
  dateStr: string,
  now: Date = new Date(),
): string | null {
  const active = classes.filter((c) => !c.archived);
  if (active.length === 0) return null;

  const dow = getDayOfWeek(dateStr);
  const scheduled = active
    .filter((c) => Array.isArray(c.meetingDays) && c.meetingDays.includes(dow))
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  if (scheduled.length === 0) return active[0].id;
  if (scheduled.length === 1) return scheduled[0].id;

  if (dateStr === getLocalDateStr(now)) {
    const nowMins = timeToMinutes(getLocalTimeHHMM(now));
    const inSession = scheduled.find(
      (c) => nowMins >= timeToMinutes(c.startTime) && nowMins <= timeToMinutes(c.endTime),
    );
    if (inSession) return inSession.id;

    const upcoming = scheduled.find((c) => timeToMinutes(c.startTime) > nowMins);
    if (upcoming) return upcoming.id;
  }

  return scheduled[0].id;
}

/**
 * Builds a plain-text Telegram message listing absent, late, and on-leave student names.
 * Strictly excludes phone numbers, student IDs, reasons, and notes.
 */
export function buildDailyAbsencesMessage(params: {
  className: string;
  dateLabel: string;
  roster: StudentRecord[];
  attendanceMap: Map<string, AttendanceRecord>;
  labels: {
    absent: string;
    late: string;
    permission: string;
    allPresent: string;
  };
}): string {
  const { className, dateLabel, roster, attendanceMap, labels } = params;
  const absentNames: string[] = [];
  const lateNames: string[] = [];
  const permissionNames: string[] = [];

  for (const student of roster) {
    const rec = attendanceMap.get(student.id);
    if (!rec) continue;
    if (rec.status === 'absent') absentNames.push(student.name);
    else if (rec.status === 'late') lateNames.push(student.name);
    else if (rec.status === 'permission') permissionNames.push(student.name);
  }

  const lines: string[] = [`${className} — ${dateLabel}`];
  if (absentNames.length === 0 && lateNames.length === 0 && permissionNames.length === 0) {
    lines.push(labels.allPresent);
    return lines.join('\n');
  }

  if (absentNames.length > 0) {
    lines.push('', `${labels.absent} (${absentNames.length}):`);
    for (const name of absentNames) lines.push(`- ${name}`);
  }
  if (lateNames.length > 0) {
    lines.push('', `${labels.late} (${lateNames.length}):`);
    for (const name of lateNames) lines.push(`- ${name}`);
  }
  if (permissionNames.length > 0) {
    lines.push('', `${labels.permission} (${permissionNames.length}):`);
    for (const name of permissionNames) lines.push(`- ${name}`);
  }

  return lines.join('\n');
}

/**
 * Returns sorted unique locked months (YYYY-MM) that contain attendance or session
 * records belonging to the specified class.
 */
export function getLockedMonthsForClass(
  classId: string,
  attendance: AttendanceRecord[],
  sessions: SessionRecord[],
  monthLocks: MonthLockRecord[],
): string[] {
  const lockedSet = new Set(monthLocks.filter((m) => m.locked).map((m) => m.month));
  if (lockedSet.size === 0) return [];

  const matched = new Set<string>();
  for (const rec of attendance) {
    if (rec.classId !== classId) continue;
    const month = rec.date.slice(0, 7);
    if (lockedSet.has(month)) matched.add(month);
  }
  for (const sess of sessions) {
    if (sess.classId !== classId) continue;
    const month = sess.date.slice(0, 7);
    if (lockedSet.has(month)) matched.add(month);
  }
  return Array.from(matched).sort();
}

/**
 * Returns sorted unique locked months (YYYY-MM) that contain attendance
 * records belonging to the specified student.
 */
export function getLockedMonthsForStudent(
  studentId: string,
  attendance: AttendanceRecord[],
  monthLocks: MonthLockRecord[],
): string[] {
  const lockedSet = new Set(monthLocks.filter((m) => m.locked).map((m) => m.month));
  if (lockedSet.size === 0) return [];

  const matched = new Set<string>();
  for (const rec of attendance) {
    if (rec.studentId !== studentId) continue;
    const month = rec.date.slice(0, 7);
    if (lockedSet.has(month)) matched.add(month);
  }
  return Array.from(matched).sort();
}
