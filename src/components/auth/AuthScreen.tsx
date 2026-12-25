import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import {
  AlertCircle,
  CalendarCheck2,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  Loader2,
  Mail,
} from 'lucide-react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';
import { getPasswordStrength, mapFirebaseAuthError } from '../../utils/authErrors';
import { copyToClipboard } from '../../utils/export';
import {
  firebaseAuth,
  googleProvider,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
} from '../../db/firebase';
import { PWAInstallButton } from '../ui/PWAInstallButton';

export function isInAppBrowser(userAgent?: string): boolean {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent || ''
        : '';
  return /Telegram|FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(ua);
}

interface AuthScreenProps {
  lang: Language;
  onToggleLanguage: () => void;
  onContinueLocal: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  onToggleLanguage,
  onContinueLocal,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  const strength = getPasswordStrength(password);
  const isDev = import.meta.env.DEV;
  const inAppBrowser = isInAppBrowser();

  const handleCopyLink = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (!url) return;
    const ok = await copyToClipboard(url);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseAuth) return;
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (mode === 'signup' && password.length < 8) {
      setError(t(lang, 'authWeakPassword'));
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      } else {
        const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
        void sendEmailVerification(cred.user).catch(() => {
          // Non-fatal: user can resend from the banner inside the app
        });
      }
    } catch (err) {
      const msg = mapFirebaseAuthError(err, lang);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!firebaseAuth) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await signInWithPopup(firebaseAuth, googleProvider);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, lang);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!firebaseAuth || !email.trim()) {
      setError(t(lang, 'authEnterEmailFirst'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim());
      setInfo(t(lang, 'authPasswordResetSent'));
    } catch (err) {
      const msg = mapFirebaseAuthError(err, lang);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const strengthColor =
    strength === 'strong'
      ? 'bg-[var(--rc-present)]'
      : strength === 'medium'
        ? 'bg-[var(--rc-late)]'
        : 'bg-[var(--rc-absent)]';
  const strengthLabel =
    strength === 'strong'
      ? t(lang, 'authStrengthStrong')
      : strength === 'medium'
        ? t(lang, 'authStrengthMedium')
        : t(lang, 'authStrengthWeak');
  const strengthWidth =
    strength === 'strong' ? 'w-full' : strength === 'medium' ? 'w-2/3' : 'w-1/3';

  return (
    <div className="min-h-dvh bg-bg text-ink flex flex-col items-center p-4 safe-pt safe-pb overflow-y-auto">
      <div className="w-full max-w-md my-auto space-y-4 animate-fade-up">
        {/* Top brand + language switch */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-primary border-2 border-[var(--rc-outline)] shadow-[2px_2px_0px_var(--rc-shadow-ink)] text-primary-ink flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xl font-extrabold leading-snug">
                {t(lang, 'appName')}
              </div>
              <div className="text-xs text-muted leading-snug">{t(lang, 'appSubtitle')}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={t(lang, 'toggleLanguage')}
            className="btn-base btn-secondary min-h-[48px] px-4 text-xs shrink-0"
          >
            {lang === 'en' ? 'ខ្មែរ' : 'EN'}
          </button>
        </div>

        {/* Missing Firebase config fallback screen */}
        {!isFirebaseConfigured || !firebaseAuth ? (
          <div className="soft-card p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-[var(--rc-radius-md)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/35 text-[var(--rc-late-ink)] flex items-center justify-center shrink-0">
                <CloudOff className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <h1 className="font-display text-xl font-extrabold text-ink leading-snug">
                  {t(lang, 'authWelcomeFriendly')}
                </h1>
                <p className="text-[15px] text-muted leading-relaxed">
                  {t(lang, 'authSetupProdDesc')}
                </p>
              </div>
            </div>

            {isDev && missingFirebaseEnvVars.length > 0 && (
              <div className="rounded-[var(--rc-radius-lg)] bg-surface-2 border border-border p-3.5 space-y-1.5">
                <p className="text-xs font-bold text-ink">{t(lang, 'authSetupDevNote')}</p>
                <ul className="text-xs font-mono text-muted space-y-0.5 break-all">
                  {missingFirebaseEnvVars.map((name) => (
                    <li key={name}>· {name}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={onContinueLocal}
              className="btn-base btn-primary w-full min-h-[52px] px-5 text-[15px] font-extrabold"
            >
              <HardDrive className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'authContinueLocal')}</span>
            </button>
          </div>
        ) : (
          /* Real Firebase Email/Password + Google Sign-In */
          <div className="soft-card p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-extrabold text-ink leading-snug">
                {t(lang, 'authWelcomeFriendly')}
              </h1>
              <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'authSubtitle')}</p>
            </div>

            {inAppBrowser && (
              <div
                role="alert"
                className="rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/45 p-3.5 space-y-2.5"
              >
                <div className="flex items-start gap-2.5 text-[var(--rc-late-ink)]">
                  <ExternalLink className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold leading-snug">
                      {t(lang, 'inAppBrowserWarning')}
                    </p>
                    <p className="text-xs text-ink/85 leading-relaxed">
                      {t(lang, 'inAppBrowserHint')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="btn-base btn-primary w-full min-h-[48px] px-4 text-xs font-extrabold"
                >
                  {linkCopied ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{linkCopied ? t(lang, 'copiedShort') : t(lang, 'copyLink')}</span>
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 px-3.5 py-3 rounded-[var(--rc-radius-lg)] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/35 text-[var(--rc-absent-ink)] text-xs font-bold leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="flex items-start gap-2.5 px-3.5 py-3 rounded-[var(--rc-radius-lg)] bg-[var(--rc-present-soft)] border border-[var(--rc-present)]/35 text-[var(--rc-present-ink)] text-xs font-bold leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{info}</span>
              </div>
            )}

            {/* Mode switch */}
            <div className="segmented-control grid-cols-2">
              <button
                type="button"
                aria-pressed={mode === 'signin'}
                onClick={() => {
                  setMode('signin');
                  setError('');
                }}
                className={`segmented-tab ${mode === 'signin' ? 'segmented-tab-active' : ''}`}
              >
                {t(lang, 'authSignIn')}
              </button>
              <button
                type="button"
                aria-pressed={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`segmented-tab ${mode === 'signup' ? 'segmented-tab-active' : ''}`}
              >
                {t(lang, 'authCreateAccount')}
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-bold text-ink">
                  {t(lang, 'authEmail')}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  maxLength={160}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-base input-surface-2"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-bold text-ink">
                  {t(lang, 'authPassword')}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? 8 : 6}
                    maxLength={128}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-base input-surface-2 pr-13"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? t(lang, 'authHidePassword') : t(lang, 'authShowPassword')
                    }
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-muted hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {mode === 'signup' && (
                  <div className="pt-1 space-y-1">
                    <div className="h-1.5 rounded-full bg-surface-2 border border-border overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${password ? strengthColor : ''} ${password ? strengthWidth : 'w-0'}`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-muted">{t(lang, 'authPasswordMinHint')}</span>
                      {password && <span className="text-ink font-bold">{strengthLabel}</span>}
                    </div>
                  </div>
                )}
              </div>

              {mode === 'signin' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="min-h-[48px] px-2 text-xs font-bold text-primary hover:underline"
                  >
                    {t(lang, 'authForgotPassword')}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn-base btn-primary w-full min-h-[52px] px-5 text-sm"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {mode === 'signin' ? t(lang, 'authSignIn') : t(lang, 'authCreateAccount')}
                </span>
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs font-semibold text-muted">
              <div className="h-px flex-1 bg-border" />
              <span>{t(lang, 'authOr')}</span>
              <div className="h-px flex-1 bg-border" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="btn-base btn-secondary w-full min-h-[48px] px-4 text-sm"
            >
              <span>{t(lang, 'authContinueGoogle')}</span>
            </button>

            <button
              type="button"
              onClick={onContinueLocal}
              className="btn-base btn-ghost w-full min-h-[48px] px-4 text-xs"
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'authContinueLocal')}</span>
            </button>
          </div>
        )}

        <div className="flex justify-center pt-1">
          <PWAInstallButton lang={lang} variant="subtle" />
        </div>
      </div>
    </div>
  );
};
