import type {
  MeldCardSlot,
  MeldKind,
  OpeningContract,
  PlayingCard,
  RulesConfig,
  Suit,
  TableMeld
} from '@ramino/shared';
import { cardPoints, HONOR_RANKS, SUITS } from './cards.js';

export interface ValidatedMeld {
  kind: MeldKind;
  cards: MeldCardSlot[];
  mixedSuits?: boolean;
}

export function validatePair(
  cards: readonly PlayingCard[],
  rules: RulesConfig,
  requireHonor: boolean,
  allowJoker: boolean
): ValidatedMeld | null {
  if (cards.length !== 2) return null;
  const jokers = cards.filter((c) => c.isJoker);
  const naturals = cards.filter((c) => !c.isJoker);
  if (!allowJoker && jokers.length > 0) return null;
  if (jokers.length > rules.maxJokersPerMeld || naturals.length === 0) return null;

  const targetRank = naturals[0]!.rank;
  if (targetRank === null) return null;
  if (!naturals.every((c) => c.rank === targetRank)) return null;
  if (requireHonor && !HONOR_RANKS.has(targetRank)) return null;

  if (rules.pairsRequireDistinctSuits && naturals.length === 2) {
    if (naturals[0]!.suit === naturals[1]!.suit) return null;
  }

  const usedSuits = new Set<Suit>();
  for (const c of naturals) {
    if (c.suit) usedSuits.add(c.suit);
  }
  const missingSuits = SUITS.filter((s) => !usedSuits.has(s));

  const slots: MeldCardSlot[] = [
    ...naturals.map((card) => ({ card, asRank: targetRank, asSuit: card.suit })),
    ...jokers.map((card, i) => ({
      card,
      asRank: targetRank,
      asSuit: missingSuits[i] ?? missingSuits[0] ?? 'S'
    }))
  ];
  return { kind: 'PAIR', cards: slots };
}

export function validateSet(
  cards: readonly PlayingCard[],
  rules: RulesConfig,
  exactLength?: 3 | 4,
  allowJoker = true
): ValidatedMeld | null {
  const len = cards.length;
  if (exactLength ? len !== exactLength : len < 3 || len > 4) return null;

  const jokers = cards.filter((c) => c.isJoker);
  const naturals = cards.filter((c) => !c.isJoker);
  if (!allowJoker && jokers.length > 0) return null;
  if (jokers.length > rules.maxJokersPerMeld || naturals.length === 0) return null;

  const targetRank = naturals[0]!.rank;
  if (targetRank === null) return null;
  if (!naturals.every((c) => c.rank === targetRank)) return null;

  const usedSuits = new Set<Suit>();
  for (const c of naturals) {
    if (!c.suit) return null;
    if (rules.setsRequireDistinctSuits && usedSuits.has(c.suit)) return null;
    usedSuits.add(c.suit);
  }

  const missingSuits = SUITS.filter((s) => !usedSuits.has(s));
  const slots: MeldCardSlot[] = [
    ...naturals.map((card) => ({ card, asRank: targetRank, asSuit: card.suit })),
    ...jokers.map((card, i) => ({
      card,
      asRank: targetRank,
      asSuit: missingSuits[i] ?? null
    }))
  ];
  return { kind: 'SET', cards: slots };
}

/**
 * Validates a consecutive run (either suited RUN or mixed-suit POKER_STRAIGHT).
 * Ace may act as 1 (A-2-3...) or 14 (...Q-K-A), never wrapping K-A-2.
 */
