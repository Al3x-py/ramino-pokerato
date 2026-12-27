import { useEffect, useId, useState, type FormEvent } from 'react';
import { Crown, Loader2, Spade, UserRound, X } from 'lucide-react';
import './AuthOnboardingModal.css';

export type AuthProvider = 'google' | 'apple' | 'guest';

export interface AuthOnboardingModalProps {
  open: boolean;
  initialAccount: { id: string; username: string; provider: AuthProvider } | null;
  canClose?: boolean;
  onComplete: (payload: {
    username: string;
    provider: AuthProvider;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClose?: () => void;
}

function GoogleMark() {
  return (
    <svg className="aom-provider-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.42-.18-2.02H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.74-2.46l-3.3-2.56c-.91.61-2.08.98-3.44.98-2.64 0-4.88-1.78-5.68-4.18H2.91v2.63C4.58 19.72 8.02 22 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.32 13.78A5.96 5.96 0 0 1 6 12c0-.62.11-1.22.32-1.78V7.59H2.91A9.98 9.98 0 0 0 2 12c0 1.61.39 3.14 1.07 4.41l3.25-2.63z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.04c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.01 14.74 2 12 2 8.02 2 4.58 4.28 2.91 7.59l3.41 2.63C7.12 7.82 9.36 6.04 12 6.04z"
      />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg className="aom-provider-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.37 12.64c-.02-2.16 1.76-3.2 1.84-3.25-1-1.47-2.56-1.67-3.11-1.69-1.32-.14-2.58.78-3.25.78-.68 0-1.72-.76-2.83-.74-1.45.02-2.79.84-3.54 2.15-1.51 2.62-.39 6.5 1.08 8.63.72 1.04 1.57 2.2 2.69 2.16 1.08-.04 1.49-.7 2.8-.7 1.31 0 1.68.7 2.82.68 1.17-.02 1.91-1.06 2.62-2.1.82-1.2 1.16-2.37 1.18-2.43-.03-.01-2.28-.88-2.3-3.5zm-2.14-6.3c.6-.73 1-1.74.89-2.75-.86.03-1.91.57-2.53 1.3-.55.64-1.03 1.67-.9 2.66.96.07 1.94-.49 2.54-1.21z"
      />
    </svg>
  );
}

const PROVIDER_OPTIONS: ReadonlyArray<{
  id: AuthProvider;
  title: string;
  label: string;
  testId: string;
}> = [
  {
    id: 'google',
    title: 'Google',
    label: 'Continua con Google',
    testId: 'auth-provider-google',
  },
  {
    id: 'apple',
    title: 'Apple',
    label: 'Continua con Apple',
    testId: 'auth-provider-apple',
  },
  {
    id: 'guest',
    title: 'Ospite',
    label: 'Entra come Ospite',
    testId: 'auth-provider-guest',
  },
];

export function AuthOnboardingModal({
  open,
  initialAccount,
  canClose = false,
  onComplete,
  onClose,
}: AuthOnboardingModalProps) {
  const titleId = useId();
  const subtitleId = useId();
  const [provider, setProvider] = useState<AuthProvider>(
    initialAccount?.provider ?? 'guest'
  );
  const [username, setUsername] = useState<string>(initialAccount?.username ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProvider(initialAccount?.provider ?? 'guest');
    setUsername(initialAccount?.username ?? '');
    setError(null);
    setSubmitting(false);
  }, [open, initialAccount]);

  useEffect(() => {
    if (!open || !canClose || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, canClose, onClose, submitting]);

  if (!open) return null;

  const isEditing = Boolean(initialAccount);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmed = username.trim();
    if (trimmed.length < 3) {
      setError('Lo username deve avere almeno 3 caratteri.');
      return;
    }
    if (trimmed.length > 20) {
      setError('Lo username può avere al massimo 20 caratteri.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await onComplete({ username: trimmed, provider });
      if (!result.ok) {
        setError(result.error ?? 'Username non disponibile o errore di accesso.');
      }
    } catch {
      setError('Impossibile completare l’accesso. Riprova.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="aom-backdrop"
      data-testid="auth-onboarding-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitleId}
    >
      <div className="aom-panel">
        {canClose && onClose && (
          <button
            type="button"
            className="aom-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Chiudi"
            data-testid="auth-close-btn"
          >
            <X size={16} />
          </button>
        )}

        <header className="aom-header">
          <div className="aom-emblem" aria-hidden="true">
            <Crown size={18} className="aom-emblem-crown" />
            <Spade size={13} className="aom-emblem-spade" />
          </div>
          <div className="aom-title-wrap">
            <h2 id={titleId} className="aom-title">
              {isEditing ? 'Il tuo Profilo' : 'Benvenuto al Club'}
            </h2>
            <p id={subtitleId} className="aom-subtitle">
              Scegli come accedere e il tuo username unico
            </p>
          </div>
        </header>

        <form className="aom-form" onSubmit={handleSubmit} noValidate>
          <div className="aom-providers" role="group" aria-label="Metodo di accesso">
            {PROVIDER_OPTIONS.map((opt) => {
              const selected = provider === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`aom-provider-btn ${selected ? 'is-selected' : ''}`}
                  data-testid={opt.testId}
                  aria-pressed={selected}
                  disabled={submitting}
                  onClick={() => {
                    setProvider(opt.id);
                    if (error) setError(null);
                  }}
                >
                  <span className="aom-provider-icon" aria-hidden="true">
                    {opt.id === 'google' && <GoogleMark />}
                    {opt.id === 'apple' && <AppleMark />}
                    {opt.id === 'guest' && <UserRound size={16} />}
                  </span>
                  <span className="aom-provider-copy">
                    <span className="aom-provider-title">{opt.title}</span>
                    <span className="aom-provider-label">{opt.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="aom-field">
            <label htmlFor="auth-username" className="aom-label">
              Username (unico nel gioco)
            </label>
            <input
              id="auth-username"
              data-testid="auth-username-input"
              className={`aom-input ${error ? 'has-error' : ''}`}
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Es. PrincipeDiMonteCarlo"
              minLength={3}
              maxLength={20}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={submitting}
            />
            <p className="aom-hint">
              Anche con Google o Apple puoi scegliere il tuo nome pubblico.
            </p>
          </div>

          {error && (
            <div className="aom-error" role="alert" data-testid="auth-error">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="aom-submit-btn"
            data-testid="auth-submit-btn"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="aom-spin" aria-hidden="true" />
                <span>Accesso in corso…</span>
              </>
            ) : (
              <span>{isEditing ? 'Salva Profilo' : 'Entra nel Club'}</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
