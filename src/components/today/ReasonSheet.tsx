import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { AttendanceStatus, ClassRecord, Language, StudentRecord } from '../../types/models';
import { REASON_KEYS, getReasonLabel, t } from '../../i18n/translations';
import { BottomSheet } from '../ui/BottomSheet';
import { STATUS_STYLES } from '../ui/StatusMeta';
import { triggerHaptic } from '../../utils/haptics';

interface ReasonSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  student: StudentRecord | null;
  cls: ClassRecord | null;
  status: AttendanceStatus;
  initialReason: string | null;
  initialNote: string;
  initialMinutesLate: number | null;
  isAutoMinutes: boolean;
  onSave: (payload: { reason: string | null; note: string; minutesLate: number | null }) => void;
}

export const ReasonSheet: React.FC<ReasonSheetProps> = ({
  open,
  onClose,
  lang,
  student,
  cls,
  status,
  initialReason,
  initialNote,
  initialMinutesLate,
  isAutoMinutes,
  onSave,
}) => {
  const [reason, setReason] = useState<string | null>(initialReason);
  const [note, setNote] = useState(initialNote);
  const [minutesStr, setMinutesStr] = useState(
    initialMinutesLate !== null && initialMinutesLate !== undefined ? String(initialMinutesLate) : '',
  );

  useEffect(() => {
    if (!open) return;
    setReason(initialReason);
    setNote(initialNote);
    setMinutesStr(
      initialMinutesLate !== null && initialMinutesLate !== undefined ? String(initialMinutesLate) : '',
    );
  }, [open, initialReason, initialNote, initialMinutesLate]);

  if (!student || !cls) return null;

  const meta = STATUS_STYLES[status];
  const Icon = meta.icon;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(10);
    let parsedMins: number | null = null;
    if (status === 'late' && minutesStr.trim() !== '') {
      const n = Math.max(0, Math.round(Number(minutesStr)));
      if (!Number.isNaN(n)) parsedMins = n;
    }
    onSave({ reason, note: note.trim(), minutesLate: parsedMins });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t(lang, 'addDetailsTitle', { name: student.nickname || student.name })}
      subtitle={student.name}
      closeLabel={t(lang, 'close')}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-secondary min-h-[48px] w-full"
          >
            {t(lang, 'skip')}
          </button>
          <button
            type="submit"
            form="reason-sheet-form"
            className="btn-base btn-primary min-h-[48px] w-full font-extrabold"
          >
            {t(lang, 'save')}
          </button>
        </div>
      }
    >
      <form id="reason-sheet-form" onSubmit={handleSubmit} className="space-y-4">
        <div
          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-[16px] ${meta.softBg} ${meta.softText}`}
        >
          <Icon className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span className="text-sm font-bold leading-snug">{t(lang, meta.labelKey)}</span>
        </div>

        {status === 'late' && (
          <div className="space-y-1.5">
            <label
              htmlFor="minutes-late-input"
              className="flex items-center gap-1.5 text-sm font-bold text-ink"
            >
              <Clock className="w-4 h-4 text-[var(--rc-late)]" aria-hidden="true" />
              <span>{t(lang, 'minutesLateLabel')}</span>
            </label>
            <input
              id="minutes-late-input"
              type="number"
              inputMode="numeric"
              min={0}
              max={600}
              value={minutesStr}
              onChange={(e) => setMinutesStr(e.target.value)}
              placeholder={t(lang, 'minutesLatePlaceholder')}
              className="input-base input-surface-2 font-bold tabular-nums"
            />
            <p className="text-xs text-muted leading-relaxed">
              {isAutoMinutes
                ? t(lang, 'minutesLateHintAuto', { start: cls.startTime })
                : t(lang, 'minutesLateHintManual')}
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {REASON_KEYS.map((key) => {
            const active = reason === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHaptic(8);
                  setReason(active ? null : key);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-[var(--rc-radius-lg)] text-sm font-bold leading-snug transition-colors active:scale-[0.97] border ${
                  active
                    ? 'bg-primary text-primary-ink border-primary'
                    : 'soft-surface-2 text-ink border-transparent hover:bg-border/60'
                }`}
              >
                {getReasonLabel(lang, key)}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="attendance-note-input" className="block text-sm font-bold text-ink">
            {t(lang, 'optionalNote')}
          </label>
          <textarea
            id="attendance-note-input"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(lang, 'notePlaceholder')}
            className="input-base input-surface-2 resize-none"
          />
        </div>
      </form>
    </BottomSheet>
  );
};
