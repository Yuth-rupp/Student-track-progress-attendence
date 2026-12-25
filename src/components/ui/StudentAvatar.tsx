import React from 'react';
import { getAvatarColors, getInitials } from '../../utils/attendance';
import { getContrastInk } from '../../utils/color';

interface StudentAvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  muted?: boolean;
  archived?: boolean;
  className?: string;
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({
  name,
  size = 'md',
  muted = false,
  archived = false,
  className = '',
}) => {
  const isMuted = muted || archived;
  const baseBg = isMuted ? '#636A82' : getAvatarColors(name).bg;
  const colors = { bg: baseBg, text: isMuted ? '#FFFFFF' : getContrastInk(baseBg) };

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-[12px] text-xs'
      : size === 'lg'
        ? 'w-20 h-20 rounded-[22px] text-2xl'
        : 'w-11 h-11 rounded-[14px] text-sm';

  return (
    <div
      className={`${sizeClass} flex items-center justify-center font-extrabold leading-none shrink-0 select-none ring-1 ring-inset ring-black/10 dark:ring-white/10 ${className}`}
      style={{ backgroundColor: colors.bg, color: colors.text }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
};
