import type {
  GamePhase,
  OpeningContract,
  PlayingCard,
  RulesConfig,
  SerializedGameAction,
  TableMeld
} from '@ramino/shared';
import { createDeck, handPoints, HONOR_RANKS } from './cards.js';
import {
  canReplaceJoker,
  validateAttach,
  validateOpeningGroups,
  validateTableMeld
} from './melds.js';
import { createRngState, type RngState, shuffle } from './rng.js';
import { normalizeRules } from './rules.config.js';

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  botProfileId?: string;
  elo: number;
  hand: PlayingCard[];
  hasOpened: boolean;
  openedThisTurn: boolean;
  buysUsed: number;
  totalBuys: number;
  handCloseWins: number;
  totalScore: number;
  eliminated: boolean;
  openingsSucceeded: Record<number, boolean>;
}

export interface HandScoreEntry {
  playerId: string;
  name: string;
  rawPoints: number;
  deltaPoints: number;
  opened: boolean;
  closed: boolean;
  closedInHand: boolean;
  buysUsed: number;
  cardsLeft: number;
  totalAfter: number;
  eliminated: boolean;
}

export interface HandSummary {
  handNumber: number;
  contract: OpeningContract;
  closerId: string | null;
  closedInHand: boolean;
  stalemate: boolean;
  entries: HandScoreEntry[];
}

export interface BuyWindowState {
  discarderId: string;
  card: PlayingCard;
  nextTurnPlayerId: string;
  buyRequests: string[];
  passedBuyers: string[];
  turnPlayerPassedPriority: boolean;
  eligibleBuyers: string[];
}

export interface GameEventLog {
  seq: number;
  type:
    | 'HAND_START'
    | 'DRAW_STOCK'
    | 'DRAW_DISCARD'
    | 'BUY'
    | 'OPEN'
    | 'MELD'
    | 'ATTACH'
    | 'JOKER_SWAP'
    | 'POKER_CLEARED'
    | 'DISCARD'
    | 'RESHUFFLE'
    | 'HAND_END'
    | 'MATCH_END';
  playerId?: string;
  card?: PlayingCard;
  cards?: PlayingCard[];
  meldId?: string;
  meldIds?: string[];
  detail?: string;
  handNumber: number;
}

interface TurnSnapshot {
  hand: PlayingCard[];
  hasOpened: boolean;
  openedThisTurn: boolean;
  tableMelds: TableMeld[];
  clearedMelds: TableMeld[];
  discard: PlayingCard[];
  drewFromDiscard: boolean;
  pendingJokers: string[];
}

export interface GameState {
  matchId: string;
  seed: string;
  rng: RngState;
  rules: RulesConfig;
  handNumber: number; // 1..totalHands
  dealerIndex: number;
  currentTurnIndex: number;
  phase: GamePhase;
  players: PlayerState[];
  stock: PlayingCard[];
  discard: PlayingCard[];
  tableMelds: TableMeld[];
  clearedMelds: TableMeld[];
  buyWindow: BuyWindowState | null;
  drewFromDiscardThisTurn: boolean;
  pendingJokers: string[];
  turnSnapshot: TurnSnapshot | null;
  lastHandSummary: HandSummary | null;
  handHistory: HandSummary[];
  actionLog: SerializedGameAction[];
  events: GameEventLog[];
  meldSeq: number;
  eventSeq: number;
  reshuffles: number;
  winnerId: string | null;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  isBot: boolean;
  botProfileId?: string;
  elo: number;
  handCount: number;
  hasOpened: boolean;
  buysUsed: number;
  maxBuys: number;
  totalScore: number;
  eliminated: boolean;
}

/**
 * Masked game state exposed to a single player or AI bot.
 * NEVER exposes stock contents or opponent hands.
 */
export interface PlayerGameView {
  matchId: string;
  seed: string;
  rules: RulesConfig;
  handNumber: number;
  totalHands: number;
  contract: OpeningContract;
  phase: GamePhase;
  viewerId: string;
  viewerHand: PlayingCard[];
  viewerHasOpened: boolean;
  viewerOpenedThisTurn: boolean;
  viewerBuysUsed: number;
  currentTurnPlayerId: string;
  dealerPlayerId: string;
  players: PublicPlayerView[];
  stockCount: number;
  discardTop: PlayingCard | null;
  discardCount: number;
  recentDiscards: PlayingCard[];
  tableMelds: TableMeld[];
  clearedMelds: TableMeld[];
  clearedPokersCount: number;
  buyWindow: BuyWindowState | null;
  drewFromDiscardThisTurn: boolean;
  pendingJokers: string[];
  canUndoTurn: boolean;
  lastHandSummary: HandSummary | null;
  handHistory: HandSummary[];
  events: GameEventLog[];
  winnerId: string | null;
}

export interface CreateGamePlayerInput {
  id: string;
  name: string;
  isBot?: boolean;
  botProfileId?: string;
  elo?: number;
}

export interface ActionResult {
  ok: boolean;
  state: GameState;
  error?: string;
}

export interface DiscardCheckResult {
  allowed: boolean;
  reason?: 'ATTACHABLE_CARD' | 'OPENING_HONOR_GUARD' | 'STRAIGHT_FLUSH_PIVOT_GUARD';
  messageIt?: string;
}

