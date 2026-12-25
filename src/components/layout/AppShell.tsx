import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  Cloud,
  CloudOff,
  FileBarChart2,
  GraduationCap,
  HardDrive,
  Loader2,
  Lock,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { ActiveTab, Language, SyncStatus, ThemeMode } from '../../types/models';
import { t } from '../../i18n/translations';
import {
  hasInstallBannerShownThisSession,
  InstallAppBanner,
  isInstallBannerDismissed,
  markInstallBannerShownThisSession,
  PWAInstallButton,
} from '../ui/PWAInstallButton';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  lang: Language;
  theme: ThemeMode;
  schoolName: string;
  syncStatus: SyncStatus;
  privacyBlur: boolean;
  hasPin: boolean;
  floatingCtaVisible?: boolean;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onTogglePrivacy: () => void;
  onLockNow: () => void;
  children: React.ReactNode;
}

const SyncStatusIndicator: React.FC<{
  status: SyncStatus;
  lang: Language;
  compact?: boolean;
}> = ({ status, lang, compact = false }) => {
  if (status === 'syncing') {
    const label = t(lang, compact ? 'syncSyncingShort' : 'syncSyncing');
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-primary whitespace-nowrap shrink-0 leading-snug">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'synced') {
    const label = t(lang, compact ? 'syncSyncedShort' : 'syncSynced');
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--rc-present-ink)] whitespace-nowrap shrink-0 leading-snug">
        <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'offline') {
    const label = t(lang, compact ? 'syncOfflineShort' : 'syncOffline');
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--rc-late-ink)] whitespace-nowrap shrink-0 leading-snug">
        <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'error') {
    const label = t(lang, compact ? 'syncErrorShort' : 'syncError');
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--rc-absent-ink)] whitespace-nowrap shrink-0 leading-snug">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  const label = t(lang, compact ? 'syncLocalShort' : 'syncLocal');
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted whitespace-nowrap shrink-0 leading-snug">
      <HardDrive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  lang,
  theme,
  schoolName,
  syncStatus,
  hasPin,
  floatingCtaVisible = false,
  onToggleLanguage,
  onToggleTheme,
  onLockNow,
  children,
}) => {
  // Show the install banner at most ONCE per session (and never again once dismissed).
  const [bannerEligibleTab, setBannerEligibleTab] = useState<ActiveTab | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => isInstallBannerDismissed());
  const sessionBannerClaimedRef = useRef<boolean>(hasInstallBannerShownThisSession());

  useEffect(() => {
    if (bannerDismissed) return;
    if (activeTab === 'today' || activeTab === 'settings') return;
    if (!sessionBannerClaimedRef.current) {
      sessionBannerClaimedRef.current = true;
      markInstallBannerShownThisSession();
      setBannerEligibleTab(activeTab);
    } else if (bannerEligibleTab && bannerEligibleTab !== activeTab) {
      // Once user navigates away from the single screen where the banner appeared, hide it
      setBannerEligibleTab(null);
    }
  }, [activeTab, bannerDismissed, bannerEligibleTab]);

  const showInstallBannerHere = !bannerDismissed && bannerEligibleTab === activeTab;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'today', label: t(lang, 'navToday'), icon: CalendarCheck2 },
    { id: 'progress', label: t(lang, 'navProgress'), icon: BarChart3 },
    { id: 'reports', label: t(lang, 'navReports'), icon: FileBarChart2 },
    { id: 'classes', label: t(lang, 'navClasses'), icon: GraduationCap },
    { id: 'settings', label: t(lang, 'navSettings'), icon: Settings },
  ];

  const activeIdx = Math.max(0, navItems.findIndex((i) => i.id === activeTab));

  return (
    <div className="min-h-dvh bg-bg text-ink flex overflow-x-clip">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 md:left-0 bg-surface border-r border-border z-30">
        <div className="px-5 py-5 border-b border-border space-y-3">
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            className="flex items-center gap-3 text-left w-full min-h-[48px] rounded-[12px]"
          >
            <div className="w-10 h-10 rounded-[14px] bg-primary text-primary-ink flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-lg font-extrabold text-ink leading-tight truncate">
                {t(lang, 'appName')}
              </div>
              <div className="text-xs text-muted truncate leading-snug">
                {schoolName || t(lang, 'appSubtitle')}
              </div>
            </div>
          </button>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <SyncStatusIndicator status={syncStatus} lang={lang} />
            {hasPin && (
              <button
                type="button"
                onClick={onLockNow}
                aria-label={t(lang, 'lockNow')}
                title={t(lang, 'lockNow')}
                className="min-h-[48px] min-w-[48px] -mr-2 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-surface-2 transition-colors shrink-0"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5" aria-label={t(lang, 'primaryNavLabel')}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[48px] px-4 rounded-full flex items-center gap-3 text-sm font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary-soft text-primary border border-primary/25 font-extrabold'
                    : 'text-muted hover:bg-surface-2 hover:text-ink border border-transparent'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <PWAInstallButton lang={lang} variant="sidebar" />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-label={t(lang, 'toggleLanguage')}
              className="btn-base btn-secondary min-h-[48px] text-xs font-extrabold whitespace-nowrap px-2"
            >
              {lang === 'en' ? 'ខ្មែរ' : 'EN'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? t(lang, 'themeDark') : t(lang, 'themeLight')}
              className="btn-base btn-secondary min-h-[48px] text-xs font-bold whitespace-nowrap px-2"
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{theme === 'light' ? t(lang, 'themeDark') : t(lang, 'themeLight')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 md:pl-64 print:pl-0 flex flex-col">
        {/* Clean Solid Mobile Header: Logo + Sync Status + max 2 actions */}
        <header className="no-print md:hidden sticky top-0 z-30 solid-nav-bar border-b border-border safe-pt">
          <div className="h-[var(--rc-header-h)] px-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onSelectTab('today')}
                className="flex items-center gap-2 min-w-0 min-h-[48px] rounded-[12px]"
                aria-label={t(lang, 'appName')}
              >
                <div className="w-8 h-8 rounded-[10px] bg-primary text-primary-ink flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="font-display text-base font-extrabold text-ink truncate">
                  {t(lang, 'appName')}
                </span>
              </button>
              <span className="text-border select-none" aria-hidden="true">
                ·
              </span>
              <SyncStatusIndicator status={syncStatus} lang={lang} compact />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onToggleLanguage}
                aria-label={t(lang, 'toggleLanguage')}
                className="min-h-[48px] min-w-[48px] px-3 rounded-full bg-surface-2 border border-border text-xs font-extrabold text-ink whitespace-nowrap transition-colors active:scale-95"
              >
                {lang === 'en' ? 'ខ្មែរ' : 'EN'}
              </button>
              {hasPin ? (
                <button
                  type="button"
                  onClick={onLockNow}
                  aria-label={t(lang, 'lockNow')}
                  title={t(lang, 'lockNow')}
                  className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-ink hover:bg-surface-2 transition-colors active:scale-95"
                >
                  <Lock className="w-4.5 h-4.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'light' ? t(lang, 'themeDark') : t(lang, 'themeLight')}
                  title={theme === 'light' ? t(lang, 'themeDark') : t(lang, 'themeLight')}
                  className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-ink hover:bg-surface-2 transition-colors active:scale-95"
                >
                  {theme === 'light' ? (
                    <Moon className="w-4.5 h-4.5" aria-hidden="true" />
                  ) : (
                    <Sun className="w-4.5 h-4.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>
        </header>

        <main
          className={`flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-2 md:pt-6 ${
            floatingCtaVisible ? 'main-safe-pb-cta' : 'main-safe-pb'
          }`}
        >
          {showInstallBannerHere && (
            <InstallAppBanner
              lang={lang}
              onDismiss={() => {
                setBannerDismissed(true);
                setBannerEligibleTab(null);
              }}
            />
          )}
          {children}
        </main>
      </div>

      {/* Solid Opaque Mobile Bottom Navigation Bar */}
      <nav
        aria-label={t(lang, 'mobileNavLabel')}
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 solid-nav-bar border-t border-border safe-pb"
      >
        <div className="relative grid grid-cols-5 h-[var(--rc-bottom-nav-h)]">
          {/* Calm sliding primary-soft indicator (lime/pink reserved for celebrations) */}
          <div
            aria-hidden="true"
            className="absolute top-1.5 w-1/5 flex justify-center pointer-events-none transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ transform: `translateX(${activeIdx * 100}%)` }}
          >
            <div className="w-12 h-7 rounded-full bg-primary-soft border border-primary/25" />
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative z-10 flex flex-col items-center justify-center gap-0.5 px-0.5 min-h-[48px] transition-colors ${
                  active ? 'text-primary' : 'text-muted hover:text-ink'
                }`}
              >
                <span className="h-7 flex items-center justify-center">
                  <Icon
                    className={`w-5 h-5 ${active ? 'stroke-[2.4] text-primary' : 'stroke-[1.9]'}`}
                    aria-hidden="true"
                  />
                </span>
                <span
                  className={`text-[12px] leading-tight truncate max-w-full ${
                    active ? 'font-extrabold text-primary' : 'font-semibold text-muted'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
