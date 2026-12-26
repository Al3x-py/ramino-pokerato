import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  BotProfile,
  ChatMessage,
  DifficultyMode,
  Locale,
  QuickEmote,
  RoomPlayerSummary,
  RulesConfig,
  SerializedGameAction,
  ServerToClientMessage
} from '@ramino/shared';
import {
  applyAction,
  createGame,
  createRngState,
  DEFAULT_RULES,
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

export type ScreenMode = 'LOBBY' | 'TABLE' | 'ONLINE' | 'TOURNAMENT' | 'BOTS' | 'RULES' | 'STATS' | 'TUTORIAL';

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

export interface OnlineState {
  connected: boolean;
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
  stats: PersonalStats;
  replays: ReplayRecord[];
  tournament: { size: 8 | 16; matches: TournamentMatch[]; championName: string | null } | null;

  // Offline Game State
  localGame: GameState | null;
  handOrder: string[];
  selectedIds: string[];
  tutorEnabled: boolean;
  tutorHint: TutorSuggestion | null;
  rankedMode: boolean;
  buySecondsLeft: number;
  toast: string | null;
  isOnlineMatch: boolean;
  onlineView: PlayerGameView | null;
  online: OnlineState;

  // Actions
  setScreen: (s: ScreenMode) => void;
  setPref: <K extends 'playerName' | 'locale' | 'theme' | 'colorblind' | 'soundOn' | 'hapticsOn' | 'cardBack' | 'difficulty' | 'tutorEnabled'>(k: K, v: AppState[K]) => void;
  saveCustomRules: (rules: RulesConfig, saveAsPreset?: boolean) => void;
  refreshAdaptiveOpponents: (count?: number) => void;
  toggleBotOpponent: (botId: string) => void;
  startOfflineMatch: (opts: { quick?: boolean; playerCount?: number; customRules?: RulesConfig; ranked?: boolean }) => void;
  resumeSavedMatch: () => void;
  quitToLobby: () => void;
  dispatchGameAction: (action: SerializedGameAction) => boolean;
  toggleCardSelect: (cardId: string) => void;
  clearSelection: () => void;
  reorderHand: (fromId: string, toId: string) => void;
  sortHand: (by: 'rank' | 'suit') => void;
  requestTutorHint: () => void;
  dismissTutorHint: () => void;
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
let wsClient: WebSocket | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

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
      stats: INITIAL_STATS,
      replays: [],
      tournament: null,

      localGame: null,
      handOrder: [],
      selectedIds: [],
      tutorEnabled: true,
      tutorHint: null,
      rankedMode: false,
      buySecondsLeft: 0,
      toast: null,
      isOnlineMatch: false,
      onlineView: null,
      online: {
        connected: false,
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

      startOfflineMatch: ({ quick = false, playerCount, customRules, ranked = false }) => {
        clearTimers();
        const st = get();
        const chosenIds = st.selectedBotIds.slice(0, Math.max(1, (playerCount ?? st.selectedBotIds.length + 1) - 1));
        const bots = chosenIds.map((id) => getBotById(id)).filter((b): b is BotProfile => Boolean(b));
        const rules = normalizeRules(
          customRules ??
            (quick
              ? { ...st.customRules, handContracts: QUICK_4_CONTRACTS, totalHands: 4, name: 'Partita Veloce (4 Mani)' }
              : st.customRules)
        );
        const seed = `rm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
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
        set({
          localGame: game,
          handOrder: sortCardsBySuit(view.viewerHand).map((c) => c.id),
          selectedIds: [],
          tutorHint: null,
          rankedMode: ranked,
          isOnlineMatch: false,
          screen: 'TABLE',
          buySecondsLeft: 0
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
        set({ screen: 'LOBBY', selectedIds: [], tutorHint: null });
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

      reorderHand: (fromId, toId) => {
        if (fromId === toId) return;
        set((st) => {
          const view = getActiveGameView(st);
          if (!view) return st;
          const ids = st.handOrder.filter((id) => view.viewerHand.some((c) => c.id === id));
          for (const c of view.viewerHand) if (!ids.includes(c.id)) ids.push(c.id);
          const fromIdx = ids.indexOf(fromId);
          const toIdx = ids.indexOf(toId);
          if (fromIdx < 0 || toIdx < 0) return st;
          const [moved] = ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, moved!);
          return { handOrder: ids };
        });
      },

      sortHand: (by) => {
        const view = getActiveGameView(get());
        if (!view) return;
        const sorted = by === 'rank' ? sortCardsByRank(view.viewerHand) : sortCardsBySuit(view.viewerHand);
        set({ handOrder: sorted.map((c) => c.id) });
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
          playTone('error', st.soundOn);
          st.setToast(res.error ?? 'Mossa non valida');
          return false;
        }

        const nextGame = res.state;
        const human = nextGame.players.find((p) => p.id === 'human');
        const nextOrder = st.handOrder.filter((id) => human?.hand.some((c) => c.id === id));
        if (human) {
          for (const c of human.hand) if (!nextOrder.includes(c.id)) nextOrder.push(c.id);
        }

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

        let updatedStats = st.stats;
        let offlineElo = st.offlineElo;
        const botElos = { ...st.botElos };
        let replays = st.replays;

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
          playTone('win', st.soundOn);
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
          selectedIds: [],
          tutorHint: null,
          stats: updatedStats,
          offlineElo,
          botElos,
          replays
        });

        get().stepBotsIfNeeded();
        return true;
      },

      stepBotsIfNeeded: () => {
        clearTimers();
        const st = get();
        if (st.isOnlineMatch || !st.localGame || st.screen !== 'TABLE') return;
        const g = st.localGame;
        if (g.phase === 'HAND_END' || g.phase === 'MATCH_END') {
          set({ buySecondsLeft: 0 });
          return;
        }

        if (g.phase === 'BUY_WINDOW' && g.buyWindow) {
          const bw = g.buyWindow;
          const humanCanBuy =
            bw.eligibleBuyers.includes('human') &&
            !bw.buyRequests.includes('human') &&
            !bw.passedBuyers.includes('human');
          const humanIsNextTurn = bw.nextTurnPlayerId === 'human' && !bw.turnPlayerPassedPriority;

          // First let any pending bots answer buys quickly
          const pendingBotBuyer = bw.eligibleBuyers.find((id) => {
            const p = g.players.find((x) => x.id === id);
            return p?.isBot && !bw.buyRequests.includes(id) && !bw.passedBuyers.includes(id);
          });

          if (pendingBotBuyer) {
            botStepTimer = setTimeout(() => {
              const cur = get().localGame;
              if (!cur || cur.phase !== 'BUY_WINDOW') return;
              const p = cur.players.find((x) => x.id === pendingBotBuyer);
              const profile = p?.botProfileId ? getBotById(p.botProfileId) ?? BOT_ROSTER[0]! : BOT_ROSTER[0]!;
              const ctx = getOrCreateBotCtx(profile, cur.seed);
              const dec = chooseBotAction(getPlayerView(cur, pendingBotBuyer), ctx);
              ctx.rng = dec.rng;
              if (dec.action.type === 'REQUEST_BUY') {
                get().setToast(`${p?.name ?? 'Bot'} vuole COMPRARE!`);
              }
              get().dispatchGameAction(dec.action);
            }, 340);
            return;
          }

          if (humanCanBuy) {
            // Start visible 3-second countdown for the human COMPRO! window
            let remaining = Math.max(1, Math.ceil(g.rules.buyWindowMs / 1000));
            set({ buySecondsLeft: remaining });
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
            // Human is next to draw: let them choose immediately between Pozzo or Tallone!
            set({ buySecondsLeft: 0 });
            return;
          }

          // Bot is next to draw & all buyers answered -> resolve quickly!
          set({ buySecondsLeft: 0 });
          botStepTimer = setTimeout(() => {
            const cur = get().localGame;
            if (!cur || cur.phase !== 'BUY_WINDOW') return;
            const nextP = cur.players.find((x) => x.id === cur.buyWindow!.nextTurnPlayerId);
            if (nextP?.isBot) {
              const profile = nextP.botProfileId ? getBotById(nextP.botProfileId) ?? BOT_ROSTER[0]! : BOT_ROSTER[0]!;
              const ctx = getOrCreateBotCtx(profile, cur.seed);
              const dec = chooseBotAction(getPlayerView(cur, nextP.id), ctx);
              ctx.rng = dec.rng;
              get().dispatchGameAction(dec.action);
            } else {
              get().dispatchGameAction({ type: 'RESOLVE_BUY_WINDOW' });
            }
          }, 360);
          return;
        }

        set({ buySecondsLeft: 0 });
        const current = g.players[g.currentTurnIndex]!;
        if (!current.isBot) return;

        const profile = current.botProfileId ? getBotById(current.botProfileId) ?? BOT_ROSTER[0]! : BOT_ROSTER[0]!;
        const delay = g.phase === 'DRAW' ? 420 : Math.round(520 + (1 - profile.speed) * 320);

        botStepTimer = setTimeout(() => {
          const cur = get().localGame;
          if (!cur || cur.phase === 'HAND_END' || cur.phase === 'MATCH_END') return;
          const actP = cur.players[cur.currentTurnIndex]!;
          if (!actP.isBot) return;
          const ctx = getOrCreateBotCtx(profile, cur.seed);
          const dec = chooseBotAction(getPlayerView(cur, actP.id), ctx);
          ctx.rng = dec.rng;
          const ok = get().dispatchGameAction(dec.action);
          if (!ok) {
            if (cur.phase === 'DRAW') {
              get().dispatchGameAction({ type: 'DRAW_STOCK', playerId: actP.id });
            } else if (cur.phase === 'PLAY' && actP.hand[0]) {
              get().dispatchGameAction({ type: 'DISCARD', playerId: actP.id, cardId: actP.hand[0].id });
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

      // Online WebSocket Client
      connectOnlineAndSend: (msg) => {
        const sendNow = (ws: WebSocket) => ws.send(JSON.stringify(msg));
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
          sendNow(wsClient);
          return;
        }
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${proto}//${window.location.host}/ws`;
        try {
          wsClient = new WebSocket(url);
        } catch {
          set((st) => ({ online: { ...st.online, error: 'Server multiplayer offline in questa sessione locale' } }));
          return;
        }
        wsClient.onopen = () => {
          set((st) => ({ online: { ...st.online, connected: true, error: null } }));
          if (wsClient) sendNow(wsClient);
        };
        wsClient.onmessage = (ev) => {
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
                return {
                  onlineView: view,
                  handOrder: order,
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
        wsClient.onerror = () => {
          set((st) => ({ online: { ...st.online, connected: false, error: 'Impossibile connettersi al server WebSocket. Avvia npm run dev:server o usa la modalità offline.' } }));
        };
        wsClient.onclose = () => {
          set((st) => ({ online: { ...st.online, connected: false } }));
        };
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
      partialize: (st) => ({
        playerName: st.playerName,
        offlineElo: st.offlineElo,
        onlineElo: st.onlineElo,
        locale: st.locale,
        theme: st.theme,
        colorblind: st.colorblind,
        soundOn: st.soundOn,
        hapticsOn: st.hapticsOn,
        cardBack: st.cardBack,
        difficulty: st.difficulty,
        customRules: st.customRules,
        savedPresets: st.savedPresets,
        selectedBotIds: st.selectedBotIds,
        botElos: st.botElos,
        stats: st.stats,
        replays: st.replays,
        localGame: st.localGame,
        handOrder: st.handOrder,
        tournament: st.tournament
      })
    }
  )
);
