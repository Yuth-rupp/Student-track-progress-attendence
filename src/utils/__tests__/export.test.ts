import { describe, expect, it } from 'vitest';
import {
  buildCsvContent,
  MAX_BACKUP_BYTES,
  mergeRestoredSettingsKeepingPin,
  sanitizeCsvCell,
  splitTelegramMessage,
  stripPinFromSnapshot,
  validateBackupJson,
} from '../export';
import { AppSettings, DatabaseSnapshot } from '../../types/models';

const baseSettings: AppSettings = {
  id: 'app',
  schoolName: 'Sunrise School',
  teacherName: 'Ms. Dara',
  theme: 'light',
  language: 'km',
  followUpTemplateEn: 'Hi {studentName}',
  followUpTemplateKh: 'សួស្តី {studentName}',
  demoSeeded: false,
  onboardingCompleted: true,
  lastBackupAt: null,
  privacyBlur: false,
  pinHash: 'secret-hash-123',
  pinSalt: 'secret-salt-456',
  pinLength: 4,
  autoLockMinutes: 5,
  schemaVersion: 1,
  updatedAt: '2026-12-24T08:00:00',
};

const baseSnapshot: DatabaseSnapshot = {
  settings: baseSettings,
  classes: [
    {
      id: 'cls_1',
      name: 'English 4',
      color: '#6C3BFF',
      meetingDays: [1, 3, 5],
      startTime: '08:00',
      endTime: '09:30',
      archived: false,
      archivedAt: null,
      createdAt: '2026-12-01T08:00:00',
      updatedAt: '2026-12-01T08:00:00',
    },
  ],
  students: [
    {
      id: 'stu_1',
      classId: 'cls_1',
      name: 'Sok Dara',
      nickname: 'Dara',
      studentCode: 'ENG-001',
      contact: '012345678',
      archived: false,
      archivedAt: null,
      createdAt: '2026-12-01T08:00:00',
      updatedAt: '2026-12-01T08:00:00',
    },
  ],
  sessions: [],
  attendance: [
    {
      id: 'cls_1_2026-12-01_stu_1',
      classId: 'cls_1',
      studentId: 'stu_1',
      date: '2026-12-01',
      status: 'present',
      reason: null,
      note: '',
      minutesLate: null,
      sourcePermissionId: null,
      createdAt: '2026-12-01T08:00:00',
      updatedAt: '2026-12-01T08:00:00',
    },
  ],
  permissions: [],
  monthLocks: [{ month: '2026-11', locked: true, lockedAt: '2026-12-01T00:00:00' }],
};

describe('export & backup utilities', () => {
  it('neutralizes CSV formula injection and prepends UTF-8 BOM', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe(`"'=SUM(A1:A2)"`);
    expect(sanitizeCsvCell('+cmd|calc')).toBe(`"'+cmd|calc"`);
    expect(sanitizeCsvCell('-1+1')).toBe(`"'-1+1"`);
    expect(sanitizeCsvCell('@alert(1)')).toBe(`"'@alert(1)"`);
    expect(sanitizeCsvCell('  =2+2')).toBe(`"'  =2+2"`);
    expect(sanitizeCsvCell('Say "hi"')).toBe('"Say ""hi"""');

    const csv = buildCsvContent(['Name', 'Score'], [['Sok Dara', 100]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Sok Dara","100"');
  });

  it('splits long Telegram summaries into numbered parts', () => {
    const longText = Array.from({ length: 40 }, (_, i) => `Line ${i}: student summary text`).join('\n');
    const parts = splitTelegramMessage(longText, 200);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts[0].startsWith(`(1/${parts.length})\n`)).toBe(true);
  });

  it('strips PIN fields from exported snapshots and keeps device PIN on restore', () => {
    const exported = stripPinFromSnapshot(baseSnapshot);
    expect(exported.settings.pinHash).toBeUndefined();
    expect(exported.settings.pinSalt).toBeUndefined();
    expect(exported.settings.pinLength).toBeUndefined();

    const merged = mergeRestoredSettingsKeepingPin(baseSettings, {
      schoolName: 'New School',
      pinHash: 'evil-override',
      pinSalt: 'evil-salt',
      pinLength: 6,
    });
    expect(merged.schoolName).toBe('New School');
    expect(merged.pinHash).toBe('secret-hash-123');
    expect(merged.pinSalt).toBe('secret-salt-456');
    expect(merged.pinLength).toBe(4);
  });

  it('validates backup JSON strictly and rejects oversized/invalid payloads', () => {
    const valid = validateBackupJson(JSON.stringify({ data: baseSnapshot }));
    expect(valid.valid).toBe(true);
    expect(valid.snapshot?.settings.pinHash).toBeUndefined();
    expect(valid.snapshot?.settings.pinSalt).toBeUndefined();

    const badId = structuredClone(baseSnapshot);
    badId.classes[0].id = 'bad/id with spaces';
    expect(validateBackupJson(JSON.stringify({ data: badId })).valid).toBe(false);

    const badStatus = structuredClone(baseSnapshot);
    // @ts-expect-error testing invalid status
    badStatus.attendance[0].status = 'excused';
    expect(validateBackupJson(JSON.stringify({ data: badStatus })).valid).toBe(false);

    const missingArray = { settings: baseSettings, classes: [] };
    expect(validateBackupJson(JSON.stringify({ data: missingArray })).valid).toBe(false);

    const tooBig = 'a'.repeat(MAX_BACKUP_BYTES + 10);
    expect(validateBackupJson(tooBig).valid).toBe(false);
  });
});
