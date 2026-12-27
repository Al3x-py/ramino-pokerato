import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_WALLET_STATE } from '@ramino/shared';
import { login, policyVersion, practiceWallet } from './account';
import { defaultPreferences, savePreferences } from './push';

const consent = { termsAcceptedAt: 123, privacyPolicyVersion: policyVersion };
const guest = { username: 'Ada', provider: 'guest' as const };
const request = vi.fn();

beforeEach(() => {
  vi.stubGlobal('location', { protocol: 'https:' });
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('account requests', () => {
  it('requires consent and an identity token before a provider login', async () => {
    await expect(login(guest, null)).rejects.toThrow();
    await expect(login(guest, { ...consent, privacyPolicyVersion: 'old' })).rejects.toThrow();
    await expect(login({ ...guest, provider: 'apple' }, consent)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('sends the guest session only on linking and propagates rejected names', async () => {
    request.mockResolvedValueOnce(Response.json({ error: 'USERNAME_TAKEN' }, { status: 409 }));
    await expect(login(guest, consent)).rejects.toMatchObject({ status: 409 });
    expect(request.mock.calls[0]![1].headers.Authorization).toBeUndefined();
    request.mockResolvedValueOnce(Response.json({ account: { id: 'existing' }, token: 'new', wallet: { chips: 700 } }));
    const result = await login({ ...guest, provider: 'google', idToken: 'test' }, consent, 'guest-session');
    expect(result.wallet.chips).toBe(700);
    const [url, options] = request.mock.calls[1]!;
    expect(url).toBe('/api/auth/google');
    expect(options.headers.Authorization).toBe('Bearer guest-session');
    expect(JSON.parse(options.body)).toEqual({ ...consent, username: guest.username, idToken: 'test' });
  });
});

describe('web push', () => {
  it('does not contact the server on denied permission', async () => {
    const permission = { permission: 'default', requestPermission: vi.fn().mockResolvedValue('denied') };
    vi.stubGlobal('Notification', permission);
    vi.stubGlobal('window', { Notification: permission, PushManager: {} });
    vi.stubGlobal('navigator', { serviceWorker: {} });
    await expect(savePreferences('session', { ...defaultPreferences, bonus: true }, 'it', null)).rejects.toThrow();
    expect(permission.requestPermission).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });

  it('persists individual settings and unregisters the device when all are off', async () => {
    const permission = { permission: 'granted', requestPermission: vi.fn() };
    vi.stubGlobal('Notification', permission);
    vi.stubGlobal('window', { Notification: permission, PushManager: {} });
    const subscription = { toJSON: () => ({ endpoint: 'https://example.test/push' }), unsubscribe: vi.fn() };
    const registration = { active: true, pushManager: { getSubscription: async () => subscription } };
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => registration } });
    request.mockResolvedValueOnce(Response.json({ vapidPublicKey: 'configured' }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const preferences = { ...defaultPreferences, invites: true };
    const device = await savePreferences('session', preferences, 'it', null);
    expect(JSON.parse(request.mock.calls[1]![1].body)).toMatchObject({ preferences, platform: 'web', lang: 'it' });
    expect(await savePreferences('session', defaultPreferences, 'it', device)).toBeNull();
    expect(request.mock.calls[2]![1].method).toBe('DELETE');
    expect(subscription.unsubscribe).toHaveBeenCalledOnce();
    expect(permission.requestPermission).not.toHaveBeenCalled();
  });
});

it('keeps practice changes on device across a bonus and repeated synchronization', () => {
  const local = { ...INITIAL_WALLET_STATE, chips: 200, trophies: 70, xp: 80 };
  const server = { ...INITIAL_WALLET_STATE, chips: 700, lastFreeClaimAt: 123 };
  const merged = practiceWallet(server, INITIAL_WALLET_STATE, local);
  expect(merged).toMatchObject({ chips: 500, trophies: 70, xp: 80, lastFreeClaimAt: 123 });
  expect(practiceWallet(server, server, merged)).toEqual(merged);
  expect(practiceWallet(server, null, local)).toEqual(server);
  expect(server.chips).toBe(700);
});
