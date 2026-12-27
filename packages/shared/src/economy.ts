export type ChipColor =
  | 'emerald'
  | 'sapphire'
  | 'amber'
  | 'ruby'
  | 'amethyst'
  | 'crimson'
  | 'gold'
  | 'obsidian';

export interface CasinoTableConfig {
  id: string;
  nameIt: string;
  nameEn: string;
  subtitleIt: string;
  subtitleEn: string;
  badge: string;
  chipColor: ChipColor;
  accent: string;
  minLevel: number;
  entryFee: number;
  tablePrize: number;
  winTrophies: number;
  playTrophies: number;
  targetBotElo: number;
}

export interface PlayerWalletState {
  chips: number;
  trophies: number;
  xp: number;
  level: number;
  lastFreeClaimAt: number;
  selectedTableId: string;
  totalChipsWon: number;
  totalChipsSpent: number;
  lastSettledMatchId: string | null;
}

export interface MatchRewardSummary {
  matchId: string;
  tableId: string;
  tableNameIt: string;
  won: boolean;
  placement: number;
  prevLevel: number;
  newLevel: number;
  leveledUp: boolean;
  entryFee: number;
  tablePrize: number;
  levelBonus: number;
  handsWon: number;
  handBonusChips: number;
  modeMultiplier: number;
  totalChipsAwarded: number;
  trophiesAwarded: number;
  newChips: number;
  newTrophies: number;
  xpAwarded: number;
  totalXp: number;
  prevProgressPct: number;
  newProgressPct: number;
  currentLevelFloor: number;
  nextLevelTrophies: number;
}

export const STARTING_CHIPS = 400;
export const FREE_BONUS_CHIPS = 300;
export const FREE_BONUS_COOLDOWN_MS = 4 * 60 * 60 * 1000;
export const MAX_PLAYER_LEVEL = 100;
export const ADMIN_SECRET_USERNAME = 'ADMIN';

declare const __RAMINO_ADMIN_TEST__: boolean;

export function isAdminAccount(username?: string | null): boolean {
  const enabled = typeof __RAMINO_ADMIN_TEST__ !== "undefined" ? __RAMINO_ADMIN_TEST__ :
    typeof process !== "undefined" && process.env.ALLOW_ADMIN_TEST_MODE === "true";
  return Boolean(enabled && username && username.trim().toUpperCase() === ADMIN_SECRET_USERNAME);
}

export const CASINO_TABLES: readonly CasinoTableConfig[] = [
  {
    id: 'sanremo',
    nameIt: 'Sanremo Lounge',
    nameEn: 'Sanremo Lounge',
    subtitleIt: 'Tavolo iniziale',
    subtitleEn: 'Starter table',
    badge: '🌴',
    chipColor: 'emerald',
    accent: '#34d399',
    minLevel: 1,
    entryFee: 200,
    tablePrize: 280,
    winTrophies: 30,
    playTrophies: 8,
    targetBotElo: 1150
  },
  {
    id: 'venezia',
    nameIt: 'Venezia Canal Grande',
    nameEn: 'Venice Grand Canal',
    subtitleIt: 'Sala classica',
    subtitleEn: 'Classic hall',
    badge: '🎭',
    chipColor: 'sapphire',
    accent: '#38bdf8',
    minLevel: 3,
    entryFee: 400,
    tablePrize: 560,
    winTrophies: 55,
    playTrophies: 14,
    targetBotElo: 1280
  },
  {
    id: 'milano',
    nameIt: 'Milano Galleria',
    nameEn: 'Milan Galleria',
    subtitleIt: 'Circolo elegante',
    subtitleEn: 'Elegant club',
    badge: '🏛️',
    chipColor: 'amber',
    accent: '#f59e0b',
    minLevel: 6,
    entryFee: 600,
    tablePrize: 840,
    winTrophies: 90,
    playTrophies: 20,
    targetBotElo: 1420
  },
  {
    id: 'cortina',
    nameIt: 'Cortina Gold Chalet',
    nameEn: 'Cortina Gold Chalet',
    subtitleIt: 'Salone VIP',
    subtitleEn: 'VIP lounge',
    badge: '🏔️',
    chipColor: 'amethyst',
    accent: '#a78bfa',
    minLevel: 12,
    entryFee: 800,
    tablePrize: 1120,
    winTrophies: 140,
    playTrophies: 30,
    targetBotElo: 1580
  },
  {
    id: 'montecarlo',
    nameIt: 'Monte Carlo Royal',
    nameEn: 'Monte Carlo Royal',
    subtitleIt: 'Tavolo Reale',
    subtitleEn: 'Royal table',
    badge: '👑',
    chipColor: 'obsidian',
    accent: '#fde047',
    minLevel: 20,
    entryFee: 1000,
    tablePrize: 1400,
    winTrophies: 220,
    playTrophies: 45,
    targetBotElo: 1750
  }
];

