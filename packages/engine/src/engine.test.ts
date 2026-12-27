import { describe, expect, it } from 'vitest';
import type { PlayingCard } from '@ramino/shared';
import {
  applyAction,
  fallbackDiscard,
  buildPreTurnCoachTip,
  CANONICAL_8_CONTRACTS,
  cardPoints,
  checkDiscardAllowed,
  countTotalCards,
  createDeck,
  createGame,
  createSingleMatchRules,
  DEFAULT_RULES,
  detectPlayerDifficulty,
  drawSingleMatchContract,
  explainContractError,
  findBestHandPartition,
  findHandClosePartition,
  findPlayableHandMeldCardIds,
  findPossibleOpenings,
  formatCard,
  getCurrentContract,
  getPlayerView,
  handPoints,
  normalizeRules,
  RULES_PRESETS,
  sortCardsByRank,
  sortCardsBySuit,
  suggestBestMove,
  validateAttach,
  validateOpeningGroups,
  validateTableMeld
} from './index.js';

function c(id: string, rank: PlayingCard['rank'], suit: PlayingCard['suit'], deck: 0 | 1 = 0): PlayingCard {
  return { id, deck, rank, suit, isJoker: false };
}
function j(id = 'joker-0'): PlayingCard {
  return { id, deck: 0, rank: null, suit: null, isJoker: true };
}

it('requires different suits across decks for every opening pair', () => {
  const rules = normalizeRules({ pairsRequireDistinctSuits: false });
  const pair = [c('a', 13, 'S'), c('b', 13, 'S', 1)];
  const queens = [c('q1', 12, 'S'), c('q2', 12, 'H')];
  expect(validateOpeningGroups('PAIR', [pair], rules)).toBeNull();
  expect(findPossibleOpenings(pair, 'PAIR', rules)).toHaveLength(0);
  expect(validateOpeningGroups('TWO_PAIR', [pair, queens], rules)).toBeNull();
  expect(validateOpeningGroups('FULL_HOUSE', [[...queens, c('q3', 12, 'D')], pair], rules)).toBeNull();
  expect(validateOpeningGroups('PAIR', [queens], rules)).not.toBeNull();
});

it('forbids jokers in openings 1-7 even with legacy rules, while allowing 1 joker per meld in HAND_CLOSE and after opening', () => {
  const legacy = { ...DEFAULT_RULES, allowJokerInOpening: true, allowJokerInStraightFlush: true };
  expect(normalizeRules(legacy).allowJokerInOpening).toBe(false);
  const tris = [c('ks', 13, 'S'), c('kh', 13, 'H'), j()];
  const natural = [tris[0]!, tris[1]!, c('kd', 13, 'D')];
  for (const contract of CANONICAL_8_CONTRACTS.filter((ct) => ct !== 'HAND_CLOSE')) {
    expect(validateOpeningGroups(contract, [tris], legacy)).toBeNull();
    for (const groups of findPossibleOpenings([...natural, j()], contract, legacy)) {
      expect(groups.flat().some(card => card.isJoker)).toBe(false);
    }
  }
  expect(findPossibleOpenings(tris, 'THREE_OF_A_KIND', legacy)).toHaveLength(0);
  expect(validateOpeningGroups('HAND_CLOSE', [tris], legacy)).not.toBeNull();
  expect(validateOpeningGroups('HAND_CLOSE', [[tris[0]!, tris[1]!, j(), j('second')]], legacy)).toBeNull();
  expect(findPossibleOpenings([...natural, j()], 'HAND_CLOSE', legacy)).toEqual([[natural]]);
  expect(findPossibleOpenings([c('ks', 13, 'S'), j(), j('second')], 'HAND_CLOSE', legacy)).toHaveLength(0);
  expect(validateTableMeld(tris, legacy)).not.toBeNull();
});

describe('Cards & Deck', () => {
  it('creates exactly 108 unique cards (2 decks + 4 jokers)', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((x) => x.id)).size).toBe(108);
    expect(deck.filter((x) => x.isJoker)).toHaveLength(4);
  });

  it('scores jokers, aces, honors, and numerals accurately', () => {
    expect(cardPoints(j(), DEFAULT_RULES)).toBe(25);
    expect(cardPoints(c('a', 14, 'S'), DEFAULT_RULES, false)).toBe(11);
    expect(cardPoints(c('a', 14, 'S'), DEFAULT_RULES, true)).toBe(1);
    expect(cardPoints(c('k', 13, 'H'), DEFAULT_RULES)).toBe(10);
    expect(cardPoints(c('q', 12, 'D'), DEFAULT_RULES)).toBe(10);
    expect(cardPoints(c('j', 11, 'C'), DEFAULT_RULES)).toBe(10);
    expect(cardPoints(c('7', 7, 'H'), DEFAULT_RULES)).toBe(7);
    expect(handPoints([j(), c('a', 14, 'S'), c('k', 13, 'H'), c('4', 4, 'C')], DEFAULT_RULES)).toBe(50);
  });

  it('formats and sorts cards cleanly', () => {
    expect(formatCard(j())).toBe('★');
    expect(formatCard(c('c1', 14, 'H'))).toBe('A♥');
    const mixed = [j(), c('a', 14, 'C'), c('2', 2, 'S'), c('k', 13, 'H')];
    expect(sortCardsByRank(mixed).map((x) => x.id)).toEqual(['2', 'k', 'a', 'joker-0']);
    expect(sortCardsBySuit(mixed).map((x) => x.id)).toEqual(['2', 'k', 'a', 'joker-0']);
  });
});

