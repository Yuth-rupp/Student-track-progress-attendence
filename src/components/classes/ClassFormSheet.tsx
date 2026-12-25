import React, { useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { CLASS_COLORS, ClassRecord, Language } from '../../types/models';
import { getDayShortLabel, t } from '../../i18n/translations';
import { BottomSheet } from '../ui/BottomSheet';
import { getContrastInk } from '../../utils/color';

interface ClassFormSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  editingClass: ClassRecord | null;
  onSave: (data: {
    id?: string;
    name: string;
    color: string;
    meetingDays: number[];
    startTime: string;
    endTime: string;
  }) => void;
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun

export const ClassFormSheet: React.FC<ClassFormSheetProps> = ({
  open,
  onClose,
  lang,
  editingClass,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CLASS_COLORS[0]);
  const [meetingDays, setMeetingDays] = useState<number[]>([1, 3, 5]);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingClass) {
      setName(editingClass.name);
      setColor(editingClass.color);
      setMeetingDays(editingClass.meetingDays);
      setStartTime(editingClass.startTime);
      setEndTime(editingClass.endTime);
    } else {
      setName('');
      setColor(CLASS_COLORS[0]);
      setMeetingDays([1, 3, 5]);
      setStartTime('08:00');
      setEndTime('09:30');
    }
    setError('');
  }, [open, editingClass]);

  const toggleDay = (d: number) => {
    setMeetingDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim().slice(0, 120);
    if (!trimmed) {
      setError(t(lang, 'classNameRequired'));
      return;
    }
    if (meetingDays.length === 0) {
      setError(t(lang, 'meetingDayRequired'));
      return;
    }
    if (endTime <= startTime) {
      setError(t(lang, 'timeError'));
      return;
    }
    onSave({
      id: editingClass?.id,
      name: trimmed,
      color,
      meetingDays: [...meetingDays].sort((a, b) => a - b),
      startTime,
      endTime,
    });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingClass ? t(lang, 'editClass') : t(lang, 'addClass')}
      closeLabel={t(lang, 'close')}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-secondary min-h-[48px] px-4"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="submit"
            form="class-form"
            className="btn-base btn-primary min-h-[48px] px-4"
          >
            {t(lang, 'save')}
          </button>
        </div>
      }
    >
      <form id="class-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 px-4 py-3 rounded-[var(--rc-radius-lg)] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/35 text-[var(--rc-absent-ink)] font-semibold text-sm leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="class-name-input" className="block text-sm font-bold text-ink">
            {t(lang, 'className')}
          </label>
          <input
            id="class-name-input"
            type="text"
            maxLength={120}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            placeholder={t(lang, 'classNamePlaceholder')}
            className="input-base input-surface-2"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-bold text-ink">{t(lang, 'classColor')}</span>
          <div className="flex flex-wrap gap-2.5">
            {CLASS_COLORS.map((hex) => {
              const selected = color === hex;
              const checkColor = getContrastInk(hex);
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={hex}
                  aria-pressed={selected}
                  className={`w-12 h-12 rounded-[var(--rc-radius-md)] flex items-center justify-center transition-transform active:scale-95 ${
                    selected
                      ? 'ring-2 ring-offset-2 ring-[var(--rc-outline)] ring-offset-surface scale-105'
                      : ''
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {selected && (
                    <Check
                      className="w-5 h-5 stroke-[2.5]"
                      style={{ color: checkColor }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-bold text-ink">{t(lang, 'meetingDays')}</span>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_ORDER.map((dayIdx) => {
              const active = meetingDays.includes(dayIdx);
              return (
                <button
                  key={dayIdx}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(dayIdx)}
                  className={`min-h-[48px] rounded-[var(--rc-radius-md)] text-xs font-bold transition-colors active:scale-95 ${
                    active
                      ? 'bg-primary text-primary-ink border border-[var(--rc-outline)]/30'
                      : 'bg-surface-2 border border-border text-ink hover:bg-primary-soft'
                  }`}
                >
                  {getDayShortLabel(lang, dayIdx)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="class-start-time" className="block text-sm font-bold text-ink">
              {t(lang, 'startTime')}
            </label>
            <input
              id="class-start-time"
              type="time"
              value={startTime}
              onChange={(e) => {
                setStartTime(e.target.value);
                setError('');
              }}
              className="input-base input-surface-2 px-3 tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="class-end-time" className="block text-sm font-bold text-ink">
              {t(lang, 'endTime')}
            </label>
            <input
              id="class-end-time"
              type="time"
              value={endTime}
              onChange={(e) => {
                setEndTime(e.target.value);
                setError('');
              }}
              className="input-base input-surface-2 px-3 tabular-nums"
            />
          </div>
        </div>
      </form>
    </BottomSheet>
  );
};
