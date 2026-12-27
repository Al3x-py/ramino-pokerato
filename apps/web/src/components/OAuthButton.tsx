import { useEffect, useRef, useState } from 'react';
import { api, type Config, nativePlatform } from '../account';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: { theme: string; size: string; locale: string }): void;
}
interface AppleIdentity {
  init(options: { clientId: string; redirectURI: string; state: string; usePopup: boolean }): void;
  signIn(): Promise<{ authorization: { id_token: string; state: string } }>;
}
const sdk = window as Window & {
  google?: { accounts: { id: GoogleIdentity } };
  AppleID?: { auth: AppleIdentity };
};

const scripts = new Map<string, Promise<void>>();
function loadScript(url: string) {
  if (!scripts.has(url)) {
    scripts.set(url, new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => { scripts.delete(url); reject(new Error('SDK')); };
      document.head.appendChild(script);
    }));
  }
  return scripts.get(url)!;
}

type Props = {
  provider: 'google' | 'apple';
  onToken: (idToken: string) => void;
  lang: string;
  busy: boolean;
};

export function OAuthButton({ provider, onToken, lang, busy }: Props) {
  const button = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  const [appleId, setAppleId] = useState('');
  const [error, setError] = useState('');
  const native = nativePlatform();
  const en = lang === 'en';
  useEffect(() => { callback.current = onToken; }, [onToken]);
  useEffect(() => {
    if (native) return;
    let active = true;
    async function init() {
      const config = await api<Config>('config');
      if (!active) return;
      if (provider === 'google' && config.googleClientId) {
        await loadScript('https://accounts.google.com/gsi/client');
        if (!active || !button.current) return;
        const id = sdk.google!.accounts.id;
        id.initialize({ client_id: config.googleClientId, callback: result => {
          if (active) callback.current(result.credential);
        } });
        id.renderButton(button.current, { theme: 'filled_black', size: 'large', locale: lang });
      } else if (provider === 'apple' && config.appleClientId) {
        await loadScript('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/' + (en ? 'en_US' : 'it_IT') + '/appleid.auth.js');
        if (active) setAppleId(config.appleClientId);
      } else throw new Error('Missing client ID');
    }
    void init().catch(() => { if (active) setError(en ? 'Sign-in unavailable.' : 'Accesso non disponibile.'); });
    return () => { active = false; };
  }, [provider, native, lang, en]);

  async function signIn() {
    setError('');
    try {
      if (native) return onToken(await (await import('../native')).nativeLogin(provider));
      const auth = sdk.AppleID!.auth;
      const state = crypto.randomUUID();
      auth.init({ clientId: appleId, redirectURI: location.origin + '/', state, usePopup: true });
      const { authorization } = await auth.signIn();
      if (state !== authorization.state) throw new Error('State');
      onToken(authorization.id_token);
    } catch { setError(en ? 'Sign-in cancelled or failed.' : 'Accesso annullato o non riuscito.'); }
  }

  return <>
    {error && <div role="alert" className="aom-error">{error}</div>}
    {!native && provider === 'google'
      ? <div ref={button} inert={busy} style={{ alignSelf: 'center', minHeight: 40 }} />
      : <button type="button" className="aom-submit-btn aom-oauth" disabled={busy || (!native && !appleId)} onClick={signIn}>
        {en ? 'Sign in with ' : 'Accedi con '}{provider === 'google' ? 'Google' : 'Apple'}
      </button>}
  </>;
}