describe('All 8 Poker Opening Contracts', () => {
  it('Hand 1: PAIR requires honor by default, configurable to any pair', () => {
    expect(validateOpeningGroups('PAIR', [[c('k1', 13, 'S'), c('k2', 13, 'H')]], DEFAULT_RULES)).not.toBeNull();
    expect(validateOpeningGroups('PAIR', [[c('5a', 5, 'S'), c('5b', 5, 'H')]], DEFAULT_RULES)).toBeNull();
    const relaxed = normalizeRules({ pairRequiresHonor: false });
    expect(validateOpeningGroups('PAIR', [[c('5a', 5, 'S'), c('5b', 5, 'H')]], relaxed)).not.toBeNull();
    expect(validateOpeningGroups('PAIR', [[c('a1', 14, 'S'), j()]], DEFAULT_RULES)).toBeNull();
  });

  it('Hand 2: TWO_PAIR requires at least one honor pair', () => {
    expect(
      validateOpeningGroups(
        'TWO_PAIR',
        [
          [c('q1', 12, 'S'), c('q2', 12, 'D')],
          [c('5a', 5, 'H'), c('5b', 5, 'C')]
        ],
        DEFAULT_RULES
      )
    ).not.toBeNull();

    // Two low pairs rejected by default
    expect(
      validateOpeningGroups(
        'TWO_PAIR',
        [
          [c('4a', 4, 'S'), c('4b', 4, 'D')],
          [c('5a', 5, 'H'), c('5b', 5, 'C')]
        ],
        DEFAULT_RULES
      )
    ).toBeNull();

  });

  it.each(['TWO_PAIR', 'FULL_HOUSE'] as const)('%s permits the same rank across disjoint groups only', (contract) => {
    const first = [c('ks', 13, 'S'), c('kh', 13, 'H')];
    if (contract === 'FULL_HOUSE') first.push(c('kd', 13, 'D'));
    const second = [c('kc', 13, 'C'), c('ks2', 13, 'S', 1)];
    expect(validateOpeningGroups(contract, [first, second], DEFAULT_RULES)).not.toBeNull();
    expect(validateOpeningGroups(contract, [first, [second[0]!, first[0]!]], DEFAULT_RULES)).toBeNull();
    expect(validateOpeningGroups(contract, [first, [second[0]!, c('kc2', 13, 'C', 1)]], DEFAULT_RULES)).toBeNull();
    const matches = findPossibleOpenings([...first, ...second], contract, DEFAULT_RULES);
    expect(matches.length).toBeGreaterThan(0);
    for (const match of matches) expect(validateOpeningGroups(contract, match, DEFAULT_RULES)).not.toBeNull();
  });

  it('Hand 3: THREE_OF_A_KIND requires 3 distinct suits', () => {
    expect(
      validateOpeningGroups(
        'THREE_OF_A_KIND',
        [[c('7a', 7, 'S'), c('7b', 7, 'H'), c('7c', 7, 'D')]],
        DEFAULT_RULES
      )
    ).not.toBeNull();

    expect(
      validateOpeningGroups(
        'THREE_OF_A_KIND',
        [[c('7a', 7, 'S'), c('7b', 7, 'S', 1), c('7c', 7, 'D')]],
        DEFAULT_RULES
      )
    ).toBeNull();

    expect(
      validateOpeningGroups(
        'THREE_OF_A_KIND',
        [[c('7a', 7, 'S'), c('7b', 7, 'H'), j()]],
        DEFAULT_RULES
      )
    ).toBeNull();
  });

  it('Hand 4: FULL_HOUSE accepts [tris, pair] or [pair, tris]', () => {
    const tris = [c('9a', 9, 'S'), c('9b', 9, 'H'), c('9c', 9, 'D')];
    const pair = [c('4a', 4, 'S'), c('4b', 4, 'C')];
    expect(validateOpeningGroups('FULL_HOUSE', [tris, pair], DEFAULT_RULES)).not.toBeNull();
    expect(validateOpeningGroups('FULL_HOUSE', [pair, tris], DEFAULT_RULES)).not.toBeNull();
  });

  it('Hand 5: STRAIGHT_5 is Scala 40 by default (>= 40 pts natural melds, no Joker) across all presets and normalizeRules', () => {
    expect(DEFAULT_RULES.straight5Scala40Points).toBe(true);
    for (const preset of RULES_PRESETS) {
      expect(preset.straight5Scala40Points).toBe(true);
    }
    expect(normalizeRules({ straight5Scala40Points: false }).straight5Scala40Points).toBe(true);

    // Valid melds summing to >= 40 pts (K♠ K♥ K♦ = 30 + 4♣ 5♣ 6♣ = 15 -> 45 pts)
    expect(
      validateOpeningGroups(
        'STRAIGHT_5',
        [
          [c('k1', 13, 'S'), c('k2', 13, 'H'), c('k3', 13, 'D')],
          [c('4c', 4, 'C'), c('5c', 5, 'C'), c('6c', 6, 'C')]
        ],
        DEFAULT_RULES
      )
    ).not.toBeNull();

    // Valid single 40-pt suited run (10♠ J♠ Q♠ K♠ = 40 pts)
    expect(
      validateOpeningGroups(
        'STRAIGHT_5',
        [[c('10s', 10, 'S'), c('js', 11, 'S'), c('qs', 12, 'S'), c('ks', 13, 'S')]],
        DEFAULT_RULES
      )
    ).not.toBeNull();

    // Reject < 40 pts (K♠ K♥ K♦ = 30 pts)
    expect(
      validateOpeningGroups(
        'STRAIGHT_5',
        [[c('k1', 13, 'S'), c('k2', 13, 'H'), c('k3', 13, 'D')]],
        DEFAULT_RULES
      )
    ).toBeNull();

    // Reject Jokers when allowJokerInOpening is false (even if >= 40 pts)
    expect(
      validateOpeningGroups(
        'STRAIGHT_5',
        [
          [c('k1', 13, 'S'), c('k2', 13, 'H'), j()],
          [c('4c', 4, 'C'), c('5c', 5, 'C'), c('6c', 6, 'C')]
        ],
        DEFAULT_RULES
      )
    ).toBeNull();

    // Reject mixed-suit run in Scala 40 opening
    expect(
      validateOpeningGroups(
        'STRAIGHT_5',
        [[c('10s', 10, 'S'), c('jh', 11, 'H'), c('qd', 12, 'D'), c('kc', 13, 'C')]],
        DEFAULT_RULES
      )
    ).toBeNull();
  });

  it('Hand 6: FOUR_OF_A_KIND requires 4 distinct suits', () => {
    expect(
      validateOpeningGroups(
        'FOUR_OF_A_KIND',
        [[c('a1', 14, 'S'), c('a2', 14, 'H'), c('a3', 14, 'D'), c('a4', 14, 'C')]],
        DEFAULT_RULES
      )
    ).not.toBeNull();
    expect(
      validateOpeningGroups(
        'FOUR_OF_A_KIND',
        [[c('a1', 14, 'S'), c('a2', 14, 'H'), c('a3', 14, 'D'), j()]],
        DEFAULT_RULES
      )
    ).toBeNull();
  });

  it('Hand 7: STRAIGHT_FLUSH_5 requires 5 consecutive cards of the same suit and forbids Joker', () => {
    expect(
      validateOpeningGroups(
        'STRAIGHT_FLUSH_5',
        [[c('5h', 5, 'H'), c('6h', 6, 'H'), c('7h', 7, 'H'), c('8h', 8, 'H'), c('9h', 9, 'H')]],
        DEFAULT_RULES
      )
    ).not.toBeNull();

    // Reject 4-card suited straight
    expect(
      validateOpeningGroups(
        'STRAIGHT_FLUSH_5',
        [[c('5h', 5, 'H'), c('6h', 6, 'H'), c('7h', 7, 'H'), c('8h', 8, 'H')]],
        DEFAULT_RULES
      )
    ).toBeNull();

    // Reject 5-card mixed-suit straight
    expect(
      validateOpeningGroups(
        'STRAIGHT_FLUSH_5',
        [[c('5h', 5, 'H'), c('6s', 6, 'S'), c('7h', 7, 'H'), c('8h', 8, 'H'), c('9h', 9, 'H')]],
        DEFAULT_RULES
      )
    ).toBeNull();

    // Reject joker by default
    expect(
      validateOpeningGroups(
        'STRAIGHT_FLUSH_5',
        [[c('5h', 5, 'H'), c('6h', 6, 'H'), j(), c('8h', 8, 'H'), c('9h', 9, 'H')]],
        DEFAULT_RULES
      )
    ).toBeNull();

    // Reject joker in family games too
    const friendly = RULES_PRESETS.find((r) => r.id === 'famiglia-amichevole')!;
    expect(
      validateOpeningGroups(
        'STRAIGHT_FLUSH_5',
        [[c('5h', 5, 'H'), c('6h', 6, 'H'), j(), c('8h', 8, 'H'), c('9h', 9, 'H')]],
        friendly
      )
    ).toBeNull();
  });

  it('finds possible openings and optimal partitions', () => {
    const hand = [
      c('a1', 14, 'S'),
      c('a2', 14, 'H'),
      c('5h', 5, 'H'),
      c('6h', 6, 'H'),
      c('7h', 7, 'H'),
      c('9c', 9, 'C')
    ];
    expect(findPossibleOpenings(hand, 'PAIR', DEFAULT_RULES).length).toBeGreaterThan(0);
    const part = findBestHandPartition(hand, DEFAULT_RULES);
    expect(part.melds.length).toBe(1);
    expect(part.deadwoodPoints).toBe(11 + 11 + 9);
  });

  it('validates free table melds and attachments', () => {
    const run = validateTableMeld([c('4d', 4, 'D'), c('5d', 5, 'D'), c('6d', 6, 'D')], DEFAULT_RULES)!;
    expect(run).not.toBeNull();
    const extended = validateAttach(
      { id: 'm1', ownerId: 'p0', kind: run.kind, cards: run.cards, handNumber: 1 },
      [c('7d', 7, 'D')],
      DEFAULT_RULES
    );
    expect(extended).toHaveLength(4);
  });
});