export const INITIAL_WALLET_STATE: PlayerWalletState = {
  chips: STARTING_CHIPS,
  trophies: 0,
  xp: 0,
  level: 1,
  lastFreeClaimAt: 0,
  selectedTableId: 'sanremo',
  totalChipsWon: 0,
  totalChipsSpent: 0,
  lastSettledMatchId: null
};

export function getLevelWinBonus(level: number): number {
  const safeLevel = Number.isFinite(level) ? level : 1;
  const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(safeLevel)));
  const band = Math.floor((clamped - 1) / 5);
  return 100 + band * 50;
}

export function getHandWinBonus(entryFee: number, totalHands: number): number {
  return totalHands >= 4 ? Math.round(entryFee * 0.15) : 0;
}

export function getModePrizeMultiplier(totalHands: number): number {
  if (totalHands >= 8) return 1.8;
  if (totalHands >= 4) return 1.35;
  return 1.0;
}

export function trophiesRequiredForLevel(level: number): number {
  if (!Number.isFinite(level) || level <= 1) return 0;
  const n = Math.min(MAX_PLAYER_LEVEL, Math.floor(level)) - 1;
  return Math.round(25 * n + 4.5 * n * n);
}

export function getLevelFromTrophies(trophies: number): {
  level: number;
  currentFloor: number;
  nextThreshold: number;
  progressPct: number;
} {
  const safeTrophies = Number.isFinite(trophies) ? Math.max(0, trophies) : 0;
  let level = 1;
  for (let lv = 2; lv <= MAX_PLAYER_LEVEL; lv += 1) {
    if (safeTrophies >= trophiesRequiredForLevel(lv)) {
      level = lv;
    } else {
      break;
    }
  }
  const currentFloor = trophiesRequiredForLevel(level);
  if (level >= MAX_PLAYER_LEVEL) {
    return {
      level: MAX_PLAYER_LEVEL,
      currentFloor,
      nextThreshold: currentFloor,
      progressPct: 100
    };
  }
  const nextThreshold = trophiesRequiredForLevel(level + 1);
  const span = Math.max(1, nextThreshold - currentFloor);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((safeTrophies - currentFloor) / span) * 100))
  );
  return { level, currentFloor, nextThreshold, progressPct };
}

export function getFreeBonusStatus(
  lastFreeClaimAt: number,
  now = Date.now()
): { ready: boolean; remainingMs: number; chips: number } {
  if (!Number.isFinite(lastFreeClaimAt) || lastFreeClaimAt <= 0) {
    return { ready: true, remainingMs: 0, chips: FREE_BONUS_CHIPS };
  }
  const elapsed = Math.max(0, now - lastFreeClaimAt);
  const remainingMs = Math.max(0, FREE_BONUS_COOLDOWN_MS - elapsed);
  return {
    ready: remainingMs === 0,
    remainingMs,
    chips: FREE_BONUS_CHIPS
  };
}

export function getCasinoTableById(id: string): CasinoTableConfig {
  return CASINO_TABLES.find((table) => table.id === id) ?? CASINO_TABLES[0]!;
}

export function formatCountdownMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00:00';
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

function clampNonNegInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

export function normalizeWallet(
  input: Partial<PlayerWalletState> | null | undefined
): PlayerWalletState {
  const trophies = clampNonNegInt(input?.trophies, INITIAL_WALLET_STATE.trophies);
  const derivedLevel = getLevelFromTrophies(trophies).level;
  const clampedInputLevel =
    typeof input?.level === 'number' && Number.isFinite(input.level)
      ? Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(input.level)))
      : derivedLevel;

  const selectedTableId =
    typeof input?.selectedTableId === 'string' &&
    CASINO_TABLES.some((table) => table.id === input.selectedTableId)
      ? input.selectedTableId
      : INITIAL_WALLET_STATE.selectedTableId;

  return {
    chips: clampNonNegInt(input?.chips, INITIAL_WALLET_STATE.chips),
    trophies,
    xp: clampNonNegInt(input?.xp, INITIAL_WALLET_STATE.xp),
    level: Math.max(derivedLevel, clampedInputLevel),
    lastFreeClaimAt: clampNonNegInt(
      input?.lastFreeClaimAt,
      INITIAL_WALLET_STATE.lastFreeClaimAt
    ),
    selectedTableId,
    totalChipsWon: clampNonNegInt(input?.totalChipsWon, INITIAL_WALLET_STATE.totalChipsWon),
    totalChipsSpent: clampNonNegInt(
      input?.totalChipsSpent,
      INITIAL_WALLET_STATE.totalChipsSpent
    ),
    lastSettledMatchId:
      typeof input?.lastSettledMatchId === 'string' && input.lastSettledMatchId.length > 0
        ? input.lastSettledMatchId
        : null
  };
}