export function validateSequence(
  cards: readonly PlayingCard[],
  rules: RulesConfig,
  options: {
    minLength: number;
    maxLength?: number;
    requireSameSuit: boolean;
    allowJoker: boolean;
    kind: 'RUN' | 'POKER_STRAIGHT';
  }
): ValidatedMeld | null {
  const len = cards.length;
  if (len < options.minLength) return null;
  if (options.maxLength !== undefined && len > options.maxLength) return null;

  const jokers = cards.filter((c) => c.isJoker);
  const naturals = cards.filter((c) => !c.isJoker);
  if (!options.allowJoker && jokers.length > 0) return null;
  if (jokers.length > rules.maxJokersPerMeld) return null;
  if (naturals.length === 0) return null;

  let suit: Suit | null = null;
  if (options.requireSameSuit) {
    suit = naturals[0]!.suit;
    if (!suit || !naturals.every((c) => c.suit === suit)) return null;
  }

  // Try Ace as high (14) first, then Ace as low (1) if any Ace is present.
  const hasAce = naturals.some((c) => c.rank === 14);
  const modes: Array<'high' | 'low'> = hasAce ? ['high', 'low'] : ['high'];

  for (const mode of modes) {
    const mapped = naturals.map((card) => ({
      card,
      val: card.rank === 14 && mode === 'low' ? 1 : (card.rank ?? 0)
    }));
    const uniqueVals = new Set(mapped.map((m) => m.val));
    // No duplicate ranks in a sequence
    if (uniqueVals.size !== mapped.length) continue;

    mapped.sort((a, b) => a.val - b.val);
    const minVal = mapped[0]!.val;
    const maxVal = mapped[mapped.length - 1]!.val;
    const span = maxVal - minVal + 1;
    if (span > len) continue;

    // Must fit within 1..14
    const extraJokers = len - span;
    if (extraJokers < 0) continue;

    // Choose start rank within [max(1, maxVal - len + 1), min(14 - len + 1, minVal)]
    const startMin = Math.max(1, maxVal - len + 1);
    const startMax = Math.min(14 - len + 1, minVal);
    if (startMin > startMax) continue;

    // Prefer extending higher unless it overflows 14
    const start = Math.min(startMax, minVal);
    const slots: MeldCardSlot[] = [];
    const byVal = new Map<number, PlayingCard>();
    for (const m of mapped) byVal.set(m.val, m.card);

    let jokerIdx = 0;
    let valid = true;
    for (let r = start; r < start + len; r++) {
      const nat = byVal.get(r);
      if (nat) {
        slots.push({ card: nat, asRank: r, asSuit: nat.suit });
      } else if (jokerIdx < jokers.length) {
        slots.push({
          card: jokers[jokerIdx++]!,
          asRank: r,
          asSuit: options.requireSameSuit ? suit : null
        });
      } else {
        valid = false;
        break;
      }
    }
    if (valid && jokerIdx === jokers.length) {
      return {
        kind: options.kind,
        cards: slots,
        mixedSuits: !options.requireSameSuit
      };
    }
  }

  return null;
}

/**
 * Validates any free post-opening table meld (Tris/Poker or suited Run 3+).
 */
export function validateTableMeld(
  cards: readonly PlayingCard[],
  rules: RulesConfig
): ValidatedMeld | null {
  const setMeld = validateSet(cards, rules, undefined, true);
  if (setMeld) return setMeld;
  const runMeld = validateSequence(cards, rules, {
    minLength: 3,
    maxLength: 14,
    requireSameSuit: true,
    allowJoker: true,
    kind: 'RUN'
  });
  return runMeld;
}

export function meldPoints(slots: readonly MeldCardSlot[], rules: RulesConfig): number {
  let sum = 0;
  for (const s of slots) {
    if (s.card.isJoker) {
      sum += s.asRank === 1 ? rules.aceLowPoints : s.asRank >= 11 ? 10 : s.asRank;
    } else if (s.card.rank === 14 && s.asRank === 1) {
      sum += rules.aceLowPoints;
    } else {
      sum += cardPoints(s.card, rules, false);
    }
  }
  return sum;
}

/**
 * Validates whether the provided card groups satisfy the exact opening contract
 * for the current hand.
 */
