import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Database,
  Download,
  Globe,
  Lock,
  LogOut,
  MessageSquareText,
  Moon,
  RotateCcw,
  School,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppSettings,
  DatabaseSnapshot,
  Language,
  ThemeMode,
} from '../../types/models';
import { t } from '../../i18n/translations';
import { daysSinceTimestamp, formatDisplayDate } from '../../utils/date';
import {
  MAX_BACKUP_BYTES,
  stripPinFromSnapshot,
  triggerFileDownload,
  validateBackupJson,
} from '../../utils/export';
import { usePWAInstall } from '../../utils/usePWA';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  snapshot: DatabaseSnapshot;
  hasAnyData: boolean;
  cloudUserEmail: string | null;
  onUpdateSettings: (partial: Partial<AppSettings>, showToast?: boolean) => void;
  onOpenPinSetup: () => void;
  onLockNow: () => void;
  onRemovePin: () => void;
  onClearData: () => void;
  onLoadDemoData: () => void;
  onRestoreBackup: (snap: DatabaseSnapshot) => void;
  onSignOut: () => void;
  onSwitchToCloudAuth: () => void;
  onNotify: (msg: string, tone?: 'default' | 'error' | 'success') => void;
}

interface CollapsibleSectionProps {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  indicator?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  id,
  title,
  subtitle,
  icon,
  indicator,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = `${id}-panel`;

