import type { Cell, Worksheet } from 'exceljs';
import { AttendanceStatus, Language } from '../types/models';
import { t } from '../i18n/translations';
import { formatAttendancePct } from './attendance';

export interface FormalReportRow {
  studentId: string;
  studentCode: string;
  studentName: string;
  className: string;
  present: number;
  late: number;
  permission: number;
  absent: number;
  totalRecorded: number;
  pct: number | null;
  atRisk: boolean;
  statusLevel: 'good' | 'monitor' | 'followup' | 'none';
  dailyByDate: Record<string, AttendanceStatus>;
}

export interface FormalExcelReportInput {
  lang: Language;
  schoolName: string;
  teacherName: string;
  className: string;
  monthKey: string;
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
  filename: string;
}

const COLORS = {
  navy: 'FF1E293B',
  indigo: 'FF4F46E5',
  indigoSoft: 'FFEEF2FF',
  slateDark: 'FF0F172A',
  slateMuted: 'FF475569',
  slateLight: 'FFF8FAFC',
  slateAlt: 'FFF1F5F9',
  border: 'FFCBD5E1',
  borderDark: 'FF94A3B8',
  white: 'FFFFFFFF',
  presentFill: 'FFDCFCE7',
  presentText: 'FF166534',
  lateFill: 'FFFEF3C7',
  lateText: 'FF92400E',
  leaveFill: 'FFE0F2FE',
  leaveText: 'FF075985',
  absentFill: 'FFFFE4E6',
  absentText: 'FF9F1239',
  noneFill: 'FFF1F5F9',
  noneText: 'FF64748B',
};

const FONT_NAME = 'Kantumruy Pro';

function safeExcelText(value: string | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmedStart = raw.replace(/^\s+/, '');
  if (
    trimmedStart.length > 0 &&
    ['=', '+', '-', '@', '\t', '\r'].includes(trimmedStart[0])
  ) {
    return `'${raw}`;
  }
  return raw;
}

function thinBorder(color = COLORS.border) {
  return {
    top: { style: 'thin' as const, color: { argb: color } },
    left: { style: 'thin' as const, color: { argb: color } },
    bottom: { style: 'thin' as const, color: { argb: color } },
    right: { style: 'thin' as const, color: { argb: color } },
  };
}

function formatShortDateHeader(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getStatusLabel(lang: Language, level: FormalReportRow['statusLevel']): string {
  if (level === 'followup') return t(lang, 'statusFollowUp');
  if (level === 'monitor') return t(lang, 'statusMonitor');
  if (level === 'good') return t(lang, 'statusRegular');
  return t(lang, 'statusNoData');
}

function getStatusStyle(level: FormalReportRow['statusLevel']) {
  if (level === 'followup') return { fill: COLORS.absentFill, text: COLORS.absentText };
  if (level === 'monitor') return { fill: COLORS.lateFill, text: COLORS.lateText };
  if (level === 'good') return { fill: COLORS.presentFill, text: COLORS.presentText };
  return { fill: COLORS.noneFill, text: COLORS.noneText };
}

function getDailyCode(status: AttendanceStatus | undefined, lang: Language): string {
  if (!status) return '';
  if (status === 'present') return t(lang, 'colPresent');
  if (status === 'late') return t(lang, 'colLate');
  if (status === 'permission') return t(lang, 'colPermission');
  return t(lang, 'colAbsent');
}

function applyDailyStatusCellStyle(cell: Cell, status: AttendanceStatus | undefined) {
  if (!status) {
    cell.font = { name: FONT_NAME, size: 9, color: { argb: COLORS.noneText } };
    return;
  }
  const map: Record<AttendanceStatus, { fill: string; text: string }> = {
    present: { fill: COLORS.presentFill, text: COLORS.presentText },
    late: { fill: COLORS.lateFill, text: COLORS.lateText },
    permission: { fill: COLORS.leaveFill, text: COLORS.leaveText },
    absent: { fill: COLORS.absentFill, text: COLORS.absentText },
  };
  const st = map[status];
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
  cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: st.text } };
}

