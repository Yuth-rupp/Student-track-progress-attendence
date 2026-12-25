import React, { useEffect, useRef, useState } from 'react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';

interface PrivacyBlurProps {
  enabled: boolean;
  lang?: Language;
  className?: string;
  children: React.ReactNode;
}

/**
 * Touch-friendly privacy blur: tap (or press Enter/Space) to reveal for 3 seconds.
 * Does not rely on :hover.
 */
export const PrivacyBlur: React.FC<PrivacyBlurProps> = ({
  enabled,
  lang = 'en',
  className = '',
  children,
}) => {
  const [revealed, setRevealed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!enabled) setRevealed(false);
  }, [enabled]);

  if (!enabled) return <>{children}</>;

  const handleReveal = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    setRevealed(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setRevealed(false), 3000);
  };

  return (
    <span
      role="button"
      tabIndex={0}
      title={t(lang, 'privacyTapHint')}
      aria-label={t(lang, 'privacyTapHint')}
      onClick={handleReveal}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleReveal(e);
        }
      }}
      className={`privacy-blur rounded-[6px] ${revealed ? 'privacy-revealed' : ''} ${className}`}
    >
      {children}
    </span>
  );
};
