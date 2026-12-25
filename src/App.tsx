import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import { AlertTriangle, CalendarCheck2, MailCheck, RefreshCw, WifiOff } from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  ClassRecord,
  DatabaseSnapshot,
  MonthLockRecord,
  PermissionRecord,
  SessionRecord,
  SessionStatus,
  StudentRecord,
  SyncStatus,
} from './types/models';
import { storage } from './db/storage';
import { cloudStorage, subscribeUserData } from './db/cloudStorage';
import { firebaseAuth, isFirebaseConfigured } from './db/firebase';
import { createDefaultSettings } from './db/demoData';
import { t } from './i18n/translations';
import {
  expandDateRange,
  generateId,
  getLocalDateStr,
  getLocalTimestamp,
} from './utils/date';
import { makeAttendanceId, makeSessionId, pickDefaultClassForDate } from './utils/attendance';
import { mergeRestoredSettingsKeepingPin } from './utils/export';
import { applyServiceWorkerUpdate } from './utils/usePWA';
import { AppShell } from './components/layout/AppShell';
import { Toast, ToastMessage } from './components/ui/Toast';
import { TodayView } from './components/today/TodayView';
import { AuthScreen } from './components/auth/AuthScreen';
import { PinLockScreen } from './components/auth/PinLockScreen';
import { WelcomeWizard } from './components/onboarding/WelcomeWizard';
import { STATUS_STYLES } from './components/ui/StatusMeta';

// Lazy-load secondary tabs so first paint stays lean, then pre-warm on idle for offline use
const loadProgressView = () => import('./components/progress/ProgressView');
const loadReportsView = () => import('./components/reports/ReportsView');
const loadClassesView = () => import('./components/classes/ClassesView');
const loadSettingsView = () => import('./components/settings/SettingsView');

const ProgressView = lazy(() =>
  loadProgressView().then((m) => ({ default: m.ProgressView })),
);
const ReportsView = lazy(() =>
  loadReportsView().then((m) => ({ default: m.ReportsView })),
);
const ClassesView = lazy(() =>
  loadClassesView().then((m) => ({ default: m.ClassesView })),
);
const SettingsView = lazy(() =>
  loadSettingsView().then((m) => ({ default: m.SettingsView })),
);

const LOCAL_MODE_PREF_KEY = 'rollcall_use_local_mode';
const LAST_ACTIVE_KEY = 'rollcall_last_active';

