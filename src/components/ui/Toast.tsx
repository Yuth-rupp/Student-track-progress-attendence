import React from 'react';
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  undoLabel?: string;
  onUndo?: () => void;
  tone?: 'default' | 'error' | 'success';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  elevated?: boolean;
  dismissLabel?: string;
}

export const Toast: React.FC<ToastProps> = ({
  toast,
  onDismiss,
  elevated = false,
  dismissLabel = 'Dismiss',
}) => {
  if (!toast) return null;

  const toneClass =
    toast.tone === 'error'
      ? 'bg-[var(--rc-absent)] text-[#11131A] border-2 border-[var(--rc-outline)]'
      : toast.tone === 'success'
        ? 'bg-[var(--rc-lime)] text-[#11131A] border-2 border-[var(--rc-outline)]'
        : 'bg-[#11131A] text-[#F4F5FA] border-2 border-[#11131A] dark:bg-[#222736] dark:text-[#F4F5FA] dark:border-[#E8EAF4]';

  const actionClass =
    toast.tone === 'success' || toast.tone === 'error'
      ? 'bg-[#11131A]/12 hover:bg-[#11131A]/20 text-[#11131A]'
      : 'bg-white/15 hover:bg-white/25 text-[#F4F5FA]';

  const ToneIcon =
    toast.tone === 'error' ? AlertCircle : toast.tone === 'success' ? CheckCircle2 : Info;

  return (
    <div
      className={`no-print fixed left-3 right-3 md:left-auto md:right-6 md:w-auto md:min-w-[320px] md:max-w-md z-50 flex justify-center pointer-events-none transition-[bottom] duration-200 ${
        elevated
          ? 'bottom-[calc(var(--rc-bottom-nav-h)+var(--rc-floating-cta-h)+max(8px,env(safe-area-inset-bottom))+12px)] md:bottom-[88px]'
          : 'bottom-[calc(var(--rc-bottom-nav-h)+max(8px,env(safe-area-inset-bottom))+12px)] md:bottom-6'
      }`}
    >
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-auto w-full flex items-center justify-between gap-2 pl-3.5 pr-1 py-1 min-h-[56px] rounded-[var(--rc-radius-lg)] animate-pop-in ${toneClass}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ToneIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="text-[14px] font-bold leading-snug min-w-0 break-words">
            {toast.text}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {toast.onUndo && toast.undoLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                onDismiss();
              }}
              className={`min-h-[48px] px-3.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap ${actionClass}`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{toast.undoLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label={dismissLabel}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
