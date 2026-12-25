import React from 'react';
import { AttendanceStatus, Language } from '../../types/models';
import { t } from '../../i18n/translations';
import { formatAttendancePct } from '../../utils/attendance';
import { FormalReportRow } from '../../utils/excelReport';

interface FormalReportDocumentProps {
  lang: Language;
  schoolName: string;
  teacherName: string;
  className: string;
  monthLabel: string;
  generatedDateLabel: string;
  isLocked: boolean;
  showClassColumn: boolean;
  totalSessions: number;
  classAveragePct: number | null;
  topStudentsCount: number;
  atRiskCount: number;
  totals: {
    present: number;
    late: number;
    permission: number;
    absent: number;
    recorded: number;
  };
  recordedDates: string[];
  rows: FormalReportRow[];
  isPreview?: boolean;
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getStatusText(lang: Language, level: FormalReportRow['statusLevel']): string {
  if (level === 'followup') return t(lang, 'statusFollowUp');
  if (level === 'monitor') return t(lang, 'statusMonitor');
  if (level === 'good') return t(lang, 'statusRegular');
  return t(lang, 'statusNoData');
}

function getStatusInlineClasses(level: FormalReportRow['statusLevel']): string {
  if (level === 'followup') return 'bg-[#FFE4E6] text-[#9F1239] border-[#FDA4AF]';
  if (level === 'monitor') return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]';
  if (level === 'good') return 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]';
  return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
}

function getDailyCellInfo(
  status: AttendanceStatus | undefined,
  lang: Language,
): { code: string; cls: string } {
  if (!status) return { code: '·', cls: 'text-[#94A3B8]' };
  if (status === 'present') {
    return { code: t(lang, 'colPresent'), cls: 'bg-[#DCFCE7] text-[#166534] font-bold' };
  }
  if (status === 'late') {
    return { code: t(lang, 'colLate'), cls: 'bg-[#FEF3C7] text-[#92400E] font-bold' };
  }
  if (status === 'permission') {
    return { code: t(lang, 'colPermission'), cls: 'bg-[#E0F2FE] text-[#075985] font-bold' };
  }
  return { code: t(lang, 'colAbsent'), cls: 'bg-[#FFE4E6] text-[#9F1239] font-bold' };
}

