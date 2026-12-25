import { FirebaseApp, initializeApp } from 'firebase/app';
import {
  Auth,
  EmailAuthProvider,
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  setPersistence,
} from 'firebase/auth';
import {
  Firestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const ENV_VARS = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
} as const;

const ENV_VAR_NAMES: Record<keyof typeof ENV_VARS, string> = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

export const missingFirebaseEnvVars: string[] = (
  Object.keys(ENV_VARS) as Array<keyof typeof ENV_VARS>
)
  .filter((key) => {
    const val = ENV_VARS[key];
    return !val || String(val).trim() === '';
  })
  .map((key) => ENV_VAR_NAMES[key]);

export const isFirebaseConfigured = missingFirebaseEnvVars.length === 0;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  try {
    appInstance = initializeApp({
      apiKey: String(ENV_VARS.apiKey).trim(),
      authDomain: String(ENV_VARS.authDomain).trim(),
      projectId: String(ENV_VARS.projectId).trim(),
      storageBucket: String(ENV_VARS.storageBucket).trim(),
      messagingSenderId: String(ENV_VARS.messagingSenderId).trim(),
      appId: String(ENV_VARS.appId).trim(),
    });

    authInstance = getAuth(appInstance);
    // Keep teacher signed in across sessions so she doesn't log in every morning
    void setPersistence(authInstance, browserLocalPersistence).catch(() => {
      // Non-fatal fallback
    });

    // Modern Firestore offline persistence (multi-tab IndexedDB cache)
    dbInstance = initializeFirestore(appInstance, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (err) {
    console.warn('Firebase initialization failed; local offline fallback available.', err);
    appInstance = null;
    authInstance = null;
    dbInstance = null;
  }
}

export const firebaseApp = appInstance;
export const firebaseAuth = authInstance;
export const firebaseDb = dbInstance;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code: unknown }).code);
  }
  return '';
}

export async function reauthenticateCurrentUser(password?: string): Promise<void> {
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error('Not signed in');

  const usesGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  if (usesGoogle && !password) {
    await reauthenticateWithPopup(user, googleProvider);
    return;
  }

  if (user.email && password) {
    const cred = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, cred);
    return;
  }

  await reauthenticateWithPopup(user, googleProvider);
}
