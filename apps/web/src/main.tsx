import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Component, type ReactNode } from 'react';
import { unlockAudio } from './audio';
import './styles.css';
import './ios-native.css';
import './casino-economy.css';
import './club.css';
import './lobby-polish.css';
import './table-polish.css';
import './hand-polish.css';
import { App } from './App';

const dsn = import.meta.env.VITE_SENTRY_DSN;
if (dsn && import.meta.env.PROD) {
  void import('@sentry/react').then(Sentry => Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: 'ramino-pokerato@1.4.0',
    tracesSampleRate: 0.2
  })).catch(() => undefined);
}

document.addEventListener('pointerup', unlockAudio);
document.addEventListener('visibilitychange', () => {
  document.documentElement.classList.toggle('backgrounded', document.hidden);
});

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) {
    if (dsn && import.meta.env.PROD) void import('@sentry/react').then(s => s.captureException(error)).catch(() => undefined);
  }
  render() {
    return this.state.failed ? <button className="btn btn-gold" onClick={() => location.reload()}>Errore imprevisto · Ricarica</button> : this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <App />
    </Boundary>
  </StrictMode>
);