  return (
    <section className="soft-card overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[60px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface-2/60 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-[var(--rc-radius-md)] bg-primary-soft text-primary flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="font-display text-base font-extrabold text-ink leading-snug">
                {title}
              </h2>
              {indicator}
            </div>
            {subtitle && (
              <p className="text-xs text-muted leading-relaxed truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-5 h-5 text-muted shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-primary' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={contentId}
          className="px-4 sm:px-5 pb-5 pt-3.5 border-t border-border space-y-4"
        >
          {children}
        </div>
      )}
    </section>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  snapshot,
  hasAnyData,
  cloudUserEmail,
  onUpdateSettings,
  onOpenPinSetup,
  onLockNow,
  onRemovePin,
  onClearData,
  onLoadDemoData,
  onRestoreBackup,
  onSignOut,
  onSwitchToCloudAuth,
  onNotify,
}) => {
  const lang = settings.language;
  const { isInstalled } = usePWAInstall();

  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [teacherName, setTeacherName] = useState(settings.teacherName);
  const [templateEn, setTemplateEn] = useState(settings.followUpTemplateEn);
  const [templateKh, setTemplateKh] = useState(settings.followUpTemplateKh);
  const [savedFlash, setSavedFlash] = useState(false);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmRemovePinOpen, setConfirmRemovePinOpen] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<DatabaseSnapshot | null>(null);
  const [activeMsgField, setActiveMsgField] = useState<'km' | 'en'>(() =>
    lang === 'km' ? 'km' : 'en',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const khTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const enTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setSchoolName(settings.schoolName);
    setTeacherName(settings.teacherName);
    setTemplateEn(settings.followUpTemplateEn);
    setTemplateKh(settings.followUpTemplateKh);
  }, [
    settings.schoolName,
    settings.teacherName,
    settings.followUpTemplateEn,
    settings.followUpTemplateKh,
  ]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(
      {
        schoolName: schoolName.trim().slice(0, 120),
        teacherName: teacherName.trim().slice(0, 120),
      },
      true,
    );
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
  };

  const handleSaveTemplates = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(
      {
        followUpTemplateEn: templateEn.trim().slice(0, 1000),
        followUpTemplateKh: templateKh.trim().slice(0, 1000),
      },
      true,
    );
  };

  const downloadSafetyBackup = (prefix = 'rollcall-safety-backup') => {
    const safeSnap = stripPinFromSnapshot(snapshot);
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      data: safeSnap,
    };
    triggerFileDownload(
      `${prefix}-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
  };

  const handleExportJson = () => {
    downloadSafetyBackup('rollcall-backup');
    onUpdateSettings({ lastBackupAt: new Date().toISOString() }, false);
    onNotify(t(lang, 'backupExported'), 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      onNotify(t(lang, 'backupInvalid', { reason: 'File exceeds 10 MB limit' }), 'error');
      return;
    }
    const text = await file.text();
    const res = validateBackupJson(text);
    if (!res.valid || !res.snapshot) {
      onNotify(t(lang, 'backupInvalid', { reason: res.error || 'Unknown format' }), 'error');
      return;
    }
    setPendingRestore(res.snapshot);
  };

  const handleConfirmedRestore = () => {
    if (!pendingRestore) return;
    if (hasAnyData) {
      downloadSafetyBackup('rollcall-pre-restore');
      onNotify(t(lang, 'backupSafetyDownloaded'));
    }
    onRestoreBackup(pendingRestore);
    setPendingRestore(null);
  };

  const handleConfirmedClear = () => {
    if (hasAnyData) {
      downloadSafetyBackup('rollcall-pre-clear');
      onNotify(t(lang, 'backupSafetyDownloaded'));
    }
    onClearData();
  };

  const insertMessageChip = (token: string) => {
    const isKh = activeMsgField === 'km';
    const ref = isKh ? khTextareaRef.current : enTextareaRef.current;
    const current = isKh ? templateKh : templateEn;
    const setter = isKh ? setTemplateKh : setTemplateEn;

    if (ref && typeof ref.selectionStart === 'number' && typeof ref.selectionEnd === 'number') {
      const start = ref.selectionStart;
      const end = ref.selectionEnd;
      const next = `${current.slice(0, start)}${token}${current.slice(end)}`.slice(0, 1000);
      setter(next);
      window.requestAnimationFrame(() => {
        ref.focus();
        const cursor = start + token.length;
        ref.setSelectionRange(cursor, cursor);
      });
    } else {
      const needsSpace = current.length > 0 && !/\s$/.test(current);
      setter(`${current}${needsSpace ? ' ' : ''}${token}`.slice(0, 1000));
    }
  };

  const renderMessagePreview = (raw: string, isKh: boolean) => {
    const sampleStudent = isKh ? 'សុខ ដារ៉ា' : 'Sok Dara';
    const sampleClass = isKh ? 'អង់គ្លេស កម្រិត ៤' : 'Morning English Level 4';
    return raw
      .replace(/\{studentName\}/g, sampleStudent)
      .replace(/\{className\}/g, sampleClass)
      .replace(/\{absences\}/g, '3')
      .replace(/\{lates\}/g, '2');
  };

  const daysSinceBackup = daysSinceTimestamp(settings.lastBackupAt);
  const showBackupReminder =
    !cloudUserEmail && hasAnyData && (daysSinceBackup === null || daysSinceBackup >= 7);

  const hasPin = Boolean(settings.pinHash && settings.pinSalt);
  const showDangerZone = hasPin || hasAnyData;

  const profileSummary = [settings.schoolName, settings.teacherName].filter(Boolean).join(' · ');

  return (
    <div className="max-w-3xl space-y-4 animate-fade-up">
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink leading-snug">
          {t(lang, 'settingsTitle')}
        </h1>
        <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'settingsSubtitle')}</p>
      </header>

      {/* Group 1: Account & App Install (open by default) */}
      <CollapsibleSection
        id="settings-account"
        title={t(lang, 'accountSection')}
        subtitle={cloudUserEmail || undefined}
        icon={<Cloud className="w-5 h-5" aria-hidden="true" />}
        defaultOpen
      >
        {cloudUserEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted">{t(lang, 'signedInAs')}</p>
              <p className="text-[15px] font-bold text-ink break-all">{cloudUserEmail}</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="btn-base btn-secondary min-h-[48px] px-4 text-xs"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'signOut')}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'localModeActive')}</p>
            <button
              type="button"
              onClick={onSwitchToCloudAuth}
              className="btn-base min-h-[48px] px-4 bg-primary-soft border border-primary/30 text-primary text-xs"
            >
              <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'signInWithCloud')}</span>
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-[200px] flex-1">
            <Smartphone className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink">{t(lang, 'installAppTitle')}</p>
              <p className="text-xs text-muted leading-relaxed">
                {isInstalled ? t(lang, 'installAppReady') : t(lang, 'installAppDesc')}
              </p>
            </div>
          </div>
          {!isInstalled && <PWAInstallButton lang={lang} variant="subtle" />}
        </div>
      </CollapsibleSection>

      {/* Group 2: Appearance & Language (open by default — moved from mobile header) */}
      <CollapsibleSection
        id="settings-appearance"
        title={t(lang, 'appearanceSection')}
        icon={<Globe className="w-5 h-5" aria-hidden="true" />}
        defaultOpen
      >
        <div className="space-y-2">
          <span className="block text-xs font-bold text-ink">{t(lang, 'themeLabel')}</span>
          <div className="grid grid-cols-2 gap-2.5">
            {(['light', 'dark'] as ThemeMode[]).map((mode) => {
              const active = settings.theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ theme: mode }, false)}
                  className={`btn-base min-h-[48px] px-4 text-sm ${
                    active
                      ? 'bg-primary-soft text-primary border-2 border-primary font-extrabold'
                      : 'btn-secondary'
                  }`}
                >
                  {mode === 'light' ? (
                    <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{t(lang, mode === 'light' ? 'themeLight' : 'themeDark')}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold text-ink">{t(lang, 'languageLabel')}</span>
          <div className="grid grid-cols-2 gap-2.5">
            {(['km', 'en'] as Language[]).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ language: code }, false)}
                  className={`btn-base min-h-[48px] px-4 text-sm ${
                    active
                      ? 'bg-primary-soft text-primary border-2 border-primary font-extrabold'
                      : 'btn-secondary'
                  }`}
                >
                  {t(lang, code === 'km' ? 'langKm' : 'langEn')}
                </button>
              );
            })}
          </div>
        </div>
      </CollapsibleSection>

      {/* Group 3: School & Teacher Profile */}
      <CollapsibleSection
        id="settings-profile"
        title={t(lang, 'profileSection')}
        subtitle={profileSummary || undefined}
        icon={<School className="w-5 h-5" aria-hidden="true" />}
      >
        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor="settings-school-name" className="block text-xs font-bold text-ink">
              {t(lang, 'schoolName')}
            </label>
            <input
              id="settings-school-name"
              type="text"
              maxLength={120}
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder={t(lang, 'schoolNamePlaceholder')}
              className="input-base input-surface-2"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-teacher-name" className="block text-xs font-bold text-ink">
              {t(lang, 'teacherName')}
            </label>
            <input
              id="settings-teacher-name"
              type="text"
              maxLength={120}
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder={t(lang, 'teacherNamePlaceholder')}
              className="input-base input-surface-2"
            />
          </div>

          <div className="pt-1 flex justify-end">
            <button type="submit" className="btn-base btn-primary min-h-[48px] px-5">
              {savedFlash && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
              <span>{savedFlash ? t(lang, 'saved') : t(lang, 'save')}</span>
            </button>
          </div>
        </form>
      </CollapsibleSection>

      {/* Group 4: PIN Lock & Privacy */}
      <CollapsibleSection
        id="settings-security"
        title={t(lang, 'securitySection')}
        subtitle={hasPin ? t(lang, 'pinEnabledLabel') : undefined}
        icon={<Lock className="w-5 h-5" aria-hidden="true" />}
        indicator={
          hasPin ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--rc-present-ink)]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>PIN</span>
            </span>
          ) : undefined
        }
      >
        <p className="text-[15px] text-muted leading-relaxed">
          {hasPin ? t(lang, 'pinEnabledLabel') : t(lang, 'pinDisabledLabel')}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenPinSetup}
            className="btn-base btn-primary min-h-[48px] px-5 text-xs"
          >
            {hasPin ? t(lang, 'changePin') : t(lang, 'setPin')}
          </button>
          {hasPin && (
            <button
              type="button"
              onClick={onLockNow}
              className="btn-base btn-secondary min-h-[48px] px-4 text-xs"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'lockNow')}</span>
            </button>
          )}
        </div>

        {hasPin && (
          <div className="space-y-1.5 pt-3 border-t border-border">
            <label htmlFor="settings-autolock" className="block text-xs font-bold text-ink">
              {t(lang, 'autoLockLabel')}
            </label>
            <select
              id="settings-autolock"
              value={settings.autoLockMinutes}
              onChange={(e) => onUpdateSettings({ autoLockMinutes: Number(e.target.value) }, false)}
              className="input-base input-surface-2"
            >
              <option value={0}>{t(lang, 'autoLockOff')}</option>
              <option value={1}>{t(lang, 'autoLockMin', { min: 1 })}</option>
              <option value={5}>{t(lang, 'autoLockMin', { min: 5 })}</option>
              <option value={15}>{t(lang, 'autoLockMin', { min: 15 })}</option>
              <option value={30}>{t(lang, 'autoLockMin', { min: 30 })}</option>
            </select>
          </div>
        )}

        <label className="flex items-center justify-between gap-3 pt-3 border-t border-border cursor-pointer min-h-[48px]">
          <span className="text-[15px] font-bold text-ink leading-snug">
            {t(lang, 'privacyBlurLabel')}
          </span>
          <input
            type="checkbox"
            checked={settings.privacyBlur}
            onChange={(e) => onUpdateSettings({ privacyBlur: e.target.checked }, false)}
            className="w-5 h-5 accent-primary rounded shrink-0"
          />
        </label>
      </CollapsibleSection>

      {/* Group 5: Parent Message Templates */}
      <CollapsibleSection
        id="settings-templates"
        title={t(lang, 'templatesSection')}
        icon={<MessageSquareText className="w-5 h-5" aria-hidden="true" />}
      >
        <form onSubmit={handleSaveTemplates} className="space-y-3.5">
          <p className="text-xs text-muted leading-relaxed">{t(lang, 'templatesHint')}</p>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { token: '{studentName}', labelKey: 'msgChipStudent' },
                { token: '{className}', labelKey: 'msgChipClass' },
                { token: '{absences}', labelKey: 'msgChipAbsent' },
                { token: '{lates}', labelKey: 'msgChipLate' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.token}
                type="button"
                onClick={() => insertMessageChip(chip.token)}
                className="btn-base min-h-[48px] px-3.5 bg-primary-soft border border-primary/30 text-primary text-xs"
              >
                + {t(lang, chip.labelKey)}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="settings-tpl-kh" className="block text-xs font-bold text-ink">
                {t(lang, 'templateKhLabel')}
              </label>
              <textarea
                ref={khTextareaRef}
                id="settings-tpl-kh"
                rows={3}
                maxLength={1000}
                value={templateKh}
                onFocus={() => setActiveMsgField('km')}
                onChange={(e) => setTemplateKh(e.target.value)}
                className="input-base input-surface-2"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="settings-tpl-en" className="block text-xs font-bold text-ink">
                {t(lang, 'templateEnLabel')}
              </label>
              <textarea
                ref={enTextareaRef}
                id="settings-tpl-en"
                rows={3}
                maxLength={1000}
                value={templateEn}
                onFocus={() => setActiveMsgField('en')}
                onChange={(e) => setTemplateEn(e.target.value)}
                className="input-base input-surface-2"
              />
            </div>
          </div>

          <div className="rounded-[var(--rc-radius-lg)] bg-surface-2 border border-border p-3.5 space-y-1">
            <p className="text-xs font-bold text-muted">{t(lang, 'msgPreviewLabel')}</p>
            <p className="text-[15px] text-ink leading-relaxed whitespace-pre-wrap">
              {renderMessagePreview(
                activeMsgField === 'km' ? templateKh : templateEn,
                activeMsgField === 'km',
              )}
            </p>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-base btn-primary min-h-[48px] px-5 text-xs">
              {t(lang, 'saveTemplates')}
            </button>
          </div>
        </form>
      </CollapsibleSection>

      {/* Group 6: Backup & Restore */}
      <CollapsibleSection
        id="settings-backup"
        title={t(lang, 'backupSection')}
        subtitle={
          settings.lastBackupAt
            ? t(lang, 'lastBackupLabel', {
                date: formatDisplayDate(settings.lastBackupAt.slice(0, 10), lang, 'long'),
              })
            : t(lang, 'noBackupYet')
        }
        icon={<Database className="w-5 h-5" aria-hidden="true" />}
        indicator={
          showBackupReminder ? (
            <AlertTriangle
              className="w-4 h-4 text-[var(--rc-late-ink)] shrink-0"
              aria-label={t(lang, 'backupReminderBanner')}
            />
          ) : undefined
        }
      >
        {showBackupReminder && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/40 text-[var(--rc-late-ink)] text-xs font-bold leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t(lang, 'backupReminderBanner')}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="btn-base btn-secondary w-full min-h-[48px] px-4 text-sm"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'exportJsonBackup')}</span>
            </button>
            <p className="text-xs text-muted leading-relaxed px-1">{t(lang, 'saveCopyDesc')}</p>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-base btn-secondary w-full min-h-[48px] px-4 text-sm"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'importJsonBackup')}</span>
            </button>
            <p className="text-xs text-muted leading-relaxed px-1">{t(lang, 'restoreCopyDesc')}</p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {!hasAnyData && (
          <div className="pt-2 border-t border-border">
            <button
              type="button"
              onClick={onLoadDemoData}
              className="btn-base btn-secondary w-full min-h-[48px] px-4 text-xs"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'loadSampleData')}</span>
            </button>
          </div>
        )}
      </CollapsibleSection>

      {/* Privacy Notice */}
      <div className="soft-card p-4 sm:p-5 space-y-2">
        <div className="flex items-center gap-2.5 text-ink">
          <ShieldCheck
            className="w-5 h-5 text-[var(--rc-present-ink)] shrink-0"
            aria-hidden="true"
          />
          <h2 className="font-display text-sm font-bold leading-snug">
            {t(lang, 'privacyNoteTitle')}
          </h2>
        </div>
        <p className="text-[15px] text-muted leading-relaxed">
          {cloudUserEmail ? t(lang, 'privacyNoteCloud') : t(lang, 'privacyNoteLocal')}
        </p>
        <p className="text-xs text-muted leading-relaxed">{t(lang, 'localOnlyNotice')}</p>
      </div>

      {/* Danger Zone */}
      {showDangerZone && (
        <section className="rounded-[var(--rc-radius-xl)] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/45 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="w-5 h-5 text-[var(--rc-absent-ink)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <h2 className="font-display text-base font-extrabold text-[var(--rc-absent-ink)] leading-snug">
                {t(lang, 'dangerZoneTitle')}
              </h2>
              <p className="text-[15px] text-ink/85 leading-relaxed">{t(lang, 'dangerZoneDesc')}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {hasPin && (
              <button
                type="button"
                onClick={() => setConfirmRemovePinOpen(true)}
                className="btn-base w-full min-h-[48px] px-4 bg-surface border border-[var(--rc-absent)]/55 text-[var(--rc-absent-ink)] text-xs"
              >
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'removePin')}</span>
              </button>
            )}
            {hasAnyData && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  className="btn-base btn-danger w-full min-h-[48px] px-4 text-xs"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'clearAllButton')}</span>
                </button>
                <p className="text-xs text-ink/85 leading-relaxed px-1">
                  {t(lang, 'deleteAllDesc')}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      <ConfirmSheet
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={handleConfirmedClear}
        title={t(lang, 'clearDemoConfirmTitle')}
        description={t(lang, 'clearDemoConfirmDesc')}
        confirmLabel={t(lang, 'clearAllButton')}
        cancelLabel={t(lang, 'cancel')}
        closeLabel={t(lang, 'close')}
      />

      <ConfirmSheet
        open={confirmRemovePinOpen}
        onClose={() => setConfirmRemovePinOpen(false)}
        onConfirm={onRemovePin}
        title={t(lang, 'removePin')}
        description={t(lang, 'removePinConfirmDesc')}
        confirmLabel={t(lang, 'removePin')}
        cancelLabel={t(lang, 'cancel')}
        closeLabel={t(lang, 'close')}
      />

      <ConfirmSheet
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        onConfirm={handleConfirmedRestore}
        title={t(lang, 'backupImportConfirmTitle')}
        description={t(lang, 'backupImportConfirmDesc')}
        confirmLabel={t(lang, 'confirm')}
        cancelLabel={t(lang, 'cancel')}
        closeLabel={t(lang, 'close')}
      />
    </div>
  );
};