describe('Game State Machine, BUY_WINDOW, Joker Swap, Scoring & Anti-Cheat', () => {
  it('deals 13 cards per player, preserves 108 cards, and masks opponent hands in PlayerGameView', () => {
    const g = createGame({
      seed: 'test-seed-42',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true },
        { id: 'p2', name: 'Giulia', isBot: true },
        { id: 'p3', name: 'Luca', isBot: true }
      ]
    });
    expect(countTotalCards(g)).toBe(108);
    expect(g.players.every((p) => p.hand.length === 13)).toBe(true);
    expect(g.discard).toHaveLength(1);
    expect(g.stock).toHaveLength(108 - 52 - 1);

    const view = getPlayerView(g, 'p0');
    expect(view.viewerHand).toHaveLength(13);
    // Strict anti-cheat check: no stock or opponent hands exposed
    expect((view as unknown as Record<string, unknown>).stock).toBeUndefined();
    for (const p of view.players) {
      expect((p as unknown as Record<string, unknown>).hand).toBeUndefined();
    }
    const serialized = JSON.stringify(view);
    const hiddenOpponentCard = g.players[1]!.hand[0]!.id;
    expect(serialized.includes(hiddenOpponentCard)).toBe(false);
  });

  it('skips COMPRO for discarded Jokers and recycles them only under the top discard', () => {
    const g = createGame({
      seed: 'joker-discard',
      players: ['p0', 'p1', 'p2'].map((id) => ({ id, name: id }))
    });
    g.phase = 'PLAY';
    g.players[1]!.hand = [j('wild'), c('keep', 6, 'D')];
    const result = applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: 'wild' });
    expect(result.ok).toBe(true);
    const next = result.state;
    expect(next.phase).toBe('DRAW');
    expect(next.buyWindow).toBeNull();
    expect(next.discard.at(-1)?.id).toBe('wild');
    expect(applyAction(next, { type: 'DRAW_DISCARD', playerId: 'p2' }).ok).toBe(false);
    const legacy = {
      ...next, phase: 'BUY_WINDOW' as const,
      buyWindow: {
        card: next.discard.at(-1)!, discarderId: 'p1', nextTurnPlayerId: 'p2', eligibleBuyers: ['p0'],
        buyRequests: [], passedBuyers: [], turnPlayerPassedPriority: false
      }
    };
    expect(applyAction(legacy, { type: 'CLAIM_DISCARD_AS_TURN_DRAW', playerId: 'p2' }).ok).toBe(false);
    expect(applyAction(legacy, { type: 'REQUEST_BUY', playerId: 'p0' }).ok).toBe(false);
    next.stock = [];
    next.discard = [next.discard.at(-1)!, c('cover', 5, 'D')];
    const draw = applyAction(next, { type: 'DRAW_STOCK', playerId: 'p2' });
    expect(draw.ok).toBe(true);
    expect(draw.state.players[2]!.hand.at(-1)?.id).toBe('wild');
    expect(draw.state.discard.map((card) => card.id)).toEqual(['cover']);
  });

  it('handles BUY_WINDOW priority (turn player priority + closest clockwise tie-break + penalty card)', () => {
    let g = createGame({
      seed: 'buy-test',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' },
        { id: 'p2', name: 'C' },
        { id: 'p3', name: 'D' }
      ]
    });
    // p1 starts (dealer is 0)
    const r1 = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p1' });
    expect(r1.ok).toBe(true);
    g = r1.state;
    const discardId = g.players[1]!.hand[0]!.id;
    const r2 = applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: discardId });
    expect(r2.ok).toBe(true);
    g = r2.state;

    expect(g.phase).toBe('BUY_WINDOW');
    expect(g.buyWindow?.nextTurnPlayerId).toBe('p2');
    // p1 (discarder) and p2 (next turn) cannot use REQUEST_BUY
    expect(applyAction(g, { type: 'REQUEST_BUY', playerId: 'p1' }).ok).toBe(false);
    expect(applyAction(g, { type: 'REQUEST_BUY', playerId: 'p2' }).ok).toBe(false);

    // Both p3 and p0 request buy -> p3 is closer clockwise after p2!
    const beforeHandP3 = g.players[3]!.hand.length;
    g = applyAction(g, { type: 'REQUEST_BUY', playerId: 'p0' }).state;
    g = applyAction(g, { type: 'REQUEST_BUY', playerId: 'p3' }).state;
    // Once all eligible buyers and turn player pass priority, BUY_WINDOW auto-resolves immediately!
    const afterPass = applyAction(g, { type: 'PASS_DISCARD_PRIORITY', playerId: 'p2' });
    expect(afterPass.ok).toBe(true);
    g = afterPass.state;

    expect(g.phase).toBe('DRAW');
    expect(g.players[3]!.hand.length).toBe(beforeHandP3 + 2); // discarded card + 1 penalty card
    expect(g.players[3]!.buysUsed).toBe(1);
    expect(countTotalCards(g)).toBe(108);
  });

  it('gives turn player priority when claiming discard during BUY_WINDOW', () => {
    let g = createGame({
      seed: 'priority-test',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' },
        { id: 'p2', name: 'C' }
      ]
    });
    g = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p1' }).state;
    g = applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: g.players[1]!.hand[0]!.id }).state;
    g = applyAction(g, { type: 'REQUEST_BUY', playerId: 'p0' }).state;

    // Next turn player p2 claims discard -> cancels buy request
    g = applyAction(g, { type: 'CLAIM_DISCARD_AS_TURN_DRAW', playerId: 'p2' }).state;
    expect(g.phase).toBe('PLAY');
    expect(g.buyWindow).toBeNull();
    expect(g.players[0]!.buysUsed).toBe(0);
    expect(g.players[2]!.hand.length).toBe(14);
    expect(countTotalCards(g)).toBe(108);
  });

  it('enforces joker swap mandatory reuse and turn undo', () => {
    const g = createGame({
      seed: 'swap-test',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' }
      ],
      rules: { mustPlaySwappedJokerSameTurn: true }
    });
    // Arrange deterministic opening meld containing a Joker on table
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.players[0]!.hasOpened = true;
    g.tableMelds = [
      {
        id: 'm-1-1',
        ownerId: 'p1',
        kind: 'RUN',
        handNumber: 1,
        cards: [
          { card: c('5h', 5, 'H'), asRank: 5, asSuit: 'H' },
          { card: j('joker-0'), asRank: 6, asSuit: 'H' },
          { card: c('7h', 7, 'H'), asRank: 7, asSuit: 'H' }
        ]
      }
    ];
    g.players[0]!.hand = [c('6h', 6, 'H'), c('8h', 8, 'H'), c('9c', 9, 'C')];
    g.turnSnapshot = {
      hand: g.players[0]!.hand.slice(),
      hasOpened: true,
      openedThisTurn: false,
      tableMelds: g.tableMelds.map((m) => ({ ...m, cards: m.cards.slice() })),
      clearedMelds: [],
      discard: g.discard.slice(),
      drewFromDiscard: false,
      pendingJokers: []
    };

    const swapped = applyAction(g, {
      type: 'REPLACE_JOKER',
      playerId: 'p0',
      meldId: 'm-1-1',
      jokerCardId: 'joker-0',
      replacementCardId: '6h'
    });
    expect(swapped.ok).toBe(true);
    expect(swapped.state.pendingJokers).toContain('joker-0');

    // Cannot discard while holding a pending swapped Joker
    const badDiscard = applyAction(swapped.state, {
      type: 'DISCARD',
      playerId: 'p0',
      cardId: '9c'
    });
    expect(badDiscard.ok).toBe(false);

    // Undo restores cleanly
    const undone = applyAction(swapped.state, { type: 'RESET_TURN', playerId: 'p0' });
    expect(undone.ok).toBe(true);
    expect(undone.state.pendingJokers).toHaveLength(0);
    expect(undone.state.players[0]!.hand.some((x) => x.id === '6h')).toBe(true);

    // Under DEFAULT_RULES (mustPlaySwappedJokerSameTurn: false), player can swap a Joker and keep it in hand while discarding
    const gFree = createGame({
      seed: 'swap-free-test',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' }
      ]
    });
    gFree.currentTurnIndex = 0;
    gFree.phase = 'PLAY';
    gFree.players[0]!.hasOpened = true;
    gFree.tableMelds = [
      {
        id: 'm-1-1',
        ownerId: 'p1',
        kind: 'RUN',
        handNumber: 1,
        cards: [
          { card: c('5h', 5, 'H'), asRank: 5, asSuit: 'H' },
          { card: j('joker-0'), asRank: 6, asSuit: 'H' },
          { card: c('7h', 7, 'H'), asRank: 7, asSuit: 'H' }
        ]
      }
    ];
    gFree.players[0]!.hand = [c('6h', 6, 'H'), c('8h', 8, 'H'), c('9c', 9, 'C')];
    const freeSwap = applyAction(gFree, {
      type: 'REPLACE_JOKER',
      playerId: 'p0',
      meldId: 'm-1-1',
      jokerCardId: 'joker-0',
      replacementCardId: '6h'
    });
    expect(freeSwap.ok).toBe(true);
    const freeDiscard = applyAction(freeSwap.state, {
      type: 'DISCARD',
      playerId: 'p0',
      cardId: '9c'
    });
    expect(freeDiscard.ok).toBe(true);
    expect(freeDiscard.state.players[0]!.hand.some((x) => x.id === 'joker-0')).toBe(true);
    expect(freeDiscard.state.pendingJokers).toHaveLength(0);
  });

  it('doubles opponent scores on closed-in-hand win (chiusura in mano) and applies +50 unopened penalty', () => {
    const g = createGame({
      seed: 'score-test',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' }
      ]
    });
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.players[0]!.hand = [c('k1', 13, 'S'), c('k2', 13, 'H')];
    g.players[1]!.hand = [c('10c', 10, 'C')];
    g.players[1]!.hasOpened = false;

    const res = applyAction(g, {
      type: 'OPEN_HAND',
      playerId: 'p0',
      groups: [['k1', 'k2']]
    });
    expect(res.ok).toBe(true);
    expect(res.state.phase).toBe('HAND_END');
    expect(res.state.lastHandSummary?.closedInHand).toBe(true);
    const p0Entry = res.state.lastHandSummary!.entries.find((e) => e.playerId === 'p0')!;
    const p1Entry = res.state.lastHandSummary!.entries.find((e) => e.playerId === 'p1')!;
    expect(p0Entry.deltaPoints).toBe(-10);
    // p1 raw=10 + unopened 50 = 60, doubled for chiusura in mano = 120
    expect(p1Entry.deltaPoints).toBe(120);
  });

  it('provides useful Tutor suggestions from masked view', () => {
    const g = createGame({
      seed: 'tutor-seed',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B', isBot: true }
      ]
    });
    const view = getPlayerView(g, 'p1');
    const hint = suggestBestMove(view);
    expect(['DRAW_STOCK', 'DRAW_DISCARD']).toContain(hint.kind);
    expect(hint.reasonIt.length).toBeGreaterThan(10);

    // Tutor OPEN hint when holding a pair of Kings
    const openView = {
      ...view,
      phase: 'PLAY' as const,
      viewerHasOpened: false,
      viewerHand: [c('k1', 13, 'S'), c('k2', 13, 'H'), c('4c', 4, 'C')]
    };
    expect(suggestBestMove(openView).kind).toBe('OPEN');

    // Tutor MELD hint when already opened
    const meldView = {
      ...openView,
      viewerHasOpened: true,
      viewerHand: [c('7s', 7, 'S'), c('7h', 7, 'H'), c('7d', 7, 'D'), c('2c', 2, 'C')]
    };
    expect(suggestBestMove(meldView).kind).toBe('MELD');

    // Tutor ATTACH hint when already opened with single matching card
    const attView = {
      ...openView,
      viewerHasOpened: true,
      viewerHand: [c('8h', 8, 'H'), c('2c', 2, 'C')],
      tableMelds: [
        {
          id: 'm1',
          ownerId: 'p0',
          kind: 'RUN' as const,
          handNumber: 1,
          cards: [
            { card: c('5h', 5, 'H'), asRank: 5, asSuit: 'H' as const },
            { card: c('6h', 6, 'H'), asRank: 6, asSuit: 'H' as const },
            { card: c('7h', 7, 'H'), asRank: 7, asSuit: 'H' as const }
          ]
        }
      ]
    };
    expect(suggestBestMove(attView).kind).toBe('ATTACH');

    // Tutor SWAP_JOKER hint
    const swapView = {
      ...openView,
      viewerHasOpened: true,
      viewerHand: [c('6h', 6, 'H'), c('2c', 2, 'C')],
      tableMelds: [
        {
          id: 'm1',
          ownerId: 'p0',
          kind: 'RUN' as const,
          handNumber: 1,
          cards: [
            { card: c('5h', 5, 'H'), asRank: 5, asSuit: 'H' as const },
            { card: j('joker-0'), asRank: 6, asSuit: 'H' as const },
            { card: c('7h', 7, 'H'), asRank: 7, asSuit: 'H' as const }
          ]
        }
      ]
    };
    expect(suggestBestMove(swapView).kind).toBe('SWAP_JOKER');

    // Tutor DISCARD hint when nothing to meld
    const discView = {
      ...openView,
      viewerHasOpened: true,
      viewerHand: [c('2c', 2, 'C'), c('9d', 9, 'D'), c('kh', 13, 'H')],
      tableMelds: []
    };
    expect(suggestBestMove(discView).kind).toBe('DISCARD');

    // Tutor DISCARD hint immediately after opening (noExtraMeldsOnOpenTurn: true) even when holding a Tris & Joker
    const justOpenedView = {
      ...openView,
      viewerHasOpened: true,
      viewerOpenedThisTurn: true,
      viewerHand: [c('7s', 7, 'S'), c('7h', 7, 'H'), c('7d', 7, 'D'), j('joker-0'), c('2c', 2, 'C')],
      tableMelds: []
    };
    const justOpenedHint = suggestBestMove(justOpenedView);
    expect(justOpenedHint.kind).toBe('DISCARD');
    expect(justOpenedHint.reasonIt).toContain('prossimo giro');

    // Tutor BUY_WINDOW hints
    const buyView = {
      ...view,
      phase: 'BUY_WINDOW' as const,
      currentTurnPlayerId: 'p1',
      viewerId: 'p1',
      buyWindow: {
        discarderId: 'p0',
        card: j('joker-1'),
        nextTurnPlayerId: 'p1',
        buyRequests: [],
        passedBuyers: [],
        turnPlayerPassedPriority: false,
        eligibleBuyers: ['p2']
      }
    };
    expect(suggestBestMove(buyView).kind).toBe('DRAW_STOCK');
    const nonTurnBuy = {
      ...buyView,
      viewerId: 'p2',
      currentTurnPlayerId: 'p1',
      buyWindow: { ...buyView.buyWindow, eligibleBuyers: ['p2'] }
    };
    expect(suggestBestMove(nonTurnBuy).kind).toBe('PASS_BUY');
    const nonTurnPass = {
      ...nonTurnBuy,
      buyWindow: { ...nonTurnBuy.buyWindow, card: c('2s', 2, 'S') },
      viewerHand: [c('9h', 9, 'H'), c('kd', 13, 'D')]
    };
    expect(suggestBestMove(nonTurnPass).kind).toBe('PASS_BUY');
  });

  it('finds possible openings across all 8 poker contracts and handles stock reshuffle, melds, attachments & elimination', () => {
    const richHand = [
      c('a1', 14, 'S'), c('a2', 14, 'H'), c('a3', 14, 'D'), c('a4', 14, 'C'),
      c('k1', 13, 'S'), c('k2', 13, 'H'),
      c('5h', 5, 'H'), c('6h', 6, 'H'), c('7h', 7, 'H'), c('8h', 8, 'H'), c('9h', 9, 'H')
    ];
    expect(findPossibleOpenings(richHand, 'PAIR', DEFAULT_RULES).length).toBeGreaterThan(0);
    expect(findPossibleOpenings(richHand, 'TWO_PAIR', DEFAULT_RULES).length).toBeGreaterThan(0);
    expect(findPossibleOpenings(richHand, 'THREE_OF_A_KIND', DEFAULT_RULES).length).toBeGreaterThan(0);
    expect(findPossibleOpenings(richHand, 'FULL_HOUSE', DEFAULT_RULES).length).toBeGreaterThan(0);
    expect(findPossibleOpenings(richHand, 'STRAIGHT_5', DEFAULT_RULES).length).toBeGreaterThan(0);
    expect(findPossibleOpenings(richHand, 'FOUR_OF_A_KIND', DEFAULT_RULES).length).toBeGreaterThan(0);
    expect(findPossibleOpenings(richHand, 'STRAIGHT_FLUSH_5', DEFAULT_RULES).length).toBeGreaterThan(0);

    // Full turn with OPEN_HAND -> PLAY_MELD -> ATTACH_CARDS -> DISCARD -> START_NEXT_HAND -> elimination
    let g = createGame({
      seed: 'full-flow',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' }
      ],
      rules: { eliminationThreshold: 301, totalHands: 8, allowCloseWithoutDiscard: false, noExtraMeldsOnOpenTurn: false }
    });
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.players[0]!.hand = [
      c('k1', 13, 'S'), c('k2', 13, 'H'),
      c('7s', 7, 'S'), c('7h', 7, 'H'), c('7d', 7, 'D'),
      c('7c', 7, 'C'), c('2d', 2, 'D')
    ];
    g.players[1]!.hand = [j('joker-0'), j('joker-1'), j('joker-2'), j('joker-3'), c('a1', 14, 'S'), c('a2', 14, 'H')];
    g = applyAction(g, { type: 'OPEN_HAND', playerId: 'p0', groups: [['k1', 'k2']] }).state;
    const mRes = applyAction(g, { type: 'PLAY_MELD', playerId: 'p0', cardIds: ['7s', '7h', '7d'] });
    expect(mRes.ok).toBe(true);
    g = mRes.state;
    const setMeldId = g.tableMelds.find((m) => m.kind === 'SET')!.id;
    const aRes = applyAction(g, { type: 'ATTACH_CARDS', playerId: 'p0', meldId: setMeldId, cardIds: ['7c'] });
    expect(aRes.ok).toBe(true);
    g = aRes.state;
    // Empty stock to trigger reshuffle on next hand draw
    g.discard = [c('3c', 3, 'C'), c('4c', 4, 'C'), c('5c', 5, 'C')];
    g.stock = [];
    const dRes = applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: '2d' });
    expect(dRes.ok).toBe(true);
    // p1 had 4 jokers + 2 aces (122 + 50 = 172) * 2 = 344 >= 301 -> eliminated -> MATCH_END!
    expect(dRes.state.phase).toBe('MATCH_END');
    expect(dRes.state.players[1]!.eliminated).toBe(true);
    expect(dRes.state.winnerId).toBe('p0');

    // Also test normal HAND_END -> START_NEXT_HAND -> stock reshuffle
    let g2 = createGame({
      seed: 'reshuffle-flow',
      players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }]
    });
    g2.currentTurnIndex = 0;
    g2.phase = 'PLAY';
    g2.players[0]!.hand = [c('k1', 13, 'S'), c('k2', 13, 'H'), c('2d', 2, 'D')];
    g2 = applyAction(g2, { type: 'OPEN_HAND', playerId: 'p0', groups: [['k1', 'k2']] }).state;
    g2 = applyAction(g2, { type: 'DISCARD', playerId: 'p0', cardId: '2d' }).state;
    expect(g2.phase).toBe('HAND_END');
    g2 = applyAction(g2, { type: 'START_NEXT_HAND' }).state;
    expect(g2.handNumber).toBe(2);
    g2.stock = [];
    g2.discard = [c('9s', 9, 'S'), c('10s', 10, 'S')];
    const drStock = applyAction(g2, { type: 'DRAW_STOCK', playerId: g2.players[g2.currentTurnIndex]!.id });
    expect(drStock.ok).toBe(true);
    expect(drStock.state.events.some((e) => e.type === 'RESHUFFLE')).toBe(true);
  });

  it('blocks extra melds/attachments/joker swaps on the opening turn and allows them from the next round, while always permitting free discard with Jokers in hand', () => {
    let g = createGame({
      seed: 'open-turn-lock',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Bot', isBot: true }
      ]
    });
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.tableMelds = [
      {
        id: 'm-opp-1',
        ownerId: 'p1',
        kind: 'RUN',
        handNumber: 1,
        cards: [
          { card: c('5h', 5, 'H'), asRank: 5, asSuit: 'H' },
          { card: j('joker-1'), asRank: 6, asSuit: 'H' },
          { card: c('7h', 7, 'H'), asRank: 7, asSuit: 'H' }
        ]
      }
    ];
    g.players[0]!.hand = [
      c('k1', 13, 'S'), c('k2', 13, 'H'),
      c('9s', 9, 'S'), c('9h', 9, 'H'), c('9d', 9, 'D'),
      c('8h', 8, 'H'), c('6h', 6, 'H'), j('joker-0'), c('2d', 2, 'D')
    ];

    const opened = applyAction(g, { type: 'OPEN_HAND', playerId: 'p0', groups: [['k1', 'k2']] });
    expect(opened.ok).toBe(true);
    g = opened.state;

    // On opening turn, extra melds / attachments / joker swaps must all be rejected
    expect(applyAction(g, { type: 'PLAY_MELD', playerId: 'p0', cardIds: ['9s', '9h', '9d'] }).ok).toBe(false);
    expect(applyAction(g, { type: 'ATTACH_CARDS', playerId: 'p0', meldId: 'm-opp-1', cardIds: ['8h'] }).ok).toBe(false);
    expect(
      applyAction(g, {
        type: 'REPLACE_JOKER',
        playerId: 'p0',
        meldId: 'm-opp-1',
        jokerCardId: 'joker-1',
        replacementCardId: '6h'
      }).ok
    ).toBe(false);

    // Player can freely discard even while keeping Tris and Joker in hand
    const disc = applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: '2d' });
    expect(disc.ok).toBe(true);
    g = disc.state;

    // Opponent takes their turn
    g = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p1' }).state;
    g = applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: g.players[1]!.hand[0]!.id }).state;

    // On player's second turn, extra melds and attachments are allowed
    g = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p0' }).state;
    expect(applyAction(g, { type: 'PLAY_MELD', playerId: 'p0', cardIds: ['9s', '9h', '9d'] }).ok).toBe(true);
    g = applyAction(g, { type: 'PLAY_MELD', playerId: 'p0', cardIds: ['9s', '9h', '9d'] }).state;
    expect(applyAction(g, { type: 'ATTACH_CARDS', playerId: 'p0', meldId: 'm-opp-1', cardIds: ['8h'] }).ok).toBe(true);
  });

  it('handles PASS_BUY, DRAW_DISCARD, and rejects invalid/out-of-turn actions cleanly', () => {
    let g = createGame({
      seed: 'edge-cases',
      players: [
        { id: 'p0', name: 'A' },
        { id: 'p1', name: 'B' },
        { id: 'p2', name: 'C' }
      ],
      rules: { discardPickupBeforeOpenMustOpen: true }
    });
    expect(applyAction(g, { type: 'DRAW_STOCK', playerId: 'p0' }).ok).toBe(false);
    g = applyAction(g, { type: 'DRAW_DISCARD', playerId: 'p1' }).state;
    // Cannot discard after drawing from discard before opening when rule is enabled
    expect(applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: g.players[1]!.hand[0]!.id }).ok).toBe(false);
    // Undo restores DRAW phase
    g = applyAction(g, { type: 'RESET_TURN', playerId: 'p1' }).state;
    expect(g.phase).toBe('DRAW');

    // Under DEFAULT_RULES (discardPickupBeforeOpenMustOpen: false), picking up from discard and discarding freely succeeds
    let gFreePickup = createGame({
      seed: 'free-pickup',
      players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }]
    });
    gFreePickup = applyAction(gFreePickup, { type: 'DRAW_DISCARD', playerId: 'p1' }).state;
    expect(
      applyAction(gFreePickup, { type: 'DISCARD', playerId: 'p1', cardId: gFreePickup.players[1]!.hand[0]!.id }).ok
    ).toBe(true);

    g = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p1' }).state;
    g = applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: g.players[1]!.hand[0]!.id }).state;
    expect(g.phase).toBe('BUY_WINDOW');
    expect(applyAction(g, { type: 'PASS_BUY', playerId: 'p0' }).ok).toBe(true);
    g = applyAction(g, { type: 'PASS_BUY', playerId: 'p0' }).state;
    g = applyAction(g, { type: 'PASS_DISCARD_PRIORITY', playerId: 'p2' }).state;
    expect(g.phase).toBe('DRAW');

    // Extra coverage: DRAW_DISCARD hint, CLOSE_WITHOUT_DISCARD, HAND_CLOSE opening, Scala 40 finder
    const scala40 = normalizeRules({ straight5Scala40Points: true });
    const s40Hand = [
      c('k1', 13, 'S'), c('k2', 13, 'H'), c('k3', 13, 'D'),
      c('10h', 10, 'H'), c('jh', 11, 'H'), c('qh', 12, 'H'),
      c('a1', 14, 'C'), c('2c', 2, 'C'), c('3c', 3, 'C')
    ];
    expect(findPossibleOpenings(s40Hand, 'STRAIGHT_5', scala40).length).toBeGreaterThan(0);
    expect(
      findPossibleOpenings(
        [c('7s', 7, 'S'), c('7h', 7, 'H'), c('7d', 7, 'D'), c('2c', 2, 'C')],
        'HAND_CLOSE',
        DEFAULT_RULES
      ).length
    ).toBeGreaterThan(0);

    // Tutor DRAW_STOCK when discard is a Joker, and idle PASS_BUY when not viewer turn
    const gT = createGame({ seed: 't2', players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }] });
    const vT = getPlayerView(gT, 'p1');
    expect(suggestBestMove({ ...vT, discardTop: j('joker-2') }).kind).toBe('DRAW_STOCK');
    expect(suggestBestMove({ ...vT, viewerId: 'p0' }).kind).toBe('PASS_BUY');
    expect(suggestBestMove({ ...vT, viewerHand: [c('3d', 3, 'D'), c('9c', 9, 'C')], phase: 'BUY_WINDOW', currentTurnPlayerId: 'p1', buyWindow: { discarderId: 'p0', card: c('2s', 2, 'S'), nextTurnPlayerId: 'p1', buyRequests: [], passedBuyers: [], turnPlayerPassedPriority: false, eligibleBuyers: [] } }).kind).toBe('DRAW_STOCK');

    // CLOSE_WITHOUT_DISCARD & stalemate on 2 reshuffles
    const gC = createGame({ seed: 'close-wd', players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }] });
    gC.currentTurnIndex = 0;
    gC.phase = 'PLAY';
    gC.players[0]!.hasOpened = true;
    gC.players[0]!.hand = [];
    const cRes = applyAction(gC, { type: 'CLOSE_WITHOUT_DISCARD', playerId: 'p0' });
    expect(cRes.ok).toBe(true);
    expect(cRes.state.phase).toBe('HAND_END');

    const gS = createGame({ seed: 'stale-2r', players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }] });
    gS.stock = [];
    gS.discard = [c('4d', 4, 'D'), c('5d', 5, 'D')];
    gS.reshuffles = 2;
    const sRes = applyAction(gS, { type: 'DRAW_STOCK', playerId: gS.players[gS.currentTurnIndex]!.id });
    expect(sRes.ok).toBe(true);
    expect(sRes.state.lastHandSummary?.stalemate).toBe(true);
  });

  it('proactively detects player difficulty and explains contract errors', () => {
    const g = createGame({
      seed: 'coach-test',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Bot', isBot: true }
      ]
    });
    const baseView = getPlayerView(g, 'p0');
    expect(explainContractError(baseView)).toContain('Mano 1');

    // Hesitation alert on player turn
    const hes = detectPlayerDifficulty(
      { ...baseView, currentTurnPlayerId: 'p0', phase: 'DRAW' },
      { hesitationSec: 12, unopenedTurns: 0, invalidAttempts: 0 }
    );
    expect(hes?.reason).toBe('HESITATION');

    // Missed opening alert
    const missed = detectPlayerDifficulty(
      {
        ...baseView,
        currentTurnPlayerId: 'p0',
        phase: 'PLAY',
        viewerHasOpened: false,
        viewerHand: [c('k1', 13, 'S'), c('k2', 13, 'H'), c('4c', 4, 'C')]
      },
      { hesitationSec: 1, unopenedTurns: 0, invalidAttempts: 0, selectedCount: 1 }
    );
    expect(missed?.reason).toBe('MISSED_OPENING');

    // Invalid move recovery
    const inv = detectPlayerDifficulty(
      { ...baseView, currentTurnPlayerId: 'p0', phase: 'PLAY' },
      { hesitationSec: 0, unopenedTurns: 0, invalidAttempts: 1 }
    );
    expect(inv?.reason).toBe('INVALID_MOVE');

    // No buy alert for discarded Joker
    const buyAlert = detectPlayerDifficulty(
      {
        ...baseView,
        phase: 'BUY_WINDOW',
        currentTurnPlayerId: 'p1',
        buyWindow: {
          discarderId: 'p1',
          card: j('joker-0'),
          nextTurnPlayerId: 'p1',
          buyRequests: [],
          passedBuyers: [],
          turnPlayerPassedPriority: false,
          eligibleBuyers: ['p0']
        }
      },
      { hesitationSec: 0, unopenedTurns: 0, invalidAttempts: 0 }
    );
    expect(buyAlert).toBeNull();

    // Danger high points alert
    const danger = detectPlayerDifficulty(
      {
        ...baseView,
        currentTurnPlayerId: 'p0',
        phase: 'PLAY',
        viewerHasOpened: false,
        viewerHand: [j('joker-0'), j('joker-1'), j('joker-2'), c('a1', 14, 'S')],
        players: [
          { ...baseView.players[0]!, handCount: 4 },
          { ...baseView.players[1]!, handCount: 4, hasOpened: true }
        ]
      },
      { hesitationSec: 0, unopenedTurns: 2, invalidAttempts: 0 }
    );
    expect(danger?.reason).toBe('DANGER_HIGH_POINTS');
    expect(danger?.urgency).toBe('critical');

    // Pre-turn coach tip ready vs searching vs opened
    const readyTip = buildPreTurnCoachTip({
      ...baseView,
      viewerHasOpened: false,
      viewerHand: [c('q1', 12, 'S'), c('q2', 12, 'D'), c('3c', 3, 'C')]
    });
    expect(readyTip.readyToOpen).toBe(true);
    expect(readyTip.cardIds).toHaveLength(2);

    const searchTip = buildPreTurnCoachTip({
      ...baseView,
      viewerHasOpened: false,
      viewerHand: [c('k1', 13, 'H'), c('4c', 4, 'C')]
    });
    expect(searchTip.readyToOpen).toBe(false);
    expect(searchTip.statusIt.length).toBeGreaterThan(10);

    const openedTip = buildPreTurnCoachTip({
      ...baseView,
      viewerHasOpened: true,
      viewerHand: [c('5c', 5, 'C'), c('6c', 6, 'C'), c('7c', 7, 'C'), c('2d', 2, 'D')]
    });
    expect(openedTip.statusIt).toContain('combinazione');
  });
});

