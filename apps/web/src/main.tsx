import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as Sentry from '@sentry/react';
import './styles.css';
import './ios-native.css';
import './casino-economy.css';
import { App } from './App';

if (typeof document !== 'undefined') {
  const tryLockLandscape = () => {
    const orient = (window.screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
    orient?.lock?.('landscape')?.catch(() => {});
  };
  tryLockLandscape();
  document.addEventListener('pointerdown', tryLockLandscape, { once: true, passive: true });
  document.addEventListener('touchstart', tryLockLandscape, { once: true, passive: true });

  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e: TouchEvent) => {
      const now = Date.now();
      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(target?.closest('input, textarea, select, button'));
      if (!isInteractive && now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );
}

const dsn = import.meta.env.VITE_SENTRY_DSN;
if (dsn && import.meta.env.PROD) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: 'ramino-pokerato@1.4.0',
    tracesSampleRate: 0.2
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<div style={{ padding: 24, color: '#fff' }}>Si è verificato un errore imprevisto. Ricarica la pagina.</div>}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>
);