/**
 * Checks whether discarding `cardId` is allowed under Italian Ramino discard restrictions:
 * - Natural cards attachable to any table meld cannot be discarded (must be melded/held)
 * - In PAIR / TWO_PAIR, honors (J/Q/K/A) cannot be discarded while any active player is unopened
 * - In STRAIGHT_FLUSH_5, 5 and 10 cannot be discarded while any active player is unopened
 * Always permits the final closing discard (`hand.length <= 1`) and includes a deadlock-safety
 * fallback when every card in hand is restricted.
 */
export function checkDiscardAllowed(
  ctx: {
    contract: OpeningContract;
    tableMelds: readonly TableMeld[];
    players: ReadonlyArray<{ id: string; hasOpened: boolean; eliminated?: boolean }>;
    rules: RulesConfig;
  },
  player: {
    id: string;
    hand: readonly PlayingCard[];
    hasOpened: boolean;
    openedThisTurn?: boolean;
  },
  cardId: string
): DiscardCheckResult {
  const targetCard = player.hand.find((c) => c.id === cardId);
  if (!targetCard) {
    return { allowed: false, messageIt: 'Card not in hand' };
  }
  if (player.hand.length <= 1) {
    return { allowed: true };
  }

  const anyUnopened = ctx.players.some((p) => !p.eliminated && !p.hasOpened);

  const getRestriction = (
    card: PlayingCard
  ): { reason: NonNullable<DiscardCheckResult['reason']>; messageIt: string } | null => {
    if (!card.isJoker && ctx.tableMelds.some((m) => validateAttach(m, [card], ctx.rules) !== null)) {
      return {
        reason: 'ATTACHABLE_CARD',
        messageIt:
          player.hasOpened && !(player.openedThisTurn && ctx.rules.noExtraMeldsOnOpenTurn)
            ? 'Non puoi scartare questa carta: devi appoggiarla sul tavolo!'
            : 'Non puoi scartare una carta d’appoggio finché non apri!'
      };
    }

    if (
      (ctx.contract === 'PAIR' || ctx.contract === 'TWO_PAIR') &&
      anyUnopened &&
      !card.isJoker &&
      card.rank !== null &&
      HONOR_RANKS.has(card.rank)
    ) {
      return {
        reason: 'OPENING_HONOR_GUARD',
        messageIt: 'Finché tutti non hanno aperto, non puoi scartare figure o Assi.'
      };
    }

    if (
      ctx.contract === 'STRAIGHT_FLUSH_5' &&
      anyUnopened &&
      !card.isJoker &&
      (card.rank === 5 || card.rank === 10)
    ) {
      return {
        reason: 'STRAIGHT_FLUSH_PIVOT_GUARD',
        messageIt: 'Nella Scala Colore non puoi scartare 5 o 10 finché tutti non hanno aperto.'
      };
    }

    return null;
  };

  const restriction = getRestriction(targetCard);
  if (!restriction) {
    return { allowed: true };
  }

  const hasUnrestrictedAlternative = player.hand.some(
    (other) => other.id !== targetCard.id && getRestriction(other) === null
  );
  if (!hasUnrestrictedAlternative) {
    return { allowed: true };
  }

  return { allowed: false, ...restriction };
}

export function getCurrentContract(state: GameState): OpeningContract {
  const idx = Math.min(Math.max(0, state.handNumber - 1), state.rules.handContracts.length - 1);
  return state.rules.handContracts[idx] ?? 'PAIR';
}

function activePlayerIndices(state: GameState): number[] {
  const res: number[] = [];
  for (let i = 0; i < state.players.length; i++) {
    if (!state.players[i]!.eliminated) res.push(i);
  }
  return res;
}

function nextActiveIndex(state: GameState, fromIdx: number): number {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIdx + step) % n;
    if (!state.players[idx]!.eliminated) return idx;
  }
  return fromIdx;
}

function cloneMelds(melds: readonly TableMeld[]): TableMeld[] {
  return melds.map((m) => ({
    ...m,
    cards: m.cards.map((s) => ({ ...s, card: { ...s.card } }))
  }));
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    rng: { ...state.rng },
    rules: { ...state.rules, handContracts: state.rules.handContracts.slice() },
    players: state.players.map((p) => ({
      ...p,
      hand: p.hand.slice(),
      openingsSucceeded: { ...p.openingsSucceeded }
    })),
    stock: state.stock.slice(),
    discard: state.discard.slice(),
    tableMelds: cloneMelds(state.tableMelds),
    clearedMelds: cloneMelds(state.clearedMelds ?? []),
    buyWindow: state.buyWindow
      ? {
          ...state.buyWindow,
          card: { ...state.buyWindow.card },
          buyRequests: state.buyWindow.buyRequests.slice(),
          passedBuyers: state.buyWindow.passedBuyers.slice(),
          eligibleBuyers: state.buyWindow.eligibleBuyers.slice()
        }
      : null,
    pendingJokers: state.pendingJokers.slice(),
    turnSnapshot: state.turnSnapshot
      ? {
          hand: state.turnSnapshot.hand.slice(),
          hasOpened: state.turnSnapshot.hasOpened,
          openedThisTurn: state.turnSnapshot.openedThisTurn,
          tableMelds: cloneMelds(state.turnSnapshot.tableMelds),
          clearedMelds: cloneMelds(state.turnSnapshot.clearedMelds ?? []),
          discard: state.turnSnapshot.discard.slice(),
          drewFromDiscard: state.turnSnapshot.drewFromDiscard,
          pendingJokers: state.turnSnapshot.pendingJokers.slice()
        }
      : null,
    handHistory: state.handHistory.slice(),
    actionLog: state.actionLog.slice(),
    events: state.events.slice()
  };
}