describe('Single Match (Partita Singola v1.3)', () => {
  it('draws deterministically from seed and covers all 8 contracts', () => {
    expect(drawSingleMatchContract('abc-123')).toBe(drawSingleMatchContract('abc-123'));
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      seen.add(drawSingleMatchContract(`seed-${i}`));
    }
    expect(seen.size).toBe(8);
  });

  it('supports all 8 contracts, keeps COMPRO enabled on contracts 1-7 and disabled on HAND_CLOSE, and ends on hand 1', () => {
    for (const contract of CANONICAL_8_CONTRACTS) {
      const rules = createSingleMatchRules(contract);
      expect(rules.isSingleMatch).toBe(true);
      expect(rules.totalHands).toBe(1);
      expect(rules.handContracts).toEqual([contract]);

      let g = createGame({
        seed: `single-${contract}`,
        players: [
          { id: 'p0', name: 'Ale' },
          { id: 'p1', name: 'Marco', isBot: true },
          { id: 'p2', name: 'Giulia', isBot: true }
        ],
        rules
      });
      expect(getCurrentContract(g)).toBe(contract);

      // Only a legal natural discard can trigger COMPRO.
      g = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p1' }).state;
      const natural = g.players[1]!.hand.find((card) =>
        !card.isJoker && card.rank !== null && card.rank < 11 && card.rank !== 5 && card.rank !== 10
      )!;
      const discard = applyAction(g, { type: 'DISCARD', playerId: 'p1', cardId: natural.id });
      expect(discard.ok).toBe(true);
      g = discard.state;
      if (contract === 'HAND_CLOSE') {
        expect(g.phase).toBe('DRAW');
        expect(g.buyWindow).toBeNull();
      } else {
        expect(g.phase).toBe('BUY_WINDOW');
        expect(g.buyWindow?.eligibleBuyers.length).toBeGreaterThan(0);
      }

      // Arrange quick winning hand for p0 matching contract
      const gWin = createGame({
        seed: `win-${contract}`,
        players: [
          { id: 'p0', name: 'Ale' },
          { id: 'p1', name: 'Marco', isBot: true }
        ],
        rules
      });
      gWin.currentTurnIndex = 0;
      gWin.phase = 'PLAY';
      gWin.players[1]!.hand = [c('10c', 10, 'C')];
      gWin.players[1]!.hasOpened = false;

      const sampleGroups: Record<string, PlayingCard[][]> = {
        PAIR: [[c('k1', 13, 'S'), c('k2', 13, 'H')]],
        TWO_PAIR: [[c('q1', 12, 'S'), c('q2', 12, 'D')], [c('5a', 5, 'H'), c('5b', 5, 'C')]],
        THREE_OF_A_KIND: [[c('7a', 7, 'S'), c('7b', 7, 'H'), c('7c', 7, 'D')]],
        FULL_HOUSE: [[c('9a', 9, 'S'), c('9b', 9, 'H'), c('9c', 9, 'D')], [c('4a', 4, 'S'), c('4b', 4, 'C')]],
        STRAIGHT_5: [
          [c('ks', 13, 'S'), c('kh', 13, 'H'), c('kd', 13, 'D')],
          [c('4c', 4, 'C'), c('5c', 5, 'C'), c('6c', 6, 'C')]
        ],
        FOUR_OF_A_KIND: [[c('a1', 14, 'S'), c('a2', 14, 'H'), c('a3', 14, 'D'), c('a4', 14, 'C')]],
        STRAIGHT_FLUSH_5: [[c('5h', 5, 'H'), c('6h', 6, 'H'), c('7h', 7, 'H'), c('8h', 8, 'H'), c('9h', 9, 'H')]],
        HAND_CLOSE: [[c('8s', 8, 'S'), c('8h', 8, 'H'), c('8d', 8, 'D')]]
      };
      const groups = sampleGroups[contract]!;
      gWin.players[0]!.hand = groups.flat();

      const view = getPlayerView(gWin, 'p0');
      expect(view.contract).toBe(contract);
      expect(suggestBestMove(view).kind).toBe('OPEN');

      const opened = applyAction(gWin, {
        type: 'OPEN_HAND',
        playerId: 'p0',
        groups: groups.map((gr) => gr.map((x) => x.id))
      });
      expect(opened.ok).toBe(true);
      expect(opened.state.phase).toBe('MATCH_END');
      expect(opened.state.winnerId).toBe('p0');
      const p0Entry = opened.state.lastHandSummary!.entries.find((e) => e.playerId === 'p0')!;
      const p1Entry = opened.state.lastHandSummary!.entries.find((e) => e.playerId === 'p1')!;
      expect(p0Entry.deltaPoints).toBe(-10);
      expect(p1Entry.deltaPoints).toBe(contract === 'HAND_CLOSE' ? 20 : 120);
    }
  });
});

