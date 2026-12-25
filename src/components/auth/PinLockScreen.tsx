import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Loader2, Lock, ShieldAlert } from 'lucide-react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';
import { generateSaltHex, hashPin, verifyPin } from '../../utils/crypto';
import { mapFirebaseAuthError } from '../../utils/authErrors';
import { reauthenticateCurrentUser } from '../../db/firebase';
import { triggerHaptic } from '../../utils/haptics';

interface PinLockScreenProps {
  mode: 'unlock' | 'setup';
  lang: Language;
  pinSalt: string | null;
  pinHash: string | null;
  isCloudSignedIn: boolean;
  onUnlock: () => void;
  onSaveNewPin: (hash: string, salt: string, length: number) => void;
  onResetPinCloud: () => void;
  onEraseLocalForgotPin: () => void;
  onCancelSetup?: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];
const PIN_ATTEMPTS_KEY = 'rollcall_pin_attempts';
const PIN_LOCKOUT_UNTIL_KEY = 'rollcall_pin_lockout_until';

const LOCKOUT_DURATIONS_MS = [
  30 * 1000,       // 5 wrong -> 30s
  60 * 1000,       // 6 wrong -> 1m
  5 * 60 * 1000,   // 7 wrong -> 5m
  15 * 60 * 1000,  // 8+ wrong -> 15m
];