export function validateOpeningGroups(
  contract: OpeningContract,
  groups: readonly (readonly PlayingCard[])[],
  rules: RulesConfig
): ValidatedMeld[] | null {
  const allowJ = false;
  const seenIds = new Set<string>();
  for (const g of groups) {
    for (const c of g) {
      if ((contract !== 'HAND_CLOSE' && !allowJ && c.isJoker) || seenIds.has(c.id)) return null;
      seenIds.add(c.id);
    }
  }

  switch (contract) {
    case 'PAIR': {
      if (groups.length !== 1) return null;
      const m = validatePair(groups[0]!, rules, rules.pairRequiresHonor, allowJ);
      return m ? [m] : null;
    }
    case 'TWO_PAIR': {
      if (groups.length !== 2) return null;
      const m1 = validatePair(groups[0]!, rules, false, allowJ);
      const m2 = validatePair(groups[1]!, rules, false, allowJ);
      if (!m1 || !m2) return null;
      const r1 = m1.cards[0]!.asRank;
      const r2 = m2.cards[0]!.asRank;
      if (rules.twoPairRequiresOneHonor && !HONOR_RANKS.has(r1) && !HONOR_RANKS.has(r2)) {
        return null;
      }
      return [m1, m2];
    }
    case 'THREE_OF_A_KIND': {
      if (groups.length !== 1) return null;
      const m = validateSet(groups[0]!, rules, 3, allowJ);
      return m ? [m] : null;
    }
    case 'FULL_HOUSE': {
      if (groups.length !== 2) return null;
      // Accept [tris, pair] or [pair, tris]
      const g0 = groups[0]!;
      const g1 = groups[1]!;
      let tris = validateSet(g0, rules, 3, allowJ);
      let pair = validatePair(g1, rules, false, allowJ);
      if (!tris || !pair) {
        tris = validateSet(g1, rules, 3, allowJ);
        pair = validatePair(g0, rules, false, allowJ);
      }
      if (!tris || !pair) return null;
      return [tris, pair];
    }
    case 'STRAIGHT_5': {
      if (rules.straight5Scala40Points) {
        if (groups.length === 0) return null;
        const melds: ValidatedMeld[] = [];
        let pts = 0;
        for (const g of groups) {
          if (!allowJ && g.some((c) => c.isJoker)) return null;
          const m = validateTableMeld(g, rules);
          if (!m) return null;
          melds.push(m);
          pts += meldPoints(m.cards, rules);
        }
        return pts >= 40 ? melds : null;
      }
      if (groups.length !== 1) return null;
      const m = validateSequence(groups[0]!, rules, {
        minLength: rules.straight5Length,
        maxLength: rules.straight5Length,
        requireSameSuit: rules.straight5RequiresSameSuit,
        allowJoker: allowJ,
        kind: rules.straight5RequiresSameSuit ? 'RUN' : 'POKER_STRAIGHT'
      });
      return m ? [m] : null;
    }
    case 'FOUR_OF_A_KIND': {
      if (groups.length !== 1) return null;
      const m = validateSet(groups[0]!, rules, 4, allowJ);
      return m ? [m] : null;
    }
    case 'STRAIGHT_FLUSH_5': {
      if (groups.length !== 1) return null;
      const m = validateSequence(groups[0]!, rules, {
        minLength: 5,
        maxLength: 5,
        requireSameSuit: true,
        allowJoker: allowJ,
        kind: 'RUN'
      });
      return m ? [m] : null;
    }
    case 'HAND_CLOSE': {
      if (groups.length === 0) return null;
      const melds: ValidatedMeld[] = [];
      for (const g of groups) {
        const m = validateTableMeld(g, rules);
        if (!m) return null;
        melds.push(m);
      }
      return melds;
    }
  }
}

/**
 * Validates attaching one or more cards to an existing table meld.
 */
export function validateAttach(
  meld: TableMeld,
  cardsToAdd: readonly PlayingCard[],
  rules: RulesConfig
): MeldCardSlot[] | null {
  if (cardsToAdd.length === 0) return null;
  const existingCards = meld.cards.map((s) => s.card);
  const combined = [...existingCards, ...cardsToAdd];

  if (meld.kind === 'PAIR' || meld.kind === 'SET') {
    if (combined.length > 4) return null;
    // Allow extending a pair into a 3-card or 4-card set using distinct suits.
    const validated = validateSet(combined, rules, undefined, true);
    if (!validated) {
      // Fallback: if extending a pair to 3 cards with same suit wasn't allowed,
      // check if existing pair was non-distinct-suit from opening.
      return null;
    }
    return validated.cards;
  }

  if (meld.kind === 'POKER_STRAIGHT' || meld.mixedSuits) {
    const validated = validateSequence(combined, rules, {
      minLength: 3,
      maxLength: 14,
      requireSameSuit: false,
      allowJoker: true,
      kind: 'POKER_STRAIGHT'
    });
    return validated ? validated.cards : null;
  }

  const validated = validateSequence(combined, rules, {
    minLength: 3,
    maxLength: 14,
    requireSameSuit: true,
    allowJoker: true,
    kind: 'RUN'
  });
  return validated ? validated.cards : null;
}