export function computeMatchSettlement(params: {
  matchId: string;
  wallet: PlayerWalletState;
  tableId: string;
  won: boolean;
  placement: number;
  totalHands: number;
  handsWon?: number;
  closedInHand?: boolean;
}): { wallet: PlayerWalletState; reward: MatchRewardSummary } {
  const table = getCasinoTableById(params.tableId);
  const prevInfo = getLevelFromTrophies(params.wallet.trophies);
  const prevLevel = prevInfo.level;
  const currentXp = params.wallet.xp ?? 0;
  const modeMultiplier = getModePrizeMultiplier(params.totalHands);
  const safeHandsWon = Math.max(
    0,
    Math.min(
      params.totalHands,
      Math.floor(params.handsWon ?? (params.won && params.totalHands === 1 ? 1 : 0))
    )
  );
  const handBonusChips =
    params.totalHands >= 4 ? safeHandsWon * getHandWinBonus(table.entryFee, params.totalHands) : 0;

  if (params.wallet.lastSettledMatchId === params.matchId) {
    return {
      wallet: params.wallet,
      reward: {
        matchId: params.matchId,
        tableId: table.id,
        tableNameIt: table.nameIt,
        won: params.won,
        placement: params.placement,
        prevLevel,
        newLevel: prevLevel,
        leveledUp: false,
        entryFee: table.entryFee,
        tablePrize: 0,
        levelBonus: 0,
        handsWon: 0,
        handBonusChips: 0,
        modeMultiplier,
        totalChipsAwarded: 0,
        trophiesAwarded: 0,
        newChips: params.wallet.chips,
        newTrophies: params.wallet.trophies,
        xpAwarded: 0,
        totalXp: currentXp,
        prevProgressPct: prevInfo.progressPct,
        newProgressPct: prevInfo.progressPct,
        currentLevelFloor: prevInfo.currentFloor,
        nextLevelTrophies: prevInfo.nextThreshold
      }
    };
  }

  let tablePrize = 0;
  let levelBonus = 0;
  let totalChipsAwarded = 0;
  let trophiesAwarded = 0;

  if (params.won) {
    tablePrize = Math.round(table.tablePrize * modeMultiplier);
    levelBonus = getLevelWinBonus(prevLevel);
    totalChipsAwarded = tablePrize + levelBonus + handBonusChips;
    const durationMult = params.totalHands >= 8 ? 1.6 : params.totalHands >= 4 ? 1.25 : 1.0;
    trophiesAwarded =
      Math.round(table.winTrophies * durationMult) + (params.closedInHand ? 15 : 0);
  } else {
    tablePrize = 0;
    levelBonus = 0;
    totalChipsAwarded = handBonusChips;
    const baseTrophies =
      params.placement === 2
        ? table.playTrophies
        : Math.max(4, Math.round(table.playTrophies * 0.5));
    const durationMult = params.totalHands >= 8 ? 1.5 : params.totalHands >= 4 ? 1.2 : 1.0;
    trophiesAwarded = Math.round(baseTrophies * durationMult);
  }

  const newTrophies = Math.max(0, params.wallet.trophies + trophiesAwarded);
  const nextInfo = getLevelFromTrophies(newTrophies);
  const newLevel = nextInfo.level;
  const newChips = Math.max(0, params.wallet.chips + totalChipsAwarded);

  const tierIdx = Math.max(0, CASINO_TABLES.findIndex((t) => t.id === table.id));
  const handsBonus = params.totalHands >= 8 ? 50 : params.totalHands >= 4 ? 25 : 0;
  const xpAwarded = params.won
    ? 120 + tierIdx * 25 + handsBonus + (params.closedInHand ? 40 : 0)
    : 45 + tierIdx * 10 + Math.round(handsBonus * 0.5);
  const totalXp = currentXp + xpAwarded;

  return {
    wallet: {
      ...params.wallet,
      chips: newChips,
      trophies: newTrophies,
      xp: totalXp,
      level: newLevel,
      totalChipsWon: params.wallet.totalChipsWon + totalChipsAwarded,
      lastSettledMatchId: params.matchId
    },
    reward: {
      matchId: params.matchId,
      tableId: table.id,
      tableNameIt: table.nameIt,
      won: params.won,
      placement: params.placement,
      prevLevel,
      newLevel,
      leveledUp: newLevel > prevLevel,
      entryFee: table.entryFee,
      tablePrize,
      levelBonus,
      handsWon: safeHandsWon,
      handBonusChips,
      modeMultiplier,
      totalChipsAwarded,
      trophiesAwarded,
      newChips,
      newTrophies,
      xpAwarded,
      totalXp,
      prevProgressPct: prevInfo.progressPct,
      newProgressPct: nextInfo.progressPct,
      currentLevelFloor: nextInfo.currentFloor,
      nextLevelTrophies: nextInfo.nextThreshold
    }
  };
}
