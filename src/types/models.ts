export type Language = 'en' | 'km';
export type ThemeMode = 'light' | 'dark';

export type AttendanceStatus = 'present' | 'late' | 'permission' | 'absent';
export type SessionStatus = 'active' | 'cancelled' | 'holiday';

export type ReasonKey = 'sick' | 'family' | 'traffic' | 'personal' | 'no_notice';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export const CLASS_COLORS = [
  '#6C3BFF', // Grape (primary)
  '#FF6FB5', // Bubblegum pop
  '#22C55E', // Present green
  '#38BDF8', // Sky permission
  '#F59E0B', // Warm amber
  '#FF5A5F', // Coral absent
  '#8B5CF6', // Soft violet
  '#14B8A6', // Teal
] as const;

export interface AppSettings {
  id: 'app';
  schemaVersion: number;
  schoolName: string;
  teacherName: string;
  theme: ThemeMode;
  language: Language;
  followUpTemplateEn: string;
  followUpTemplateKh: string;
  pinHash: string | null;
  pinSalt: string | null;
  pinLength: number;
  autoLockMinutes: number;
  privacyBlur: boolean;
  lastBackupAt: string | null;
  demoSeeded: boolean;
  onboardingCompleted?: boolean;
  updatedAt: string;
}

export interface ClassRecord {
  id: string;
  name: string;
  color: string;
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  meetingDays: number[];
  /** Local 24h time "HH:mm" */
  startTime: string;
  /** Local 24h time "HH:mm" */
  endTime: string;
  /** Term management: archived classes hide from Today while keeping reports */
  archived?: boolean;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentRecord {
  id: string;
  classId: string;
  name: string;
  nickname: string;
  studentCode: string;
  contact: string;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  /** Composite key: `${classId}_${date}` */
  id: string;
  classId: string;
  /** Device local date "YYYY-MM-DD" */
  date: string;
  status: SessionStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  /** Composite key: `${classId}_${date}_${studentId}` */
  id: string;
  classId: string;
  studentId: string;
  /** Device local date "YYYY-MM-DD" */
  date: string;
  status: AttendanceStatus;
  reason: string | null;
  note: string;
  minutesLate: number | null;
  sourcePermissionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PermissionRecord {
  id: string;
  classId: string;
  studentId: string;
  /** Inclusive local date "YYYY-MM-DD" */
  startDate: string;
  /** Inclusive local date "YYYY-MM-DD" */
  endDate: string;
  reason: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthLockRecord {
  /** Primary key: "YYYY-MM" */
  month: string;
  locked: boolean;
  lockedAt: string | null;
}

export interface DatabaseSnapshot {
  settings: AppSettings;
  classes: ClassRecord[];
  students: StudentRecord[];
  sessions: SessionRecord[];
  attendance: AttendanceRecord[];
  permissions: PermissionRecord[];
  monthLocks: MonthLockRecord[];
}

export type ActiveTab = 'today' | 'progress' | 'reports' | 'classes' | 'settings';