/**
 * Checks if a natural card can replace a Joker currently inside a table meld.
 */
export function canReplaceJoker(
  meld: TableMeld,
  jokerCardId: string,
  replacement: PlayingCard
): boolean {
  if (replacement.isJoker || replacement.rank === null || replacement.suit === null) {
    return false;
  }
  const slot = meld.cards.find((s) => s.card.id === jokerCardId && s.card.isJoker);
  if (!slot) return false;

  const replacementLogicalRank = slot.asRank === 1 && replacement.rank === 14 ? 1 : replacement.rank;
  if (replacementLogicalRank !== slot.asRank) return false;

  if (meld.kind === 'RUN') {
    return replacement.suit === slot.asSuit;
  }
  if (meld.kind === 'POKER_STRAIGHT' || meld.mixedSuits) {
    return true;
  }
  // PAIR or SET: suit must not duplicate another natural card already in the meld
  const existingSuits = new Set<Suit>();
  for (const s of meld.cards) {
    if (!s.card.isJoker && s.card.suit) existingSuits.add(s.card.suit);
  }
  return !existingSuits.has(replacement.suit);
}

/**
 * Helper: find candidate opening combinations from a player's hand.
 * Returns up to `limit` distinct valid opening group arrays (card IDs).
 */
export function findPossibleOpenings(
  hand: readonly PlayingCard[],
  contract: OpeningContract,
  rules: RulesConfig,
  limit = 6
): PlayingCard[][][] {
  const results: PlayingCard[][][] = [];
  const seenKeys = new Set<string>();
  const natural = hand.filter((c) => !c.isJoker);
  const byRank = new Map<number, PlayingCard[]>();

  for (const c of natural) {
    if (c.rank === null) continue;
    const arr = byRank.get(c.rank) ?? [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }

  const pushUnique = (groups: PlayingCard[][]) => {
    if (results.length >= limit) return;
    const key = groups
      .map((g) => g.map((c) => c.id).sort().join(','))
      .sort()
      .join('|');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(groups);
  };

  const getRankCombos = (size: number, requireHonor: boolean, distinctSuits: boolean): PlayingCard[][] => {
    const out: PlayingCard[][] = [];
    for (const [rank, cards] of byRank.entries()) {
      if (requireHonor && !HONOR_RANKS.has(rank)) continue;
      if (cards.length < size) continue;
      // Preserve physical copies for disjoint groups of the same rank.
      const group: PlayingCard[] = [];
      const collect = (start: number): void => {
        if (group.length === size) {
          out.push(group.slice());
          return;
        }
        for (let i = start; i <= cards.length - (size - group.length); i++) {
          const card = cards[i]!;
          if (distinctSuits && group.some((other) => other.suit === card.suit)) continue;
          group.push(card);
          collect(i + 1);
          group.pop();
        }
      };
      collect(0);
    }
    return out;
  };

  const getSequenceCandidates = (len: number, sameSuit: boolean): PlayingCard[][] => {
    const out: PlayingCard[][] = [];
    const suitPools: PlayingCard[][] = sameSuit
      ? SUITS.map((s) => natural.filter((c) => c.suit === s))
      : [natural];

    for (const pool of suitPools) {
      const rankMap = new Map<number, PlayingCard>();
      for (const c of pool) {
        if (c.rank === null) continue;
        if (!rankMap.has(c.rank)) rankMap.set(c.rank, c);
        if (c.rank === 14 && !rankMap.has(1)) rankMap.set(1, c);
      }
      for (let start = 1; start <= 15 - len; start++) {
        const chosen: PlayingCard[] = [];
        const usedIds = new Set<string>();
        let missing = 0;
        for (let r = start; r < start + len; r++) {
          const c = rankMap.get(r);
          if (c && !usedIds.has(c.id)) {
            chosen.push(c);
            usedIds.add(c.id);
          } else {
            missing++;
          }
        }
        if (missing === 0) {
          out.push(chosen);
        }
      }
    }
    return out;
  };

  const noOverlap = (a: readonly PlayingCard[], b: readonly PlayingCard[]): boolean => {
    const ids = new Set(a.map((c) => c.id));
    return b.every((c) => !ids.has(c.id));
  };

  switch (contract) {
    case 'PAIR': {
      for (const g of getRankCombos(2, rules.pairRequiresHonor, rules.pairsRequireDistinctSuits)) {
        if (validateOpeningGroups(contract, [g], rules)) pushUnique([g]);
      }
      break;
    }
    case 'TWO_PAIR': {
      const pairs = getRankCombos(2, false, rules.pairsRequireDistinctSuits);
      for (let i = 0; i < pairs.length && results.length < limit; i++) {
        for (let j = i + 1; j < pairs.length && results.length < limit; j++) {
          const p1 = pairs[i]!;
          const p2 = pairs[j]!;
          if (!noOverlap(p1, p2)) continue;
          if (validateOpeningGroups(contract, [p1, p2], rules)) pushUnique([p1, p2]);
        }
      }
      break;
    }
    case 'THREE_OF_A_KIND': {
      for (const g of getRankCombos(3, false, rules.setsRequireDistinctSuits)) {
        if (validateOpeningGroups(contract, [g], rules)) pushUnique([g]);
      }
      break;
    }
    case 'FULL_HOUSE': {
      const trisList = getRankCombos(3, false, rules.setsRequireDistinctSuits);
      const pairList = getRankCombos(2, false, rules.pairsRequireDistinctSuits);
      for (const t of trisList) {
        for (const p of pairList) {
          if (!noOverlap(t, p)) continue;
          if (validateOpeningGroups(contract, [t, p], rules)) pushUnique([t, p]);
          if (results.length >= limit) break;
        }
        if (results.length >= limit) break;
      }
      break;
    }
    case 'STRAIGHT_5': {
      if (rules.straight5Scala40Points) {
        const melds = findFreeMelds(natural, rules, false);
        const scored: Array<{ cards: PlayingCard[]; pts: number }> = [];
        for (const m of melds) {
          const vm = validateTableMeld(m, rules);
          if (!vm) continue;
          const pts = meldPoints(vm.cards, rules);
          if (pts > 0) scored.push({ cards: m, pts });
        }
        scored.sort((a, b) => b.pts - a.pts);

        // Single meld already >= 40 pts
        for (const entry of scored) {
          if (results.length >= limit) break;
          if (entry.pts >= 40 && validateOpeningGroups(contract, [entry.cards], rules)) {
            pushUnique([entry.cards]);
          }
        }
        if (results.length >= limit) break;

        // Suffix upper-bound for fast pruning
        const suffixPts = new Array<number>(scored.length + 1).fill(0);
        for (let i = scored.length - 1; i >= 0; i--) {
          suffixPts[i] = suffixPts[i + 1]! + scored[i]!.pts;
        }

        let nodes = 0;
        const maxNodes = 240;
        const chosen: PlayingCard[][] = [];
        const used = new Set<string>();

        const dfs = (idx: number, sumPts: number) => {
          if (results.length >= limit || nodes >= maxNodes) return;
          if (sumPts >= 40) {
            if (validateOpeningGroups(contract, chosen, rules)) {
              pushUnique(chosen.slice());
            }
            return;
          }
          if (idx >= scored.length || sumPts + suffixPts[idx]! < 40) return;

          for (let i = idx; i < scored.length; i++) {
            if (results.length >= limit || nodes >= maxNodes) return;
            if (sumPts + suffixPts[i]! < 40) break;
            const entry = scored[i]!;
            if (entry.cards.some((c) => used.has(c.id))) continue;
            nodes++;
            for (const c of entry.cards) used.add(c.id);
            chosen.push(entry.cards);
            dfs(i + 1, sumPts + entry.pts);
            chosen.pop();
            for (const c of entry.cards) used.delete(c.id);
          }
        };

        dfs(0, 0);
      } else {
        for (const g of getSequenceCandidates(rules.straight5Length, rules.straight5RequiresSameSuit)) {
          if (validateOpeningGroups(contract, [g], rules)) pushUnique([g]);
        }
      }
      break;
    }
    case 'FOUR_OF_A_KIND': {
      for (const g of getRankCombos(4, false, rules.setsRequireDistinctSuits)) {
        if (validateOpeningGroups(contract, [g], rules)) pushUnique([g]);
      }
      break;
    }
    case 'STRAIGHT_FLUSH_5': {
      for (const g of getSequenceCandidates(5, true)) {
        if (validateOpeningGroups(contract, [g], rules)) pushUnique([g]);
      }
      break;
    }
    case 'HAND_CLOSE': {
      const part = findHandClosePartition(hand, rules);
      if (part && validateOpeningGroups('HAND_CLOSE', part, rules)) {
        pushUnique(part);
      }
      break;
    }
  }

  return results;
}

/**
 * Exact-cover backtracking solver for Mano 8 (HAND_CLOSE).
 * Finds a partition of `hand` into valid table melds leaving at most 1 discard card
 * (or 0 discard cards when `rules.allowCloseWithoutDiscard` is enabled).
 */
export function findHandClosePartition(
  hand: readonly PlayingCard[],
  rules: RulesConfig
): PlayingCard[][] | null {
  if (hand.length < 3) return null;

  const jokers = hand.filter((c) => c.isJoker);
  const natural = hand.filter((c) => !c.isJoker);
  const candidates: PlayingCard[][] = [];
  const seenCand = new Set<string>();

  const addCandidate = (cards: PlayingCard[]) => {
    if (!validateTableMeld(cards, rules)) return;
    const key = cards
      .map((c) => c.id)
      .sort()
      .join(',');
    if (seenCand.has(key)) return;
    seenCand.add(key);
    candidates.push(cards);
  };

  // 1. Sets of 3 and 4 cards (all valid combinations including 2 naturals + 1 Joker)
  const byRank = new Map<number, PlayingCard[]>();
  for (const c of natural) {
    if (c.rank === null) continue;
    const arr = byRank.get(c.rank) ?? [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }
  for (const cards of byRank.values()) {
    const n = cards.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rules.maxJokersPerMeld >= 1) {
          for (const jk of jokers) {
            addCandidate([cards[i]!, cards[j]!, jk]);
          }
        }
        for (let k = j + 1; k < n; k++) {
          addCandidate([cards[i]!, cards[j]!, cards[k]!]);
          for (let l = k + 1; l < n; l++) {
            addCandidate([cards[i]!, cards[j]!, cards[k]!, cards[l]!]);
          }
        }
      }
    }
  }

  // 2. Suited runs of length 3..13 (natural, and with 1 Joker in any gap or end)
  for (const suit of SUITS) {
    const suitCards = natural.filter((c) => c.suit === suit);
    if (suitCards.length < 2) continue;

    const rankMap = new Map<number, PlayingCard[]>();
    for (const c of suitCards) {
      if (c.rank === null) continue;
      const hi = rankMap.get(c.rank) ?? [];
      hi.push(c);
      rankMap.set(c.rank, hi);
      if (c.rank === 14) {
        const lo = rankMap.get(1) ?? [];
        lo.push(c);
        rankMap.set(1, lo);
      }
    }

    const emitRuns = (
      start: number,
      len: number,
      gapPos: number,
      joker: PlayingCard | null,
      pos: number,
      acc: PlayingCard[],
      usedIds: Set<string>
    ) => {
      if (pos === len) {
        addCandidate(acc.slice());
        return;
      }
      if (pos === gapPos && joker) {
        acc.push(joker);
        emitRuns(start, len, gapPos, joker, pos + 1, acc, usedIds);
        acc.pop();
        return;
      }
      const list = rankMap.get(start + pos);
      if (!list) return;
      for (const c of list) {
        if (usedIds.has(c.id)) continue;
        usedIds.add(c.id);
        acc.push(c);
        emitRuns(start, len, gapPos, joker, pos + 1, acc, usedIds);
        acc.pop();
        usedIds.delete(c.id);
      }
    };

    for (let len = 3; len <= 13; len++) {
      for (let start = 1; start <= 15 - len; start++) {
        // Natural run
        emitRuns(start, len, -1, null, 0, [], new Set<string>());
        // Run with 1 Joker in any gap or end
        if (rules.maxJokersPerMeld >= 1 && jokers.length > 0) {
          for (let gapPos = 0; gapPos < len; gapPos++) {
            for (const jk of jokers) {
              emitRuns(start, len, gapPos, jk, 0, [], new Set<string>());
            }
          }
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  // Prefer natural melds first, then longer melds
  candidates.sort((a, b) => {
    const aj = a.some((c) => c.isJoker) ? 1 : 0;
    const bj = b.some((c) => c.isJoker) ? 1 : 0;
    if (aj !== bj) return aj - bj;
    return b.length - a.length;
  });

  const byCardId = new Map<string, PlayingCard[][]>();
  for (const c of hand) byCardId.set(c.id, []);
  for (const cand of candidates) {
    for (const c of cand) {
      byCardId.get(c.id)?.push(cand);
    }
  }

  const usedIds = new Set<string>();
  const chosen: PlayingCard[][] = [];
  let nodes = 0;
  const maxNodes = 4000;

  const dfs = (coveredCount: number, skipped: number): PlayingCard[][] | null => {
    if (nodes >= maxNodes) return null;
    nodes++;

    if (coveredCount + skipped === hand.length) {
      if (chosen.length === 0) return null;
      if (skipped === 0 && !rules.allowCloseWithoutDiscard) return null;
      return chosen.slice();
    }

    const rem = hand.length - coveredCount - skipped;
    if (rem > 0 && rem < 3 && !(skipped === 0 && rem === 1)) {
      return null;
    }

    // Anchor on the first uncovered card
    let c0: PlayingCard | null = null;
    for (const c of hand) {
      if (!usedIds.has(c.id)) {
        c0 = c;
        break;
      }
    }
    if (!c0) return null;

    // Branch A: cover c0 with a candidate meld containing c0
    const cands = byCardId.get(c0.id) ?? [];
    for (const cand of cands) {
      if (nodes >= maxNodes) return null;
      let overlap = false;
      for (const c of cand) {
        if (usedIds.has(c.id)) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      for (const c of cand) usedIds.add(c.id);
      chosen.push(cand);
      const res = dfs(coveredCount + cand.length, skipped);
      if (res) return res;
      chosen.pop();
      for (const c of cand) usedIds.delete(c.id);
    }

    // Branch B: skip c0 as the single discard card
    if (skipped < 1) {
      usedIds.add(c0.id);
      const res = dfs(coveredCount, skipped + 1);
      if (res) return res;
      usedIds.delete(c0.id);
    }

    return null;
  };

  return dfs(0, 0);
}

/**
 * Finds all valid single free melds (Tris, Poker, suited Runs 3+) inside a hand.
 */
export function findFreeMelds(
  hand: readonly PlayingCard[],
  rules: RulesConfig,
  includeJokers = true
): PlayingCard[][] {
  const results: PlayingCard[][] = [];
  const seen = new Set<string>();
  const jokers = includeJokers ? hand.filter((c) => c.isJoker) : [];

  const push = (cards: PlayingCard[]) => {
    const key = cards.map((c) => c.id).sort().join(',');
    if (seen.has(key)) return;
    seen.add(key);
    results.push(cards);
  };

  // Sets (3 and 4)
  const byRank = new Map<number, PlayingCard[]>();
  for (const c of hand) {
    if (c.isJoker || c.rank === null) continue;
    const arr = byRank.get(c.rank) ?? [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }
  for (const cards of byRank.values()) {
    const seenSuits = new Set<Suit>();
    const unique: PlayingCard[] = [];
    for (const c of cards) {
      if (c.suit && (!rules.setsRequireDistinctSuits || !seenSuits.has(c.suit))) {
        if (c.suit) seenSuits.add(c.suit);
        unique.push(c);
      }
    }
    if (unique.length >= 4) push(unique.slice(0, 4));
    if (unique.length >= 3) push(unique.slice(0, 3));
    if (unique.length === 2 && jokers.length > 0 && rules.maxJokersPerMeld >= 1) {
      push([unique[0]!, unique[1]!, jokers[0]!]);
    }
  }

  // Suited runs (3..6 cards)
  for (const s of SUITS) {
    const suitCards = hand.filter((c) => !c.isJoker && c.suit === s);
    const rankMap = new Map<number, PlayingCard>();
    for (const c of suitCards) {
      if (c.rank === null) continue;
      if (!rankMap.has(c.rank)) rankMap.set(c.rank, c);
      if (c.rank === 14 && !rankMap.has(1)) rankMap.set(1, c);
    }
    for (let len = 3; len <= 6; len++) {
      for (let start = 1; start <= 15 - len; start++) {
        const chosen: PlayingCard[] = [];
        const usedIds = new Set<string>();
        let missing = 0;
        for (let r = start; r < start + len; r++) {
          const c = rankMap.get(r);
          if (c && !usedIds.has(c.id)) {
            chosen.push(c);
            usedIds.add(c.id);
          } else {
            missing++;
          }
        }
        if (missing === 0) {
          push(chosen);
        } else if (missing === 1 && len === 3 && jokers.length > 0 && rules.maxJokersPerMeld >= 1) {
          push([...chosen, jokers[0]!]);
        }
      }
    }
  }

  // Sort natural melds first, then higher total card points first
  results.sort((a, b) => {
    const aj = a.some((c) => c.isJoker) ? 1 : 0;
    const bj = b.some((c) => c.isJoker) ? 1 : 0;
    if (aj !== bj) return aj - bj;
    return b.length - a.length;
  });
  return results;
}

export interface HandPartition {
  melds: PlayingCard[][];
  deadwood: PlayingCard[];
  deadwoodPoints: number;
}

/**
 * Fast bounded search returning a low-deadwood partition of valid free melds.
 */
export function findBestHandPartition(
  hand: readonly PlayingCard[],
  rules: RulesConfig,
  allowJokers = true
): HandPartition {
  const candidates = findFreeMelds(hand, rules, allowJokers).slice(0, 28);
  let bestMelds: PlayingCard[][] = [];
  let bestPts = Infinity;

  const evalPts = (usedIds: Set<string>): number => {
    let sum = 0;
    for (const c of hand) {
      if (!usedIds.has(c.id)) sum += cardPoints(c, rules, false);
    }
    return sum;
  };

  let nodes = 0;
  const maxNodes = 400;

  const dfs = (idx: number, used: Set<string>, chosen: PlayingCard[][]) => {
    nodes++;
    const pts = evalPts(used);
    if (pts < bestPts) {
      bestPts = pts;
      bestMelds = chosen.slice();
    }
    if (bestPts === 0 || nodes >= maxNodes || idx >= candidates.length) return;

    for (let i = idx; i < candidates.length; i++) {
      const m = candidates[i]!;
      let overlap = false;
      for (const c of m) {
        if (used.has(c.id)) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      for (const c of m) used.add(c.id);
      chosen.push(m);
      dfs(i + 1, used, chosen);
      chosen.pop();
      for (const c of m) used.delete(c.id);
      if (nodes >= maxNodes || bestPts === 0) return;
    }
  };

  dfs(0, new Set<string>(), []);

  const usedFinal = new Set<string>();
  for (const m of bestMelds) {
    for (const c of m) usedFinal.add(c.id);
  }
  const deadwood = hand.filter((c) => !usedFinal.has(c.id));
  return {
    melds: bestMelds,
    deadwood,
    deadwoodPoints: bestPts === Infinity ? deadwood.reduce((s, c) => s + cardPoints(c, rules), 0) : bestPts
  };
}

/**
 * Returns card IDs of playable combinations currently in the player's hand
 * (for subtle blue in-hand highlighting). Respects natural opening rules and
 * the opening-turn lock (`noExtraMeldsOnOpenTurn`).
 */
export function findPlayableHandMeldCardIds(
  hand: readonly PlayingCard[],
  contract: OpeningContract,
  hasOpened: boolean,
  openedThisTurn: boolean,
  rules: RulesConfig
): string[] {
  if (hand.length < 2) return [];
  if (!hasOpened) {
    const openings = findPossibleOpenings(hand, contract, rules, 1);
    if (!openings[0]) return [];
    return Array.from(new Set(openings[0].flat().map((c) => c.id)));
  }
  if (openedThisTurn && rules.noExtraMeldsOnOpenTurn) return [];
  const part = findBestHandPartition(hand, rules);
  const ids = new Set<string>();
  for (const meld of part.melds) {
    for (const c of meld) ids.add(c.id);
  }
  return Array.from(ids);
}
