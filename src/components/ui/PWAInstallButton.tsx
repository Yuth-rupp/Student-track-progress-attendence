import React, { useState } from 'react';
import {
  CalendarCheck2,
  Download,
  ExternalLink,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';
import { usePWAInstall } from '../../utils/usePWA';
import { BottomSheet } from './BottomSheet';

const BANNER_DISMISSED_KEY = 'rollcall_install_banner_dismissed';
const LEGACY_BANNER_DISMISS_KEY = 'rollcall_install_banner_dismissed_at';
const BANNER_SESSION_SHOWN_KEY = 'rollcall_install_banner_seen_session';

export function isInstallBannerDismissed(): boolean {
  try {
    if (localStorage.getItem(BANNER_DISMISSED_KEY) === '1') return true;
    // Respect legacy timestamp dismissals permanently as well
    if (localStorage.getItem(LEGACY_BANNER_DISMISS_KEY)) return true;
    return false;
  } catch {
    return false;
  }
}

export function dismissInstallBannerPermanently(): void {
  try {
    localStorage.setItem(BANNER_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function hasInstallBannerShownThisSession(): boolean {
  try {
    return sessionStorage.getItem(BANNER_SESSION_SHOWN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markInstallBannerShownThisSession(): void {
  try {
    sessionStorage.setItem(BANNER_SESSION_SHOWN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

interface InstallGuideSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  canInstall: boolean;
  isIos: boolean;
  isAndroid: boolean;
  isInAppBrowser: boolean;
  onTriggerInstall: () => Promise<void>;
}

export const InstallGuideSheet: React.FC<InstallGuideSheetProps> = ({
  open,
  onClose,
  lang,
  canInstall,
  isIos,
  isAndroid,
  isInAppBrowser,
  onTriggerInstall,
}) => {
  const showIosFirst = isIos;
  const showAndroidFirst = isAndroid;

  const renderIosSteps = () => (
    <div className="rounded-[20px] soft-surface-2 p-4 space-y-3">
      <p className="font-display text-sm font-bold text-ink flex items-center gap-2">
        <Share className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span>{t(lang, 'installIosTitle')}</span>
      </p>
      <ol className="space-y-2.5 text-[15px] text-ink/90 leading-relaxed">
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            1
          </span>
          <span className="inline-flex items-center flex-wrap gap-1">
            {t(lang, 'installIosStep1')}
            <Share className="w-4 h-4 text-primary inline-block shrink-0" aria-hidden="true" />
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            2
          </span>
          <span className="inline-flex items-center flex-wrap gap-1">
            {t(lang, 'installIosStep2')}
            <PlusSquare className="w-4 h-4 text-primary inline-block shrink-0" aria-hidden="true" />
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            3
          </span>
          <span>{t(lang, 'installIosStep3')}</span>
        </li>
      </ol>
    </div>
  );

  const renderAndroidSteps = () => (
    <div className="rounded-[20px] soft-surface-2 p-4 space-y-3">
      <p className="font-display text-sm font-bold text-ink flex items-center gap-2">
        <MoreVertical className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span>{t(lang, 'installAndroidTitle')}</span>
      </p>
      <ol className="space-y-2.5 text-[15px] text-ink/90 leading-relaxed">
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            1
          </span>
          <span>{t(lang, 'installAndroidStep1')}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            2
          </span>
          <span>{t(lang, 'installAndroidStep2')}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            3
          </span>
          <span>{t(lang, 'installAndroidStep3')}</span>
        </li>
      </ol>
    </div>
  );

  const renderDesktopSteps = () => (
    <div className="rounded-[20px] soft-surface-2 p-4 space-y-3">
      <p className="font-display text-sm font-bold text-ink flex items-center gap-2">
        <Download className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span>{t(lang, 'installDesktopTitle')}</span>
      </p>
      <ol className="space-y-2.5 text-[15px] text-ink/90 leading-relaxed">
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            1
          </span>
          <span>{t(lang, 'installDesktopStep1')}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-primary text-primary-ink text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
            2
          </span>
          <span>{t(lang, 'installDesktopStep2')}</span>
        </li>
      </ol>
    </div>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t(lang, 'installGuideTitle')}
      subtitle={t(lang, 'installGuideSubtitle')}
      closeLabel={t(lang, 'close')}
      footer={
        canInstall ? (
          <button
            type="button"
            onClick={onTriggerInstall}
            className="btn-base btn-primary w-full min-h-[48px] font-extrabold"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t(lang, 'installAppBtn')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-primary w-full min-h-[48px] font-extrabold"
          >
            {t(lang, 'installGotIt')}
          </button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3.5 p-3.5 rounded-[20px] bg-primary-soft border border-border">
          <div className="w-12 h-12 rounded-[14px] bg-primary text-primary-ink flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-extrabold text-ink leading-snug">
              {t(lang, 'appName')}
            </p>
            <p className="text-xs text-muted leading-relaxed">{t(lang, 'appSubtitle')}</p>
          </div>
        </div>

        {isInAppBrowser && (
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-[16px] bg-[var(--rc-late-soft)] text-[var(--rc-late-ink)] text-xs font-semibold leading-relaxed">
            <ExternalLink className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t(lang, 'installOpenBrowserTip')}</span>
          </div>
        )}

        {showIosFirst ? (
          <>
            {renderIosSteps()}
            {renderAndroidSteps()}
          </>
        ) : showAndroidFirst ? (
          <>
            {renderAndroidSteps()}
            {renderIosSteps()}
          </>
        ) : (
          <>
            {renderDesktopSteps()}
            {renderIosSteps()}
            {renderAndroidSteps()}
          </>
        )}
      </div>
    </BottomSheet>
  );
};

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'icon' | 'sidebar' | 'subtle' | 'primary';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  variant = 'icon',
  className = '',
}) => {
  const { canInstall, isInstalled, isIos, isAndroid, isInAppBrowser, promptInstall } =
    usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'icon' && (
        <button
          type="button"
          onClick={handleClick}
          aria-label={t(lang, 'installAppBtn')}
          title={t(lang, 'installAppBtn')}
          className={`min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full bg-primary-soft text-primary transition-colors active:scale-95 ${className}`}
        >
          <Download className="w-4.5 h-4.5" />
        </button>
      )}

      {variant === 'sidebar' && (
        <button
          type="button"
          onClick={handleClick}
          className={`btn-base btn-secondary w-full min-h-[48px] text-xs font-extrabold text-primary ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t(lang, 'installAppBtn')}</span>
        </button>
      )}

      {variant === 'subtle' && (
        <button
          type="button"
          onClick={handleClick}
          className={`btn-base btn-secondary min-h-[48px] text-xs font-bold text-primary ${className}`}
        >
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'installBannerTitle')}</span>
        </button>
      )}

      {variant === 'primary' && (
        <button
          type="button"
          onClick={handleClick}
          className={`btn-base btn-primary min-h-[48px] text-xs font-extrabold ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'installAppBtn')}</span>
        </button>
      )}

      <InstallGuideSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        lang={lang}
        canInstall={canInstall}
        isIos={isIos}
        isAndroid={isAndroid}
        isInAppBrowser={isInAppBrowser}
        onTriggerInstall={async () => {
          await promptInstall();
          setGuideOpen(false);
        }}
      />
    </>
  );
};

interface InstallAppBannerProps {
  lang: Language;
  onDismiss?: () => void;
}

export const InstallAppBanner: React.FC<InstallAppBannerProps> = ({ lang, onDismiss }) => {
  const { canInstall, isInstalled, isIos, isAndroid, isInAppBrowser, promptInstall } =
    usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => isInstallBannerDismissed());
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    dismissInstallBannerPermanently();
    onDismiss?.();
  };

  const handleInstall = async () => {
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      } else if (outcome === 'accepted') {
        handleDismiss();
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <div className="no-print mb-3 rounded-[20px] bg-primary-soft border border-border px-3.5 py-2.5 flex items-center gap-3 animate-fade-up">
        <div className="w-9 h-9 rounded-[12px] bg-primary text-white dark:text-[#11131A] flex items-center justify-center shrink-0">
          <Smartphone className="w-4.5 h-4.5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-extrabold text-ink leading-snug truncate">
            {t(lang, 'installBannerTitle')}
          </p>
          <p className="text-xs text-muted leading-relaxed hidden sm:block">
            {t(lang, 'installBannerDesc')}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleInstall}
            className="min-h-[48px] px-3.5 rounded-full bg-primary text-white dark:text-[#11131A] text-xs font-extrabold whitespace-nowrap transition-opacity hover:opacity-90"
          >
            {t(lang, 'installShortBtn')}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t(lang, 'installDismiss')}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-surface transition-colors"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      <InstallGuideSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        lang={lang}
        canInstall={canInstall}
        isIos={isIos}
        isAndroid={isAndroid}
        isInAppBrowser={isInAppBrowser}
        onTriggerInstall={async () => {
          await promptInstall();
          setGuideOpen(false);
          handleDismiss();
        }}
      />
    </>
  );
};
