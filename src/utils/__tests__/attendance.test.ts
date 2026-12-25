import { describe, expect, it } from 'vitest';
import {
  buildDailyAbsencesMessage,
  calculateAttendancePct,
  calculateClassStreak,
  calculateOnTimeStreak,
  formatAttendancePct,
  getAvatarColors,
  getInitials,
  getLockedMonthsForClass,
  getLockedMonthsForStudent,
  isNeedsAttention,
  pickDefaultClassForDate,
} from '../attendance';
import { getContrastInk } from '../color';
import {
  AttendanceRecord,
  ClassRecord,
  MonthLockRecord,
  SessionRecord,
  StudentRecord,
} from '../../types/models';

const makeRec = (date: string, status: AttendanceRecord['status'], studentId = 's1', classId = 'c1'): AttendanceRecord => ({
  id: `${classId}_${date}_${studentId}`,
  classId,
  studentId,
  date,
  status,
  reason: null,
  note: '',
  minutesLate: null,
  sourcePermissionId: null,
  createdAt: date,
  updatedAt: date,
});

const makeSession = (date: string, status: SessionRecord['status'], classId = 'c1'): SessionRecord => ({
  id: `${classId}_${date}`,
  classId,
  date,
  status,
  note: '',
  createdAt: date,
  updatedAt: date,
});

