import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  expandDateRange,
  formatDisplayDate,
  formatMonthLabel,
  formatSavedTime,
  formatTimeRange,
  getKhmerDayPeriod,
  getLocalDateStr,
  getLocalMonthStr,
  getMonthDates,
  getWeekdayShortHeaders,
  shiftMonth,
} from '../date';

describe('date utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('formats device local YYYY-MM-DD and YYYY-MM without UTC shifts', () => {
    const dt = new Date(2026, 0, 5, 0, 15, 0); // Jan 5, 2026 local 00:15
    expect(getLocalDateStr(dt)).toBe('2026-01-05');
    expect(getLocalMonthStr(dt)).toBe('2026-01');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('expands inclusive date ranges and returns empty when reversed', () => {
    expect(expandDateRange('2026-12-20', '2026-12-22')).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
    ]);
    expect(expandDateRange('2026-12-25', '2026-12-20')).toEqual([]);
  });

  it('shifts months cleanly across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('returns every day in a month including leap year February', () => {
    expect(getMonthDates('2024-02')).toHaveLength(29);
    expect(getMonthDates('2026-02')).toHaveLength(28);
    expect(getMonthDates('2026-12')[0]).toBe('2026-12-01');
    expect(getMonthDates('2026-12')[30]).toBe('2026-12-31');
  });

  it('formats Khmer dates and months natively without calling Intl.DateTimeFormat', () => {
    const spy = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('Intl should not be called for Khmer');
    });
    expect(formatDisplayDate('2026-12-24', 'km', 'short')).toBe('24 ធ្នូ');
    expect(formatDisplayDate('2026-12-24', 'km', 'long')).toBe('ព្រ 24 ធ្នូ 2026');
    expect(formatMonthLabel('2026-01', 'km')).toBe('មករា 2026');
    expect(formatMonthLabel('2026-12', 'km')).toBe('ធ្នូ 2026');
    expect(getWeekdayShortHeaders('km')).toHaveLength(7);
    expect(spy).not.toHaveBeenCalled();
  });

  it('returns natural Khmer day periods (morning, afternoon, evening) and English AM/PM', () => {
    expect(getKhmerDayPeriod(0)).toBe('ព្រឹក');
    expect(getKhmerDayPeriod(8)).toBe('ព្រឹក');
    expect(getKhmerDayPeriod(11)).toBe('ព្រឹក');
    expect(getKhmerDayPeriod(12)).toBe('រសៀល');
    expect(getKhmerDayPeriod(14)).toBe('រសៀល');
    expect(getKhmerDayPeriod(16)).toBe('រសៀល');
    expect(getKhmerDayPeriod(17)).toBe('ល្ងាច');
    expect(getKhmerDayPeriod(20)).toBe('ល្ងាច');

    expect(formatTimeRange('08:00', '11:30', 'km')).toBe('8:00 ព្រឹក – 11:30 ព្រឹក');
    expect(formatTimeRange('13:30', '16:00', 'km')).toBe('1:30 រសៀល – 4:00 រសៀល');
    expect(formatTimeRange('17:30', '19:00', 'km')).toBe('5:30 ល្ងាច – 7:00 ល្ងាច');
    expect(formatTimeRange('08:00', '14:30', 'en')).toBe('8:00 AM – 2:30 PM');

    expect(formatSavedTime('2026-12-25T09:05:00', 'km')).toBe('9:05 ព្រឹក');
    expect(formatSavedTime('2026-12-25T14:15:00', 'km')).toBe('2:15 រសៀល');
    expect(formatSavedTime('2026-12-25T18:45:00', 'km')).toBe('6:45 ល្ងាច');
    expect(formatSavedTime('2026-12-25T09:05:00', 'en')).toBe('9:05 AM');
    expect(formatSavedTime('2026-12-25T18:45:00', 'en')).toBe('6:45 PM');
  });
});