function pushEvent(
  state: GameState,
  event: Omit<GameEventLog, 'seq' | 'handNumber'>
): void {
  state.eventSeq += 1;
  state.events.push({
    ...event,
    seq: state.eventSeq,
    handNumber: state.handNumber
  });
  if (state.events.length > 60) {
    state.events = state.events.slice(-60);
  }
}

function dealHand(state: GameState, handNumber: number): void {
  state.handNumber = handNumber;
  state.tableMelds = [];
  state.clearedMelds = [];
  state.buyWindow = null;
  state.drewFromDiscardThisTurn = false;
  state.pendingJokers = [];
  state.turnSnapshot = null;
  state.lastHandSummary = null;

  state.meldSeq = state.meldSeq || 0;
  state.reshuffles = 0;

  for (const p of state.players) {
    p.hand = [];
    p.hasOpened = false;
    p.openedThisTurn = false;
    p.buysUsed = 0;
  }

  const deck = createDeck();
  const shuffled = shuffle(deck, state.rng);
  state.rng = shuffled.state;
  const shoe = shuffled.result;

  const active = activePlayerIndices(state);
  // Deal handSize cards round-robin
  for (let r = 0; r < state.rules.handSize; r++) {
    for (const idx of active) {
      const card = shoe.pop();
      if (card) state.players[idx]!.hand.push(card);
    }
  }

  // Flip first card to start the discard pile
  const firstDiscard = shoe.pop();
  state.discard = firstDiscard ? [firstDiscard] : [];
  state.stock = shoe;

  // Player after dealer starts the hand
  if (state.players[state.dealerIndex]?.eliminated) {
    state.dealerIndex = active[0] ?? 0;
  }
  state.currentTurnIndex = nextActiveIndex(state, state.dealerIndex);
  state.phase = 'DRAW';

  pushEvent(state, {
    type: 'HAND_START',
    detail: getCurrentContract(state)
  });
}

export function createGame(options: {
  matchId?: string;
  seed?: string;
  players: CreateGamePlayerInput[];
  rules?: Partial<RulesConfig>;
}): GameState {
  const rules = normalizeRules(options.rules);
  if (options.players.length < 2 || options.players.length > rules.maxPlayers) {
    throw new Error(`Player count must be between 2 and ${rules.maxPlayers}`);
  }
  const seed = options.seed ?? `ramino-${Date.now()}`;
  const state: GameState = {
    matchId: options.matchId ?? seed,
    seed,
    rng: createRngState(seed),
    rules,
    handNumber: 1,
    dealerIndex: 0,
    currentTurnIndex: 1,
    phase: 'DRAW',
    players: options.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: Boolean(p.isBot),
      botProfileId: p.botProfileId,
      elo: p.elo ?? 1200,
      hand: [],
      hasOpened: false,
      openedThisTurn: false,
      buysUsed: 0,
      totalBuys: 0,
      handCloseWins: 0,
      totalScore: 0,
      eliminated: false,
      openingsSucceeded: {}
    })),
    stock: [],
    discard: [],
    tableMelds: [],
    clearedMelds: [],
    buyWindow: null,
    drewFromDiscardThisTurn: false,
    pendingJokers: [],
    turnSnapshot: null,
    lastHandSummary: null,
    handHistory: [],
    actionLog: [],
    events: [],
    meldSeq: 0,
    eventSeq: 0,
    reshuffles: 0,
    winnerId: null
  };

  dealHand(state, 1);
  return state;
}

function reshuffleIfNeeded(state: GameState): boolean {
  if (state.stock.length > 0) return true;
  if (state.discard.length <= 1 || state.reshuffles >= 2) return false;
  state.reshuffles += 1;
  const top = state.discard.pop()!;
  const shuffled = shuffle(state.discard, state.rng);
  state.rng = shuffled.state;
  state.stock = shuffled.result;
  state.discard = [top];
  pushEvent(state, { type: 'RESHUFFLE' });
  return state.stock.length > 0;
}

function takeOneFromStock(state: GameState): PlayingCard | null {
  if (!reshuffleIfNeeded(state)) return null;
  return state.stock.pop() ?? null;
}

function isBuyingAllowedForCard(state: GameState): boolean {
  if (!state.rules.buyEnabled) return false;
  if (state.rules.disableBuyInFinalHand && getCurrentContract(state) === 'HAND_CLOSE') {
    return false;
  }
  const minNeeded = Math.max(state.rules.minStockForBuy, state.rules.buyPenaltyCards + 1);
  if (state.stock.length < minNeeded) return false;
  return true;
}

function getEligibleBuyers(state: GameState, discarderId: string, nextTurnPlayerId: string): string[] {
  if (!isBuyingAllowedForCard(state)) return [];
  return state.players
    .filter(
      (p) =>
        !p.eliminated &&
        p.id !== discarderId &&
        p.id !== nextTurnPlayerId &&
        p.buysUsed < state.rules.maxBuysPerHand
    )
    .map((p) => p.id);
}

function saveTurnSnapshot(state: GameState, player: PlayerState, drewFromDiscard: boolean): void {
  state.turnSnapshot = {
    hand: player.hand.slice(),
    hasOpened: player.hasOpened,
    openedThisTurn: player.openedThisTurn,
    tableMelds: cloneMelds(state.tableMelds),
    clearedMelds: cloneMelds(state.clearedMelds ?? []),
    discard: state.discard.slice(),
    drewFromDiscard,
    pendingJokers: state.pendingJokers.slice()
  };
}

