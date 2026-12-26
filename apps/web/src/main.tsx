import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as Sentry from '@sentry/react';
import './styles.css';
import { App } from './App';

const dsn = import.meta.env.VITE_SENTRY_DSN;
if (dsn && import.meta.env.PROD) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: 'ramino-pokerato@1.0.0',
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