describe('Completed natural Poker auto-sweep (v1.3.1)', () => {
  it('sweeps a 4-card natural Poker on OPEN_HAND, PLAY_MELD, ATTACH_CARDS, and restores on RESET_TURN', () => {
    const g = createGame({
      seed: 'poker-sweep-attach',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true }
      ]
    });
    const baseTotal = countTotalCards(g);
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.players[0]!.hasOpened = true;
    g.players[0]!.openedThisTurn = false;
    const tris = validateTableMeld([c('9s', 9, 'S'), c('9h', 9, 'H'), c('9d', 9, 'D')], DEFAULT_RULES)!;
    const nineC = c('9c', 9, 'C');
    // Move cards cleanly by replacing p0's hand + putting tris on table so count matches custom setup
    g.tableMelds = [{ id: 'm-tris', ownerId: 'p1', kind: tris.kind, cards: tris.cards, handNumber: 1 }];
    g.clearedMelds = [];
    g.players[0]!.hand = [nineC, c('2s', 2, 'S'), c('3s', 3, 'S')];
    const customTotal = countTotalCards(g);
    expect(baseTotal).toBe(108);

    // Save turn snapshot for undo verification
    g.turnSnapshot = {
      hand: g.players[0]!.hand.slice(),
      hasOpened: true,
      openedThisTurn: false,
      tableMelds: g.tableMelds.map((m) => ({ ...m, cards: m.cards.map((s) => ({ ...s, card: { ...s.card } })) })),
      clearedMelds: [],
      discard: g.discard.slice(),
      drewFromDiscard: false,
      pendingJokers: []
    };

    const attached = applyAction(g, {
      type: 'ATTACH_CARDS',
      playerId: 'p0',
      meldId: 'm-tris',
      cardIds: ['9c']
    });
    expect(attached.ok).toBe(true);
    expect(attached.state.tableMelds).toHaveLength(0);
    expect(attached.state.clearedMelds).toHaveLength(1);
    expect(attached.state.events.some((e) => e.type === 'POKER_CLEARED')).toBe(true);
    expect(countTotalCards(attached.state)).toBe(customTotal);

    const pv = getPlayerView(attached.state, 'p0');
    expect(pv.clearedPokersCount).toBe(1);
    expect(pv.clearedMelds).toHaveLength(1);

    // RESET_TURN restores the Tris back onto tableMelds
    const undone = applyAction(attached.state, { type: 'RESET_TURN', playerId: 'p0' });
    expect(undone.ok).toBe(true);
    expect(undone.state.tableMelds).toHaveLength(1);
    expect(undone.state.clearedMelds).toHaveLength(0);
    expect(countTotalCards(undone.state)).toBe(customTotal);
  });

  it('sweeps natural Poker on PLAY_MELD and OPEN_HAND (FOUR_OF_A_KIND)', () => {
    const gOpen = createGame({
      seed: 'poker-sweep-open',
      rules: createSingleMatchRules('FOUR_OF_A_KIND'),
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true }
      ]
    });
    gOpen.currentTurnIndex = 0;
    gOpen.phase = 'PLAY';
    gOpen.players[0]!.hand = [c('ks', 13, 'S'), c('kh', 13, 'H'), c('kd', 13, 'D'), c('kc', 13, 'C'), c('2d', 2, 'D')];
    const openRes = applyAction(gOpen, {
      type: 'OPEN_HAND',
      playerId: 'p0',
      groups: [['ks', 'kh', 'kd', 'kc']]
    });
    expect(openRes.ok).toBe(true);
    expect(openRes.state.tableMelds).toHaveLength(0);
    expect(openRes.state.clearedMelds).toHaveLength(1);

    const gMeld = createGame({
      seed: 'poker-sweep-meld',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true }
      ]
    });
    gMeld.currentTurnIndex = 0;
    gMeld.phase = 'PLAY';
    gMeld.players[0]!.hasOpened = true;
    gMeld.players[0]!.hand = [c('qs', 12, 'S'), c('qh', 12, 'H'), c('qd', 12, 'D'), c('qc', 12, 'C'), c('2d', 2, 'D')];
    const meldRes = applyAction(gMeld, {
      type: 'PLAY_MELD',
      playerId: 'p0',
      cardIds: ['qs', 'qh', 'qd', 'qc']
    });
    expect(meldRes.ok).toBe(true);
    expect(meldRes.state.tableMelds).toHaveLength(0);
    expect(meldRes.state.clearedMelds).toHaveLength(1);
  });

  it('keeps a 4-card Poker containing a Joker until REPLACE_JOKER turns it all-natural, then sweeps', () => {
    const g = createGame({
      seed: 'poker-joker-swap',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true }
      ]
    });
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.players[0]!.hasOpened = true;
    const joker = j('joker-9');
    const club9 = c('9c', 9, 'C');
    g.players[0]!.hand = [c('9s', 9, 'S'), c('9h', 9, 'H'), c('9d', 9, 'D'), joker, club9, c('4h', 4, 'H')];

    const played = applyAction(g, {
      type: 'PLAY_MELD',
      playerId: 'p0',
      cardIds: ['9s', '9h', '9d', 'joker-9']
    });
    expect(played.ok).toBe(true);
    // Must STAY on table because Joker can still be swapped!
    expect(played.state.tableMelds).toHaveLength(1);
    expect(played.state.clearedMelds).toHaveLength(0);

    const meldId = played.state.tableMelds[0]!.id;
    const swapped = applyAction(played.state, {
      type: 'REPLACE_JOKER',
      playerId: 'p0',
      meldId,
      jokerCardId: 'joker-9',
      replacementCardId: '9c'
    });
    expect(swapped.ok).toBe(true);
    // Now all 4 cards are natural -> immediately swept!
    expect(swapped.state.tableMelds).toHaveLength(0);
    expect(swapped.state.clearedMelds).toHaveLength(1);
    expect(swapped.state.players[0]!.hand.some((card) => card.id === 'joker-9')).toBe(true);
  });
});