/**
 * A 4-card Poker made solely of natural cards (no Jokers) can neither accept
 * attachments nor have a Joker swapped. Sweep it off the table to maximize space.
 */
function isDeadCompletedPoker(meld: TableMeld): boolean {
  return (
    meld.kind === 'SET' &&
    meld.cards.length >= 4 &&
    !meld.cards.some((slot) => slot.card.isJoker)
  );
}

function sweepCompletedPokers(state: GameState, actorId: string): void {
  if (!state.clearedMelds) state.clearedMelds = [];
  const remaining: TableMeld[] = [];
  for (const meld of state.tableMelds) {
    if (isDeadCompletedPoker(meld)) {
      state.clearedMelds.push(meld);
      pushEvent(state, {
        type: 'POKER_CLEARED',
        playerId: actorId,
        card: meld.cards[0]?.card,
        detail: String(meld.cards[0]?.asRank ?? '')
      });
    } else {
      remaining.push(meld);
    }
  }
  state.tableMelds = remaining;
}

function scoreAndEndHand(state: GameState, closerId: string | null, closedInHand: boolean): void {
  const contract = getCurrentContract(state);
  const entries: HandScoreEntry[] = state.players.map((p) => {
    const raw = p.id === closerId ? 0 : handPoints(p.hand, state.rules);
    let delta = 0;
    if (p.id === closerId) {
      delta = state.rules.closerBonus;
      if (closedInHand) p.handCloseWins += 1;
    } else if (!p.eliminated) {
      delta = raw;
      if (!p.hasOpened && contract !== 'HAND_CLOSE') {
        if (state.rules.unopenedPenaltyMode === 'DOUBLE_HAND') {
          delta = raw * 2;
        } else {
          delta = raw + 50;
        }
      }
      if (closedInHand) {
        delta = delta * state.rules.handCloseMultiplier;
      }
    }
    p.totalScore += delta;
    if (
      state.rules.eliminationThreshold !== null &&
      !p.eliminated &&
      p.totalScore >= state.rules.eliminationThreshold
    ) {
      p.eliminated = true;
    }
    return {
      playerId: p.id,
      name: p.name,
      rawPoints: raw,
      deltaPoints: delta,
      opened: p.hasOpened,
      closed: p.id === closerId,
      closedInHand: p.id === closerId && closedInHand,
      buysUsed: p.buysUsed,
      cardsLeft: p.hand.length,
      totalAfter: p.totalScore,
      eliminated: p.eliminated
    };
  });

  const summary: HandSummary = {
    handNumber: state.handNumber,
    contract,
    closerId,
    closedInHand,
    stalemate: closerId === null,
    entries
  };
  state.lastHandSummary = summary;
  state.handHistory.push(summary);
  state.buyWindow = null;
  state.turnSnapshot = null;
  state.pendingJokers = [];

  pushEvent(state, {
    type: 'HAND_END',
    playerId: closerId ?? undefined,
    detail: closerId === null ? 'STALEMATE' : closedInHand ? 'HAND_CLOSE' : 'CLOSE'
  });

  const survivors = activePlayerIndices(state);
  if (state.handNumber >= state.rules.totalHands || survivors.length <= 1) {
    state.phase = 'MATCH_END';
    const sorted = state.players
      .slice()
      .sort((a, b) => {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        return a.totalScore - b.totalScore;
      });
    state.winnerId = sorted[0]?.id ?? null;
    pushEvent(state, { type: 'MATCH_END', playerId: state.winnerId ?? undefined });
  } else {
    state.phase = 'HAND_END';
  }
}

function resolveBuyWindowInternal(state: GameState): void {
  const bw = state.buyWindow;
  if (!bw) {
    state.phase = 'DRAW';
    return;
  }

  const nextIdx = state.players.findIndex((p) => p.id === bw.nextTurnPlayerId);
  // Pick winner closest clockwise after nextTurnPlayerId
  let winnerId: string | null = null;
  if (bw.buyRequests.length > 0 && nextIdx >= 0) {
    const reqSet = new Set(bw.buyRequests);
    const n = state.players.length;
    for (let step = 1; step < n; step++) {
      const idx = (nextIdx + step) % n;
      const pid = state.players[idx]!.id;
      if (reqSet.has(pid) && bw.eligibleBuyers.includes(pid)) {
        winnerId = pid;
        break;
      }
    }
  }

  if (winnerId && state.discard.length > 0 && !state.discard.at(-1)?.isJoker && !bw.card.isJoker) {
    const buyer = state.players.find((p) => p.id === winnerId)!;
    const bought = state.discard.pop()!;
    buyer.hand.push(bought);
    buyer.buysUsed += 1;
    buyer.totalBuys += 1;
    const penaltyCards: PlayingCard[] = [];
    for (let i = 0; i < state.rules.buyPenaltyCards; i++) {
      const pen = takeOneFromStock(state);
      if (pen) {
        buyer.hand.push(pen);
        penaltyCards.push(pen);
      }
    }
    pushEvent(state, {
      type: 'BUY',
      playerId: buyer.id,
      card: bought,
      detail: `+${penaltyCards.length}`
    });
  }

  state.buyWindow = null;
  state.phase = 'DRAW';
}

function fail(orig: GameState, error: string): ActionResult {
  return { ok: false, state: orig, error };
}

export interface ApplyActionOptions {
  /** Skip copying/pushing actionLog & truncating events aggressively for headless simulations. */
  skipHistory?: boolean;
  /** Mutate state in place (simulation only; callers must not rely on immutability on failure). */
  mutate?: boolean;
}

