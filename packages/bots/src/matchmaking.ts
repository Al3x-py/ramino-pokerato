import type { BotProfile, DifficultyMode } from '@ramino/shared';
import rosterData from '../roster.json' with { type: 'json' };

export const BOT_ROSTER: BotProfile[] = rosterData as BotProfile[];

export function getBotById(id: string): BotProfile | undefined {
  return BOT_ROSTER.find((b) => b.id === id);
}

/**
 * Selects adaptive bot opponents based on the player's ELO and chosen difficulty.
 * In ADAPTIVE mode, picks bots within +-150 ELO, with a chance of 1 "Sfida" (+180..+300 ELO).
 */
export function selectOpponents(options: {
  playerElo: number;
  count: number;
  mode: DifficultyMode;
  seed?: number;
  excludeIds?: string[];
}): Array<{ bot: BotProfile; isChallenge: boolean }> {
  const count = Math.max(1, Math.min(3, options.count));
  const exclude = new Set(options.excludeIds ?? []);
  const available = BOT_ROSTER.filter((b) => !exclude.has(b.id));

  let hash = Math.abs(Math.floor(options.seed ?? Date.now())) || 1;
  const rand = () => {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    return hash / 4294967296;
  };

  const shufflePick = (pool: BotProfile[], n: number): BotProfile[] => {
    const copy = pool.slice();
    const out: BotProfile[] = [];
    for (let i = 0; i < n && copy.length > 0; i++) {
      const idx = Math.floor(rand() * copy.length);
      out.push(copy.splice(idx, 1)[0]!);
    }
    return out;
  };

  if (options.mode === 'EASY') {
    const easy = available.filter((b) => b.elo <= 1220);
    return shufflePick(easy.length >= count ? easy : available, count).map((bot) => ({
      bot,
      isChallenge: false
    }));
  }
  if (options.mode === 'NORMAL') {
    const normal = available.filter((b) => b.elo >= 1200 && b.elo <= 1650);
    return shufflePick(normal.length >= count ? normal : available, count).map((bot) => ({
      bot,
      isChallenge: false
    }));
  }
  if (options.mode === 'HARD') {
    const hard = available.filter((b) => b.elo >= 1700);
    return shufflePick(hard.length >= count ? hard : available, count).map((bot) => ({
      bot,
      isChallenge: bot.elo >= options.playerElo + 180
    }));
  }

  // ADAPTIVE (default)
  const near = available.filter(
    (b) => b.elo >= options.playerElo - 150 && b.elo <= options.playerElo + 150
  );
  const challengers = available.filter(
    (b) => b.elo >= options.playerElo + 180 && b.elo <= options.playerElo + 320
  );

  const includeChallenge = challengers.length > 0 && count >= 2 && rand() < 0.35;
  const picks: Array<{ bot: BotProfile; isChallenge: boolean }> = [];
  const used = new Set<string>();

  if (includeChallenge) {
    const ch = shufflePick(challengers, 1)[0]!;
    picks.push({ bot: ch, isChallenge: true });
    used.add(ch.id);
  }

  const nearPool = (near.length >= count ? near : available.sort((a, b) => Math.abs(a.elo - options.playerElo) - Math.abs(b.elo - options.playerElo)).slice(0, 40)).filter(
    (b) => !used.has(b.id)
  );
  for (const bot of shufflePick(nearPool, count - picks.length)) {
    picks.push({ bot, isChallenge: false });
  }
  return picks;
}

/**
 * Multi-player pairwise ELO update for 2-4 player Ramino Pokerato rankings.
 */
export function computeEloDeltas(
  standings: Array<{ id: string; elo: number; score: number }>,
  kFactor = 24
): Record<string, number> {
  const n = standings.length;
  const deltas: Record<string, number> = {};
  for (const p of standings) deltas[p.id] = 0;
  if (n < 2) return deltas;

  const scale = kFactor / (n - 1);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = standings[i]!;
      const b = standings[j]!;
      const expA = 1 / (1 + Math.pow(10, (b.elo - a.elo) / 400));
      const actA = a.score < b.score ? 1 : a.score > b.score ? 0 : 0.5;
      const d = scale * (actA - expA);
      deltas[a.id] = (deltas[a.id] ?? 0) + d;
      deltas[b.id] = (deltas[b.id] ?? 0) - d;
    }
  }
  for (const id of Object.keys(deltas)) {
    deltas[id] = Math.round(deltas[id]!);
  }
  return deltas;
}
