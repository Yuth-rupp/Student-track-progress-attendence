import React from 'react';
import { CheckCircle2, Clock, FileCheck2, PartyPopper, X, XCircle } from 'lucide-react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';
import { AttendanceCounts } from '../../utils/attendance';

interface CelebrationBannerProps {
  visible: boolean;
  title: string;
  subtitle: string;
  counts?: AttendanceCounts;
  lang?: Language;
  onDismiss?: () => void;
  showConfetti?: boolean;
  actionNode?: React.ReactNode;
}

export const CONFETTI_PIECES = [
  { left: '6%', color: '#6C3BFF', delay: '0ms' },
  { left: '19%', color: '#FF6FB5', delay: '60ms' },
  { left: '33%', color: '#22C55E', delay: '120ms' },
  { left: '47%', color: '#38BDF8', delay: '30ms' },
  { left: '61%', color: '#F59E0B', delay: '100ms' },
  { left: '75%', color: '#FF6FB5', delay: '50ms' },
  { left: '89%', color: '#6C3BFF', delay: '140ms' },
];

export const ConfettiLayer: React.FC = () => (
  <div
    className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden"
    aria-hidden="true"
  >
    {CONFETTI_PIECES.map((p, idx) => (
      <span
        key={idx}
        className="animate-confetti absolute top-0 w-2.5 h-2.5 rounded-[3px]"
        style={{ left: p.left, backgroundColor: p.color, animationDelay: p.delay }}
      />
    ))}
  </div>
);

/** Reserved exclusively for class-complete celebration moments (lime + pink accents). */
export const CelebrationBanner: React.FC<CelebrationBannerProps> = ({
  visible,
  title,
  subtitle,
  counts,
  lang = 'en',
  onDismiss,
  showConfetti = true,
  actionNode,
}) => {
  if (!visible) return null;

  return (
    <div className="relative overflow-hidden sticker-card bg-[var(--rc-lime)] text-[#11131A] p-4 animate-pop-in">
      {showConfetti && <ConfettiLayer />}
      <div className="relative space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-[var(--rc-radius-lg)] bg-[#11131A] text-[var(--rc-pop)] flex items-center justify-center shrink-0">
              <PartyPopper className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-extrabold leading-snug">{title}</p>
              <p className="text-[15px] font-semibold text-[#11131A]/85 leading-snug">{subtitle}</p>
            </div>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={t(lang, 'close')}
              className="min-h-[48px] min-w-[48px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-[#11131A]/85 hover:bg-[#11131A]/10 transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {counts && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold tabular-nums">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#14532D] border border-[#11131A]/15 leading-snug">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusPresentShort')}</span>
              <span className="ml-auto font-extrabold">{counts.present}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#78350F] border border-[#11131A]/15 leading-snug">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusLateShort')}</span>
              <span className="ml-auto font-extrabold">{counts.late}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#0C4A6E] border border-[#11131A]/15 leading-snug">
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusPermissionShort')}</span>
              <span className="ml-auto font-extrabold">{counts.permission}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--rc-radius-md)] bg-white text-[#9F1239] border border-[#11131A]/15 leading-snug">
              <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t(lang, 'statusAbsentShort')}</span>
              <span className="ml-auto font-extrabold">{counts.absent}</span>
            </span>
          </div>
        )}

        {actionNode && <div className="pt-0.5">{actionNode}</div>}
      </div>
    </div>
  );
};