function readNumber(key: string): number {
  try {
    const val = Number(localStorage.getItem(key) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function writeNumber(key: string, val: number): void {
  try {
    if (val <= 0) localStorage.removeItem(key);
    else localStorage.setItem(key, String(val));
  } catch {
    // ignore
  }
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  return `${secs}s`;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  mode,
  lang,
  pinSalt,
  pinHash,
  isCloudSignedIn,
  onUnlock,
  onSaveNewPin,
  onResetPinCloud,
  onEraseLocalForgotPin,
  onCancelSetup,
}) => {
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [lockoutUntil, setLockoutUntil] = useState<number>(() =>
    mode === 'unlock' ? readNumber(PIN_LOCKOUT_UNTIL_KEY) : 0,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [forgotOpen, setForgotOpen] = useState(false);
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');

  const remainingMs = mode === 'unlock' ? Math.max(0, lockoutUntil - nowMs) : 0;
  const isLockedOut = remainingMs > 0;

  useEffect(() => {
    if (!isLockedOut) return;
    const timer = window.setInterval(() => {
      const n = Date.now();
      setNowMs(n);
      if (n >= lockoutUntil) {
        writeNumber(PIN_LOCKOUT_UNTIL_KEY, 0);
        setLockoutUntil(0);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [isLockedOut, lockoutUntil]);

  const handleDigit = useCallback(
    (d: string) => {
      if (isLockedOut || busy) return;
      setError('');
      triggerHaptic(8);
      if (d === 'back') {
        setDigits((prev) => prev.slice(0, -1));
        return;
      }
      if (!d) return;
      setDigits((prev) => (prev.length >= 6 ? prev : prev + d));
    },
    [isLockedOut, busy],
  );

  const handleSubmit = useCallback(async () => {
    if (isLockedOut || busy) return;
    if (digits.length < 4 || digits.length > 6) {
      setError(t(lang, 'pinTooShort'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (mode === 'setup') {
        if (!firstPin) {
          setFirstPin(digits);
          setDigits('');
          return;
        }
        if (digits !== firstPin) {
          setError(t(lang, 'pinMismatch'));
          setFirstPin(null);
          setDigits('');
          return;
        }
        const salt = generateSaltHex(16);
        const hash = await hashPin(digits, salt);
        writeNumber(PIN_ATTEMPTS_KEY, 0);
        writeNumber(PIN_LOCKOUT_UNTIL_KEY, 0);
        onSaveNewPin(hash, salt, digits.length);
      } else {
        if (!pinSalt || !pinHash) {
          onUnlock();
          return;
        }
        const ok = await verifyPin(digits, pinSalt, pinHash);
        if (ok) {
          writeNumber(PIN_ATTEMPTS_KEY, 0);
          writeNumber(PIN_LOCKOUT_UNTIL_KEY, 0);
          triggerHaptic([12, 30, 12]);
          onUnlock();
        } else {
          const nextAttempts = readNumber(PIN_ATTEMPTS_KEY) + 1;
          writeNumber(PIN_ATTEMPTS_KEY, nextAttempts);
          triggerHaptic([40, 40, 40]);
          setDigits('');

          if (nextAttempts >= 5) {
            const idx = Math.min(nextAttempts - 5, LOCKOUT_DURATIONS_MS.length - 1);
            const until = Date.now() + LOCKOUT_DURATIONS_MS[idx];
            writeNumber(PIN_LOCKOUT_UNTIL_KEY, until);
            setLockoutUntil(until);
            setNowMs(Date.now());
            setError(t(lang, 'pinLockedOut', { time: formatCountdown(LOCKOUT_DURATIONS_MS[idx]) }));
          } else {
            setError(`${t(lang, 'pinIncorrect')} (${nextAttempts}/5)`);
          }
        }
      }
    } finally {
      setBusy(false);
    }
  }, [isLockedOut, busy, digits, lang, mode, firstPin, onSaveNewPin, pinSalt, pinHash, onUnlock]);

  useEffect(() => {
    if (forgotOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDigit('back');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void handleSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [forgotOpen, handleDigit, handleSubmit]);

  const handleCloudForgotPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await reauthenticateCurrentUser(reauthPassword.trim() || undefined);
      writeNumber(PIN_ATTEMPTS_KEY, 0);
      writeNumber(PIN_LOCKOUT_UNTIL_KEY, 0);
      onResetPinCloud();
    } catch (err) {
      const msg = mapFirebaseAuthError(err, lang);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleLocalErase = () => {
    if (confirmDeleteText.trim() !== 'DELETE') return;
    writeNumber(PIN_ATTEMPTS_KEY, 0);
    writeNumber(PIN_LOCKOUT_UNTIL_KEY, 0);
    onEraseLocalForgotPin();
  };

  const title =
    mode === 'setup'
      ? firstPin
        ? t(lang, 'pinConfirmTitle')
        : t(lang, 'pinCreateTitle')
      : t(lang, 'pinUnlockTitle');

  const subtitle =
    mode === 'setup'
      ? firstPin
        ? t(lang, 'pinConfirmSubtitle')
        : t(lang, 'pinCreateSubtitle')
      : t(lang, 'pinUnlockSubtitle');

  return (
    <div className="fixed inset-0 z-50 bg-bg text-ink flex flex-col items-center p-4 safe-pt safe-pb overflow-y-auto">
      <div className="w-full max-w-xs my-auto space-y-5 text-center animate-fade-up">
        <div className="w-16 h-16 rounded-[var(--rc-radius-xl)] bg-primary border-2 border-[var(--rc-outline)] shadow-[3px_3px_0px_var(--rc-shadow-ink)] text-primary-ink flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-extrabold leading-snug">{title}</h1>
          <p className="text-[15px] text-muted leading-relaxed">{subtitle}</p>
        </div>

        {forgotOpen ? (
          <div className="soft-card p-4 text-left space-y-3">
            {isCloudSignedIn ? (
              <form onSubmit={handleCloudForgotPin} className="space-y-3">
                <div className="flex items-start gap-2.5 text-primary">
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-ink leading-snug">
                      {t(lang, 'pinForgotCloudTitle')}
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      {t(lang, 'pinForgotCloudDesc')}
                    </p>
                  </div>
                </div>
                <input
                  type="password"
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder={t(lang, 'authPassword')}
                  className="input-base input-surface-2"
                />
                {error && (
                  <p className="text-xs font-bold text-[var(--rc-absent-ink)] leading-relaxed">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-base btn-primary w-full min-h-[48px] text-xs"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{t(lang, 'pinForgotCloudBtn')}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-2.5 text-[var(--rc-absent-ink)]">
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold leading-snug">
                      {t(lang, 'pinForgotLocalTitle')}
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      {t(lang, 'pinForgotLocalDesc')}
                    </p>
                  </div>
                </div>
                <input
                  type="text"
                  value={confirmDeleteText}
                  onChange={(e) => setConfirmDeleteText(e.target.value)}
                  placeholder="DELETE"
                  className="input-base input-surface-2 font-mono"
                />
                <button
                  type="button"
                  disabled={confirmDeleteText.trim() !== 'DELETE'}
                  onClick={handleLocalErase}
                  className="btn-base btn-danger w-full min-h-[48px] text-xs"
                >
                  {t(lang, 'clearAllButton')}
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setForgotOpen(false);
                setError('');
              }}
              className="btn-base btn-ghost w-full min-h-[48px] text-xs"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        ) : (
          <>
            {/* Dots display */}
            <div className="flex items-center justify-center gap-3 h-8" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <span
                  key={idx}
                  className={`w-4 h-4 rounded-full transition-transform duration-150 ${
                    idx < digits.length
                      ? 'bg-primary border-2 border-[var(--rc-outline)] scale-110'
                      : idx < 4
                        ? 'border-2 border-muted/50'
                        : 'bg-surface-2 border border-border'
                  }`}
                />
              ))}
            </div>

            {isLockedOut ? (
              <p
                role="alert"
                className="text-xs font-bold text-[var(--rc-absent-ink)] tabular-nums leading-relaxed"
              >
                {t(lang, 'pinLockedOut', { time: formatCountdown(remainingMs) })}
              </p>
            ) : (
              error && (
                <p
                  role="alert"
                  className="text-xs font-bold text-[var(--rc-absent-ink)] leading-relaxed"
                >
                  {error}
                </p>
              )
            )}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {KEYS.map((key, idx) => {
                if (key === '') return <div key={idx} />;
                if (key === 'back') {
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isLockedOut}
                      onClick={() => handleDigit('back')}
                      aria-label={t(lang, 'pinBackspace')}
                      className="soft-card min-h-[60px] rounded-[var(--rc-radius-lg)] flex items-center justify-center text-ink hover:bg-surface-2 disabled:opacity-40 active:scale-95 transition-transform"
                    >
                      <Delete className="w-5 h-5" aria-hidden="true" />
                    </button>
                  );
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isLockedOut}
                    onClick={() => handleDigit(key)}
                    className="soft-card min-h-[60px] rounded-[var(--rc-radius-lg)] font-display text-2xl font-extrabold tabular-nums text-ink hover:bg-primary-soft disabled:opacity-40 active:scale-95 transition-transform"
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={busy || isLockedOut || digits.length < 4}
              onClick={handleSubmit}
              className="btn-base btn-primary w-full min-h-[52px] text-sm"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>
                {mode === 'setup'
                  ? firstPin
                    ? t(lang, 'pinSaveBtn')
                    : t(lang, 'next')
                  : t(lang, 'confirm')}
              </span>
            </button>

            <div className="flex justify-center gap-4">
              {mode === 'unlock' && (
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="min-h-[48px] px-3 text-xs font-bold text-muted hover:text-primary"
                >
                  {t(lang, 'pinForgot')}
                </button>
              )}
              {mode === 'setup' && onCancelSetup && (
                <button
                  type="button"
                  onClick={onCancelSetup}
                  className="min-h-[48px] px-3 text-xs font-bold text-muted hover:text-ink"
                >
                  {t(lang, 'cancel')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
