import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  BarChart2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Copy,
  Eraser,
  FileCheck2,
  FilePenLine,
  List,
  MoreVertical,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  UserRound,
  Users,
  X,
  XCircle,
  Lock,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  ClassRecord,
  Language,
  MonthLockRecord,
  PermissionRecord,
  SessionRecord,
  SessionStatus,
  StudentRecord,
} from '../../types/models';
import { getReasonLabel, t, TranslationKey } from '../../i18n/translations';
import {
  addDays,
  formatDisplayDate,
  formatSavedTime,
  formatTimeRange,
  getDayOfWeek,
  getLocalDateStr,
} from '../../utils/date';
import {
  buildDailyAbsencesMessage,
  calculateClassStreak,
  calculateOnTimeStreak,
  computeSessionCounts,
  formatAttendancePct,
  getAutoMinutesLate,
  getSessionCompletionState,
  getSessionRoster,
} from '../../utils/attendance';
import { copyToClipboard } from '../../utils/export';
import { triggerHaptic } from '../../utils/haptics';
import { BottomSheet } from '../ui/BottomSheet';
import { CelebrationBanner } from '../ui/CelebrationBurst';
import { PrivacyBlur } from '../ui/PrivacyBlur';
import { StudentAvatar } from '../ui/StudentAvatar';
import { STATUS_ORDER, STATUS_STYLES, getStickerButtonClass } from '../ui/StatusMeta';
import { DatePickerSheet } from './DatePickerSheet';
import { ReasonSheet } from './ReasonSheet';
import { PermissionSheet } from './PermissionSheet';
import { RollCallView } from './RollCallView';
import { SwipeableStudentCard } from './SwipeableStudentCard';
import { SegmentedProgressBar } from './SegmentedProgressBar';

type ListFilter = 'all' | 'unmarked' | 'absent_late';
type ViewMode = 'list' | 'rollcall';

const SWIPE_HINT_KEY = 'rollcall_swipe_hint_seen';

const SHORT_STATUS_LABEL_KEY: Record<AttendanceStatus, TranslationKey> = {
  present: 'statusPresentShort',
  late: 'statusLateShort',
  permission: 'statusPermissionShort',
  absent: 'statusAbsentShort',
};