function colIndexToLetter(col: number): string {
  let temp = col;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

function setupSummarySheet(ws: Worksheet, input: FormalExcelReportInput) {
  const { lang, showClassColumn } = input;
  const totalCols = showClassColumn ? 11 : 10;
  const lastColLetter = colIndexToLetter(totalCols);

  ws.views = [{ showGridLines: false }];
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 },
  };

  // Column widths
  const widths = showClassColumn
    ? [6, 13, 28, 20, 10, 9, 11, 10, 10, 12, 19]
    : [6, 14, 32, 11, 10, 12, 11, 11, 13, 20];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  // Top formal title banner
  ws.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = ws.getCell('A1');
  titleCell.value = safeExcelText((input.schoolName || t(lang, 'appName')).toUpperCase());
  titleCell.font = { name: FONT_NAME, size: 16, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(1).height = 34;

  ws.mergeCells(`A2:${lastColLetter}2`);
  const subtitleCell = ws.getCell('A2');
  subtitleCell.value = safeExcelText(`${t(lang, 'formalReportTitle')} — ${input.monthLabel}`);
  subtitleCell.font = { name: FONT_NAME, size: 12, bold: true, color: { argb: COLORS.white } };
  subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.indigo } };
  subtitleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(2).height = 24;

  ws.getRow(3).height = 10;

  // Document Metadata Grid (Rows 4-5)
  const midSplit = Math.floor(totalCols / 2);
  const leftEnd = colIndexToLetter(midSplit);
  const rightStart = colIndexToLetter(midSplit + 1);

  const metaPairs: Array<[string, string, string, string]> = [
    [
      `${t(lang, 'reportClass')}:`,
      input.className,
      `${t(lang, 'reportMonth')}:`,
      `${input.monthLabel} (${input.isLocked ? t(lang, 'reportStatusOfficial') : t(lang, 'reportStatusDraft')})`,
    ],
    [
      `${t(lang, 'reportTeacher')}:`,
      input.teacherName || '—',
      `${t(lang, 'reportGenerated')}:`,
      input.generatedDateLabel,
    ],
  ];

  metaPairs.forEach((pair, i) => {
    const r = 4 + i;
    ws.getRow(r).height = 22;
    ws.mergeCells(`A${r}:${leftEnd}${r}`);
    ws.mergeCells(`${rightStart}${r}:${lastColLetter}${r}`);

    const lc = ws.getCell(`A${r}`);
    lc.value = safeExcelText(`${pair[0]}  ${pair[1]}`);
    lc.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.slateDark } };
    lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateLight } };
    lc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    lc.border = thinBorder();

    const rc = ws.getCell(`${rightStart}${r}`);
    rc.value = safeExcelText(`${pair[2]}  ${pair[3]}`);
    rc.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.slateDark } };
    rc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateLight } };
    rc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    rc.border = thinBorder();
  });

  ws.getRow(6).height = 12;

  // Executive KPI Summary Section (Rows 7-9)
  ws.mergeCells(`A7:${lastColLetter}7`);
  const kpiHeader = ws.getCell('A7');
  kpiHeader.value = safeExcelText(t(lang, 'executiveSummaryTitle').toUpperCase());
  kpiHeader.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.indigo } };
  kpiHeader.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(7).height = 20;

  const kpiSpecs = showClassColumn
    ? [
        { from: 1, to: 2, label: t(lang, 'totalStudentsLabel'), val: input.rows.length, fmt: '#,##0', fill: COLORS.slateLight, text: COLORS.slateDark },
        { from: 3, to: 3, label: t(lang, 'totalSessions'), val: input.totalSessions, fmt: '#,##0', fill: COLORS.slateLight, text: COLORS.slateDark },
        { from: 4, to: 5, label: t(lang, 'classAverage'), val: input.classAveragePct === null ? '—' : input.classAveragePct / 100, fmt: '0.0%', fill: COLORS.indigoSoft, text: COLORS.indigo },
        { from: 6, to: 7, label: t(lang, 'topStudents'), val: input.topStudentsCount, fmt: '#,##0', fill: COLORS.presentFill, text: COLORS.presentText },
        { from: 8, to: 9, label: t(lang, 'totalAbsentLabel'), val: input.totals.absent, fmt: '#,##0', fill: COLORS.absentFill, text: COLORS.absentText },
        { from: 10, to: 11, label: t(lang, 'atRiskStudents'), val: input.atRiskCount, fmt: '#,##0', fill: COLORS.absentFill, text: COLORS.absentText },
      ]
    : [
        { from: 1, to: 2, label: t(lang, 'totalStudentsLabel'), val: input.rows.length, fmt: '#,##0', fill: COLORS.slateLight, text: COLORS.slateDark },
        { from: 3, to: 3, label: t(lang, 'totalSessions'), val: input.totalSessions, fmt: '#,##0', fill: COLORS.slateLight, text: COLORS.slateDark },
        { from: 4, to: 5, label: t(lang, 'classAverage'), val: input.classAveragePct === null ? '—' : input.classAveragePct / 100, fmt: '0.0%', fill: COLORS.indigoSoft, text: COLORS.indigo },
        { from: 6, to: 7, label: t(lang, 'topStudents'), val: input.topStudentsCount, fmt: '#,##0', fill: COLORS.presentFill, text: COLORS.presentText },
        { from: 8, to: 8, label: t(lang, 'totalAbsentLabel'), val: input.totals.absent, fmt: '#,##0', fill: COLORS.absentFill, text: COLORS.absentText },
        { from: 9, to: 10, label: t(lang, 'atRiskStudents'), val: input.atRiskCount, fmt: '#,##0', fill: COLORS.absentFill, text: COLORS.absentText },
      ];

  ws.getRow(8).height = 18;
  ws.getRow(9).height = 26;

  for (const k of kpiSpecs) {
    const startL = colIndexToLetter(k.from);
    const endL = colIndexToLetter(k.to);
    if (k.from !== k.to) {
      ws.mergeCells(`${startL}8:${endL}8`);
      ws.mergeCells(`${startL}9:${endL}9`);
    }
    const labelCell = ws.getCell(`${startL}8`);
    labelCell.value = safeExcelText(k.label);
    labelCell.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: COLORS.slateMuted } };
    labelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.fill } };
    labelCell.alignment = { vertical: 'bottom', horizontal: 'center' };
    labelCell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };

    const valCell = ws.getCell(`${startL}9`);
    valCell.value = k.val;
    if (typeof k.val === 'number') valCell.numFmt = k.fmt;
    valCell.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: k.text } };
    valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.fill } };
    valCell.alignment = { vertical: 'middle', horizontal: 'center' };
    valCell.border = {
      bottom: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  }

  ws.getRow(10).height = 14;

  // Table Headers (Row 11)
  const headerRowNum = 11;
  const headers = showClassColumn
    ? [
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
      ]
    : [
        t(lang, 'colNo'),
        t(lang, 'colId'),
        t(lang, 'colStudent'),
        t(lang, 'statusPresent'),
        t(lang, 'statusLate'),
        t(lang, 'statusPermission'),
        t(lang, 'statusAbsent'),
        t(lang, 'colRecorded'),
        t(lang, 'colRate'),
        t(lang, 'colRemarks'),
      ];

  const headerRow = ws.getRow(headerRowNum);
  headerRow.height = 28;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = safeExcelText(h);
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
    const isLeftText = i === 2 || (showClassColumn && i === 3);
    cell.alignment = {
      vertical: 'middle',
      horizontal: isLeftText ? 'left' : 'center',
      wrapText: true,
      indent: isLeftText ? 1 : 0,
    };
    cell.border = thinBorder(COLORS.navy);
  });

  // Column indices (1-based) for formula calculations
  const colP = showClassColumn ? 5 : 4;
  const colL = colP + 1;
  const colPerm = colP + 2;
  const colA = colP + 3;
  const colTot = colP + 4;
  const colRate = colP + 5;
  const colStatus = colP + 6;

  const pL = colIndexToLetter(colP);
  const lL = colIndexToLetter(colL);
  const permL = colIndexToLetter(colPerm);
  const aL = colIndexToLetter(colA);
  const totL = colIndexToLetter(colTot);

  // Student Rows
  const firstDataRow = headerRowNum + 1;
  input.rows.forEach((r, idx) => {
    const rowNum = firstDataRow + idx;
    const row = ws.getRow(rowNum);
    row.height = 22;
    const zebraFill = idx % 2 === 1 ? COLORS.slateLight : COLORS.white;

    const values = showClassColumn
      ? [
          idx + 1,
          safeExcelText(r.studentCode || '—'),
          safeExcelText(r.studentName),
          safeExcelText(r.className),
          r.present,
          r.late,
          r.permission,
          r.absent,
          { formula: `SUM(${pL}${rowNum}:${aL}${rowNum})`, result: r.totalRecorded },
          {
            formula: `IF((${pL}${rowNum}+${lL}${rowNum}+${aL}${rowNum})>0,(${pL}${rowNum}+${lL}${rowNum})/(${pL}${rowNum}+${lL}${rowNum}+${aL}${rowNum}),"")`,
            result: r.pct === null ? undefined : r.pct / 100,
          },
          safeExcelText(getStatusLabel(lang, r.statusLevel)),
        ]
      : [
          idx + 1,
          safeExcelText(r.studentCode || '—'),
          safeExcelText(r.studentName),
          r.present,
          r.late,
          r.permission,
          r.absent,
          { formula: `SUM(${pL}${rowNum}:${aL}${rowNum})`, result: r.totalRecorded },
          {
            formula: `IF((${pL}${rowNum}+${lL}${rowNum}+${aL}${rowNum})>0,(${pL}${rowNum}+${lL}${rowNum})/(${pL}${rowNum}+${lL}${rowNum}+${aL}${rowNum}),"")`,
            result: r.pct === null ? undefined : r.pct / 100,
          },
          safeExcelText(getStatusLabel(lang, r.statusLevel)),
        ];

    values.forEach((val, ci) => {
      const col1 = ci + 1;
      const cell = row.getCell(col1);
      cell.value = val;
      cell.border = thinBorder();
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
      cell.font = {
        name: FONT_NAME,
        size: 10,
        bold: col1 === 3 || col1 === colRate,
        color: { argb: COLORS.slateDark },
      };

      if (col1 === 1 || col1 === 2) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (col1 === 2) cell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.slateMuted } };
      } else if (col1 === 3 || (showClassColumn && col1 === 4)) {
        cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
        if (showClassColumn && col1 === 4) {
          cell.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.slateMuted } };
        }
      } else if (col1 === colRate) {
        cell.numFmt = '0.0%';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (r.statusLevel === 'followup') {
          cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.absentText } };
        } else if (r.statusLevel === 'good') {
          cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.presentText } };
        }
      } else if (col1 === colStatus) {
        const st = getStatusStyle(r.statusLevel);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
        cell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: st.text } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.numFmt = '#,##0';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (col1 === colP && r.present > 0) cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.presentText } };
        if (col1 === colL && r.late > 0) cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.lateText } };
        if (col1 === colPerm && r.permission > 0) cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.leaveText } };
        if (col1 === colA && r.absent > 0) cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.absentText } };
        if (col1 === colTot) cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.slateDark } };
      }
    });
  });

  // Totals / Summary Footer Row
  const lastDataRow = Math.max(firstDataRow, firstDataRow + input.rows.length - 1);
  const totalRowNum = firstDataRow + input.rows.length;
  const totalRow = ws.getRow(totalRowNum);
  totalRow.height = 24;

  const labelEndCol = showClassColumn ? 4 : 3;
  ws.mergeCells(`A${totalRowNum}:${colIndexToLetter(labelEndCol)}${totalRowNum}`);
  const tLabelCell = totalRow.getCell(1);
  tLabelCell.value = safeExcelText(t(lang, 'colTotalRow'));
  tLabelCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.slateDark } };
  tLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateAlt } };
  tLabelCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
  tLabelCell.border = thinBorder(COLORS.borderDark);

  const sumCols = [
    { col: colP, letter: pL, val: input.totals.present, color: COLORS.presentText },
    { col: colL, letter: lL, val: input.totals.late, color: COLORS.lateText },
    { col: colPerm, letter: permL, val: input.totals.permission, color: COLORS.leaveText },
    { col: colA, letter: aL, val: input.totals.absent, color: COLORS.absentText },
    { col: colTot, letter: totL, val: input.totals.recorded, color: COLORS.slateDark },
  ];

  for (const sc of sumCols) {
    const c = totalRow.getCell(sc.col);
    c.value = input.rows.length > 0
      ? { formula: `SUM(${sc.letter}${firstDataRow}:${sc.letter}${lastDataRow})`, result: sc.val }
      : 0;
    c.numFmt = '#,##0';
    c.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: sc.color } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateAlt } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = thinBorder(COLORS.borderDark);
  }

  const avgCell = totalRow.getCell(colRate);
  avgCell.value = input.rows.length > 0
    ? {
        formula: `IF((${pL}${totalRowNum}+${lL}${totalRowNum}+${aL}${totalRowNum})>0,(${pL}${totalRowNum}+${lL}${totalRowNum})/(${pL}${totalRowNum}+${lL}${totalRowNum}+${aL}${totalRowNum}),"")`,
        result: input.classAveragePct === null ? undefined : input.classAveragePct / 100,
      }
    : '';
  avgCell.numFmt = '0.0%';
  avgCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.indigo } };
  avgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.indigoSoft } };
  avgCell.alignment = { vertical: 'middle', horizontal: 'center' };
  avgCell.border = thinBorder(COLORS.borderDark);

  const summaryStatusCell = totalRow.getCell(colStatus);
  summaryStatusCell.value = safeExcelText(`${input.atRiskCount} ${t(lang, 'statusFollowUp')}`);
  summaryStatusCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: input.atRiskCount > 0 ? COLORS.absentText : COLORS.presentText } };
  summaryStatusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateAlt } };
  summaryStatusCell.alignment = { vertical: 'middle', horizontal: 'center' };
  summaryStatusCell.border = thinBorder(COLORS.borderDark);

  // Legend & Notes
  const noteStartRow = totalRowNum + 2;
  ws.mergeCells(`A${noteStartRow}:${lastColLetter}${noteStartRow}`);
  const noteTitle = ws.getCell(`A${noteStartRow}`);
  noteTitle.value = safeExcelText(t(lang, 'reportLegendTitle'));
  noteTitle.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: COLORS.slateDark } };
  ws.getRow(noteStartRow).height = 17;

  ws.mergeCells(`A${noteStartRow + 1}:${lastColLetter}${noteStartRow + 1}`);
  const noteLine1 = ws.getCell(`A${noteStartRow + 1}`);
  noteLine1.value = safeExcelText(`• ${t(lang, 'reportFormulaNote')}`);
  noteLine1.font = { name: FONT_NAME, size: 8.5, color: { argb: COLORS.slateMuted } };
  noteLine1.alignment = { wrapText: true, vertical: 'middle' };
  ws.getRow(noteStartRow + 1).height = 18;

  ws.mergeCells(`A${noteStartRow + 2}:${lastColLetter}${noteStartRow + 2}`);
  const noteLine2 = ws.getCell(`A${noteStartRow + 2}`);
  noteLine2.value = safeExcelText(`• ${t(lang, 'reportFlagRuleNote')}`);
  noteLine2.font = { name: FONT_NAME, size: 8.5, color: { argb: COLORS.slateMuted } };
  noteLine2.alignment = { wrapText: true, vertical: 'middle' };
  ws.getRow(noteStartRow + 2).height = 18;

  // Signature Block
  const sigRow = noteStartRow + 4;
  const sigMid = Math.floor(totalCols / 2);
  const sigLeftEnd = colIndexToLetter(sigMid);
  const sigRightStart = colIndexToLetter(sigMid + 1);

  ws.mergeCells(`A${sigRow}:${sigLeftEnd}${sigRow}`);
  ws.mergeCells(`${sigRightStart}${sigRow}:${lastColLetter}${sigRow}`);
  const leftSigHead = ws.getCell(`A${sigRow}`);
  leftSigHead.value = safeExcelText(t(lang, 'preparedByTeacher'));
  leftSigHead.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.slateDark } };
  leftSigHead.alignment = { horizontal: 'center', vertical: 'middle' };

  const rightSigHead = ws.getCell(`${sigRightStart}${sigRow}`);
  rightSigHead.value = safeExcelText(t(lang, 'approvedByDirector'));
  rightSigHead.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLORS.slateDark } };
  rightSigHead.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(sigRow).height = 20;

  ws.getRow(sigRow + 1).height = 38;
  ws.getRow(sigRow + 2).height = 18;

  ws.mergeCells(`A${sigRow + 2}:${sigLeftEnd}${sigRow + 2}`);
  ws.mergeCells(`${sigRightStart}${sigRow + 2}:${lastColLetter}${sigRow + 2}`);
  const leftSigLine = ws.getCell(`A${sigRow + 2}`);
  leftSigLine.value = safeExcelText(`____________________________\n${input.teacherName || t(lang, 'signatureLineLabel')}`);
  leftSigLine.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.slateDark } };
  leftSigLine.alignment = { horizontal: 'center', vertical: 'top', wrapText: true };

  const rightSigLine = ws.getCell(`${sigRightStart}${sigRow + 2}`);
  rightSigLine.value = safeExcelText(`____________________________\n${t(lang, 'signatureLineLabel')}`);
  rightSigLine.font = { name: FONT_NAME, size: 9.5, color: { argb: COLORS.slateDark } };
  rightSigLine.alignment = { horizontal: 'center', vertical: 'top', wrapText: true };
  ws.getRow(sigRow + 2).height = 34;

  ws.mergeCells(`A${sigRow + 3}:${sigLeftEnd}${sigRow + 3}`);
  ws.mergeCells(`${sigRightStart}${sigRow + 3}:${lastColLetter}${sigRow + 3}`);
  ws.getCell(`A${sigRow + 3}`).value = safeExcelText(`${t(lang, 'signatureDateLabel')}: ______ / ______ / ________`);
  ws.getCell(`A${sigRow + 3}`).font = { name: FONT_NAME, size: 8.5, color: { argb: COLORS.slateMuted } };
  ws.getCell(`A${sigRow + 3}`).alignment = { horizontal: 'center' };

  ws.getCell(`${sigRightStart}${sigRow + 3}`).value = safeExcelText(`${t(lang, 'signatureDateLabel')}: ______ / ______ / ________`);
  ws.getCell(`${sigRightStart}${sigRow + 3}`).font = { name: FONT_NAME, size: 8.5, color: { argb: COLORS.slateMuted } };
  ws.getCell(`${sigRightStart}${sigRow + 3}`).alignment = { horizontal: 'center' };

  ws.headerFooter.oddFooter = `&L${safeExcelText(input.schoolName || t(lang, 'appName'))} — ${safeExcelText(input.monthLabel)}&RPage &P of &N`;
}

