import React from 'react';
import { AttendanceCounts } from '../../utils/attendance';

interface SegmentedProgressBarProps {
  counts: AttendanceCounts;
  heightClass?: string;
  className?: string;
}

/**
 * Chunky, flat segmented attendance bar bound to RollCall semantic CSS tokens.
 * Always paired with explicit numeric/icon/label counts nearby.
 */
export const SegmentedProgressBar: React.FC<SegmentedProgressBarProps> = ({
  counts,
  heightClass = 'h-3.5',
  className = '',
}) => {
  const total = counts.totalRoster;
  const segments = [
    { key: 'present', count: counts.present, color: 'var(--rc-present)' },
    { key: 'late', count: counts.late, color: 'var(--rc-late)' },
    { key: 'permission', count: counts.permission, color: 'var(--rc-leave)' },
    { key: 'absent', count: counts.absent, color: 'var(--rc-absent)' },
  ];

  const filledTotal = counts.present + counts.late + counts.permission + counts.absent;
  const isComplete = total > 0 && filledTotal >= total;

  return (
    <div
      role="progressbar"
      aria-valuenow={filledTotal}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={`${filledTotal} of ${total} marked`}
      className={`w-full ${heightClass} rounded-full bg-surface-2 border border-border overflow-hidden flex gap-[2px] p-[2px] ${className}`}
    >
      {total > 0 &&
        segments.map((seg) => {
          if (seg.count <= 0) return null;
          const pct = (seg.count / total) * 100;
          return (
            <div
              key={seg.key}
              className="h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
              style={{
                width: `${pct}%`,
                backgroundColor: seg.color,
              }}
            />
          );
        })}
      {isComplete && <span className="sr-only">Complete</span>}
    </div>
  );
};
