import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { Language } from '../../types/models';
import { t } from '../../i18n/translations';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  lang: Language;
}

function detectInitialLanguage(): Language {
  try {
    if (typeof document !== 'undefined') {
      const htmlLang = document.documentElement.getAttribute('lang');
      if (htmlLang === 'km' || htmlLang === 'en') return htmlLang;
    }
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('rollcall_lang');
      if (stored === 'km' || stored === 'en') return stored;
    }
  } catch {
    // ignore storage/DOM access errors
  }
  return 'km';
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    lang: 'km',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
      lang: detectInitialLanguage(),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('RollCall uncaught error:', error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleToggleLanguage = () => {
    this.setState((prev) => ({ lang: prev.lang === 'en' ? 'km' : 'en' }));
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { lang } = this.state;

    return (
      <div
        lang={lang}
        className="min-h-dvh bg-bg text-ink flex items-center justify-center p-4 safe-pt safe-pb"
      >
        <div
          role="alert"
          className="soft-card w-full max-w-sm p-6 space-y-5 text-center animate-fade-up"
        >
          <div className="flex justify-end -mt-1 -mr-1">
            <button
              type="button"
              onClick={this.handleToggleLanguage}
              aria-label={t(lang, 'toggleLanguage')}
              className="min-h-[48px] min-w-[48px] px-3.5 rounded-full bg-surface-2 border border-border text-xs font-extrabold text-ink whitespace-nowrap transition-colors hover:bg-border/50"
            >
              {lang === 'en' ? 'ខ្មែរ' : 'EN'}
            </button>
          </div>

          <div className="w-16 h-16 rounded-[20px] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/40 text-[var(--rc-absent-ink)] flex items-center justify-center mx-auto -mt-4">
            <AlertTriangle className="w-8 h-8" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-ink leading-snug">
              {t(lang, 'errorBoundaryTitle')}
            </h1>
            <p className="text-[15px] text-muted leading-relaxed">
              {t(lang, 'errorBoundaryDesc')}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="btn-base btn-primary w-full min-h-[48px] text-sm font-extrabold"
            >
              <RefreshCw className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'errorBoundaryRetry')}</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="btn-base btn-secondary w-full min-h-[48px] text-sm font-bold"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'errorBoundaryReload')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
