import type { PlayingCard, Rank, RulesConfig, Suit } from '@ramino/shared';

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const HONOR_RANKS: ReadonlySet<number> = new Set([11, 12, 13, 14]);

export const SUIT_SYMBOLS: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣'
};

export const RANK_LABELS: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A'
};

/**
 * Generates the standard 108-card Ramino Pokerato shoe:
 * 2 decks x 52 French cards + 4 Jokers.
 */
export function createDeck(): PlayingCard[] {
  const cards: PlayingCard[] = [];
  for (const deck of [0, 1] as const) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({
          id: `d${deck}-${suit}-${rank}`,
          deck,
          suit,
          rank,
          isJoker: false
        });
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    cards.push({
      id: `joker-${i}`,
      deck: (i < 2 ? 0 : 1) as 0 | 1,
      suit: null,
      rank: null,
      isJoker: true
    });
  }
  return cards;
}

export function cardPoints(card: PlayingCard, rules: RulesConfig, aceLow = false): number {
  if (card.isJoker) return rules.jokerPoints;
  if (card.rank === null) return 0;
  if (card.rank === 14) return aceLow ? rules.aceLowPoints : rules.aceHighPoints;
  if (card.rank >= 11) return 10;
  return card.rank;
}

export function handPoints(cards: readonly PlayingCard[], rules: RulesConfig): number {
  let total = 0;
  for (const c of cards) total += cardPoints(c, rules, false);
  return total;
}

export function formatCard(card: PlayingCard): string {
  if (card.isJoker) return '★';
  if (card.rank === null || card.suit === null) return '?';
  return `${RANK_LABELS[card.rank]}${SUIT_SYMBOLS[card.suit]}`;
}

export function isHonor(card: PlayingCard): boolean {
  return card.isJoker || (card.rank !== null && HONOR_RANKS.has(card.rank));
}

export function sortCardsByRank(cards: readonly PlayingCard[]): PlayingCard[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, D: 2, C: 3 };
  return cards.slice().sort((a, b) => {
    if (a.isJoker && b.isJoker) return a.id.localeCompare(b.id);
    if (a.isJoker) return 1;
    if (b.isJoker) return -1;
    const rd = (a.rank ?? 0) - (b.rank ?? 0);
    if (rd !== 0) return rd;
    const sd = (a.suit ? suitOrder[a.suit] : 9) - (b.suit ? suitOrder[b.suit] : 9);
    if (sd !== 0) return sd;
    return a.id.localeCompare(b.id);
  });
}

export function sortCardsBySuit(cards: readonly PlayingCard[]): PlayingCard[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, D: 2, C: 3 };
  return cards.slice().sort((a, b) => {
    if (a.isJoker && b.isJoker) return a.id.localeCompare(b.id);
    if (a.isJoker) return 1;
    if (b.isJoker) return -1;
    const sd = (a.suit ? suitOrder[a.suit] : 9) - (b.suit ? suitOrder[b.suit] : 9);
    if (sd !== 0) return sd;
    const rd = (a.rank ?? 0) - (b.rank ?? 0);
    if (rd !== 0) return rd;
    return a.id.localeCompare(b.id);
  });
}