describe('Event log card/meld metadata & findPlayableHandMeldCardIds', () => {
  const lastEvent = (events: ReturnType<typeof createGame>['events'], type: string) =>
    [...events].reverse().find((e) => e.type === type);

  it('emits cards and meldId/meldIds on OPEN_HAND, PLAY_MELD, ATTACH_CARDS, REPLACE_JOKER and keeps DRAW_STOCK private', () => {
    const g = createGame({
      seed: 'event-metadata',
      rules: normalizeRules({
        ...createSingleMatchRules('TWO_PAIR'),
        noExtraMeldsOnOpenTurn: false
      }),
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true }
      ]
    });

    // DRAW_STOCK must remain strictly private (no card or cards)
    g.currentTurnIndex = 0;
    g.phase = 'DRAW';
    const drawn = applyAction(g, { type: 'DRAW_STOCK', playerId: 'p0' });
    expect(drawn.ok).toBe(true);
    const drawEvent = lastEvent(drawn.state.events, 'DRAW_STOCK');
    expect(drawEvent).toBeDefined();
    expect(drawEvent?.card).toBeUndefined();
    expect(drawEvent?.cards).toBeUndefined();

    // OPEN_HAND with two pairs emits cards, meldId, and meldIds
    const openState = drawn.state;
    openState.players[0]!.hand = [
      c('as', 14, 'S'),
      c('ah', 14, 'H'),
      c('5d', 5, 'D'),
      c('5c', 5, 'C'),
      c('7s', 7, 'S'),
      c('7h', 7, 'H'),
      c('7d', 7, 'D'),
      c('7c', 7, 'C'),
      c('9s', 9, 'S'),
      c('9h', 9, 'H'),
      j('joker-1'),
      c('2d', 2, 'D')
    ];

    const opened = applyAction(openState, {
      type: 'OPEN_HAND',
      playerId: 'p0',
      groups: [
        ['as', 'ah'],
        ['5d', '5c']
      ]
    });
    expect(opened.ok).toBe(true);
    const openEvent = lastEvent(opened.state.events, 'OPEN');
    expect(openEvent?.meldIds).toHaveLength(2);
    expect(openEvent?.meldId).toBe(openEvent?.meldIds?.[0]);
    expect(openEvent?.cards?.map((card) => card.id)).toEqual(['as', 'ah', '5d', '5c']);

    // PLAY_MELD emits cards and meldId
    const melded = applyAction(opened.state, {
      type: 'PLAY_MELD',
      playerId: 'p0',
      cardIds: ['9s', '9h', 'joker-1']
    });
    expect(melded.ok).toBe(true);
    const meldEvent = lastEvent(melded.state.events, 'MELD');
    expect(meldEvent?.meldId).toBe(melded.state.tableMelds[2]!.id);
    expect(meldEvent?.cards?.map((card) => card.id)).toEqual(['9s', '9h', 'joker-1']);

    // ATTACH_CARDS emits card, cards, and meldId
    const targetPairId = opened.state.tableMelds[0]!.id;
    melded.state.players[0]!.hand.push(c('ad', 14, 'D'), c('ac', 14, 'C'));
    const attached = applyAction(melded.state, {
      type: 'ATTACH_CARDS',
      playerId: 'p0',
      meldId: targetPairId,
      cardIds: ['ad']
    });
    expect(attached.ok).toBe(true);
    const attachEvent = lastEvent(attached.state.events, 'ATTACH');
    expect(attachEvent?.meldId).toBe(targetPairId);
    expect(attachEvent?.card?.id).toBe('ad');
    expect(attachEvent?.cards?.map((card) => card.id)).toEqual(['ad']);

    // REPLACE_JOKER emits card (replacement), cards ([replacement, joker]), and meldId
    const jokerMeldId = melded.state.tableMelds[2]!.id;
    attached.state.players[0]!.hand.push(c('9d', 9, 'D'));
    const swapped = applyAction(attached.state, {
      type: 'REPLACE_JOKER',
      playerId: 'p0',
      meldId: jokerMeldId,
      jokerCardId: 'joker-1',
      replacementCardId: '9d'
    });
    expect(swapped.ok).toBe(true);
    const swapEvent = lastEvent(swapped.state.events, 'JOKER_SWAP');
    expect(swapEvent?.meldId).toBe(jokerMeldId);
    expect(swapEvent?.card?.id).toBe('9d');
    expect(swapEvent?.cards?.map((card) => card.id)).toEqual(['9d', 'joker-1']);
  });

  it('findPlayableHandMeldCardIds highlights openings, respects natural rules and open-turn lock, and highlights multiple disjoint melds after opening', () => {
    // Before opening: PAIR returns matching natural pair, excludes deadwood
    const pairHand = [c('ks', 13, 'S'), c('kh', 13, 'H'), c('4c', 4, 'C')];
    expect(
      findPlayableHandMeldCardIds(pairHand, 'PAIR', false, false, DEFAULT_RULES).sort()
    ).toEqual(['kh', 'ks']);

    // Before opening: FULL_HOUSE returns matching 5 cards
    const fullHand = [
      c('qs', 12, 'S'),
      c('qh', 12, 'H'),
      c('qd', 12, 'D'),
      c('6s', 6, 'S'),
      c('6c', 6, 'C'),
      c('2d', 2, 'D')
    ];
    expect(
      findPlayableHandMeldCardIds(fullHand, 'FULL_HOUSE', false, false, DEFAULT_RULES).sort()
    ).toEqual(['6c', '6s', 'qd', 'qh', 'qs']);

    // Before opening: Joker-only opening returns [] under natural opening rules
    const jokerOnlyOpening = [c('as', 14, 'S'), j('joker-a'), c('3c', 3, 'C')];
    expect(
      findPlayableHandMeldCardIds(jokerOnlyOpening, 'PAIR', false, false, DEFAULT_RULES)
    ).toEqual([]);

    // Before opening: STRAIGHT_5 (Scala 40) highlights melds >= 40 pts, rejects < 40 pts and Jokers
    const scala40Ready = [
      c('ks', 13, 'S'),
      c('kh', 13, 'H'),
      c('kd', 13, 'D'),
      c('4c', 4, 'C'),
      c('5c', 5, 'C'),
      c('6c', 6, 'C'),
      c('2d', 2, 'D')
    ];
    expect(
      findPlayableHandMeldCardIds(scala40Ready, 'STRAIGHT_5', false, false, DEFAULT_RULES).sort()
    ).toEqual(['4c', '5c', '6c', 'kd', 'kh', 'ks']);

    const scala40Under40 = [c('ks', 13, 'S'), c('kh', 13, 'H'), c('kd', 13, 'D'), c('2d', 2, 'D')];
    expect(
      findPlayableHandMeldCardIds(scala40Under40, 'STRAIGHT_5', false, false, DEFAULT_RULES)
    ).toEqual([]);

    const scala40WithJoker = [
      c('ks', 13, 'S'),
      c('kh', 13, 'H'),
      j('joker-s40'),
      c('4c', 4, 'C'),
      c('5c', 5, 'C'),
      c('6c', 6, 'C')
    ];
    expect(
      findPlayableHandMeldCardIds(scala40WithJoker, 'STRAIGHT_5', false, false, DEFAULT_RULES)
    ).toEqual([]);

    // Opening-turn lock: hasOpened=true, openedThisTurn=true, noExtraMeldsOnOpenTurn=true -> []
    const multiMeldHand = [
      c('ks', 13, 'S'),
      c('kh', 13, 'H'),
      c('kd', 13, 'D'),
      c('4h', 4, 'H'),
      c('5h', 5, 'H'),
      c('6h', 6, 'H'),
      c('9c', 9, 'C')
    ];
    expect(
      findPlayableHandMeldCardIds(
        multiMeldHand,
        'PAIR',
        true,
        true,
        normalizeRules({ noExtraMeldsOnOpenTurn: true })
      )
    ).toEqual([]);

    // After opening (openedThisTurn=false): highlights ALL cards of disjoint Tris + Scala (6 IDs), excluding loose deadwood
    expect(
      findPlayableHandMeldCardIds(multiMeldHand, 'PAIR', true, false, DEFAULT_RULES).sort()
    ).toEqual(['4h', '5h', '6h', 'kd', 'kh', 'ks']);
  });
});

