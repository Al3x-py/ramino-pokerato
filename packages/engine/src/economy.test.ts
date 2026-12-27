import { describe, expect, it } from 'vitest';
import {
  CASINO_TABLES,
  computeMatchSettlement,
  formatCountdownMs,
  FREE_BONUS_CHIPS,
  FREE_BONUS_COOLDOWN_MS,
  getCasinoTableById,
  getFreeBonusStatus,
  getHandWinBonus,
  getLevelFromTrophies,
  getLevelWinBonus,
  getModePrizeMultiplier,
  INITIAL_WALLET_STATE,
  MAX_PLAYER_LEVEL,
  normalizeWallet,
  STARTING_CHIPS,
  trophiesRequiredForLevel
} from '@ramino/shared';

describe('casino economy', () => {
  it('computes level win bonus in 5-level bands with clamping', () => {
    expect(getLevelWinBonus(0)).toBe(100);
    expect(getLevelWinBonus(1)).toBe(100);
    expect(getLevelWinBonus(5)).toBe(100);
    expect(getLevelWinBonus(6)).toBe(150);
    expect(getLevelWinBonus(10)).toBe(150);
    expect(getLevelWinBonus(11)).toBe(200);
    expect(getLevelWinBonus(15)).toBe(200);
    expect(getLevelWinBonus(16)).toBe(250);
    expect(getLevelWinBonus(20)).toBe(250);
    expect(getLevelWinBonus(96)).toBe(1050);
    expect(getLevelWinBonus(100)).toBe(1050);
    expect(getLevelWinBonus(150)).toBe(1050);
  });

  it('computes level progression from trophies across levels 1 to 100', () => {
    expect(trophiesRequiredForLevel(1)).toBe(0);
    expect(trophiesRequiredForLevel(2)).toBe(30);

    const neg = getLevelFromTrophies(-50);
    expect(neg.level).toBe(1);
    expect(neg.currentFloor).toBe(0);
    expect(neg.nextThreshold).toBe(30);
    expect(neg.progressPct).toBe(0);

    const lv1 = getLevelFromTrophies(15);
    expect(lv1.level).toBe(1);
    expect(lv1.progressPct).toBe(50);

    for (let lv = 1; lv < MAX_PLAYER_LEVEL; lv += 1) {
      const floor = trophiesRequiredForLevel(lv);
      const next = trophiesRequiredForLevel(lv + 1);
      expect(next).toBeGreaterThan(floor);
      expect(getLevelFromTrophies(floor).level).toBe(lv);
      expect(getLevelFromTrophies(next - 1).level).toBe(lv);
    }

    const maxFloor = trophiesRequiredForLevel(MAX_PLAYER_LEVEL);
    const lv100 = getLevelFromTrophies(maxFloor);
    expect(lv100).toEqual({
      level: 100,
      currentFloor: maxFloor,
      nextThreshold: maxFloor,
      progressPct: 100
    });
    expect(getLevelFromTrophies(maxFloor + 5000)).toEqual(lv100);
  });

  it('tracks 4-hour free bonus cooldown and formats countdown', () => {
    expect(STARTING_CHIPS).toBe(400);
    expect(FREE_BONUS_CHIPS).toBe(300);
    expect(FREE_BONUS_COOLDOWN_MS).toBe(4 * 60 * 60 * 1000);
    expect(getFreeBonusStatus(0, 1000)).toEqual({
      ready: true,
      remainingMs: 0,
      chips: FREE_BONUS_CHIPS
    });

    const claimedAt = 1_000_000;
    const mid = getFreeBonusStatus(claimedAt, claimedAt + 90 * 60 * 1000 + 15_000);
    expect(mid.ready).toBe(false);
    expect(mid.chips).toBe(300);
    expect(mid.remainingMs).toBe(FREE_BONUS_COOLDOWN_MS - (90 * 60 * 1000 + 15_000));
    expect(formatCountdownMs(mid.remainingMs)).toBe('02:29:45');

    const ready = getFreeBonusStatus(claimedAt, claimedAt + FREE_BONUS_COOLDOWN_MS);
    expect(ready).toEqual({
      ready: true,
      remainingMs: 0,
      chips: 300
    });
    expect(formatCountdownMs(ready.remainingMs)).toBe('00:00:00');
    expect(formatCountdownMs(-250)).toBe('00:00:00');
  });

  it('defines 5 casino rooms with strictly increasing thresholds and rewards', () => {
    expect(CASINO_TABLES).toHaveLength(5);
    expect(CASINO_TABLES.map((t) => t.entryFee)).toEqual([200, 400, 600, 800, 1000]);
    expect(CASINO_TABLES.map((t) => t.tablePrize)).toEqual([280, 560, 840, 1120, 1400]);
    for (let i = 1; i < CASINO_TABLES.length; i += 1) {
      const prev = CASINO_TABLES[i - 1]!;
      const curr = CASINO_TABLES[i]!;
      expect(curr.minLevel).toBeGreaterThan(prev.minLevel);
      expect(curr.entryFee).toBeGreaterThan(prev.entryFee);
      expect(curr.tablePrize).toBeGreaterThan(prev.tablePrize);
      expect(curr.winTrophies).toBeGreaterThan(prev.winTrophies);
      expect(curr.playTrophies).toBeGreaterThan(prev.playTrophies);
      expect(curr.targetBotElo).toBeGreaterThan(prev.targetBotElo);
    }
    expect(getCasinoTableById('unknown-room').id).toBe('sanremo');
    expect(getCasinoTableById('montecarlo').minLevel).toBe(20);
  });

  it('normalizes partial or invalid wallet data safely and falls back for removed table IDs', () => {
    expect(normalizeWallet(null)).toEqual(INITIAL_WALLET_STATE);
    expect(
      normalizeWallet({
        chips: -50,
        trophies: -10,
        level: 999,
        selectedTableId: 'bogus',
        lastSettledMatchId: ''
      })
    ).toEqual({
      ...INITIAL_WALLET_STATE,
      chips: 0,
      trophies: 0,
      level: 100,
      selectedTableId: 'sanremo',
      lastSettledMatchId: null
    });
    for (const removedId of ['amalfi', 'vegas', 'macau']) {
      expect(normalizeWallet({ selectedTableId: removedId }).selectedTableId).toBe('sanremo');
    }
    expect(normalizeWallet({ selectedTableId: 'cortina' }).selectedTableId).toBe('cortina');
  });

  it('settles match wins, multipliers, closed-in-hand bonus, losses, and idempotency', () => {
    // Table 1 Single Match at Lv1: +280 table + 100 bonus = +380 chips, +30 trophies -> Lv2
    const win1 = computeMatchSettlement({
      matchId: 'm-1',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: true,
      placement: 1,
      totalHands: 1
    });
    expect(win1.reward.tablePrize).toBe(280);
    expect(win1.reward.levelBonus).toBe(100);
    expect(win1.reward.totalChipsAwarded).toBe(380);
    expect(win1.reward.trophiesAwarded).toBe(30);
    expect(win1.reward.prevLevel).toBe(1);
    expect(win1.reward.newLevel).toBe(2);
    expect(win1.reward.leveledUp).toBe(true);
    expect(win1.reward.xpAwarded).toBe(120);
    expect(win1.reward.totalXp).toBe(120);
    expect(win1.reward.prevProgressPct).toBe(0);
    expect(win1.reward.newProgressPct).toBe(0);
    expect(win1.reward.currentLevelFloor).toBe(30);
    expect(win1.reward.nextLevelTrophies).toBe(68);
    expect(win1.wallet.chips).toBe(780);
    expect(win1.wallet.trophies).toBe(30);
    expect(win1.wallet.xp).toBe(120);
    expect(win1.wallet.level).toBe(2);
    expect(win1.wallet.totalChipsWon).toBe(380);
    expect(win1.wallet.lastSettledMatchId).toBe('m-1');

    // Idempotent duplicate call with same matchId
    const dup = computeMatchSettlement({
      matchId: 'm-1',
      wallet: win1.wallet,
      tableId: 'sanremo',
      won: true,
      placement: 1,
      totalHands: 1
    });
    expect(dup.wallet).toEqual(win1.wallet);
    expect(dup.reward.totalChipsAwarded).toBe(0);
    expect(dup.reward.trophiesAwarded).toBe(0);
    expect(dup.reward.leveledUp).toBe(false);
    expect(dup.reward.xpAwarded).toBe(0);
    expect(dup.reward.totalXp).toBe(120);
    expect(dup.reward.prevProgressPct).toBe(0);
    expect(dup.reward.newProgressPct).toBe(0);
    expect(dup.reward.nextLevelTrophies).toBe(68);

    // 8-hand multiplier (1.6x) + closed-in-hand (+15) on Sanremo (winTrophies 30 -> 48 + 15 = 63)
    const win8Closed = computeMatchSettlement({
      matchId: 'm-2',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: true,
      placement: 1,
      totalHands: 8,
      closedInHand: true
    });
    expect(win8Closed.reward.trophiesAwarded).toBe(63);
    expect(win8Closed.reward.xpAwarded).toBe(210);
    expect(win8Closed.reward.totalXp).toBe(210);
    expect(win8Closed.reward.prevProgressPct).toBe(0);
    expect(win8Closed.reward.newProgressPct).toBe(87);
    expect(win8Closed.reward.nextLevelTrophies).toBe(68);

    // Loss consolation trophies: 2nd place on Venezia (playTrophies 14), 4 hands (1.2x -> 17)
    const loss2nd = computeMatchSettlement({
      matchId: 'm-3',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'venezia',
      won: false,
      placement: 2,
      totalHands: 4
    });
    expect(loss2nd.reward.totalChipsAwarded).toBe(0);
    expect(loss2nd.reward.trophiesAwarded).toBe(17);
    expect(loss2nd.reward.xpAwarded).toBe(68);
    expect(loss2nd.reward.totalXp).toBe(68);
    expect(loss2nd.reward.prevProgressPct).toBe(0);
    expect(loss2nd.reward.newProgressPct).toBe(57);
    expect(loss2nd.reward.nextLevelTrophies).toBe(30);
    expect(loss2nd.wallet.chips).toBe(400);

    // Loss 3rd/4th place on Sanremo (playTrophies 8 * 0.5 = 4), 8 hands (1.5x -> 6)
    const loss4th = computeMatchSettlement({
      matchId: 'm-4',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: false,
      placement: 4,
      totalHands: 8
    });
    expect(loss4th.reward.totalChipsAwarded).toBe(0);
    expect(loss4th.reward.trophiesAwarded).toBe(6);
    expect(loss4th.reward.xpAwarded).toBe(70);
    expect(loss4th.reward.totalXp).toBe(70);
    expect(loss4th.reward.newProgressPct).toBe(20);
    expect(loss4th.reward.nextLevelTrophies).toBe(30);
  });

  it('applies mode multipliers and per-hand win bonuses for 1, 4, and 8 hand matches', () => {
    // 1-hand match: modeMultiplier === 1.0, handBonusChips === 0, Sanremo Lv.1 win = 380
    expect(getModePrizeMultiplier(1)).toBe(1.0);
    expect(getHandWinBonus(200, 1)).toBe(0);
    const singleWin = computeMatchSettlement({
      matchId: 'mode-1',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: true,
      placement: 1,
      totalHands: 1
    });
    expect(singleWin.reward.modeMultiplier).toBe(1.0);
    expect(singleWin.reward.handsWon).toBe(1);
    expect(singleWin.reward.handBonusChips).toBe(0);
    expect(singleWin.reward.totalChipsAwarded).toBe(380);

    // 4-hand match: modeMultiplier === 1.35, getHandWinBonus(200, 4) === 30
    // winning 2 hands + match gives Math.round(280 * 1.35) + 100 + 60 = 538
    expect(getModePrizeMultiplier(4)).toBe(1.35);
    expect(getHandWinBonus(200, 4)).toBe(30);
    const quickWin = computeMatchSettlement({
      matchId: 'mode-4',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: true,
      placement: 1,
      totalHands: 4,
      handsWon: 2
    });
    expect(quickWin.reward.modeMultiplier).toBe(1.35);
    expect(quickWin.reward.tablePrize).toBe(Math.round(280 * 1.35));
    expect(quickWin.reward.levelBonus).toBe(100);
    expect(quickWin.reward.handsWon).toBe(2);
    expect(quickWin.reward.handBonusChips).toBe(60);
    expect(quickWin.reward.totalChipsAwarded).toBe(538);

    // 8-hand match: modeMultiplier === 1.8, getHandWinBonus(200, 8) === 30
    // winning 3 hands + match gives Math.round(280 * 1.8) + 100 + 90 = 694
    expect(getModePrizeMultiplier(8)).toBe(1.8);
    expect(getHandWinBonus(200, 8)).toBe(30);
    const fullWin = computeMatchSettlement({
      matchId: 'mode-8',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: true,
      placement: 1,
      totalHands: 8,
      handsWon: 3
    });
    expect(fullWin.reward.modeMultiplier).toBe(1.8);
    expect(fullWin.reward.tablePrize).toBe(Math.round(280 * 1.8));
    expect(fullWin.reward.levelBonus).toBe(100);
    expect(fullWin.reward.handsWon).toBe(3);
    expect(fullWin.reward.handBonusChips).toBe(90);
    expect(fullWin.reward.totalChipsAwarded).toBe(694);

    // Losing an 8-hand match with 2 hands won still awards 60 chips
    const fullLoss = computeMatchSettlement({
      matchId: 'mode-8-loss',
      wallet: INITIAL_WALLET_STATE,
      tableId: 'sanremo',
      won: false,
      placement: 2,
      totalHands: 8,
      handsWon: 2
    });
    expect(fullLoss.reward.modeMultiplier).toBe(1.8);
    expect(fullLoss.reward.tablePrize).toBe(0);
    expect(fullLoss.reward.levelBonus).toBe(0);
    expect(fullLoss.reward.handsWon).toBe(2);
    expect(fullLoss.reward.handBonusChips).toBe(60);
    expect(fullLoss.reward.totalChipsAwarded).toBe(60);
    expect(fullLoss.wallet.chips).toBe(460);
  });
});
