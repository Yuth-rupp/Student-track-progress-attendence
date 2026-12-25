import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Lock,
  Printer,
  Share2,
  Unlock,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  ClassRecord,
  Language,
  MonthLockRecord,
  SessionRecord,
  StudentRecord,
} from '../../types/models';
import { t } from '../../i18n/translations';
import {
  calculateAttendancePct,
  formatAttendancePct,
  isNeedsAttention,
} from '../../utils/attendance';
import {
  formatDisplayDate,
  formatMonthLabel,
  getLocalDateStr,
  getLocalMonthStr,
  shiftMonth,
} from '../../utils/date';
import {
  buildCsvContent,
  copyToClipboard,
  splitTelegramMessage,
  triggerFileDownload,
} from '../../utils/export';
import type { FormalReportRow } from '../../utils/excelReport';
import type { PdfShareOutcome } from '../../utils/pdfReport';
import { SegmentedProgressBar } from '../today/SegmentedProgressBar';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PrivacyBlur } from '../ui/PrivacyBlur';
import { STATUS_ORDER, STATUS_STYLES } from '../ui/StatusMeta';
import { StudentAvatar } from '../ui/StudentAvatar';
import { FormalReportDocument } from './FormalReportDocument';

interface ReportsViewProps {
  lang: Language;
  settings: AppSettings;
  classes: ClassRecord[];
  students: StudentRecord[];
  sessions: SessionRecord[];
  attendance: AttendanceRecord[];
  monthLocks: MonthLockRecord[];
  privacyBlur: boolean;
  onToggleMonthLock: (month: string, currentlyLocked: boolean) => void;
  onNotify: (msg: string) => void;
  onGoToToday?: () => void;
  onGoToClasses?: () => void;
}

function getStatusLevel(
  pct: number | null,
  atRisk: boolean,
): FormalReportRow['statusLevel'] {
  if (pct === null) return 'none';
  if (atRisk || pct < 75) return 'followup';
  if (pct < 90) return 'monitor';
  return 'good';
}

function getStatusBadgeClasses(level: FormalReportRow['statusLevel']): string {
  if (level === 'followup') return 'bg-[var(--rc-absent-soft)] text-[var(--rc-absent-ink)] border-[var(--rc-absent)]/30';
  if (level === 'monitor') return 'bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] border-[var(--rc-late)]/30';
  if (level === 'good') return 'bg-[var(--rc-present-soft)] text-[var(--rc-present-ink)] border-[var(--rc-present)]/30';
  return 'bg-surface-2 text-muted border-border';
}

