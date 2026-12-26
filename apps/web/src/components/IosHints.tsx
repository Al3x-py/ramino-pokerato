import { useEffect, useState } from 'react';
import type { ScreenMode } from '../store';

const INSTALL_DISMISSED_KEY = 'ramino-install-dismissed';
const AUTO_HIDE_MS = 6000;

function isIOSDevice(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function shouldShowInstallBanner(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (location.protocol === 'ramino:' || location.protocol === 'file:') return false;
  if (!isIOSDevice()) return false;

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
  const showInstall = screen !== 'TABLE' && installVisible;

  useEffect(() => {
    if (!showInstall) return;
    const timer = window.setTimeout(() => {
      setInstallVisible(false);
    }, AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [showInstall]);

  if (!showInstall) return null;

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
