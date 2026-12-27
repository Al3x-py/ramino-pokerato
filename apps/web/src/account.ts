import { normalizeWallet, type PlayerWalletState } from '@ramino/shared';
import type { PlayerAccount, AuthProvider } from './store';

export type Consent = { termsAcceptedAt: number; privacyPolicyVersion: string };
export const policyVersion = '1.0';
export type Login = { username: string; provider: AuthProvider; idToken?: string };
export type Profile = {
  account: PlayerAccount;
  wallet: PlayerWalletState;
  elo: number;
  stats: { games: number; wins: number };
};
export type Config = {
  googleClientId?: string;
  appleClientId?: string;
  vapidPublicKey?: string;
  privacyPolicyVersion: string;
};
export function nativePlatform() {
  return typeof window !== 'undefined' &&
    Boolean((window as Window & { Capacitor?: { isNativePlatform(): boolean } }).Capacitor?.isNativePlatform());
}
export function apiOrigin() {
  return nativePlatform() || ['file:', 'ramino:'].includes(location.protocol)
    ? 'https://ramino-pokerato.onrender.com' : '';
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, token?: string | null, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const response = await fetch(apiOrigin() + '/api/' + path, {
    method, cache: 'no-store', redirect: 'error',
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok || (!result && method !== 'DELETE')) {
    throw new ApiError(response.status, result?.error ?? 'Servizio non disponibile. Riprova.');
  }
  return result as T;
}

export async function login(input: Login, consent: Consent | null, guestToken?: string | null) {
  if (!consent?.termsAcceptedAt || consent.privacyPolicyVersion !== policyVersion) throw new Error('Verifica i termini.');
  if (input.provider !== 'guest' && !input.idToken) throw new Error('Accesso non confermato.');
  const result = await api<Profile & { token: string }>('auth/' + input.provider, guestToken, {
    ...consent, username: input.username, idToken: input.idToken
  });
  if (!result.token || !result.account?.id || !result.wallet) throw new Error('Risposta non valida.');
  return result;
}

// Practice deltas live only on this device. The client never submits a balance to the server.
export function practiceWallet(server: PlayerWalletState, previous: PlayerWalletState | null, local: PlayerWalletState) {
  if (!previous) return normalizeWallet(server);
  const balance = { ...server, selectedTableId: local.selectedTableId, level: 1 };
  for (const field of ['chips', 'xp', 'trophies', 'totalChipsWon', 'totalChipsSpent'] as const) {
    balance[field] = Math.max(0, server[field] + local[field] - previous[field]);
  }
  return normalizeWallet(balance);
}
