import { AppSettings, DatabaseSnapshot } from '../types/models';

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

const VALID_ATTENDANCE_STATUSES = new Set(['present', 'late', 'permission', 'absent']);
const VALID_SESSION_STATUSES = new Set(['active', 'cancelled', 'holiday']);

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel/Sheets).
 * Prefixes cells starting with =, +, -, @, tab, or CR with a single quote.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmedStart = raw.replace(/^\s+/, '');
  let safe = raw;
  if (
    trimmedStart.length > 0 &&
    ['=', '+', '-', '@', '\t', '\r'].includes(trimmedStart[0])
  ) {
    safe = `'${raw}`;
  } else if (raw.length > 0 && ['\t', '\r'].includes(raw[0])) {
    safe = `'${raw}`;
  }
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvContent(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  // UTF-8 BOM so Excel opens Khmer text properly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Splits a Telegram summary into numbered parts if over 4000 characters. */
export function splitTelegramMessage(text: string, maxLen = 3900): string[] {
  if (text.length <= maxLen) return [text];

  const lines = text.split('\n');
  const rawParts: string[] = [];
  let current = '';

  for (const line of lines) {
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length > maxLen && current) {
      rawParts.push(current);
      current = line;
    } else if (candidate.length > maxLen) {
      for (let i = 0; i < line.length; i += maxLen) {
        rawParts.push(line.slice(i, i + maxLen));
      }
      current = '';
    } else {
      current = candidate;
    }
  }
  if (current) rawParts.push(current);

  const total = rawParts.length;
  return rawParts.map((part, idx) => `(${idx + 1}/${total})\n${part}`);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Removes sensitive local PIN fields before exporting a JSON backup. */
export function stripPinFromSnapshot(snapshot: DatabaseSnapshot): DatabaseSnapshot {
  const safeSettings: Partial<AppSettings> = { ...snapshot.settings };
  delete safeSettings.pinHash;
  delete safeSettings.pinSalt;
  delete safeSettings.pinLength;
  return {
    ...snapshot,
    settings: safeSettings as AppSettings,
  };
}

/** Merges restored settings onto current device settings, keeping current PIN fields untouched. */
export function mergeRestoredSettingsKeepingPin(
  currentSettings: AppSettings,
  incomingSettings: Partial<AppSettings>,
): AppSettings {
  return {
    ...currentSettings,
    schoolName:
      typeof incomingSettings.schoolName === 'string'
        ? incomingSettings.schoolName.trim().slice(0, 120)
        : currentSettings.schoolName,
    teacherName:
      typeof incomingSettings.teacherName === 'string'
        ? incomingSettings.teacherName.trim().slice(0, 120)
        : currentSettings.teacherName,
    theme:
      incomingSettings.theme === 'dark' || incomingSettings.theme === 'light'
        ? incomingSettings.theme
        : currentSettings.theme,
    language:
      incomingSettings.language === 'en' || incomingSettings.language === 'km'
        ? incomingSettings.language
        : currentSettings.language,
    followUpTemplateEn:
      typeof incomingSettings.followUpTemplateEn === 'string'
        ? incomingSettings.followUpTemplateEn.slice(0, 1000)
        : currentSettings.followUpTemplateEn,
    followUpTemplateKh:
      typeof incomingSettings.followUpTemplateKh === 'string'
        ? incomingSettings.followUpTemplateKh.slice(0, 1000)
        : currentSettings.followUpTemplateKh,
    privacyBlur:
      typeof incomingSettings.privacyBlur === 'boolean'
        ? incomingSettings.privacyBlur
        : currentSettings.privacyBlur,
    autoLockMinutes:
      typeof incomingSettings.autoLockMinutes === 'number' &&
      Number.isFinite(incomingSettings.autoLockMinutes) &&
      incomingSettings.autoLockMinutes >= 0 &&
      incomingSettings.autoLockMinutes <= 120
        ? incomingSettings.autoLockMinutes
        : currentSettings.autoLockMinutes,
    demoSeeded: false,
    onboardingCompleted: true,
    // Always preserve THIS device's PIN fields
    pinHash: currentSettings.pinHash,
    pinSalt: currentSettings.pinSalt,
    pinLength: currentSettings.pinLength,
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  snapshot?: DatabaseSnapshot;
}

function isSafeString(val: unknown, maxLen: number): val is string {
  return typeof val === 'string' && val.length <= maxLen;
}

function isOptionalSafeString(val: unknown, maxLen: number): boolean {
  return val === undefined || val === null || (typeof val === 'string' && val.length <= maxLen);
}

/** Validates an imported JSON backup payload before overwriting local or cloud data. */
export function validateBackupJson(rawText: string): BackupValidationResult {
  if (rawText.length > MAX_BACKUP_BYTES) {
    return { valid: false, error: 'Backup file exceeds the 10 MB limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: 'Invalid JSON file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
    ? obj.data
    : obj) as Record<string, unknown>;

  const requiredArrays = [
    'classes',
    'students',
    'sessions',
    'attendance',
    'permissions',
    'monthLocks',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      return { valid: false, error: `Missing or invalid "${key}" array.` };
    }
  }

  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) {
    return { valid: false, error: 'Missing or invalid "settings" object.' };
  }

  const settings = data.settings as Record<string, unknown>;
  if (
    !isOptionalSafeString(settings.schoolName, 120) ||
    !isOptionalSafeString(settings.teacherName, 120) ||
    !isOptionalSafeString(settings.followUpTemplateEn, 1000) ||
    !isOptionalSafeString(settings.followUpTemplateKh, 1000)
  ) {
    return { valid: false, error: 'Settings fields exceed allowed limits.' };
  }

  const classes = data.classes as Array<Record<string, unknown>>;
  if (classes.length > 500) {
    return { valid: false, error: 'Too many classes in backup.' };
  }
  for (const c of classes) {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !SAFE_ID_RE.test(c.id) ||
      !isSafeString(c.name, 120) ||
      c.name.trim().length === 0 ||
      !isOptionalSafeString(c.color, 32) ||
      !Array.isArray(c.meetingDays) ||
      c.meetingDays.length > 7 ||
      !c.meetingDays.every((d) => typeof d === 'number' && d >= 0 && d <= 6) ||
      !isOptionalSafeString(c.startTime, 10) ||
      !isOptionalSafeString(c.endTime, 10)
    ) {
      return { valid: false, error: 'One or more class entries are invalid.' };
    }
  }

  const students = data.students as Array<Record<string, unknown>>;
  if (students.length > 10000) {
    return { valid: false, error: 'Too many students in backup.' };
  }
  for (const s of students) {
    if (
      !s ||
      typeof s.id !== 'string' ||
      !SAFE_ID_RE.test(s.id) ||
      typeof s.classId !== 'string' ||
      !SAFE_ID_RE.test(s.classId) ||
      !isSafeString(s.name, 160) ||
      s.name.trim().length === 0 ||
      !isOptionalSafeString(s.nickname, 60) ||
      !isOptionalSafeString(s.studentCode, 40) ||
      !isOptionalSafeString(s.contact, 120)
    ) {
      return { valid: false, error: 'One or more student entries are invalid.' };
    }
  }

  const sessions = data.sessions as Array<Record<string, unknown>>;
  for (const sess of sessions) {
    if (
      !sess ||
      typeof sess.id !== 'string' ||
      !SAFE_ID_RE.test(sess.id) ||
      typeof sess.classId !== 'string' ||
      !SAFE_ID_RE.test(sess.classId) ||
      typeof sess.date !== 'string' ||
      !DATE_RE.test(sess.date) ||
      !VALID_SESSION_STATUSES.has(String(sess.status)) ||
      !isOptionalSafeString(sess.note, 500)
    ) {
      return { valid: false, error: 'One or more session entries are invalid.' };
    }
  }

  const attendance = data.attendance as Array<Record<string, unknown>>;
  for (const a of attendance) {
    if (
      !a ||
      typeof a.id !== 'string' ||
      !SAFE_ID_RE.test(a.id) ||
      typeof a.classId !== 'string' ||
      !SAFE_ID_RE.test(a.classId) ||
      typeof a.studentId !== 'string' ||
      !SAFE_ID_RE.test(a.studentId) ||
      typeof a.date !== 'string' ||
      !DATE_RE.test(a.date) ||
      !VALID_ATTENDANCE_STATUSES.has(String(a.status)) ||
      !isOptionalSafeString(a.reason, 80) ||
      !isOptionalSafeString(a.note, 500) ||
      (a.minutesLate !== undefined &&
        a.minutesLate !== null &&
        (typeof a.minutesLate !== 'number' || !Number.isFinite(a.minutesLate) || a.minutesLate < 0 || a.minutesLate > 600))
    ) {
      return { valid: false, error: 'One or more attendance entries are invalid.' };
    }
  }

  const permissions = data.permissions as Array<Record<string, unknown>>;
  for (const p of permissions) {
    if (
      !p ||
      typeof p.id !== 'string' ||
      !SAFE_ID_RE.test(p.id) ||
      typeof p.classId !== 'string' ||
      !SAFE_ID_RE.test(p.classId) ||
      typeof p.studentId !== 'string' ||
      !SAFE_ID_RE.test(p.studentId) ||
      typeof p.startDate !== 'string' ||
      !DATE_RE.test(p.startDate) ||
      typeof p.endDate !== 'string' ||
      !DATE_RE.test(p.endDate) ||
      !isOptionalSafeString(p.reason, 80) ||
      !isOptionalSafeString(p.note, 500)
    ) {
      return { valid: false, error: 'One or more permission entries are invalid.' };
    }
  }

  const monthLocks = data.monthLocks as Array<Record<string, unknown>>;
  for (const m of monthLocks) {
    if (
      !m ||
      typeof m.month !== 'string' ||
      !MONTH_RE.test(m.month) ||
      typeof m.locked !== 'boolean'
    ) {
      return { valid: false, error: 'One or more month lock entries are invalid.' };
    }
  }

  // Strip any PIN fields from incoming backup so restore can never overwrite local PIN
  const sanitized = stripPinFromSnapshot(data as unknown as DatabaseSnapshot);
  return { valid: true, snapshot: sanitized };
}