function TabSkeleton() {
  return (
    <div className="space-y-4 animate-pulse pb-24">
      <div className="h-9 w-44 rounded-full soft-surface-2 border border-border" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="h-14 rounded-[20px] soft-surface-2 border border-border" />
        <div className="h-14 rounded-[20px] soft-surface-2 border border-border" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="h-24 rounded-[20px] soft-surface-2 border border-border" />
        <div className="h-24 rounded-[20px] soft-surface-2 border border-border" />
        <div className="h-24 rounded-[20px] soft-surface-2 border border-border" />
      </div>
      <div className="h-56 rounded-[20px] soft-surface-2 border border-border" />
    </div>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured || !firebaseAuth);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [useLocalMode, setUseLocalMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_MODE_PREF_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [data, setData] = useState<DatabaseSnapshot>({
    settings: createDefaultSettings(false),
    classes: [],
    students: [],
    sessions: [],
    attendance: [],
    permissions: [],
    monthLocks: [],
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateStr());
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [floatingCtaVisible, setFloatingCtaVisible] = useState(false);
  const selectedDateRef = useRef<string>(selectedDate);
  const lastKnownTodayRef = useRef<string>(getLocalDateStr());
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  // Overnight midnight rollover: if the teacher left the app open on "Today", advance automatically
  useEffect(() => {
    const handleMidnightRollover = () => {
      if (document.visibilityState !== 'visible') return;
      const nowToday = getLocalDateStr();
      const prevToday = lastKnownTodayRef.current;
      if (nowToday !== prevToday) {
        lastKnownTodayRef.current = nowToday;
        if (selectedDateRef.current === prevToday) {
          selectedDateRef.current = nowToday;
          setSelectedDate(nowToday);
          setSelectedClassId(pickDefaultClassForDate(dataRef.current.classes, nowToday));
        }
      }
    };
    document.addEventListener('visibilitychange', handleMidnightRollover);
    return () => document.removeEventListener('visibilitychange', handleMidnightRollover);
  }, []);

  // PIN lock state — boot gate ensures any stored PIN locks immediately on launch/reload
  const [isLocked, setIsLocked] = useState(false);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const pinBootCheckedRef = useRef<string | null>(null);

  // Email verification banner state
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifySent, setVerifySent] = useState(false);

  // Navigation triggers for empty state buttons
  const [classesOpenNew, setClassesOpenNew] = useState(false);
  const [classesOpenId, setClassesOpenId] = useState<string | null>(null);

  // Toast state
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Latest state ref for safe optimistic rollback inside async handlers
  const dataRef = useRef<DatabaseSnapshot>(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const showToast = useCallback(
    (
      text: string,
      undoLabel?: string,
      onUndo?: () => void,
      durationMs = 3600,
      tone: 'default' | 'error' | 'success' = 'default',
    ) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), text, undoLabel, onUndo, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, durationMs);
    },
    [],
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const reportSaveError = useCallback(
    (err: unknown, retryFn: () => void, currentLang = dataRef.current.settings.language) => {
      console.warn('Storage write failed:', err);
      showToast(t(currentLang, 'saveFailedRetry'), t(currentLang, 'retry'), retryFn, 6000, 'error');
    },
    [showToast],
  );

  // Service worker update toast
  useEffect(() => {
    const onSwUpdate = () => {
      const l = dataRef.current.settings.language;
      showToast(
        t(l, 'updateAvailableText'),
        t(l, 'updateRefreshBtn'),
        () => applyServiceWorkerUpdate(),
        60000,
      );
    };
    window.addEventListener('rollcall-sw-update', onSwUpdate);
    return () => window.removeEventListener('rollcall-sw-update', onSwUpdate);
  }, [showToast]);

  // Scroll to top when switching tabs
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  // Listen to Firebase Auth state (persisted across sessions)
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      setCloudUser(user);
      if (user) {
        setUseLocalMode(false);
        try {
          localStorage.removeItem(LOCAL_MODE_PREF_KEY);
        } catch {
          // ignore
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isCloudActive = Boolean(isFirebaseConfigured && cloudUser && !useLocalMode);
  const activeUid = isCloudActive && cloudUser ? cloudUser.uid : null;

  // Subscribe to Firestore when signed in, or load IndexedDB in Local Offline Mode
  useEffect(() => {
    if (!authReady) return;

    const applyBootPinGate = (scopeKey: string, snap: DatabaseSnapshot) => {
      if (pinBootCheckedRef.current !== scopeKey) {
        pinBootCheckedRef.current = scopeKey;
        if (snap.settings.pinHash && snap.settings.pinSalt) {
          setIsLocked(true);
        }
      }
    };

    if (activeUid) {
      setLoading(true);
      setLoadError(false);
      setSyncStatus('syncing');
      const unsub = subscribeUserData(activeUid, {
        onSnapshot: (snap) => {
          applyBootPinGate(`cloud:${activeUid}`, snap);
          setData(snap);
          setSelectedClassId((curr) =>
            curr && snap.classes.some((c) => c.id === curr && !c.archived)
              ? curr
              : pickDefaultClassForDate(snap.classes, selectedDateRef.current),
          );
          setLoadError(false);
          setLoading(false);
        },
        onSyncStatus: (st) => setSyncStatus(st),
        onError: (msg) => {
          console.warn('Firestore sync notice:', msg);
        },
      });
      return unsub;
    }

    if (useLocalMode) {
      let mounted = true;
      setLoading(true);
      setLoadError(false);
      setSyncStatus('local');
      storage
        .initialize()
        .then((snap) => {
          if (!mounted) return;
          applyBootPinGate('local', snap);
          setData(snap);
          setSelectedClassId(pickDefaultClassForDate(snap.classes, selectedDateRef.current));
          setLoadError(false);
          setLoading(false);
        })
        .catch((err) => {
          console.warn('Local storage init failed:', err);
          if (mounted) {
            setLoadError(true);
            setLoading(false);
          }
        });
      return () => {
        mounted = false;
      };
    }

    pinBootCheckedRef.current = null;
    setLoadError(false);
    setLoading(false);
  }, [authReady, activeUid, useLocalMode, reloadNonce]);

  // Pre-warm all 4 lazy secondary tabs on idle so Service Worker caches them for 100% offline use
  useEffect(() => {
    if (loading || (!activeUid && !useLocalMode)) return;
    const prewarm = () => {
      void loadProgressView().catch(() => {});
      void loadReportsView().catch(() => {});
      void loadClassesView().catch(() => {});
      void loadSettingsView().catch(() => {});
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(prewarm, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timerId = window.setTimeout(prewarm, 1500);
    return () => window.clearTimeout(timerId);
  }, [loading, activeUid, useLocalMode]);

  // Sync <html> dark class, lang attribute, localStorage prefs, and mobile status-bar theme-color
  useEffect(() => {
    const root = document.documentElement;
    const isDark = data.settings.theme === 'dark';
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const nextLang = data.settings.language === 'km' ? 'km' : 'en';
    root.setAttribute('lang', nextLang);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#171B26' : '#6C3BFF');
    }

    try {
      localStorage.setItem('rollcall_theme', data.settings.theme);
      localStorage.setItem('rollcall_lang', nextLang);
    } catch {
      // ignore storage errors
    }
  }, [data.settings.theme, data.settings.language]);

  // Auto-lock timer + visibilitychange check with sessionStorage last-active timestamp
  const hasPin = Boolean(data.settings.pinHash && data.settings.pinSalt);
  useEffect(() => {
    if (!hasPin || isLocked) return;

    const writeLastActive = () => {
      try {
        sessionStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
      } catch {
        // ignore
      }
    };

    const readLastActive = () => {
      try {
        const raw = sessionStorage.getItem(LAST_ACTIVE_KEY);
        const n = raw ? Number(raw) : NaN;
        return Number.isFinite(n) ? n : Date.now();
      } catch {
        return Date.now();
      }
    };

    writeLastActive();

    const minutes = data.settings.autoLockMinutes;
    if (minutes <= 0) return;
    const timeoutMs = minutes * 60 * 1000;

    let timer = window.setTimeout(() => setIsLocked(true), timeoutMs);
    const reset = () => {
      writeLastActive();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsLocked(true), timeoutMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        writeLastActive();
      } else if (document.visibilityState === 'visible') {
        if (Date.now() - readLastActive() >= timeoutMs) {
          setIsLocked(true);
        } else {
          reset();
        }
      }
    };

    const events = ['pointerdown', 'keydown', 'scroll'];
    for (const ev of events) window.addEventListener(ev, reset, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearTimeout(timer);
      for (const ev of events) window.removeEventListener(ev, reset);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hasPin, isLocked, data.settings.autoLockMinutes]);

  // Auto-apply pre-logged permissions when viewing a class + date (both Local and Cloud)
  useEffect(() => {
    if (loading || !selectedClassId || (!activeUid && !useLocalMode)) return;
    const monthStr = selectedDate.slice(0, 7);
    if (data.monthLocks.some((m) => m.month === monthStr && m.locked)) return;

    let active = true;
    const session = data.sessions.find(
      (s) => s.classId === selectedClassId && s.date === selectedDate,
    );
    if (session?.status === 'cancelled' || session?.status === 'holiday') return;

    if (!activeUid) {
      storage
        .applyPermissionsForDate(
          selectedClassId,
          selectedDate,
          data.students,
          data.attendance,
          data.permissions,
          data.sessions,
        )
        .then((created) => {
          if (!active || created.length === 0) return;
          setData((prev) => {
            const ids = new Set(prev.attendance.map((a) => a.id));
            const fresh = created.filter((c) => !ids.has(c.id));
            if (fresh.length === 0) return prev;
            return { ...prev, attendance: [...prev.attendance, ...fresh] };
          });
        })
        .catch(() => {});
    } else {
      const activeStudentIds = new Set(
        data.students
          .filter((s) => s.classId === selectedClassId && !s.archived)
          .map((s) => s.id),
      );
      const existingIds = new Set(data.attendance.map((a) => a.id));
      const nowTs = getLocalTimestamp();
      const toCreate: AttendanceRecord[] = [];
      for (const perm of data.permissions) {
        if (perm.classId !== selectedClassId) continue;
        if (selectedDate < perm.startDate || selectedDate > perm.endDate) continue;
        if (!activeStudentIds.has(perm.studentId)) continue;
        const id = makeAttendanceId(selectedClassId, selectedDate, perm.studentId);
        if (existingIds.has(id)) continue;
        existingIds.add(id);
        toCreate.push({
          id,
          classId: selectedClassId,
          studentId: perm.studentId,
          date: selectedDate,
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
        void cloudStorage.saveAttendanceBulk(activeUid, toCreate).catch(() => {});
      }
    }
    return () => {
      active = false;
    };
  }, [
    loading,
    activeUid,
    useLocalMode,
    selectedClassId,
    selectedDate,
    data.permissions,
    data.students,
    data.sessions,
    data.monthLocks,
  ]);

  const lang = data.settings.language;

  const handleDateChange = useCallback((nextDate: string) => {
    selectedDateRef.current = nextDate;
    setSelectedDate(nextDate);
    setSelectedClassId(pickDefaultClassForDate(dataRef.current.classes, nextDate));
  }, []);

  const isSelectedMonthLocked = useMemo(() => {
    const monthStr = selectedDate.slice(0, 7);
    return data.monthLocks.some((m) => m.month === monthStr && m.locked);
  }, [data.monthLocks, selectedDate]);

  // Continue in Local Offline Mode
  const handleContinueLocal = useCallback(() => {
    try {
      localStorage.setItem(LOCAL_MODE_PREF_KEY, '1');
      localStorage.setItem('rollcall_lang', dataRef.current.settings.language);
    } catch {
      // ignore
    }
    setUseLocalMode(true);
  }, []);

  const handleSwitchToCloudAuth = useCallback(() => {
    try {
      localStorage.removeItem(LOCAL_MODE_PREF_KEY);
    } catch {
      // ignore
    }
    setUseLocalMode(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      if (firebaseAuth) {
        await signOut(firebaseAuth);
      }
      setCloudUser(null);
      setUseLocalMode(false);
      setIsLocked(false);
      pinBootCheckedRef.current = null;
    } catch (err) {
      reportSaveError(err, () => void handleSignOut());
    }
  }, [reportSaveError]);

  const handleResendVerification = useCallback(async () => {
    if (!cloudUser) return;
    setVerifyBusy(true);
    try {
      await sendEmailVerification(cloudUser);
      setVerifySent(true);
      showToast(t(lang, 'authVerifySent'), undefined, undefined, 3600, 'success');
    } catch (err) {
      reportSaveError(err, () => void handleResendVerification());
    } finally {
      setVerifyBusy(false);
    }
  }, [cloudUser, lang, showToast, reportSaveError]);

  const handleRefreshVerification = useCallback(async () => {
    if (!cloudUser) return;
    setVerifyBusy(true);
    try {
      await cloudUser.reload();
      setCloudUser(firebaseAuth?.currentUser || cloudUser);
    } catch (err) {
      console.warn('Reload user failed:', err);
    } finally {
      setVerifyBusy(false);
    }
  }, [cloudUser]);

  // Unified Settings Updater with rollback + Retry toast
  const handleUpdateSettings = useCallback(
    async (partial: Partial<AppSettings>, notify = false) => {
      const prevSettings = dataRef.current.settings;
      const next: AppSettings = {
        ...prevSettings,
        ...partial,
        id: 'app',
        updatedAt: getLocalTimestamp(),
      };
      setData((prev) => ({ ...prev, settings: next }));
      try {
        if (activeUid) {
          await cloudStorage.saveSettings(activeUid, next);
        } else {
          await storage.saveSettings(next);
        }
        if (notify) showToast(t(next.language, 'settingsSaved'), undefined, undefined, 3000, 'success');
      } catch (err) {
        setData((prev) => ({ ...prev, settings: prevSettings }));
        reportSaveError(err, () => void handleUpdateSettings(partial, notify), prevSettings.language);
      }
    },
    [activeUid, showToast, reportSaveError],
  );

  // Welcome Wizard Completion
  const handleWizardComplete = useCallback(
    async (payload: {
      schoolName: string;
      teacherName: string;
      className: string;
      color: string;
      meetingDays: number[];
      startTime: string;
      endTime: string;
      studentNames: string[];
    }) => {
      const prevSnap = dataRef.current;
      const nowTs = getLocalTimestamp();
      const nextSettings: AppSettings = {
        ...prevSnap.settings,
        schoolName: payload.schoolName.slice(0, 120),
        teacherName: payload.teacherName.slice(0, 120),
        onboardingCompleted: true,
        demoSeeded: false,
        updatedAt: nowTs,
      };
      const cls: ClassRecord = {
        id: generateId('cls'),
        name: payload.className.slice(0, 120),
        color: payload.color,
        meetingDays: payload.meetingDays,
        startTime: payload.startTime,
        endTime: payload.endTime,
        archived: false,
        archivedAt: null,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      const newStudents: StudentRecord[] = payload.studentNames.slice(0, 200).map((name) => ({
        id: generateId('stu'),
        classId: cls.id,
        name: name.slice(0, 160),
        nickname: '',
        studentCode: '',
        contact: '',
        archived: false,
        archivedAt: null,
        createdAt: nowTs,
        updatedAt: nowTs,
      }));

      setData((prev) => ({
        ...prev,
        settings: nextSettings,
        classes: [cls],
        students: newStudents,
      }));
      setSelectedClassId(cls.id);

      try {
        if (activeUid) {
          await cloudStorage.saveSettings(activeUid, nextSettings);
          await cloudStorage.saveClass(activeUid, cls);
          if (newStudents.length > 0) {
            await cloudStorage.saveStudentsBulk(activeUid, newStudents);
          }
        } else {
          await storage.saveSettings(nextSettings);
          await storage.saveClass(cls);
          if (newStudents.length > 0) {
            await storage.saveStudentsBulk(newStudents);
          }
        }
        showToast(t(lang, 'saved'), undefined, undefined, 2800, 'success');
      } catch (err) {
        setData(prevSnap);
        setSelectedClassId(prevSnap.classes.find((c) => !c.archived)?.id || null);
        reportSaveError(err, () => void handleWizardComplete(payload));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleLoadDemoData = useCallback(
    async (schoolOverride?: string, teacherOverride?: string) => {
      const baseSettings: AppSettings = {
        ...dataRef.current.settings,
        schoolName: (schoolOverride || dataRef.current.settings.schoolName).slice(0, 120),
        teacherName: (teacherOverride || dataRef.current.settings.teacherName).slice(0, 120),
        onboardingCompleted: true,
      };
      try {
        const todayNow = getLocalDateStr();
        if (activeUid) {
          await cloudStorage.loadDemoData(activeUid, baseSettings);
          setSelectedClassId(null);
        } else {
          const snap = await storage.loadDemoData(baseSettings);
          setData(snap);
          setSelectedClassId(pickDefaultClassForDate(snap.classes, todayNow));
        }
        selectedDateRef.current = todayNow;
        setSelectedDate(todayNow);
        showToast(t(baseSettings.language, 'demoLoadedDone'), undefined, undefined, 3200, 'success');
      } catch (err) {
        reportSaveError(err, () => void handleLoadDemoData(schoolOverride, teacherOverride));
      }
    },
    [activeUid, showToast, reportSaveError],
  );

  // Mark student (with rollback + retry)
  const handleMarkStudent = useCallback(
    async (args: {
      classId: string;
      studentId: string;
      date: string;
      status: AttendanceStatus;
      reason?: string | null;
      note?: string;
      minutesLate?: number | null;
      sourcePermissionId?: string | null;
      showUndoToast?: boolean;
    }) => {
      const {
        classId,
        studentId,
        date,
        status,
        reason = null,
        note = '',
        minutesLate = null,
        sourcePermissionId = null,
        showUndoToast = false,
      } = args;

      const id = makeAttendanceId(classId, date, studentId);
      const prevAttendance = dataRef.current.attendance;
      const prevRecord = prevAttendance.find((a) => a.id === id) || null;
      const nowTs = getLocalTimestamp();

      const nextRecord: AttendanceRecord = {
        id,
        classId,
        studentId,
        date,
        status,
        reason: reason ? reason.slice(0, 80) : null,
        note: note.slice(0, 500),
        minutesLate,
        sourcePermissionId,
        createdAt: prevRecord?.createdAt || nowTs,
        updatedAt: nowTs,
      };

      setData((prev) => {
        const idx = prev.attendance.findIndex((a) => a.id === id);
        const nextAtt = [...prev.attendance];
        if (idx >= 0) nextAtt[idx] = nextRecord;
        else nextAtt.push(nextRecord);
        return { ...prev, attendance: nextAtt };
      });
      setLastSavedAt(nowTs);

      try {
        if (activeUid) {
          await cloudStorage.saveAttendance(activeUid, nextRecord);
        } else {
          await storage.saveAttendance(nextRecord);
        }
      } catch (err) {
        setData((prev) => ({ ...prev, attendance: prevAttendance }));
        reportSaveError(err, () => void handleMarkStudent(args));
        return;
      }

      if (showUndoToast) {
        const stu = dataRef.current.students.find((s) => s.id === studentId);
        const label = t(lang, STATUS_STYLES[status].labelKey);
        showToast(
          t(lang, 'markedAsUndo', { name: stu?.nickname || stu?.name || '', status: label }),
          t(lang, 'undo'),
          async () => {
            try {
              if (prevRecord) {
                setData((prev) => ({
                  ...prev,
                  attendance: prev.attendance.map((a) => (a.id === id ? prevRecord : a)),
                }));
                if (activeUid) await cloudStorage.saveAttendance(activeUid, prevRecord);
                else await storage.saveAttendance(prevRecord);
              } else {
                setData((prev) => ({
                  ...prev,
                  attendance: prev.attendance.filter((a) => a.id !== id),
                }));
                if (activeUid) await cloudStorage.deleteAttendance(activeUid, id);
                else await storage.deleteAttendance(id);
              }
            } catch (err) {
              reportSaveError(err, () => void handleMarkStudent(args));
            }
          },
          4200,
        );
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleUpdateAttendanceDetails = useCallback(
    async (args: {
      classId: string;
      studentId: string;
      date: string;
      reason: string | null;
      note: string;
      minutesLate: number | null;
    }) => {
      const id = makeAttendanceId(args.classId, args.date, args.studentId);
      const prevAttendance = dataRef.current.attendance;
      const existing = prevAttendance.find((a) => a.id === id);
      if (!existing) return;
      const nowTs = getLocalTimestamp();
      const updated: AttendanceRecord = {
        ...existing,
        reason: args.reason ? args.reason.slice(0, 80) : null,
        note: args.note.slice(0, 500),
        minutesLate: args.minutesLate,
        updatedAt: nowTs,
      };
      setData((prev) => ({
        ...prev,
        attendance: prev.attendance.map((a) => (a.id === id ? updated : a)),
      }));
      setLastSavedAt(nowTs);
      try {
        if (activeUid) await cloudStorage.saveAttendance(activeUid, updated);
        else await storage.saveAttendance(updated);
      } catch (err) {
        setData((prev) => ({ ...prev, attendance: prevAttendance }));
        reportSaveError(err, () => void handleUpdateAttendanceDetails(args));
      }
    },
    [activeUid, reportSaveError],
  );

  const handleClearStudentStatus = useCallback(
    async (classId: string, studentId: string, date: string) => {
      const id = makeAttendanceId(classId, date, studentId);
      const prevAttendance = dataRef.current.attendance;
      const prevRecord = prevAttendance.find((a) => a.id === id);
      if (!prevRecord) return;
      const stu = dataRef.current.students.find((s) => s.id === studentId);
      setData((prev) => ({
        ...prev,
        attendance: prev.attendance.filter((a) => a.id !== id),
      }));
      try {
        if (activeUid) await cloudStorage.deleteAttendance(activeUid, id);
        else await storage.deleteAttendance(id);
      } catch (err) {
        setData((prev) => ({ ...prev, attendance: prevAttendance }));
        reportSaveError(err, () => void handleClearStudentStatus(classId, studentId, date));
        return;
      }

      showToast(
        t(lang, 'statusCleared', { name: stu?.nickname || stu?.name || '' }),
        t(lang, 'undo'),
        async () => {
          setData((prev) => ({ ...prev, attendance: [...prev.attendance, prevRecord] }));
          try {
            if (activeUid) await cloudStorage.saveAttendance(activeUid, prevRecord);
            else await storage.saveAttendance(prevRecord);
          } catch (err) {
            setData((prev) => ({
              ...prev,
              attendance: prev.attendance.filter((a) => a.id !== id),
            }));
            reportSaveError(err, () => void handleClearStudentStatus(classId, studentId, date));
          }
        },
      );
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleMarkAllPresent = useCallback(
    async (classId: string, date: string, unmarkedStudentIds: string[]) => {
      if (unmarkedStudentIds.length === 0) return;
      const prevAttendance = dataRef.current.attendance;
      const nowTs = getLocalTimestamp();
      const created: AttendanceRecord[] = unmarkedStudentIds.map((studentId) => ({
        id: makeAttendanceId(classId, date, studentId),
        classId,
        studentId,
        date,
        status: 'present',
        reason: null,
        note: '',
        minutesLate: null,
        sourcePermissionId: null,
        createdAt: nowTs,
        updatedAt: nowTs,
      }));
      const createdIds = new Set(created.map((r) => r.id));

      setData((prev) => ({ ...prev, attendance: [...prev.attendance, ...created] }));
      setLastSavedAt(nowTs);
      try {
        if (activeUid) await cloudStorage.saveAttendanceBulk(activeUid, created);
        else await storage.saveAttendanceBulk(created);
      } catch (err) {
        setData((prev) => ({ ...prev, attendance: prevAttendance }));
        reportSaveError(err, () => void handleMarkAllPresent(classId, date, unmarkedStudentIds));
        return;
      }

      showToast(
        t(lang, 'bulkMarkedUndo', { count: created.length }),
        t(lang, 'undo'),
        async () => {
          setData((prev) => ({
            ...prev,
            attendance: prev.attendance.filter((a) => !createdIds.has(a.id)),
          }));
          try {
            for (const rec of created) {
              if (activeUid) await cloudStorage.deleteAttendance(activeUid, rec.id);
              else await storage.deleteAttendance(rec.id);
            }
          } catch (err) {
            setData((prev) => ({ ...prev, attendance: [...prev.attendance, ...created] }));
            reportSaveError(err, () => void handleMarkAllPresent(classId, date, unmarkedStudentIds));
          }
        },
        4500,
      );
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleSetSessionStatus = useCallback(
    async (classId: string, date: string, status: SessionStatus) => {
      const id = makeSessionId(classId, date);
      const prevSessions = dataRef.current.sessions;
      const prevSession = prevSessions.find((s) => s.id === id) || null;
      const nowTs = getLocalTimestamp();

      try {
        if (status === 'active') {
          setData((prev) => ({ ...prev, sessions: prev.sessions.filter((s) => s.id !== id) }));
          if (activeUid) await cloudStorage.deleteSession(activeUid, classId, date);
          else await storage.deleteSession(classId, date);
          showToast(t(lang, 'sessionRestored'));
        } else {
          const nextSession: SessionRecord = {
            id,
            classId,
            date,
            status,
            note: '',
            createdAt: prevSession?.createdAt || nowTs,
            updatedAt: nowTs,
          };
          setData((prev) => ({
            ...prev,
            sessions: [...prev.sessions.filter((s) => s.id !== id), nextSession],
          }));
          if (activeUid) await cloudStorage.saveSession(activeUid, nextSession);
          else await storage.saveSession(nextSession);
          const label =
            status === 'holiday' ? t(lang, 'sessionHoliday') : t(lang, 'sessionCancelled');
          showToast(t(lang, 'sessionMarkedStatus', { status: label }));
        }
      } catch (err) {
        setData((prev) => ({ ...prev, sessions: prevSessions }));
        reportSaveError(err, () => void handleSetSessionStatus(classId, date, status));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleSavePermission = useCallback(
    async (payload: {
      classId: string;
      studentId: string;
      startDate: string;
      endDate: string;
      reason: string;
      note: string;
    }) => {
      const nowTs = getLocalTimestamp();
      const perm: PermissionRecord = {
        id: generateId('perm'),
        ...payload,
        reason: payload.reason.slice(0, 80),
        note: payload.note.slice(0, 500),
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      try {
        const createdAttendance = activeUid
          ? await cloudStorage.savePermissionAndSync(
              activeUid,
              perm,
              dataRef.current.attendance,
              dataRef.current.sessions,
            )
          : await storage.savePermissionAndSync(
              perm,
              dataRef.current.attendance,
              dataRef.current.sessions,
            );

        setData((prev) => ({
          ...prev,
          permissions: [...prev.permissions, perm],
          attendance: [...prev.attendance, ...createdAttendance],
        }));
        const stu = dataRef.current.students.find((s) => s.id === payload.studentId);
        const dayCount = expandDateRange(payload.startDate, payload.endDate).length;
        showToast(
          t(lang, 'permissionSaved', {
            name: stu?.nickname || stu?.name || '',
            days: dayCount,
            s: dayCount === 1 ? '' : 's',
          }),
          undefined,
          undefined,
          3600,
          'success',
        );
      } catch (err) {
        reportSaveError(err, () => void handleSavePermission(payload));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleDeletePermission = useCallback(
    async (id: string) => {
      const prevPermissions = dataRef.current.permissions;
      setData((prev) => ({ ...prev, permissions: prev.permissions.filter((p) => p.id !== id) }));
      try {
        if (activeUid) await cloudStorage.deletePermission(activeUid, id);
        else await storage.deletePermission(id);
      } catch (err) {
        setData((prev) => ({ ...prev, permissions: prevPermissions }));
        reportSaveError(err, () => void handleDeletePermission(id));
      }
    },
    [activeUid, reportSaveError],
  );

  // Class CRUD & Archive / Start New Term
  const handleSaveClass = useCallback(
    async (payload: {
      id?: string;
      name: string;
      color: string;
      meetingDays: number[];
      startTime: string;
      endTime: string;
    }) => {
      const prevClasses = dataRef.current.classes;
      const nowTs = getLocalTimestamp();
      try {
        if (payload.id) {
          const existing = prevClasses.find((c) => c.id === payload.id);
          if (!existing) return;
          const updated: ClassRecord = {
            ...existing,
            ...payload,
            name: payload.name.slice(0, 120),
            updatedAt: nowTs,
          };
          setData((prev) => ({
            ...prev,
            classes: prev.classes.map((c) => (c.id === payload.id ? updated : c)),
          }));
          if (activeUid) await cloudStorage.saveClass(activeUid, updated);
          else await storage.saveClass(updated);
        } else {
          const created: ClassRecord = {
            id: generateId('cls'),
            name: payload.name.slice(0, 120),
            color: payload.color,
            meetingDays: payload.meetingDays,
            startTime: payload.startTime,
            endTime: payload.endTime,
            archived: false,
            archivedAt: null,
            createdAt: nowTs,
            updatedAt: nowTs,
          };
          setData((prev) => ({ ...prev, classes: [...prev.classes, created] }));
          setSelectedClassId((curr) => curr || created.id);
          if (activeUid) await cloudStorage.saveClass(activeUid, created);
          else await storage.saveClass(created);
        }
        showToast(t(lang, 'saved'), undefined, undefined, 2400, 'success');
      } catch (err) {
        setData((prev) => ({ ...prev, classes: prevClasses }));
        reportSaveError(err, () => void handleSaveClass(payload));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleToggleArchiveClass = useCallback(
    async (cls: ClassRecord) => {
      const prevClasses = dataRef.current.classes;
      const nowTs = getLocalTimestamp();
      const nextArchived = !cls.archived;
      const updated: ClassRecord = {
        ...cls,
        archived: nextArchived,
        archivedAt: nextArchived ? nowTs : null,
        updatedAt: nowTs,
      };
      setData((prev) => ({
        ...prev,
        classes: prev.classes.map((c) => (c.id === cls.id ? updated : c)),
      }));
      try {
        if (activeUid) await cloudStorage.saveClass(activeUid, updated);
        else await storage.saveClass(updated);
        showToast(
          t(lang, nextArchived ? 'classArchivedSuccess' : 'classRestoredSuccess', {
            name: cls.name,
          }),
        );
      } catch (err) {
        setData((prev) => ({ ...prev, classes: prevClasses }));
        reportSaveError(err, () => void handleToggleArchiveClass(cls));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleDeleteClass = useCallback(
    async (classId: string) => {
      const prevSnap = dataRef.current;
      try {
        if (activeUid) await cloudStorage.deleteClass(activeUid, classId, prevSnap);
        else await storage.deleteClass(classId);

        setData((prev) => ({
          ...prev,
          classes: prev.classes.filter((c) => c.id !== classId),
          students: prev.students.filter((s) => s.classId !== classId),
          sessions: prev.sessions.filter((s) => s.classId !== classId),
          attendance: prev.attendance.filter((a) => a.classId !== classId),
          permissions: prev.permissions.filter((p) => p.classId !== classId),
        }));
      } catch (err) {
        reportSaveError(err, () => void handleDeleteClass(classId));
      }
    },
    [activeUid, reportSaveError],
  );

  // Student CRUD
  const handleSaveStudent = useCallback(
    async (
      classId: string,
      payload: {
        id?: string;
        name: string;
        nickname: string;
        studentCode: string;
        contact: string;
      },
    ) => {
      const prevStudents = dataRef.current.students;
      const nowTs = getLocalTimestamp();
      try {
        if (payload.id) {
          const existing = prevStudents.find((s) => s.id === payload.id);
          if (!existing) return;
          const updated: StudentRecord = {
            ...existing,
            ...payload,
            name: payload.name.slice(0, 160),
            nickname: payload.nickname.slice(0, 60),
            studentCode: payload.studentCode.slice(0, 40),
            contact: payload.contact.slice(0, 120),
            updatedAt: nowTs,
          };
          setData((prev) => ({
            ...prev,
            students: prev.students.map((s) => (s.id === payload.id ? updated : s)),
          }));
          if (activeUid) await cloudStorage.saveStudent(activeUid, updated);
          else await storage.saveStudent(updated);
        } else {
          const created: StudentRecord = {
            id: generateId('stu'),
            classId,
            name: payload.name.slice(0, 160),
            nickname: payload.nickname.slice(0, 60),
            studentCode: payload.studentCode.slice(0, 40),
            contact: payload.contact.slice(0, 120),
            archived: false,
            archivedAt: null,
            createdAt: nowTs,
            updatedAt: nowTs,
          };
          setData((prev) => ({
            ...prev,
            students: [...prev.students, created].sort((a, b) => a.name.localeCompare(b.name)),
          }));
          if (activeUid) await cloudStorage.saveStudent(activeUid, created);
          else await storage.saveStudent(created);
        }
        showToast(t(lang, 'saved'), undefined, undefined, 2400, 'success');
      } catch (err) {
        setData((prev) => ({ ...prev, students: prevStudents }));
        reportSaveError(err, () => void handleSaveStudent(classId, payload));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleBulkImportStudents = useCallback(
    async (classId: string, names: string[]) => {
      const prevStudents = dataRef.current.students;
      const nowTs = getLocalTimestamp();
      const created: StudentRecord[] = names.slice(0, 200).map((name) => ({
        id: generateId('stu'),
        classId,
        name: name.slice(0, 160),
        nickname: '',
        studentCode: '',
        contact: '',
        archived: false,
        archivedAt: null,
        createdAt: nowTs,
        updatedAt: nowTs,
      }));
      setData((prev) => ({
        ...prev,
        students: [...prev.students, ...created].sort((a, b) => a.name.localeCompare(b.name)),
      }));
      try {
        if (activeUid) await cloudStorage.saveStudentsBulk(activeUid, created);
        else await storage.saveStudentsBulk(created);
        showToast(t(lang, 'bulkImportDone', { count: created.length }), undefined, undefined, 3200, 'success');
      } catch (err) {
        setData((prev) => ({ ...prev, students: prevStudents }));
        reportSaveError(err, () => void handleBulkImportStudents(classId, names));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleToggleArchiveStudent = useCallback(
    async (student: StudentRecord) => {
      const prevStudents = dataRef.current.students;
      const nowTs = getLocalTimestamp();
      const nextArchived = !student.archived;
      const updated: StudentRecord = {
        ...student,
        archived: nextArchived,
        archivedAt: nextArchived ? nowTs : null,
        updatedAt: nowTs,
      };
      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === student.id ? updated : s)),
      }));
      try {
        if (activeUid) await cloudStorage.saveStudent(activeUid, updated);
        else await storage.saveStudent(updated);
        showToast(
          t(lang, nextArchived ? 'archivedSuccess' : 'unarchivedSuccess', {
            name: student.nickname || student.name,
          }),
        );
      } catch (err) {
        setData((prev) => ({ ...prev, students: prevStudents }));
        reportSaveError(err, () => void handleToggleArchiveStudent(student));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  const handleDeleteStudent = useCallback(
    async (studentId: string) => {
      const prevSnap = dataRef.current;
      try {
        if (activeUid) await cloudStorage.deleteStudent(activeUid, studentId, prevSnap);
        else await storage.deleteStudent(studentId);
        setData((prev) => ({
          ...prev,
          students: prev.students.filter((s) => s.id !== studentId),
          attendance: prev.attendance.filter((a) => a.studentId !== studentId),
          permissions: prev.permissions.filter((p) => p.studentId !== studentId),
        }));
      } catch (err) {
        reportSaveError(err, () => void handleDeleteStudent(studentId));
      }
    },
    [activeUid, reportSaveError],
  );

  // Month lock toggle
  const handleToggleMonthLock = useCallback(
    async (month: string, currentlyLocked: boolean) => {
      const prevLocks = dataRef.current.monthLocks;
      const next: MonthLockRecord = {
        month,
        locked: !currentlyLocked,
        lockedAt: !currentlyLocked ? getLocalTimestamp() : null,
      };
      setData((prev) => ({
        ...prev,
        monthLocks: [...prev.monthLocks.filter((m) => m.month !== month), next],
      }));
      try {
        if (activeUid) await cloudStorage.saveMonthLock(activeUid, next);
        else await storage.saveMonthLock(next);
        showToast(t(lang, next.locked ? 'monthLockedSuccess' : 'monthUnlockedSuccess', { month }));
      } catch (err) {
        setData((prev) => ({ ...prev, monthLocks: prevLocks }));
        reportSaveError(err, () => void handleToggleMonthLock(month, currentlyLocked));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  // Clear data & restore backup (preserving current device PIN on restore)
  const handleClearData = useCallback(async () => {
    try {
      if (activeUid) {
        await cloudStorage.clearAllDataKeepPreferences(activeUid, dataRef.current.settings);
      } else {
        const snap = await storage.clearAllDataKeepPreferences(dataRef.current.settings);
        setData(snap);
      }
      setSelectedClassId(null);
      setLastSavedAt(null);
      setIsLocked(false);
      showToast(t(lang, 'clearDemoDone'));
    } catch (err) {
      reportSaveError(err, () => void handleClearData());
    }
  }, [activeUid, lang, showToast, reportSaveError]);

  const handleRestoreBackup = useCallback(
    async (snap: DatabaseSnapshot) => {
      const mergedSnap: DatabaseSnapshot = {
        ...snap,
        settings: mergeRestoredSettingsKeepingPin(dataRef.current.settings, snap.settings),
      };
      try {
        if (activeUid) {
          await cloudStorage.replaceAllData(activeUid, mergedSnap);
        } else {
          const loaded = await storage.replaceAllData(mergedSnap);
          setData(loaded);
        }
        showToast(t(lang, 'backupRestored'), undefined, undefined, 3600, 'success');
      } catch (err) {
        reportSaveError(err, () => void handleRestoreBackup(snap));
      }
    },
    [activeUid, lang, showToast, reportSaveError],
  );

  // Loading state (flat Classroom Stickers splash)
  if (!authReady || (loading && (activeUid || useLocalMode))) {
    return (
      <div className="min-h-dvh bg-bg flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-muted">
          <div className="w-14 h-14 rounded-full bg-primary border-2 border-[var(--rc-outline)] text-primary-ink flex items-center justify-center">
            <CalendarCheck2 className="w-7 h-7" aria-hidden="true" />
          </div>
          <span className="font-display text-base font-extrabold text-ink">
            {t(lang, 'appName')}
          </span>
        </div>
      </div>
    );
  }

  // Load error state with clear Retry action
  if (loadError && (activeUid || useLocalMode)) {
    return (
      <div className="min-h-dvh bg-bg text-ink flex items-center justify-center p-4">
        <div className="soft-card w-full max-w-sm p-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/40 text-[var(--rc-absent-ink)] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-extrabold text-ink leading-snug">
              {t(lang, 'loadErrorTitle')}
            </h1>
            <p className="text-sm text-muted leading-relaxed">
              {t(lang, 'loadErrorDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="btn-base btn-primary w-full min-h-[48px] px-5 font-extrabold"
          >
            <RefreshCw className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
            <span>{t(lang, 'retry')}</span>
          </button>
        </div>
      </div>
    );
  }

  // Auth / Missing-Firebase-Env gate
  if (!activeUid && !useLocalMode) {
    return (
      <AuthScreen
        lang={lang}
        onToggleLanguage={() =>
          setData((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              language: prev.settings.language === 'en' ? 'km' : 'en',
            },
          }))
        }
        onContinueLocal={handleContinueLocal}
      />
    );
  }

  // PIN Lock overlay
  if (isLocked && hasPin) {
    return (
      <PinLockScreen
        mode="unlock"
        lang={lang}
        pinSalt={data.settings.pinSalt}
        pinHash={data.settings.pinHash}
        isCloudSignedIn={Boolean(activeUid)}
        onUnlock={() => setIsLocked(false)}
        onSaveNewPin={() => {}}
        onResetPinCloud={async () => {
          await handleUpdateSettings({ pinHash: null, pinSalt: null }, false);
          setIsLocked(false);
          showToast(t(lang, 'pinResetSuccess'), undefined, undefined, 3600, 'success');
        }}
        onEraseLocalForgotPin={async () => {
          await handleClearData();
          await handleUpdateSettings({ pinHash: null, pinSalt: null }, false);
        }}
      />
    );
  }

  // PIN Setup overlay
  if (pinSetupOpen) {
    return (
      <PinLockScreen
        mode="setup"
        lang={lang}
        pinSalt={null}
        pinHash={null}
        isCloudSignedIn={Boolean(activeUid)}
        onUnlock={() => {}}
        onSaveNewPin={async (hash, salt, length) => {
          await handleUpdateSettings({ pinHash: hash, pinSalt: salt, pinLength: length }, false);
          setPinSetupOpen(false);
          showToast(t(lang, 'pinSetSuccess'), undefined, undefined, 3600, 'success');
        }}
        onResetPinCloud={() => {}}
        onEraseLocalForgotPin={() => {}}
        onCancelSetup={() => setPinSetupOpen(false)}
      />
    );
  }

  const hasAnyData =
    data.classes.length > 0 || data.students.length > 0 || data.attendance.length > 0;
  const showWelcomeWizard =
    data.classes.length === 0 && !data.settings.onboardingCompleted;
  const showVerifyBanner = Boolean(isCloudActive && cloudUser && !cloudUser.emailVerified);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      lang={lang}
      theme={data.settings.theme}
      schoolName={data.settings.schoolName}
      syncStatus={syncStatus}
      privacyBlur={data.settings.privacyBlur}
      hasPin={hasPin}
      floatingCtaVisible={floatingCtaVisible}
      onToggleLanguage={() =>
        handleUpdateSettings({ language: lang === 'en' ? 'km' : 'en' }, false)
      }
      onToggleTheme={() =>
        handleUpdateSettings({ theme: data.settings.theme === 'light' ? 'dark' : 'light' }, false)
      }
      onTogglePrivacy={() =>
        handleUpdateSettings({ privacyBlur: !data.settings.privacyBlur }, false)
      }
      onLockNow={() => setIsLocked(true)}
    >
      {/* Gentle sync issue notice */}
      {syncStatus === 'error' && (
        <div
          role="alert"
          className="no-print mb-4 rounded-[20px] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/40 p-3.5 flex items-start gap-2.5"
        >
          <WifiOff className="w-4.5 h-4.5 text-[var(--rc-absent-ink)] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs font-bold text-[var(--rc-absent-ink)] leading-relaxed">
            {t(lang, 'syncErrorBanner')}
          </p>
        </div>
      )}

      {/* Gentle email verification banner */}
      {showVerifyBanner && cloudUser && (
        <div className="no-print mb-4 rounded-[20px] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/40 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <MailCheck className="w-5 h-5 text-[var(--rc-late-ink)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[var(--rc-late-ink)]">
                {t(lang, 'authVerifyBannerTitle')}
              </p>
              <p className="text-xs text-ink/80 leading-relaxed break-words">
                {t(lang, 'authVerifyBannerDesc', { email: cloudUser.email || '' })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={verifyBusy || verifySent}
              onClick={handleResendVerification}
              className="min-h-[48px] px-3.5 rounded-full bg-surface border border-border text-ink text-xs font-extrabold disabled:opacity-60 transition-colors active:scale-95"
            >
              {verifySent ? t(lang, 'authVerifySent') : t(lang, 'authVerifyResend')}
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={handleRefreshVerification}
              aria-label={t(lang, 'authVerifyRefresh')}
              className="min-h-[48px] px-3.5 rounded-full bg-primary text-primary-ink text-xs font-extrabold inline-flex items-center gap-1 transition-colors active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
              <span>{t(lang, 'authVerifyRefresh')}</span>
            </button>
          </div>
        </div>
      )}

      {showWelcomeWizard ? (
        <WelcomeWizard
          lang={lang}
          initialSchoolName={data.settings.schoolName}
          initialTeacherName={data.settings.teacherName}
          onComplete={handleWizardComplete}
          onLoadSampleData={handleLoadDemoData}
        />
      ) : (
        <>
          {activeTab === 'today' && (
            <TodayView
              lang={lang}
              classes={data.classes}
              students={data.students}
              sessions={data.sessions}
              attendance={data.attendance}
              permissions={data.permissions}
              monthLocks={data.monthLocks}
              selectedDate={selectedDate}
              onDateChange={handleDateChange}
              selectedClassId={selectedClassId}
              onSelectClass={setSelectedClassId}
              lastSavedAt={lastSavedAt}
              isMonthLocked={isSelectedMonthLocked}
              privacyBlur={data.settings.privacyBlur}
              onMarkStudent={handleMarkStudent}
              onUpdateAttendanceDetails={handleUpdateAttendanceDetails}
              onClearStudentStatus={handleClearStudentStatus}
              onMarkAllPresent={handleMarkAllPresent}
              onSetSessionStatus={handleSetSessionStatus}
              onSavePermission={handleSavePermission}
              onDeletePermission={handleDeletePermission}
              onNavigateToClasses={(openNew = false, openClassId) => {
                setClassesOpenNew(openNew);
                setClassesOpenId(openClassId || null);
                setActiveTab('classes');
              }}
              onLoadDemoData={() => handleLoadDemoData()}
              onFloatingCtaChange={setFloatingCtaVisible}
            />
          )}

          {activeTab === 'progress' && (
            <Suspense fallback={<TabSkeleton />}>
              <ProgressView
                lang={lang}
                classes={data.classes}
                students={data.students}
                sessions={data.sessions}
                attendance={data.attendance}
                templateEn={data.settings.followUpTemplateEn}
                templateKh={data.settings.followUpTemplateKh}
                privacyBlur={data.settings.privacyBlur}
                onNotify={(msg) => showToast(msg)}
                onGoToToday={() => setActiveTab('today')}
                onGoToClasses={() => setActiveTab('classes')}
              />
            </Suspense>
          )}

          {activeTab === 'reports' && (
            <Suspense fallback={<TabSkeleton />}>
              <ReportsView
                lang={lang}
                settings={data.settings}
                classes={data.classes}
                students={data.students}
                sessions={data.sessions}
                attendance={data.attendance}
                monthLocks={data.monthLocks}
                privacyBlur={data.settings.privacyBlur}
                onToggleMonthLock={handleToggleMonthLock}
                onNotify={(msg) => showToast(msg)}
                onGoToToday={() => setActiveTab('today')}
                onGoToClasses={() => setActiveTab('classes')}
              />
            </Suspense>
          )}

          {activeTab === 'classes' && (
            <Suspense fallback={<TabSkeleton />}>
              <ClassesView
                lang={lang}
                classes={data.classes}
                students={data.students}
                sessions={data.sessions}
                attendance={data.attendance}
                permissions={data.permissions}
                monthLocks={data.monthLocks}
                privacyBlur={data.settings.privacyBlur}
                initialOpenNewClass={classesOpenNew}
                initialClassId={classesOpenId}
                onConsumeInitialTriggers={() => {
                  setClassesOpenNew(false);
                  setClassesOpenId(null);
                }}
                onSaveClass={handleSaveClass}
                onToggleArchiveClass={handleToggleArchiveClass}
                onDeleteClass={handleDeleteClass}
                onSaveStudent={handleSaveStudent}
                onBulkImportStudents={handleBulkImportStudents}
                onToggleArchiveStudent={handleToggleArchiveStudent}
                onDeleteStudent={handleDeleteStudent}
                onSavePermission={handleSavePermission}
                onDeletePermission={handleDeletePermission}
              />
            </Suspense>
          )}

          {activeTab === 'settings' && (
            <Suspense fallback={<TabSkeleton />}>
              <SettingsView
                settings={data.settings}
                snapshot={data}
                hasAnyData={hasAnyData}
                cloudUserEmail={cloudUser?.email || null}
                onUpdateSettings={handleUpdateSettings}
                onOpenPinSetup={() => setPinSetupOpen(true)}
                onLockNow={() => setIsLocked(true)}
                onRemovePin={async () => {
                  await handleUpdateSettings({ pinHash: null, pinSalt: null }, false);
                  showToast(t(lang, 'pinRemovedSuccess'));
                }}
                onClearData={handleClearData}
                onLoadDemoData={() => handleLoadDemoData()}
                onRestoreBackup={handleRestoreBackup}
                onSignOut={handleSignOut}
                onSwitchToCloudAuth={handleSwitchToCloudAuth}
                onNotify={(msg, tone) => showToast(msg, undefined, undefined, 3600, tone)}
              />
            </Suspense>
          )}
        </>
      )}

      <Toast
        toast={toast}
        onDismiss={dismissToast}
        elevated={activeTab === 'today' && floatingCtaVisible}
        dismissLabel={t(lang, 'close')}
      />
    </AppShell>
  );
}
