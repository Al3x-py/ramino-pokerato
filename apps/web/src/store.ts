import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  BotProfile,
  ChatMessage,
  DifficultyMode,
  Locale,
  MatchRewardSummary,
  OpeningContract,
  PlayingCard,
  PlayerWalletState,
  QuickEmote,
  RoomPlayerSummary,
  RulesConfig,
  SerializedGameAction,
  ServerToClientMessage
} from '@ramino/shared';
import {
  CASINO_TABLES,
  computeMatchSettlement,
  FREE_BONUS_CHIPS,
  getCasinoTableById,
  getFreeBonusStatus,
  getLevelFromTrophies,
  getLevelWinBonus,
  INITIAL_WALLET_STATE,
  isAdminAccount,
  normalizeWallet
} from '@ramino/shared';
import {
  applyAction,
  fallbackDiscard,
  createGame,
  createRngState,
  createSingleMatchRules,
  DEFAULT_RULES,
  drawSingleMatchContract,
  formatCard,
  getPlayerView,
  normalizeRules,
  QUICK_4_CONTRACTS,
  sortCardsByRank,
  sortCardsBySuit,
  suggestBestMove,
  type GameState,
  type PlayerGameView,
  type TutorSuggestion
} from '@ramino/engine';
import {
  BOT_ROSTER,
  chooseBotAction,
  computeEloDeltas,
  getBotById,
  selectOpponents,
  type BotContext
} from '@ramino/bots';
import type { CardBackStyle } from './components/CardView';
import { haptic, playTone } from './audio';

export interface SingleExtractionState {
  seed: string;
  contract: OpeningContract;
  playerCount?: number;
  customRules?: RulesConfig;
  ranked?: boolean;
}

type MatchOptions = {
  quick?: boolean;
  playerCount?: number;
  customRules?: RulesConfig;
  ranked?: boolean;
  singleContract?: OpeningContract;
  seed?: string;
};
export type ScreenMode = 'LOBBY' | 'TABLE' | 'ONLINE' | 'TOURNAMENT' | 'PROFILE' | 'RULES' | 'STATS' | 'TUTORIAL';
export type GamePace = 'REALISTIC' | 'RELAXED' | 'FAST';

export interface BotActivity {
  playerId: string;
  startedAt: number;
  durationMs: number;
}

export interface TableActionNotice {
  playerId: string;
  playerName: string;
  summary: string;
  card?: PlayingCard;
  timestamp: number;
}

export interface ReplayRecord {
  id: string;
  seed: string;
  date: string;
  players: Array<{ id: string; name: string; isBot?: boolean; elo?: number }>;
  rules: RulesConfig;
  actions: SerializedGameAction[];
  winnerName: string;
  handCount: number;
}

export interface TournamentMatch {
  id: string;
  round: number;
  p1: { id: string; name: string; elo: number; isHuman: boolean };
  p2: { id: string; name: string; elo: number; isHuman: boolean };
  winnerId: string | null;
  scoreText?: string;
}

export interface PersonalStats {
  matchesPlayed: number;
  matchesWon: number;
  handsPlayed: number;
  totalPoints: number;
  totalBuys: number;
  handCloseWins: number;
  cleanOpenings: number;
  jokerSwaps: number;
  openingsByHand: Record<number, { tries: number; ok: number }>;
  unlockedAchievements: string[];
  dailyProgress: { date: string; plays: number; buys: number; opens: number };
}

export type AuthProvider = 'google' | 'apple' | 'guest';

export interface PlayerAccount {
  id: string;
  username: string;
  provider: AuthProvider;
  createdAt: number;
  onboarded: boolean;
}

const LOCAL_USERNAMES_KEY = 'ramino-usernames-v1';

function readLocalUsernameRegistry(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_USERNAMES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeLocalUsernameRegistry(reg: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_USERNAMES_KEY, JSON.stringify(reg));
  } catch {
    // ignore quota errors
  }
}

export interface OnlineState {
  connected: boolean;
  connecting?: boolean;
  roomCode: string | null;
  isPrivate: boolean;
  status: 'IDLE' | 'WAITING' | 'PLAYING' | 'FINISHED';
  players: RoomPlayerSummary[];
  yourId: string | null;
  secret: string | null;
  maxPlayers: number;
  error: string | null;
  buyDeadline: number | null;
  turnDeadline: number | null;
  chat: ChatMessage[];
}

interface AppState {
  screen: ScreenMode;
  playerName: string;
  account: PlayerAccount | null;
  accountModalOpen: boolean;
  offlineElo: number;
  onlineElo: number;
  locale: Locale;
  theme: 'dark' | 'light' | 'system';
  colorblind: boolean;
  soundOn: boolean;
  hapticsOn: boolean;
  cardBack: CardBackStyle;
  difficulty: DifficultyMode;
  customRules: RulesConfig;
  savedPresets: RulesConfig[];
  selectedBotIds: string[];
  botElos: Record<string, { elo: number; wins: number; games: number }>;
  wallet: PlayerWalletState;
  activeMatchStake: { tableId: string; entryFee: number; matchId: string | null } | null;
  lastMatchReward: MatchRewardSummary | null;
  pendingLobbyReward: MatchRewardSummary | null;
  stats: PersonalStats;
  replays: ReplayRecord[];
  tournament: { size: 8 | 16; matches: TournamentMatch[]; championName: string | null } | null;

  // Offline Game State
  localGame: GameState | null;
  handOrder: string[];
  groups: string[][];
  groupSelection: () => void;
  ungroup: () => void;
  selectedIds: string[];
  tutorEnabled: boolean;
  autoCoachEnabled: boolean;
  gamePace: GamePace;
  tutorHint: TutorSuggestion | null;
  rankedMode: boolean;
  buySecondsLeft: number;
  toast: string | null;
  botActivity: BotActivity | null;
  lastTableAction: TableActionNotice | null;
  invalidAttempts: number;
  unopenedTurns: number;
  turnStartedAt: number;
  isOnlineMatch: boolean;
  onlineView: PlayerGameView | null;
  online: OnlineState;

  // Actions
  setScreen: (s: ScreenMode) => void;
  dismissLobbyReward: () => void;
  setAccountModalOpen: (open: boolean) => void;
  registerAccount: (payload: { username: string; provider: AuthProvider }) => Promise<{ ok: boolean; error?: string }>;
  setPref: <K extends 'playerName' | 'locale' | 'theme' | 'colorblind' | 'soundOn' | 'hapticsOn' | 'cardBack' | 'difficulty' | 'tutorEnabled' | 'autoCoachEnabled' | 'gamePace'>(k: K, v: AppState[K]) => void;
  saveCustomRules: (rules: RulesConfig, saveAsPreset?: boolean) => void;
  refreshAdaptiveOpponents: (count?: number) => void;
  toggleBotOpponent: (botId: string) => void;
  claimFreeChips: () => boolean;
  selectCasinoTable: (tableId: string) => boolean;
  cancelPendingMatch: () => void;
  pendingMatch: MatchOptions | null;
  singleExtraction: SingleExtractionState | null;
  dealMatch: () => void;
  startOfflineMatch: (opts: MatchOptions) => void;
  startSingleMatchExtraction: (opts?: { playerCount?: number; customRules?: RulesConfig; skipConfirm?: boolean }) => void;
  confirmSingleMatchStart: () => void;
  rematchSingleSameContract: (contract: OpeningContract) => void;
  cancelSingleExtraction: () => void;
  resumeSavedMatch: () => void;
  quitToLobby: () => void;
  dispatchGameAction: (action: SerializedGameAction) => boolean;
  toggleCardSelect: (cardId: string) => void;
  clearSelection: () => void;
  reorderHand: (fromId: string, toId: string) => void;
  sortHand: (by: 'rank' | 'suit') => void;
  requestTutorHint: () => void;
  dismissTutorHint: () => void;
  applyTutorSuggestion: (hint: TutorSuggestion) => void;
  stepBotsIfNeeded: () => void;
  setToast: (msg: string | null) => void;
  unlockAchievement: (id: string) => void;
  createTournament: (size: 8 | 16) => void;
  playTournamentRound: () => void;

