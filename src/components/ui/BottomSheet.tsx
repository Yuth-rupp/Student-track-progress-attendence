import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  closeLabel?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'sm:max-w-lg',
  closeLabel = 'Close',
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const scrollIntoViewTimerRef = useRef<number | null>(null);
  const [viewportStyle, setViewportStyle] = useState<React.CSSProperties | undefined>(undefined);

  // Track visualViewport so the sheet shrinks cleanly above the iOS/Android virtual keyboard
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) {
      setViewportStyle(undefined);
      return;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      setViewportStyle({
        top: `${Math.max(0, Math.round(vv.offsetTop))}px`,
        height: `${Math.round(vv.height)}px`,
        bottom: 'auto',
      });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      setViewportStyle(undefined);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus container immediately without triggering browser scroll jumps
    sheetRef.current?.focus({ preventScroll: true });

    // Only auto-focus the first input on desktop (pointer: fine) after the 210ms slide-up settles
    let focusTimer: number | null = null;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches
    ) {
      focusTimer = window.setTimeout(() => {
        const container = sheetRef.current;
        if (!container) return;
        const firstInput = container.querySelector<HTMLElement>(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
        );
        if (firstInput) {
          firstInput.focus({ preventScroll: true });
        }
      }, 230);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === sheetRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      if (scrollIntoViewTimerRef.current !== null) {
        window.clearTimeout(scrollIntoViewTimerRef.current);
        scrollIntoViewTimerRef.current = null;
      }
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      lastFocusedRef.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const handleBodyFocusCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    const target = e.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
    ) {
      if (scrollIntoViewTimerRef.current !== null) {
        window.clearTimeout(scrollIntoViewTimerRef.current);
      }
      scrollIntoViewTimerRef.current = window.setTimeout(() => {
        target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 140);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      style={viewportStyle}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title || closeLabel}
    >
      {/* Solid scrim backdrop (fast on low-end Android phones) */}
      <div
        className="absolute inset-0 bg-[var(--rc-scrim)] animate-fade-in"
        onClick={onClose}
      />

      {/* Calm flat sheet container */}
      <div
        ref={sheetRef}
        tabIndex={-1}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[calc(100%-max(12px,env(safe-area-inset-top)))] sm:max-h-[calc(92%-env(safe-area-inset-top))] flex flex-col rounded-t-[24px] sm:rounded-[24px] bg-surface text-ink border border-border animate-sheet-up overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle (mobile) */}
        <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full bg-border" />
        </div>

        {/* Header */}
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pt-2 sm:pt-5 pb-3 border-b border-border shrink-0">
            <div className="min-w-0">
              {title && (
                <h2 className="font-display text-xl font-extrabold text-ink leading-snug break-words">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-1 text-[15px] text-muted leading-relaxed">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="min-h-[48px] min-w-[48px] -mr-2 -mt-1 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-surface-2 transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div
          onFocusCapture={handleBodyFocusCapture}
          className={`overflow-y-auto px-5 py-4 flex-1 overscroll-contain ${
            footer ? '' : 'safe-pb'
          }`}
        >
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-5 pt-3.5 safe-pb border-t border-border bg-surface-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
