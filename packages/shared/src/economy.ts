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
  totalChipsAwarded: number;
  trophiesAwarded: number;
  newChips: number;
  newTrophies: number;
}

export const STARTING_CHIPS = 1000;
export const FREE_BONUS_CHIPS = 500;
export const FREE_BONUS_COOLDOWN_MS = 4 * 60 * 60 * 1000;
export const MAX_PLAYER_LEVEL = 100;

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
    entryFee: 50,
    tablePrize: 100,
    winTrophies: 30,
    playTrophies: 8,
    targetBotElo: 1120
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
    entryFee: 150,
    tablePrize: 300,
    winTrophies: 50,
    playTrophies: 12,
    targetBotElo: 1220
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
    entryFee: 400,
    tablePrize: 800,
    winTrophies: 80,
    playTrophies: 18,
    targetBotElo: 1320
  },
  {
    id: 'amalfi',
    nameIt: 'Amalfi Sunset Club',
    nameEn: 'Amalfi Sunset Club',
    subtitleIt: 'Alta posta',
    subtitleEn: 'High stakes',
    badge: '⛵',
    chipColor: 'ruby',
    accent: '#fb7185',
    minLevel: 11,
    entryFee: 1000,
    tablePrize: 2000,
    winTrophies: 120,
    playTrophies: 25,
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
    minLevel: 18,
    entryFee: 2500,
    tablePrize: 5000,
    winTrophies: 175,
    playTrophies: 35,
    targetBotElo: 1520
  },
  {
    id: 'vegas',
    nameIt: 'Las Vegas Bellagio',
    nameEn: 'Las Vegas Bellagio',
    subtitleIt: 'Gran Casinò',
    subtitleEn: 'Grand Casino',
    badge: '🎰',
    chipColor: 'crimson',
    accent: '#f43f5e',
    minLevel: 28,
    entryFee: 6000,
    tablePrize: 12000,
    winTrophies: 240,
    playTrophies: 50,
    targetBotElo: 1620
  },
  {
    id: 'macau',
    nameIt: 'Macau Imperial',
    nameEn: 'Macau Imperial',
    subtitleIt: 'Sala Imperiale',
    subtitleEn: 'Imperial room',
    badge: '🐉',
    chipColor: 'gold',
    accent: '#eab308',
    minLevel: 45,
    entryFee: 15000,
    tablePrize: 30000,
    winTrophies: 340,
    playTrophies: 70,
    targetBotElo: 1730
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
    minLevel: 65,
    entryFee: 50000,
    tablePrize: 100000,
    winTrophies: 500,
    playTrophies: 100,
    targetBotElo: 1850
  }
];

export const INITIAL_WALLET_STATE: PlayerWalletState = {
  chips: STARTING_CHIPS,
  trophies: 0,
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
  closedInHand?: boolean;
}): { wallet: PlayerWalletState; reward: MatchRewardSummary } {
  const table = getCasinoTableById(params.tableId);
  const prevLevel = getLevelFromTrophies(params.wallet.trophies).level;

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
        totalChipsAwarded: 0,
        trophiesAwarded: 0,
        newChips: params.wallet.chips,
        newTrophies: params.wallet.trophies
      }
    };
  }

  let tablePrize = 0;
  let levelBonus = 0;
  let totalChipsAwarded = 0;
  let trophiesAwarded = 0;

  if (params.won) {
    tablePrize = table.tablePrize;
    levelBonus = getLevelWinBonus(prevLevel);
    totalChipsAwarded = tablePrize + levelBonus;
    const durationMult = params.totalHands >= 8 ? 1.6 : params.totalHands >= 4 ? 1.25 : 1.0;
    trophiesAwarded =
      Math.round(table.winTrophies * durationMult) + (params.closedInHand ? 15 : 0);
  } else {
    const baseTrophies =
      params.placement === 2
        ? table.playTrophies
        : Math.max(4, Math.round(table.playTrophies * 0.5));
    const durationMult = params.totalHands >= 8 ? 1.5 : params.totalHands >= 4 ? 1.2 : 1.0;
    trophiesAwarded = Math.round(baseTrophies * durationMult);
  }

  const newTrophies = Math.max(0, params.wallet.trophies + trophiesAwarded);
  const newLevel = getLevelFromTrophies(newTrophies).level;
  const newChips = Math.max(0, params.wallet.chips + totalChipsAwarded);

  return {
    wallet: {
      ...params.wallet,
      chips: newChips,
      trophies: newTrophies,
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
      totalChipsAwarded,
      trophiesAwarded,
      newChips,
      newTrophies
    }
  };
}
