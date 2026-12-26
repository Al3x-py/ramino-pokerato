import { useEffect, useState } from 'react';
import type { ScreenMode } from '../store';

const INSTALL_DISMISSED_KEY = 'ramino-install-dismissed';
const PORTRAIT_MOBILE_QUERY = '(orientation: portrait) and (max-width: 500px) and (pointer: coarse)';
const AUTO_HIDE_MS = 6000;

function shouldShowInstallBanner(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (location.protocol === 'ramino:') return false;
  const isIos = /iPhone|iPad/.test(navigator.userAgent);
  if (!isIos) return false;

  const isStandalone =
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone) ||
    window.matchMedia('(display-mode: standalone)').matches;
  if (isStandalone) return false;

  try {
    return window.localStorage.getItem(INSTALL_DISMISSED_KEY) !== '1';
  } catch {
    return true;
  }
}

export function IosHints({ screen }: { screen: ScreenMode }) {
  const [installVisible, setInstallVisible] = useState<boolean>(shouldShowInstallBanner);
  const [rotateDismissed, setRotateDismissed] = useState<boolean>(false);
  const [rotateAutoHidden, setRotateAutoHidden] = useState<boolean>(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(PORTRAIT_MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(PORTRAIT_MOBILE_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      setIsPortraitMobile(event.matches);
      if (!event.matches) {
        setRotateAutoHidden(false);
      }
    };
    mql.addEventListener('change', onChange);
    return () => {
      mql.removeEventListener('change', onChange);
    };
  }, []);

  const showInstall = screen !== 'TABLE' && installVisible;
  const showRotate = screen === 'TABLE' && isPortraitMobile && !rotateDismissed && !rotateAutoHidden;

  useEffect(() => {
    if (!showInstall) return;
    const timer = window.setTimeout(() => {
      setInstallVisible(false);
    }, AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [showInstall]);

  useEffect(() => {
    if (!showRotate) return;
    const timer = window.setTimeout(() => {
      setRotateAutoHidden(true);
    }, AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [showRotate]);

  if (showInstall) {
    const dismissInstall = () => {
      try {
        window.localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      setInstallVisible(false);
    };

    return (
      <div className="ios-hint-pill" role="status" aria-live="polite">
        <span className="ios-hint-text">
          Installa Ramino come app: tocca Condividi ⬆︎ → «Aggiungi alla schermata Home»
        </span>
        <button
          type="button"
          className="ios-hint-dismiss"
          aria-label="Chiudi suggerimento installazione"
          onClick={dismissInstall}
        >
          ×
        </button>
      </div>
    );
  }

  if (showRotate) {
    return (
      <div className="ios-hint-pill" role="status" aria-live="polite">
        <span className="ios-hint-text">
          📱↻ Ruota l&apos;iPhone in orizzontale per un tavolo più grande
        </span>
        <button
          type="button"
          className="ios-hint-dismiss"
          aria-label="Chiudi suggerimento rotazione"
          onClick={() => setRotateDismissed(true)}
        >
          ×
        </button>
      </div>
    );
  }

  return null;
}
