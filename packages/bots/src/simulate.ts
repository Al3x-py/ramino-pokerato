import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import {
  applyAction,
  checkDiscardAllowed,
  countTotalCards,
  createGame,
  createRngState,
  getCurrentContract,
  getPlayerView,
  nextInt,
  QUICK_4_CONTRACTS
} from '@ramino/engine';
import { chooseBotAction, type BotContext } from './ai.js';
import { BOT_ROSTER } from './matchmaking.js';

interface SimResult {
  crashes: number;
  stalls: number;
  cardConservationFailures: number;
  handsCompleted: number;
  totalBuys: number;
  handCloseWins: number;
  archetypeWins: Record<string, number>;
  archetypeGames: Record<string, number>;
}

const SIM_OPTS = { mutate: true, skipHistory: true } as const;

function runChunk(startIdx: number, endIdx: number): SimResult {
  let crashes = 0;
  let stalls = 0;
  let cardConservationFailures = 0;
  let handsCompleted = 0;
  let totalBuys = 0;
  let handCloseWins = 0;
  const archetypeWins: Record<string, number> = {};
  const archetypeGames: Record<string, number> = {};
  let globalRng = createRngState(`ramino-sim-chunk-${startIdx}`);

  for (let gIdx = startIdx; gIdx < endIdx; gIdx++) {
    try {
      const pCountPick = nextInt(globalRng, 3);
      globalRng = pCountPick.state;
      const playerCount = 2 + pCountPick.value;

      const chosen: typeof BOT_ROSTER = [];
      const usedIds = new Set<string>();
      for (let i = 0; i < playerCount; i++) {
        const idx = nextInt(globalRng, BOT_ROSTER.length);
        globalRng = idx.state;
        const bot = BOT_ROSTER[idx.value]!;
        if (!usedIds.has(bot.id)) {
          chosen.push(bot);
          usedIds.add(bot.id);
        } else {
          i--;
        }
      }

      const useQuick = gIdx % 3 === 0;
      let state = createGame({
        seed: `sim-${gIdx}`,
        players: chosen.map((b) => ({
          id: b.id,
          name: b.name,
          isBot: true,
          botProfileId: b.id,
          elo: b.elo
        })),
        rules: useQuick
          ? { handContracts: QUICK_4_CONTRACTS, totalHands: 4 }
          : { totalHands: 8 }
      });

      const contexts = new Map<string, BotContext>();
      for (const b of chosen) {
        contexts.set(b.id, {
          profile: b,
          rng: createRngState(`bot-${gIdx}-${b.id}`),
          tilt: 0
        });
        archetypeGames[b.archetype] = (archetypeGames[b.archetype] ?? 0) + 1;
      }

      let steps = 0;
      const maxSteps = 4500;
      let turnLoopGuard = 0;
      let lastTurnKey = '';

      while (state.phase !== 'MATCH_END' && steps < maxSteps) {
        steps++;
        if (countTotalCards(state) !== 108) {
          cardConservationFailures++;
          break;
        }

        if (state.phase === 'HAND_END') {
          handsCompleted++;
          if (state.lastHandSummary?.closedInHand) handCloseWins++;
          for (const p of state.players) {
            totalBuys += p.buysUsed;
            const ctx = contexts.get(p.id);
            if (ctx) {
              ctx.tilt = state.lastHandSummary?.closerId === p.id ? 0 : Math.min(1, ctx.tilt + 0.25);
            }
          }
          const next = applyAction(state, { type: 'START_NEXT_HAND' }, SIM_OPTS);
          if (!next.ok) break;
          state = next.state;
          turnLoopGuard = 0;
          continue;
        }

        if (state.phase === 'BUY_WINDOW' && state.buyWindow) {
          const bw = state.buyWindow;
          let acted = false;
          for (const bid of bw.eligibleBuyers) {
            if (bw.buyRequests.includes(bid) || bw.passedBuyers.includes(bid)) continue;
            const ctx = contexts.get(bid)!;
            const view = getPlayerView(state, bid);
            const dec = chooseBotAction(view, ctx);
            ctx.rng = dec.rng;
            const res = applyAction(state, dec.action, SIM_OPTS);
            if (res.ok) state = res.state;
            acted = true;
            break;
          }
          if (acted) continue;

          if (!bw.turnPlayerPassedPriority) {
            const tid = bw.nextTurnPlayerId;
            const ctx = contexts.get(tid)!;
            const view = getPlayerView(state, tid);
            const dec = chooseBotAction(view, ctx);
            ctx.rng = dec.rng;
            const res = applyAction(state, dec.action, SIM_OPTS);
            if (res.ok) state = res.state;
            else {
              state = applyAction(state, { type: 'PASS_DISCARD_PRIORITY', playerId: tid }, SIM_OPTS).state;
            }
            continue;
          }

          state = applyAction(state, { type: 'RESOLVE_BUY_WINDOW' }, SIM_OPTS).state;
          continue;
        }

        const activePlayer = state.players[state.currentTurnIndex]!;
        const turnKey = `${state.handNumber}:${state.currentTurnIndex}:${state.phase}`;
        if (turnKey === lastTurnKey) {
          turnLoopGuard++;
        } else {
          lastTurnKey = turnKey;
          turnLoopGuard = 0;
        }

        // Prevent repeated swap/undo loops inside a single turn
        if (turnLoopGuard > 12 && state.phase === 'PLAY') {
          if (state.pendingJokers.length > 0) {
            state = applyAction(state, { type: 'RESET_TURN', playerId: activePlayer.id }, SIM_OPTS).state;
          }
          const ctxDiscard = {
            contract: getCurrentContract(state),
            tableMelds: state.tableMelds,
            players: state.players,
            rules: state.rules
          };
          const legalCards = activePlayer.hand.filter((c) => checkDiscardAllowed(ctxDiscard, activePlayer, c.id).allowed);
          const card = legalCards.find((c) => !c.isJoker) ?? legalCards[0] ?? activePlayer.hand.find((c) => !c.isJoker) ?? activePlayer.hand[0];
          if (card) {
            state = applyAction(state, { type: 'DISCARD', playerId: activePlayer.id, cardId: card.id }, SIM_OPTS).state;
          }
          turnLoopGuard = 0;
          continue;
        }

        const ctx = contexts.get(activePlayer.id)!;
        const view = getPlayerView(state, activePlayer.id);
        const dec = chooseBotAction(view, ctx);
        ctx.rng = dec.rng;
        const res = applyAction(state, dec.action, SIM_OPTS);
        if (!res.ok) {
          if (state.phase === 'DRAW') {
            state = applyAction(state, { type: 'DRAW_STOCK', playerId: activePlayer.id }, SIM_OPTS).state;
          } else if (state.phase === 'PLAY' && activePlayer.hand.length > 0) {
            if (state.pendingJokers.length > 0) {
              state = applyAction(state, { type: 'RESET_TURN', playerId: activePlayer.id }, SIM_OPTS).state;
            }
            const ctxDiscard = {
              contract: getCurrentContract(state),
              tableMelds: state.tableMelds,
              players: state.players,
              rules: state.rules
            };
            const legal = activePlayer.hand.find((c) => checkDiscardAllowed(ctxDiscard, activePlayer, c.id).allowed) ?? activePlayer.hand[0]!;
            state = applyAction(state, {
              type: 'DISCARD',
              playerId: activePlayer.id,
              cardId: legal.id
            }, SIM_OPTS).state;
          } else {
            break;
          }
        } else {
          state = res.state;
        }
      }

      if (steps >= maxSteps) {
        stalls++;
      } else if (state.winnerId) {
        handsCompleted++;
        const winBot = chosen.find((b) => b.id === state.winnerId);
        if (winBot) archetypeWins[winBot.archetype] = (archetypeWins[winBot.archetype] ?? 0) + 1;
      }
    } catch (err) {
      crashes++;
      if (crashes <= 3) console.error(`Game ${gIdx} crashed:`, err);
    }
  }

  return {
    crashes,
    stalls,
    cardConservationFailures,
    handsCompleted,
    totalBuys,
    handCloseWins,
    archetypeWins,
    archetypeGames
  };
}

