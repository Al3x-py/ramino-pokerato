import { api, nativePlatform, type Config } from './account';

export const defaultPreferences = { bonus: false, invites: false, turn: false, daily: false };
export type Preferences = typeof defaultPreferences;
type Device = { platform: 'web'; subscription: PushSubscriptionJSON } | { platform: 'ios' | 'android'; token: string };

export function applicationKey(key: string) {
  const decoded = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(decoded, char => char.charCodeAt(0));
}

async function registerDevice(): Promise<Device> {
  if (nativePlatform()) return (await import('./native')).nativePush();
  if (!('Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator)) {
    throw new Error('Push non supportato su questo dispositivo.');
  }
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
    throw new Error('Consenti le notifiche nelle impostazioni del dispositivo.');
  }
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw new Error('Avvia la versione installata e riprova.');
  const { vapidPublicKey } = await api<Config>('config');
  if (!vapidPublicKey) throw new Error('Notifiche non configurate sul server.');
  const subscription = await registration.pushManager.getSubscription() ??
    await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(vapidPublicKey) });
  return { platform: 'web', subscription: subscription.toJSON() };
}

export async function savePreferences(token: string, preferences: Preferences, lang: string, previous: Device | null) {
  const enabled = Object.values(preferences).some(Boolean);
  const device = enabled ? await registerDevice() : previous;
  if (!device) return null;
  await api('push', token, {
    ...device, preferences, lang, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
  }, enabled ? 'POST' : 'DELETE');
  if (!enabled && device.platform === 'web') await unsubscribeWeb();
  return enabled ? device : null;
}

export async function unsubscribeWeb() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager?.getSubscription())?.unsubscribe();
}

export type PushState = { preferences: Preferences; device: Device | null; prompted: boolean };
export const initialPush: PushState = { preferences: defaultPreferences, device: null, prompted: false };
