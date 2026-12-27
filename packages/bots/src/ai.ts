import type { BotProfile, PlayingCard, SerializedGameAction } from '@ramino/shared';
import {
  cardPoints,
  cardSynergyScore,
  checkDiscardAllowed,
  createDeck,
  findFreeMelds,
  findPossibleAttachments,
  findPossibleJokerSwaps,
  findPossibleOpenings,
  type PlayerGameView,
  type RngState,
  nextFloat,
  nextInt
} from '@ramino/engine';

export interface BotThinkOptions {
  /** Enable deeper Monte Carlo unseen-card lookahead during live interactive play. */
  deepThink?: boolean;
}

/**
 * Computes the exact unseen card pool visible ONLY from the bot's masked view.
 * NEVER accesses stock order or opponents' private hands.
 */
function buildUnseenPool(view: PlayerGameView): PlayingCard[] {
  const seen = new Set<string>();
  for (const c of view.viewerHand) seen.add(c.id);
  for (const m of view.tableMelds) for (const s of m.cards) seen.add(s.card.id);
  for (const c of view.recentDiscards) seen.add(c.id);
  for (const ev of view.events) if (ev.card && (ev.type === 'DISCARD' || ev.type === 'BUY' || ev.type === 'DRAW_DISCARD')) seen.add(ev.card.id);
  return createDeck().filter((c) => !seen.has(c.id));
}

/**
 * Fast 24-rollout imperfect-information Monte Carlo estimate of how often
 * keeping `remainingHand` completes the hand's opening contract within 2 random draws.
 */
function monteCarloOpeningOdds(
  remainingHand: PlayingCard[],
  unseenPool: PlayingCard[],
  view: PlayerGameView,
  rng: RngState,
  rollouts = 24
): { rate: number; rng: RngState } {
  if (unseenPool.length < 2) return { rate: 0, rng };
  let hits = 0;
  let state = rng;
  const n = unseenPool.length;
  for (let i = 0; i < rollouts; i++) {
    const r1 = nextInt(state, n); state = r1.state;
    const r2 = nextInt(state, n - 1); state = r2.state;
    const idx1 = r1.value;
    const idx2 = r2.value >= idx1 ? r2.value + 1 : r2.value;
    const trial = [...remainingHand, unseenPool[idx1]!, unseenPool[idx2]!];
    if (findPossibleOpenings(trial, view.contract, view.rules, 1).length > 0) hits++;
  }
  return { rate: hits / rollouts, rng: state };
}

export interface BotContext {
  profile: BotProfile;
  rng: RngState;
  /** Tilt accumulated from losing hands (0..1). */
  tilt: number;
}

function effectiveSkill(ctx: BotContext): number {
  return Math.max(0.05, Math.min(1, ctx.profile.skill - ctx.tilt * ctx.profile.tiltFactor * 0.28));
}

function cardDangerToOpponents(
  card: PlayingCard,
  view: PlayerGameView,
  ctx: BotContext
): number {
  if (card.isJoker) return 50;
  if (card.rank === null) return 0;
  const memDepth = Math.round(4 + ctx.profile.memory * 16);
  const recentEvents = view.events.slice(-memDepth);
  let danger = 0;

  // Check if card attaches directly to an existing table meld
  const atts = findPossibleAttachments([card], view.tableMelds, view.rules);
  if (atts.length > 0) danger += 12;

  // Check cards opponents recently bought or picked from discard pile
  for (const ev of recentEvents) {
    if ((ev.type === 'BUY' || ev.type === 'DRAW_DISCARD') && ev.playerId !== view.viewerId && ev.card) {
      if (ev.card.rank === card.rank) danger += 14;
      if (ev.card.suit === card.suit && ev.card.rank !== null && Math.abs(ev.card.rank - card.rank) <= 2) {
        danger += 8;
      }
    }
  }
  return danger;
}

/**
 * Estimates how strongly a candidate card improves progress toward the hand's opening contract.
 */
