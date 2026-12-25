import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Trash2 } from 'lucide-react';
import { ClassRecord, Language, PermissionRecord, StudentRecord } from '../../types/models';
import { REASON_KEYS, getReasonLabel, t } from '../../i18n/translations';
import { formatDisplayDate, getLocalDateStr } from '../../utils/date';
import { BottomSheet } from '../ui/BottomSheet';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { triggerHaptic } from '../../utils/haptics';

interface PermissionSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  classes: ClassRecord[];
  students: StudentRecord[];
  permissions: PermissionRecord[];
  initialClassId: string | null;
  initialStudentId?: string | null;
  initialDate?: string;
  onSavePermission: (data: {
    classId: string;
    studentId: string;
    startDate: string;
    endDate: string;
    reason: string;
    note: string;
  }) => void;
  onDeletePermission: (id: string) => void;
}

export const PermissionSheet: React.FC<PermissionSheetProps> = ({
  open,
  onClose,
  lang,
  classes,
  students,
  permissions,
  initialClassId,
  initialStudentId,
  initialDate,
  onSavePermission,
  onDeletePermission,
}) => {
  const defaultDate = initialDate || getLocalDateStr();
  const [classId, setClassId] = useState<string>(initialClassId || classes[0]?.id || '');
  const [studentId, setStudentId] = useState<string>(initialStudentId || '');
  const [startDate, setStartDate] = useState<string>(defaultDate);
  const [endDate, setEndDate] = useState<string>(defaultDate);
  const [reason, setReason] = useState<string>('family');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [confirmDeletePerm, setConfirmDeletePerm] = useState<PermissionRecord | null>(null);

  const classActiveStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === classId && !s.archived)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [students, classId],
  );

  useEffect(() => {
    if (!open) return;
    const nextClass = initialClassId || classes[0]?.id || '';
    setClassId(nextClass);
    const activeInClass = students
      .filter((s) => s.classId === nextClass && !s.archived)
      .sort((a, b) => a.name.localeCompare(b.name));
    setStudentId(
      initialStudentId && activeInClass.some((s) => s.id === initialStudentId)
        ? initialStudentId
        : activeInClass[0]?.id || '',
    );
    const d = initialDate || getLocalDateStr();
    setStartDate(d);
    setEndDate(d);
    setReason('family');
    setNote('');
    setError('');
  }, [open, initialClassId, initialStudentId, initialDate, classes, students]);

  useEffect(() => {
    if (!open) return;
    if (!classActiveStudents.some((s) => s.id === studentId)) {
      setStudentId(classActiveStudents[0]?.id || '');
    }
  }, [classActiveStudents, studentId, open]);

  const classPermissions = useMemo(
    () =>
      permissions
        .filter((p) => p.classId === classId)
        .sort((a, b) => (a.startDate > b.startDate ? -1 : 1)),
    [permissions, classId],
  );

  const studentLookup = useMemo(() => {
    const map = new Map<string, StudentRecord>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !studentId) return;
    if (endDate < startDate) {
      setError(t(lang, 'permissionDateError'));
      return;
    }
    triggerHaptic(12);
    onSavePermission({
      classId,
      studentId,
      startDate,
      endDate,
      reason,
      note: note.trim().slice(0, 500),
    });
    onClose();
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={t(lang, 'preLogTitle')}
        subtitle={t(lang, 'preLogSubtitle')}
        closeLabel={t(lang, 'close')}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn-base btn-secondary min-h-[48px] w-full"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              form="prelog-permission-form"
              disabled={!classId || !studentId}
              className="btn-base btn-sticker min-h-[48px] w-full bg-[var(--rc-leave)] text-[#11131A] font-extrabold"
            >
              {t(lang, 'savePermission')}
            </button>
          </div>
        }
      >
        <form id="prelog-permission-form" onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-[16px] bg-[var(--rc-absent-soft)] text-[var(--rc-absent-ink)] font-semibold text-sm leading-relaxed"
            >
              {error}
            </div>
          )}

          {/* Class selector */}
          <div className="space-y-1.5">
            <label htmlFor="perm-class" className="block text-sm font-bold text-ink">
              {t(lang, 'selectClass')}
            </label>
            <select
              id="perm-class"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="input-base input-surface-2"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Student selector */}
          <div className="space-y-1.5">
            <label htmlFor="perm-student" className="block text-sm font-bold text-ink">
              {t(lang, 'selectStudent')}
            </label>
            <select
              id="perm-student"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="input-base input-surface-2"
            >
              {classActiveStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date range */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="perm-start" className="block text-sm font-bold text-ink">
                {t(lang, 'startDate')}
              </label>
              <input
                id="perm-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate < val) setEndDate(val);
                  setError('');
                }}
                className="input-base input-surface-2 tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="perm-end" className="block text-sm font-bold text-ink">
                {t(lang, 'endDate')}
              </label>
              <input
                id="perm-end"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setError('');
                }}
                className="input-base input-surface-2 tabular-nums"
              />
            </div>
          </div>

          {/* Reason selector buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {REASON_KEYS.map((key) => {
              const active = reason === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReason(key)}
                  aria-pressed={active}
                  className={`min-h-[48px] px-3 py-1.5 rounded-[var(--rc-radius-lg)] text-sm font-bold leading-snug transition-colors active:scale-95 border-2 ${
                    active
                      ? 'bg-[var(--rc-leave)] text-[#11131A] border-[var(--rc-outline)]'
                      : 'soft-surface-2 text-ink border-transparent hover:bg-border/60'
                  }`}
                >
                  {getReasonLabel(lang, key)}
                </button>
              );
            })}
          </div>

          {/* Note */}
          <div className="space-y-1.5">
            <label htmlFor="perm-note" className="block text-sm font-bold text-ink">
              {t(lang, 'optionalNote')}
            </label>
            <input
              id="perm-note"
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t(lang, 'notePlaceholder')}
              className="input-base input-surface-2"
            />
          </div>

          {/* Existing pre-logged permissions list */}
          <div className="pt-4 border-t border-border space-y-2.5">
            <h3 className="font-display text-sm font-bold text-ink flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[var(--rc-leave-ink)]" aria-hidden="true" />
              <span>{t(lang, 'upcomingPermissions')}</span>
            </h3>
            {classPermissions.length === 0 ? (
              <p className="text-xs text-muted leading-relaxed">{t(lang, 'noUpcomingPermissions')}</p>
            ) : (
              <div className="divide-y divide-border">
                {classPermissions.map((p) => {
                  const stu = studentLookup.get(p.studentId);
                  const dateText =
                    p.startDate === p.endDate
                      ? formatDisplayDate(p.startDate, lang, 'short')
                      : `${formatDisplayDate(p.startDate, lang, 'short')} → ${formatDisplayDate(p.endDate, lang, 'short')}`;
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink truncate leading-snug">
                          {stu?.name || '—'}
                        </p>
                        <p className="text-xs text-muted tabular-nums leading-relaxed">
                          {dateText} · {getReasonLabel(lang, p.reason)}
                          {p.note ? ` · ${p.note}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePerm(p)}
                        aria-label={t(lang, 'delete')}
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-muted hover:text-[var(--rc-absent-ink)] hover:bg-[var(--rc-absent-soft)] transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(confirmDeletePerm)}
        onClose={() => setConfirmDeletePerm(null)}
        onConfirm={() => {
          if (confirmDeletePerm) onDeletePermission(confirmDeletePerm.id);
        }}
        title={t(lang, 'removePermissionConfirmTitle')}
        description={t(lang, 'removePermissionConfirmDesc')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        closeLabel={t(lang, 'close')}
      />
    </>
  );
};
