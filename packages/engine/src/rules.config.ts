import type { OpeningContract, RulesConfig } from '@ramino/shared';
import { createRngState, nextInt } from './rng.js';

export const CANONICAL_8_CONTRACTS: OpeningContract[] = [
  'PAIR',
  'TWO_PAIR',
  'THREE_OF_A_KIND',
  'FULL_HOUSE',
  'STRAIGHT_5',
  'FOUR_OF_A_KIND',
  'STRAIGHT_FLUSH_5',
  'HAND_CLOSE'
];

export const QUICK_4_CONTRACTS: OpeningContract[] = [
  'PAIR',
  'THREE_OF_A_KIND',
  'STRAIGHT_5',
  'HAND_CLOSE'
];

export const DEFAULT_RULES: RulesConfig = {
  id: 'classic-it',
  name: 'Classico Italiano (8 Mani)',
  totalHands: 8,
  handContracts: CANONICAL_8_CONTRACTS,
  handSize: 13,
  maxPlayers: 4,
  pairRequiresHonor: true,
  twoPairRequiresOneHonor: true,
  setsRequireDistinctSuits: true,
  pairsRequireDistinctSuits: true,
  straight5RequiresSameSuit: true,
  straight5Length: 4,
  straight5Scala40Points: true,
  maxJokersPerMeld: 1,
  allowJokerInOpening: false,
  allowJokerInStraightFlush: false,
  discardPickupBeforeOpenMustOpen: false,
  noExtraMeldsOnOpenTurn: true,
  mustPlaySwappedJokerSameTurn: false,
  buyEnabled: true,
  buyWindowMs: 7500,
  buyPenaltyCards: 1,
  maxBuysPerHand: 3,
  disableBuyInFinalHand: true,
  minStockForBuy: 6,
  closerBonus: -10,
  unopenedPenaltyMode: 'FIXED_PLUS_50',
  handCloseMultiplier: 2,
  eliminationThreshold: null,
  allowCloseWithoutDiscard: true,
  turnTimeoutSec: 45,
  jokerPoints: 25,
  aceHighPoints: 11,
  aceLowPoints: 1
};

export const RULES_PRESETS: RulesConfig[] = [
  DEFAULT_RULES,
  {
    ...DEFAULT_RULES,
    id: 'quick-4',
    name: 'Partita Veloce (4 Mani)',
    totalHands: 4,
    handContracts: QUICK_4_CONTRACTS,
    straight5Scala40Points: true,
    buyWindowMs: 6000
  },
  {
    ...DEFAULT_RULES,
    id: 'torneo-hardcore',
    name: 'Torneo Hardcore (301)',
    straight5Scala40Points: true,
    allowJokerInOpening: false,
    discardPickupBeforeOpenMustOpen: true,
    mustPlaySwappedJokerSameTurn: true,
    buyPenaltyCards: 2,
    maxBuysPerHand: 2,
    unopenedPenaltyMode: 'DOUBLE_HAND',
    closerBonus: 0,
    eliminationThreshold: 301
  },
  {
    ...DEFAULT_RULES,
    id: 'famiglia-amichevole',
    name: 'Famiglia Amichevole',
    pairRequiresHonor: false,
    twoPairRequiresOneHonor: false,
    straight5RequiresSameSuit: true,
    straight5Length: 4,
    straight5Scala40Points: true,
    maxBuysPerHand: 4,
    closerBonus: -10
  }
];

export function normalizeRules(partial?: Partial<RulesConfig>): RulesConfig {
  const merged: RulesConfig = {
    ...DEFAULT_RULES,
    ...partial,
    handContracts:
      partial?.handContracts && partial.handContracts.length > 0
        ? partial.handContracts.slice()
        : DEFAULT_RULES.handContracts.slice()
  };
  // Old saved presets allowed two identical cards from different decks.
  merged.pairsRequireDistinctSuits = true;
  merged.allowJokerInOpening = false;
  merged.allowJokerInStraightFlush = false;
  merged.straight5Length = 4;
  merged.straight5RequiresSameSuit = true;
  merged.straight5Scala40Points = true;
  merged.totalHands = merged.handContracts.length;
  merged.maxPlayers = Math.min(4, Math.max(2, Math.floor(merged.maxPlayers)));
  merged.buyPenaltyCards = merged.buyPenaltyCards === 2 ? 2 : 1;
  merged.maxBuysPerHand = Math.max(0, Math.min(10, Math.floor(merged.maxBuysPerHand)));
  merged.minStockForBuy = Math.max(merged.buyPenaltyCards + 1, Math.floor(merged.minStockForBuy));
  merged.buyWindowMs = Math.max(1000, Math.min(15000, Math.floor(merged.buyWindowMs)));
  return merged;
}

/**
 * Draws one of the 8 canonical poker opening contracts uniformly using the engine PRNG.
 */
export function drawSingleMatchContract(seed: string): OpeningContract {
  const rng = createRngState(`single-contract:${seed}`);
  const pick = nextInt(rng, CANONICAL_8_CONTRACTS.length);
  return CANONICAL_8_CONTRACTS[pick.value]!;
}

/**
 * Builds RulesConfig for a standalone 1-hand Single Match using the drawn contract.
 */
export function createSingleMatchRules(
  contract: OpeningContract,
  base: Partial<RulesConfig> = DEFAULT_RULES
): RulesConfig {
  return normalizeRules({
    ...base,
    id: `single-${contract.toLowerCase()}`,
    name: 'Partita Singola (1 Mano)',
    isSingleMatch: true,
    totalHands: 1,
    handContracts: [contract]
  });
}
