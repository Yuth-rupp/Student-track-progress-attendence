import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
} from 'lucide-react';
import {
  AttendanceRecord,
  ClassRecord,
  Language,
  SessionRecord,
  StudentRecord,
} from '../../types/models';
import { t } from '../../i18n/translations';
import {
  calculateAttendancePct,
  calculateOnTimeStreak,
  formatAttendancePct,
  isNeedsAttention,
} from '../../utils/attendance';
import { formatMonthLabel, getLocalMonthStr, shiftMonth } from '../../utils/date';
import { copyToClipboard } from '../../utils/export';
import { PrivacyBlur } from '../ui/PrivacyBlur';
import { STATUS_ORDER, STATUS_STYLES } from '../ui/StatusMeta';
import { StudentAvatar } from '../ui/StudentAvatar';
import { StudentProfileSheet } from './StudentProfileSheet';

interface ProgressViewProps {
  lang: Language;
  classes: ClassRecord[];
  students: StudentRecord[];
  sessions: SessionRecord[];
  attendance: AttendanceRecord[];
  templateEn: string;
  templateKh: string;
  privacyBlur: boolean;
  onNotify: (msg: string) => void;
  onGoToToday?: () => void;
  onGoToClasses?: () => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  lang,
  classes,
  students,
  sessions,
  attendance,
  templateEn,
  templateKh,
  privacyBlur,
  onNotify,
  onGoToToday,
  onGoToClasses,
}) => {
  const [month, setMonth] = useState(() => getLocalMonthStr());
  const [classId, setClassId] = useState<string>(classes[0]?.id || 'all');
  const [profileTarget, setProfileTarget] = useState<{
    student: StudentRecord;
    cls: ClassRecord;
  } | null>(null);

  const validClassId =
    classId === 'all' || classes.some((c) => c.id === classId) ? classId : classes[0]?.id || 'all';

  const skippedSessionKeys = useMemo(() => {
    return new Set(
      sessions
        .filter((s) => s.status === 'cancelled' || s.status === 'holiday')
        .map((s) => `${s.classId}_${s.date}`),
    );
  }, [sessions]);

  const monthAttendance = useMemo(() => {
    return attendance.filter((a) => {
      if (!a.date.startsWith(month)) return false;
      if (validClassId !== 'all' && a.classId !== validClassId) return false;
      if (skippedSessionKeys.has(`${a.classId}_${a.date}`)) return false;
      return true;
    });
  }, [attendance, month, validClassId, skippedSessionKeys]);

  const sessionsCompleted = useMemo(() => {
    const keys = new Set(monthAttendance.map((a) => `${a.classId}_${a.date}`));
    return keys.size;
  }, [monthAttendance]);

  const monthlyTotals = useMemo(() => {
    let present = 0;
    let late = 0;
    let permission = 0;
    let absent = 0;
    for (const r of monthAttendance) {
      if (r.status === 'present') present += 1;
      else if (r.status === 'late') late += 1;
      else if (r.status === 'permission') permission += 1;
      else if (r.status === 'absent') absent += 1;
    }
    const total = present + late + permission + absent;
    return {
      present,
      late,
      permission,
      absent,
      total,
      pct: calculateAttendancePct(present, late, absent),
    };
  }, [monthAttendance]);

  const dailyChartData = useMemo(() => {
    const byDate = new Map<
      string,
      { present: number; late: number; absent: number; permission: number }
    >();
    for (const r of monthAttendance) {
      const bucket = byDate.get(r.date) || { present: 0, late: 0, absent: 0, permission: 0 };
      if (r.status === 'present') bucket.present += 1;
      else if (r.status === 'late') bucket.late += 1;
      else if (r.status === 'absent') bucket.absent += 1;
      else if (r.status === 'permission') bucket.permission += 1;
      byDate.set(r.date, bucket);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, b]) => ({
        day: date.slice(8),
        rate: calculateAttendancePct(b.present, b.late, b.absent) ?? 0,
        present: b.present,
        late: b.late,
        permission: b.permission,
        absent: b.absent,
      }));
  }, [monthAttendance]);

  const studentRows = useMemo(() => {
    const classLookup = new Map(classes.map((c) => [c.id, c]));
    const recordedStudentIds = new Set(monthAttendance.map((a) => a.studentId));
    const eligibleStudents = students.filter((s) => {
      if (validClassId !== 'all' && s.classId !== validClassId) return false;
      return !s.archived || recordedStudentIds.has(s.id);
    });

    return eligibleStudents
      .map((s) => {
        const cls = classLookup.get(s.classId);
        const recs = monthAttendance.filter((a) => a.studentId === s.id);
        let present = 0;
        let late = 0;
        let permission = 0;
        let absent = 0;
        for (const r of recs) {
          if (r.status === 'present') present += 1;
          else if (r.status === 'late') late += 1;
          else if (r.status === 'permission') permission += 1;
          else if (r.status === 'absent') absent += 1;
        }
        return {
          student: s,
          cls,
          present,
          late,
          permission,
          absent,
          pct: calculateAttendancePct(present, late, absent),
          streak: calculateOnTimeStreak(s.id, s.classId, attendance, sessions),
          needsAttention: isNeedsAttention(absent, late),
        };
      })
      .sort(
        (a, b) =>
          b.absent - a.absent || b.late - a.late || a.student.name.localeCompare(b.student.name),
      );
  }, [classes, students, monthAttendance, validClassId, attendance, sessions]);

  const needsAttentionRows = studentRows.filter((r) => r.needsAttention);
  const hasNoClasses = classes.length === 0;

  const handleQuickCopyFollowUp = async (
    e: React.MouseEvent,
    student: StudentRecord,
    cls: ClassRecord | undefined,
    absentCount: number,
    lateCount: number,
  ) => {
    e.stopPropagation();
    if (!cls) return;
    const template = lang === 'km' ? templateKh : templateEn;
    const message = template
      .replace(/\{studentName\}/g, student.name)
      .replace(/\{className\}/g, cls.name)
      .replace(/\{absences\}/g, String(absentCount))
      .replace(/\{lates\}/g, String(lateCount));
    await copyToClipboard(message);
    onNotify(t(lang, 'followUpCopied'));
  };

  const statusBreakdown = [
    { status: 'present' as const, count: monthlyTotals.present },
    { status: 'late' as const, count: monthlyTotals.late },
    { status: 'permission' as const, count: monthlyTotals.permission },
    { status: 'absent' as const, count: monthlyTotals.absent },
  ];

  const PresentIcon = STATUS_STYLES.present.icon;
  const LateIcon = STATUS_STYLES.late.icon;
  const LeaveIcon = STATUS_STYLES.permission.icon;
  const AbsentIcon = STATUS_STYLES.absent.icon;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Page Heading */}
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink leading-snug">
          {t(lang, 'progressTitle')}
        </h1>
        <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'progressSubtitle')}</p>
      </header>

      {/* Month & Class Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="soft-card rounded-full p-1 flex items-center justify-between gap-1 min-h-[52px]">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full hover:bg-surface-2 text-ink transition-colors shrink-0 active:scale-[0.95]"
            aria-label={t(lang, 'prevMonth')}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <span className="font-display text-[15px] font-extrabold text-ink truncate px-2 leading-snug">
            {formatMonthLabel(month, lang)}
          </span>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full hover:bg-surface-2 text-ink transition-colors shrink-0 active:scale-[0.95]"
            aria-label={t(lang, 'nextMonth')}
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <select
          value={validClassId}
          onChange={(e) => setClassId(e.target.value)}
          aria-label={t(lang, 'selectClass')}
          className="input-base font-semibold"
        >
          <option value="all">{t(lang, 'allClasses')}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.archived ? ` (${t(lang, 'tabArchived')})` : ''}
            </option>
          ))}
        </select>
      </div>

      {/* 1. LEAD WITH WHO NEEDS FOLLOW-UP */}
      <section
        aria-labelledby="follow-up-heading"
        className={`rounded-[var(--rc-radius-xl)] border p-4 sm:p-5 space-y-3 ${
          needsAttentionRows.length > 0
            ? 'bg-[var(--rc-absent-soft)] border-[var(--rc-absent)]/45'
            : 'soft-card'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div
              className={`flex flex-wrap items-center gap-2 ${
                needsAttentionRows.length > 0
                  ? 'text-[var(--rc-absent-ink)]'
                  : 'text-[var(--rc-present-ink)]'
              }`}
            >
              {needsAttentionRows.length > 0 ? (
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              )}
              <h2
                id="follow-up-heading"
                className="font-display text-lg font-extrabold leading-snug"
              >
                {t(lang, 'needsAttentionTitle')}
              </h2>
              {needsAttentionRows.length > 0 ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--rc-absent)] text-[#11131A] text-xs font-extrabold tabular-nums">
                  {needsAttentionRows.length}
                </span>
              ) : (
                sessionsCompleted > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--rc-lime)] text-[#11131A] border border-[#11131A]/20 text-xs font-extrabold leading-none">
                    100%
                  </span>
                )
              )}
            </div>
            <p
              className={`text-xs font-medium leading-relaxed ${
                needsAttentionRows.length > 0 ? 'text-[var(--rc-absent-ink)]/85' : 'text-muted'
              }`}
            >
              {t(lang, 'needsAttentionRule')}
            </p>
          </div>
        </div>

        {needsAttentionRows.length === 0 ? (
          <p className="text-[15px] text-ink font-semibold leading-relaxed pt-1">
            {t(lang, 'noStudentsNeedAttention')}
          </p>
        ) : (
          <PrivacyBlur enabled={privacyBlur} lang={lang} className="w-full">
            <div className="divide-y divide-border rounded-[var(--rc-radius-lg)] bg-surface border border-border overflow-hidden">
              {needsAttentionRows.map((row) => (
                <div
                  key={row.student.id}
                  className="flex items-center gap-2 px-3 py-2 sm:px-4 hover:bg-surface-2 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (row.cls) setProfileTarget({ student: row.student, cls: row.cls });
                    }}
                    className="flex-1 min-w-0 min-h-[52px] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <StudentAvatar
                        name={row.student.nickname || row.student.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-[15px] font-bold text-ink truncate leading-snug">
                          {row.student.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold tabular-nums leading-snug">
                          {validClassId === 'all' && row.cls && (
                            <>
                              <span className="text-muted truncate max-w-[140px]">
                                {row.cls.name}
                              </span>
                              <span className="text-muted" aria-hidden="true">
                                ·
                              </span>
                            </>
                          )}
                          <span className="inline-flex items-center gap-1 text-[var(--rc-absent-ink)]">
                            <AbsentIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t(lang, 'absencesShort', { count: row.absent })}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--rc-late-ink)]">
                            <LateIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t(lang, 'latesShort', { count: row.late })}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="font-display text-base font-extrabold text-[var(--rc-absent-ink)] tabular-nums shrink-0">
                      {formatAttendancePct(row.pct)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      handleQuickCopyFollowUp(e, row.student, row.cls, row.absent, row.late)
                    }
                    className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-[var(--rc-radius-md)] border border-border bg-surface hover:bg-surface-2 text-ink transition-colors shrink-0 active:scale-[0.96]"
                    aria-label={`${t(lang, 'copyFollowUp')} — ${row.student.name}`}
                    title={t(lang, 'copyFollowUp')}
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </PrivacyBlur>
        )}
      </section>

      {/* 2. COMPACT KPI STRIP */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="soft-card p-3 sm:p-4 flex flex-col justify-between">
          <p className="text-xs font-bold text-muted leading-snug break-words">
            {t(lang, 'attendanceRate')}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-primary tabular-nums leading-none">
            {formatAttendancePct(monthlyTotals.pct)}
          </p>
          <p className="text-xs text-muted mt-1 leading-snug">{t(lang, 'unitPercentRate')}</p>
        </div>
        <div className="soft-card p-3 sm:p-4 flex flex-col justify-between">
          <p className="text-xs font-bold text-muted leading-snug break-words">
            {t(lang, 'sessionsCompleted')}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-ink tabular-nums leading-none">
            {sessionsCompleted}
          </p>
          <p className="text-xs text-muted mt-1 leading-snug">{t(lang, 'unitSessions')}</p>
        </div>
        <div className="soft-card p-3 sm:p-4 flex flex-col justify-between">
          <p className="text-xs font-bold text-muted leading-snug break-words">
            {t(lang, 'studentRosterStats')}
          </p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-ink tabular-nums leading-none">
            {studentRows.length}
          </p>
          <p className="text-xs text-muted mt-1 leading-snug">{t(lang, 'unitStudents')}</p>
        </div>
      </div>

      {/* 3. SIMPLE, READABLE CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Daily Attendance Trend */}
        <section className="soft-card p-4 sm:p-5 space-y-3 lg:col-span-7 flex flex-col">
          <h2 className="font-display text-lg font-extrabold text-ink leading-snug">
            {t(lang, 'dailyTrend')}
          </h2>
          {dailyChartData.length === 0 ? (
            <div className="py-10 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-primary-soft text-primary flex items-center justify-center">
                {hasNoClasses ? (
                  <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <BarChart3 className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <p className="text-[15px] font-medium text-muted leading-relaxed max-w-xs">
                {hasNoClasses ? t(lang, 'noClassesTodayTitle') : t(lang, 'noDataChart')}
              </p>
              {(hasNoClasses ? onGoToClasses : onGoToToday) && (
                <button
                  type="button"
                  onClick={hasNoClasses ? onGoToClasses : onGoToToday}
                  className="btn-base btn-primary min-h-[48px] px-5"
                >
                  {hasNoClasses ? t(lang, 'noClassesYetCta') : t(lang, 'goToTodayCta')}
                </button>
              )}
            </div>
          ) : (
            <div className="h-[220px] w-full flex-1 min-h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--rc-border)" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 12, fill: 'var(--rc-muted)' }}
                    axisLine={{ stroke: 'var(--rc-border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: 'var(--rc-muted)' }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--rc-surface-2)' }}
                    formatter={(value: unknown) => [`${String(value)}%`, t(lang, 'attendanceRate')]}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid var(--rc-border)',
                      backgroundColor: 'var(--rc-surface)',
                      color: 'var(--rc-text)',
                      boxShadow: 'none',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                    labelStyle={{ color: 'var(--rc-text)', fontWeight: 700, marginBottom: 2 }}
                    itemStyle={{ color: 'var(--rc-primary)' }}
                  />
                  <Bar
                    dataKey="rate"
                    fill="var(--rc-primary)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Monthly Status Breakdown (icon + label + proportional bar) */}
        <section className="soft-card p-4 sm:p-5 space-y-4 lg:col-span-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold text-ink leading-snug">
              {t(lang, 'statsSheetTitle')}
            </h2>
            <span className="text-xs font-semibold text-muted tabular-nums">
              {formatMonthLabel(month, lang)}
            </span>
          </div>

          <div className="space-y-3.5 flex-1 flex flex-col justify-center">
            {STATUS_ORDER.map((status) => {
              const meta = STATUS_STYLES[status];
              const Icon = meta.icon;
              const entry = statusBreakdown.find((b) => b.status === status);
              const count = entry?.count ?? 0;
              const share = monthlyTotals.total > 0 ? Math.round((count / monthlyTotals.total) * 100) : 0;
              return (
                <div key={status} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className={`inline-flex items-center gap-1.5 font-bold ${meta.softText}`}>
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t(lang, meta.shortLabelKey)}</span>
                    </span>
                    <span className="tabular-nums font-bold text-ink">
                      {count}{' '}
                      <span className="text-xs font-medium text-muted">({share}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-transform duration-200 origin-left"
                      style={{
                        width: `${share}%`,
                        backgroundColor: meta.hex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 4. STUDENT ROSTER BREAKDOWN */}
      <section className="soft-card p-4 sm:p-5 space-y-2">
        <div className="flex items-baseline justify-between gap-2 pb-1">
          <h2 className="font-display text-lg font-extrabold text-ink leading-snug">
            {t(lang, 'studentRosterStats')}
          </h2>
          <span className="text-xs font-semibold text-muted tabular-nums">
            {studentRows.length} {t(lang, 'unitStudents')}
          </span>
        </div>

        {studentRows.length === 0 ? (
          <p className="text-[15px] text-muted py-6 text-center leading-relaxed">
            {hasNoClasses ? t(lang, 'noClassesDesc') : t(lang, 'noActiveStudents')}
          </p>
        ) : (
          <div className="divide-y divide-border">
            {studentRows.map((row) => (
              <button
                key={row.student.id}
                type="button"
                onClick={() => {
                  if (row.cls) setProfileTarget({ student: row.student, cls: row.cls });
                }}
                className="w-full min-h-[60px] py-2.5 px-2 -mx-2 flex items-center justify-between gap-3 text-left rounded-[var(--rc-radius-md)] hover:bg-surface-2 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StudentAvatar
                    name={row.student.nickname || row.student.name}
                    archived={row.student.archived}
                    size="sm"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[15px] font-bold text-ink truncate leading-snug">
                        {row.student.name}
                      </p>
                      {row.streak >= 3 && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--rc-lime)] text-[#11131A] border border-[#11131A]/20 text-xs font-extrabold tabular-nums leading-none">
                          <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{row.streak}</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold tabular-nums leading-snug">
                      <span
                        className="inline-flex items-center gap-1 text-[var(--rc-present-ink)]"
                        title={t(lang, 'statusPresent')}
                      >
                        <PresentIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{row.present}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[var(--rc-late-ink)]"
                        title={t(lang, 'statusLate')}
                      >
                        <LateIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{row.late}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[var(--rc-leave-ink)]"
                        title={t(lang, 'statusPermission')}
                      >
                        <LeaveIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{row.permission}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[var(--rc-absent-ink)]"
                        title={t(lang, 'statusAbsent')}
                      >
                        <AbsentIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{row.absent}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`font-display text-sm sm:text-base font-extrabold tabular-nums ${
                      row.needsAttention ? 'text-[var(--rc-absent-ink)]' : 'text-ink'
                    }`}
                  >
                    {formatAttendancePct(row.pct)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-muted" aria-hidden="true" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <StudentProfileSheet
        open={Boolean(profileTarget)}
        onClose={() => setProfileTarget(null)}
        lang={lang}
        student={profileTarget?.student || null}
        cls={profileTarget?.cls || null}
        month={month}
        attendance={attendance}
        sessions={sessions}
        templateEn={templateEn}
        templateKh={templateKh}
        privacyBlur={privacyBlur}
        onCopied={onNotify}
      />
    </div>
  );
};