function getStatusLabel(lang: Language, level: FormalReportRow['statusLevel']): string {
  if (level === 'followup') return t(lang, 'statusFollowUp');
  if (level === 'monitor') return t(lang, 'statusMonitor');
  if (level === 'good') return t(lang, 'statusRegular');
  return t(lang, 'statusNoData');
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  lang,
  settings,
  classes,
  students,
  sessions,
  attendance,
  monthLocks,
  privacyBlur,
  onToggleMonthLock,
  onNotify,
  onGoToToday,
  onGoToClasses,
}) => {
  const [month, setMonth] = useState(() => getLocalMonthStr());
  const [classId, setClassId] = useState<string>('all');
  const [confirmMonthOpen, setConfirmMonthOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pendingPdf, setPendingPdf] = useState<{
    blob: Blob;
    filename: string;
    title: string;
  } | null>(null);
  const [dailyCopied, setDailyCopied] = useState(false);

  const pdfSourceRef = useRef<HTMLDivElement | null>(null);
  const pdfHandlersRef = useRef<{
    saveOrSharePdfBlob: (
      blob: Blob,
      filename: string,
      title: string,
    ) => Promise<PdfShareOutcome>;
    downloadPdfBlobFallback: (blob: Blob, filename: string) => void;
  } | null>(null);

  useEffect(() => {
    if (!previewOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [previewOpen]);

  useEffect(() => {
    if (!previewOpen && !pendingPdf) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingPdf) {
        setPendingPdf(null);
      } else if (previewOpen) {
        setPreviewOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewOpen, pendingPdf]);

  const todayStr = getLocalDateStr();

  const isLocked = useMemo(
    () => monthLocks.some((m) => m.month === month && m.locked),
    [monthLocks, month],
  );

  const validClassId =
    classId === 'all' || classes.some((c) => c.id === classId) ? classId : 'all';

  const selectedClassName = useMemo(() => {
    if (validClassId === 'all') return t(lang, 'allClasses');
    return classes.find((c) => c.id === validClassId)?.name || t(lang, 'allClasses');
  }, [validClassId, classes, lang]);

  const skippedSessionKeys = useMemo(() => {
    return new Set(
      sessions
        .filter((s) => s.status === 'cancelled' || s.status === 'holiday')
        .map((s) => `${s.classId}_${s.date}`),
    );
  }, [sessions]);

  // Daily summary for today (scoped to the active class filter)
  const dailySummary = useMemo(() => {
    const activeStudents = students.filter((s) => {
      if (s.archived) return false;
      if (validClassId !== 'all' && s.classId !== validClassId) return false;
      return true;
    });
    const activeStudentIds = new Set(activeStudents.map((s) => s.id));
    const todayRecords = attendance.filter((a) => {
      if (a.date !== todayStr) return false;
      if (validClassId !== 'all' && a.classId !== validClassId) return false;
      if (skippedSessionKeys.has(`${a.classId}_${a.date}`)) return false;
      return true;
    });

    let present = 0;
    let late = 0;
    let permission = 0;
    let absent = 0;
    const absentNames: string[] = [];
    const lateNames: string[] = [];
    const leaveNames: string[] = [];
    const studentById = new Map(students.map((s) => [s.id, s]));

    for (const r of todayRecords) {
      const name = studentById.get(r.studentId)?.name || '';
      if (r.status === 'present') present += 1;
      else if (r.status === 'late') {
        late += 1;
        if (name) lateNames.push(name);
      } else if (r.status === 'permission') {
        permission += 1;
        if (name) leaveNames.push(name);
      } else if (r.status === 'absent') {
        absent += 1;
        if (name) absentNames.push(name);
      }
    }

    const marked = present + late + permission + absent;
    const total = Math.max(activeStudentIds.size, marked);

    return {
      present,
      late,
      permission,
      absent,
      marked,
      total,
      pct: calculateAttendancePct(present, late, absent),
      absentNames,
      lateNames,
      leaveNames,
    };
  }, [students, attendance, todayStr, validClassId, skippedSessionKeys]);

  const monthAttendance = useMemo(() => {
    return attendance.filter((a) => {
      if (!a.date.startsWith(month)) return false;
      if (validClassId !== 'all' && a.classId !== validClassId) return false;
      if (skippedSessionKeys.has(`${a.classId}_${a.date}`)) return false;
      return true;
    });
  }, [attendance, month, validClassId, skippedSessionKeys]);

  const recordedDates = useMemo(() => {
    const dates = new Set(monthAttendance.map((a) => a.date));
    return Array.from(dates).sort();
  }, [monthAttendance]);

  const totalSessions = useMemo(() => {
    return new Set(monthAttendance.map((a) => `${a.classId}_${a.date}`)).size;
  }, [monthAttendance]);

  const reportRows = useMemo(() => {
    const classLookup = new Map(classes.map((c) => [c.id, c]));
    const recordedIds = new Set(monthAttendance.map((a) => a.studentId));
    const eligible = students.filter((s) => {
      if (validClassId !== 'all' && s.classId !== validClassId) return false;
      return !s.archived || recordedIds.has(s.id);
    });

    return eligible
      .map((s) => {
        const recs = monthAttendance.filter((a) => a.studentId === s.id);
        let present = 0;
        let late = 0;
        let permission = 0;
        let absent = 0;
        const dailyByDate: Record<string, AttendanceStatus> = {};
        for (const r of recs) {
          dailyByDate[r.date] = r.status;
          if (r.status === 'present') present += 1;
          else if (r.status === 'late') late += 1;
          else if (r.status === 'permission') permission += 1;
          else if (r.status === 'absent') absent += 1;
        }
        const totalRecorded = present + late + permission + absent;
        const pct = calculateAttendancePct(present, late, absent);
        const atRisk = isNeedsAttention(absent, late);
        return {
          student: s,
          className: classLookup.get(s.classId)?.name || '',
          present,
          late,
          permission,
          absent,
          totalRecorded,
          pct,
          atRisk,
          statusLevel: getStatusLevel(pct, atRisk),
          dailyByDate,
        };
      })
      .sort((a, b) => a.student.name.localeCompare(b.student.name));
  }, [classes, students, monthAttendance, validClassId]);

  const formalRows: FormalReportRow[] = useMemo(
    () =>
      reportRows.map((r) => ({
        studentId: r.student.id,
        studentCode: r.student.studentCode,
        studentName: r.student.name,
        className: r.className,
        present: r.present,
        late: r.late,
        permission: r.permission,
        absent: r.absent,
        totalRecorded: r.totalRecorded,
        pct: r.pct,
        atRisk: r.atRisk,
        statusLevel: r.statusLevel,
        dailyByDate: r.dailyByDate,
      })),
    [reportRows],
  );

  const totals = useMemo(() => {
    let present = 0;
    let late = 0;
    let permission = 0;
    let absent = 0;
    for (const r of reportRows) {
      present += r.present;
      late += r.late;
      permission += r.permission;
      absent += r.absent;
    }
    return {
      present,
      late,
      permission,
      absent,
      recorded: present + late + permission + absent,
    };
  }, [reportRows]);

  const classAverage = useMemo(
    () => calculateAttendancePct(totals.present, totals.late, totals.absent),
    [totals],
  );

  // Exact count of students achieving >= 90% attendance
  const topStudentsCount = useMemo(
    () => reportRows.filter((r) => r.pct !== null && r.pct >= 90).length,
    [reportRows],
  );

  const atRiskCount = useMemo(
    () => reportRows.filter((r) => r.statusLevel === 'followup').length,
    [reportRows],
  );

  const showClassColumn = validClassId === 'all';
  const monthLabel = formatMonthLabel(month, lang);
  const todayFormatted = formatDisplayDate(todayStr, lang, 'long');
  const todayShort = formatDisplayDate(todayStr, lang, 'short');
  const hasNoClasses = classes.length === 0;

  const buildSummaryText = () => {
    const header = [
      `${t(lang, 'formalReportTitle')} — ${monthLabel}`,
      `${t(lang, 'reportSchool')}: ${settings.schoolName || t(lang, 'appName')}`,
      `${t(lang, 'reportClass')}: ${selectedClassName}`,
      `${t(lang, 'reportTeacher')}: ${settings.teacherName || '—'}`,
      `${t(lang, 'classAverage')}: ${formatAttendancePct(classAverage)} | ${t(lang, 'totalSessions')}: ${totalSessions} ${t(lang, 'unitSessions')}`,
      '',
    ];
    const body = reportRows.map(
      (r, idx) =>
        `${idx + 1}. ${r.student.name} — ${t(lang, 'colPresent')}:${r.present} ${t(lang, 'colLate')}:${r.late} ${t(lang, 'colPermission')}:${r.permission} ${t(lang, 'colAbsent')}:${r.absent} (${formatAttendancePct(r.pct)})${r.statusLevel === 'followup' ? ' ⚠️' : ''}`,
    );
    return [...header, ...body].join('\n');
  };

  const handleCopyDailySummary = async () => {
    const lines = [
      `${selectedClassName} — ${formatDisplayDate(todayStr, lang, 'short')}`,
      `${t(lang, 'markedShort', { marked: dailySummary.marked, total: dailySummary.total })} (${formatAttendancePct(dailySummary.pct)})`,
    ];
    if (
      dailySummary.marked > 0 &&
      dailySummary.absent === 0 &&
      dailySummary.late === 0 &&
      dailySummary.permission === 0
    ) {
      lines.push(t(lang, 'allPresentSummary'));
    } else {
      if (dailySummary.absentNames.length > 0) {
        lines.push(`${t(lang, 'telegramAbsentLabel')} (${dailySummary.absent}): ${dailySummary.absentNames.join(', ')}`);
      }
      if (dailySummary.lateNames.length > 0) {
        lines.push(`${t(lang, 'telegramLateLabel')} (${dailySummary.late}): ${dailySummary.lateNames.join(', ')}`);
      }
      if (dailySummary.leaveNames.length > 0) {
        lines.push(`${t(lang, 'telegramLeaveLabel')} (${dailySummary.permission}): ${dailySummary.leaveNames.join(', ')}`);
      }
    }
    await copyToClipboard(lines.join('\n'));
    setDailyCopied(true);
    onNotify(t(lang, 'copied'));
    window.setTimeout(() => setDailyCopied(false), 1800);
  };

  const handleCopyTelegram = async () => {
    const parts = splitTelegramMessage(buildSummaryText(), 3900);
    await copyToClipboard(parts.join('\n\n---\n\n'));
    onNotify(t(lang, 'telegramCopiedParts', { parts: parts.length }));
  };

  const handleExportExcel = async () => {
    if (excelBusy || reportRows.length === 0) return;
    setExcelBusy(true);
    try {
      const { downloadFormalExcelReport } = await import('../../utils/excelReport');
      const safeClassSlug =
        validClassId === 'all'
          ? 'all-classes'
          : selectedClassName
              .toLowerCase()
              .replace(/[^a-z0-9]+/gi, '-')
              .replace(/^-|-$/g, '') || validClassId;
      await downloadFormalExcelReport({
        lang,
        schoolName: settings.schoolName,
        teacherName: settings.teacherName,
        className: selectedClassName,
        monthKey: month,
        monthLabel,
        generatedDateLabel: todayFormatted,
        isLocked,
        showClassColumn,
        totalSessions,
        classAveragePct: classAverage,
        topStudentsCount,
        atRiskCount,
        totals,
        recordedDates,
        rows: formalRows,
        filename: `attendance-report-${month}-${safeClassSlug}.xlsx`,
      });
      onNotify(t(lang, 'excelExported'));
    } catch (err) {
      console.warn('Excel export failed:', err);
      onNotify(t(lang, 'excelExportFailed'));
    } finally {
      setExcelBusy(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      t(lang, 'colNo'),
      t(lang, 'colId'),
      t(lang, 'colStudent'),
      t(lang, 'reportClass'),
      t(lang, 'statusPresent'),
      t(lang, 'statusLate'),
      t(lang, 'statusPermission'),
      t(lang, 'statusAbsent'),
      t(lang, 'colRecorded'),
      t(lang, 'colRate'),
      t(lang, 'colRemarks'),
    ];
    const rows: (string | number)[][] = reportRows.map((r, idx) => [
      idx + 1,
      r.student.studentCode || '—',
      r.student.name,
      r.className,
      r.present,
      r.late,
      r.permission,
      r.absent,
      r.totalRecorded,
      formatAttendancePct(r.pct),
      getStatusLabel(lang, r.statusLevel),
    ]);
    rows.push([
      '',
      '',
      t(lang, 'colTotalRow'),
      selectedClassName,
      totals.present,
      totals.late,
      totals.permission,
      totals.absent,
      totals.recorded,
      formatAttendancePct(classAverage),
      `${atRiskCount} ${t(lang, 'statusFollowUp')}`,
    ]);
    const csv = buildCsvContent(headers, rows);
    triggerFileDownload(`rollcall-${month}-${validClassId}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify(t(lang, 'csvExported'));
  };

  const handleShare = async () => {
    const text = buildSummaryText();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${t(lang, 'formalReportTitle')} ${monthLabel}`,
          text,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await copyToClipboard(text);
    onNotify(t(lang, 'sharedFallbackCopied'));
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (pdfBusy || reportRows.length === 0 || !pdfSourceRef.current) return;
    setPdfBusy(true);
    setPendingPdf(null);
    try {
      const { generateFormalPdfBlob, saveOrSharePdfBlob, downloadPdfBlobFallback } = await import(
        '../../utils/pdfReport'
      );
      pdfHandlersRef.current = { saveOrSharePdfBlob, downloadPdfBlobFallback };

      const safeClassSlug =
        validClassId === 'all'
          ? 'all-classes'
          : selectedClassName
              .toLowerCase()
              .replace(/[^a-z0-9]+/gi, '-')
              .replace(/^-|-$/g, '') || validClassId;
      const filename = `attendance-report-${month}-${safeClassSlug}.pdf`;
      const title = `${t(lang, 'formalReportTitle')} — ${monthLabel}`;

      const blob = await generateFormalPdfBlob(pdfSourceRef.current);
      const outcome = await saveOrSharePdfBlob(blob, filename, title);

      if (outcome === 'needs-gesture') {
        setPendingPdf({ blob, filename, title });
      } else if (outcome === 'shared') {
        onNotify(t(lang, 'pdfShared'));
      } else if (outcome === 'downloaded') {
        onNotify(t(lang, 'pdfExported'));
      }
      // 'cancelled' stays silent when teacher dismisses the iOS Share Sheet
    } catch (err) {
      console.warn('PDF export failed:', err);
      onNotify(t(lang, 'pdfExportFailed'));
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSharePendingPdf = () => {
    if (!pendingPdf) return;
    const { blob, filename, title } = pendingPdf;
    const handlers = pdfHandlersRef.current;
    setPendingPdf(null);

    if (handlers) {
      void handlers
        .saveOrSharePdfBlob(blob, filename, title)
        .then((outcome) => {
          if (outcome === 'shared') {
            onNotify(t(lang, 'pdfShared'));
          } else if (outcome === 'downloaded') {
            onNotify(t(lang, 'pdfExported'));
          } else if (outcome === 'needs-gesture') {
            handlers.downloadPdfBlobFallback(blob, filename);
            onNotify(t(lang, 'pdfExported'));
          }
        })
        .catch(() => {
          onNotify(t(lang, 'pdfExportFailed'));
        });
    }
  };

  const handleFallbackDownloadPendingPdf = () => {
    if (!pendingPdf) return;
    const { blob, filename } = pendingPdf;
    const handlers = pdfHandlersRef.current;
    setPendingPdf(null);

    if (handlers) {
      handlers.downloadPdfBlobFallback(blob, filename);
      onNotify(t(lang, 'pdfExported'));
    }
  };

  const PresentIcon = STATUS_STYLES.present.icon;
  const LateIcon = STATUS_STYLES.late.icon;
  const LeaveIcon = STATUS_STYLES.permission.icon;
  const AbsentIcon = STATUS_STYLES.absent.icon;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Screen Header & Controls (hidden on print) */}
      <div className="no-print space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink leading-snug">
              {t(lang, 'reportsTitle')}
            </h1>
            <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'reportsSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmMonthOpen(true)}
            className={`btn-base min-h-[48px] px-4 whitespace-nowrap shrink-0 text-xs font-extrabold ${
              isLocked
                ? 'bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] border border-[var(--rc-late)]/60'
                : 'btn-secondary'
            }`}
          >
            {isLocked ? (
              <Unlock className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{isLocked ? t(lang, 'unlockMonth') : t(lang, 'lockMonth')}</span>
          </button>
        </header>

        {/* Month & Class Filters */}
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
              {monthLabel}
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

        {/* Grouped Formal Export Actions */}
        <div className="soft-card p-3.5 sm:p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={reportRows.length === 0 || pdfBusy}
              onClick={handleDownloadPdf}
              className="btn-base btn-primary w-full min-h-[50px] px-5 py-2.5 text-[15px] font-extrabold leading-snug text-center"
            >
              {pdfBusy ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{pdfBusy ? t(lang, 'generatingPdf') : t(lang, 'downloadPdf')}</span>
            </button>
            <button
              type="button"
              disabled={reportRows.length === 0 || excelBusy}
              onClick={handleExportExcel}
              className="btn-base btn-secondary w-full min-h-[50px] px-5 py-2.5 text-[15px] font-extrabold leading-snug text-center border-primary/35 text-primary"
            >
              {excelBusy ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{t(lang, 'exportExcel')}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              disabled={reportRows.length === 0}
              onClick={() => setPreviewOpen(true)}
              className="btn-base btn-secondary min-h-[48px] px-2.5 py-2 gap-1.5 text-xs sm:text-sm font-bold leading-snug text-center whitespace-nowrap"
            >
              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'previewReportShort')}</span>
            </button>
            <button
              type="button"
              disabled={reportRows.length === 0}
              onClick={handlePrintPdf}
              className="btn-base btn-secondary min-h-[48px] px-2.5 py-2 gap-1.5 text-xs sm:text-sm font-bold leading-snug text-center whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'printDirect')}</span>
            </button>
            <button
              type="button"
              disabled={reportRows.length === 0}
              onClick={handleCopyTelegram}
              className="btn-base btn-secondary min-h-[48px] px-2.5 py-2 gap-1.5 text-xs sm:text-sm font-bold leading-snug text-center whitespace-nowrap"
            >
              <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Telegram</span>
            </button>
            <button
              type="button"
              disabled={reportRows.length === 0}
              onClick={handleExportCsv}
              className="btn-base btn-secondary min-h-[48px] px-2.5 py-2 gap-1.5 text-xs sm:text-sm font-bold leading-snug text-center whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'exportCsvRaw')}</span>
            </button>
            <button
              type="button"
              disabled={reportRows.length === 0}
              onClick={handleShare}
              className="col-span-2 sm:col-span-1 btn-base btn-secondary min-h-[48px] px-2.5 py-2 gap-1.5 text-xs sm:text-sm font-bold leading-snug text-center whitespace-nowrap"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'shareReportShort')}</span>
            </button>
          </div>
        </div>

        {/* Daily Summary + Monthly KPIs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Today's Daily Summary */}
          <section className="soft-card p-4 space-y-3 lg:col-span-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <h2 className="font-display text-base font-extrabold text-ink leading-snug">
                  {t(lang, 'todayTitle')} · {todayShort}
                </h2>
                <p className="text-xs text-muted tabular-nums leading-snug">
                  {t(lang, 'markedShort', {
                    marked: dailySummary.marked,
                    total: dailySummary.total,
                  })}
                  {dailySummary.pct !== null && (
                    <>
                      {' '}
                      · <span className="font-bold text-ink">{formatAttendancePct(dailySummary.pct)}</span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={dailySummary.marked === 0}
                onClick={handleCopyDailySummary}
                className="btn-base btn-secondary min-h-[48px] px-3.5 text-xs shrink-0 whitespace-nowrap"
                aria-label={t(lang, 'copyTelegramToday')}
              >
                {dailyCopied ? (
                  <Check className="w-3.5 h-3.5 shrink-0 text-[var(--rc-present-ink)]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{dailyCopied ? t(lang, 'copiedShort') : t(lang, 'copy')}</span>
              </button>
            </div>

            <SegmentedProgressBar
              counts={{
                present: dailySummary.present,
                late: dailySummary.late,
                permission: dailySummary.permission,
                absent: dailySummary.absent,
                unmarked: Math.max(0, dailySummary.total - dailySummary.marked),
                totalRoster: dailySummary.total,
                percentage: dailySummary.pct,
              }}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
              {STATUS_ORDER.map((status) => {
                const meta = STATUS_STYLES[status];
                const Icon = meta.icon;
                const val =
                  status === 'present'
                    ? dailySummary.present
                    : status === 'late'
                      ? dailySummary.late
                      : status === 'permission'
                        ? dailySummary.permission
                        : dailySummary.absent;
                return (
                  <div
                    key={status}
                    className={`rounded-[var(--rc-radius-md)] ${meta.softBg} px-2.5 py-2 flex sm:flex-col items-center justify-between sm:justify-center gap-1`}
                  >
                    <p
                      className={`inline-flex items-center justify-center gap-1 text-xs font-bold leading-snug ${meta.softText}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t(lang, meta.shortLabelKey)}</span>
                    </p>
                    <p className={`font-display text-base font-extrabold leading-none ${meta.softText}`}>
                      {val}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Monthly Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 lg:col-span-7">
            <div className="soft-card p-3.5 flex flex-col justify-between space-y-1">
              <p className="text-xs font-semibold text-muted leading-snug">
                {t(lang, 'classAverage')}
              </p>
              <p className="font-display text-2xl font-extrabold text-primary tabular-nums leading-none">
                {formatAttendancePct(classAverage)}
              </p>
              <p className="text-xs text-muted leading-snug">{t(lang, 'unitPercentRate')}</p>
            </div>
            <div className="soft-card p-3.5 flex flex-col justify-between space-y-1">
              <p className="text-xs font-semibold text-muted leading-snug">
                {t(lang, 'totalSessions')}
              </p>
              <p className="font-display text-2xl font-extrabold text-ink tabular-nums leading-none">
                {totalSessions}
              </p>
              <p className="text-xs text-muted leading-snug">{t(lang, 'unitSessions')}</p>
            </div>
            <div className="soft-card p-3.5 flex flex-col justify-between space-y-1">
              <p className="text-xs font-semibold text-muted leading-snug">
                {t(lang, 'topStudents')}
              </p>
              <p className="font-display text-2xl font-extrabold text-[var(--rc-present-ink)] tabular-nums leading-none">
                {topStudentsCount}{' '}
                <span className="text-xs font-semibold text-muted">{t(lang, 'unitStudents')}</span>
              </p>
              <p className="text-xs text-muted leading-snug">{t(lang, 'topStudentsRule')}</p>
            </div>
            <div className="soft-card p-3.5 flex flex-col justify-between space-y-1">
              <p className="text-xs font-semibold text-muted leading-snug">
                {t(lang, 'atRiskStudents')}
              </p>
              <PrivacyBlur enabled={privacyBlur} lang={lang}>
                <p className="font-display text-2xl font-extrabold text-[var(--rc-absent-ink)] tabular-nums leading-none">
                  {atRiskCount}{' '}
                  <span className="text-xs font-semibold text-muted">
                    {t(lang, 'unitStudents')}
                  </span>
                </p>
              </PrivacyBlur>
              <p className="text-xs text-muted leading-snug">{t(lang, 'atRiskRuleShort')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Print-Only Formal White A4 Report (also serves as clean source for client-side PDF generation) */}
      {reportRows.length > 0 && (
        <div className="print-only">
          <div ref={pdfSourceRef}>
            <FormalReportDocument
              lang={lang}
              schoolName={settings.schoolName}
              teacherName={settings.teacherName}
              className={selectedClassName}
              monthLabel={monthLabel}
              generatedDateLabel={todayFormatted}
              isLocked={isLocked}
              showClassColumn={showClassColumn}
              totalSessions={totalSessions}
              classAveragePct={classAverage}
              topStudentsCount={topStudentsCount}
              atRiskCount={atRiskCount}
              totals={totals}
              recordedDates={recordedDates}
              rows={formalRows}
            />
          </div>
        </div>
      )}

      {/* Helpful Empty State with Clear Next Step */}
      {reportRows.length === 0 ? (
        <div className="no-print soft-card p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-primary-soft text-primary flex items-center justify-center mx-auto">
            <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-[15px] font-bold text-ink leading-relaxed">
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
        <div className="no-print space-y-4">
          {/* Mobile Compact Cards (< 640px) */}
          <div className="sm:hidden space-y-2.5">
            {reportRows.map((row, idx) => (
              <div key={row.student.id} className="soft-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-bold text-muted tabular-nums w-5 text-center shrink-0">
                      {idx + 1}
                    </span>
                    <StudentAvatar
                      name={row.student.nickname || row.student.name}
                      archived={row.student.archived}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-[15px] text-ink truncate leading-snug">
                        {row.student.name}
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap text-xs text-muted leading-snug">
                        <span className="truncate">{row.student.studentCode || row.className}</span>
                        <PrivacyBlur enabled={privacyBlur && row.statusLevel === 'followup'} lang={lang}>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeClasses(
                              row.statusLevel,
                            )}`}
                          >
                            {row.statusLevel === 'followup' && (
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span>{getStatusLabel(lang, row.statusLevel)}</span>
                          </span>
                        </PrivacyBlur>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-display text-lg font-extrabold tabular-nums shrink-0 ${
                      row.statusLevel === 'followup' ? 'text-[var(--rc-absent-ink)]' : 'text-ink'
                    }`}
                  >
                    {formatAttendancePct(row.pct)}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1 text-center tabular-nums">
                  <div className="rounded-[var(--rc-radius-md)] bg-[var(--rc-present-soft)] py-1.5 px-1">
                    <p className="text-[11px] font-bold text-[var(--rc-present-ink)]">
                      {t(lang, 'colPresent')}
                    </p>
                    <p className="text-sm font-extrabold text-[var(--rc-present-ink)]">{row.present}</p>
                  </div>
                  <div className="rounded-[var(--rc-radius-md)] bg-[var(--rc-late-soft)] py-1.5 px-1">
                    <p className="text-[11px] font-bold text-[var(--rc-late-ink)]">
                      {t(lang, 'colLate')}
                    </p>
                    <p className="text-sm font-extrabold text-[var(--rc-late-ink)]">{row.late}</p>
                  </div>
                  <div className="rounded-[var(--rc-radius-md)] bg-[var(--rc-leave-soft)] py-1.5 px-1">
                    <p className="text-[11px] font-bold text-[var(--rc-leave-ink)]">
                      {t(lang, 'colPermission')}
                    </p>
                    <p className="text-sm font-extrabold text-[var(--rc-leave-ink)]">{row.permission}</p>
                  </div>
                  <div className="rounded-[var(--rc-radius-md)] bg-[var(--rc-absent-soft)] py-1.5 px-1">
                    <p className="text-[11px] font-bold text-[var(--rc-absent-ink)]">
                      {t(lang, 'colAbsent')}
                    </p>
                    <p className="text-sm font-extrabold text-[var(--rc-absent-ink)]">{row.absent}</p>
                  </div>
                  <div className="rounded-[var(--rc-radius-md)] bg-surface-2 py-1.5 px-1">
                    <p className="text-[11px] font-bold text-muted">{t(lang, 'colRecorded')}</p>
                    <p className="text-sm font-extrabold text-ink">{row.totalRecorded}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet/Desktop Formal Summary Table */}
          <div className="hidden sm:block soft-card overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead className="bg-surface-2 text-xs font-bold text-muted">
                <tr>
                  <th className="px-3 py-3 text-center w-10">{t(lang, 'colNo')}</th>
                  <th className="sticky left-0 z-10 bg-surface-2 px-4 py-3 text-left">
                    {t(lang, 'colStudent')}
                  </th>
                  {showClassColumn && (
                    <th className="px-3 py-3 text-left">{t(lang, 'reportClass')}</th>
                  )}
                  <th className="px-2.5 py-3 text-center tabular-nums">
                    <span className="inline-flex items-center justify-center gap-1 text-[var(--rc-present-ink)]">
                      <PresentIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'colPresent')}</span>
                    </span>
                  </th>
                  <th className="px-2.5 py-3 text-center tabular-nums">
                    <span className="inline-flex items-center justify-center gap-1 text-[var(--rc-late-ink)]">
                      <LateIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'colLate')}</span>
                    </span>
                  </th>
                  <th className="px-2.5 py-3 text-center tabular-nums">
                    <span className="inline-flex items-center justify-center gap-1 text-[var(--rc-leave-ink)]">
                      <LeaveIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'colPermission')}</span>
                    </span>
                  </th>
                  <th className="px-2.5 py-3 text-center tabular-nums">
                    <span className="inline-flex items-center justify-center gap-1 text-[var(--rc-absent-ink)]">
                      <AbsentIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'colAbsent')}</span>
                    </span>
                  </th>
                  <th className="px-2.5 py-3 text-center tabular-nums">{t(lang, 'colRecorded')}</th>
                  <th className="px-3 py-3 text-center tabular-nums">{t(lang, 'colRate')}</th>
                  <th className="px-4 py-3 text-center">{t(lang, 'colRemarks')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {reportRows.map((row, idx) => (
                  <tr key={row.student.id}>
                    <td className="px-3 py-3 text-center text-xs text-muted tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="sticky left-0 z-10 bg-surface px-4 py-3">
                      <div className="font-bold text-ink leading-snug">{row.student.name}</div>
                      {row.student.studentCode && (
                        <div className="text-xs text-muted leading-snug">{row.student.studentCode}</div>
                      )}
                    </td>
                    {showClassColumn && (
                      <td className="px-3 py-3 text-xs text-muted">{row.className}</td>
                    )}
                    <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-present-ink)] font-bold">
                      {row.present}
                    </td>
                    <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-late-ink)] font-bold">
                      {row.late}
                    </td>
                    <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-leave-ink)] font-bold">
                      {row.permission}
                    </td>
                    <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-absent-ink)] font-bold">
                      {row.absent}
                    </td>
                    <td className="px-2.5 py-3 text-center tabular-nums text-ink font-bold">
                      {row.totalRecorded}
                    </td>
                    <td
                      className={`px-3 py-3 text-center tabular-nums font-extrabold ${
                        row.statusLevel === 'followup' ? 'text-[var(--rc-absent-ink)]' : 'text-ink'
                      }`}
                    >
                      {formatAttendancePct(row.pct)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <PrivacyBlur enabled={privacyBlur && row.statusLevel === 'followup'} lang={lang}>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${getStatusBadgeClasses(
                            row.statusLevel,
                          )}`}
                        >
                          {row.statusLevel === 'followup' && (
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{getStatusLabel(lang, row.statusLevel)}</span>
                        </span>
                      </PrivacyBlur>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-surface-2 font-extrabold text-sm border-t-2 border-border">
                <tr>
                  <td colSpan={showClassColumn ? 3 : 2} className="px-4 py-3 text-right text-ink">
                    {t(lang, 'colTotalRow')}
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-present-ink)]">
                    {totals.present}
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-late-ink)]">
                    {totals.late}
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-leave-ink)]">
                    {totals.permission}
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-[var(--rc-absent-ink)]">
                    {totals.absent}
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-ink">
                    {totals.recorded}
                  </td>
                  <td className="px-3 py-3 text-center tabular-nums text-primary">
                    {formatAttendancePct(classAverage)}
                  </td>
                  <td className="px-4 py-3 text-center text-xs text-muted">
                    {atRiskCount} {t(lang, 'statusFollowUp')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Full-Screen Formal White PDF Preview Modal */}
      {previewOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'previewReport')}
        >
          <div className="bg-surface border-b border-border safe-pt">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-extrabold text-ink truncate">
                  {t(lang, 'formalReportTitle')} — {monthLabel}
                </h2>
                <p className="text-xs text-muted truncate">{selectedClassName}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={excelBusy}
                  onClick={handleExportExcel}
                  className="btn-base btn-secondary min-h-[44px] px-3 text-xs font-bold"
                >
                  {excelBusy ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{t(lang, 'exportExcelShort')}</span>
                </button>
                <div className="hidden sm:inline-flex">
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="btn-base btn-secondary min-h-[44px] px-3 text-xs font-bold"
                  >
                    <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'printDirect')}</span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={handleDownloadPdf}
                  className="btn-base btn-primary min-h-[44px] px-4 text-xs font-extrabold"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{pdfBusy ? t(lang, 'generatingPdf') : t(lang, 'downloadPdf')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label={t(lang, 'close')}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-surface-2 text-ink"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 safe-pb bg-slate-200/90 dark:bg-slate-900">
            <FormalReportDocument
              lang={lang}
              schoolName={settings.schoolName}
              teacherName={settings.teacherName}
              className={selectedClassName}
              monthLabel={monthLabel}
              generatedDateLabel={todayFormatted}
              isLocked={isLocked}
              showClassColumn={showClassColumn}
              totalSessions={totalSessions}
              classAveragePct={classAverage}
              topStudentsCount={topStudentsCount}
              atRiskCount={atRiskCount}
              totals={totals}
              recordedDates={recordedDates}
              rows={formalRows}
              isPreview
            />
          </div>
        </div>
      )}

      {/* iOS Gesture-Ready PDF Save / Share Prompt */}
      {pendingPdf && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 safe-pb bg-[var(--rc-scrim)] animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'pdfReadyTitle')}
        >
          <div className="soft-card w-full max-w-md p-5 space-y-4 animate-pop-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-[var(--rc-radius-lg)] bg-primary-soft text-primary flex items-center justify-center shrink-0">
                  <FileDown className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-extrabold text-ink leading-snug">
                    {t(lang, 'pdfReadyTitle')}
                  </h3>
                  <p className="text-sm text-muted leading-relaxed mt-0.5">
                    {t(lang, 'pdfReadyDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingPdf(null)}
                aria-label={t(lang, 'close')}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full hover:bg-surface-2 text-muted hover:text-ink shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleSharePendingPdf}
                className="btn-base btn-primary w-full min-h-[50px] px-5 text-sm font-extrabold"
              >
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'pdfReadyAction')}</span>
              </button>
              <button
                type="button"
                onClick={handleFallbackDownloadPendingPdf}
                className="btn-base btn-secondary w-full min-h-[48px] px-4 text-sm font-bold"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'openDownloadPdfFile')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingPdf(null)}
                className="btn-base btn-ghost w-full min-h-[48px] px-4 text-sm"
              >
                {t(lang, 'close')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmSheet
        open={confirmMonthOpen}
        onClose={() => setConfirmMonthOpen(false)}
        onConfirm={() => onToggleMonthLock(month, isLocked)}
        title={t(lang, isLocked ? 'reopenMonthConfirmTitle' : 'closeMonthConfirmTitle', {
          month: monthLabel,
        })}
        description={t(lang, isLocked ? 'reopenMonthConfirmDesc' : 'closeMonthConfirmDesc')}
        confirmLabel={t(lang, isLocked ? 'unlockMonth' : 'lockMonth')}
        cancelLabel={t(lang, 'cancel')}
        closeLabel={t(lang, 'close')}
        destructive={false}
      />
    </div>
  );
};