// Timeouts and bot recovery must obey the same discard constraints as manual play.
export function fallbackDiscard(state: GameState): SerializedGameAction | null {
  if (state.phase !== 'PLAY') return null;
  const player = state.players[state.currentTurnIndex]!;
  const mustOpen = state.drewFromDiscardThisTurn && !player.hasOpened && state.rules.discardPickupBeforeOpenMustOpen;
  if (mustOpen || (state.pendingJokers.length && state.rules.mustPlaySwappedJokerSameTurn)) {
    return { type: 'RESET_TURN', playerId: player.id };
  }
  const ctx = { contract: getCurrentContract(state), tableMelds: state.tableMelds, players: state.players, rules: state.rules };
  const card = player.hand.find(c => checkDiscardAllowed(ctx, player, c.id).allowed);
  return card ? { type: 'DISCARD', playerId: player.id, cardId: card.id } : null;
}

export function applyAction(
  origState: GameState,
  action: SerializedGameAction,
  options?: ApplyActionOptions
): ActionResult {
  const skipHistory = Boolean(options?.skipHistory);
  const state = options?.mutate ? origState : cloneState(origState);
  const recordAction = () => {
    if (!skipHistory) state.actionLog.push(action);
  };
  const currentPlayer = state.players[state.currentTurnIndex]!;

  if (
    (action.type === 'DRAW_DISCARD' || action.type === 'CLAIM_DISCARD_AS_TURN_DRAW' || action.type === 'REQUEST_BUY') &&
    (state.discard.at(-1)?.isJoker || state.buyWindow?.card.isJoker)
  ) {
    return fail(origState, 'A discarded Joker cannot be drawn or bought');
  }

  switch (action.type) {
    case 'START_NEXT_HAND': {
      if (state.phase !== 'HAND_END') return fail(origState, 'Hand is not finished');
      state.dealerIndex = nextActiveIndex(state, state.dealerIndex);
      dealHand(state, state.handNumber + 1);
      recordAction();
      return { ok: true, state };
    }

    case 'REQUEST_BUY': {
      if (state.phase !== 'BUY_WINDOW' || !state.buyWindow) {
        return fail(origState, 'Buy window is not active');
      }
      if (!state.buyWindow.eligibleBuyers.includes(action.playerId)) {
        return fail(origState, 'Player cannot buy this card');
      }
      if (!state.buyWindow.buyRequests.includes(action.playerId)) {
        state.buyWindow.buyRequests.push(action.playerId);
      }
      state.buyWindow.passedBuyers = state.buyWindow.passedBuyers.filter((id) => id !== action.playerId);
      recordAction();
      return { ok: true, state };
    }

    case 'PASS_BUY': {
      if (state.phase !== 'BUY_WINDOW' || !state.buyWindow) {
        return fail(origState, 'Buy window is not active');
      }
      if (!state.buyWindow.passedBuyers.includes(action.playerId)) {
        state.buyWindow.passedBuyers.push(action.playerId);
      }
      state.buyWindow.buyRequests = state.buyWindow.buyRequests.filter((id) => id !== action.playerId);
      const allResponded = state.buyWindow.eligibleBuyers.every(
        (id) =>
          state.buyWindow!.buyRequests.includes(id) ||
          state.buyWindow!.passedBuyers.includes(id)
      );
      if (allResponded && state.buyWindow.turnPlayerPassedPriority) {
        resolveBuyWindowInternal(state);
      }
      recordAction();
      return { ok: true, state };
    }

    case 'PASS_DISCARD_PRIORITY': {
      if (state.phase !== 'BUY_WINDOW' || !state.buyWindow) {
        return fail(origState, 'Buy window is not active');
      }
      if (action.playerId !== state.buyWindow.nextTurnPlayerId) {
        return fail(origState, 'Not next turn player');
      }
      state.buyWindow.turnPlayerPassedPriority = true;
      const allResponded = state.buyWindow.eligibleBuyers.every(
        (id) =>
          state.buyWindow!.buyRequests.includes(id) ||
          state.buyWindow!.passedBuyers.includes(id)
      );
      if (allResponded) {
        resolveBuyWindowInternal(state);
      }
      recordAction();
      return { ok: true, state };
    }

    case 'RESOLVE_BUY_WINDOW': {
      if (state.phase !== 'BUY_WINDOW') {
        return fail(origState, 'No buy window to resolve');
      }
      resolveBuyWindowInternal(state);
      recordAction();
      return { ok: true, state };
    }

    case 'CLAIM_DISCARD_AS_TURN_DRAW': {
      if (state.phase !== 'BUY_WINDOW' || !state.buyWindow) {
        return fail(origState, 'Buy window is not active');
      }
      if (action.playerId !== currentPlayer.id) {
        return fail(origState, 'Not your turn');
      }
      if (state.discard.length === 0) return fail(origState, 'Discard pile is empty');
      const card = state.discard.pop()!;
      saveTurnSnapshot(state, currentPlayer, true);
      currentPlayer.hand.push(card);
      state.drewFromDiscardThisTurn = true;
      state.buyWindow = null;
      state.phase = 'PLAY';
      pushEvent(state, { type: 'DRAW_DISCARD', playerId: currentPlayer.id, card });
      recordAction();
      return { ok: true, state };
    }

    case 'DRAW_STOCK': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase === 'BUY_WINDOW' && state.buyWindow) {
        // Turn player passed priority and draws stock; resolve buy first!
        resolveBuyWindowInternal(state);
      }
      if (state.phase !== 'DRAW') return fail(origState, 'Cannot draw now');
      const card = takeOneFromStock(state);
      if (!card) {
        scoreAndEndHand(state, null, false);
        recordAction();
        return { ok: true, state };
      }
      saveTurnSnapshot(state, currentPlayer, false);
      currentPlayer.hand.push(card);
      state.drewFromDiscardThisTurn = false;
      state.phase = 'PLAY';
      pushEvent(state, { type: 'DRAW_STOCK', playerId: currentPlayer.id });
      recordAction();
      return { ok: true, state };
    }

    case 'DRAW_DISCARD': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase === 'BUY_WINDOW') {
        return applyAction(origState, { type: 'CLAIM_DISCARD_AS_TURN_DRAW', playerId: action.playerId }, options);
      }
      if (state.phase !== 'DRAW') return fail(origState, 'Cannot draw now');
      if (state.discard.length === 0) return fail(origState, 'Discard pile is empty');
      const card = state.discard.pop()!;
      saveTurnSnapshot(state, currentPlayer, true);
      currentPlayer.hand.push(card);
      state.drewFromDiscardThisTurn = true;
      state.phase = 'PLAY';
      pushEvent(state, { type: 'DRAW_DISCARD', playerId: currentPlayer.id, card });
      recordAction();
      return { ok: true, state };
    }

    case 'RESET_TURN': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY' || !state.turnSnapshot) {
        return fail(origState, 'Cannot undo turn');
      }
      currentPlayer.hand = state.turnSnapshot.hand.slice();
      currentPlayer.hasOpened = state.turnSnapshot.hasOpened;
      currentPlayer.openedThisTurn = state.turnSnapshot.openedThisTurn;
      state.tableMelds = cloneMelds(state.turnSnapshot.tableMelds);
      state.clearedMelds = cloneMelds(state.turnSnapshot.clearedMelds ?? []);
      state.discard = state.turnSnapshot.discard.slice();
      state.pendingJokers = state.turnSnapshot.pendingJokers.slice();
      if (state.turnSnapshot.drewFromDiscard) {
        state.drewFromDiscardThisTurn = false;
        state.phase = 'DRAW';
        state.turnSnapshot = null;
      } else {
        state.drewFromDiscardThisTurn = false;
      }
      recordAction();
      return { ok: true, state };
    }

    case 'OPEN_HAND': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY') return fail(origState, 'Not in play phase');
      if (currentPlayer.hasOpened) return fail(origState, 'Already opened');

      const contract = getCurrentContract(state);
      const cardMap = new Map(currentPlayer.hand.map((c) => [c.id, c]));
      const groups: PlayingCard[][] = [];
      const usedIds = new Set<string>();

      for (const gIds of action.groups) {
        const group: PlayingCard[] = [];
        for (const cid of gIds) {
          if (usedIds.has(cid)) return fail(origState, 'Duplicate card in opening');
          const c = cardMap.get(cid);
          if (!c) return fail(origState, 'Card not in hand');
          usedIds.add(cid);
          group.push(c);
        }
        groups.push(group);
      }

      if (contract === 'HAND_CLOSE') {
        const remaining = currentPlayer.hand.length - usedIds.size;
        if (remaining > 1 || (remaining === 0 && !state.rules.allowCloseWithoutDiscard)) {
          return fail(origState, 'Hand close must meld all cards (or leave 1 discard)');
        }
      }

      const validated = validateOpeningGroups(contract, groups, state.rules);
      if (!validated) return fail(origState, `Invalid opening for ${contract}`);

      currentPlayer.hand = currentPlayer.hand.filter((c) => !usedIds.has(c.id));
      currentPlayer.hasOpened = true;
      currentPlayer.openedThisTurn = true;
      currentPlayer.openingsSucceeded[state.handNumber] = true;
      state.pendingJokers = state.pendingJokers.filter((jid) => !usedIds.has(jid));

      const createdIds: string[] = [];
      for (const vm of validated) {
        state.meldSeq += 1;
        const newMeldId = `m-${state.handNumber}-${state.meldSeq}`;
        createdIds.push(newMeldId);
        state.tableMelds.push({
          id: newMeldId,
          ownerId: currentPlayer.id,
          kind: vm.kind,
          cards: vm.cards,
          isOpening: true,
          mixedSuits: vm.mixedSuits,
          handNumber: state.handNumber
        });
      }

      pushEvent(state, {
        type: 'OPEN',
        playerId: currentPlayer.id,
        detail: contract,
        cards: validated.flatMap((v) => v.cards.map((s) => s.card)),
        meldId: createdIds[0],
        meldIds: createdIds
      });

      sweepCompletedPokers(state, currentPlayer.id);

      if (currentPlayer.hand.length === 0 && state.rules.allowCloseWithoutDiscard) {
        scoreAndEndHand(state, currentPlayer.id, true);
      }

      recordAction();
      return { ok: true, state };
    }

    case 'PLAY_MELD': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY') return fail(origState, 'Not in play phase');
      if (!currentPlayer.hasOpened) return fail(origState, 'Must open first');
      if (state.rules.noExtraMeldsOnOpenTurn && currentPlayer.openedThisTurn) {
        return fail(origState, 'Nel turno di apertura puoi solo aprire e scartare (potrai calare altre giocate dal prossimo giro)');
      }

      const cardMap = new Map(currentPlayer.hand.map((c) => [c.id, c]));
      const cards: PlayingCard[] = [];
      const seen = new Set<string>();
      for (const cid of action.cardIds) {
        if (seen.has(cid)) return fail(origState, 'Duplicate card');
        const c = cardMap.get(cid);
        if (!c) return fail(origState, 'Card not in hand');
        seen.add(cid);
        cards.push(c);
      }

      const vm = validateTableMeld(cards, state.rules);
      if (!vm) return fail(origState, 'Invalid meld');

      currentPlayer.hand = currentPlayer.hand.filter((c) => !seen.has(c.id));
      state.pendingJokers = state.pendingJokers.filter((jid) => !seen.has(jid));
      state.meldSeq += 1;
      const newMeldId = `m-${state.handNumber}-${state.meldSeq}`;
      state.tableMelds.push({
        id: newMeldId,
        ownerId: currentPlayer.id,
        kind: vm.kind,
        cards: vm.cards,
        handNumber: state.handNumber
      });

      pushEvent(state, {
        type: 'MELD',
        playerId: currentPlayer.id,
        detail: vm.kind,
        cards: vm.cards.map((s) => s.card),
        meldId: newMeldId
      });

      sweepCompletedPokers(state, currentPlayer.id);

      if (currentPlayer.hand.length === 0 && state.pendingJokers.length === 0 && state.rules.allowCloseWithoutDiscard) {
        scoreAndEndHand(state, currentPlayer.id, currentPlayer.openedThisTurn);
      }

      recordAction();
      return { ok: true, state };
    }

    case 'ATTACH_CARDS': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY') return fail(origState, 'Not in play phase');
      if (!currentPlayer.hasOpened) return fail(origState, 'Must open first');
      if (state.rules.noExtraMeldsOnOpenTurn && currentPlayer.openedThisTurn) {
        return fail(origState, 'Nel turno di apertura puoi solo aprire e scartare (potrai legare carte dal prossimo giro)');
      }

      const meld = state.tableMelds.find((m) => m.id === action.meldId);
      if (!meld) return fail(origState, 'Meld not found');

      const cardMap = new Map(currentPlayer.hand.map((c) => [c.id, c]));
      const cards: PlayingCard[] = [];
      const seen = new Set<string>();
      for (const cid of action.cardIds) {
        if (seen.has(cid)) return fail(origState, 'Duplicate card');
        const c = cardMap.get(cid);
        if (!c) return fail(origState, 'Card not in hand');
        seen.add(cid);
        cards.push(c);
      }

      const newSlots = validateAttach(meld, cards, state.rules);
      if (!newSlots) return fail(origState, 'Cannot attach cards to this meld');

      meld.cards = newSlots;
      if (meld.kind === 'PAIR' && newSlots.length >= 3) {
        meld.kind = 'SET';
      }
      currentPlayer.hand = currentPlayer.hand.filter((c) => !seen.has(c.id));
      state.pendingJokers = state.pendingJokers.filter((jid) => !seen.has(jid));

      pushEvent(state, {
        type: 'ATTACH',
        playerId: currentPlayer.id,
        card: cards[0],
        cards: cards.slice(),
        meldId: meld.id
      });

      sweepCompletedPokers(state, currentPlayer.id);

      if (currentPlayer.hand.length === 0 && state.pendingJokers.length === 0 && state.rules.allowCloseWithoutDiscard) {
        scoreAndEndHand(state, currentPlayer.id, currentPlayer.openedThisTurn);
      }

      recordAction();
      return { ok: true, state };
    }

    case 'REPLACE_JOKER': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY') return fail(origState, 'Not in play phase');
      if (!currentPlayer.hasOpened) return fail(origState, 'Must open first');
      if (state.rules.noExtraMeldsOnOpenTurn && currentPlayer.openedThisTurn) {
        return fail(origState, 'Nel turno di apertura puoi solo aprire e scartare (potrai scambiare Jolly dal prossimo giro)');
      }

      const meld = state.tableMelds.find((m) => m.id === action.meldId);
      if (!meld) return fail(origState, 'Meld not found');

      const replacement = currentPlayer.hand.find((c) => c.id === action.replacementCardId);
      if (!replacement) return fail(origState, 'Replacement card not in hand');

      if (!canReplaceJoker(meld, action.jokerCardId, replacement)) {
        return fail(origState, 'Card cannot replace this Joker');
      }

      const slotIdx = meld.cards.findIndex((s) => s.card.id === action.jokerCardId);
      const oldSlot = meld.cards[slotIdx]!;
      const jokerCard = oldSlot.card;
      meld.cards[slotIdx] = {
        card: replacement,
        asRank: oldSlot.asRank,
        asSuit: replacement.suit
      };

      currentPlayer.hand = currentPlayer.hand.filter((c) => c.id !== replacement.id);
      currentPlayer.hand.push(jokerCard);
      state.pendingJokers.push(jokerCard.id);

      pushEvent(state, {
        type: 'JOKER_SWAP',
        playerId: currentPlayer.id,
        card: replacement,
        cards: [replacement, jokerCard],
        meldId: meld.id
      });

      sweepCompletedPokers(state, currentPlayer.id);

      recordAction();
      return { ok: true, state };
    }

    case 'CLOSE_WITHOUT_DISCARD': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY') return fail(origState, 'Not in play phase');
      if (!state.rules.allowCloseWithoutDiscard) return fail(origState, 'Closing requires discard');
      if (currentPlayer.hand.length !== 0 || state.pendingJokers.length > 0) {
        return fail(origState, 'Hand is not empty');
      }
      scoreAndEndHand(state, currentPlayer.id, currentPlayer.openedThisTurn);
      recordAction();
      return { ok: true, state };
    }

    case 'DISCARD': {
      if (action.playerId !== currentPlayer.id) return fail(origState, 'Not your turn');
      if (state.phase !== 'PLAY') return fail(origState, 'Not in play phase');
      if (state.rules.mustPlaySwappedJokerSameTurn && state.pendingJokers.length > 0) {
        return fail(origState, 'Devi rigiocare il Jolly scambiato prima di scartare');
      }
      if (
        state.drewFromDiscardThisTurn &&
        !currentPlayer.hasOpened &&
        state.rules.discardPickupBeforeOpenMustOpen
      ) {
        return fail(origState, 'Must open when drawing from discard pile (press Undo)');
      }

      const cardIdx = currentPlayer.hand.findIndex((c) => c.id === action.cardId);
      if (cardIdx < 0) return fail(origState, 'Card not in hand');
      const discardCheck = checkDiscardAllowed(
        {
          contract: getCurrentContract(state),
          tableMelds: state.tableMelds,
          players: state.players,
          rules: state.rules
        },
        currentPlayer,
        action.cardId
      );
      if (!discardCheck.allowed) {
        return fail(origState, discardCheck.messageIt ?? 'Scarto non consentito');
      }
      const [card] = currentPlayer.hand.splice(cardIdx, 1);
      state.discard.push(card!);

      pushEvent(state, {
        type: 'DISCARD',
        playerId: currentPlayer.id,
        card: card!
      });

      const closedInHand = currentPlayer.openedThisTurn;
      currentPlayer.openedThisTurn = false;
      state.pendingJokers = [];
      state.drewFromDiscardThisTurn = false;
      state.turnSnapshot = null;

      if (currentPlayer.hand.length === 0) {
        scoreAndEndHand(state, currentPlayer.id, closedInHand);
        recordAction();
        return { ok: true, state };
      }

      const nextIdx = nextActiveIndex(state, state.currentTurnIndex);
      state.currentTurnIndex = nextIdx;
      const nextPlayer = state.players[nextIdx]!;
      const eligibleBuyers = getEligibleBuyers(state, currentPlayer.id, nextPlayer.id);

      if (!card!.isJoker && eligibleBuyers.length > 0) {
        state.buyWindow = {
          discarderId: currentPlayer.id,
          card: card!,
          nextTurnPlayerId: nextPlayer.id,
          buyRequests: [],
          passedBuyers: [],
          turnPlayerPassedPriority: false,
          eligibleBuyers
        };
        state.phase = 'BUY_WINDOW';
      } else {
        state.buyWindow = null;
        state.phase = 'DRAW';
      }

      recordAction();
      return { ok: true, state };
    }
  }
}