if (!isMainThread) {
  const { startIdx, endIdx } = workerData as { startIdx: number; endIdx: number };
  parentPort?.postMessage(runChunk(startIdx, endIdx));
} else {
  const totalGames = Math.max(10, Number(process.argv[2] ?? 10000));
  const start = Date.now();
  const workerCount = totalGames >= 500 ? Math.min(8, Math.max(2, availableParallelism())) : 1;

  const merge = (results: SimResult[]): SimResult => {
    const out: SimResult = {
      crashes: 0,
      stalls: 0,
      cardConservationFailures: 0,
      handsCompleted: 0,
      totalBuys: 0,
      handCloseWins: 0,
      archetypeWins: {},
      archetypeGames: {}
    };
    for (const r of results) {
      out.crashes += r.crashes;
      out.stalls += r.stalls;
      out.cardConservationFailures += r.cardConservationFailures;
      out.handsCompleted += r.handsCompleted;
      out.totalBuys += r.totalBuys;
      out.handCloseWins += r.handCloseWins;
      for (const [k, v] of Object.entries(r.archetypeWins)) out.archetypeWins[k] = (out.archetypeWins[k] ?? 0) + v;
      for (const [k, v] of Object.entries(r.archetypeGames)) out.archetypeGames[k] = (out.archetypeGames[k] ?? 0) + v;
    }
    return out;
  };

  const finish = (res: SimResult) => {
    const elapsedSec = ((Date.now() - start) / 1000).toFixed(2);
    console.log(`\n=== RAMINO POKERATO HEADLESS SIMULATION (${totalGames} games in ${elapsedSec}s, ${workerCount} workers) ===`);
    console.log(`Crashes: ${res.crashes} | Stalls: ${res.stalls} | Card conservation failures: ${res.cardConservationFailures}`);
    console.log(`Hands completed: ${res.handsCompleted} | Total buys: ${res.totalBuys} | Hand-close wins (2x): ${res.handCloseWins}`);
    console.log('Win rates by archetype:');
    Object.keys(res.archetypeGames)
      .sort()
      .forEach((arch) => {
        const w = res.archetypeWins[arch] ?? 0;
        const n = res.archetypeGames[arch] ?? 1;
        console.log(`  - ${arch.padEnd(20)} ${((w / n) * 100).toFixed(1)}% (${w}/${n})`);
      });
    if (res.crashes > 0 || res.stalls > 0 || res.cardConservationFailures > 0) {
      process.exit(1);
    }
  };

  if (workerCount === 1) {
    finish(runChunk(0, totalGames));
  } else {
    const chunkSize = Math.ceil(totalGames / workerCount);
    const workers: Promise<SimResult>[] = [];
    for (let i = 0; i < workerCount; i++) {
      const s = i * chunkSize;
      const e = Math.min(totalGames, s + chunkSize);
      if (s >= e) break;
      workers.push(
        new Promise<SimResult>((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { startIdx: s, endIdx: e },
            execArgv: process.execArgv
          });
          w.on('message', resolve);
          w.on('error', reject);
        })
      );
    }
    Promise.all(workers).then((list) => finish(merge(list))).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  }
}
