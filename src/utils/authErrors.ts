import { Language } from '../types/models';
import { t } from '../i18n/translations';
import { getAuthErrorCode } from '../db/firebase';

/**
 * Maps Firebase Auth error codes to friendly EN/KH messages.
 * Never exposes raw "Firebase: Error (auth/...)" text to users.
 */
export function mapFirebaseAuthError(err: unknown, lang: Language): string {
  const code = getAuthErrorCode(err);

  if (code === 'auth/popup-closed-by-user') {
    return '';
  }

  switch (code) {
    case 'auth/popup-blocked':
    case 'auth/cancelled-popup-request':
      return t(lang, 'authPopupBlocked');
    case 'auth/configuration-not-found':
      return import.meta.env.DEV ? t(lang, 'authConfigNotFound') : t(lang, 'authSignInUnavailable');
    case 'auth/operation-not-allowed':
      return import.meta.env.DEV ? t(lang, 'authOperationNotAllowed') : t(lang, 'authSignInUnavailable');
    case 'auth/unauthorized-domain':
      return import.meta.env.DEV ? t(lang, 'authUnauthorizedDomain') : t(lang, 'authSignInUnavailable');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return t(lang, 'authInvalidCredential');
    case 'auth/user-not-found':
      return t(lang, 'authUserNotFound');
    case 'auth/email-already-in-use':
      return t(lang, 'authEmailInUse');
    case 'auth/weak-password':
      return t(lang, 'authWeakPassword');
    case 'auth/invalid-email':
      return t(lang, 'authInvalidEmail');
    case 'auth/too-many-requests':
      return t(lang, 'authTooManyRequests');
    case 'auth/network-request-failed':
      return t(lang, 'authNetworkFailed');
    case 'auth/requires-recent-login':
      return t(lang, 'authRequiresRecentLogin');
    default:
      if (code) {
        console.warn('Unhandled auth error code:', code);
      } else {
        console.warn('Unhandled auth error');
      }
      return t(lang, 'authGenericError');
  }
}

export function getPasswordStrength(password: string): 'weak' | 'medium' | 'strong' {
  if (password.length < 8) return 'weak';
  let score = 0;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score >= 3) return 'strong';
  if (score >= 1) return 'medium';
  return 'weak';
}
