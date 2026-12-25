import React, { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AlertTriangle, Copy, Flame, Phone } from 'lucide-react';
import {
  AttendanceRecord,
  ClassRecord,
  Language,
  SessionRecord,
  StudentRecord,
} from '../../types/models';
import { getReasonLabel, t } from '../../i18n/translations';
import {
  calculateAttendancePct,
  calculateOnTimeStreak,
  formatAttendancePct,
  isNeedsAttention,
} from '../../utils/attendance';
import {
  formatDisplayDate,
  getDayOfWeek,
  getMonthDates,
  getWeekdayShortHeaders,
} from '../../utils/date';
import { copyToClipboard } from '../../utils/export';
import { BottomSheet } from '../ui/BottomSheet';
import { PrivacyBlur } from '../ui/PrivacyBlur';
import { StatusLabel, STATUS_ORDER, STATUS_STYLES } from '../ui/StatusMeta';

interface StudentProfileSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  student: StudentRecord | null;
  cls: ClassRecord | null;
  month: string;
  attendance: AttendanceRecord[];
  sessions: SessionRecord[];
  templateEn: string;
  templateKh: string;
  privacyBlur: boolean;
  onCopied: (msg: string) => void;
}

export const StudentProfileSheet: React.FC<StudentProfileSheetProps> = ({
  open,
  onClose,
  lang,
  student,
  cls,
  month,
  attendance,
  sessions,
  templateEn,
  templateKh,
  privacyBlur,
  onCopied,
}) => {
  const skippedDates = useMemo(() => {
    if (!cls) return new Set<string>();
    return new Set(
      sessions
        .filter((s) => s.classId === cls.id && (s.status === 'cancelled' || s.status === 'holiday'))
        .map((s) => s.date),
    );
  }, [sessions, cls]);

  const monthRecords = useMemo(() => {
    if (!student || !cls) return [];
    return attendance
      .filter(
        (a) =>
          a.studentId === student.id &&
          a.classId === cls.id &&
          a.date.startsWith(month) &&
          !skippedDates.has(a.date),
      )
      .sort((a, b) => (a.date > b.date ? -1 : 1));
  }, [attendance, student, cls, month, skippedDates]);

  const stats = useMemo(() => {
    let present = 0;
    let late = 0;
    let permission = 0;
    let absent = 0;
    for (const r of monthRecords) {
      if (r.status === 'present') present += 1;
      else if (r.status === 'late') late += 1;
      else if (r.status === 'permission') permission += 1;
      else if (r.status === 'absent') absent += 1;
    }
    return {
      present,
      late,
      permission,
      absent,
      pct: calculateAttendancePct(present, late, absent),
      needsAttention: isNeedsAttention(absent, late),
    };
  }, [monthRecords]);

  const streak = useMemo(() => {
    if (!student || !cls) return 0;
    return calculateOnTimeStreak(student.id, cls.id, attendance, sessions);
  }, [student, cls, attendance, sessions]);

  const calendarDays = useMemo(() => {
    const dates = getMonthDates(month);
    const byDate = new Map(monthRecords.map((r) => [r.date, r]));
    return dates.map((d) => ({
      date: d,
      dayNum: Number(d.slice(8)),
      rec: byDate.get(d),
      skipped: skippedDates.has(d),
    }));
  }, [month, monthRecords, skippedDates]);

  const leadingBlanks = useMemo(() => getDayOfWeek(`${month}-01`), [month]);
  const weekdayHeaders = useMemo(() => getWeekdayShortHeaders(lang), [lang]);

  if (!student || !cls) return null;

  const statusCounts = {
    present: stats.present,
    late: stats.late,
    permission: stats.permission,
    absent: stats.absent,
  };

  const ringData = STATUS_ORDER.map((status) => ({
    name: t(lang, STATUS_STYLES[status].shortLabelKey),
    value: statusCounts[status],
    color: STATUS_STYLES[status].hex,
  })).filter((d) => d.value > 0);

  const handleCopyFollowUp = async () => {
    const template = lang === 'km' ? templateKh : templateEn;
    const message = template
      .replace(/\{studentName\}/g, student.name)
      .replace(/\{className\}/g, cls.name)
      .replace(/\{absences\}/g, String(stats.absent))
      .replace(/\{lates\}/g, String(stats.late));
    await copyToClipboard(message);
    onCopied(t(lang, 'followUpCopied'));
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={student.name}
      subtitle={[cls.name, student.studentCode].filter(Boolean).join(' · ')}
      closeLabel={t(lang, 'close')}
      footer={
        <button
          type="button"
          onClick={handleCopyFollowUp}
          className="btn-base btn-primary w-full min-h-[48px] px-5"
        >
          <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'copyFollowUp')}</span>
        </button>
      }
    >
      <div className="space-y-5">
        {/* Contact & Follow-up Notice */}
        {(student.contact || stats.needsAttention) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {student.contact && (
              <PrivacyBlur enabled={privacyBlur} lang={lang}>
                <span className="inline-flex items-center gap-1.5 tabular-nums font-semibold text-ink">
                  <Phone className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                  {student.contact}
                </span>
              </PrivacyBlur>
            )}
            {stats.needsAttention && (
              <PrivacyBlur enabled={privacyBlur} lang={lang}>
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--rc-absent-ink)]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'needsAttentionTitle')}</span>
                </span>
              </PrivacyBlur>
            )}
          </div>
        )}

        {/* Ring Chart + Totals (with icons + labels) */}
        <div className="grid grid-cols-12 gap-4 items-center rounded-[var(--rc-radius-xl)] bg-surface-2 p-4">
          <div className="col-span-5 relative h-[124px] flex items-center justify-center">
            {ringData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={ringData}
                    dataKey="value"
                    innerRadius={38}
                    outerRadius={52}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {ringData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid var(--rc-border)',
                      backgroundColor: 'var(--rc-surface)',
                      color: 'var(--rc-text)',
                      fontSize: 12,
                      fontWeight: 600,
                      boxShadow: 'none',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-24 h-24 rounded-full border-[8px] border-border" />
            )}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="font-display text-xl font-extrabold text-ink tabular-nums">
                {formatAttendancePct(stats.pct)}
              </span>
            </div>
          </div>

          <div className="col-span-7 space-y-2">
            {STATUS_ORDER.map((status) => {
              const meta = STATUS_STYLES[status];
              const Icon = meta.icon;
              return (
                <div
                  key={status}
                  className={`flex items-center justify-between text-xs font-bold tabular-nums ${meta.softText}`}
                >
                  <span className="inline-flex items-center gap-1.5 leading-snug">
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t(lang, meta.shortLabelKey)}</span>
                  </span>
                  <span className="text-sm font-extrabold">{statusCounts[status]}</span>
                </div>
              );
            })}
            <div className="pt-2 border-t border-border flex items-center justify-between text-xs font-bold text-primary tabular-nums">
              <span className="inline-flex items-center gap-1.5 leading-snug">
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'onTimeStreak')}</span>
              </span>
              <span>{t(lang, 'streakDays', { count: streak })}</span>
            </div>
          </div>
        </div>

        {/* Month Calendar (high-contrast dark ink on solid status colors + legend) */}
        <div className="space-y-2.5">
          <h3 className="font-display text-sm font-bold text-ink leading-snug">
            {t(lang, 'monthCalendar')}
          </h3>
          <div className="grid grid-cols-7 gap-1.5">
            {weekdayHeaders.map((dayLabel, idx) => (
              <div
                key={`${dayLabel}-${idx}`}
                className="text-center text-xs font-bold text-muted pb-0.5"
              >
                {dayLabel}
              </div>
            ))}
            {Array.from({ length: leadingBlanks }).map((_, idx) => (
              <div key={`blank-${idx}`} aria-hidden="true" className="h-9" />
            ))}
            {calendarDays.map((d) => {
              let cellClasses = 'bg-surface-2 text-muted border border-transparent';
              if (d.rec) {
                const meta = STATUS_STYLES[d.rec.status];
                cellClasses = `${meta.activeBg} text-[#11131A] border border-[#11131A]/25 font-extrabold`;
              } else if (d.skipped) {
                cellClasses = 'bg-surface-2 text-muted/60 line-through border border-border';
              }
              return (
                <div
                  key={d.date}
                  title={
                    d.rec ? `${d.date}: ${t(lang, STATUS_STYLES[d.rec.status].labelKey)}` : d.date
                  }
                  aria-label={
                    d.rec ? `${d.date}: ${t(lang, STATUS_STYLES[d.rec.status].labelKey)}` : d.date
                  }
                  className={`h-9 rounded-[var(--rc-radius-sm)] flex items-center justify-center text-xs font-bold tabular-nums ${cellClasses}`}
                >
                  {d.dayNum}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
            {STATUS_ORDER.map((status) => {
              const meta = STATUS_STYLES[status];
              const Icon = meta.icon;
              return (
                <span
                  key={status}
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.softText}`}
                >
                  <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{t(lang, meta.shortLabelKey)}</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Chronological History */}
        <div className="space-y-2">
          <h3 className="font-display text-sm font-bold text-ink leading-snug">
            {t(lang, 'recentHistory')}
          </h3>
          {monthRecords.length === 0 ? (
            <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'noHistoryThisMonth')}</p>
          ) : (
            <div className="divide-y divide-border rounded-[var(--rc-radius-lg)] bg-surface-2 overflow-hidden">
              {monthRecords.map((r) => (
                <div key={r.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="text-xs font-bold text-ink tabular-nums">
                        {formatDisplayDate(r.date, lang, 'short')}
                      </span>
                      <StatusLabel status={r.status} lang={lang} compact />
                    </div>
                    {(r.reason || r.note || r.minutesLate !== null) && (
                      <PrivacyBlur enabled={privacyBlur} lang={lang}>
                        <p className="text-xs text-muted leading-relaxed">
                          {[
                            r.minutesLate !== null
                              ? t(lang, 'minutesShort', { min: r.minutesLate })
                              : '',
                            r.reason ? getReasonLabel(lang, r.reason) : '',
                            r.note || '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </PrivacyBlur>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
};