  // Online WS Actions
  connectOnlineAndSend: (msg: any) => void;
  sendOnlineAction: (action: SerializedGameAction) => void;
  sendOnlineEmote: (emote: QuickEmote) => void;
  sendOnlineChat: (text: string) => void;
  startOnlineRoom: (fillWithBots: boolean) => void;
  leaveOnlineRoom: () => void;
}

const botCtxMap = new Map<string, BotContext>();
let botStepTimer: ReturnType<typeof setTimeout> | null = null;
let buyCountdownInterval: ReturnType<typeof setInterval> | null = null;
let actionNoticeTimer: ReturnType<typeof setTimeout> | null = null;
let wsClient: WebSocket | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let handIntroPending = false;
// One budget for the entire draw → meld(s) → discard sequence.
const botTurnMs: Record<GamePace, number> = { REALISTIC: 6000, RELAXED: 4000, FAST: 2000 };

function summarizeActionForFeed(
  playerName: string,
  action: SerializedGameAction,
  prevGame: GameState
): { summary: string; card?: PlayingCard } | null {
  const firstName = playerName.split(' ')[0] ?? playerName;
  switch (action.type) {
    case 'DRAW_STOCK':
      return { summary: `${firstName} pesca dal mazzo coperto` };
    case 'DRAW_DISCARD':
    case 'CLAIM_DISCARD_AS_TURN_DRAW': {
      const top = prevGame.discard[prevGame.discard.length - 1];
      return { summary: `${firstName} raccoglie ${top ? formatCard(top) : ''} dagli scarti`, card: top };
    }
    case 'REQUEST_BUY': {
      const top = prevGame.buyWindow?.card;
      return { summary: `${firstName} vuole COMPRARE ${top ? formatCard(top) : ''}!`, card: top };
    }
    case 'OPEN_HAND':
      return { summary: `${firstName} apre il gioco sul tavolo!` };
    case 'PLAY_MELD':
      return { summary: `${firstName} cala una nuova combinazione` };
    case 'ATTACH_CARDS':
      return { summary: `${firstName} lega ${action.cardIds.length} ${action.cardIds.length === 1 ? 'carta' : 'carte'} sul tavolo` };
    case 'REPLACE_JOKER':
      return { summary: `${firstName} scambia un Jolly dal tavolo!` };
    case 'DISCARD': {
      const actor = prevGame.players.find((p) => p.id === action.playerId);
      const card = actor?.hand.find((c) => c.id === action.cardId);
      return { summary: `${firstName} scarta ${card ? formatCard(card) : ''}`, card };
    }
    default:
      return null;
  }
}

