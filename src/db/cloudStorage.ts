import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AppSettings,
  AttendanceRecord,
  ClassRecord,
  DatabaseSnapshot,
  MonthLockRecord,
  PermissionRecord,
  SessionRecord,
  StudentRecord,
  SyncStatus,
} from '../types/models';
import { firebaseDb } from './firebase';
import { createDefaultSettings, buildDemoData } from './demoData';
import { expandDateRange, getLocalTimestamp } from '../utils/date';
import { makeAttendanceId, makeSessionId } from '../utils/attendance';

function getDbOrThrow() {
  if (!firebaseDb) throw new Error('Firebase Firestore is not configured.');
  return firebaseDb;
}

function userCol(uid: string, name: string) {
  return collection(getDbOrThrow(), 'users', uid, name);
}

function userDoc(uid: string, colName: string, docId: string) {
  return doc(getDbOrThrow(), 'users', uid, colName, docId);
}

async function commitBatchedWrites(
  ops: Array<{ type: 'set'; ref: ReturnType<typeof userDoc>; data: object } | { type: 'delete'; ref: ReturnType<typeof userDoc> }>,
): Promise<void> {
  const db = getDbOrThrow();
  const CHUNK_SIZE = 420;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

export interface CloudSyncCallbacks {
  onSnapshot: (snapshot: DatabaseSnapshot) => void;
  onSyncStatus: (status: SyncStatus) => void;
  onError: (message: string) => void;
}

export function subscribeUserData(uid: string, callbacks: CloudSyncCallbacks): () => void {
  const db = getDbOrThrow();

  const state: DatabaseSnapshot = {
    settings: createDefaultSettings(false),
    classes: [],
    students: [],
    sessions: [],
    attendance: [],
    permissions: [],
    monthLocks: [],
  };

  const loaded = {
    settings: false,
    classes: false,
    students: false,
    sessions: false,
    attendance: false,
    permissions: false,
    monthLocks: false,
  };

  const meta = new Map<string, { fromCache: boolean; hasPendingWrites: boolean }>();

  const emitSync = () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      callbacks.onSyncStatus('offline');
      return;
    }
    let anyPending = false;
    let allCached = true;
    for (const m of meta.values()) {
      if (m.hasPendingWrites) anyPending = true;
      if (!m.fromCache) allCached = false;
    }
    if (anyPending) {
      callbacks.onSyncStatus('syncing');
    } else if (meta.size > 0 && allCached) {
      callbacks.onSyncStatus('offline');
    } else {
      callbacks.onSyncStatus('synced');
    }
  };

  const emitDataIfReady = () => {
    if (Object.values(loaded).every(Boolean)) {
      callbacks.onSnapshot({
        settings: { ...state.settings },
        classes: [...state.classes].sort(
          (a, b) => a.startTime.localeCompare(b.startTime) || a.name.localeCompare(b.name),
        ),
        students: [...state.students].sort((a, b) => a.name.localeCompare(b.name)),
        sessions: [...state.sessions],
        attendance: [...state.attendance],
        permissions: [...state.permissions],
        monthLocks: [...state.monthLocks],
      });
    }
    emitSync();
  };

  const handleErr = (err: unknown) => {
    callbacks.onSyncStatus(navigator.onLine ? 'error' : 'offline');
    const msg = err instanceof Error ? err.message : 'Cloud sync error';
    callbacks.onError(msg);
  };

  const unsubs = [
    onSnapshot(
      doc(db, 'users', uid, 'settings', 'app'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('settings', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        if (snap.exists()) {
          state.settings = { ...createDefaultSettings(false), ...(snap.data() as Partial<AppSettings>), id: 'app' };
        }
        loaded.settings = true;
        emitDataIfReady();
      },
      handleErr,
    ),
    onSnapshot(
      userCol(uid, 'classes'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('classes', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        state.classes = snap.docs.map((d) => d.data() as ClassRecord);
        loaded.classes = true;
        emitDataIfReady();
      },
      handleErr,
    ),
    onSnapshot(
      userCol(uid, 'students'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('students', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        state.students = snap.docs.map((d) => d.data() as StudentRecord);
        loaded.students = true;
        emitDataIfReady();
      },
      handleErr,
    ),
    onSnapshot(
      userCol(uid, 'sessions'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('sessions', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        state.sessions = snap.docs.map((d) => d.data() as SessionRecord);
        loaded.sessions = true;
        emitDataIfReady();
      },
      handleErr,
    ),
    onSnapshot(
      userCol(uid, 'attendance'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('attendance', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        state.attendance = snap.docs.map((d) => d.data() as AttendanceRecord);
        loaded.attendance = true;
        emitDataIfReady();
      },
      handleErr,
    ),
    onSnapshot(
      userCol(uid, 'permissions'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('permissions', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        state.permissions = snap.docs.map((d) => d.data() as PermissionRecord);
        loaded.permissions = true;
        emitDataIfReady();
      },
      handleErr,
    ),
    onSnapshot(
      userCol(uid, 'monthLocks'),
      { includeMetadataChanges: true },
      (snap) => {
        meta.set('monthLocks', {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
        state.monthLocks = snap.docs.map((d) => d.data() as MonthLockRecord);
        loaded.monthLocks = true;
        emitDataIfReady();
      },
      handleErr,
    ),
  ];

  const onOnline = () => emitSync();
  const onOffline = () => callbacks.onSyncStatus('offline');
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);

  return () => {
    for (const u of unsubs) u();
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}

export const cloudStorage = {
  async saveSettings(uid: string, settings: AppSettings): Promise<void> {
    const payload: AppSettings = { ...settings, id: 'app', updatedAt: getLocalTimestamp() };
    await setDoc(userDoc(uid, 'settings', 'app'), payload);
  },

  async saveClass(uid: string, cls: ClassRecord): Promise<void> {
    await setDoc(userDoc(uid, 'classes', cls.id), cls);
  },

  async deleteClass(uid: string, classId: string, snap: DatabaseSnapshot): Promise<void> {
    const ops: Array<{ type: 'delete'; ref: ReturnType<typeof userDoc> }> = [
      { type: 'delete', ref: userDoc(uid, 'classes', classId) },
    ];
    for (const s of snap.students.filter((x) => x.classId === classId)) {
      ops.push({ type: 'delete', ref: userDoc(uid, 'students', s.id) });
    }
    for (const sess of snap.sessions.filter((x) => x.classId === classId)) {
      ops.push({ type: 'delete', ref: userDoc(uid, 'sessions', sess.id) });
    }
    for (const a of snap.attendance.filter((x) => x.classId === classId)) {
      ops.push({ type: 'delete', ref: userDoc(uid, 'attendance', a.id) });
    }
    for (const p of snap.permissions.filter((x) => x.classId === classId)) {
      ops.push({ type: 'delete', ref: userDoc(uid, 'permissions', p.id) });
    }
    await commitBatchedWrites(ops);
  },

  async saveStudent(uid: string, student: StudentRecord): Promise<void> {
    await setDoc(userDoc(uid, 'students', student.id), student);
  },

  async saveStudentsBulk(uid: string, students: StudentRecord[]): Promise<void> {
    await commitBatchedWrites(
      students.map((s) => ({ type: 'set' as const, ref: userDoc(uid, 'students', s.id), data: s })),
    );
  },

  async deleteStudent(uid: string, studentId: string, snap: DatabaseSnapshot): Promise<void> {
    const ops: Array<{ type: 'delete'; ref: ReturnType<typeof userDoc> }> = [
      { type: 'delete', ref: userDoc(uid, 'students', studentId) },
    ];
    for (const a of snap.attendance.filter((x) => x.studentId === studentId)) {
      ops.push({ type: 'delete', ref: userDoc(uid, 'attendance', a.id) });
    }
    for (const p of snap.permissions.filter((x) => x.studentId === studentId)) {
      ops.push({ type: 'delete', ref: userDoc(uid, 'permissions', p.id) });
    }
    await commitBatchedWrites(ops);
  },

  async saveSession(uid: string, session: SessionRecord): Promise<void> {
    await setDoc(userDoc(uid, 'sessions', session.id), session);
  },

  async deleteSession(uid: string, classId: string, date: string): Promise<void> {
    await deleteDoc(userDoc(uid, 'sessions', makeSessionId(classId, date)));
  },

  async saveAttendance(uid: string, record: AttendanceRecord): Promise<void> {
    await setDoc(userDoc(uid, 'attendance', record.id), record);
  },

  async saveAttendanceBulk(uid: string, records: AttendanceRecord[]): Promise<void> {
    await commitBatchedWrites(
      records.map((r) => ({ type: 'set' as const, ref: userDoc(uid, 'attendance', r.id), data: r })),
    );
  },

  async deleteAttendance(uid: string, id: string): Promise<void> {
    await deleteDoc(userDoc(uid, 'attendance', id));
  },

  async savePermissionAndSync(
    uid: string,
    perm: PermissionRecord,
    existingAttendance: AttendanceRecord[],
    existingSessions: SessionRecord[],
  ): Promise<AttendanceRecord[]> {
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

    const ops: Array<{ type: 'set'; ref: ReturnType<typeof userDoc>; data: object }> = [
      { type: 'set', ref: userDoc(uid, 'permissions', perm.id), data: perm },
      ...created.map((r) => ({
        type: 'set' as const,
        ref: userDoc(uid, 'attendance', r.id),
        data: r,
      })),
    ];
    await commitBatchedWrites(ops);
    return created;
  },

  async deletePermission(uid: string, id: string): Promise<void> {
    await deleteDoc(userDoc(uid, 'permissions', id));
  },

  async saveMonthLock(uid: string, lock: MonthLockRecord): Promise<void> {
    await setDoc(userDoc(uid, 'monthLocks', lock.month), lock);
  },

  async clearAllDataKeepPreferences(uid: string, currentSettings: AppSettings): Promise<void> {
    const cols = ['classes', 'students', 'sessions', 'attendance', 'permissions', 'monthLocks'];
    const ops: Array<{ type: 'set'; ref: ReturnType<typeof userDoc>; data: object } | { type: 'delete'; ref: ReturnType<typeof userDoc> }> = [];

    for (const name of cols) {
      const snap = await getDocs(userCol(uid, name));
      for (const d of snap.docs) {
        ops.push({ type: 'delete', ref: d.ref as ReturnType<typeof userDoc> });
      }
    }

    const freshSettings: AppSettings = {
      ...currentSettings,
      id: 'app',
      demoSeeded: false,
      onboardingCompleted: true,
      updatedAt: getLocalTimestamp(),
    };
    ops.push({ type: 'set', ref: userDoc(uid, 'settings', 'app'), data: freshSettings });
    await commitBatchedWrites(ops);
  },

  async loadDemoData(uid: string, currentSettings: AppSettings): Promise<void> {
    const demo = buildDemoData(new Date());
    const ops: Array<{ type: 'set'; ref: ReturnType<typeof userDoc>; data: object }> = [];

    const updatedSettings: AppSettings = {
      ...currentSettings,
      id: 'app',
      schoolName: currentSettings.schoolName || 'សាលារៀន ព្រះអាទិត្យរះ (Sunrise School)',
      teacherName: currentSettings.teacherName || 'ពេជ្រ ស្រីនាង (Sreyneang Pich)',
      demoSeeded: true,
      onboardingCompleted: true,
      updatedAt: getLocalTimestamp(),
    };
    ops.push({ type: 'set', ref: userDoc(uid, 'settings', 'app'), data: updatedSettings });
    for (const c of demo.classes) ops.push({ type: 'set', ref: userDoc(uid, 'classes', c.id), data: c });
    for (const s of demo.students) ops.push({ type: 'set', ref: userDoc(uid, 'students', s.id), data: s });
    for (const sess of demo.sessions) ops.push({ type: 'set', ref: userDoc(uid, 'sessions', sess.id), data: sess });
    for (const a of demo.attendance) ops.push({ type: 'set', ref: userDoc(uid, 'attendance', a.id), data: a });
    for (const p of demo.permissions) ops.push({ type: 'set', ref: userDoc(uid, 'permissions', p.id), data: p });

    await commitBatchedWrites(ops);
  },

  async replaceAllData(uid: string, snapshot: DatabaseSnapshot): Promise<void> {
    const cols: Array<{
      name: string;
      docs: Array<{ id: string; data: object }>;
    }> = [
      { name: 'classes', docs: snapshot.classes.map((c) => ({ id: c.id, data: c })) },
      { name: 'students', docs: snapshot.students.map((s) => ({ id: s.id, data: s })) },
      { name: 'sessions', docs: snapshot.sessions.map((s) => ({ id: s.id, data: s })) },
      { name: 'attendance', docs: snapshot.attendance.map((a) => ({ id: a.id, data: a })) },
      { name: 'permissions', docs: snapshot.permissions.map((p) => ({ id: p.id, data: p })) },
      { name: 'monthLocks', docs: snapshot.monthLocks.map((m) => ({ id: m.month, data: m })) },
    ];

    // Step 1: Write all incoming documents first (never wipe before new data lands)
    const writeOps: Array<{ type: 'set'; ref: ReturnType<typeof userDoc>; data: object }> = [
      {
        type: 'set',
        ref: userDoc(uid, 'settings', 'app'),
        data: { ...snapshot.settings, id: 'app', updatedAt: getLocalTimestamp() },
      },
    ];
    for (const col of cols) {
      for (const item of col.docs) {
        writeOps.push({
          type: 'set',
          ref: userDoc(uid, col.name, item.id),
          data: item.data,
        });
      }
    }
    await commitBatchedWrites(writeOps);

    // Step 2: Delete only existing docs that are not in the restored snapshot
    const deleteOps: Array<{ type: 'delete'; ref: ReturnType<typeof userDoc> }> = [];
    for (const col of cols) {
      const keepIds = new Set(col.docs.map((d) => d.id));
      const existingSnap = await getDocs(userCol(uid, col.name));
      for (const d of existingSnap.docs) {
        if (!keepIds.has(d.id)) {
          deleteOps.push({ type: 'delete', ref: d.ref as ReturnType<typeof userDoc> });
        }
      }
    }
    if (deleteOps.length > 0) {
      await commitBatchedWrites(deleteOps);
    }
  },
};
