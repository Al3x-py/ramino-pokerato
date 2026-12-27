import { describe, expect, it } from 'vitest';
import { createGame, createRngState, getPlayerView } from '@ramino/engine';
import { BOT_ROSTER, chooseBotAction, computeEloDeltas, selectOpponents } from './index.js';

describe('300 Adaptive Bots Roster & Matchmaking', () => {
  it('contains exactly 300 unique bots across 10 archetypes', () => {
    expect(BOT_ROSTER).toHaveLength(300);
    expect(new Set(BOT_ROSTER.map((b) => b.id)).size).toBe(300);
    expect(new Set(BOT_ROSTER.map((b) => b.name)).size).toBe(300);
    expect(new Set(BOT_ROSTER.map((b) => b.archetype)).size).toBe(10);
  });

  it('has all 9 continuous style parameters in [0, 1]', () => {
    for (const b of BOT_ROSTER) {
      for (const k of [
        'skill', 'memory', 'aggressiveness', 'buyTendency',
        'riskTolerance', 'discardStrategy', 'jokerHoarding', 'speed', 'tiltFactor'
      ] as const) {
        expect(b[k]).toBeGreaterThanOrEqual(0);
        expect(b[k]).toBeLessThanOrEqual(1);
      }
      expect(b.elo).toBeGreaterThanOrEqual(800);
    }
  });

  it('selects adaptive opponents near player ELO and computes valid pairwise ELO deltas', () => {
    const picks = selectOpponents({ playerElo: 1400, count: 3, mode: 'ADAPTIVE', seed: 123 });
    expect(picks).toHaveLength(3);
    const deltas = computeEloDeltas([
      { id: 'u', elo: 1400, score: -10 },
      { id: 'b1', elo: 1450, score: 45 },
      { id: 'b2', elo: 1380, score: 90 }
    ]);
    expect(deltas.u!).toBeGreaterThan(0);
    expect(deltas.b2!).toBeLessThan(0);
  });

  it('never draws, claims or buys a discarded Joker even with empty stock', () => {
    const profile = BOT_ROSTER[0]!;
    const ctx = { profile, rng: createRngState('wild'), tilt: 0 };
    const game = createGame({
      seed: 'wild', players: [{ id: 'human', name: 'Ale' }, { id: profile.id, name: profile.name, isBot: true }]
    });
    game.stock = [];
    const card = { id: 'wild', deck: 0 as const, rank: null, suit: null, isJoker: true };
    game.discard = [card];
    const view = getPlayerView(game, profile.id);
    expect(chooseBotAction(view, ctx).action.type).toBe('DRAW_STOCK');
    const window = {
      ...view, phase: 'BUY_WINDOW' as const,
      buyWindow: {
        card, discarderId: 'other', nextTurnPlayerId: profile.id, eligibleBuyers: ['human'],
        buyRequests: [], passedBuyers: [], turnPlayerPassedPriority: false
      }
    };
    expect(chooseBotAction(window, ctx).action.type).toBe('PASS_DISCARD_PRIORITY');
    expect(chooseBotAction({ ...window, viewerId: 'human' }, ctx).action.type).toBe('PASS_BUY');
  });

  it('bot AI operates strictly on masked PlayerGameView without accessing hidden cards', () => {
    const g = createGame({
      seed: 'bot-mask',
      players: [
        { id: 'human', name: 'Ale' },
        { id: BOT_ROSTER[0]!.id, name: BOT_ROSTER[0]!.name, isBot: true }
      ]
    });
    const view = getPlayerView(g, BOT_ROSTER[0]!.id);
    const { action } = chooseBotAction(view, {
      profile: BOT_ROSTER[0]!,
      rng: createRngState('x'),
      tilt: 0
    });
    expect(['DRAW_STOCK', 'DRAW_DISCARD']).toContain(action.type);
  });
});