function contractFitScore(card: PlayingCard, view: PlayerGameView): number {
  if (card.isJoker) return 40;
  if (card.rank === null) return 0;
  const hand = view.viewerHand;
  const sameRank = hand.filter((c) => !c.isJoker && c.rank === card.rank).length;
  const sameRankDistinctSuit = new Set(
    hand.filter((c) => !c.isJoker && c.rank === card.rank && c.suit).map((c) => c.suit)
  ).size;

  switch (view.contract) {
    case 'PAIR':
      return sameRank >= 1 && card.rank >= 11 ? 26 : sameRank >= 1 ? 8 : 0;
    case 'TWO_PAIR':
      return sameRank >= 1 ? (card.rank >= 11 ? 22 : 14) : 0;
    case 'THREE_OF_A_KIND':
    case 'FULL_HOUSE':
    case 'FOUR_OF_A_KIND':
      return sameRankDistinctSuit >= 2 ? 28 : sameRank >= 1 ? 16 : 0;
    case 'STRAIGHT_5': {
      let neighbors = 0;
      for (const c of hand) {
        if (!c.isJoker && c.rank !== null) {
          const d = Math.abs(c.rank - card.rank);
          if (d === 1) neighbors += 10;
          else if (d === 2) neighbors += 5;
        }
      }
      return neighbors;
    }
    case 'STRAIGHT_FLUSH_5': {
      let suitedNeighbors = 0;
      for (const c of hand) {
        if (!c.isJoker && c.suit === card.suit && c.rank !== null) {
          const d = Math.abs(c.rank - card.rank);
          if (d === 1) suitedNeighbors += 15;
          else if (d === 2) suitedNeighbors += 7;
        }
      }
      return suitedNeighbors;
    }
    case 'HAND_CLOSE':
      return cardSynergyScore(card, [...hand, card], view.rules);
  }
}

/**
 * Pure imperfect-information bot decision maker.
 * Receives ONLY masked PlayerGameView — never sees stock or opponent hands.
 */
