import { expect, it, vi } from 'vitest';
import { initNative, nativePush } from './native';

const pending = vi.hoisted(() => ({
  link: (_: { url: string }) => {},
  push: (_: { notification: { data: { url: string } } }) => {},
  token: (_: { value: string }) => {},
  setState: vi.fn(), remove: vi.fn(), request: vi.fn(async () => ({ receive: 'granted' }))
}));
vi.mock('./store', () => ({ useGameStore: { setState: pending.setState } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true } }));
vi.mock('@capacitor/app', () => ({ App: {
  getLaunchUrl: () => ({ url: 'ramino://play?room=abc123' }),
  addListener: (_: string, handler: typeof pending.link) => { pending.link = handler; }
} }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: {
  requestPermissions: pending.request,
  addListener: (name: string, handler: typeof pending.push & typeof pending.token) => {
    if (name === 'registration') pending.token = handler;
    if (name === 'pushNotificationActionPerformed') pending.push = handler;
    return { remove: pending.remove };
  },
  register: async () => { pending.token({ value: 'sample-token' }); }
} }));

it('routes native invites and bonus taps, ignoring foreign origins without asking for permission', async () => {
  const dispatchEvent = vi.fn();
  vi.stubGlobal('window', { dispatchEvent });
  try {
    await initNative();
    expect(dispatchEvent.mock.calls[0]?.[0].detail).toBe('ABC123');
    pending.link({ url: 'https://foreign.example/?room=AAA123' });
    pending.link({ url: 'ramino://play?room=bad' });
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    pending.push({ notification: { data: { url: '/?bonus=1' } } });
    expect(pending.setState).toHaveBeenCalledWith({ bonusHighlight: true });
    expect(pending.request).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it('registers APNs on demand and releases temporary listeners', async () => {
  await expect(nativePush()).resolves.toEqual({ platform: 'ios', token: 'sample-token' });
  expect(pending.remove).toHaveBeenCalledTimes(2);
  pending.request.mockResolvedValueOnce({ receive: 'denied' });
  await expect(nativePush()).rejects.toThrow('Notifiche non autorizzate');
});