function retainGroups(groups: string[][], order: string[]) {
  return groups.map(g => order.filter(id => g.includes(id))).filter(g => g.length > 1);
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const INITIAL_STATS: PersonalStats = {
  matchesPlayed: 0,
  matchesWon: 0,
  handsPlayed: 0,
  totalPoints: 0,
  totalBuys: 0,
  handCloseWins: 0,
  cleanOpenings: 0,
  jokerSwaps: 0,
  openingsByHand: {},
  unlockedAchievements: [],
  dailyProgress: { date: todayKey(), plays: 0, buys: 0, opens: 0 }
};

export function getActiveGameView(state: AppState): PlayerGameView | null {
  if (state.isOnlineMatch && state.onlineView) return state.onlineView;
  if (state.localGame) return getPlayerView(state.localGame, 'human');
  return null;
}

function getOrCreateBotCtx(profile: BotProfile, seed: string): BotContext {
  const key = `${seed}:${profile.id}`;
  let ctx = botCtxMap.get(key);
  if (!ctx) {
    ctx = { profile, rng: createRngState(key), tilt: 0 };
    botCtxMap.set(key, ctx);
  }
  return ctx;
}

function clearTimers() {
  if (botStepTimer) { clearTimeout(botStepTimer); botStepTimer = null; }
  if (buyCountdownInterval) { clearInterval(buyCountdownInterval); buyCountdownInterval = null; }
}

export const useGameStore = create<AppState>()(
  persist(
    (set, get) => ({
      screen: 'LOBBY',
      playerName: 'Giocatore',
      account: null,
      accountModalOpen: false,
      offlineElo: 1320,
      onlineElo: 1200,
      locale: 'it',
      theme: 'dark',
      colorblind: true,
      soundOn: true,
      hapticsOn: true,
      cardBack: 'royal',
      difficulty: 'ADAPTIVE',
      customRules: DEFAULT_RULES,
      savedPresets: [],
      selectedBotIds: selectOpponents({ playerElo: 1320, count: 3, mode: 'ADAPTIVE', seed: 42 }).map((x) => x.bot.id),
      botElos: {},
      wallet: { ...INITIAL_WALLET_STATE },
      activeMatchStake: null,
      lastMatchReward: null,
      pendingLobbyReward: null,
      stats: INITIAL_STATS,
      replays: [],
      tournament: null,

      localGame: null,
      handOrder: [],
      groups: [],
      selectedIds: [],
      tutorEnabled: true,
      autoCoachEnabled: false,
      gamePace: 'REALISTIC',
      tutorHint: null,
      rankedMode: false,
      buySecondsLeft: 0,
      toast: null,
      botActivity: null,
      lastTableAction: null,
      invalidAttempts: 0,
      unopenedTurns: 0,
      turnStartedAt: Date.now(),
      isOnlineMatch: false,
      onlineView: null,
      online: {
        connected: false,
        connecting: false,
        roomCode: null,
        isPrivate: true,
        status: 'IDLE',
        players: [],
        yourId: null,
        secret: null,
        maxPlayers: 4,
        error: null,
        buyDeadline: null,
        turnDeadline: null,
        chat: []
      },

      setScreen: (s) => set({ screen: s }),

      dismissLobbyReward: () => set({ pendingLobbyReward: null }),

      setAccountModalOpen: (open) => set({ accountModalOpen: open }),

      registerAccount: async ({ username, provider }) => {
        const clean = username.trim().replace(/\s+/g, ' ').slice(0, 20);
        if (clean.length < 3) {
          return { ok: false, error: 'Inserisci un username di almeno 3 caratteri.' };
        }
        const st = get();
        const accountId = st.account?.id ?? `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

        if (isAdminAccount(clean)) {
          const nextAccount: PlayerAccount = {
            id: accountId,
            username: clean,
            provider,
            createdAt: st.account?.createdAt ?? Date.now(),
            onboarded: true
          };
          set({
            account: nextAccount,
            playerName: clean,
            accountModalOpen: false
          });
          st.setToast('Modalità ADMIN attiva: crediti infiniti e tutti i tavoli sbloccati! 👑');
          return { ok: true };
        }

        const key = clean.toLowerCase();

        // Check local registry first (works offline)
        const reg = readLocalUsernameRegistry();
        const existingLocal = reg[key];
        if (existingLocal && existingLocal !== accountId) {
          return { ok: false, error: 'Questo username è già in uso. Scegline un altro.' };
        }

        // Check server registry if online (graceful offline fallback)
        if (typeof fetch !== 'undefined' && location.protocol !== 'file:' && location.protocol !== 'ramino:') {
          try {
            const res = await fetch('/api/account/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username: clean, provider, accountId })
            });
            if (res.status === 409) {
              const data = (await res.json().catch(() => ({}))) as { error?: string };
              return { ok: false, error: data.error ?? 'Questo username è già in uso. Scegline un altro.' };
            }
          } catch {
            // Offline or local dev without API server: rely on local uniqueness registry
          }
        }

        // Free previous username belonging to this accountId
        for (const [k, owner] of Object.entries(reg)) {
          if (owner === accountId && k !== key) delete reg[k];
        }
        reg[key] = accountId;
        writeLocalUsernameRegistry(reg);

        const nextAccount: PlayerAccount = {
          id: accountId,
          username: clean,
          provider,
          createdAt: st.account?.createdAt ?? Date.now(),
          onboarded: true
        };
        set({
          account: nextAccount,
          playerName: clean,
          accountModalOpen: false
        });
        st.setToast(`Benvenuto al Club, ${clean}!`);
        return { ok: true };
      },

      setPref: (k, v) => {
        set({ [k]: v } as Partial<AppState>);
        if (k === 'theme' && typeof document !== 'undefined') {
          if (v === 'system') document.documentElement.removeAttribute('data-theme');
          else document.documentElement.setAttribute('data-theme', v as string);
        }
      },

      saveCustomRules: (rules, saveAsPreset = false) => {
        const normalized = normalizeRules(rules);
        set((st) => ({
          customRules: normalized,
          savedPresets: saveAsPreset
            ? [normalized, ...st.savedPresets.filter((p) => p.id !== normalized.id)].slice(0, 8)
            : st.savedPresets
        }));
        get().setToast('Regole della casa salvate!');
      },

      refreshAdaptiveOpponents: (count = 3) => {
        const picks = selectOpponents({
          playerElo: get().offlineElo,
          count,
          mode: get().difficulty,
          seed: Date.now()
        });
        set({ selectedBotIds: picks.map((p) => p.bot.id) });
      },

      toggleBotOpponent: (botId) => {
        set((st) => {
          const exists = st.selectedBotIds.includes(botId);
          if (exists && st.selectedBotIds.length > 1) {
            return { selectedBotIds: st.selectedBotIds.filter((id) => id !== botId) };
          }
          if (!exists && st.selectedBotIds.length < 3) {
            return { selectedBotIds: [...st.selectedBotIds, botId] };
          }
          return st;
        });
      },

      claimFreeChips: () => {
        const st = get();
        const status = getFreeBonusStatus(st.wallet.lastFreeClaimAt);
        if (!status.ready) return false;
        playTone('buy', st.soundOn);
        haptic([20, 35, 20], st.hapticsOn);
        set({
          wallet: {
            ...st.wallet,
            chips: st.wallet.chips + FREE_BONUS_CHIPS,
            lastFreeClaimAt: Date.now()
          }
        });
        st.setToast(`🎁 +${FREE_BONUS_CHIPS} Fiche bonus riscosse! Prossimo tra 4 ore.`);
        return true;
      },

      selectCasinoTable: (tableId) => {
        const st = get();
        const table = getCasinoTableById(tableId);
        const isAdmin = isAdminAccount(st.playerName);
        const level = getLevelFromTrophies(st.wallet.trophies).level;
        if (!isAdmin && level < table.minLevel) {
          playTone('error', st.soundOn);
          st.setToast(`🔒 ${table.nameIt} si sblocca al Livello ${table.minLevel}!`);
          return false;
        }
        const picks = selectOpponents({
          playerElo: table.targetBotElo,
          count: 3,
          mode: st.difficulty,
          seed: Date.now()
        });
        set({
          wallet: { ...st.wallet, selectedTableId: table.id },
          selectedBotIds: picks.map((p) => p.bot.id)
        });
        if (!isAdmin && st.wallet.chips < table.entryFee) {
          st.setToast(`${table.nameIt} selezionato — fiche basse (${st.wallet.chips}/${table.entryFee})`);
        } else {
          st.setToast(`Tavolo attivo: ${table.badge} ${table.nameIt} (${table.entryFee} fiche)`);
        }
        return true;
      },

      cancelPendingMatch: () => {
        const st = get();
        const stake = st.activeMatchStake;
        const shouldRefund = Boolean(stake && !stake.matchId);
        set({
          pendingMatch: null,
          activeMatchStake: null,
          wallet: shouldRefund && stake
            ? {
                ...st.wallet,
                chips: st.wallet.chips + stake.entryFee,
                totalChipsSpent: Math.max(0, st.wallet.totalChipsSpent - stake.entryFee)
              }
            : st.wallet
        });
        if (shouldRefund && stake) {
          st.setToast(`Partita annullata: +${stake.entryFee} fiche rimborsate`);
        }
      },

      pendingMatch: null,
      singleExtraction: null,
      startOfflineMatch: (opts) => {
        const st = get();
        const { localGame, pendingMatch } = st;
        if (pendingMatch) return;
        if (localGame && localGame.phase !== 'MATCH_END' &&
            !window.confirm('Hai una partita in corso. Sostituirla con una nuova?')) return;
        const table = getCasinoTableById(st.wallet.selectedTableId);
        const isAdmin = isAdminAccount(st.playerName);
        if (!isAdmin && st.wallet.chips < table.entryFee) {
          playTone('error', st.soundOn);
          st.setToast(`Fiche insufficienti per ${table.nameIt} (${table.entryFee} fiche). Riscuoti il bonus 4h o scegli un tavolo più basso!`);
          return;
        }
        set({
          wallet: isAdmin
            ? st.wallet
            : {
                ...st.wallet,
                chips: st.wallet.chips - table.entryFee,
                totalChipsSpent: st.wallet.totalChipsSpent + table.entryFee
              },
          activeMatchStake: { tableId: table.id, entryFee: isAdmin ? 0 : table.entryFee, matchId: null },
          lastMatchReward: null,
          pendingMatch: opts,
          singleExtraction: null
        });
      },
      startSingleMatchExtraction: (opts) => {
        const st = get();
        const { localGame } = st;
        if (!opts?.skipConfirm && localGame && localGame.phase !== 'MATCH_END' &&
            !window.confirm('Hai una partita in corso. Sostituirla con una nuova?')) return;
        const table = getCasinoTableById(st.wallet.selectedTableId);
        const isAdmin = isAdminAccount(st.playerName);
        if (!isAdmin && st.wallet.chips < table.entryFee) {
          playTone('error', st.soundOn);
          st.setToast(`Fiche insufficienti per ${table.nameIt} (${table.entryFee} fiche). Riscuoti il bonus 4h o scegli un tavolo più basso!`);
          return;
        }
        clearTimers();
        const seed = `rms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const contract = drawSingleMatchContract(seed);
        set({
          wallet: isAdmin
            ? st.wallet
            : {
                ...st.wallet,
                chips: st.wallet.chips - table.entryFee,
                totalChipsSpent: st.wallet.totalChipsSpent + table.entryFee
              },
          activeMatchStake: { tableId: table.id, entryFee: isAdmin ? 0 : table.entryFee, matchId: null },
          lastMatchReward: null,
          singleExtraction: {
            seed,
            contract,
            playerCount: opts?.playerCount,
            customRules: opts?.customRules
          },
          pendingMatch: null,
          botActivity: null,
          buySecondsLeft: 0
        });
      },
      confirmSingleMatchStart: () => {
        const st = get();
        const ext = st.singleExtraction;
        if (!ext) return;
        const rules = createSingleMatchRules(ext.contract, ext.customRules ?? st.customRules);
        const isAdmin = isAdminAccount(st.playerName);
        const table = getCasinoTableById(st.wallet.selectedTableId);
        set({
          ...(isAdmin ? { activeMatchStake: { tableId: table.id, entryFee: 0, matchId: null } } : {}),
          singleExtraction: null,
          pendingMatch: {
            singleContract: ext.contract,
            seed: ext.seed,
            playerCount: ext.playerCount,
            customRules: rules,
            ranked: ext.ranked
          }
        });
      },
      rematchSingleSameContract: (contract) => {
        const st = get();
        const table = getCasinoTableById(st.wallet.selectedTableId);
        const isAdmin = isAdminAccount(st.playerName);
        if (!isAdmin && st.wallet.chips < table.entryFee) {
          playTone('error', st.soundOn);
          st.setToast(`Fiche insufficienti per ${table.nameIt} (${table.entryFee} fiche). Riscuoti il bonus 4h o scegli un tavolo più basso!`);
          return;
        }
        clearTimers();
        const seed = `rms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const rules = createSingleMatchRules(contract, st.customRules);
        set({
          wallet: isAdmin
            ? st.wallet
            : {
                ...st.wallet,
                chips: st.wallet.chips - table.entryFee,
                totalChipsSpent: st.wallet.totalChipsSpent + table.entryFee
              },
          activeMatchStake: { tableId: table.id, entryFee: isAdmin ? 0 : table.entryFee, matchId: null },
          lastMatchReward: null,
          singleExtraction: null,
          pendingMatch: {
            singleContract: contract,
            seed,
            customRules: rules
          },
          botActivity: null,
          buySecondsLeft: 0
        });
      },
      cancelSingleExtraction: () => {
        const st = get();
        const stake = st.activeMatchStake;
        const shouldRefund = Boolean(stake && !stake.matchId);
        set({
          singleExtraction: null,
          activeMatchStake: null,
          screen: 'LOBBY',
          wallet: shouldRefund && stake
            ? {
                ...st.wallet,
                chips: st.wallet.chips + stake.entryFee,
                totalChipsSpent: Math.max(0, st.wallet.totalChipsSpent - stake.entryFee)
              }
            : st.wallet
        });
      },
      dealMatch: () => {
        const pending = get().pendingMatch;
        if (!pending) return;
        const { quick = false, playerCount, customRules, ranked = false, singleContract, seed: fixedSeed } = pending;
        clearTimers();
        const st = get();
        const activeTable = getCasinoTableById(st.activeMatchStake?.tableId ?? st.wallet.selectedTableId);
        const neededBots = Math.max(1, (playerCount ?? 4) - 1);
        const adaptiveElo = Math.round((st.offlineElo + activeTable.targetBotElo) / 2);
        const bots = selectOpponents({
          playerElo: adaptiveElo,
          count: neededBots,
          mode: 'ADAPTIVE',
          seed: Date.now()
        }).map((x) => x.bot);
        const rules = singleContract
          ? createSingleMatchRules(singleContract, customRules ?? st.customRules)
          : normalizeRules(
              customRules ??
                (quick
                  ? { ...st.customRules, handContracts: QUICK_4_CONTRACTS, totalHands: 4, name: 'Partita Veloce (4 Mani)' }
                  : st.customRules)
            );
        const seed = fixedSeed ?? `rm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const game = createGame({
          matchId: seed,
          seed,
          rules,
          players: [
            { id: 'human', name: st.playerName || 'Tu', isBot: false, elo: st.offlineElo },
            ...bots.map((b) => ({
              id: b.id,
              name: b.name,
              isBot: true,
              botProfileId: b.id,
              elo: st.botElos[b.id]?.elo ?? b.elo
            }))
          ]
        });
        const view = getPlayerView(game, 'human');
        handIntroPending = false;
        botCtxMap.clear();
        set({
          pendingMatch: null,
          activeMatchStake: st.activeMatchStake
            ? { ...st.activeMatchStake, matchId: game.matchId }
            : { tableId: st.wallet.selectedTableId, entryFee: 0, matchId: game.matchId },
          turnStartedAt: Date.now(),
          localGame: game,
          groups: [],
          handOrder: sortCardsBySuit(view.viewerHand).map((c) => c.id),
          selectedIds: [],
          tutorHint: null,
          rankedMode: ranked,
          isOnlineMatch: false,
          screen: 'TABLE',
          buySecondsLeft: 0,
          botActivity: null,
          lastTableAction: null
        });
        playTone('card', st.soundOn);
        get().stepBotsIfNeeded();
      },

      resumeSavedMatch: () => {
        const g = get().localGame;
        if (!g) return;
        set({ isOnlineMatch: false, screen: 'TABLE', selectedIds: [] });
        get().stepBotsIfNeeded();
      },

      quitToLobby: () => {
        clearTimers();
        set({ screen: 'LOBBY', selectedIds: [], tutorHint: null, botActivity: null });
      },

      setToast: (msg) => {
        if (toastTimer) clearTimeout(toastTimer);
        set({ toast: msg });
        if (msg) {
          toastTimer = setTimeout(() => set({ toast: null }), 2600);
        }
      },

      unlockAchievement: (id) => {
        set((st) => {
          if (st.stats.unlockedAchievements.includes(id)) return st;
          return {
            stats: {
              ...st.stats,
              unlockedAchievements: [...st.stats.unlockedAchievements, id]
            }
          };
        });
      },

      toggleCardSelect: (cardId) => {
        playTone('card', get().soundOn);
        set((st) => ({
          selectedIds: st.selectedIds.includes(cardId)
            ? st.selectedIds.filter((id) => id !== cardId)
            : [...st.selectedIds, cardId]
        }));
      },

      clearSelection: () => set({ selectedIds: [] }),

      groupSelection: () => set(st => {
        const view = getActiveGameView(st);
        if (!view) return st;
        const order = st.handOrder.filter(id => view.viewerHand.some(c => c.id === id));
        for (const card of view.viewerHand) if (!order.includes(card.id)) order.push(card.id);
        const block = order.filter(id => st.selectedIds.includes(id));
        if (block.length < 2) return st;
        const rest = order.filter(id => !block.includes(id));
        rest.splice(order.indexOf(block[0]!), 0, ...block);
        return {
          handOrder: rest, selectedIds: [],
          groups: [...retainGroups(st.groups, rest.filter(id => !block.includes(id))), block]
        };
      }),

      ungroup: () => set(st => ({
        groups: st.groups.filter(group => !group.some(id => st.selectedIds.includes(id))),
        selectedIds: []
      })),

      reorderHand: (fromId, toId) => set(st => {
        const order = st.handOrder;
        if (!order.includes(fromId) || !order.includes(toId)) return st;
        const source = st.groups.find(g => g.includes(fromId)) ?? [fromId];
        const target = st.groups.find(g => g.includes(toId)) ?? [toId];
        if (source.includes(toId)) return st;
        const rest = order.filter(id => !source.includes(id));
        const forward = order.indexOf(fromId) < order.indexOf(toId);
        rest.splice(rest.indexOf(target[0]!) + (forward ? target.length : 0), 0, ...source);
        return { handOrder: rest };
      }),

      sortHand: (by) => {
        const view = getActiveGameView(get());
        if (!view) return;
        const sorted = by === 'rank' ? sortCardsByRank(view.viewerHand) : sortCardsBySuit(view.viewerHand);
        const handOrder: string[] = [];
        for (const c of sorted) {
          if (!handOrder.includes(c.id)) handOrder.push(...(get().groups.find(g => g.includes(c.id)) ?? [c.id]));
        }
        set({ handOrder });
        playTone('card', get().soundOn);
      },

      requestTutorHint: () => {
        const st = get();
        if (st.rankedMode) {
          st.setToast('Tutor disattivato in modalità Classificata');
          return;
        }
        const view = getActiveGameView(st);
        if (!view) return;
        const hint = suggestBestMove(view);
        set({ tutorHint: hint });
      },

      dismissTutorHint: () => set({ tutorHint: null }),

      dispatchGameAction: (action) => {
        const st = get();
        if (st.isOnlineMatch) {
          st.sendOnlineAction(action);
          return true;
        }
        const game = st.localGame;
        if (!game) return false;
        const prevHandNumber = game.handNumber;
        const prevPhase = game.phase;
        const res = applyAction(game, action);
        if (!res.ok) {
          if ('playerId' in action && action.playerId === 'human') playTone('error', st.soundOn);
          if ('playerId' in action && action.playerId === 'human') {
            set((s) => ({ invalidAttempts: s.invalidAttempts + 1 }));
          }
          st.setToast(res.error ?? 'Mossa non valida');
          return false;
        }

        const nextGame = res.state;
        const human = nextGame.players.find((p) => p.id === 'human');
        const nextOrder = st.handOrder.filter((id) => human?.hand.some((c) => c.id === id));
        if (human) {
          for (const c of human.hand) if (!nextOrder.includes(c.id)) nextOrder.push(c.id);
        }

        // Track readable last action & optional natural bot speech bubble
        const actorId = 'playerId' in action ? action.playerId : undefined;
        const actor = actorId ? game.players.find((p) => p.id === actorId) : undefined;
        let nextLastAction = st.lastTableAction;
        if (actor && actorId) {
          const feed = summarizeActionForFeed(actor.name, action, game);
          if (feed) {
            nextLastAction = {
              playerId: actorId,
              playerName: actor.name,
              summary: feed.summary,
              card: feed.card,
              timestamp: Date.now()
            };
            if (actionNoticeTimer) clearTimeout(actionNoticeTimer);
            actionNoticeTimer = setTimeout(() => {
              set({ lastTableAction: null });
            }, 3800);
          }
        }

        let nextInvalidAttempts = st.invalidAttempts;
        let nextUnopenedTurns = st.unopenedTurns;
        let nextTurnStartedAt = st.turnStartedAt;

        if ('playerId' in action && action.playerId === 'human') {
          nextInvalidAttempts = 0;
          if (action.type === 'OPEN_HAND') nextUnopenedTurns = 0;
          if (action.type === 'DISCARD' && !human?.hasOpened) nextUnopenedTurns += 1;
          nextTurnStartedAt = Date.now();
        }
        if (nextGame.handNumber !== prevHandNumber) {
          nextUnopenedTurns = 0;
          nextInvalidAttempts = 0;
          nextTurnStartedAt = Date.now();
          handIntroPending = true;
          nextLastAction = null;
        } else if (
          nextGame.players[nextGame.currentTurnIndex]?.id === 'human' &&
          game.players[game.currentTurnIndex]?.id !== 'human'
        ) {
          nextTurnStartedAt = Date.now();
        }

        if (actorId === 'human') {
          if (action.type === 'OPEN_HAND') {
            playTone('open', st.soundOn);
            haptic(30, st.hapticsOn);
            const handContract = game.rules.handContracts[game.handNumber - 1];
            if (handContract === 'FOUR_OF_A_KIND') st.unlockAchievement('poker_opener');
            if (handContract === 'STRAIGHT_FLUSH_5') st.unlockAchievement('straight_flush');
            const usedJoker = action.groups.flat().some((id) => id.startsWith('joker-'));
            if (!usedJoker) st.unlockAchievement('clean_opener');
          } else if (action.type === 'REQUEST_BUY') {
            playTone('buy', st.soundOn);
            haptic([25, 40, 25], st.hapticsOn);
            st.setToast('Richiesta COMPRO inviata!');
          } else if (action.type === 'REPLACE_JOKER') {
            playTone('open', st.soundOn);
            st.unlockAchievement('joker_thief');
          } else {
            playTone('card', st.soundOn);
          }
        }

        let updatedStats = st.stats;
        let offlineElo = st.offlineElo;
        const botElos = { ...st.botElos };
        let replays = st.replays;
        let nextWallet = st.wallet;
        let nextMatchReward = st.lastMatchReward;
        let nextPendingLobbyReward = st.pendingLobbyReward;

        // Track daily progress & stats on transitions
        const today = todayKey();
        const daily = updatedStats.dailyProgress.date === today
          ? { ...updatedStats.dailyProgress }
          : { date: today, plays: 0, buys: 0, opens: 0 };

        if (action.type === 'OPEN_HAND' && action.playerId === 'human') {
          daily.opens += 1;
          const okMap = { ...updatedStats.openingsByHand };
          const cur = okMap[prevHandNumber] ?? { tries: 0, ok: 0 };
          okMap[prevHandNumber] = { tries: cur.tries, ok: cur.ok + 1 };
          updatedStats = { ...updatedStats, openingsByHand: okMap, dailyProgress: daily };
        }
        if (action.type === 'REPLACE_JOKER' && action.playerId === 'human') {
          updatedStats = { ...updatedStats, jokerSwaps: updatedStats.jokerSwaps + 1 };
        }

        if ((nextGame.phase === 'HAND_END' || nextGame.phase === 'MATCH_END') && prevPhase !== nextGame.phase && human) {
          const sum = nextGame.lastHandSummary;
          if (sum) {
            const humanEntry = sum.entries.find((e) => e.playerId === 'human');
            if (humanEntry) {
              daily.buys += humanEntry.buysUsed;
              const okMap = { ...updatedStats.openingsByHand };
              const cur = okMap[sum.handNumber] ?? { tries: 0, ok: 0 };
              okMap[sum.handNumber] = { tries: cur.tries + 1, ok: cur.ok };
              updatedStats = {
                ...updatedStats,
                handsPlayed: updatedStats.handsPlayed + 1,
                totalBuys: updatedStats.totalBuys + humanEntry.buysUsed,
                totalPoints: updatedStats.totalPoints + humanEntry.deltaPoints,
                handCloseWins: updatedStats.handCloseWins + (humanEntry.closedInHand ? 1 : 0),
                openingsByHand: okMap,
                dailyProgress: daily
              };
              if (humanEntry.buysUsed >= 3) st.unlockAchievement('serial_buyer');
              if (humanEntry.closedInHand && sum.contract === 'HAND_CLOSE') st.unlockAchievement('hand_close_8');
            }
          }
        }

        if (nextGame.phase === 'MATCH_END' && prevPhase !== 'MATCH_END' && human) {
          if (nextGame.winnerId === 'human') playTone('win', st.soundOn);
          const won = nextGame.winnerId === 'human';
          daily.plays += 1;
          updatedStats = {
            ...updatedStats,
            matchesPlayed: updatedStats.matchesPlayed + 1,
            matchesWon: updatedStats.matchesWon + (won ? 1 : 0),
            dailyProgress: daily
          };
          if (won) {
            st.unlockAchievement('first_win');
            if (human.totalBuys === 0) st.unlockAchievement('no_buy_win');
            if (human.totalScore < 0) st.unlockAchievement('under_zero');
            if (nextGame.players.some((p) => p.botProfileId && getBotById(p.botProfileId)?.archetype === 'SQUALO')) {
              st.unlockAchievement('beat_shark');
            }
          }

          const deltas = computeEloDeltas(
            nextGame.players.map((p) => ({ id: p.id, elo: p.elo, score: p.totalScore }))
          );
          offlineElo = Math.max(800, offlineElo + (deltas.human ?? 0));
          for (const p of nextGame.players) {
            if (p.isBot && p.botProfileId) {
              const prev = botElos[p.botProfileId] ?? { elo: p.elo, wins: 0, games: 0 };
              botElos[p.botProfileId] = {
                elo: Math.max(800, prev.elo + (deltas[p.id] ?? 0)),
                games: prev.games + 1,
                wins: prev.wins + (nextGame.winnerId === p.id ? 1 : 0)
              };
            }
          }

          const winnerName = nextGame.players.find((p) => p.id === nextGame.winnerId)?.name ?? '—';
          const sortedStanding = nextGame.players
            .slice()
            .sort((a, b) => {
              if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
              return a.totalScore - b.totalScore;
            });
          const placement = Math.max(1, sortedStanding.findIndex((p) => p.id === 'human') + 1);
          const tableId = st.activeMatchStake?.tableId ?? st.wallet.selectedTableId ?? CASINO_TABLES[0]!.id;
          const handsWon = nextGame.handHistory.filter((h) => h.closerId === 'human').length;
          const settlement = computeMatchSettlement({
            matchId: nextGame.matchId,
            wallet: st.wallet,
            tableId,
            won,
            placement,
            totalHands: nextGame.rules.totalHands,
            handsWon,
            closedInHand: Boolean(nextGame.lastHandSummary?.closedInHand && nextGame.lastHandSummary?.closerId === 'human')
          });
          nextWallet = settlement.wallet;
          nextMatchReward = settlement.reward;
          nextPendingLobbyReward = settlement.reward;
          if (settlement.reward.leveledUp) {
            st.setToast(`🎉 Livello ${settlement.reward.newLevel}! Nuovo bonus: +${getLevelWinBonus(settlement.reward.newLevel)} Fiche`);
          }
          replays = [
            {
              id: nextGame.matchId,
              seed: nextGame.seed,
              date: new Date().toLocaleString('it-IT'),
              players: nextGame.players.map((p) => ({ id: p.id, name: p.name, isBot: p.isBot, elo: p.elo })),
              rules: nextGame.rules,
              actions: nextGame.actionLog.slice(),
              winnerName,
              handCount: nextGame.handNumber
            },
            ...replays
          ].slice(0, 12);
        }

        set({
          localGame: nextGame,
          handOrder: nextOrder,
          groups: nextGame.handNumber === prevHandNumber ? retainGroups(st.groups, nextOrder) : [],
          selectedIds: actorId !== 'human' && nextGame.handNumber === prevHandNumber
            ? st.selectedIds.filter(id => nextOrder.includes(id)) : [],
          tutorHint: null,
          stats: updatedStats,
          offlineElo,
          botElos,
          replays,
          wallet: nextWallet,
          lastMatchReward: nextMatchReward,
          pendingLobbyReward: nextPendingLobbyReward,
          lastTableAction: nextLastAction,
          botActivity: nextGame.handNumber === prevHandNumber &&
            (nextGame.phase === 'PLAY' || nextGame.phase === 'DRAW') &&
            nextGame.players[nextGame.currentTurnIndex]?.id === st.botActivity?.playerId
            ? st.botActivity : null,
          invalidAttempts: nextInvalidAttempts,
          unopenedTurns: nextUnopenedTurns,
          turnStartedAt: nextTurnStartedAt
        });

        get().stepBotsIfNeeded();
        return true;
      },

      applyTutorSuggestion: (hint) => {
        const st = get();
        const view = getActiveGameView(st);
        if (!view) return;
        const pid = view.viewerId;
        switch (hint.kind) {
          case 'DRAW_STOCK':
            st.dispatchGameAction({ type: 'DRAW_STOCK', playerId: pid });
            break;
          case 'DRAW_DISCARD':
            st.dispatchGameAction({ type: 'DRAW_DISCARD', playerId: pid });
            break;
          case 'BUY':
            st.dispatchGameAction({ type: 'REQUEST_BUY', playerId: pid });
            break;
          case 'PASS_BUY':
            st.dispatchGameAction({ type: 'PASS_BUY', playerId: pid });
            break;
          case 'OPEN':
            if (hint.groups && hint.groups.length > 0) {
              st.dispatchGameAction({ type: 'OPEN_HAND', playerId: pid, groups: hint.groups });
            }
            break;
          case 'MELD':
            if (hint.cardIds && hint.cardIds.length >= 3) {
              st.dispatchGameAction({ type: 'PLAY_MELD', playerId: pid, cardIds: hint.cardIds });
            }
            break;
          case 'ATTACH':
            if (hint.meldId && hint.cardIds && hint.cardIds.length > 0) {
              st.dispatchGameAction({ type: 'ATTACH_CARDS', playerId: pid, meldId: hint.meldId, cardIds: hint.cardIds });
            }
            break;
          case 'SWAP_JOKER':
            if (hint.meldId && hint.jokerCardId && hint.cardIds?.[0]) {
              st.dispatchGameAction({
                type: 'REPLACE_JOKER',
                playerId: pid,
                meldId: hint.meldId,
                jokerCardId: hint.jokerCardId,
                replacementCardId: hint.cardIds[0]
              });
            }
            break;
          case 'DISCARD':
            if (hint.cardIds?.[0]) {
              set({ selectedIds: [hint.cardIds[0]] });
              st.dispatchGameAction({ type: 'DISCARD', playerId: pid, cardId: hint.cardIds[0] });
            }
            break;
        }
      },

      stepBotsIfNeeded: () => {
        clearTimers();
        const st = get();
        if (st.isOnlineMatch || !st.localGame || st.screen !== 'TABLE') return;
        const g = st.localGame;
        if (g.phase === 'HAND_END' || g.phase === 'MATCH_END') {
          set({ buySecondsLeft: 0, botActivity: null });
          return;
        }

        if (g.phase === 'BUY_WINDOW' && g.buyWindow) {
          const bw = g.buyWindow;
          const humanCanBuy =
            bw.eligibleBuyers.includes('human') &&
            !bw.buyRequests.includes('human') &&
            !bw.passedBuyers.includes('human');
          const humanIsNextTurn = bw.nextTurnPlayerId === 'human' && !bw.turnPlayerPassedPriority;

          const pendingBotBuyer = bw.eligibleBuyers.find((id) => {
            const p = g.players.find((x) => x.id === id);
            return p?.isBot && !bw.buyRequests.includes(id) && !bw.passedBuyers.includes(id);
          });

          if (pendingBotBuyer) {
            const p = g.players.find((x) => x.id === pendingBotBuyer);
            const profile = p?.botProfileId ? getBotById(p.botProfileId) ?? BOT_ROSTER[0]! : BOT_ROSTER[0]!;
            const ctx = getOrCreateBotCtx(profile, g.seed);
            const dec = chooseBotAction(getPlayerView(g, pendingBotBuyer), { ...ctx, rng: { ...ctx.rng } }, { deepThink: true });
            // A buy decision is not a new turn. Keep the clock for actual turns only.
            const delay = st.gamePace === 'FAST' ? 200 : 450;
            set({ botActivity: null });

            botStepTimer = setTimeout(() => {
              const cur = get().localGame;
              if (!cur || cur.phase !== 'BUY_WINDOW') return;
              ctx.rng = dec.rng;
              if (dec.action.type === 'REQUEST_BUY') {
                get().setToast(`${p?.name ?? 'Bot'} vuole COMPRARE!`);
              }
              get().dispatchGameAction(dec.action);
            }, delay);
            return;
          }

          if (humanCanBuy) {
            let remaining = Math.max(1, g.rules.buyWindowMs / 1000);
            set({ buySecondsLeft: Number(remaining.toFixed(1)), botActivity: null });
            buyCountdownInterval = setInterval(() => {
              remaining -= 0.1;
              if (remaining <= 0) {
                if (buyCountdownInterval) clearInterval(buyCountdownInterval);
                set({ buySecondsLeft: 0 });
                const cur = get().localGame;
                if (cur && cur.phase === 'BUY_WINDOW') {
                  get().dispatchGameAction({ type: 'PASS_BUY', playerId: 'human' });
                }
              } else {
                set({ buySecondsLeft: Number(remaining.toFixed(1)) });
              }
            }, 100);
            return;
          }

          if (humanIsNextTurn) {
            set({ buySecondsLeft: 0, botActivity: null });
            return;
          }

          // Bot is next to draw & all buyers answered -> pause naturally before deciding
          const nextP = g.players.find((x) => x.id === bw.nextTurnPlayerId);
          const nextProfile = nextP?.botProfileId ? getBotById(nextP.botProfileId) ?? BOT_ROSTER[0]! : BOT_ROSTER[0]!;
          const delay = st.gamePace === 'FAST' ? 250 : 550;
          set({ buySecondsLeft: 0, botActivity: null });
          botStepTimer = setTimeout(() => {
            const cur = get().localGame;
            if (!cur || cur.phase !== 'BUY_WINDOW') return;
            const curNext = cur.players.find((x) => x.id === cur.buyWindow!.nextTurnPlayerId);
            if (curNext?.isBot) {
              const ctx = getOrCreateBotCtx(nextProfile, cur.seed);
              const dec = chooseBotAction(getPlayerView(cur, curNext.id), ctx, { deepThink: true });
              ctx.rng = dec.rng;
              get().dispatchGameAction(dec.action);
            } else {
              get().dispatchGameAction({ type: 'RESOLVE_BUY_WINDOW' });
            }
          }, delay);
          return;
        }

        set({ buySecondsLeft: 0 });
        const current = g.players[g.currentTurnIndex]!;
        if (!current.isBot) {
          handIntroPending = false;
          set({ botActivity: null });
          return;
        }

        // Give the human player 3.2s at the start of every hand to read the goal & inspect their 13 cards
        if (handIntroPending) {
          handIntroPending = false;
          const introMs = st.gamePace === 'FAST' ? 1000 : 3200;
          set({ botActivity: null });
          botStepTimer = setTimeout(() => {
            get().stepBotsIfNeeded();
          }, introMs);
          return;
        }

        const profile = current.botProfileId ? getBotById(current.botProfileId) ?? BOT_ROSTER[0]! : BOT_ROSTER[0]!;
        const ctx = getOrCreateBotCtx(profile, g.seed);
        const dec = chooseBotAction(getPlayerView(g, current.id), { ...ctx, rng: { ...ctx.rng } }, { deepThink: true });

        const activity = st.botActivity?.playerId === current.id ? st.botActivity : {
          playerId: current.id, startedAt: Date.now(), durationMs: botTurnMs[st.gamePace]
        };
        if (activity !== st.botActivity) set({ botActivity: activity });
        const remaining = Math.max(0, activity.startedAt + activity.durationMs - Date.now());
        // Reserve the end of the countdown for discarding, even with multiple melds.
        const delay = dec.action.type === 'DISCARD' ? remaining :
          Math.round(remaining * (g.phase === 'DRAW' ? 0.35 : 0.45));

        botStepTimer = setTimeout(() => {
          const cur = get().localGame;
          if (!cur || cur.phase === 'HAND_END' || cur.phase === 'MATCH_END') return;
          const actP = cur.players[cur.currentTurnIndex]!;
          if (!actP.isBot || actP.id !== current.id) return;
          ctx.rng = dec.rng;
          const ok = get().dispatchGameAction(dec.action);
          if (!ok) {
            if (cur.phase === 'DRAW') {
              get().dispatchGameAction({ type: 'DRAW_STOCK', playerId: actP.id });
            } else if (cur.phase === 'PLAY') {
              const fallback = fallbackDiscard(cur);
              if (fallback) get().dispatchGameAction(fallback);
            }
          }
        }, delay);
      },

      createTournament: (size) => {
        const bots = selectOpponents({
          playerElo: get().offlineElo,
          count: 3,
          mode: 'ADAPTIVE',
          seed: Date.now()
        });
        const pool = [
          { id: 'human', name: get().playerName || 'Tu', elo: get().offlineElo, isHuman: true },
          ...BOT_ROSTER.slice(0, size - 1).map((b, idx) => {
            const pick = idx < bots.length ? bots[idx]!.bot : b;
            return { id: pick.id, name: pick.name, elo: pick.elo, isHuman: false };
          })
        ];
        const unique: typeof pool = [];
        const seen = new Set<string>();
        for (const p of pool) {
          if (!seen.has(p.id)) { unique.push(p); seen.add(p.id); }
        }
        for (const b of BOT_ROSTER) {
          if (unique.length >= size) break;
          if (!seen.has(b.id)) { unique.push({ id: b.id, name: b.name, elo: b.elo, isHuman: false }); seen.add(b.id); }
        }
        const matches: TournamentMatch[] = [];
        for (let i = 0; i < size; i += 2) {
          matches.push({
            id: `r1-m${i / 2}`,
            round: 1,
            p1: unique[i]!,
            p2: unique[i + 1]!,
            winnerId: null
          });
        }
        set({ tournament: { size, matches, championName: null } });
      },

      playTournamentRound: () => {
        const t = get().tournament;
        if (!t || t.championName) return;
        const maxRound = Math.max(...t.matches.map((m) => m.round));
        const current = t.matches.filter((m) => m.round === maxRound && !m.winnerId);
        if (current.length === 0) return;

        const updated = t.matches.map((m) => {
          if (m.round !== maxRound || m.winnerId) return m;
          const p1Score = Math.round(Math.random() * 80 - 10 + (1500 - m.p1.elo) * 0.04);
          const p2Score = Math.round(Math.random() * 80 - 10 + (1500 - m.p2.elo) * 0.04);
          const humanBias = m.p1.isHuman ? -12 : m.p2.isHuman ? 12 : 0;
          const p1Wins = p1Score + humanBias <= p2Score;
          return {
            ...m,
            winnerId: p1Wins ? m.p1.id : m.p2.id,
            scoreText: `${p1Score} - ${p2Score}`
          };
        });

        const roundWinners = updated
          .filter((m) => m.round === maxRound)
          .map((m) => (m.winnerId === m.p1.id ? m.p1 : m.p2));

        if (roundWinners.length === 1) {
          const champ = roundWinners[0]!;
          if (champ.isHuman) get().unlockAchievement('tournament_champ');
          set({ tournament: { ...t, matches: updated, championName: champ.name } });
          get().setToast(`Campione del Torneo: ${champ.name}!`);
          return;
        }

        const nextMatches: TournamentMatch[] = [...updated];
        for (let i = 0; i < roundWinners.length; i += 2) {
          nextMatches.push({
            id: `r${maxRound + 1}-m${i / 2}`,
            round: maxRound + 1,
            p1: roundWinners[i]!,
            p2: roundWinners[i + 1]!,
            winnerId: null
          });
        }
        set({ tournament: { ...t, matches: nextMatches } });
      },

      // Online WebSocket Client with local->prod fallback & auto-reconnect on 1012
      connectOnlineAndSend: (msg) => {
        const PRODUCTION_WS_URL = 'wss://ramino-pokerato.onrender.com/ws';
        const resolveCandidates = (): string[] => {
          const customUrl = import.meta.env.VITE_WS_URL as string | undefined;
          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          const isNative = window.location.protocol === 'file:' || window.location.protocol === 'ramino:';
          const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
          const list: string[] = [];
          if (customUrl) list.push(customUrl);
          if (isNative) {
            list.push(PRODUCTION_WS_URL);
          } else if (isLocal) {
            list.push(`${proto}//${window.location.host}/ws`, PRODUCTION_WS_URL);
          } else {
            list.push(`${proto}//${window.location.host}/ws`);
          }
          return Array.from(new Set(list));
        };

        const sendNow = (ws: WebSocket) => ws.send(JSON.stringify(msg));
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          sendNow(wsClient);
          return;
        }
        if (wsClient && (wsClient.readyState === WebSocket.CLOSING || wsClient.readyState === WebSocket.CLOSED)) {
          wsClient = null;
        }

        const candidates = resolveCandidates();
        set((st) => ({ online: { ...st.online, connecting: true, error: null } }));

        const tryConnect = (idx: number) => {
          const url = candidates[idx];
          if (!url) {
            set((st) => ({
              online: {
                ...st.online,
                connected: false,
                connecting: false,
                error: 'Impossibile connettersi al server multiplayer. Verifica la connessione internet e riprova.'
              }
            }));
            return;
          }

          let opened = false;
          let fallbackTriggered = false;
          let socket: WebSocket;
          try {
            socket = new WebSocket(url);
          } catch {
            tryConnect(idx + 1);
            return;
          }
          wsClient = socket;

          const fallback = () => {
            if (opened || fallbackTriggered) return;
            fallbackTriggered = true;
            try {
              socket.close();
            } catch {
              // ignore
            }
            if (wsClient === socket) wsClient = null;
            tryConnect(idx + 1);
          };

          const timeout = idx < candidates.length - 1 ? window.setTimeout(fallback, 2200) : null;

          socket.onopen = () => {
            opened = true;
            if (timeout) clearTimeout(timeout);
            set((st) => ({ online: { ...st.online, connected: true, connecting: false, error: null } }));
            if (wsClient === socket) sendNow(socket);
          };

          socket.onmessage = (ev) => {
            try {
              const data = JSON.parse(String(ev.data)) as ServerToClientMessage;
              if (data.type === 'ROOM_STATE') {
                set((st) => ({
                  online: {
                    ...st.online,
                    roomCode: data.roomCode,
                    isPrivate: data.isPrivate,
                    status: data.status,
                    players: data.players,
                    yourId: data.yourId,
                    secret: data.secret,
                    maxPlayers: data.maxPlayers,
                    error: null
                  }
                }));
              } else if (data.type === 'GAME_VIEW') {
                const view = data.view as PlayerGameView;
                set((st) => {
                  const order = st.handOrder.filter((id) => view.viewerHand.some((c) => c.id === id));
                  for (const c of view.viewerHand) if (!order.includes(c.id)) order.push(c.id);
                  let nextWallet = st.wallet;
                  let nextMatchReward = st.lastMatchReward;
                  if (view.phase === 'MATCH_END') {
                    const sortedOnline = view.players
                      .slice()
                      .sort((a, b) => {
                        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
                        return a.totalScore - b.totalScore;
                      });
                    const placement = Math.max(1, sortedOnline.findIndex((p) => p.id === view.viewerId) + 1);
                    const settlement = computeMatchSettlement({
                      matchId: view.matchId,
                      wallet: st.wallet,
                      tableId: st.activeMatchStake?.tableId ?? st.wallet.selectedTableId,
                      won: view.winnerId === view.viewerId,
                      placement,
                      totalHands: view.totalHands,
                      closedInHand: Boolean(view.lastHandSummary?.closedInHand && view.lastHandSummary?.closerId === view.viewerId)
                    });
                    nextWallet = settlement.wallet;
                    nextMatchReward = settlement.reward;
                  }
                  const botTurn = data.turnDeadline != null &&
                    view.players.some(p => p.id === view.currentTurnPlayerId && p.isBot);
                  const sameTurn = st.onlineView?.matchId === view.matchId &&
                    st.online.turnDeadline === data.turnDeadline && st.botActivity?.playerId === view.currentTurnPlayerId;
                  return {
                    onlineView: view,
                    botActivity: botTurn ? (sameTurn ? st.botActivity : {
                      playerId: view.currentTurnPlayerId, startedAt: Date.now(),
                      durationMs: Math.max(1, data.turnDeadline! - data.serverTime)
                    }) : null,
                    wallet: nextWallet,
                    lastMatchReward: nextMatchReward,
                    handOrder: order,
                    groups: st.onlineView?.matchId === view.matchId && st.onlineView.handNumber === view.handNumber
                      ? retainGroups(st.groups, order) : [],
                    selectedIds: st.selectedIds.filter(id => order.includes(id)),
                    isOnlineMatch: true,
                    screen: 'TABLE',
                    online: {
                      ...st.online,
                      buyDeadline: data.buyDeadline,
                      turnDeadline: data.turnDeadline
                    }
                  };
                });
              } else if (data.type === 'CHAT_EVENT') {
                set((st) => ({
                  online: { ...st.online, chat: [...st.online.chat.slice(-29), data.message] }
                }));
              } else if (data.type === 'ERROR') {
                set((st) => ({ online: { ...st.online, error: data.message } }));
                get().setToast(data.message);
              }
            } catch {
              // ignore malformed
            }
          };

          socket.onerror = () => {
            if (!opened) {
              if (timeout) clearTimeout(timeout);
              fallback();
            }
          };

          socket.onclose = (ev) => {
            if (timeout) clearTimeout(timeout);
            if (!opened && !fallbackTriggered) {
              fallback();
              return;
            }
            if (wsClient === socket) wsClient = null;
            set((st) => ({ online: { ...st.online, connected: false, connecting: false } }));
            const cur = get().online;
            if (ev.code === 1012 && cur.roomCode && cur.secret) {
              window.setTimeout(() => {
                const latest = get();
                if (latest.online.roomCode && latest.online.secret) {
                  latest.connectOnlineAndSend({
                    type: 'JOIN_ROOM',
                    roomCode: latest.online.roomCode,
                    playerName: latest.playerName,
                    secret: latest.online.secret
                  });
                }
              }, 350);
            }
          };
        };

        tryConnect(0);
      },

      sendOnlineAction: (action) => {
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          wsClient.send(JSON.stringify({ type: 'GAME_ACTION', action }));
        }
      },

      sendOnlineEmote: (emote) => {
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          wsClient.send(JSON.stringify({ type: 'SEND_EMOTE', emote }));
        } else {
          get().setToast(`${get().playerName}: ${emote}`);
        }
      },

      sendOnlineChat: (text) => {
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          wsClient.send(JSON.stringify({ type: 'SEND_CHAT', text }));
        }
      },

      startOnlineRoom: (fillWithBots) => {
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          wsClient.send(JSON.stringify({ type: 'START_ROOM', fillWithBots }));
        }
      },

      leaveOnlineRoom: () => {
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          wsClient.send(JSON.stringify({ type: 'LEAVE_ROOM' }));
        }
        set({
          isOnlineMatch: false,
          onlineView: null,
          online: {
            connected: false,
            connecting: false,
            roomCode: null,
            isPrivate: true,
            status: 'IDLE',
            players: [],
            yourId: null,
            secret: null,
            maxPlayers: 4,
            error: null,
            buyDeadline: null,
            turnDeadline: null,
            chat: []
          }
        });
      }
    }),
    {
      name: 'ramino-pokerato-store-v1',
      version: 2,
      migrate: (persistedState: unknown, version: number) => {
        const s = (persistedState ?? {}) as Record<string, unknown>;
        const patched: Record<string, unknown> = version < 1 ? { ...s, autoCoachEnabled: false } : { ...s };
        if (version < 2) {
          patched.wallet = normalizeWallet(patched.wallet as Partial<PlayerWalletState> | undefined);
        }
        return patched;
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.customRules = normalizeRules(state.customRules);
        state.wallet = normalizeWallet(state.wallet);
        if (state.localGame) {
          state.localGame.rules.pairsRequireDistinctSuits = true;
          if (!state.localGame.clearedMelds) state.localGame.clearedMelds = [];
        }
      },
      partialize: (st) => ({
        playerName: st.playerName,
        account: st.account,
        offlineElo: st.offlineElo,
        onlineElo: st.onlineElo,
        locale: st.locale,
        theme: st.theme,
        colorblind: st.colorblind,
        soundOn: st.soundOn,
        hapticsOn: st.hapticsOn,
        cardBack: st.cardBack,
        difficulty: st.difficulty,
        gamePace: st.gamePace,
        autoCoachEnabled: st.autoCoachEnabled,
        customRules: st.customRules,
        savedPresets: st.savedPresets,
        selectedBotIds: st.selectedBotIds,
        botElos: st.botElos,
        wallet: st.wallet,
        activeMatchStake: st.activeMatchStake,
        stats: st.stats,
        replays: st.replays,
        localGame: st.localGame,
        handOrder: st.handOrder,
        groups: st.groups,
        tournament: st.tournament
      })
    }
  )
);
