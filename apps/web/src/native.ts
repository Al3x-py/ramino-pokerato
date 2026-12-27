import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { api, type Config } from './account';
import { useGameStore } from './store';

export async function nativeLogin(provider: 'apple' | 'google'): Promise<string> {
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  const { googleClientId, appleClientId } = await api<Config>('config');
  const ios = Capacitor.getPlatform() === 'ios';
  const iOSClientId = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID;
  if (provider === 'google' && (!googleClientId || (ios && !iOSClientId))) {
    throw new Error('Accesso Google non configurato.');
  }
  if (provider === 'apple' && !ios && !appleClientId) throw new Error('Accesso Apple non configurato.');
  await SocialLogin.initialize(provider === 'google'
    ? { google: { webClientId: googleClientId, iOSClientId, iOSServerClientId: googleClientId, mode: 'online' } }
    : { apple: ios ? { redirectUrl: '' } : { clientId: appleClientId, useBroadcastChannel: true } });
  const { result } = provider === 'google'
    ? await SocialLogin.login<'google'>({ provider, options: {} })
    : await SocialLogin.login<'apple'>({ provider, options: { scopes: ['email'] } });
  if (!('idToken' in result) || !result.idToken) throw new Error('Accesso non confermato.');
  return result.idToken;
}

export async function nativePush(): Promise<{ platform: 'ios' | 'android'; token: string }> {
  const platform = Capacitor.getPlatform();
  if (platform !== 'ios' && platform !== 'android') throw new Error('Piattaforma non supportata.');
  const permission = await PushNotifications.requestPermissions();
  if (permission.receive !== 'granted') throw new Error('Notifiche non autorizzate.');
  const handles: PluginListenerHandle[] = [];
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    let success!: (value: string) => void;
    let failure!: (reason: Error) => void;
    const token = new Promise<string>((resolve, reject) => { success = resolve; failure = reject; });
    handles.push(await PushNotifications.addListener('registration', t => success(t.value)));
    handles.push(await PushNotifications.addListener('registrationError', () => failure(new Error('Registrazione push non riuscita.'))));
    timeout = setTimeout(() => failure(new Error('Registrazione push scaduta.')), 20000);
    void PushNotifications.register().catch(failure);
    return { platform, token: await token };
  } finally {
    clearTimeout(timeout);
    await Promise.all(handles.map(h => h.remove()));
  }
}

function openLink(raw: unknown) {
  if (typeof raw !== 'string') return;
  const origin = 'https://ramino-pokerato.onrender.com';
  let url: URL;
  try { url = new URL(raw, origin); } catch { return; }
  if (url.origin !== origin && !(url.protocol === 'ramino:' && url.host === 'play')) return;
  const code = url.searchParams.get('room')?.trim().toUpperCase();
  if (code && /^[A-Z0-9]{6}$/.test(code)) {
    window.dispatchEvent(new CustomEvent<string>('ramino-room', { detail: code }));
  } else if (url.searchParams.has('bonus')) {
    useGameStore.setState({ bonusHighlight: true });
  }
}

let started = false;
export async function initNative() {
  if (started || !Capacitor.isNativePlatform()) return;
  started = true;
  await PushNotifications.addListener('pushNotificationActionPerformed', e => openLink(e.notification.data?.url));
  await App.addListener('appUrlOpen', e => openLink(e.url));
  openLink((await App.getLaunchUrl())?.url);
}