/**
 * Counts every card across the entire state to guarantee the 108-card invariant.
 */
export function countTotalCards(state: GameState): number {
  let total = state.stock.length + state.discard.length;
  for (const p of state.players) total += p.hand.length;
  for (const m of state.tableMelds) total += m.cards.length;
  for (const m of state.clearedMelds ?? []) total += m.cards.length;
  return total;
}

/**
 * Projects full GameState into a strictly masked PlayerGameView.
 * Opponents' hands and the stock array are completely omitted.
 */
export function getPlayerView(state: GameState, viewerId: string): PlayerGameView {
  const viewer = state.players.find((p) => p.id === viewerId) ?? state.players[0]!;
  const current = state.players[state.currentTurnIndex]!;
  const dealer = state.players[state.dealerIndex]!;
  const discardTop = state.discard.length > 0 ? state.discard[state.discard.length - 1]! : null;

  return {
    matchId: state.matchId,
    seed: state.seed,
    rules: state.rules,
    handNumber: state.handNumber,
    totalHands: state.rules.totalHands,
    contract: getCurrentContract(state),
    phase: state.phase,
    viewerId: viewer.id,
    viewerHand: viewer.hand.slice(),
    viewerHasOpened: viewer.hasOpened,
    viewerOpenedThisTurn: viewer.openedThisTurn,
    viewerBuysUsed: viewer.buysUsed,
    currentTurnPlayerId: current.id,
    dealerPlayerId: dealer.id,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      botProfileId: p.botProfileId,
      elo: p.elo,
      handCount: p.hand.length,
      hasOpened: p.hasOpened,
      buysUsed: p.buysUsed,
      maxBuys: state.rules.maxBuysPerHand,
      totalScore: p.totalScore,
      eliminated: p.eliminated
    })),
    stockCount: state.stock.length,
    discardTop,
    discardCount: state.discard.length,
    recentDiscards: state.discard.slice(-5).reverse(),
    tableMelds: cloneMelds(state.tableMelds),
    clearedMelds: cloneMelds(state.clearedMelds ?? []),
    clearedPokersCount: (state.clearedMelds ?? []).length,
    buyWindow: state.buyWindow
      ? {
          ...state.buyWindow,
          card: { ...state.buyWindow.card },
          buyRequests: state.buyWindow.buyRequests.slice(),
          passedBuyers: state.buyWindow.passedBuyers.slice(),
          eligibleBuyers: state.buyWindow.eligibleBuyers.slice()
        }
      : null,
    drewFromDiscardThisTurn: state.drewFromDiscardThisTurn,
    pendingJokers: state.pendingJokers.slice(),
    canUndoTurn: state.phase === 'PLAY' && state.turnSnapshot !== null && current.id === viewer.id,
    lastHandSummary: state.lastHandSummary,
    handHistory: state.handHistory.slice(),
    events: state.events.slice(-20),
    winnerId: state.winnerId
  };
}