export const FormalReportDocument: React.FC<FormalReportDocumentProps> = ({
  lang,
  schoolName,
  teacherName,
  className,
  monthLabel,
  generatedDateLabel,
  isLocked,
  showClassColumn,
  totalSessions,
  classAveragePct,
  topStudentsCount,
  atRiskCount,
  totals,
  recordedDates,
  rows,
  isPreview = false,
}) => {
  // For clean A4 portrait print, show daily matrix on page 2 (chunked if > 16 dates)
  const dateChunks: string[][] = [];
  const chunkSize = 14;
  for (let i = 0; i < recordedDates.length; i += chunkSize) {
    dateChunks.push(recordedDates.slice(i, i + chunkSize));
  }

  return (
    <div
      className={`formal-paper text-[#0F172A] bg-white ${
        isPreview
          ? 'p-5 sm:p-8 rounded-[16px] border border-[#CBD5E1] shadow-sm max-w-[820px] mx-auto'
          : 'w-full'
      }`}
    >
      {/* Page 1: Summary + Signatures */}
      <div data-pdf-section="summary">
        {/* Page 1: Formal Header Letterhead */}
        <div className="rounded-t-[6px] overflow-hidden border border-[#1E293B]">
        <div className="bg-[#1E293B] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug text-white">
              {schoolName || t(lang, 'appName')}
            </h1>
            <p className="text-xs sm:text-[13px] font-semibold text-[#E2E8F0] leading-snug">
              {t(lang, 'formalReportTitle')} — {monthLabel}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
              isLocked
                ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
                : 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]'
            }`}
          >
            {isLocked ? t(lang, 'reportStatusOfficial') : t(lang, 'reportStatusDraft')}
          </span>
        </div>
        <div className="h-1 bg-[#4F46E5]" />

        {/* Structured Metadata Grid */}
        <div className="bg-[#F8FAFC] grid grid-cols-2 gap-x-6 gap-y-1.5 px-5 py-3 text-[11px] sm:text-xs text-[#334155]">
          <div className="flex items-baseline gap-1.5">
            <span className="font-semibold text-[#64748B] shrink-0">{t(lang, 'reportClass')}:</span>
            <span className="font-bold text-[#0F172A]">{className}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-semibold text-[#64748B] shrink-0">{t(lang, 'reportMonth')}:</span>
            <span className="font-bold text-[#0F172A]">{monthLabel}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-semibold text-[#64748B] shrink-0">{t(lang, 'reportTeacher')}:</span>
            <span className="font-bold text-[#0F172A]">{teacherName || '—'}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-semibold text-[#64748B] shrink-0">{t(lang, 'reportGenerated')}:</span>
            <span className="font-bold text-[#0F172A]">{generatedDateLabel}</span>
          </div>
        </div>
      </div>

      {/* Executive Summary KPI Strip */}
      <div className="mt-4 print-avoid-break">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#4F46E5] mb-1.5">
          {t(lang, 'executiveSummaryTitle')}
        </p>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] rounded-[6px] px-2 py-2">
            <p className="text-[10px] font-semibold text-[#475569] leading-tight">
              {t(lang, 'totalStudentsLabel')}
            </p>
            <p className="text-base font-extrabold text-[#0F172A] mt-0.5">{rows.length}</p>
          </div>
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] rounded-[6px] px-2 py-2">
            <p className="text-[10px] font-semibold text-[#475569] leading-tight">
              {t(lang, 'totalSessions')}
            </p>
            <p className="text-base font-extrabold text-[#0F172A] mt-0.5">{totalSessions}</p>
          </div>
          <div className="border border-[#C7D2FE] bg-[#EEF2FF] rounded-[6px] px-2 py-2">
            <p className="text-[10px] font-semibold text-[#3730A3] leading-tight">
              {t(lang, 'classAverage')}
            </p>
            <p className="text-base font-extrabold text-[#3730A3] mt-0.5">
              {formatAttendancePct(classAveragePct)}
            </p>
          </div>
          <div className="border border-[#86EFAC] bg-[#DCFCE7] rounded-[6px] px-2 py-2">
            <p className="text-[10px] font-semibold text-[#166534] leading-tight">
              {t(lang, 'topStudents')}
            </p>
            <p className="text-base font-extrabold text-[#166534] mt-0.5">{topStudentsCount}</p>
          </div>
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] rounded-[6px] px-2 py-2">
            <p className="text-[10px] font-semibold text-[#475569] leading-tight">
              {t(lang, 'totalAbsentLabel')}
            </p>
            <p className="text-base font-extrabold text-[#9F1239] mt-0.5">{totals.absent}</p>
          </div>
          <div className="border border-[#FDA4AF] bg-[#FFE4E6] rounded-[6px] px-2 py-2">
            <p className="text-[10px] font-semibold text-[#9F1239] leading-tight">
              {t(lang, 'atRiskStudents')}
            </p>
            <p className="text-base font-extrabold text-[#9F1239] mt-0.5">{atRiskCount}</p>
          </div>
        </div>
      </div>

      {/* Main Summary Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="print-table w-full border-collapse text-[11px] text-[#0F172A]">
          <thead>
            <tr className="bg-[#1E293B] text-white">
              <th className="py-2 px-2 text-center font-bold w-9">{t(lang, 'colNo')}</th>
              <th className="py-2 px-2 text-center font-bold w-16">{t(lang, 'colId')}</th>
              <th className="py-2 px-2.5 text-left font-bold">{t(lang, 'colStudent')}</th>
              {showClassColumn && (
                <th className="py-2 px-2.5 text-left font-bold">{t(lang, 'reportClass')}</th>
              )}
              <th className="py-2 px-1.5 text-center font-bold w-10">{t(lang, 'colPresent')}</th>
              <th className="py-2 px-1.5 text-center font-bold w-10">{t(lang, 'colLate')}</th>
              <th className="py-2 px-1.5 text-center font-bold w-12">{t(lang, 'colPermission')}</th>
              <th className="py-2 px-1.5 text-center font-bold w-10">{t(lang, 'colAbsent')}</th>
              <th className="py-2 px-1.5 text-center font-bold w-11">{t(lang, 'colRecorded')}</th>
              <th className="py-2 px-2 text-center font-bold w-14">{t(lang, 'colRate')}</th>
              <th className="py-2 px-2 text-center font-bold w-28">{t(lang, 'colRemarks')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr
                key={r.studentId}
                className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}
              >
                <td className="py-1.5 px-2 text-center text-[#64748B] tabular-nums">{idx + 1}</td>
                <td className="py-1.5 px-2 text-center text-[#475569] text-[10px]">
                  {r.studentCode || '—'}
                </td>
                <td className="py-1.5 px-2.5 text-left font-bold text-[#0F172A]">
                  {r.studentName}
                </td>
                {showClassColumn && (
                  <td className="py-1.5 px-2.5 text-left text-[#475569] text-[10.5px]">
                    {r.className}
                  </td>
                )}
                <td className="py-1.5 px-1.5 text-center tabular-nums font-semibold text-[#166534]">
                  {r.present}
                </td>
                <td className="py-1.5 px-1.5 text-center tabular-nums font-semibold text-[#92400E]">
                  {r.late}
                </td>
                <td className="py-1.5 px-1.5 text-center tabular-nums font-semibold text-[#075985]">
                  {r.permission}
                </td>
                <td className="py-1.5 px-1.5 text-center tabular-nums font-semibold text-[#9F1239]">
                  {r.absent}
                </td>
                <td className="py-1.5 px-1.5 text-center tabular-nums font-bold text-[#0F172A]">
                  {r.totalRecorded}
                </td>
                <td
                  className={`py-1.5 px-2 text-center tabular-nums font-extrabold ${
                    r.statusLevel === 'followup'
                      ? 'text-[#9F1239]'
                      : r.statusLevel === 'good'
                        ? 'text-[#166534]'
                        : 'text-[#0F172A]'
                  }`}
                >
                  {formatAttendancePct(r.pct)}
                </td>
                <td className="py-1.5 px-2 text-center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${getStatusInlineClasses(
                      r.statusLevel,
                    )}`}
                  >
                    {getStatusText(lang, r.statusLevel)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[#F1F5F9] font-extrabold text-[#0F172A]">
              <td
                colSpan={showClassColumn ? 4 : 3}
                className="py-2 px-2.5 text-right text-[11px]"
              >
                {t(lang, 'colTotalRow')}
              </td>
              <td className="py-2 px-1.5 text-center tabular-nums text-[#166534]">
                {totals.present}
              </td>
              <td className="py-2 px-1.5 text-center tabular-nums text-[#92400E]">
                {totals.late}
              </td>
              <td className="py-2 px-1.5 text-center tabular-nums text-[#075985]">
                {totals.permission}
              </td>
              <td className="py-2 px-1.5 text-center tabular-nums text-[#9F1239]">
                {totals.absent}
              </td>
              <td className="py-2 px-1.5 text-center tabular-nums text-[#0F172A]">
                {totals.recorded}
              </td>
              <td className="py-2 px-2 text-center tabular-nums bg-[#EEF2FF] text-[#3730A3]">
                {formatAttendancePct(classAveragePct)}
              </td>
              <td className="py-2 px-2 text-center text-[10px] text-[#475569]">
                {atRiskCount} {t(lang, 'statusFollowUp')}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Legend & Notes */}
      <div className="mt-3.5 rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-[10px] text-[#475569] space-y-1 print-avoid-break">
        <p className="font-bold text-[#0F172A]">{t(lang, 'reportLegendTitle')}</p>
        <p>
          • <strong>{t(lang, 'colPresent')}</strong> = {t(lang, 'statusPresent')} ·{' '}
          <strong>{t(lang, 'colLate')}</strong> = {t(lang, 'statusLate')} ·{' '}
          <strong>{t(lang, 'colPermission')}</strong> = {t(lang, 'statusPermission')} ·{' '}
          <strong>{t(lang, 'colAbsent')}</strong> = {t(lang, 'statusAbsent')}
        </p>
        <p>• {t(lang, 'reportFormulaNote')}</p>
        <p>• {t(lang, 'reportFlagRuleNote')}</p>
      </div>

      {/* Formal Two-Column Signature Block */}
      <div className="mt-8 pt-2 grid grid-cols-2 gap-10 text-center text-[11px] text-[#0F172A] print-avoid-break">
        <div>
          <p className="font-bold">{t(lang, 'preparedByTeacher')}</p>
          <div className="h-14" />
          <div className="border-t border-[#475569] pt-1.5 max-w-[210px] mx-auto">
            <p className="font-bold">{teacherName || '______________________'}</p>
            <p className="text-[10px] text-[#64748B] mt-1">
              {t(lang, 'signatureDateLabel')}: ______ / ______ / ________
            </p>
          </div>
        </div>
        <div>
          <p className="font-bold">{t(lang, 'approvedByDirector')}</p>
          <div className="h-14" />
          <div className="border-t border-[#475569] pt-1.5 max-w-[210px] mx-auto">
            <p className="font-bold text-[#64748B]">{t(lang, 'signatureLineLabel')}</p>
            <p className="text-[10px] text-[#64748B] mt-1">
              {t(lang, 'signatureDateLabel')}: ______ / ______ / ________
            </p>
          </div>
        </div>
      </div>

      </div>

      {/* Optional Page 2+: Daily Attendance Log Matrix */}
      {dateChunks.length > 0 && (
        <div
          data-pdf-section="daily"
          className="mt-8 pt-6 border-t border-dashed border-[#CBD5E1] print:border-none print:mt-0 print:pt-0 print-break-before"
        >
          <div className="mb-3">
            <h2 className="text-sm font-extrabold text-[#0F172A]">
              {t(lang, 'dailyLogTitle')} — {monthLabel}
            </h2>
            <p className="text-[10.5px] text-[#475569]">
              {className} · {t(lang, 'dailyLogSubtitle')}
            </p>
          </div>

          <div className="space-y-4">
            {dateChunks.map((chunk, cIdx) => (
              <div key={cIdx} className="overflow-x-auto print-avoid-break">
                <table className="print-matrix-table w-full border-collapse text-[9.5px] text-[#0F172A]">
                  <thead>
                    <tr className="bg-[#1E293B] text-white">
                      <th className="py-1.5 px-1.5 text-center w-7">{t(lang, 'colNo')}</th>
                      <th className="py-1.5 px-2 text-left min-w-[120px]">{t(lang, 'colStudent')}</th>
                      {chunk.map((d) => (
                        <th key={d} className="py-1.5 px-1 text-center w-9 tabular-nums">
                          {formatShortDate(d)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, rIdx) => (
                      <tr
                        key={r.studentId}
                        className={rIdx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}
                      >
                        <td className="py-1 px-1.5 text-center text-[#64748B] tabular-nums">
                          {rIdx + 1}
                        </td>
                        <td className="py-1 px-2 text-left font-semibold text-[#0F172A] whitespace-nowrap">
                          {r.studentName}
                        </td>
                        {chunk.map((d) => {
                          const cell = getDailyCellInfo(r.dailyByDate[d], lang);
                          return (
                            <td
                              key={d}
                              className={`py-1 px-1 text-center tabular-nums ${cell.cls}`}
                            >
                              {cell.code}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