export function chooseBotAction(
  view: PlayerGameView,
  ctx: BotContext,
  options?: BotThinkOptions
): { action: SerializedGameAction; rng: RngState } {
  let rng = ctx.rng;
  const deepThink = Boolean(options?.deepThink);
  const skill = effectiveSkill(ctx);
  const { viewerId, viewerHand: hand, rules, contract, phase, buyWindow, tableMelds } = view;

  // 1. BUY_WINDOW decisions
  if (phase === 'BUY_WINDOW' && buyWindow) {
    const candidate = buyWindow.card;
    const withCard = [...hand, candidate];

    // If bot is next turn player, decide priority claim vs pass priority
    if (view.currentTurnPlayerId === viewerId) {
      const opensWithIt =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const attWithIt =
        view.viewerHasOpened && findPossibleAttachments([candidate], tableMelds, rules).length > 0;
      const recent = view.events.slice(-6);
      const cyclingSameCard =
        recent.length >= 4 &&
        recent.some((ev) => ev.type === 'DISCARD' && ev.playerId === viewerId && ev.card?.id === candidate.id);
      const cyclingJokers =
        candidate.isJoker &&
        recent.length >= 6 &&
        recent.every((ev) => (ev.type === 'DISCARD' || ev.type === 'DRAW_DISCARD') && ev.card?.isJoker);

      const shouldClaim =
        !cyclingJokers &&
        !cyclingSameCard &&
        (candidate.isJoker ||
          opensWithIt ||
          (view.viewerHasOpened && attWithIt));

      if (shouldClaim && (!rules.discardPickupBeforeOpenMustOpen || view.viewerHasOpened || opensWithIt)) {
        return {
          action: { type: 'CLAIM_DISCARD_AS_TURN_DRAW', playerId: viewerId },
          rng
        };
      }
      return {
        action: { type: 'PASS_DISCARD_PRIORITY', playerId: viewerId },
        rng
      };
    }

    // Otherwise if eligible non-turn buyer
    if (buyWindow.eligibleBuyers.includes(viewerId)) {
      const opensNow =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const fit = contractFitScore(candidate, view);
      const r = nextFloat(rng); rng = r.state;
      const penaltyCost = rules.buyPenaltyCards * (10.5 - skill * 3.5);
      const threshold = Math.max(8, 22 - ctx.profile.buyTendency * 16 + (penaltyCost - 7));
      const wantsBuy =
        candidate.isJoker ||
        opensNow ||
        (!view.viewerHasOpened && fit >= threshold) ||
        (view.viewerHasOpened && fit >= threshold + 8 && r.value < ctx.profile.buyTendency * 0.7);

      if (wantsBuy) {
        return { action: { type: 'REQUEST_BUY', playerId: viewerId }, rng };
      }
      return { action: { type: 'PASS_BUY', playerId: viewerId }, rng };
    }

    return { action: { type: 'RESOLVE_BUY_WINDOW' }, rng };
  }

  // 2. DRAW phase
  if (phase === 'DRAW' && view.currentTurnPlayerId === viewerId) {
    if (view.discardTop) {
      const candidate = view.discardTop;
      const withCard = [...hand, candidate];
      const opensWithIt =
        !view.viewerHasOpened && findPossibleOpenings(withCard, contract, rules, 1).length > 0;
      const canPickup =
        view.viewerHasOpened || !rules.discardPickupBeforeOpenMustOpen || opensWithIt;

      if (canPickup) {
        const attWithIt =
          view.viewerHasOpened && findPossibleAttachments([candidate], tableMelds, rules).length > 0;
        // Break a run of turns where bots only trade jokers or re-pick their own discard (even when stock is 0).
        const recent = view.events.slice(-6);
        const cyclingSameCard =
          recent.length >= 4 &&
          recent.some((ev) => ev.type === 'DISCARD' && ev.playerId === viewerId && ev.card?.id === candidate.id);
        const cyclingJokers =
          candidate.isJoker &&
          recent.length >= 6 &&
          recent.every((ev) => (ev.type === 'DISCARD' || ev.type === 'DRAW_DISCARD') && ev.card?.isJoker);
        if (!cyclingJokers && !cyclingSameCard && (candidate.isJoker || opensWithIt || attWithIt)) {
          return { action: { type: 'DRAW_DISCARD', playerId: viewerId }, rng };
        }
      }
    }
    return { action: { type: 'DRAW_STOCK', playerId: viewerId }, rng };
  }

  // 3. PLAY phase
  if (phase === 'PLAY' && view.currentTurnPlayerId === viewerId) {
    // Handle mandatory pending Joker reuse first (only when house rule requires it)!
    if (rules.mustPlaySwappedJokerSameTurn && view.pendingJokers.length > 0) {
      const freeMelds = findFreeMelds(hand, rules, true);
      const withPending = freeMelds.find((m) => m.some((c) => view.pendingJokers.includes(c.id)));
      if (withPending) {
        return {
          action: { type: 'PLAY_MELD', playerId: viewerId, cardIds: withPending.map((c) => c.id) },
          rng
        };
      }
      const atts = findPossibleAttachments(
        hand.filter((c) => view.pendingJokers.includes(c.id)),
        tableMelds,
        rules
      );
      if (atts.length > 0) {
        return {
          action: {
            type: 'ATTACH_CARDS',
            playerId: viewerId,
            meldId: atts[0]!.meldId,
            cardIds: [atts[0]!.cardId]
          },
          rng
        };
      }
      return { action: { type: 'RESET_TURN', playerId: viewerId }, rng };
    }

    if (!view.viewerHasOpened) {
      const openings = findPossibleOpenings(hand, contract, rules, 4);
      if (openings.length > 0) {
        // Choose whether to open now or hold for Chiusura in mano
        const minOppCards = Math.min(
          ...view.players.filter((p) => p.id !== viewerId).map((p) => p.handCount)
        );
        const canCloseInHandNow =
          contract === 'HAND_CLOSE' && openings.length > 0;
        const mustOpen =
          view.drewFromDiscardThisTurn ||
          contract === 'HAND_CLOSE' ||
          minOppCards <= 5 ||
          canCloseInHandNow ||
          view.stockCount < 14;
        const holdForHandClose =
          !mustOpen &&
          ctx.profile.aggressiveness > 0.72 &&
          hand.length <= 15 &&
          ctx.profile.jokerHoarding > 0.6;

        if (!holdForHandClose) {
          return {
            action: {
              type: 'OPEN_HAND',
              playerId: viewerId,
              groups: openings[0]!.map((g) => g.map((c) => c.id))
            },
            rng
          };
        }
      }
    } else if (!(rules.noExtraMeldsOnOpenTurn && view.viewerOpenedThisTurn)) {
      const minOppCards = Math.min(
        ...view.players.filter((p) => p.id !== viewerId).map((p) => p.handCount)
      );
      const canHoldStrategically =
        minOppCards >= 6 &&
        hand.length > 4 &&
        (ctx.profile.jokerHoarding > 0.65 || ctx.profile.riskTolerance > 0.68);

      // Already opened (from a previous turn): consider Joker swap only if holding no other Joker and can immediately reuse on another meld
      if (skill > 0.55 && !hand.some((c) => c.isJoker)) {
        const swaps = findPossibleJokerSwaps(hand, tableMelds);
        if (swaps.length > 0 && hand.length >= 4) {
          const s = swaps[0]!;
          const tempHand = hand.filter((c) => c.id !== s.replacementCardId);
          const jokerMock: PlayingCard = { id: s.jokerCardId, deck: 0, rank: null, suit: null, isJoker: true };
          const withJoker = [...tempHand, jokerMock];
          const canReuse = findFreeMelds(withJoker, rules, true).some((m) =>
            m.some((c) => c.id === s.jokerCardId)
          );
          if (canReuse || !rules.mustPlaySwappedJokerSameTurn) {
            return {
              action: {
                type: 'REPLACE_JOKER',
                playerId: viewerId,
                meldId: s.meldId,
                jokerCardId: s.jokerCardId,
                replacementCardId: s.replacementCardId
              },
              rng
            };
          }
        }
      }

      // Lay free melds (optionally holding Joker-containing melds when taking a calculated risk)
      const allowJokerMeld = (!canHoldStrategically && ctx.profile.jokerHoarding < 0.65) || hand.length <= 5;
      const freeMelds = findFreeMelds(hand, rules, allowJokerMeld);
      if (freeMelds.length > 0) {
        const chosen = freeMelds[0]!;
        return {
          action: { type: 'PLAY_MELD', playerId: viewerId, cardIds: chosen.map((c) => c.id) },
          rng
        };
      }

      // Attach single cards to table melds (never waste a Joker unless closing; natural attachable cards cannot be discarded)
      const atts = findPossibleAttachments(hand, tableMelds, rules);
      if (atts.length > 0) {
        const candidateAtts = atts.filter((a) => {
          if (a.card.isJoker) return hand.length <= 2;
          return true;
        });
        const pickAtt = candidateAtts[0];
        if (pickAtt) {
          return {
            action: {
              type: 'ATTACH_CARDS',
              playerId: viewerId,
              meldId: pickAtt.meldId,
              cardIds: [pickAtt.cardId]
            },
            rng
          };
        }
      }
    }

    // If hand is empty, close without discard
    if (hand.length === 0) {
      return { action: { type: 'CLOSE_WITHOUT_DISCARD', playerId: viewerId }, rng };
    }

    // Choose best allowed card to discard (with Monte Carlo lookahead when deepThink is enabled)
    const playerCtx = {
      id: viewerId,
      hand,
      hasOpened: view.viewerHasOpened,
      openedThisTurn: view.viewerOpenedThisTurn
    };
    const allowedDiscards = hand.filter((c) => checkDiscardAllowed(view, playerCtx, c.id).allowed);
    const discardPool = allowedDiscards.length > 0 ? allowedDiscards : hand;
    const unseenPool = deepThink && !view.viewerHasOpened ? buildUnseenPool(view) : [];
    const scored = discardPool.map((card) => {
      const syn = cardSynergyScore(card, hand, rules);
      const fit = view.viewerHasOpened ? 0 : contractFitScore(card, view) * 0.7;
      const danger = cardDangerToOpponents(card, view, ctx) * ctx.profile.discardStrategy;
      const pts = cardPoints(card, rules, false);
      let mcBonus = 0;
      if (deepThink && !view.viewerHasOpened && !card.isJoker && unseenPool.length >= 2) {
        const without = hand.filter((c) => c.id !== card.id);
        const mc = monteCarloOpeningOdds(without, unseenPool, view, rng, 18);
        rng = mc.rng;
        // Higher odds when discarding this card means we should DISCARD it (lower keepValue)
        mcBonus = -mc.rate * 26 * (0.4 + skill * 0.6);
      }
      const bluffJitter = ctx.profile.archetype === 'BLUFFATORE' ? 4 : 0;
      const r = nextFloat(rng); rng = r.state;
      // Low-skill noise
      const noise = (1 - skill) * (r.value * 26 - 13) + bluffJitter * (r.value - 0.5);
      // Lower score = better discard candidate
      const keepValue =
        (card.isJoker ? 999 : 0) +
        syn +
        fit +
        danger * 0.65 +
        mcBonus -
        pts * (0.45 + (1 - ctx.profile.riskTolerance) * 0.5) +
        noise;
      return { card, keepValue };
    });

    scored.sort((a, b) => a.keepValue - b.keepValue);
    return {
      action: { type: 'DISCARD', playerId: viewerId, cardId: scored[0]!.card.id },
      rng
    };
  }

  if (phase === 'HAND_END') {
    return { action: { type: 'START_NEXT_HAND' }, rng };
  }

  return { action: { type: 'RESOLVE_BUY_WINDOW' }, rng };
}

const BANTER_BY_EVENT: Record<string, string[]> = {
  OPEN: ['Eccomi sul tavolo!', 'Aperta! Vediamo chi chiude.', 'Ora si fa sul serio.'],
  BUY: ['Questa me la prendo!', 'Compro subito, mi serviva!', 'Affare fatto!'],
  HAND_CLOSE: ['Chiusura in mano! Doppio per tutti!', 'Silenzio e magia!'],
  JOKER_SWAP: ['Grazie per il Jolly!', 'Questo me lo riprendo io.']
};

export function getBotBanterLine(
  profile: BotProfile,
  eventType: 'OPEN' | 'BUY' | 'HAND_CLOSE' | 'JOKER_SWAP',
  seed: number
): string {
  const list = BANTER_BY_EVENT[eventType] ?? ['Bella mano!'];
  const base = list[Math.abs(seed) % list.length]!;
  if (profile.archetype === 'SQUALO') return `${base} 🦈`;
  if (profile.archetype === 'COMPRATORE_SERIALE' && eventType === 'BUY') return 'Non resisto mai a uno scarto goloso! 🛒';
  return base;
}
