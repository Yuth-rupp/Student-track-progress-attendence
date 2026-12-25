import React from 'react';
import { CheckCircle2, Circle, Clock, FileCheck2, XCircle } from 'lucide-react';
import { AttendanceStatus, Language } from '../../types/models';
import { t, TranslationKey } from '../../i18n/translations';

export interface StatusStyle {
  status: AttendanceStatus;
  labelKey: TranslationKey;
  shortLabelKey: TranslationKey;
  emoji: string;
  icon: React.ComponentType<{ className?: string }>;
  hex: string;
  activeBg: string;
  activeText: string;
  softBg: string;
  softText: string;
  ringColor: string;
}

export const STATUS_STYLES: Record<AttendanceStatus, StatusStyle> = {
  present: {
    status: 'present',
    labelKey: 'statusPresent',
    shortLabelKey: 'statusPresentShort',
    emoji: '',
    icon: CheckCircle2,
    hex: '#22C55E',
    activeBg: 'bg-[#22C55E] hover:bg-[#1DB455]',
    activeText: 'text-[#11131A]',
    softBg: 'bg-[var(--rc-present-soft)]',
    softText: 'text-[var(--rc-present-ink)]',
    ringColor: 'ring-[var(--rc-outline)]',
  },
  late: {
    status: 'late',
    labelKey: 'statusLate',
    shortLabelKey: 'statusLateShort',
    emoji: '',
    icon: Clock,
    hex: '#F59E0B',
    activeBg: 'bg-[#F59E0B] hover:bg-[#E08E07]',
    activeText: 'text-[#11131A]',
    softBg: 'bg-[var(--rc-late-soft)]',
    softText: 'text-[var(--rc-late-ink)]',
    ringColor: 'ring-[var(--rc-outline)]',
  },
  permission: {
    status: 'permission',
    labelKey: 'statusPermission',
    shortLabelKey: 'statusPermissionShort',
    emoji: '',
    icon: FileCheck2,
    hex: '#38BDF8',
    activeBg: 'bg-[#38BDF8] hover:bg-[#22AFE8]',
    activeText: 'text-[#11131A]',
    softBg: 'bg-[var(--rc-leave-soft)]',
    softText: 'text-[var(--rc-leave-ink)]',
    ringColor: 'ring-[var(--rc-outline)]',
  },
  absent: {
    status: 'absent',
    labelKey: 'statusAbsent',
    shortLabelKey: 'statusAbsentShort',
    emoji: '',
    icon: XCircle,
    hex: '#FF5A5F',
    activeBg: 'bg-[#FF5A5F] hover:bg-[#F0494E]',
    activeText: 'text-[#11131A]',
    softBg: 'bg-[var(--rc-absent-soft)]',
    softText: 'text-[var(--rc-absent-ink)]',
    ringColor: 'ring-[var(--rc-outline)]',
  },
};

export const STATUS_ORDER: AttendanceStatus[] = ['present', 'late', 'permission', 'absent'];

/** Unboxed status indicator pairing icon + localized text label (never color alone). */
export const StatusLabel: React.FC<{
  status: AttendanceStatus | undefined;
  lang: Language;
  compact?: boolean;
  className?: string;
}> = ({ status, lang, compact = false, className = '' }) => {
  if (!status) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-muted leading-snug ${className}`}
      >
        <Circle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{t(lang, 'statusUnmarked')}</span>
      </span>
    );
  }
  const meta = STATUS_STYLES[status];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-bold leading-snug ${meta.softText} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{t(lang, compact ? meta.shortLabelKey : meta.labelKey)}</span>
    </span>
  );
};

/** High-contrast tinted status tag for summary emphasis (always icon + localized label). */
export const StatusBadge: React.FC<{
  status: AttendanceStatus | undefined;
  lang: Language;
  count?: number;
  compact?: boolean;
  className?: string;
}> = ({ status, lang, count, compact = false, className = '' }) => {
  if (!status) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--rc-radius-md)] bg-surface-2 text-muted text-xs font-semibold leading-snug ${className}`}
      >
        <Circle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{t(lang, 'statusUnmarked')}</span>
        {typeof count === 'number' && <span className="tabular-nums font-bold">{count}</span>}
      </span>
    );
  }
  const meta = STATUS_STYLES[status];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--rc-radius-md)] ${meta.softBg} ${meta.softText} text-xs font-bold leading-snug ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{t(lang, compact ? meta.shortLabelKey : meta.labelKey)}</span>
      {typeof count === 'number' && <span className="tabular-nums font-extrabold">{count}</span>}
    </span>
  );
};

/** Stamped sticker visual classes for active status buttons (always paired with icon + label). */
export function getStickerButtonClass(
  status: AttendanceStatus,
  isActive: boolean,
  isStamped: boolean,
): string {
  const meta = STATUS_STYLES[status];
  if (isActive) {
    return `${meta.activeBg} ${meta.activeText} sticker-stamp ${isStamped ? 'animate-sticker-stamp' : ''}`;
  }
  return `${meta.softBg} ${meta.softText} border border-transparent hover:brightness-95 dark:hover:brightness-110`;
}
