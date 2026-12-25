import React, { useRef, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { triggerHaptic } from '../../utils/haptics';

interface SwipeableStudentCardProps {
  disabled?: boolean;
  onSwipeRight: () => void;
  onSwipeLeft: () => void;
  onSwipeUsed?: () => void;
  presentLabel: string;
  absentLabel: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

const SWIPE_THRESHOLD = 80;
const MAX_OFFSET = 116;

export const SwipeableStudentCard: React.FC<SwipeableStudentCardProps> = ({
  disabled = false,
  onSwipeRight,
  onSwipeLeft,
  onSwipeUsed,
  presentLabel,
  absentLabel,
  className = '',
  style,
  children,
}) => {
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedDirRef = useRef<'x' | 'y' | null>(null);
  const thresholdReachedRef = useRef(false);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (disabled || e.touches.length !== 1) return;
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    lockedDirRef.current = null;
    thresholdReachedRef.current = false;
    setDragging(true);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (disabled || startXRef.current === null || startYRef.current === null) return;
    const curX = e.touches[0].clientX;
    const curY = e.touches[0].clientY;
    const diffX = curX - startXRef.current;
    const diffY = curY - startYRef.current;

    if (!lockedDirRef.current) {
      if (Math.abs(diffX) < 10 && Math.abs(diffY) < 10) return;
      lockedDirRef.current = Math.abs(diffX) > Math.abs(diffY) * 1.2 ? 'x' : 'y';
    }

    if (lockedDirRef.current !== 'x') return;
    const clamped = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, diffX));
    const crossed = Math.abs(clamped) >= SWIPE_THRESHOLD;
    if (crossed && !thresholdReachedRef.current) {
      triggerHaptic(8);
    }
    thresholdReachedRef.current = crossed;
    setDx(clamped);
  };

  const onTouchEnd = () => {
    if (startXRef.current !== null && lockedDirRef.current === 'x') {
      if (dx >= SWIPE_THRESHOLD) {
        triggerHaptic(14);
        onSwipeUsed?.();
        onSwipeRight();
      } else if (dx <= -SWIPE_THRESHOLD) {
        triggerHaptic(14);
        onSwipeUsed?.();
        onSwipeLeft();
      }
    }
    startXRef.current = null;
    startYRef.current = null;
    lockedDirRef.current = null;
    thresholdReachedRef.current = false;
    setDragging(false);
    setDx(0);
  };

  const showPresent = dx > 12;
  const showAbsent = dx < -12;
  const armed = Math.abs(dx) >= SWIPE_THRESHOLD;

  return (
    <div className="relative overflow-hidden rounded-[var(--rc-radius-xl)] animate-fade-up" style={style}>
      {/* Solid swipe reveal layer (WCAG AA #11131A ink on status fill) */}
      {(showPresent || showAbsent) && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center px-4 text-[#11131A] font-extrabold text-[15px] ${
            showPresent
              ? 'justify-start bg-[var(--rc-present)]'
              : 'justify-end bg-[var(--rc-absent)]'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 transition-transform duration-150 ${
              armed ? 'scale-105' : 'scale-95 opacity-85'
            }`}
          >
            {showPresent ? (
              <>
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>{presentLabel}</span>
              </>
            ) : (
              <>
                <span>{absentLabel}</span>
                <XCircle className="w-5 h-5 shrink-0" />
              </>
            )}
          </span>
        </div>
      )}

      {/* Foreground card */}
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        style={{
          transform: dx !== 0 ? `translateX(${dx}px)` : undefined,
          transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className={`relative z-10 ${className}`}
      >
        {children}
      </div>
    </div>
  );
};
