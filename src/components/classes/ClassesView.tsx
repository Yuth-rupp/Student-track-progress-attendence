import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Lock,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  AttendanceRecord,
  ClassRecord,
  Language,
  MonthLockRecord,
  PermissionRecord,
  SessionRecord,
  StudentRecord,
} from '../../types/models';
import { getDayShortLabel, t } from '../../i18n/translations';
import { formatMonthLabel, formatTimeRange, getLocalDateStr } from '../../utils/date';
import {
  getInitials,
  getLockedMonthsForClass,
  getLockedMonthsForStudent,
} from '../../utils/attendance';
import { getContrastInk } from '../../utils/color';
import { BottomSheet } from '../ui/BottomSheet';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PrivacyBlur } from '../ui/PrivacyBlur';
import { StudentAvatar } from '../ui/StudentAvatar';
import { PermissionSheet } from '../today/PermissionSheet';
import { ClassFormSheet } from './ClassFormSheet';
import { StudentFormSheet } from './StudentFormSheet';
import { BulkImportSheet } from './BulkImportSheet';

interface ClassesViewProps {
  lang: Language;
  classes: ClassRecord[];
  students: StudentRecord[];
  sessions: SessionRecord[];
  attendance: AttendanceRecord[];
  permissions: PermissionRecord[];
  monthLocks: MonthLockRecord[];
  privacyBlur: boolean;
  initialOpenNewClass?: boolean;
  initialClassId?: string | null;
  onConsumeInitialTriggers: () => void;
  onSaveClass: (data: {
    id?: string;
    name: string;
    color: string;
    meetingDays: number[];
    startTime: string;
    endTime: string;
  }) => void;
  onToggleArchiveClass: (cls: ClassRecord) => void;
  onDeleteClass: (classId: string) => void;
  onSaveStudent: (
    classId: string,
    data: { id?: string; name: string; nickname: string; studentCode: string; contact: string },
  ) => void;
  onBulkImportStudents: (classId: string, names: string[]) => void;
  onToggleArchiveStudent: (student: StudentRecord) => void;
  onDeleteStudent: (studentId: string) => void;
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

export const ClassesView: React.FC<ClassesViewProps> = ({
  lang,
  classes,
  students,
  sessions,
  attendance,
  permissions,
  monthLocks,
  privacyBlur,
  initialOpenNewClass,
  initialClassId,
  onConsumeInitialTriggers,
  onSaveClass,
  onToggleArchiveClass,
  onDeleteClass,
  onSaveStudent,
  onBulkImportStudents,
  onToggleArchiveStudent,
  onDeleteStudent,
  onSavePermission,
  onDeletePermission,
}) => {
  const [activeClassId, setActiveClassId] = useState<string | null>(initialClassId || null);
  const [classListTab, setClassListTab] = useState<'active' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [rosterTab, setRosterTab] = useState<'active' | 'archived'>('active');

  const [classFormOpen, setClassFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRecord | null>(null);
  const [confirmDeleteClass, setConfirmDeleteClass] = useState<ClassRecord | null>(null);
  const [confirmArchiveClass, setConfirmArchiveClass] = useState<ClassRecord | null>(null);

  const [studentFormOpen, setStudentFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState<StudentRecord | null>(null);
  const [confirmArchiveStudent, setConfirmArchiveStudent] = useState<StudentRecord | null>(null);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [permStudent, setPermStudent] = useState<StudentRecord | null>(null);

  // Target class when quick-adding/importing directly from class cards
  const [quickTargetClassId, setQuickTargetClassId] = useState<string | null>(null);

  useEffect(() => {
    if (initialOpenNewClass) {
      setEditingClass(null);
      setClassFormOpen(true);
      onConsumeInitialTriggers();
    } else if (initialClassId) {
      setActiveClassId(initialClassId);
      onConsumeInitialTriggers();
    }
  }, [initialOpenNewClass, initialClassId, onConsumeInitialTriggers]);

  const selectedClass = useMemo(
    () => (activeClassId ? classes.find((c) => c.id === activeClassId) || null : null),
    [activeClassId, classes],
  );

  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    return students.filter((s) => s.classId === selectedClass.id);
  }, [selectedClass, students]);

  const quickTargetStudents = useMemo(() => {
    if (!quickTargetClassId) return [];
    return students.filter((s) => s.classId === quickTargetClassId);
  }, [quickTargetClassId, students]);

  const activeCount = classStudents.filter((s) => !s.archived).length;
  const archivedCount = classStudents.filter((s) => s.archived).length;

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classStudents
      .filter((s) => (rosterTab === 'active' ? !s.archived : s.archived))
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nickname.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.contact.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classStudents, rosterTab, searchQuery]);

  const deleteClassLockedMonths = useMemo(() => {
    if (!confirmDeleteClass) return [];
    return getLockedMonthsForClass(confirmDeleteClass.id, attendance, sessions, monthLocks);
  }, [confirmDeleteClass, attendance, sessions, monthLocks]);

  const deleteStudentLockedMonths = useMemo(() => {
    if (!confirmDeleteStudent) return [];
    return getLockedMonthsForStudent(confirmDeleteStudent.id, attendance, monthLocks);
  }, [confirmDeleteStudent, attendance, monthLocks]);

  // Class Roster Detail View
  if (selectedClass) {
    const dayLabels = selectedClass.meetingDays.map((d) => getDayShortLabel(lang, d)).join(', ');
    const badgeColor = selectedClass.archived ? '#6B6880' : selectedClass.color;
    const lockedClassMonthLabels = deleteClassLockedMonths
      .map((m) => formatMonthLabel(m, lang))
      .join(', ');
    const lockedStudentMonthLabels = deleteStudentLockedMonths
      .map((m) => formatMonthLabel(m, lang))
      .join(', ');

    return (
      <div className="space-y-4 animate-fade-up">
        {/* Back Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveClassId(null);
              setSearchQuery('');
              setRosterTab('active');
            }}
            className="btn-base btn-ghost min-h-[48px] px-3 -ml-2 text-ink"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t(lang, 'classesTitle')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingClass(selectedClass);
                setClassFormOpen(true);
              }}
              className="btn-base btn-secondary min-h-[48px] px-3.5 text-xs"
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'edit')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedClass.archived) {
                  onToggleArchiveClass(selectedClass);
                } else {
                  setConfirmArchiveClass(selectedClass);
                }
              }}
              className="btn-base min-h-[48px] px-3.5 bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] border border-[var(--rc-late)]/35 text-xs"
            >
              {selectedClass.archived ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'unarchiveClass')}</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'archiveClass')}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteClass(selectedClass)}
              aria-label={t(lang, 'deleteClass')}
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full bg-[var(--rc-absent-soft)] text-[var(--rc-absent-ink)] hover:opacity-90 transition-opacity"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Class Summary Header Card */}
        <div className="soft-card overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: badgeColor }} aria-hidden="true" />
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-[var(--rc-radius-lg)] flex items-center justify-center font-display font-extrabold text-lg shrink-0"
                style={{ backgroundColor: badgeColor, color: getContrastInk(badgeColor) }}
              >
                {getInitials(selectedClass.name)}
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-extrabold text-ink leading-snug break-words">
                  {selectedClass.name}
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-muted leading-relaxed tabular-nums">
                  {dayLabels} · {formatTimeRange(selectedClass.startTime, selectedClass.endTime, lang)}
                  {selectedClass.archived ? ` · ${t(lang, 'tabArchived')}` : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setQuickTargetClassId(null);
                  setBulkOpen(true);
                }}
                aria-label={t(lang, 'bulkImport')}
                className="btn-base btn-secondary min-h-[48px] px-3 sm:px-4 gap-1.5 text-xs sm:text-sm whitespace-nowrap"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'bulkImportShort')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickTargetClassId(null);
                  setEditingStudent(null);
                  setStudentFormOpen(true);
                }}
                className="btn-base btn-primary min-h-[48px] px-3 sm:px-4 gap-1.5 text-xs sm:text-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'addStudent')}</span>
              </button>
            </div>
          </div>
        </div>

        {!selectedClass.archived && (
          <p className="text-xs text-muted px-1 leading-relaxed">{t(lang, 'endClassHint')}</p>
        )}

        {/* Search + Active/Archived Tabs */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'searchStudents')}
              className="input-base pl-11"
            />
          </div>

          <div className="segmented-control grid-cols-2 shrink-0">
            <button
              type="button"
              onClick={() => setRosterTab('active')}
              aria-pressed={rosterTab === 'active'}
              className={`segmented-tab whitespace-nowrap tabular-nums ${
                rosterTab === 'active' ? 'segmented-tab-active' : ''
              }`}
            >
              {t(lang, 'tabActive')} ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setRosterTab('archived')}
              aria-pressed={rosterTab === 'archived'}
              className={`segmented-tab whitespace-nowrap tabular-nums ${
                rosterTab === 'archived' ? 'segmented-tab-active' : ''
              }`}
            >
              {t(lang, 'tabArchived')} ({archivedCount})
            </button>
          </div>
        </div>

        {/* Student List / Clear Empty State */}
        {filteredStudents.length === 0 ? (
          <div className="soft-card p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-primary-soft text-primary flex items-center justify-center mx-auto">
              {searchQuery.trim() ? (
                <Search className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Users className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <p className="font-display text-lg font-extrabold text-ink leading-snug">
                {searchQuery.trim()
                  ? t(lang, 'noSearchResults', { query: searchQuery.trim() })
                  : rosterTab === 'active'
                    ? t(lang, 'noActiveStudents')
                    : t(lang, 'noArchivedStudents')}
              </p>
              {!searchQuery.trim() && rosterTab === 'active' && (
                <p className="text-[15px] text-muted leading-relaxed max-w-sm mx-auto">
                  {t(lang, 'emptyClassPrompt')}
                </p>
              )}
            </div>
            {!searchQuery.trim() && rosterTab === 'active' && (
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setQuickTargetClassId(null);
                    setEditingStudent(null);
                    setStudentFormOpen(true);
                  }}
                  className="btn-base btn-primary min-h-[48px] px-5"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'addStudent')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickTargetClassId(null);
                    setBulkOpen(true);
                  }}
                  className="btn-base btn-secondary min-h-[48px] px-5"
                >
                  <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'bulkImport')}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredStudents.map((student) => (
              <div key={student.id} className="soft-card p-4 flex flex-col gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <StudentAvatar
                    name={student.nickname || student.name}
                    archived={student.archived}
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-bold text-ink leading-snug break-words">
                      {student.name}
                    </h3>
                    {(student.nickname || student.studentCode) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted leading-relaxed">
                        {student.nickname && <span>{student.nickname}</span>}
                        {student.nickname && student.studentCode && (
                          <span aria-hidden="true">·</span>
                        )}
                        {student.studentCode && (
                          <span className="tabular-nums">{student.studentCode}</span>
                        )}
                      </div>
                    )}
                    {student.contact && (
                      <div className="mt-1">
                        <PrivacyBlur enabled={privacyBlur} lang={lang}>
                          <p className="inline-flex items-center gap-1.5 text-xs text-ink tabular-nums font-medium">
                            <Phone className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                            <span>{student.contact}</span>
                          </p>
                        </PrivacyBlur>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTargetClassId(null);
                      setEditingStudent(student);
                      setStudentFormOpen(true);
                    }}
                    className="btn-base btn-secondary min-h-[48px] px-3 text-xs"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'edit')}</span>
                  </button>

                  {!student.archived && (
                    <button
                      type="button"
                      onClick={() => setPermStudent(student)}
                      className="btn-base min-h-[48px] px-3 bg-[var(--rc-leave-soft)] text-[var(--rc-leave-ink)] border border-[var(--rc-leave)]/35 text-xs"
                    >
                      <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'statusPermissionShort')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (student.archived) {
                        onToggleArchiveStudent(student);
                      } else {
                        setConfirmArchiveStudent(student);
                      }
                    }}
                    className="btn-base btn-secondary min-h-[48px] px-3 text-xs"
                  >
                    {student.archived ? (
                      <>
                        <ArchiveRestore className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{t(lang, 'unarchive')}</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{t(lang, 'archive')}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteStudent(student)}
                    aria-label={t(lang, 'deleteStudent')}
                    className="ml-auto min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-muted hover:text-[var(--rc-absent-ink)] hover:bg-[var(--rc-absent-soft)] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <ClassFormSheet
          open={classFormOpen}
          onClose={() => setClassFormOpen(false)}
          lang={lang}
          editingClass={editingClass}
          onSave={onSaveClass}
        />

        <StudentFormSheet
          open={studentFormOpen}
          onClose={() => setStudentFormOpen(false)}
          lang={lang}
          editingStudent={editingStudent}
          onSave={(data) => onSaveStudent(selectedClass.id, data)}
        />

        <BulkImportSheet
          open={bulkOpen}
          onClose={() => setBulkOpen(false)}
          lang={lang}
          existingStudents={classStudents}
          onImport={(names) => onBulkImportStudents(selectedClass.id, names)}
        />

        <PermissionSheet
          open={Boolean(permStudent)}
          onClose={() => setPermStudent(null)}
          lang={lang}
          classes={classes}
          students={students}
          permissions={permissions}
          initialClassId={selectedClass.id}
          initialStudentId={permStudent?.id || null}
          initialDate={getLocalDateStr()}
          onSavePermission={onSavePermission}
          onDeletePermission={onDeletePermission}
        />

        <ConfirmSheet
          open={Boolean(confirmArchiveClass)}
          onClose={() => setConfirmArchiveClass(null)}
          onConfirm={() => {
            if (confirmArchiveClass) onToggleArchiveClass(confirmArchiveClass);
          }}
          title={t(lang, 'archiveClassConfirmTitle', { name: confirmArchiveClass?.name || '' })}
          description={t(lang, 'archiveClassConfirmDesc')}
          confirmLabel={t(lang, 'archive')}
          cancelLabel={t(lang, 'cancel')}
          closeLabel={t(lang, 'close')}
          destructive={false}
        />

        <ConfirmSheet
          open={Boolean(confirmDeleteClass) && deleteClassLockedMonths.length === 0}
          onClose={() => setConfirmDeleteClass(null)}
          onConfirm={() => {
            if (confirmDeleteClass) {
              onDeleteClass(confirmDeleteClass.id);
              setActiveClassId(null);
            }
          }}
          title={t(lang, 'deleteClassConfirmTitle', { name: confirmDeleteClass?.name || '' })}
          description={t(lang, 'deleteClassConfirmDesc', { count: classStudents.length })}
          confirmLabel={t(lang, 'delete')}
          cancelLabel={t(lang, 'cancel')}
          closeLabel={t(lang, 'close')}
        />

        <BottomSheet
          open={Boolean(confirmDeleteClass) && deleteClassLockedMonths.length > 0}
          onClose={() => setConfirmDeleteClass(null)}
          title={t(lang, 'lockedDeleteClassTitle')}
          maxWidthClass="sm:max-w-md"
          closeLabel={t(lang, 'close')}
          footer={
            confirmDeleteClass && !confirmDeleteClass.archived ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteClass(null)}
                  className="btn-base btn-secondary min-h-[48px] w-full"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const clsToArchive = confirmDeleteClass;
                    setConfirmDeleteClass(null);
                    onToggleArchiveClass(clsToArchive);
                  }}
                  className="btn-base btn-primary min-h-[48px] w-full font-extrabold"
                >
                  <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'archiveInstead')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteClass(null)}
                className="btn-base btn-secondary min-h-[48px] w-full"
              >
                {t(lang, 'close')}
              </button>
            )
          }
        >
          <div className="flex items-start gap-3.5 py-1">
            <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-[15px] text-muted leading-relaxed pt-0.5">
              {t(
                lang,
                confirmDeleteClass?.archived
                  ? 'lockedDeleteClassArchivedDesc'
                  : 'lockedDeleteClassDesc',
                {
                  name: confirmDeleteClass?.name || '',
                  months: lockedClassMonthLabels,
                },
              )}
            </p>
          </div>
        </BottomSheet>

        <ConfirmSheet
          open={Boolean(confirmArchiveStudent)}
          onClose={() => setConfirmArchiveStudent(null)}
          onConfirm={() => {
            if (confirmArchiveStudent) onToggleArchiveStudent(confirmArchiveStudent);
          }}
          title={t(lang, 'archiveStudentConfirmTitle', {
            name: confirmArchiveStudent?.name || '',
          })}
          description={t(lang, 'archiveStudentConfirmDesc')}
          confirmLabel={t(lang, 'archive')}
          cancelLabel={t(lang, 'cancel')}
          closeLabel={t(lang, 'close')}
          destructive={false}
        />

        <ConfirmSheet
          open={Boolean(confirmDeleteStudent) && deleteStudentLockedMonths.length === 0}
          onClose={() => setConfirmDeleteStudent(null)}
          onConfirm={() => {
            if (confirmDeleteStudent) onDeleteStudent(confirmDeleteStudent.id);
          }}
          title={t(lang, 'deleteStudentConfirmTitle', {
            name: confirmDeleteStudent?.name || '',
          })}
          description={t(lang, 'deleteStudentConfirmDesc')}
          confirmLabel={t(lang, 'delete')}
          cancelLabel={t(lang, 'cancel')}
          closeLabel={t(lang, 'close')}
        />

        <BottomSheet
          open={Boolean(confirmDeleteStudent) && deleteStudentLockedMonths.length > 0}
          onClose={() => setConfirmDeleteStudent(null)}
          title={t(lang, 'lockedDeleteStudentTitle')}
          maxWidthClass="sm:max-w-md"
          closeLabel={t(lang, 'close')}
          footer={
            confirmDeleteStudent && !confirmDeleteStudent.archived ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteStudent(null)}
                  className="btn-base btn-secondary min-h-[48px] w-full"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const studentToArchive = confirmDeleteStudent;
                    setConfirmDeleteStudent(null);
                    onToggleArchiveStudent(studentToArchive);
                  }}
                  className="btn-base btn-primary min-h-[48px] w-full font-extrabold"
                >
                  <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'archiveInstead')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteStudent(null)}
                className="btn-base btn-secondary min-h-[48px] w-full"
              >
                {t(lang, 'close')}
              </button>
            )
          }
        >
          <div className="flex items-start gap-3.5 py-1">
            <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-[15px] text-muted leading-relaxed pt-0.5">
              {t(
                lang,
                confirmDeleteStudent?.archived
                  ? 'lockedDeleteStudentArchivedDesc'
                  : 'lockedDeleteStudentDesc',
                {
                  name: confirmDeleteStudent?.name || '',
                  months: lockedStudentMonthLabels,
                },
              )}
            </p>
          </div>
        </BottomSheet>
      </div>
    );
  }

  const activeClasses = classes.filter((c) => !c.archived);
  const archivedClasses = classes.filter((c) => Boolean(c.archived));
  const displayedClasses = classListTab === 'active' ? activeClasses : archivedClasses;

  return (
    <div className="space-y-5 animate-fade-up">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink leading-snug">
            {t(lang, 'classesTitle')}
          </h1>
          <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'classesSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingClass(null);
            setClassFormOpen(true);
          }}
          className="btn-base btn-primary min-h-[48px] px-5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'addClass')}</span>
        </button>
      </header>

      {/* Active / Archived Class Term Tabs */}
      {classes.length > 0 && (
        <div className="segmented-control grid-cols-2 w-full max-w-xs">
          <button
            type="button"
            onClick={() => setClassListTab('active')}
            aria-pressed={classListTab === 'active'}
            className={`segmented-tab whitespace-nowrap tabular-nums ${
              classListTab === 'active' ? 'segmented-tab-active' : ''
            }`}
          >
            {t(lang, 'tabActiveClasses')} ({activeClasses.length})
          </button>
          <button
            type="button"
            onClick={() => setClassListTab('archived')}
            aria-pressed={classListTab === 'archived'}
            className={`segmented-tab whitespace-nowrap tabular-nums ${
              classListTab === 'archived' ? 'segmented-tab-active' : ''
            }`}
          >
            {t(lang, 'tabArchivedClasses')} ({archivedClasses.length})
          </button>
        </div>
      )}

      {displayedClasses.length === 0 ? (
        <div className="soft-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-primary-soft text-primary flex items-center justify-center mx-auto">
            {classListTab === 'archived' ? (
              <Archive className="w-6 h-6" aria-hidden="true" />
            ) : (
              <Users className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-xl font-extrabold text-ink leading-snug">
              {classListTab === 'archived'
                ? t(lang, 'noArchivedClasses')
                : t(lang, 'noClassesTodayTitle')}
            </h2>
            {classListTab === 'active' && (
              <p className="text-[15px] text-muted leading-relaxed max-w-sm mx-auto">
                {t(lang, 'noClassesDesc')}
              </p>
            )}
          </div>
          {classListTab === 'active' && (
            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setClassFormOpen(true);
              }}
              className="btn-base btn-primary min-h-[48px] px-5"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'addClass')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {displayedClasses.map((cls) => {
            const roster = students.filter((s) => s.classId === cls.id);
            const active = roster.filter((s) => !s.archived).length;
            const archived = roster.filter((s) => s.archived).length;
            const dayText = cls.meetingDays.map((d) => getDayShortLabel(lang, d)).join(', ');
            const isEmpty = active === 0 && !cls.archived;
            const badgeColor = cls.archived ? '#6B6880' : cls.color;

            return (
              <div
                key={cls.id}
                className="soft-card overflow-hidden flex flex-col justify-between hover:bg-surface-2/40 transition-colors"
              >
                <div className="h-1.5 w-full" style={{ backgroundColor: badgeColor }} aria-hidden="true" />
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setActiveClassId(cls.id)}
                    className="w-full flex items-start justify-between gap-3 text-left group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className="w-12 h-12 rounded-[var(--rc-radius-lg)] flex items-center justify-center font-display font-extrabold text-base shrink-0"
                        style={{ backgroundColor: badgeColor, color: getContrastInk(badgeColor) }}
                      >
                        {getInitials(cls.name)}
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <h2 className="font-display text-lg font-extrabold text-ink leading-snug break-words">
                          {cls.name}
                        </h2>
                        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted tabular-nums leading-snug">
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{dayText}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTimeRange(cls.startTime, cls.endTime, lang)}</span>
                        </p>
                        <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2.5 py-1 rounded-full bg-surface-2 border border-border text-xs font-bold text-ink tabular-nums leading-snug">
                          <Users className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'activeStudentsCount', { count: active })}</span>
                          {archived > 0 && (
                            <>
                              <span className="text-muted" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-muted font-semibold">
                                {t(lang, 'archivedStudentsCount', { count: archived })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      className="w-5 h-5 text-muted group-hover:text-primary transition-colors shrink-0 mt-1"
                      aria-hidden="true"
                    />
                  </button>

                  {!cls.archived ? (
                    <div className="pt-3 border-t border-border">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setQuickTargetClassId(cls.id);
                            setEditingStudent(null);
                            setStudentFormOpen(true);
                          }}
                          className={`btn-base min-h-[48px] px-2.5 sm:px-3 gap-1.5 text-xs whitespace-nowrap ${
                            isEmpty ? 'btn-primary font-extrabold' : 'btn-secondary'
                          }`}
                        >
                          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'addStudent')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickTargetClassId(cls.id);
                            setBulkOpen(true);
                          }}
                          aria-label={t(lang, 'bulkImport')}
                          className="btn-base btn-secondary min-h-[48px] px-2.5 sm:px-3 gap-1.5 text-xs whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'bulkImportShort')}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted font-medium">{t(lang, 'tabArchived')}</span>
                      <button
                        type="button"
                        onClick={() => setActiveClassId(cls.id)}
                        className="min-h-[48px] px-3 rounded-full font-bold text-primary hover:bg-primary-soft transition-colors"
                      >
                        {t(lang, 'openRoster')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ClassFormSheet
        open={classFormOpen}
        onClose={() => setClassFormOpen(false)}
        lang={lang}
        editingClass={editingClass}
        onSave={onSaveClass}
      />

      <StudentFormSheet
        open={studentFormOpen && Boolean(quickTargetClassId)}
        onClose={() => {
          setStudentFormOpen(false);
          setQuickTargetClassId(null);
        }}
        lang={lang}
        editingStudent={editingStudent}
        onSave={(data) => {
          if (quickTargetClassId) onSaveStudent(quickTargetClassId, data);
        }}
      />

      <BulkImportSheet
        open={bulkOpen && Boolean(quickTargetClassId)}
        onClose={() => {
          setBulkOpen(false);
          setQuickTargetClassId(null);
        }}
        lang={lang}
        existingStudents={quickTargetStudents}
        onImport={(names) => {
          if (quickTargetClassId) onBulkImportStudents(quickTargetClassId, names);
        }}
      />
    </div>
  );
};
