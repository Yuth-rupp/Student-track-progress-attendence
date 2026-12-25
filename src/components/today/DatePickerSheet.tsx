import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';
import {
  formatMonthLabel,
  getDayOfWeek,
  getMonthDates,
  getWeekdayShortHeaders,
  KH_MONTHS,
  shiftMonth,
} from '../../utils/date';
import { BottomSheet } from '../ui/BottomSheet';

interface DatePickerSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  selectedDate: string;
  todayStr: string;
  recordedDates: Set<string>;
  lockedMonths: Set<string>;
  onSelectDate: (date: string) => void;
}

export const DatePickerSheet: React.FC<DatePickerSheetProps> = ({
  open,
  onClose,
  lang,
  selectedDate,
  todayStr,
  recordedDates,
  lockedMonths,
  onSelectDate,
}) => {
  const [viewMonth, setViewMonth] = useState(() => selectedDate.slice(0, 7));

  useEffect(() => {
    if (open) {
      setViewMonth(selectedDate.slice(0, 7));
    }
  }, [open, selectedDate]);

  const [yearNum, monthNum] = useMemo(() => {
    const [y, m] = viewMonth.split('-').map(Number);
    return [y || new Date().getFullYear(), m || 1];
  }, [viewMonth]);

  const isViewMonthLocked = lockedMonths.has(viewMonth);
  const weekdayHeaders = getWeekdayShortHeaders(lang);

  const monthDates = useMemo(() => getMonthDates(viewMonth), [viewMonth]);
  const leadingBlanks = useMemo(() => getDayOfWeek(`${viewMonth}-01`), [viewMonth]);

  const monthOnlyLabel = useMemo(() => {
    if (lang === 'km') return KH_MONTHS[monthNum - 1] || viewMonth;
    const full = formatMonthLabel(viewMonth, 'en');
    return full.replace(/\s+\d{4}$/, '');
  }, [lang, monthNum, viewMonth]);

  const handlePick = (dateStr: string) => {
    onSelectDate(dateStr);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t(lang, 'pickDate')}
      closeLabel={t(lang, 'close')}
      maxWidthClass="sm:max-w-md"
      footer={
        <button
          type="button"
          onClick={() => handlePick(todayStr)}
          className="btn-base btn-primary w-full min-h-[48px] text-sm font-extrabold"
        >
          <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'backToToday')}</span>
        </button>
      }
    >
      <div className="space-y-3">
        {/* Year + Month controls */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMonth(shiftMonth(viewMonth, -12))}
              aria-label={t(lang, 'prevYear')}
              className="min-h-[48px] min-w-[48px] rounded-full soft-surface-2 border border-border flex items-center justify-center text-ink hover:bg-primary-soft transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-sm font-extrabold text-muted tabular-nums">
                {yearNum}
              </span>
              {isViewMonthLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--rc-radius-sm)] bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] text-xs font-bold leading-snug">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'monthLockedShort')}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewMonth(shiftMonth(viewMonth, 12))}
              aria-label={t(lang, 'nextYear')}
              className="min-h-[48px] min-w-[48px] rounded-full soft-surface-2 border border-border flex items-center justify-center text-ink hover:bg-primary-soft transition-colors shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-full soft-surface-2 border border-border p-1">
            <button
              type="button"
              onClick={() => setViewMonth(shiftMonth(viewMonth, -1))}
              aria-label={t(lang, 'prevMonth')}
              className="min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-ink hover:bg-surface transition-colors shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center justify-center gap-1.5 min-w-0">
              <span className="font-display text-base font-extrabold text-ink truncate leading-snug">
                {monthOnlyLabel}
              </span>
              {isViewMonthLocked && (
                <Lock className="w-3.5 h-3.5 text-[var(--rc-late-ink)] shrink-0" aria-hidden="true" />
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewMonth(shiftMonth(viewMonth, 1))}
              aria-label={t(lang, 'nextMonth')}
              className="min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-ink hover:bg-surface transition-colors shrink-0"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Negative horizontal margin ensures >=48px tall cells cleanly across 360px screens */}
        <div className="-mx-2 space-y-1">
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {weekdayHeaders.map((label, idx) => (
              <div key={idx} className="text-xs font-extrabold text-muted py-1 leading-snug">
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: leadingBlanks }).map((_, idx) => (
              <div key={`blank-${idx}`} className="min-h-[48px]" aria-hidden="true" />
            ))}

            {monthDates.map((dateStr) => {
              const dayNum = Number(dateStr.slice(8, 10));
              const isSelected = dateStr === selectedDate;
              const isTodayCell = dateStr === todayStr;
              const isFutureCell = dateStr > todayStr;
              const hasRecords = recordedDates.has(dateStr);

              let cellClass =
                'text-ink hover:bg-surface-2 border-2 border-transparent font-bold';
              if (isSelected) {
                cellClass =
                  'bg-primary text-primary-ink border-2 border-[var(--rc-outline)] font-extrabold';
                if (isTodayCell) {
                  cellClass += ' ring-2 ring-primary/40 ring-offset-1 ring-offset-surface';
                }
              } else if (isTodayCell) {
                cellClass =
                  'bg-primary-soft text-primary border-2 border-primary font-extrabold';
              } else if (isViewMonthLocked) {
                cellClass =
                  'bg-[var(--rc-late-soft)]/50 text-ink hover:bg-[var(--rc-late-soft)] border-2 border-transparent font-bold';
              } else if (isFutureCell) {
                cellClass =
                  'text-muted hover:bg-surface-2 border-2 border-transparent font-semibold';
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => handlePick(dateStr)}
                  aria-label={dateStr}
                  aria-pressed={isSelected}
                  className={`min-h-[48px] w-full rounded-[var(--rc-radius-md)] flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-[0.94] tabular-nums ${cellClass}`}
                >
                  <span className="text-sm leading-none">{dayNum}</span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      hasRecords
                        ? isSelected
                          ? 'bg-primary-ink'
                          : 'bg-primary'
                        : 'bg-transparent'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean legend */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pt-2 border-t border-border text-xs font-semibold text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[4px] bg-primary-soft border-2 border-primary" aria-hidden="true" />
            {t(lang, 'calendarLegendToday')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[4px] bg-primary border-2 border-[var(--rc-outline)]" aria-hidden="true" />
            {t(lang, 'calendarLegendSelected')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
            {t(lang, 'calendarLegendHasData')}
          </span>
          <span className="inline-flex items-center gap-1">
            <Lock className="w-3 h-3 text-[var(--rc-late-ink)]" aria-hidden="true" />
            {t(lang, 'calendarLegendClosed')}
          </span>
        </div>
      </div>
    </BottomSheet>
  );
};