describe('Exact HAND_CLOSE solver & Italian discard restrictions', () => {
  it('solves 14-card HAND_CLOSE with jokers in tris/runs and by splitting a 4-card run', () => {
    // 14 cards: poker (4) + joker tris (3) + joker run (3) + natural run (3) + 1 discard (1)
    const handWithJokers: PlayingCard[] = [
      c('9s', 9, 'S'),
      c('9h', 9, 'H'),
      c('9d', 9, 'D'),
      c('9c', 9, 'C'),
      c('ks', 13, 'S'),
      c('kh', 13, 'H'),
      j('joker-0'),
      c('4h', 4, 'H'),
      j('joker-1'),
      c('6h', 6, 'H'),
      c('10c', 10, 'C'),
      c('jc', 11, 'C'),
      c('qc', 12, 'C'),
      c('2d', 2, 'D')
    ];
    const partJ = findHandClosePartition(handWithJokers, DEFAULT_RULES);
    expect(partJ).not.toBeNull();
    expect(validateOpeningGroups('HAND_CLOSE', partJ!, DEFAULT_RULES)).not.toBeNull();
    const meldedIdsJ = new Set(partJ!.flat().map((x) => x.id));
    expect(meldedIdsJ.size).toBe(13);
    expect(meldedIdsJ.has('2d')).toBe(false);
    expect(findPossibleOpenings(handWithJokers, 'HAND_CLOSE', DEFAULT_RULES)).toHaveLength(1);

    // 14 cards where 4h-5h-6h-7h MUST split so 7h joins 7s+7d as a tris, leaving 2d as 1 discard
    const splitHand: PlayingCard[] = [
      c('4h', 4, 'H'),
      c('5h', 5, 'H'),
      c('6h', 6, 'H'),
      c('7h', 7, 'H'),
      c('7s', 7, 'S'),
      c('7d', 7, 'D'),
      c('jc', 11, 'C'),
      c('qc', 12, 'C'),
      c('kc', 13, 'C'),
      c('ac', 14, 'C'),
      c('9s', 9, 'S'),
      c('9h', 9, 'H'),
      c('9d', 9, 'D'),
      c('2d', 2, 'D')
    ];
    const partSplit = findHandClosePartition(splitHand, DEFAULT_RULES);
    expect(partSplit).not.toBeNull();
    expect(validateOpeningGroups('HAND_CLOSE', partSplit!, DEFAULT_RULES)).not.toBeNull();
    const meldedIdsSplit = new Set(partSplit!.flat().map((x) => x.id));
    expect(meldedIdsSplit.size).toBe(13);
    expect(meldedIdsSplit.has('2d')).toBe(false);

    // Verify OPEN_HAND accepts joker-containing HAND_CLOSE melds in game state
    const gClose = createGame({
      seed: 'hand-close-joker-game',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Bot', isBot: true }
      ],
      rules: createSingleMatchRules('HAND_CLOSE')
    });
    gClose.currentTurnIndex = 0;
    gClose.phase = 'PLAY';
    gClose.players[0]!.hand = handWithJokers.slice();
    const opened = applyAction(gClose, {
      type: 'OPEN_HAND',
      playerId: 'p0',
      groups: partJ!.map((gr) => gr.map((x) => x.id))
    });
    expect(opened.ok).toBe(true);
    const closed = applyAction(opened.state, {
      type: 'DISCARD',
      playerId: 'p0',
      cardId: '2d'
    });
    expect(closed.ok).toBe(true);
    expect(closed.state.phase).toBe('MATCH_END');
  });

  it('rejects discarding attachable natural cards (opened and unopened) except on closing card or deadlock fallback', () => {
    const g = createGame({
      seed: 'attach-discard-guard',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Bot', isBot: true }
      ],
      rules: createSingleMatchRules('THREE_OF_A_KIND')
    });
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.tableMelds = [
      {
        id: 'm-1',
        ownerId: 'p1',
        kind: 'RUN',
        handNumber: 1,
        cards: [
          { card: c('5h', 5, 'H'), asRank: 5, asSuit: 'H' },
          { card: c('6h', 6, 'H'), asRank: 6, asSuit: 'H' },
          { card: c('7h', 7, 'H'), asRank: 7, asSuit: 'H' }
        ]
      }
    ];

    // Unopened player cannot discard attachable 4h when holding unrestricted 9c
    g.players[0]!.hasOpened = false;
    g.players[0]!.hand = [c('4h', 4, 'H'), c('9c', 9, 'C')];
    const checkUnopened = checkDiscardAllowed(
      { contract: 'THREE_OF_A_KIND', tableMelds: g.tableMelds, players: g.players, rules: g.rules },
      g.players[0]!,
      '4h'
    );
    expect(checkUnopened.allowed).toBe(false);
    expect(checkUnopened.reason).toBe('ATTACHABLE_CARD');
    expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: '4h' }).ok).toBe(false);

    // Opened player cannot discard attachable 4h when holding unrestricted 9c
    g.players[0]!.hasOpened = true;
    g.players[0]!.openedThisTurn = false;
    const checkOpened = checkDiscardAllowed(
      { contract: 'THREE_OF_A_KIND', tableMelds: g.tableMelds, players: g.players, rules: g.rules },
      g.players[0]!,
      '4h'
    );
    expect(checkOpened.allowed).toBe(false);
    expect(checkOpened.reason).toBe('ATTACHABLE_CARD');
    expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: '4h' }).ok).toBe(false);

    // Deadlock fallback: when ALL cards in hand are restricted, discarding is allowed
    g.players[0]!.hasOpened = false;
    g.players[0]!.hand = [c('4h', 4, 'H'), c('8h', 8, 'H')];
    const checkDeadlock = checkDiscardAllowed(
      { contract: 'THREE_OF_A_KIND', tableMelds: g.tableMelds, players: g.players, rules: g.rules },
      g.players[0]!,
      '4h'
    );
    expect(checkDeadlock.allowed).toBe(true);
    expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: '4h' }).ok).toBe(true);

    // Final closing discard (hand.length === 1) is always allowed even if attachable
    const gLast = createGame({
      seed: 'attach-closing-card',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Bot', isBot: true }
      ],
      rules: createSingleMatchRules('THREE_OF_A_KIND')
    });
    gLast.currentTurnIndex = 0;
    gLast.phase = 'PLAY';
    gLast.tableMelds = g.tableMelds;
    gLast.players[0]!.hasOpened = true;
    gLast.players[0]!.hand = [c('4h', 4, 'H')];
    expect(applyAction(gLast, { type: 'DISCARD', playerId: 'p0', cardId: '4h' }).ok).toBe(true);
  });

  it('guards J/Q/K/A discards in PAIR and TWO_PAIR until all active players have opened', () => {
    for (const contract of ['PAIR', 'TWO_PAIR'] as const) {
      const g = createGame({
        seed: `honor-guard-${contract}`,
        players: [
          { id: 'p0', name: 'Ale' },
          { id: 'p1', name: 'Marco', isBot: true }
        ],
        rules: createSingleMatchRules(contract)
      });
      g.currentTurnIndex = 0;
      g.phase = 'PLAY';
      g.players[0]!.hasOpened = true;
      g.players[1]!.hasOpened = false;
      g.players[0]!.hand = [
        c('js', 11, 'S'),
        c('qh', 12, 'H'),
        c('kd', 13, 'D'),
        c('ac', 14, 'C'),
        c('3c', 3, 'C')
      ];

      expect(fallbackDiscard(g)).toEqual({ type: 'DISCARD', playerId: 'p0', cardId: '3c' });
      for (const honorId of ['js', 'qh', 'kd', 'ac']) {
        const res = checkDiscardAllowed(
          { contract, tableMelds: g.tableMelds, players: g.players, rules: g.rules },
          g.players[0]!,
          honorId
        );
        expect(res.allowed).toBe(false);
        expect(res.reason).toBe('OPENING_HONOR_GUARD');
        expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: honorId }).ok).toBe(false);
      }

      // Once all active players have opened, honor discards are allowed
      g.players[1]!.hasOpened = true;
      expect(
        checkDiscardAllowed(
          { contract, tableMelds: g.tableMelds, players: g.players, rules: g.rules },
          g.players[0]!,
          'ac'
        ).allowed
      ).toBe(true);
      expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: 'ac' }).ok).toBe(true);
    }
  });

  it('guards 5 and 10 discards in STRAIGHT_FLUSH_5 until all active players have opened', () => {
    const g = createGame({
      seed: 'sf-pivot-guard',
      players: [
        { id: 'p0', name: 'Ale' },
        { id: 'p1', name: 'Marco', isBot: true }
      ],
      rules: createSingleMatchRules('STRAIGHT_FLUSH_5')
    });
    g.currentTurnIndex = 0;
    g.phase = 'PLAY';
    g.players[0]!.hasOpened = true;
    g.players[1]!.hasOpened = false;
    g.players[0]!.hand = [c('5s', 5, 'S'), c('10h', 10, 'H'), c('3c', 3, 'C')];

    for (const pivotId of ['5s', '10h']) {
      const res = checkDiscardAllowed(
        { contract: 'STRAIGHT_FLUSH_5', tableMelds: g.tableMelds, players: g.players, rules: g.rules },
        g.players[0]!,
        pivotId
      );
      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('STRAIGHT_FLUSH_PIVOT_GUARD');
      expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: pivotId }).ok).toBe(false);
    }

    g.players[1]!.hasOpened = true;
    expect(
      checkDiscardAllowed(
        { contract: 'STRAIGHT_FLUSH_5', tableMelds: g.tableMelds, players: g.players, rules: g.rules },
        g.players[0]!,
        '5s'
      ).allowed
    ).toBe(true);
    expect(applyAction(g, { type: 'DISCARD', playerId: 'p0', cardId: '5s' }).ok).toBe(true);
  });
});
