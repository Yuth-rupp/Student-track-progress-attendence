import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Global singleton store so beforeinstallprompt is captured even before
// SettingsView or the install button mounts.
let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
let isInstalledGlobal = false;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  for (const cb of subscribers) cb();
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function initGlobalPWAListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;
  isInstalledGlobal = detectStandalone();

  const handleBeforeInstall = (e: Event) => {
    e.preventDefault();
    deferredPromptGlobal = e as BeforeInstallPromptEvent;
    notifySubscribers();
  };

  const handleInstalled = () => {
    isInstalledGlobal = true;
    deferredPromptGlobal = null;
    notifySubscribers();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstall);
  window.addEventListener('appinstalled', handleInstalled);

  // React to display-mode changes (e.g., opened in standalone window)
  const mq = window.matchMedia('(display-mode: standalone)');
  const handleMqChange = (ev: MediaQueryListEvent) => {
    if (ev.matches) {
      isInstalledGlobal = true;
      deferredPromptGlobal = null;
      notifySubscribers();
    }
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', handleMqChange);
  }
}

initGlobalPWAListeners();

export function detectPlatformInfo() {
  if (typeof navigator === 'undefined') {
    return { isIos: false, isAndroid: false, isInAppBrowser: false };
  }
  const ua = navigator.userAgent || '';
  const isIos =
    (/iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
    !('MSStream' in window);
  const isAndroid = /Android/i.test(ua);
  const isInAppBrowser = /FBAN|FBAV|Instagram|Line|Telegram|MicroMessenger|wv\)/i.test(ua);
  return { isIos, isAndroid, isInAppBrowser };
}

export function usePWAInstall() {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    initGlobalPWAListeners();
    const cb = () => forceUpdate((n) => n + 1);
    subscribers.add(cb);
    return () => {
      subscribers.delete(cb);
    };
  }, []);

  const { isIos, isAndroid, isInAppBrowser } = detectPlatformInfo();

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPromptGlobal) return 'unavailable';
    try {
      await deferredPromptGlobal.prompt();
      const { outcome } = await deferredPromptGlobal.userChoice;
      deferredPromptGlobal = null;
      if (outcome === 'accepted') {
        isInstalledGlobal = true;
      }
      notifySubscribers();
      return outcome;
    } catch {
      deferredPromptGlobal = null;
      notifySubscribers();
      return 'unavailable';
    }
  };

  return {
    canInstall: Boolean(deferredPromptGlobal) && !isInstalledGlobal,
    isInstalled: isInstalledGlobal,
    isIos: isIos && !isInstalledGlobal,
    isAndroid: isAndroid && !isInstalledGlobal,
    isInAppBrowser,
    promptInstall,
  };
}

let waitingWorker: ServiceWorker | null = null;

export function applyServiceWorkerUpdate() {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  } else {
    window.location.reload();
  }
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorker = reg.waiting;
          window.dispatchEvent(new CustomEvent('rollcall-sw-update'));
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = newWorker;
              window.dispatchEvent(new CustomEvent('rollcall-sw-update'));
            }
          });
        });
      })
      .catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
  });
}