function hasSeenSwipeHint(): boolean {
  try {
    return localStorage.getItem(SWIPE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function markSwipeHintSeen(): void {
  try {
    localStorage.setItem(SWIPE_HINT_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

interface TodayViewProps {
  lang: Language;
  classes: ClassRecord[];
  students: StudentRecord[];
  sessions: SessionRecord[];
  attendance: AttendanceRecord[];
  permissions: PermissionRecord[];
  monthLocks: MonthLockRecord[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  selectedClassId: string | null;
  onSelectClass: (id: string) => void;
  lastSavedAt: string | null;
  isMonthLocked: boolean;
  privacyBlur: boolean;
  onMarkStudent: (params: {
    classId: string;
    studentId: string;
    date: string;
    status: AttendanceStatus;
    reason?: string | null;
    note?: string;
    minutesLate?: number | null;
    sourcePermissionId?: string | null;
    showUndoToast?: boolean;
  }) => void;
  onUpdateAttendanceDetails: (params: {
    classId: string;
    studentId: string;
    date: string;
    reason: string | null;
    note: string;
    minutesLate: number | null;
  }) => void;
  onClearStudentStatus: (classId: string, studentId: string, date: string) => void;
  onMarkAllPresent: (classId: string, date: string, unmarkedStudentIds: string[]) => void;
  onSetSessionStatus: (classId: string, date: string, status: SessionStatus) => void;
  onSavePermission: (data: {
    classId: string;
    studentId: string;
    startDate: string;
    endDate: string;
    reason: string;
    note: string;
  }) => void;
  onDeletePermission: (id: string) => void;
  onNavigateToClasses: (openNewClass?: boolean, openClassId?: string) => void;
  onLoadDemoData: () => void;
  onFloatingCtaChange?: (visible: boolean) => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  lang,
  classes,
  students,
  sessions,
  attendance,
  permissions,
  monthLocks,
  selectedDate,
  onDateChange,
  selectedClassId,
  onSelectClass,
  lastSavedAt,
  isMonthLocked,
  privacyBlur,
  onMarkStudent,
  onUpdateAttendanceDetails,
  onClearStudentStatus,
  onMarkAllPresent,
  onSetSessionStatus,
  onSavePermission,
  onDeletePermission,
  onNavigateToClasses,
  onLoadDemoData,
  onFloatingCtaChange,
}) => {
  const todayStr = getLocalDateStr();
  const isToday = selectedDate === todayStr;
  const isPast = selectedDate < todayStr;
  const isFuture = selectedDate > todayStr;

  const [mode, setMode] = useState<ViewMode>('list');
  const [filter, setFilter] = useState<ListFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [justPoppedKey, setJustPoppedKey] = useState<string | null>(null);
  const [swipeHintSeen, setSwipeHintSeen] = useState<boolean>(() => hasSeenSwipeHint());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [telegramCopied, setTelegramCopied] = useState(false);

  const [overflowOpen, setOverflowOpen] = useState(false);
  const [noClassMenuOpen, setNoClassMenuOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  const [reasonTarget, setReasonTarget] = useState<{
    student: StudentRecord;
    status: AttendanceStatus;
    isAutoMinutes: boolean;
    initialMinutes: number | null;
    initialReason: string | null;
    initialNote: string;
  } | null>(null);

  const [permSheetOpen, setPermSheetOpen] = useState(false);
  const [permInitialStudentId, setPermInitialStudentId] = useState<string | null>(null);
  const [actionStudent, setActionStudent] = useState<StudentRecord | null>(null);

  const [showCelebration, setShowCelebration] = useState(false);
  const prevStateRef = useRef<string | null>(null);

  const activeClasses = useMemo(() => classes.filter((c) => !c.archived), [classes]);

  const selectedClass = useMemo(
    () => activeClasses.find((c) => c.id === selectedClassId) || activeClasses[0] || null,
    [activeClasses, selectedClassId],
  );

  const selectedSession = useMemo(() => {
    if (!selectedClass) return undefined;
    return sessions.find((s) => s.classId === selectedClass.id && s.date === selectedDate);
  }, [sessions, selectedClass, selectedDate]);

  const sessionStatus: SessionStatus = selectedSession?.status || 'active';
  const isSuspended = sessionStatus === 'cancelled' || sessionStatus === 'holiday';
  const isReadOnly = isSuspended || isMonthLocked || isFuture;

  const lockedMonths = useMemo(() => {
    const set = new Set<string>();
    for (const m of monthLocks) {
      if (m.locked) set.add(m.month);
    }
    return set;
  }, [monthLocks]);

  const recordedDates = useMemo(() => {
    const set = new Set<string>();
    for (const a of attendance) {
      if (!selectedClass || a.classId === selectedClass.id) {
        set.add(a.date);
      }
    }
    return set;
  }, [attendance, selectedClass]);

  const roster = useMemo(() => {
    if (!selectedClass) return [];
    return getSessionRoster(selectedClass.id, selectedDate, students, attendance);
  }, [selectedClass, selectedDate, students, attendance]);

  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!selectedClass) return map;
    for (const a of attendance) {
      if (a.classId === selectedClass.id && a.date === selectedDate) {
        map.set(a.studentId, a);
      }
    }
    return map;
  }, [attendance, selectedClass, selectedDate]);

  const counts = useMemo(
    () => computeSessionCounts(roster, attendanceMap),
    [roster, attendanceMap],
  );

  const classSummaries = useMemo(() => {
    return activeClasses.map((cls) => {
      const clsRoster = getSessionRoster(cls.id, selectedDate, students, attendance);
      const clsMap = new Map<string, AttendanceRecord>();
      for (const a of attendance) {
        if (a.classId === cls.id && a.date === selectedDate) {
          clsMap.set(a.studentId, a);
        }
      }
      const clsCounts = computeSessionCounts(clsRoster, clsMap);
      const state = getSessionCompletionState(
        cls.id,
        selectedDate,
        students,
        sessions,
        attendance,
      );
      return {
        cls,
        state,
        total: clsCounts.totalRoster,
        marked: clsCounts.totalRoster - clsCounts.unmarked,
        isMeetingDay: cls.meetingDays.includes(getDayOfWeek(selectedDate)),
      };
    });
  }, [activeClasses, selectedDate, students, sessions, attendance]);

  const classStreak = useMemo(() => {
    if (!selectedClass) return 0;
    return calculateClassStreak(selectedClass.id, attendance, sessions);
  }, [selectedClass, attendance, sessions]);

  const studentStreaks = useMemo(() => {
    const map = new Map<string, number>();
    if (!selectedClass) return map;
    for (const s of roster) {
      map.set(s.id, calculateOnTimeStreak(s.id, selectedClass.id, attendance, sessions));
    }
    return map;
  }, [selectedClass, roster, attendance, sessions]);

  const completionState = useMemo(() => {
    if (!selectedClass) return 'empty';
    return getSessionCompletionState(selectedClass.id, selectedDate, students, sessions, attendance);
  }, [selectedClass, selectedDate, students, sessions, attendance]);

  useEffect(() => {
    setShowCelebration(false);
    setTelegramCopied(false);
    setSearchOpen(false);
    setSearchQuery('');
    prevStateRef.current = null;
  }, [selectedClass?.id, selectedDate]);

  useEffect(() => {
    const prev = prevStateRef.current;
    if (prev === 'pending' && completionState === 'done') {
      if (mode === 'list') {
        setShowCelebration(true);
      }
      triggerHaptic([15, 45, 20]);
    } else if (completionState !== 'done') {
      setShowCelebration(false);
    }
    prevStateRef.current = completionState;
  }, [completionState, mode]);

  const unmarkedActiveStudents = useMemo(
    () => roster.filter((s) => !s.archived && !attendanceMap.has(s.id)),
    [roster, attendanceMap],
  );

  const showFloatingMarkAll =
    Boolean(selectedClass) && !isReadOnly && mode === 'list' && unmarkedActiveStudents.length > 0;

  useEffect(() => {
    onFloatingCtaChange?.(showFloatingMarkAll);
    return () => onFloatingCtaChange?.(false);
  }, [showFloatingMarkAll, onFloatingCtaChange]);

  const filteredRoster = useMemo(() => {
    let list = roster;
    if (filter === 'unmarked') {
      list = list.filter((s) => !attendanceMap.has(s.id));
    } else if (filter === 'absent_late') {
      list = list.filter((s) => {
        const st = attendanceMap.get(s.id)?.status;
        return st === 'absent' || st === 'late';
      });
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.nickname && s.nickname.toLowerCase().includes(q)) ||
        (s.studentCode && s.studentCode.toLowerCase().includes(q)) ||
        (s.contact && s.contact.toLowerCase().includes(q)),
    );
  }, [roster, attendanceMap, filter, searchQuery]);

  const dismissSwipeHint = () => {
    markSwipeHintSeen();
    setSwipeHintSeen(true);
  };

  const handleMarkStatus = (
    student: StudentRecord,
    status: AttendanceStatus,
    openReasonAfter: boolean,
  ) => {
    if (!selectedClass || isReadOnly) return;

    const existing = attendanceMap.get(student.id);
    const sameStatus = existing?.status === status;

    // Tapping an already-active late, permission, or absent sticker opens ReasonSheet directly
    if (sameStatus && status !== 'present') {
      triggerHaptic(8);
      const isAuto =
        status === 'late' &&
        existing?.minutesLate === null &&
        getAutoMinutesLate(selectedClass, selectedDate, new Date()) !== null;
      setReasonTarget({
        student,
        status,
        isAutoMinutes: isAuto,
        initialMinutes: existing?.minutesLate ?? null,
        initialReason: existing?.reason ?? null,
        initialNote: existing?.note ?? '',
      });
      return;
    }

    triggerHaptic(10);
    setJustPoppedKey(`${student.id}_${status}`);
    window.setTimeout(() => setJustPoppedKey(null), 220);

    let minutesLate: number | null = null;
    let isAuto = false;

    if (status === 'late') {
      if (sameStatus && existing?.minutesLate !== null && existing?.minutesLate !== undefined) {
        minutesLate = existing.minutesLate;
      } else {
        const auto = getAutoMinutesLate(selectedClass, selectedDate, new Date());
        if (auto !== null) {
          minutesLate = auto;
          isAuto = true;
        }
      }
    }

    onMarkStudent({
      classId: selectedClass.id,
      studentId: student.id,
      date: selectedDate,
      status,
      reason: sameStatus ? existing?.reason ?? null : null,
      note: sameStatus ? existing?.note ?? '' : '',
      minutesLate,
      sourcePermissionId: sameStatus ? existing?.sourcePermissionId ?? null : null,
      showUndoToast: true,
    });

    if (openReasonAfter && status === 'permission') {
      setReasonTarget({
        student,
        status,
        isAutoMinutes: isAuto,
        initialMinutes: minutesLate,
        initialReason: sameStatus ? existing?.reason ?? null : null,
        initialNote: sameStatus ? existing?.note ?? '' : '',
      });
    }
  };

  const openEditDetailsForStudent = (student: StudentRecord) => {
    if (!selectedClass || isReadOnly) return;
    const existing = attendanceMap.get(student.id);
    const status: AttendanceStatus = existing?.status || 'absent';
    const isAuto =
      status === 'late' &&
      existing?.minutesLate === null &&
      getAutoMinutesLate(selectedClass, selectedDate, new Date()) !== null;
    setReasonTarget({
      student,
      status,
      isAutoMinutes: isAuto,
      initialMinutes: existing?.minutesLate ?? null,
      initialReason: existing?.reason ?? null,
      initialNote: existing?.note ?? '',
    });
  };

  const handleBulkMarkPresent = () => {
    if (!selectedClass || unmarkedActiveStudents.length === 0 || isReadOnly) return;
    triggerHaptic([12, 30, 12]);
    onMarkAllPresent(
      selectedClass.id,
      selectedDate,
      unmarkedActiveStudents.map((s) => s.id),
    );
  };

  const handleCopyDailyAbsences = async () => {
    if (!selectedClass) return;
    const text = buildDailyAbsencesMessage({
      className: selectedClass.name,
      dateLabel: formatDisplayDate(selectedDate, lang, 'long'),
      roster,
      attendanceMap,
      labels: {
        absent: t(lang, 'telegramAbsentLabel'),
        late: t(lang, 'telegramLateLabel'),
        permission: t(lang, 'telegramLeaveLabel'),
        allPresent: t(lang, 'allPresentSummary'),
      },
    });
    const ok = await copyToClipboard(text);
    if (ok) {
      triggerHaptic(12);
      setTelegramCopied(true);
      window.setTimeout(() => setTelegramCopied(false), 2200);
    }
  };

  // Empty state: No classes yet
  if (activeClasses.length === 0) {
    return (
      <div className="max-w-md mx-auto py-8 sm:py-12 px-1 animate-fade-up">
        <div className="soft-card p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-[var(--rc-radius-xl)] bg-primary-soft text-primary flex items-center justify-center mx-auto">
            <Calendar className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-[28px] font-extrabold text-ink leading-snug">
              {t(lang, 'noClassesTodayTitle')}
            </h1>
            <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'noClassesTodayDesc')}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <button
              type="button"
              onClick={() => onNavigateToClasses(true)}
              className="btn-base btn-primary min-h-[48px] px-6 font-extrabold"
            >
              {t(lang, 'createFirstClass')}
            </button>
            <button
              type="button"
              onClick={onLoadDemoData}
              className="btn-base btn-secondary min-h-[48px] px-6"
            >
              {t(lang, 'loadSampleData')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const markedCount = counts.totalRoster - counts.unmarked;

  return (
    <div className="space-y-1.5 md:space-y-3">
      {/* Past Date Banner */}
      {isPast && (
        <div className="flex items-center justify-between gap-2 rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/40 pl-3.5 pr-1.5 py-1.5 animate-fade-in">
          <div className="flex items-center gap-2 min-w-0 text-[var(--rc-late-ink)]">
            <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-[13px] font-bold leading-snug truncate">
              {t(lang, 'viewingPastDate', {
                date: formatDisplayDate(selectedDate, lang, 'short'),
              })}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onDateChange(todayStr)}
            className="min-h-[48px] px-3.5 rounded-full bg-[var(--rc-late)] text-[#11131A] text-xs font-extrabold whitespace-nowrap shrink-0 active:scale-[0.98]"
          >
            {t(lang, 'backToToday')}
          </button>
        </div>
      )}

      {/* Future Date Banner */}
      {isFuture && (
        <div className="rounded-[var(--rc-radius-xl)] bg-[var(--rc-leave-soft)] border border-[var(--rc-leave)]/45 p-3.5 space-y-2.5 animate-fade-in">
          <div className="flex items-start gap-2.5 min-w-0 text-[var(--rc-leave-ink)]">
            <Calendar className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-[13px] font-extrabold leading-snug">
                {t(lang, 'viewingFutureDate', {
                  date: formatDisplayDate(selectedDate, lang, 'short'),
                })}
              </p>
              <p className="text-xs font-semibold opacity-90 leading-relaxed">
                {t(lang, 'futureReadOnlyHint')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedClass && (
              <button
                type="button"
                onClick={() => {
                  setPermInitialStudentId(null);
                  setPermSheetOpen(true);
                }}
                className="min-h-[48px] px-4 rounded-full bg-[var(--rc-leave)] text-[#11131A] text-xs font-extrabold whitespace-nowrap shrink-0 active:scale-[0.98]"
              >
                {t(lang, 'preLogPermission')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDateChange(todayStr)}
              className="btn-base btn-secondary min-h-[48px] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              {t(lang, 'backToToday')}
            </button>
          </div>
        </div>
      )}

      {/* Month Locked Banner */}
      {isMonthLocked && (
        <div className="flex items-center gap-2.5 rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/45 px-3.5 py-2.5 text-[var(--rc-late-ink)] text-[13px] font-bold leading-snug animate-fade-in">
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'monthLockedBanner')}</span>
        </div>
      )}

      {/* ROW 1: Date Switcher + Session Overflow Menu */}
      <div className="flex items-center gap-1.5 md:gap-2">
        <div className="flex-1 min-w-0 soft-card rounded-full flex items-center min-h-[48px] px-0.5 md:px-1">
          <button
            type="button"
            onClick={() => onDateChange(addDays(selectedDate, -1))}
            aria-label={t(lang, 'prevDay')}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-ink hover:bg-surface-2 transition-colors shrink-0 active:scale-[0.95]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setDatePickerOpen(true)}
            aria-label={t(lang, 'pickDate')}
            className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-1 min-h-[48px] rounded-full hover:bg-surface-2 cursor-pointer transition-colors"
          >
            <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-display text-sm md:text-[15px] font-extrabold text-ink truncate leading-snug">
              {isToday
                ? `${t(lang, 'todayTitle')} · ${formatDisplayDate(selectedDate, lang, 'short')}`
                : formatDisplayDate(selectedDate, lang, 'long')}
            </span>
            <ChevronDown className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onDateChange(addDays(selectedDate, 1))}
            aria-label={t(lang, 'nextDay')}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-ink hover:bg-surface-2 transition-colors shrink-0 active:scale-[0.95]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOverflowOpen(true)}
          aria-label={t(lang, 'sessionActionsTitle')}
          className="soft-card rounded-full min-h-[48px] min-w-[48px] flex items-center justify-center text-ink hover:bg-surface-2 transition-colors shrink-0 active:scale-[0.95]"
        >
          <MoreVertical className="w-5 h-5" />
        </button>
      </div>

      {/* ROW 2: Calm Distinguishable Class Switcher (wraps up to 2 lines, zero cutoff) */}
      <div className="flex items-center gap-1.5 md:gap-2">
        <div className="flex-1 min-w-0 flex items-stretch gap-1.5 md:gap-2 overflow-x-auto no-scrollbar">
          {classSummaries.map(({ cls, state, marked, total, isMeetingDay }) => {
            const isSelected = selectedClass?.id === cls.id;
            const isOnlyClass = activeClasses.length === 1;
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onSelectClass(cls.id);
                }}
                aria-pressed={isSelected}
                className={`min-h-[48px] px-2.5 md:px-3.5 py-1 md:py-1.5 rounded-[var(--rc-radius-lg)] md:rounded-[16px] flex items-center gap-2 text-left transition-colors ${
                  isOnlyClass
                    ? 'flex-1 min-w-0 max-w-none'
                    : 'max-w-[176px] sm:max-w-[230px] shrink-0'
                } ${
                  isSelected
                    ? 'bg-primary-soft text-primary border-2 border-primary'
                    : 'soft-card text-ink hover:bg-surface-2'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 md:w-3 md:h-3 rounded-full shrink-0"
                  style={{
                    backgroundColor: cls.color,
                  }}
                  aria-hidden="true"
                />
                <span className="flex flex-col min-w-0">
                  <span
                    className={`text-[13px] md:text-sm font-extrabold whitespace-normal break-words leading-[1.25] ${
                      isOnlyClass ? '' : 'line-clamp-2'
                    } ${isSelected ? 'text-primary' : 'text-ink'}`}
                  >
                    {cls.name}
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums flex items-center gap-1 whitespace-nowrap leading-tight ${
                      isSelected ? 'text-primary/85' : 'text-muted'
                    }`}
                  >
                    <span>{cls.startTime}</span>
                    {total > 0 && state !== 'cancelled' && state !== 'holiday' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {marked}/{total}
                        </span>
                      </>
                    )}
                    {!isMeetingDay && state === 'pending' && (
                      <Circle className="w-2.5 h-2.5 opacity-60 shrink-0" aria-hidden="true" />
                    )}
                  </span>
                </span>
                {state === 'done' && (
                  <CheckCircle2
                    className="w-4 h-4 shrink-0 ml-auto text-[var(--rc-present-ink)]"
                    aria-hidden="true"
                  />
                )}
                {state === 'cancelled' && (
                  <Ban
                    className="w-4 h-4 shrink-0 ml-auto text-[var(--rc-absent-ink)]"
                    aria-hidden="true"
                  />
                )}
                {state === 'holiday' && (
                  <Sun
                    className="w-4 h-4 shrink-0 ml-auto text-[var(--rc-late-ink)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {activeClasses.length > 1 && (
          <button
            type="button"
            onClick={() => setClassPickerOpen(true)}
            aria-label={t(lang, 'selectClass')}
            title={t(lang, 'selectClass')}
            className="soft-card min-h-[48px] min-w-[48px] rounded-[var(--rc-radius-lg)] md:rounded-[16px] flex items-center justify-center text-ink hover:bg-surface-2 transition-colors shrink-0 self-stretch"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* ROW 3: Compact Hero Progress Card (clear 4/6 progress, segmented bar, >=12px icon+label counts) */}
      {selectedClass && (
        <button
          type="button"
          onClick={() => setStatsOpen(true)}
          aria-label={t(lang, 'tapForStats')}
          className="w-full soft-card px-3 py-1.5 md:px-4 md:py-3 text-left space-y-1 md:space-y-2 hover:bg-surface-2/60 transition-colors"
        >
          <div className="flex items-center gap-2">
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className="font-display text-lg md:text-2xl font-extrabold text-ink tabular-nums leading-none whitespace-nowrap">
                {isSuspended ? '—' : `${markedCount}/${counts.totalRoster}`}
              </span>
              <span className="text-xs font-bold text-muted tabular-nums whitespace-nowrap">
                {isSuspended
                  ? sessionStatus === 'holiday'
                    ? t(lang, 'sessionHoliday')
                    : t(lang, 'sessionCancelled')
                  : formatAttendancePct(counts.percentage)}
              </span>
              {classStreak >= 2 && (
                <span className="hidden sm:inline text-xs font-extrabold text-[var(--rc-late-ink)] tabular-nums whitespace-nowrap">
                  · {t(lang, 'classStreakLabel', { count: classStreak })}
                </span>
              )}
            </div>

            {!isSuspended ? (
              <SegmentedProgressBar
                counts={counts}
                heightClass="h-2.5 md:h-3"
                className="flex-1 min-w-[48px]"
              />
            ) : (
              <span className="flex-1" />
            )}

            <div className="flex items-center gap-1 text-xs font-bold text-muted shrink-0">
              <BarChart2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t(lang, 'statsSheetTitle')}</span>
            </div>
          </div>

          {!isSuspended && (
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs font-bold tabular-nums">
              <span className="inline-flex items-center gap-1 text-[var(--rc-present-ink)] leading-snug whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'statusPresentShort')}</span>
                <span className="font-extrabold">{counts.present}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--rc-late-ink)] leading-snug whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'statusLateShort')}</span>
                <span className="font-extrabold">{counts.late}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--rc-leave-ink)] leading-snug whitespace-nowrap">
                <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'statusPermissionShort')}</span>
                <span className="font-extrabold">{counts.permission}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--rc-absent-ink)] leading-snug whitespace-nowrap">
                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'statusAbsentShort')}</span>
                <span className="font-extrabold">{counts.absent}</span>
              </span>
            </div>
          )}
        </button>
      )}

      {/* Main Workspace */}
      {selectedClass && (
        <div className="space-y-1.5 md:space-y-3">
          {isSuspended && (
            <div className="soft-card p-6 sm:p-8 text-center space-y-4">
              <div
                className={`w-14 h-14 rounded-[var(--rc-radius-xl)] flex items-center justify-center mx-auto ${
                  sessionStatus === 'holiday'
                    ? 'bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)]'
                    : 'bg-[var(--rc-absent-soft)] text-[var(--rc-absent-ink)]'
                }`}
              >
                {sessionStatus === 'holiday' ? (
                  <Sun className="w-7 h-7" aria-hidden="true" />
                ) : (
                  <Ban className="w-7 h-7" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-xl font-extrabold text-ink leading-snug">
                  {sessionStatus === 'holiday'
                    ? t(lang, 'sessionHoliday')
                    : t(lang, 'sessionCancelled')}
                </h3>
                <p className="text-[15px] text-muted leading-relaxed max-w-md mx-auto">
                  {sessionStatus === 'holiday'
                    ? t(lang, 'sessionHolidayBanner')
                    : t(lang, 'sessionCancelledBanner')}
                </p>
              </div>
              <button
                type="button"
                disabled={isMonthLocked}
                onClick={() => onSetSessionStatus(selectedClass.id, selectedDate, 'active')}
                className="btn-base btn-primary min-h-[48px] px-6 font-extrabold"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'restoreSession')}</span>
              </button>
            </div>
          )}

          {!isSuspended && roster.length === 0 && (
            <div className="soft-card p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-[var(--rc-radius-xl)] bg-primary-soft text-primary flex items-center justify-center mx-auto">
                <Users className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-xl font-extrabold text-ink leading-snug">
                  {t(lang, 'noStudentsInClassTitle')}
                </h3>
                <p className="text-[15px] text-muted leading-relaxed max-w-sm mx-auto">
                  {t(lang, 'noStudentsInClassDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateToClasses(false, selectedClass.id)}
                className="btn-base btn-primary min-h-[48px] px-6 font-extrabold"
              >
                {t(lang, 'goAddStudents')}
              </button>
            </div>
          )}

          {!isSuspended && roster.length > 0 && (
            <>
              {/* ROW 4: Compact single-row Mode Switch + Filters (Mark All Present lives ONLY in fixed bottom bar) */}
              <div className="flex items-center justify-between gap-1.5 md:gap-2">
                <div className="inline-flex rounded-full bg-surface-2 border border-border overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => setMode('list')}
                    aria-label={t(lang, 'modeQuickList')}
                    title={t(lang, 'modeQuickList')}
                    aria-pressed={mode === 'list'}
                    className={`min-h-[48px] min-w-[48px] sm:px-3.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      mode === 'list'
                        ? 'bg-surface text-ink border border-border'
                        : 'text-muted hover:text-ink border border-transparent'
                    }`}
                  >
                    <List className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{t(lang, 'modeQuickList')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('rollcall');
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    aria-label={t(lang, 'modeRollCall')}
                    title={t(lang, 'modeRollCall')}
                    aria-pressed={mode === 'rollcall'}
                    className={`min-h-[48px] min-w-[48px] sm:px-3.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      mode === 'rollcall'
                        ? 'bg-surface text-ink border border-border'
                        : 'text-muted hover:text-ink border border-transparent'
                    }`}
                  >
                    <UserRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{t(lang, 'modeRollCall')}</span>
                  </button>
                </div>

                {mode === 'list' && (
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 sm:flex-none justify-end">
                    <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar min-w-0">
                      {(
                        [
                          { id: 'all', label: `${t(lang, 'filterAll')} ${roster.length}` },
                          { id: 'unmarked', label: `${t(lang, 'filterUnmarked')} ${counts.unmarked}` },
                          {
                            id: 'absent_late',
                            label: `${t(lang, 'filterAbsentLate')} ${counts.absent + counts.late}`,
                          },
                        ] as { id: ListFilter; label: string }[]
                      ).map((tab) => {
                        const active = filter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setFilter(tab.id)}
                            aria-pressed={active}
                            className={`min-h-[48px] px-2.5 sm:px-3 rounded-full text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                              active
                                ? 'bg-primary text-primary-ink'
                                : 'bg-surface border border-border text-muted hover:text-ink'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen((prev) => {
                          if (prev) setSearchQuery('');
                          return !prev;
                        });
                      }}
                      aria-label={t(lang, 'search')}
                      aria-expanded={searchOpen}
                      className={`min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center transition-colors shrink-0 active:scale-[0.95] ${
                        searchOpen || searchQuery.trim().length > 0
                          ? 'bg-primary-soft text-primary border-2 border-primary'
                          : 'bg-surface border border-border text-muted hover:text-ink'
                      }`}
                    >
                      <Search className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {/* Collapsible compact quick student search */}
              {mode === 'list' && searchOpen && (
                <div className="relative animate-fade-in">
                  <Search
                    className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(lang, 'searchStudents')}
                    aria-label={t(lang, 'search')}
                    className="input-base input-surface-2 pl-10 pr-12"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={t(lang, 'clear')}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-muted hover:text-ink"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {/* Single celebration banner — ONLY in List mode (RollCallView renders its own) */}
              {mode === 'list' && (
                <CelebrationBanner
                  visible={showCelebration}
                  title={t(lang, 'allDoneShort')}
                  subtitle={t(lang, 'allStudentsMarkedDesc')}
                  counts={counts}
                  lang={lang}
                  onDismiss={() => setShowCelebration(false)}
                  actionNode={
                    <button
                      type="button"
                      onClick={handleCopyDailyAbsences}
                      className="btn-base btn-sticker w-full min-h-[48px] bg-[#6C3BFF] text-white font-extrabold text-sm"
                    >
                      {telegramCopied ? (
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {telegramCopied ? t(lang, 'copiedShort') : t(lang, 'copyTelegramToday')}
                      </span>
                    </button>
                  }
                />
              )}

              {/* Compact one-time swipe hint with 48px dismiss touch target */}
              {mode === 'list' && !isReadOnly && !swipeHintSeen && (
                <div className="md:hidden flex items-center justify-between gap-1.5 rounded-[var(--rc-radius-md)] bg-surface-2 border border-border pl-3 pr-0.5 min-h-[48px]">
                  <span className="text-xs font-semibold text-muted leading-snug py-1">
                    {t(lang, 'swipeHint')}
                  </span>
                  <button
                    type="button"
                    onClick={dismissSwipeHint}
                    aria-label={t(lang, 'dismissHint')}
                    className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-muted hover:text-ink shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Quick List Mode */}
              {mode === 'list' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-2.5">
                  {filteredRoster.length === 0 ? (
                    <div className="md:col-span-2 soft-card p-6 text-center text-[15px] text-muted">
                      {searchQuery.trim()
                        ? t(lang, 'noSearchResults', { query: searchQuery.trim() })
                        : t(lang, 'noMatchesFilter')}
                    </div>
                  ) : (
                    filteredRoster.map((student) => {
                      const record = attendanceMap.get(student.id);
                      const streak = studentStreaks.get(student.id) || 0;
                      const hasNoteOrDetail = Boolean(
                        record &&
                          (record.minutesLate !== null ||
                            record.reason ||
                            (record.note && record.note.trim().length > 0)),
                      );

                      return (
                        <SwipeableStudentCard
                          key={student.id}
                          disabled={isReadOnly}
                          presentLabel={t(lang, 'statusPresent')}
                          absentLabel={t(lang, 'statusAbsent')}
                          onSwipeUsed={dismissSwipeHint}
                          onSwipeRight={() => handleMarkStatus(student, 'present', false)}
                          onSwipeLeft={() => handleMarkStatus(student, 'absent', true)}
                          className="soft-card px-2 py-1.5 md:p-3 space-y-1.5 md:space-y-2"
                        >
                          {/* Top line: avatar + name + metadata + options */}
                          <div className="flex items-center gap-2 md:gap-2.5 min-h-[48px]">
                            <StudentAvatar
                              name={student.nickname || student.name}
                              size="sm"
                              muted={student.archived}
                            />
                            <div className="min-w-0 flex-1">
                              <h3 className="text-[15px] font-extrabold text-ink truncate leading-snug">
                                {student.name}
                              </h3>
                              {(streak >= 3 ||
                                (record?.sourcePermissionId && record.status === 'permission') ||
                                hasNoteOrDetail) && (
                                <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs font-semibold text-muted leading-snug">
                                  {streak >= 3 && (
                                    <span className="text-[var(--rc-late-ink)] font-bold tabular-nums">
                                      {streak}d
                                    </span>
                                  )}
                                  {record?.sourcePermissionId && record.status === 'permission' && (
                                    <span className="inline-flex items-center gap-1 text-[var(--rc-leave-ink)]">
                                      <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>{t(lang, 'preLoggedBadge')}</span>
                                    </span>
                                  )}
                                  {hasNoteOrDetail && (
                                    <PrivacyBlur enabled={privacyBlur} lang={lang}>
                                      <span className="inline-flex items-center gap-1 text-primary">
                                        <FilePenLine className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span className="truncate max-w-[160px]">
                                          {[
                                            record?.minutesLate !== null &&
                                            record?.minutesLate !== undefined
                                              ? t(lang, 'minutesShort', { min: record.minutesLate })
                                              : '',
                                            record?.reason
                                              ? getReasonLabel(lang, record.reason)
                                              : '',
                                          ]
                                            .filter(Boolean)
                                            .join(' · ') || t(lang, 'viewDetailsOrNote')}
                                        </span>
                                      </span>
                                    </PrivacyBlur>
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setActionStudent(student)}
                              aria-label={t(lang, 'studentOptions')}
                              className="min-h-[48px] min-w-[48px] -mr-1 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-surface-2 transition-colors shrink-0"
                            >
                              <MoreVertical className="w-4.5 h-4.5" />
                            </button>
                          </div>

                          {/* 4 thumb-friendly sticker status buttons (icon + label >= 12px, 48px tall) */}
                          <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
                            {STATUS_ORDER.map((status) => {
                              const meta = STATUS_STYLES[status];
                              const Icon = meta.icon;
                              const isActive = record?.status === status;
                              const popped = justPoppedKey === `${student.id}_${status}`;
                              return (
                                <button
                                  key={status}
                                  type="button"
                                  disabled={isReadOnly}
                                  aria-pressed={isActive}
                                  onClick={() =>
                                    handleMarkStatus(student, status, status !== 'present')
                                  }
                                  className={`min-w-0 min-h-[48px] px-0.5 py-1 rounded-[var(--rc-radius-md)] md:rounded-[var(--rc-radius-lg)] flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors active:scale-[0.95] disabled:opacity-55 ${getStickerButtonClass(
                                    status,
                                    isActive,
                                    popped,
                                  )}`}
                                >
                                  <Icon className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" aria-hidden="true" />
                                  <span className="leading-tight truncate max-w-full px-0.5">
                                    {t(lang, SHORT_STATUS_LABEL_KEY[status])}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </SwipeableStudentCard>
                      );
                    })
                  )}
                </div>
              )}

              {/* One-handed Roll-Call Mode */}
              {mode === 'rollcall' && (
                <RollCallView
                  lang={lang}
                  cls={selectedClass}
                  roster={roster}
                  attendanceMap={attendanceMap}
                  counts={counts}
                  disabled={isReadOnly}
                  onMark={handleMarkStatus}
                  onSwitchToQuickList={() => setMode('list')}
                  onCopyTelegram={handleCopyDailyAbsences}
                  telegramCopied={telegramCopied}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Single Fixed Bottom Thumb-Zone CTA: Mark All Present (hidden once everyone is marked) */}
      {showFloatingMarkAll && (
        <div className="no-print fixed bottom-[calc(var(--rc-bottom-nav-h)+max(8px,env(safe-area-inset-bottom)))] md:bottom-0 left-0 md:left-64 right-0 z-30 px-3 py-2 md:px-6 md:py-2.5 bg-bg border-t border-border">
          <div className="max-w-6xl mx-auto md:flex md:justify-center">
            <button
              type="button"
              onClick={handleBulkMarkPresent}
              className="btn-base btn-sticker w-full md:w-auto md:min-w-[280px] min-h-[48px] bg-[var(--rc-present)] text-[#11131A] font-extrabold text-sm md:text-[15px]"
            >
              <CheckCheck className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'markAllPresent', { count: unmarkedActiveStudents.length })}</span>
            </button>
          </div>
        </div>
      )}

      {/* Full Class Switcher Sheet (zero truncation, easy to tell classes apart) */}
      <BottomSheet
        open={classPickerOpen}
        onClose={() => setClassPickerOpen(false)}
        title={t(lang, 'selectClass')}
        closeLabel={t(lang, 'close')}
        maxWidthClass="sm:max-w-md"
      >
        <div className="space-y-2">
          {classSummaries.map(({ cls, state, marked, total }) => {
            const isSelected = selectedClass?.id === cls.id;
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onSelectClass(cls.id);
                  setClassPickerOpen(false);
                }}
                className={`w-full min-h-[60px] p-3.5 rounded-[var(--rc-radius-lg)] text-left flex items-center gap-3 transition-colors ${
                  isSelected
                    ? 'bg-primary-soft text-primary border-2 border-primary'
                    : 'soft-surface-2 text-ink border border-border hover:bg-border/40'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0"
                  style={{ backgroundColor: cls.color }}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-display text-[15px] font-extrabold leading-snug break-words">
                    {cls.name}
                  </p>
                  <p
                    className={`text-xs font-semibold tabular-nums leading-snug ${
                      isSelected ? 'text-primary/85' : 'text-muted'
                    }`}
                  >
                    {formatTimeRange(cls.startTime, cls.endTime, lang)}
                    {total > 0 && state !== 'cancelled' && state !== 'holiday'
                      ? ` · ${marked}/${total}`
                      : ''}
                  </p>
                </div>
                {state === 'done' && (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold shrink-0 text-[var(--rc-present-ink)]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </span>
                )}
                {state === 'cancelled' && (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold shrink-0 text-[var(--rc-absent-ink)]">
                    <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'sessionCancelled')}</span>
                  </span>
                )}
                {state === 'holiday' && (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold shrink-0 text-[var(--rc-late-ink)]">
                    <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'sessionHoliday')}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Session Overflow Menu BottomSheet */}
      <BottomSheet
        open={overflowOpen}
        onClose={() => {
          setOverflowOpen(false);
          setNoClassMenuOpen(false);
        }}
        title={t(lang, 'sessionActionsTitle')}
        subtitle={
          selectedClass
            ? `${selectedClass.name} · ${formatTimeRange(selectedClass.startTime, selectedClass.endTime, lang)}`
            : undefined
        }
        closeLabel={t(lang, 'close')}
        maxWidthClass="sm:max-w-md"
      >
        {selectedClass && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setOverflowOpen(false);
                setNoClassMenuOpen(false);
                setPermInitialStudentId(null);
                setPermSheetOpen(true);
              }}
              className="w-full min-h-[58px] px-4 py-3 rounded-[16px] bg-[var(--rc-leave-soft)] text-[var(--rc-leave-ink)] text-left flex items-start gap-3 transition-colors"
            >
              <FileCheck2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block font-extrabold text-sm leading-snug">
                  {t(lang, 'preLogPermission')}
                </span>
                <span className="block text-xs font-semibold opacity-90 leading-relaxed mt-0.5">
                  {t(lang, 'addLeaveInAdvanceHint')}
                </span>
              </div>
            </button>

            {isSuspended ? (
              <button
                type="button"
                disabled={isMonthLocked}
                onClick={() => {
                  setOverflowOpen(false);
                  setNoClassMenuOpen(false);
                  onSetSessionStatus(selectedClass.id, selectedDate, 'active');
                }}
                className="btn-base btn-primary w-full min-h-[52px] font-extrabold"
              >
                <RotateCcw className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'restoreSession')}</span>
              </button>
            ) : !noClassMenuOpen ? (
              <button
                type="button"
                disabled={isMonthLocked}
                onClick={() => setNoClassMenuOpen(true)}
                className="w-full min-h-[58px] px-4 py-3 rounded-[16px] soft-surface-2 border border-border hover:bg-border/40 disabled:opacity-50 text-ink text-left flex items-start gap-3 transition-colors"
              >
                <Ban className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <span className="block font-extrabold text-sm leading-snug">
                    {t(lang, 'noClassToday')}
                  </span>
                  <span className="block text-xs font-semibold text-muted leading-relaxed mt-0.5">
                    {t(lang, 'noClassTodayHint')}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-muted shrink-0 mt-1" aria-hidden="true" />
              </button>
            ) : (
              <div className="rounded-[16px] soft-surface-2 border border-border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs font-extrabold text-ink">
                    {t(lang, 'noClassToday')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNoClassMenuOpen(false)}
                    className="text-xs font-bold text-primary min-h-[48px] px-3 rounded-full hover:bg-surface"
                  >
                    {t(lang, 'back')}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={isMonthLocked}
                  onClick={() => {
                    setOverflowOpen(false);
                    setNoClassMenuOpen(false);
                    onSetSessionStatus(selectedClass.id, selectedDate, 'cancelled');
                  }}
                  className="w-full min-h-[50px] px-4 rounded-[14px] bg-surface border border-border hover:bg-surface-2 disabled:opacity-50 text-ink font-extrabold text-sm flex items-center gap-3"
                >
                  <Ban className="w-4.5 h-4.5 shrink-0 text-[var(--rc-absent-ink)]" aria-hidden="true" />
                  <span>{t(lang, 'markCancelled')}</span>
                </button>
                <button
                  type="button"
                  disabled={isMonthLocked}
                  onClick={() => {
                    setOverflowOpen(false);
                    setNoClassMenuOpen(false);
                    onSetSessionStatus(selectedClass.id, selectedDate, 'holiday');
                  }}
                  className="w-full min-h-[50px] px-4 rounded-[14px] bg-surface border border-border hover:bg-surface-2 disabled:opacity-50 text-ink font-extrabold text-sm flex items-center gap-3"
                >
                  <Sun className="w-4.5 h-4.5 shrink-0 text-[var(--rc-late-ink)]" aria-hidden="true" />
                  <span>{t(lang, 'markHoliday')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Full Attendance Stats BottomSheet */}
      <BottomSheet
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        title={selectedClass?.name || t(lang, 'statsSheetTitle')}
        subtitle={
          selectedClass
            ? formatTimeRange(selectedClass.startTime, selectedClass.endTime, lang)
            : undefined
        }
        closeLabel={t(lang, 'close')}
        maxWidthClass="sm:max-w-md"
      >
        {selectedClass && (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-muted">{t(lang, 'attendanceRate')}</p>
                <p className="font-display text-4xl font-extrabold text-ink tabular-nums leading-none mt-1">
                  {isSuspended ? '—' : formatAttendancePct(counts.percentage)}
                </p>
              </div>
              <div className="text-right space-y-1">
                {classStreak >= 2 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-[10px] bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] text-xs font-extrabold tabular-nums">
                    {t(lang, 'classStreakLabel', { count: classStreak })}
                  </span>
                )}
                {lastSavedAt && (
                  <p className="text-xs text-muted font-semibold tabular-nums">
                    {t(lang, 'savedAt', { time: formatSavedTime(lastSavedAt, lang) })}
                  </p>
                )}
              </div>
            </div>

            {!isSuspended && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-muted tabular-nums">
                    <span>
                      {t(lang, 'markedShort', { marked: markedCount, total: counts.totalRoster })}
                    </span>
                    <span>
                      {counts.unmarked} {t(lang, 'statusUnmarked')}
                    </span>
                  </div>
                  <SegmentedProgressBar counts={counts} heightClass="h-4" />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[16px] bg-[var(--rc-present-soft)] px-3.5 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--rc-present-ink)] leading-snug">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'statusPresent')}</span>
                    </span>
                    <span className="font-display text-lg font-extrabold text-[var(--rc-present-ink)] tabular-nums">
                      {counts.present}
                    </span>
                  </div>
                  <div className="rounded-[16px] bg-[var(--rc-late-soft)] px-3.5 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--rc-late-ink)] leading-snug">
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'statusLate')}</span>
                    </span>
                    <span className="font-display text-lg font-extrabold text-[var(--rc-late-ink)] tabular-nums">
                      {counts.late}
                    </span>
                  </div>
                  <div className="rounded-[16px] bg-[var(--rc-leave-soft)] px-3.5 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--rc-leave-ink)] leading-snug">
                      <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'statusPermission')}</span>
                    </span>
                    <span className="font-display text-lg font-extrabold text-[var(--rc-leave-ink)] tabular-nums">
                      {counts.permission}
                    </span>
                  </div>
                  <div className="rounded-[16px] bg-[var(--rc-absent-soft)] px-3.5 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--rc-absent-ink)] leading-snug">
                      <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'statusAbsent')}</span>
                    </span>
                    <span className="font-display text-lg font-extrabold text-[var(--rc-absent-ink)] tabular-nums">
                      {counts.absent}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Reason Bottom Sheet */}
      <ReasonSheet
        open={Boolean(reasonTarget)}
        onClose={() => setReasonTarget(null)}
        lang={lang}
        student={reasonTarget?.student || null}
        cls={selectedClass}
        status={reasonTarget?.status || 'absent'}
        initialReason={reasonTarget?.initialReason ?? null}
        initialNote={reasonTarget?.initialNote ?? ''}
        initialMinutesLate={reasonTarget?.initialMinutes ?? null}
        isAutoMinutes={reasonTarget?.isAutoMinutes ?? false}
        onSave={({ reason, note, minutesLate }) => {
          if (!selectedClass || !reasonTarget) return;
          onUpdateAttendanceDetails({
            classId: selectedClass.id,
            studentId: reasonTarget.student.id,
            date: selectedDate,
            reason,
            note,
            minutesLate,
          });
        }}
      />

      {/* Pre-log Permission Bottom Sheet */}
      <PermissionSheet
        open={permSheetOpen}
        onClose={() => setPermSheetOpen(false)}
        lang={lang}
        classes={classes}
        students={students}
        permissions={permissions}
        initialClassId={selectedClass?.id || null}
        initialStudentId={permInitialStudentId}
        initialDate={selectedDate}
        onSavePermission={onSavePermission}
        onDeletePermission={onDeletePermission}
      />

      {/* Student Action Menu Bottom Sheet */}
      <BottomSheet
        open={Boolean(actionStudent)}
        onClose={() => setActionStudent(null)}
        title={actionStudent?.name}
        subtitle={actionStudent?.contact || actionStudent?.studentCode || undefined}
        closeLabel={t(lang, 'close')}
        maxWidthClass="sm:max-w-md"
      >
        {actionStudent && selectedClass && (
          <div className="space-y-2">
            {(() => {
              const rec = attendanceMap.get(actionStudent.id);
              const detailParts = [
                rec?.minutesLate !== null && rec?.minutesLate !== undefined
                  ? t(lang, 'minutesShort', { min: rec.minutesLate })
                  : '',
                rec?.reason ? getReasonLabel(lang, rec.reason) : '',
                rec?.note || '',
              ].filter(Boolean);
              if (detailParts.length === 0) return null;
              return (
                <PrivacyBlur enabled={privacyBlur} lang={lang}>
                  <div className="rounded-[16px] bg-surface-2 px-3.5 py-2.5 text-xs font-semibold text-muted leading-relaxed">
                    {detailParts.join(' · ')}
                  </div>
                </PrivacyBlur>
              );
            })()}

            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                const s = actionStudent;
                setActionStudent(null);
                openEditDetailsForStudent(s);
              }}
              className="w-full min-h-[52px] px-4 rounded-[16px] soft-surface-2 hover:bg-border/40 disabled:opacity-50 text-ink font-bold text-sm flex items-center gap-3 transition-colors"
            >
              <FilePenLine className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <span>{t(lang, 'viewDetailsOrNote')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const s = actionStudent;
                setActionStudent(null);
                setPermInitialStudentId(s.id);
                setPermSheetOpen(true);
              }}
              className="w-full min-h-[52px] px-4 rounded-[16px] soft-surface-2 hover:bg-border/40 text-ink font-bold text-sm flex items-center gap-3 transition-colors"
            >
              <FileCheck2 className="w-5 h-5 text-[var(--rc-leave-ink)] shrink-0" aria-hidden="true" />
              <span>{t(lang, 'preLogPermission')}</span>
            </button>

            {attendanceMap.has(actionStudent.id) && (
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  const s = actionStudent;
                  setActionStudent(null);
                  onClearStudentStatus(selectedClass.id, s.id, selectedDate);
                }}
                className="w-full min-h-[52px] px-4 rounded-[16px] bg-[var(--rc-absent-soft)] disabled:opacity-50 text-[var(--rc-absent-ink)] font-bold text-sm flex items-center gap-3 transition-opacity"
              >
                <Eraser className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'clearStatus')}</span>
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Calendar Date Picker Bottom Sheet */}
      <DatePickerSheet
        open={datePickerOpen}
        onClose={() => setDatePickerOpen(false)}
        lang={lang}
        selectedDate={selectedDate}
        todayStr={todayStr}
        recordedDates={recordedDates}
        lockedMonths={lockedMonths}
        onSelectDate={(dateStr) => onDateChange(dateStr)}
      />
    </div>
  );
};
