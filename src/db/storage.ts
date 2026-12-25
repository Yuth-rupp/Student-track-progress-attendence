import {
  AppSettings,
  AttendanceRecord,
  ClassRecord,
  DatabaseSnapshot,
  MonthLockRecord,
  PermissionRecord,
  SessionRecord,
  StudentRecord,
} from '../types/models';
import { expandDateRange, getLocalTimestamp, isDateInRange } from '../utils/date';
import { makeAttendanceId, makeSessionId } from '../utils/attendance';
import { buildDemoData, createDefaultSettings } from './demoData';

const DB_NAME = 'rollcall_attendance_db';
const DB_VERSION = 1;

const STORES = {
  settings: 'settings',
  classes: 'classes',
  students: 'students',
  sessions: 'sessions',
  attendance: 'attendance',
  permissions: 'permissions',
  monthLocks: 'monthLocks',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.classes)) {
        db.createObjectStore(STORES.classes, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.students)) {
        const s = db.createObjectStore(STORES.students, { keyPath: 'id' });
        s.createIndex('by_class', 'classId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.sessions)) {
        const s = db.createObjectStore(STORES.sessions, { keyPath: 'id' });
        s.createIndex('by_class', 'classId', { unique: false });
        s.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.attendance)) {
        const s = db.createObjectStore(STORES.attendance, { keyPath: 'id' });
        s.createIndex('by_class_date', ['classId', 'date'], { unique: false });
        s.createIndex('by_student', 'studentId', { unique: false });
        s.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.permissions)) {
        const s = db.createObjectStore(STORES.permissions, { keyPath: 'id' });
        s.createIndex('by_class', 'classId', { unique: false });
        s.createIndex('by_student', 'studentId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.monthLocks)) {
        db.createObjectStore(STORES.monthLocks, { keyPath: 'month' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  return reqToPromise(tx.objectStore(storeName).getAll() as IDBRequest<T[]>);
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await txDone(tx);
}

async function putManyInStore<T>(storeName: string, values: T[]): Promise<void> {
  if (values.length === 0) return;
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const val of values) {
    store.put(val);
  }
  await txDone(tx);
}

async function deleteFromStore(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await txDone(tx);
}

export const storage = {
  /** Initializes the DB and seeds demo data on very first launch. */
  async initialize(): Promise<DatabaseSnapshot> {
    const db = await openDB();
    const tx = db.transaction(STORES.settings, 'readonly');
    const existingSettings = await reqToPromise(
      tx.objectStore(STORES.settings).get('app') as IDBRequest<AppSettings | undefined>,
    );

    if (!existingSettings) {
      const settings = createDefaultSettings(false);
      try {
        if (localStorage.getItem('rollcall_lang') === 'en') settings.language = 'en';
      } catch {
        // storage unavailable: keep default language
      }
      const writeTx = db.transaction(STORES.settings, 'readwrite');
      writeTx.objectStore(STORES.settings).put(settings);
      await txDone(writeTx);
    }

    return this.getSnapshot();
  },

  async getSnapshot(): Promise<DatabaseSnapshot> {
    const [settingsList, classes, students, sessions, attendance, permissions, monthLocks] =
      await Promise.all([
        getAllFromStore<AppSettings>(STORES.settings),
        getAllFromStore<ClassRecord>(STORES.classes),
        getAllFromStore<StudentRecord>(STORES.students),
        getAllFromStore<SessionRecord>(STORES.sessions),
        getAllFromStore<AttendanceRecord>(STORES.attendance),
        getAllFromStore<PermissionRecord>(STORES.permissions),
        getAllFromStore<MonthLockRecord>(STORES.monthLocks),
      ]);

    const settings = settingsList[0] || createDefaultSettings(false);
    return {
      settings,
      classes: classes.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.name.localeCompare(b.name)),
      students: students.sort((a, b) => a.name.localeCompare(b.name)),
      sessions,
      attendance,
      permissions,
      monthLocks,
    };
  },

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const updated: AppSettings = { ...settings, id: 'app', updatedAt: getLocalTimestamp() };
    await putInStore(STORES.settings, updated);
    return updated;
  },

  async saveClass(cls: ClassRecord): Promise<void> {
    await putInStore(STORES.classes, cls);
  },

  /** Deletes a class along with its students, sessions, attendance, and permissions. */
  async deleteClass(classId: string): Promise<void> {
    const db = await openDB();
    const snap = await this.getSnapshot();
    const tx = db.transaction(
      [STORES.classes, STORES.students, STORES.sessions, STORES.attendance, STORES.permissions],
      'readwrite',
    );
    tx.objectStore(STORES.classes).delete(classId);
    for (const s of snap.students.filter((x) => x.classId === classId)) {
      tx.objectStore(STORES.students).delete(s.id);
    }
    for (const sess of snap.sessions.filter((x) => x.classId === classId)) {
      tx.objectStore(STORES.sessions).delete(sess.id);
    }
    for (const a of snap.attendance.filter((x) => x.classId === classId)) {
      tx.objectStore(STORES.attendance).delete(a.id);
    }
    for (const p of snap.permissions.filter((x) => x.classId === classId)) {
      tx.objectStore(STORES.permissions).delete(p.id);
    }
    await txDone(tx);
  },

  async saveStudent(student: StudentRecord): Promise<void> {
    await putInStore(STORES.students, student);
  },

  async saveStudentsBulk(students: StudentRecord[]): Promise<void> {
    await putManyInStore(STORES.students, students);
  },

  /** Deletes a student along with their attendance and pre-logged permissions. */
  async deleteStudent(studentId: string): Promise<void> {
    const db = await openDB();
    const snap = await this.getSnapshot();
    const tx = db.transaction([STORES.students, STORES.attendance, STORES.permissions], 'readwrite');
    tx.objectStore(STORES.students).delete(studentId);
    for (const a of snap.attendance.filter((x) => x.studentId === studentId)) {
      tx.objectStore(STORES.attendance).delete(a.id);
    }
    for (const p of snap.permissions.filter((x) => x.studentId === studentId)) {
      tx.objectStore(STORES.permissions).delete(p.id);
    }
    await txDone(tx);
  },

  async saveSession(session: SessionRecord): Promise<void> {
    await putInStore(STORES.sessions, session);
  },

  async deleteSession(classId: string, date: string): Promise<void> {
    await deleteFromStore(STORES.sessions, makeSessionId(classId, date));
  },

  async saveAttendance(record: AttendanceRecord): Promise<void> {
    await putInStore(STORES.attendance, record);
  },

  async saveAttendanceBulk(records: AttendanceRecord[]): Promise<void> {
    await putManyInStore(STORES.attendance, records);
  },

  async deleteAttendance(id: string): Promise<void> {
    await deleteFromStore(STORES.attendance, id);
  },

  /**
   * Saves a pre-logged permission and returns the newly auto-filled attendance records
   * for dates in [startDate, endDate] that don't already have an explicit attendance record.
   */
  async savePermissionAndSync(
    perm: PermissionRecord,
    existingAttendance: AttendanceRecord[],
    existingSessions: SessionRecord[],
  ): Promise<AttendanceRecord[]> {
    const db = await openDB();
    const dates = expandDateRange(perm.startDate, perm.endDate);
    const existingIds = new Set(existingAttendance.map((a) => a.id));
    const skippedDates = new Set(
      existingSessions
        .filter((s) => s.classId === perm.classId && (s.status === 'cancelled' || s.status === 'holiday'))
        .map((s) => s.date),
    );

    const created: AttendanceRecord[] = [];
    const nowTs = getLocalTimestamp();

    for (const date of dates) {
      if (skippedDates.has(date)) continue;
      const attId = makeAttendanceId(perm.classId, date, perm.studentId);
      if (existingIds.has(attId)) continue;

      created.push({
        id: attId,
        classId: perm.classId,
        studentId: perm.studentId,
        date,
        status: 'permission',
        reason: perm.reason,
        note: perm.note,
        minutesLate: null,
        sourcePermissionId: perm.id,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    const tx = db.transaction([STORES.permissions, STORES.attendance], 'readwrite');
    tx.objectStore(STORES.permissions).put(perm);
    for (const a of created) {
      tx.objectStore(STORES.attendance).put(a);
    }
    await txDone(tx);

    return created;
  },

  /**
   * Automatically applies any active pre-logged permissions covering (classId, date)
   * where an active student does not yet have an attendance record.
   */
  async applyPermissionsForDate(
    classId: string,
    date: string,
    students: StudentRecord[],
    existingAttendance: AttendanceRecord[],
    permissions: PermissionRecord[],
    sessions: SessionRecord[],
  ): Promise<AttendanceRecord[]> {
    const session = sessions.find((s) => s.classId === classId && s.date === date);
    if (session?.status === 'cancelled' || session?.status === 'holiday') {
      return [];
    }

    const activeStudentIds = new Set(
      students.filter((s) => s.classId === classId && !s.archived).map((s) => s.id),
    );
    const existingIds = new Set(existingAttendance.map((a) => a.id));
    const nowTs = getLocalTimestamp();

    const toCreate: AttendanceRecord[] = [];
    for (const perm of permissions) {
      if (perm.classId !== classId) continue;
      if (!isDateInRange(date, perm.startDate, perm.endDate)) continue;
      if (!activeStudentIds.has(perm.studentId)) continue;
      const id = makeAttendanceId(classId, date, perm.studentId);
      if (existingIds.has(id)) continue;

      existingIds.add(id);
      toCreate.push({
        id,
        classId,
        studentId: perm.studentId,
        date,
        status: 'permission',
        reason: perm.reason,
        note: perm.note,
        minutesLate: null,
        sourcePermissionId: perm.id,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }

    if (toCreate.length > 0) {
      await putManyInStore(STORES.attendance, toCreate);
    }
    return toCreate;
  },

  async deletePermission(permissionId: string): Promise<void> {
    await deleteFromStore(STORES.permissions, permissionId);
  },

  async saveMonthLock(lock: MonthLockRecord): Promise<void> {
    await putInStore(STORES.monthLocks, lock);
  },

  async replaceAllData(snapshot: DatabaseSnapshot): Promise<DatabaseSnapshot> {
    const db = await openDB();
    const tx = db.transaction(
      [
        STORES.settings,
        STORES.classes,
        STORES.students,
        STORES.sessions,
        STORES.attendance,
        STORES.permissions,
        STORES.monthLocks,
      ],
      'readwrite',
    );
    tx.objectStore(STORES.classes).clear();
    tx.objectStore(STORES.students).clear();
    tx.objectStore(STORES.sessions).clear();
    tx.objectStore(STORES.attendance).clear();
    tx.objectStore(STORES.permissions).clear();
    tx.objectStore(STORES.monthLocks).clear();

    tx.objectStore(STORES.settings).put({
      ...snapshot.settings,
      id: 'app',
      updatedAt: getLocalTimestamp(),
    });
    for (const c of snapshot.classes) tx.objectStore(STORES.classes).put(c);
    for (const s of snapshot.students) tx.objectStore(STORES.students).put(s);
    for (const sess of snapshot.sessions) tx.objectStore(STORES.sessions).put(sess);
    for (const a of snapshot.attendance) tx.objectStore(STORES.attendance).put(a);
    for (const p of snapshot.permissions) tx.objectStore(STORES.permissions).put(p);
    for (const m of snapshot.monthLocks) tx.objectStore(STORES.monthLocks).put(m);
    await txDone(tx);
    return this.getSnapshot();
  },

  /** Clears all classes, students, sessions, attendance, permissions, and monthLocks, keeping user preferences. */
  async clearAllDataKeepPreferences(currentSettings: AppSettings): Promise<DatabaseSnapshot> {
    const db = await openDB();
    const tx = db.transaction(
      [
        STORES.settings,
        STORES.classes,
        STORES.students,
        STORES.sessions,
        STORES.attendance,
        STORES.permissions,
        STORES.monthLocks,
      ],
      'readwrite',
    );
    tx.objectStore(STORES.classes).clear();
    tx.objectStore(STORES.students).clear();
    tx.objectStore(STORES.sessions).clear();
    tx.objectStore(STORES.attendance).clear();
    tx.objectStore(STORES.permissions).clear();
    tx.objectStore(STORES.monthLocks).clear();

    const freshSettings: AppSettings = {
      ...currentSettings,
      schoolName: currentSettings.demoSeeded ? '' : currentSettings.schoolName,
      teacherName: currentSettings.demoSeeded ? '' : currentSettings.teacherName,
      demoSeeded: false,
      updatedAt: getLocalTimestamp(),
    };
    tx.objectStore(STORES.settings).put(freshSettings);
    await txDone(tx);
    return this.getSnapshot();
  },

  /** Re-seeds demo data into an empty workspace. */
  async loadDemoData(currentSettings: AppSettings): Promise<DatabaseSnapshot> {
    const db = await openDB();
    const demo = buildDemoData(new Date());
    const tx = db.transaction(
      [
        STORES.settings,
        STORES.classes,
        STORES.students,
        STORES.sessions,
        STORES.attendance,
        STORES.permissions,
        STORES.monthLocks,
      ],
      'readwrite',
    );
    tx.objectStore(STORES.classes).clear();
    tx.objectStore(STORES.students).clear();
    tx.objectStore(STORES.sessions).clear();
    tx.objectStore(STORES.attendance).clear();
    tx.objectStore(STORES.permissions).clear();
    tx.objectStore(STORES.monthLocks).clear();

    const updatedSettings: AppSettings = {
      ...currentSettings,
      schoolName: currentSettings.schoolName || 'Sunrise Community School',
      teacherName: currentSettings.teacherName || 'Sreyneang Pich',
      demoSeeded: true,
      updatedAt: getLocalTimestamp(),
    };
    tx.objectStore(STORES.settings).put(updatedSettings);
    for (const c of demo.classes) tx.objectStore(STORES.classes).put(c);
    for (const s of demo.students) tx.objectStore(STORES.students).put(s);
    for (const sess of demo.sessions) tx.objectStore(STORES.sessions).put(sess);
    for (const a of demo.attendance) tx.objectStore(STORES.attendance).put(a);
    for (const p of demo.permissions) tx.objectStore(STORES.permissions).put(p);
    await txDone(tx);
    return this.getSnapshot();
  },
};