describe('attendance utilities', () => {
  it('calculates attendance percentage excluding permission and returns null when empty', () => {
    expect(calculateAttendancePct(0, 0, 0)).toBeNull();
    expect(formatAttendancePct(null)).toBe('—');
    expect(calculateAttendancePct(8, 1, 1)).toBe(90);
    expect(formatAttendancePct(90)).toBe('90%');
    expect(calculateAttendancePct(5, 0, 5)).toBe(50);
  });

  it('computes on-time streak ignoring permission, cancelled, and holiday sessions', () => {
    const attendance: AttendanceRecord[] = [
      makeRec('2026-12-01', 'absent'),
      makeRec('2026-12-02', 'present'),
      makeRec('2026-12-03', 'permission'),
      makeRec('2026-12-04', 'present'),
      makeRec('2026-12-05', 'absent'), // cancelled session below should skip this
      makeRec('2026-12-06', 'present'),
    ];
    const sessions: SessionRecord[] = [makeSession('2026-12-05', 'cancelled')];

    expect(calculateOnTimeStreak('s1', 'c1', attendance, sessions)).toBe(3);
  });

  it('resets on-time streak on late or absent', () => {
    const attendance: AttendanceRecord[] = [
      makeRec('2026-12-01', 'present'),
      makeRec('2026-12-02', 'late'),
      makeRec('2026-12-03', 'present'),
    ];
    expect(calculateOnTimeStreak('s1', 'c1', attendance, [])).toBe(1);
  });

  it('flags needs-attention students accurately', () => {
    expect(isNeedsAttention(2, 3)).toBe(false);
    expect(isNeedsAttention(3, 0)).toBe(true);
    expect(isNeedsAttention(0, 4)).toBe(true);
  });

  it('supports deterministic avatar colors and Khmer initials', () => {
    expect(getAvatarColors('Sok Dara')).toEqual(getAvatarColors('Sok Dara'));
    expect(getInitials('Sok Dara')).toBe('SD');
    expect(getInitials('Dara')).toBe('DA');
    expect(getInitials('')).toBe('?');
    // Khmer grapheme cluster keeps consonant + combining signs intact
    const khmerInit = getInitials('សុខ ដារ៉ា');
    expect(khmerInit.length).toBeGreaterThanOrEqual(1);
    expect(/[\u1780-\u17FF]/.test(khmerInit)).toBe(true);
  });

  it('calculates class streak counting consecutive active sessions without absences', () => {
    const attendance: AttendanceRecord[] = [
      makeRec('2026-12-01', 'absent', 's1'),
      makeRec('2026-12-02', 'present', 's1'),
      makeRec('2026-12-02', 'late', 's2'),
      makeRec('2026-12-03', 'permission', 's1'),
      makeRec('2026-12-04', 'present', 's1'),
    ];
    expect(calculateClassStreak('c1', attendance, [])).toBe(3);
  });

  it('picks smart default class based on meetingDays, startTime, and endTime', () => {
    const mkClass = (
      id: string,
      meetingDays: number[],
      startTime: string,
      endTime: string,
      archived = false,
    ): ClassRecord => ({
      id,
      name: id,
      color: '#6C3BFF',
      meetingDays,
      startTime,
      endTime,
      archived,
      archivedAt: null,
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    });

    // 2026-12-21 is a Monday (day 1), 2026-12-22 is Tuesday (day 2), 2026-12-27 is Sunday (day 0)
    const classes: ClassRecord[] = [
      mkClass('archived-mon', [1], '07:00', '08:00', true),
      mkClass('tue-only', [2], '08:00', '09:30'),
      mkClass('mon-afternoon', [1], '14:00', '15:30'),
      mkClass('mon-morning', [1], '08:00', '09:30'),
    ];

    // Empty returns null
    expect(pickDefaultClassForDate([], '2026-12-21')).toBeNull();

    // Currently in session (08:45 Mon) -> mon-morning
    const monMorning = new Date(2026, 11, 21, 8, 45, 0);
    expect(pickDefaultClassForDate(classes, '2026-12-21', monMorning)).toBe('mon-morning');

    // Between sessions (10:30 Mon) -> next upcoming class (mon-afternoon)
    const monMidday = new Date(2026, 11, 21, 10, 30, 0);
    expect(pickDefaultClassForDate(classes, '2026-12-21', monMidday)).toBe('mon-afternoon');

    // After all sessions (18:00 Mon) -> first scheduled of that day (mon-morning)
    const monEvening = new Date(2026, 11, 21, 18, 0, 0);
    expect(pickDefaultClassForDate(classes, '2026-12-21', monEvening)).toBe('mon-morning');

    // Different date (future/past) picks earliest scheduled by startTime
    expect(pickDefaultClassForDate(classes, '2026-12-21', new Date(2026, 11, 22, 15, 0, 0))).toBe(
      'mon-morning',
    );
    expect(pickDefaultClassForDate(classes, '2026-12-22', monMorning)).toBe('tue-only');

    // Off day (Sunday) falls back to first active (non-archived) class
    expect(pickDefaultClassForDate(classes, '2026-12-27', monMorning)).toBe('tue-only');
  });

  it('builds Telegram daily absences message without phone numbers or notes', () => {
    const mkStudent = (id: string, name: string, contact: string): StudentRecord => ({
      id,
      classId: 'c1',
      name,
      nickname: '',
      studentCode: `CODE-${id}`,
      contact,
      archived: false,
      archivedAt: null,
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    });

    const roster = [
      mkStudent('s1', 'Sok Dara', '012345678'),
      mkStudent('s2', 'Chan Vanna', '098765432'),
      mkStudent('s3', 'Kim Sreypov', '011222333'),
      mkStudent('s4', 'Lim Borey', '077888999'),
    ];
    const map = new Map<string, AttendanceRecord>([
      ['s1', { ...makeRec('2026-12-24', 'absent', 's1'), note: 'Private family issue' }],
      ['s2', { ...makeRec('2026-12-24', 'late', 's2'), note: 'Traffic jam' }],
      ['s3', { ...makeRec('2026-12-24', 'permission', 's3'), note: 'Hospital visit' }],
      ['s4', makeRec('2026-12-24', 'present', 's4')],
    ]);

    const labels = {
      absent: 'Absent',
      late: 'Late',
      permission: 'On leave',
      allPresent: 'Everyone is present today',
    };

    const msg = buildDailyAbsencesMessage({
      className: 'Grade 10A',
      dateLabel: 'Thu, Dec 24, 2026',
      roster,
      attendanceMap: map,
      labels,
    });

    expect(msg).toContain('Grade 10A — Thu, Dec 24, 2026');
    expect(msg).toContain('Absent (1):\n- Sok Dara');
    expect(msg).toContain('Late (1):\n- Chan Vanna');
    expect(msg).toContain('On leave (1):\n- Kim Sreypov');
    expect(msg).not.toContain('Lim Borey');
    expect(msg).not.toContain('012345678');
    expect(msg).not.toContain('098765432');
    expect(msg).not.toContain('011222333');
    expect(msg).not.toContain('Private family issue');
    expect(msg).not.toContain('Traffic jam');
    expect(msg).not.toContain('Hospital visit');

    const allPresentMap = new Map<string, AttendanceRecord>([
      ['s4', makeRec('2026-12-24', 'present', 's4')],
    ]);
    expect(
      buildDailyAbsencesMessage({
        className: 'Grade 10A',
        dateLabel: 'Thu, Dec 24, 2026',
        roster: [roster[3]],
        attendanceMap: allPresentMap,
        labels,
      }),
    ).toBe('Grade 10A — Thu, Dec 24, 2026\nEveryone is present today');
  });

  it('detects locked months for classes and students accurately', () => {
    const locks: MonthLockRecord[] = [
      { month: '2026-10', locked: true, lockedAt: '2026-11-01' },
      { month: '2026-11', locked: false, lockedAt: null },
      { month: '2026-12', locked: true, lockedAt: '2026-12-31' },
    ];
    const attendance: AttendanceRecord[] = [
      makeRec('2026-10-12', 'present', 's1', 'c1'),
      makeRec('2026-11-05', 'absent', 's1', 'c1'),
      makeRec('2026-12-02', 'present', 's2', 'c2'),
    ];
    const sessions: SessionRecord[] = [
      makeSession('2026-12-10', 'holiday', 'c1'),
      makeSession('2026-11-10', 'cancelled', 'c2'),
    ];

    expect(getLockedMonthsForClass('c1', attendance, sessions, locks)).toEqual(['2026-10', '2026-12']);
    expect(getLockedMonthsForClass('c2', attendance, sessions, locks)).toEqual(['2026-12']);
    expect(getLockedMonthsForClass('c3', attendance, sessions, locks)).toEqual([]);

    expect(getLockedMonthsForStudent('s1', attendance, locks)).toEqual(['2026-10']);
    expect(getLockedMonthsForStudent('s2', attendance, locks)).toEqual(['2026-12']);
    expect(getLockedMonthsForStudent('s3', attendance, locks)).toEqual([]);
  });

  it('computes accessible WCAG contrast ink for light and dark hex colors', () => {
    expect(getContrastInk('#C8F560')).toBe('#11131A');
    expect(getContrastInk('#6C3BFF')).toBe('#FFFFFF');
    expect(getContrastInk('#11131A')).toBe('#FFFFFF');
    expect(getContrastInk('#FFFFFF')).toBe('#11131A');
    expect(getContrastInk('invalid')).toBe('#FFFFFF');
  });
});
