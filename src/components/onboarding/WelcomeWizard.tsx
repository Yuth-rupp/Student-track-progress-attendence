import React, { useState } from 'react';
import { AlertCircle, CalendarCheck2, ChevronRight, Sparkles } from 'lucide-react';
import { CLASS_COLORS, Language } from '../../types/models';
import { getDayShortLabel, t } from '../../i18n/translations';

interface WelcomeWizardProps {
  lang: Language;
  initialSchoolName: string;
  initialTeacherName: string;
  onComplete: (payload: {
    schoolName: string;
    teacherName: string;
    className: string;
    color: string;
    meetingDays: number[];
    startTime: string;
    endTime: string;
    studentNames: string[];
  }) => void;
  onLoadSampleData: (schoolName: string, teacherName: string) => void;
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MAX_BULK_IMPORT = 200;

export const WelcomeWizard: React.FC<WelcomeWizardProps> = ({
  lang,
  initialSchoolName,
  initialTeacherName,
  onComplete,
  onLoadSampleData,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [schoolName, setSchoolName] = useState(initialSchoolName);
  const [teacherName, setTeacherName] = useState(initialTeacherName);

  const [className, setClassName] = useState('');
  const [meetingDays, setMeetingDays] = useState<number[]>([1, 3, 5]);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [studentsText, setStudentsText] = useState('');
  const [error, setError] = useState('');

  const toggleDay = (d: number) => {
    setMeetingDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
    setError('');
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedClass = className.trim().slice(0, 120);
    if (!trimmedClass) {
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
    const studentNames = studentsText
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/\s+/g, ' ').slice(0, 160))
      .filter(Boolean)
      .slice(0, MAX_BULK_IMPORT);

    onComplete({
      schoolName: schoolName.trim().slice(0, 120),
      teacherName: teacherName.trim().slice(0, 120),
      className: trimmedClass,
      color: CLASS_COLORS[0],
      meetingDays: [...meetingDays].sort((a, b) => a - b),
      startTime,
      endTime,
      studentNames,
    });
  };

  return (
    <div className="max-w-lg mx-auto py-4 sm:py-8 space-y-5 animate-fade-up">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-[var(--rc-radius-md)] bg-primary border-2 border-[var(--rc-outline)] shadow-[2px_2px_0px_var(--rc-shadow-ink)] text-primary-ink flex items-center justify-center shrink-0">
          <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink leading-snug">
            {t(lang, 'wizardTitle')}
          </h1>
          <p className="text-xs font-bold text-primary leading-snug">
            {step === 1 ? t(lang, 'wizardStep1Label') : t(lang, 'wizardStep2Label')}
          </p>
        </div>
      </div>

      {/* Step Progress */}
      <div className="grid grid-cols-2 gap-2" aria-hidden="true">
        <div className="h-2 rounded-full bg-primary" />
        <div
          className={`h-2 rounded-full transition-colors duration-200 ${
            step === 2 ? 'bg-primary' : 'bg-surface-2 border border-border'
          }`}
        />
      </div>

      {step === 1 ? (
        <div className="soft-card p-5 space-y-4">
          <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'wizardStep1Desc')}</p>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="wiz-school" className="block text-sm font-bold text-ink">
                {t(lang, 'schoolName')}
              </label>
              <input
                id="wiz-school"
                type="text"
                maxLength={120}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder={t(lang, 'schoolNamePlaceholder')}
                className="input-base input-surface-2"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wiz-teacher" className="block text-sm font-bold text-ink">
                {t(lang, 'teacherName')}
              </label>
              <input
                id="wiz-teacher"
                type="text"
                maxLength={120}
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder={t(lang, 'teacherNamePlaceholder')}
                className="input-base input-surface-2"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="btn-base btn-primary w-full min-h-[50px] px-5 text-sm"
          >
            <span>{t(lang, 'next')}</span>
            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() =>
              onLoadSampleData(schoolName.trim().slice(0, 120), teacherName.trim().slice(0, 120))
            }
            className="btn-base btn-secondary w-full min-h-[48px] px-4 text-xs"
          >
            <Sparkles className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>{t(lang, 'wizardOrExplore')}</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleFinish} className="soft-card p-5 space-y-4">
          <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'wizardStep2Desc')}</p>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 px-4 py-3 rounded-[var(--rc-radius-lg)] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/35 text-[var(--rc-absent-ink)] font-semibold text-xs leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="wiz-class" className="block text-sm font-bold text-ink">
              {t(lang, 'className')}
            </label>
            <input
              id="wiz-class"
              type="text"
              maxLength={120}
              value={className}
              onChange={(e) => {
                setClassName(e.target.value);
                setError('');
              }}
              placeholder={t(lang, 'classNamePlaceholder')}
              className="input-base input-surface-2"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-bold text-ink">{t(lang, 'meetingDays')}</span>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_ORDER.map((d) => {
                const active = meetingDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDay(d)}
                    className={`min-h-[48px] rounded-[var(--rc-radius-md)] text-xs font-bold transition-colors active:scale-95 ${
                      active
                        ? 'bg-primary text-primary-ink border border-[var(--rc-outline)]/30'
                        : 'bg-surface-2 border border-border text-ink hover:bg-primary-soft'
                    }`}
                  >
                    {getDayShortLabel(lang, d)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="wiz-start" className="block text-sm font-bold text-ink">
                {t(lang, 'startTime')}
              </label>
              <input
                id="wiz-start"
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
              <label htmlFor="wiz-end" className="block text-sm font-bold text-ink">
                {t(lang, 'endTime')}
              </label>
              <input
                id="wiz-end"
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

          <div className="space-y-1.5">
            <label htmlFor="wiz-students" className="block text-sm font-bold text-ink">
              {t(lang, 'wizardPasteStudents')}
            </label>
            <textarea
              id="wiz-students"
              rows={4}
              value={studentsText}
              onChange={(e) => setStudentsText(e.target.value)}
              placeholder={t(lang, 'bulkImportPlaceholder')}
              className="input-base input-surface-2 resize-y"
            />
            <p className="text-xs text-muted leading-relaxed">{t(lang, 'wizardPasteHint')}</p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn-base btn-secondary min-h-[48px]"
            >
              {t(lang, 'back')}
            </button>
            <button type="submit" className="btn-base btn-primary col-span-2 min-h-[48px] px-4">
              {t(lang, 'wizardFinish')}
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onLoadSampleData(schoolName.trim().slice(0, 120), teacherName.trim().slice(0, 120))
            }
            className="btn-base btn-ghost w-full min-h-[48px] text-primary text-xs"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t(lang, 'wizardOrExplore')}</span>
          </button>
        </form>
      )}
    </div>
  );
};
