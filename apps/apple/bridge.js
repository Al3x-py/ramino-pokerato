import {
  createGame, applyAction, getPlayerView, findPossibleOpenings, suggestBestMove,
  createRngState, formatCard, sortCardsByRank, sortCardsBySuit, RULES_PRESETS,
  findPossibleAttachments, findPossibleJokerSwaps
} from '@ramino/engine';
import { BOT_ROSTER, chooseBotAction, getBotById } from '@ramino/bots';
import { CONTRACT_LABELS } from '@ramino/shared';

let game;
const playerId = 'human';
const view = () => getPlayerView(game, playerId);
function pending(v) {
  if (['HAND_END', 'MATCH_END'].includes(v.phase)) return 'end';
  const w = v.buyWindow;
  if (!w) return v.currentTurnPlayerId;
  if (!w.turnPlayerPassedPriority) return w.nextTurnPlayerId;
  return w.eligibleBuyers.find(id => !w.passedBuyers.includes(id) && !w.buyRequests.includes(id)) ?? 'resolve';
}

function move(v, type, cardIds) {
  const who = pending(v);
  if (type === 'tick') {
    if (who === 'resolve') return { type: 'RESOLVE_BUY_WINDOW' };
    const profile = getBotById(who);
    if (!profile) return;
    const rng = createRngState(game.seed + ':' + game.actionLog.length);
    return chooseBotAction(getPlayerView(game, who), { profile, rng, tilt: 0 }).action;
  }
  if (type === 'OPEN_HAND') {
    const pool = v.viewerHand.filter(c => !cardIds.length || cardIds.includes(c.id));
    const groups = findPossibleOpenings(pool, v.contract, v.rules, 1)[0];
    if (!groups || (cardIds.length && groups.flat().length !== cardIds.length)) return;
    return { type, playerId, groups: groups.map(group => group.map(c => c.id)) };
  }
  const picked = v.viewerHand.filter(c => cardIds.includes(c.id));
  if (type === 'ATTACH_CARDS') {
    const target = findPossibleAttachments(picked, v.tableMelds, v.rules)[0];
    if (target) return { type, playerId, cardIds, meldId: target.meldId };
    return;
  }
  if (type === 'REPLACE_JOKER') {
    const swap = findPossibleJokerSwaps(picked, v.tableMelds)[0];
    if (!swap) return;
    const { meldId, replacementCardId, jokerCardId } = swap;
    return { type, playerId, meldId, replacementCardId, jokerCardId };
  }
  return { type, playerId, cardIds, cardId: cardIds[0] };
}

export function play(type, ids, coach, rank, saved) {
  let error = '';
  if (type === 'new4' || type === 'new8') {
    const seed = String(Date.now());
    const start = Math.floor(Math.random() * (BOT_ROSTER.length - 2));
    game = createGame({ matchId: seed, seed, rules: RULES_PRESETS[type === 'new4' ? 1 : 0],
      players: [{ id: playerId, name: 'Tu' }, ...BOT_ROSTER.slice(start, start + 3)
        .map(({ id, name, elo }) => ({ id, name, elo, botProfileId: id, isBot: true }))] });
  } else if (type === 'load') game = JSON.parse(saved);
  else if (type !== 'refresh') {
    const action = move(view(), type, ids);
    const result = action && applyAction(game, action);
    if (result?.ok) game = result.state;
    else error = type === 'OPEN_HAND' ? CONTRACT_LABELS[view().contract].descIt : 'Mossa non valida';
  }
  const v = view();
  const who = pending(v);
  const mine = who === playerId;
  const phase = mine ? (v.buyWindow ? (v.buyWindow.turnPlayerPassedPriority ? 'BUY' : 'PRIORITY') : v.phase)
    : who === 'end' ? v.phase : 'BOT';
  const hint = mine && coach ? suggestBestMove(v)?.titleIt : '';
  return JSON.stringify({
    phase, error, winner: v.players.find(p => p.id === v.winnerId)?.name ?? '',
    locked: v.viewerOpenedThisTurn && v.rules.noExtraMeldsOnOpenTurn, hint: hint || '', opened: v.viewerHasOpened, undo: v.canUndoTurn,
    title: v.handNumber + '/' + v.totalHands + ' · ' + CONTRACT_LABELS[v.contract].it,
    turn: v.players.find(p => p.id === who)?.name ?? '',
    top: v.discardTop ? formatCard(v.discardTop) : '—', stock: v.stockCount,
    seats: v.players.map(p => p.name + ' · ' + p.handCount + ' carte · ' + p.totalScore + ' pt'),
    melds: v.tableMelds.map(m => m.cards.map(s => formatCard(s.card)).join(' ')),
    cards: (rank ? sortCardsByRank : sortCardsBySuit)(v.viewerHand).map(c => ({ id: c.id, label: formatCard(c) }))
  });
}
export function save() { return JSON.stringify(game); }
