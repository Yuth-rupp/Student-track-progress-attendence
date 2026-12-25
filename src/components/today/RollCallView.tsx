import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileCheck2,
  List,
  PartyPopper,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  ClassRecord,
  Language,
  StudentRecord,
} from '../../types/models';
import { getReasonLabel, t } from '../../i18n/translations';
import { AttendanceCounts } from '../../utils/attendance';
import { StudentAvatar } from '../ui/StudentAvatar';
import { STATUS_ORDER, STATUS_STYLES, StatusLabel, getStickerButtonClass } from '../ui/StatusMeta';
import { ConfettiLayer } from '../ui/CelebrationBurst';
import { SegmentedProgressBar } from './SegmentedProgressBar';

interface RollCallViewProps {
  lang: Language;
  cls: ClassRecord;
  roster: StudentRecord[];
  attendanceMap: Map<string, AttendanceRecord>;
  counts: AttendanceCounts;
  disabled?: boolean;
  onMark: (student: StudentRecord, status: AttendanceStatus, openReasonAfter: boolean) => void;
  onSwitchToQuickList: () => void;
  onCopyTelegram?: () => void;
  telegramCopied?: boolean;
}

export const RollCallView: React.FC<RollCallViewProps> = ({
  lang,
  cls,
  roster,
  attendanceMap,
  counts,
  disabled = false,
  onMark,
  onSwitchToQuickList,
  onCopyTelegram,
  telegramCopied = false,
}) => {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [stampedStatus, setStampedStatus] = useState<AttendanceStatus | null>(null);

  useEffect(() => {
    const firstUnmarked = roster.findIndex((s) => !attendanceMap.has(s.id));
    if (firstUnmarked >= 0) {
      setIndex(firstUnmarked);
      setFinished(false);
    } else {
      setIndex(0);
      setFinished(roster.length > 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cls.id, roster.length]);

  if (roster.length === 0) return null;

  if (finished) {
    return (
      <div className="relative overflow-hidden rounded-[24px] sticker-card bg-[var(--rc-lime)] text-[#11131A] p-5 sm:p-7 text-center animate-pop-in space-y-4">
        <ConfettiLayer />
        <div className="relative w-14 h-14 rounded-[18px] bg-[#11131A] text-[var(--rc-lime)] flex items-center justify-center mx-auto">
          <PartyPopper className="w-7 h-7" aria-hidden="true" />
        </div>
        <div className="relative space-y-1.5">
          <h3 className="font-display text-2xl font-extrabold leading-snug">
            {t(lang, 'allDoneShort')}
          </h3>
          <p className="text-[15px] font-semibold text-[#11131A]/85 leading-relaxed max-w-sm mx-auto">
            {t(lang, 'rollCallCompleteDesc', { className: cls.name })}
          </p>
        </div>

        <div className="relative space-y-2.5">
          <SegmentedProgressBar
            counts={counts}
            heightClass="h-3.5"
            className="bg-white border-[#11131A]/20"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold tabular-nums">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#14532D] border border-[#11131A]/15 leading-snug">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusPresentShort')}</span>
              <span className="ml-auto font-extrabold">{counts.present}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#78350F] border border-[#11131A]/15 leading-snug">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusLateShort')}</span>
              <span className="ml-auto font-extrabold">{counts.late}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#0C4A6E] border border-[#11131A]/15 leading-snug">
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusPermissionShort')}</span>
              <span className="ml-auto font-extrabold">{counts.permission}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#9F1239] border border-[#11131A]/15 leading-snug">
              <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusAbsentShort')}</span>
              <span className="ml-auto font-extrabold">{counts.absent}</span>
            </span>
          </div>
        </div>

        <div className="relative flex flex-col gap-2.5 pt-1">
          {onCopyTelegram && (
            <button
              type="button"
              onClick={onCopyTelegram}
              className="btn-base btn-sticker w-full min-h-[50px] bg-[#6C3BFF] text-white font-extrabold text-sm"
            >
              {telegramCopied ? (
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{telegramCopied ? t(lang, 'copiedShort') : t(lang, 'copyTelegramToday')}</span>
            </button>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onSwitchToQuickList}
              className="btn-base btn-sticker min-h-[48px] bg-[#11131A] text-[var(--rc-lime)] font-extrabold text-sm"
            >
              <List className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'rollCallReviewList')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIndex(0);
                setFinished(false);
              }}
              className="btn-base min-h-[48px] bg-white text-[#11131A] border-2 border-[#11131A] font-extrabold text-sm active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'rollCallStartOver')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const safeIndex = Math.min(index, roster.length - 1);
  const student = roster[safeIndex];
  const record = attendanceMap.get(student.id);

  const handleMarkAndAdvance = (status: AttendanceStatus) => {
    if (disabled) return;
    setStampedStatus(status);
    window.setTimeout(() => setStampedStatus(null), 220);
    const openReason = status === 'late' || status === 'permission' || status === 'absent';
    onMark(student, status, openReason);

    const remainingIndices: number[] = [];
    for (let i = safeIndex + 1; i < roster.length; i += 1) {
      if (!attendanceMap.has(roster[i].id)) remainingIndices.push(i);
    }
    if (remainingIndices.length > 0) {
      setIndex(remainingIndices[0]);
      return;
    }
    const earlierUnmarked = roster.findIndex((s, i) => i < safeIndex && !attendanceMap.has(s.id));
    if (earlierUnmarked >= 0) {
      setIndex(earlierUnmarked);
      return;
    }
    const allOthersMarked = roster.every((s, i) => i === safeIndex || attendanceMap.has(s.id));
    if (allOthersMarked) {
      setFinished(true);
    } else if (safeIndex + 1 < roster.length) {
      setIndex(safeIndex + 1);
    } else {
      setFinished(true);
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact counter + prev/next controls */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-extrabold text-muted tabular-nums">
          {t(lang, 'rollCallStudentOf', { current: safeIndex + 1, total: roster.length })}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={() => setIndex(Math.max(0, safeIndex - 1))}
            className="soft-card min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-ink hover:bg-surface-2 disabled:opacity-35 transition-colors active:scale-[0.95]"
            aria-label={t(lang, 'rollCallPrev')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={safeIndex >= roster.length - 1}
            onClick={() => setIndex(Math.min(roster.length - 1, safeIndex + 1))}
            className="soft-card min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-ink hover:bg-surface-2 disabled:opacity-35 transition-colors active:scale-[0.95]"
            aria-label={t(lang, 'rollCallNext')}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* One-handed Roll-Call card */}
      <div
        key={student.id}
        className="soft-card p-5 sm:p-6 flex flex-col items-center text-center animate-pop-in space-y-4"
      >
        <StudentAvatar
          name={student.nickname || student.name}
          size="lg"
          muted={student.archived}
        />

        <div className="space-y-1 max-w-full">
          <h3 className="font-display text-2xl font-extrabold text-ink leading-snug break-words">
            {student.name}
          </h3>
          {(student.nickname || student.studentCode) && (
            <div className="flex flex-wrap items-center justify-center gap-x-2 text-xs font-semibold text-muted">
              {student.nickname && <span>{student.nickname}</span>}
              {student.nickname && student.studentCode && <span aria-hidden="true">·</span>}
              {student.studentCode && <span className="tabular-nums">{student.studentCode}</span>}
            </div>
          )}
          {student.archived && (
            <p className="text-xs font-bold text-[var(--rc-late-ink)]">
              {t(lang, 'archivedInPast')}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center gap-1">
          <StatusLabel status={record?.status} lang={lang} className="text-sm" />
          {record && (record.reason || record.note || record.minutesLate !== null) && (
            <p className="text-xs text-muted leading-relaxed max-w-xs break-words">
              {[
                record.minutesLate !== null
                  ? t(lang, 'minutesShort', { min: record.minutesLate })
                  : '',
                record.reason ? getReasonLabel(lang, record.reason) : '',
                record.note || '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        <div className="w-full grid grid-cols-2 gap-3 pt-1">
          {STATUS_ORDER.map((status) => {
            const meta = STATUS_STYLES[status];
            const Icon = meta.icon;
            const isSelected = record?.status === status;
            return (
              <button
                key={status}
                type="button"
                disabled={disabled}
                onClick={() => handleMarkAndAdvance(status)}
                className={`min-h-[84px] px-3 py-3 rounded-[var(--rc-radius-xl)] flex flex-col items-center justify-center gap-1.5 font-extrabold text-[15px] leading-snug transition-colors active:scale-[0.96] disabled:opacity-55 ${getStickerButtonClass(
                  status,
                  isSelected,
                  stampedStatus === status,
                )}`}
              >
                <Icon className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>{t(lang, meta.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
