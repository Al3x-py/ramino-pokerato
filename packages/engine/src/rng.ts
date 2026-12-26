/**
 * Deterministic seedable PRNG (Mulberry32 + FNV-1a string hash).
 * Fully serializable state so any game/hand can be replayed deterministically.
 */
export interface RngState {
  seed: number;
}

export function hashSeed(input: string | number): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (input >>> 0) || 1;
  }
  const str = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createRngState(seed: string | number): RngState {
  return { seed: hashSeed(seed) };
}

export function nextFloat(state: RngState): { value: number; state: RngState } {
  let t = (state.seed + 0x6d2b79f5) >>> 0;
  const nextState: RngState = { seed: t };
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: nextState };
}

export function nextInt(state: RngState, maxExclusive: number): { value: number; state: RngState } {
  const { value, state: next } = nextFloat(state);
  return { value: Math.floor(value * maxExclusive), state: next };
}

export function shuffle<T>(items: readonly T[], rng: RngState): { result: T[]; state: RngState } {
  const result = items.slice();
  let state = rng;
  for (let i = result.length - 1; i > 0; i--) {
    const r = nextInt(state, i + 1);
    state = r.state;
    const j = r.value;
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return { result, state };
}