function setupDailyLogSheet(ws: Worksheet, input: FormalExcelReportInput) {
  const { lang, recordedDates } = input;
  const baseCols = 3; // No., Student Name, Class
  const summaryCols = 5; // P, L, Perm, A, Rate
  const totalCols = baseCols + recordedDates.length + summaryCols;
  const lastColLetter = colIndexToLetter(totalCols);

  ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 4, showGridLines: true }];
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
  };

  ws.getColumn(1).width = 5.5;
  ws.getColumn(2).width = 24;
  ws.getColumn(3).width = 16;
  for (let i = 0; i < recordedDates.length; i += 1) {
    ws.getColumn(baseCols + 1 + i).width = 7.5;
  }
  const sStart = baseCols + recordedDates.length + 1;
  ws.getColumn(sStart).width = 6.5;
  ws.getColumn(sStart + 1).width = 6.5;
  ws.getColumn(sStart + 2).width = 7.5;
  ws.getColumn(sStart + 3).width = 6.5;
  ws.getColumn(sStart + 4).width = 10;

  ws.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = ws.getCell('A1');
  titleCell.value = safeExcelText(`${t(lang, 'dailyLogTitle')} — ${input.monthLabel} (${input.className})`);
  titleCell.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;

  ws.mergeCells(`A2:${lastColLetter}2`);
  const subCell = ws.getCell('A2');
  subCell.value = safeExcelText(
    `${t(lang, 'reportSchool')}: ${input.schoolName || t(lang, 'appName')}  |  ${t(lang, 'reportTeacher')}: ${input.teacherName || '—'}  |  ${t(lang, 'colPresent')} = ${t(lang, 'statusPresent')}, ${t(lang, 'colLate')} = ${t(lang, 'statusLate')}, ${t(lang, 'colPermission')} = ${t(lang, 'statusPermission')}, ${t(lang, 'colAbsent')} = ${t(lang, 'statusAbsent')}`,
  );
  subCell.font = { name: FONT_NAME, size: 9, color: { argb: COLORS.slateMuted } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateLight } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;
  ws.getRow(3).height = 8;

  const hRow = ws.getRow(4);
  hRow.height = 26;
  const fixedHeaders = [t(lang, 'colNo'), t(lang, 'colStudent'), t(lang, 'reportClass')];
  fixedHeaders.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = safeExcelText(h);
    c.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: COLORS.white } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.indigo } };
    c.alignment = { vertical: 'middle', horizontal: i === 0 ? 'center' : 'left', indent: i === 0 ? 0 : 1 };
    c.border = thinBorder(COLORS.indigo);
  });

  recordedDates.forEach((d, idx) => {
    const c = hRow.getCell(baseCols + 1 + idx);
    c.value = formatShortDateHeader(d);
    c.font = { name: FONT_NAME, size: 8.5, bold: true, color: { argb: COLORS.white } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = thinBorder(COLORS.navy);
  });

  const endHeaders = [
    t(lang, 'colPresent'),
    t(lang, 'colLate'),
    t(lang, 'colPermission'),
    t(lang, 'colAbsent'),
    t(lang, 'colRate'),
  ];
  endHeaders.forEach((h, i) => {
    const c = hRow.getCell(sStart + i);
    c.value = safeExcelText(h);
    c.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: COLORS.white } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.indigo } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = thinBorder(COLORS.indigo);
  });

  input.rows.forEach((r, idx) => {
    const row = ws.getRow(5 + idx);
    row.height = 20;
    const zebra = idx % 2 === 1 ? COLORS.slateLight : COLORS.white;

    const cNo = row.getCell(1);
    cNo.value = idx + 1;
    cNo.alignment = { vertical: 'middle', horizontal: 'center' };
    cNo.font = { name: FONT_NAME, size: 9, color: { argb: COLORS.slateMuted } };
    cNo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cNo.border = thinBorder();

    const cName = row.getCell(2);
    cName.value = safeExcelText(r.studentName);
    cName.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cName.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLORS.slateDark } };
    cName.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cName.border = thinBorder();

    const cClass = row.getCell(3);
    cClass.value = safeExcelText(r.className);
    cClass.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cClass.font = { name: FONT_NAME, size: 9, color: { argb: COLORS.slateMuted } };
    cClass.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cClass.border = thinBorder();

    recordedDates.forEach((d, dIdx) => {
      const st = r.dailyByDate[d];
      const c = row.getCell(baseCols + 1 + dIdx);
      c.value = getDailyCode(st, lang) || '—';
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
      c.border = thinBorder();
      applyDailyStatusCellStyle(c, st);
    });

    const summaryVals = [r.present, r.late, r.permission, r.absent];
    const summaryColors = [COLORS.presentText, COLORS.lateText, COLORS.leaveText, COLORS.absentText];
    summaryVals.forEach((val, si) => {
      const c = row.getCell(sStart + si);
      c.value = val;
      c.numFmt = '#,##0';
      c.font = { name: FONT_NAME, size: 9.5, bold: val > 0, color: { argb: val > 0 ? summaryColors[si] : COLORS.slateMuted } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.border = thinBorder();
    });

    const cRate = row.getCell(sStart + 4);
    cRate.value = r.pct === null ? formatAttendancePct(null) : r.pct / 100;
    if (r.pct !== null) cRate.numFmt = '0.0%';
    cRate.font = {
      name: FONT_NAME,
      size: 9.5,
      bold: true,
      color: { argb: r.statusLevel === 'followup' ? COLORS.absentText : COLORS.slateDark },
    };
    cRate.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cRate.alignment = { vertical: 'middle', horizontal: 'center' };
    cRate.border = thinBorder();
  });

  ws.headerFooter.oddFooter = `&L${safeExcelText(t(lang, 'dailyLogTitle'))} — ${safeExcelText(input.monthLabel)}&RPage &P of &N`;
}

export async function downloadFormalExcelReport(input: FormalExcelReportInput): Promise<void> {
  const ExcelJS = await import('exceljs');
  const WorkbookCtor = ExcelJS.Workbook || ExcelJS.default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('ExcelJS Workbook constructor unavailable');
  }
  const workbook = new WorkbookCtor();
  workbook.creator = input.teacherName || 'RollCall';
  workbook.created = new Date();
  workbook.modified = new Date();

  const summaryName = input.lang === 'km' ? 'សង្ខេបប្រចាំខែ' : 'Monthly Summary';
  const summarySheet = workbook.addWorksheet(summaryName, {
    properties: { tabColor: { argb: COLORS.indigo } },
  });
  setupSummarySheet(summarySheet, input);

  if (input.recordedDates.length > 0) {
    const logName = input.lang === 'km' ? 'វត្តមានប្រចាំថ្ងៃ' : 'Daily Log';
    const logSheet = workbook.addWorksheet(logName, {
      properties: { tabColor: { argb: COLORS.navy } },
    });
    setupDailyLogSheet(logSheet, input);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = input.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
