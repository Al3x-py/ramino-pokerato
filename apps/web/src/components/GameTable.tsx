import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Lightbulb,
  RotateCcw,
  ShoppingCart,
  Trophy,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  CONTRACT_LABELS,
  QUICK_EMOTES,
  UI_STRINGS,
  type PlayingCard,
  type TableMeld
} from '@ramino/shared';
import {
  buildPreTurnCoachTip,
  detectPlayerDifficulty,
  findPossibleAttachments,
  findPossibleJokerSwaps,
  findPossibleOpenings,
  formatCard,
  handPoints,
  getPlayerView,
  suggestBestMove,
  type PublicPlayerView
} from '@ramino/engine';
import { getBotById } from '@ramino/bots';
import { useGameStore } from '../store';
import { haptic, playTone } from '../audio';
import { BotAvatar } from './BotAvatar';
import { CardBack, CardView, type CardBackStyle } from './CardView';

type SeatSlot = 'north' | 'west' | 'east';

/**
 * Renders an opponent's face-down cards fanned in an arc ("girate di spalle").
 */
function OpponentCardFan({
  count,
  cardBack,
  position,
  active
}: {
  count: number;
  cardBack: CardBackStyle;
  position: SeatSlot;
  active: boolean;
}) {
  const visible = Math.max(0, Math.min(count, 9));
  const src = cardBack === 'royal' ? '/assets/card-back-royal.png' : '/assets/card-back-crimson.svg';
  const spread = visible > 1 ? 34 : 0;
  return (
    <div className={`opp-fan opp-fan-${position} ${active ? 'active' : ''}`} aria-label={`${count} carte coperte`}>
      <div className="opp-fan-cards">
        {Array.from({ length: visible }).map((_, i) => {
          const t = visible === 1 ? 0 : i / (visible - 1) - 0.5;
          const rot = t * spread;
          const tx = t * Math.min(visible * 5.2, 34);
          const ty = Math.abs(t) * 8;
          return (
            <img
              key={i}
              src={src}
              alt=""
              className="opp-fan-card"
              style={{
                transform: `translateX(${tx}px) translateY(${ty}px) rotate(${rot}deg)`,
                zIndex: i + 1
              }}
            />
          );
        })}
      </div>
      <span className="opp-fan-count">{count}</span>
    </div>
  );
}

function TurnClock({ ms, start }: { ms: number; start?: number }) {
  // Remount for each timed decision. No store updates on animation frames.
  const [offset] = useState(() => start ? Math.max(0, Date.now() - start) : 0);
  return (
    <svg className="turn-clock" viewBox="0 0 40 40" role="img" aria-label="Tempo di gioco">
      <circle cx="20" cy="20" r="18" stroke="#ffffff30" />
      <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100"
        style={{ animationDuration: `${ms}ms`, animationDelay: `-${offset}ms` }} />
    </svg>
  );
}

function OpponentSeat({
  opp,
  position,
  active,
  cardBack,
  startedAt,
  durationMs,
  openedLabel,
  closedLabel
}: {
  opp: PublicPlayerView;
  position: SeatSlot;
  active: boolean;
  cardBack: CardBackStyle;
  startedAt?: number;
  durationMs?: number;
  openedLabel: string;
  closedLabel: string;
}) {
  const bot = opp.botProfileId ? getBotById(opp.botProfileId) : undefined;
  return (
    <div className={`oval-seat seat-${position} ${active ? 'active-turn' : ''}`}>
      <div className="seat-card">
        <div className="seat-card-top">
          <div className="clock-avatar">
            <BotAvatar config={bot?.avatar} name={opp.name} size={30} />
            {active && durationMs && <TurnClock key={startedAt} ms={durationMs} start={startedAt} />}
          </div>
          <div className="seat-card-info">
            <span className="seat-name">
              {opp.name.split(' ')[0]}
            </span>
            <div className="seat-stats">
              <span className={`badge ${opp.hasOpened ? 'badge-emerald' : 'badge-muted'}`} style={{ fontSize: '0.52rem', padding: '0.06rem 0.26rem' }}>
                {opp.hasOpened ? openedLabel : closedLabel}
              </span>
              <span><ShoppingCart size={9} style={{ verticalAlign: 'middle' }} />{opp.buysUsed}/{opp.maxBuys}</span>
              <strong style={{ color: '#fbbf24' }}>{opp.totalScore}pt</strong>
            </div>
          </div>
        </div>
      </div>
      <OpponentCardFan count={opp.handCount} cardBack={cardBack} position={position} active={active} />
    </div>
  );
}

export function GameTable() {
  const st = useGameStore();
  const { localGame, onlineView, isOnlineMatch } = st;
  const view = useMemo(() => isOnlineMatch ? onlineView : localGame ? getPlayerView(localGame, 'human') : null,
    [localGame, onlineView, isOnlineMatch]);
  const scoreDialogRef = useRef<HTMLDialogElement>(null);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const finger = useRef<{ id: string; x: number; y: number; preview?: HTMLElement } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => () => { finger.current?.preview?.remove(); }, []);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [hesitationSec, setHesitationSec] = useState(0);
  const [coachDismissedKey, setCoachDismissedKey] = useState<string | null>(null);
  const [showTurnSplash, setShowTurnSplash] = useState(false);
  const prevMyTurnRef = useRef(false);

  const activeTurnPlayer = view?.currentTurnPlayerId;
  const activePhase = view?.phase;
  const activeHandNum = view?.handNumber;
  const activeViewerId = view?.viewerId;
  const activeHandLen = view?.viewerHand.length;
  const isMyTurn = Boolean(view && activeTurnPlayer === activeViewerId && activePhase !== 'HAND_END' && activePhase !== 'MATCH_END');

  // Unmistakable "È IL TUO TURNO!" splash banner + chime when turn switches to human
  useEffect(() => {
    const canAct =
      Boolean(isMyTurn && (activePhase === 'DRAW' || activePhase === 'PLAY' || (activePhase === 'BUY_WINDOW' && view?.buyWindow?.nextTurnPlayerId === activeViewerId)));
    if (canAct && !prevMyTurnRef.current) {
      setShowTurnSplash(true);
      playTone('turn', st.soundOn);
      haptic([20, 35, 20], st.hapticsOn);
      const t = setTimeout(() => setShowTurnSplash(false), 1850);
      prevMyTurnRef.current = true;
      return () => clearTimeout(t);
    }
    if (!canAct) {
      prevMyTurnRef.current = false;
      setShowTurnSplash(false);
    }
  }, [isMyTurn, activePhase, activeViewerId, view?.buyWindow?.nextTurnPlayerId, st.soundOn, st.hapticsOn]);

  // Track hesitation time on human turn for proactive Coach assistance
  useEffect(() => {
    setHesitationSec(0);
    setCoachDismissedKey(null);
    if (!st.autoCoachEnabled || st.rankedMode || !activeViewerId || activeTurnPlayer !== activeViewerId || (activePhase !== 'DRAW' && activePhase !== 'PLAY')) {
      return;
    }
    const iv = setInterval(() => {
      setHesitationSec(Math.floor((Date.now() - useGameStore.getState().turnStartedAt) / 1000));
    }, 1000);
    return () => clearInterval(iv);
  }, [activeTurnPlayer, activePhase, activeHandNum, activeViewerId, activeHandLen, st.autoCoachEnabled, st.rankedMode]);

  const orderedHand = useMemo(() => {
    if (!view) return [];
    const byId = new Map(view.viewerHand.map((c) => [c.id, c]));
    const list: PlayingCard[] = [];
    for (const id of st.handOrder) {
      const c = byId.get(id);
      if (c) { list.push(c); byId.delete(id); }
    }
    for (const c of byId.values()) list.push(c);
    return list;
  }, [view, st.handOrder]);

  const possibleOpenings = useMemo(() => {
    if (!view || view.viewerHasOpened) return [];
    return findPossibleOpenings(view.viewerHand, view.contract, view.rules, 3);
  }, [view]);

  const lockedAfterOpen = Boolean(
    view &&
      view.viewerHasOpened &&
      view.viewerOpenedThisTurn &&
      view.rules.noExtraMeldsOnOpenTurn
  );

  const possibleAttachments = useMemo(() => {
    if (!view || !view.viewerHasOpened || lockedAfterOpen) return [];
    return findPossibleAttachments(view.viewerHand, view.tableMelds, view.rules);
  }, [view, lockedAfterOpen]);

  const possibleSwaps = useMemo(() => {
    if (!view || !view.viewerHasOpened || lockedAfterOpen) return [];
    return findPossibleJokerSwaps(view.viewerHand, view.tableMelds);
  }, [view, lockedAfterOpen]);

  const preTurnTip = useMemo(() => {
    if (!view || !st.autoCoachEnabled || st.rankedMode) return null;
    return buildPreTurnCoachTip(view);
  }, [view, st.autoCoachEnabled, st.rankedMode]);

  const proactiveCoach = useMemo(() => {
    if (!view || !st.autoCoachEnabled || st.rankedMode) return null;
    const alert = detectPlayerDifficulty(view, {
      hesitationSec,
      unopenedTurns: st.unopenedTurns,
      invalidAttempts: st.invalidAttempts,
      selectedCount: st.selectedIds.length
    });
    if (!alert) return null;
    const key = `${view.handNumber}:${view.phase}:${alert.reason}:${view.viewerHand.length}`;
    if (coachDismissedKey === key && alert.urgency !== 'critical') return null;
    return { ...alert, key };
  }, [view, st.autoCoachEnabled, st.rankedMode, st.unopenedTurns, st.invalidAttempts, st.selectedIds.length, hesitationSec, coachDismissedKey]);

  const liveSuggestion = useMemo(() => {
    if (!view || st.rankedMode) return null;
    if (st.tutorHint) return st.tutorHint;
    if (proactiveCoach) return proactiveCoach.suggestion;
    if (st.autoCoachEnabled && isMyTurn && (view.phase === 'DRAW' || view.phase === 'PLAY')) {
      return suggestBestMove(view);
    }
    return null;
  }, [view, st.rankedMode, st.tutorHint, proactiveCoach, st.autoCoachEnabled, isMyTurn]);

  const buyAdvice = useMemo(() => {
    if (!view || !st.autoCoachEnabled || st.rankedMode || view.phase !== 'BUY_WINDOW' || !view.buyWindow) return null;
    if (!view.buyWindow.eligibleBuyers.includes(view.viewerId)) return null;
    return suggestBestMove(view);
  }, [view, st.autoCoachEnabled, st.rankedMode]);

  // Clockwise spatial seat mapping around the oval casino table
  const seatedOpponents = useMemo(() => {
    if (!view) return [];
    const viewerIdx = view.players.findIndex((p) => p.id === view.viewerId);
    const n = view.players.length;
    const ordered: PublicPlayerView[] = [];
    for (let step = 1; step < n; step++) {
      ordered.push(view.players[(viewerIdx + step) % n]!);
    }
    if (ordered.length === 1) return [{ opp: ordered[0]!, position: 'north' as SeatSlot }];
    if (ordered.length === 2) {
      return [
        { opp: ordered[0]!, position: 'west' as SeatSlot },
        { opp: ordered[1]!, position: 'east' as SeatSlot }
      ];
    }
    return [
      { opp: ordered[0]!, position: 'west' as SeatSlot },
      { opp: ordered[1]!, position: 'north' as SeatSlot },
      { opp: ordered[2]!, position: 'east' as SeatSlot }
    ];
  }, [view]);

  const canBuyNow = Boolean(
    view &&
      view.phase === 'BUY_WINDOW' &&
      view.buyWindow &&
      view.buyWindow.eligibleBuyers.includes(view.viewerId) &&
      !view.buyWindow.buyRequests.includes(view.viewerId) &&
      !view.buyWindow.passedBuyers.includes(view.viewerId)
  );
  const canClaimPriority = Boolean(
    view &&
      view.phase === 'BUY_WINDOW' &&
      view.buyWindow &&
      view.buyWindow.nextTurnPlayerId === view.viewerId &&
      !view.buyWindow.turnPlayerPassedPriority
  );

  // Mac keyboard shortcuts: S=Sort, P=Pesca/Draw, C=Compro, Enter=Apri/Cala, Z=Undo
  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        st.sortHand(e.shiftKey ? 'rank' : 'suit');
      } else if (k === 'p') {
        if ((view.phase === 'DRAW' || canClaimPriority) && isMyTurn) {
          st.dispatchGameAction({ type: 'DRAW_STOCK', playerId: view.viewerId });
        }
      } else if (k === 'c') {
        if (canBuyNow) {
          st.dispatchGameAction({ type: 'REQUEST_BUY', playerId: view.viewerId });
        }
      } else if (k === 'z') {
        if (view.canUndoTurn) {
          st.dispatchGameAction({ type: 'RESET_TURN', playerId: view.viewerId });
        }
      } else if (k === 'enter') {
        if (view.phase === 'PLAY' && isMyTurn) {
          if (st.selectedIds.length === 1) {
            st.dispatchGameAction({ type: 'DISCARD', playerId: view.viewerId, cardId: st.selectedIds[0]! });
          } else if (!view.viewerHasOpened && possibleOpenings.length > 0 && st.selectedIds.length === 0) {
            st.dispatchGameAction({
              type: 'OPEN_HAND',
              playerId: view.viewerId,
              groups: possibleOpenings[0]!.map((g) => g.map((c) => c.id))
            });
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, st, canBuyNow, canClaimPriority, isMyTurn, possibleOpenings]);

  useEffect(() => {
    st.stepBotsIfNeeded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.handNumber]);

  if (!view) return null;

  const t = UI_STRINGS[st.locale];
  const contractMeta = CONTRACT_LABELS[view.contract];
  const viewerPublic = view.players.find((p) => p.id === view.viewerId)!;
  const coachCardSet = new Set(liveSuggestion?.cardIds ?? (preTurnTip?.readyToOpen ? preTurnTip.cardIds : []));
  const myDeadwood = handPoints(view.viewerHand, view.rules);
  const mustDrawNow = isMyTurn && (view.phase === 'DRAW' || canClaimPriority);
  const inPlayStep = isMyTurn && view.phase === 'PLAY';
  const currentTurnName = view.players.find((p) => p.id === view.currentTurnPlayerId)?.name.split(' ')[0] ?? '';

  const finishTouch = (touch?: React.Touch) => {
    const drag = finger.current;
    finger.current = null;
    if (!drag?.preview) return;
    drag.preview.remove();
    setDraggedCardId(null);
    if (!touch) return;
    const target = document.elementFromPoint(touch.clientX, touch.clientY);
    const id = target?.closest<HTMLElement>('[data-card-id]')?.dataset.cardId;
    if (id) st.reorderHand(drag.id, id);
    else if (target?.closest('.discard-target') && inPlayStep && orderedHand.some(c => c.id === drag.id)) {
      st.dispatchGameAction({ type: 'DISCARD', playerId: view.viewerId, cardId: drag.id });
    }
  };

  const handleOpenOrMeld = () => {
    if (!inPlayStep) return;
    if (!view.viewerHasOpened) {
      if (possibleOpenings.length > 0 && st.selectedIds.length === 0) {
        st.dispatchGameAction({
          type: 'OPEN_HAND',
          playerId: view.viewerId,
          groups: possibleOpenings[0]!.map((g) => g.map((c) => c.id))
        });
        return;
      }
      if (st.selectedIds.length === 0) {
        st.setToast('Seleziona le carte per l’apertura');
        return;
      }
      let groups: string[][] = [st.selectedIds];
      if ((view.contract === 'TWO_PAIR' && st.selectedIds.length === 4) || (view.contract === 'FULL_HOUSE' && st.selectedIds.length === 5)) {
        const byRank = new Map<number, string[]>();
        for (const id of st.selectedIds) {
          const card = view.viewerHand.find((c) => c.id === id);
          const rk = card?.rank ?? -1;
          const arr = byRank.get(rk) ?? [];
          arr.push(id);
          byRank.set(rk, arr);
        }
        const vals = Array.from(byRank.values());
        if (vals.length === 2) groups = vals;
      } else if (view.contract === 'HAND_CLOSE' && possibleOpenings.length > 0) {
        groups = possibleOpenings[0]!.map((g) => g.map((c) => c.id));
      }
      st.dispatchGameAction({ type: 'OPEN_HAND', playerId: view.viewerId, groups });
    } else {
      if (st.selectedIds.length >= 3) {
        st.dispatchGameAction({ type: 'PLAY_MELD', playerId: view.viewerId, cardIds: st.selectedIds });
      } else if (st.selectedIds.length > 0) {
        const match = possibleAttachments.find((a) => st.selectedIds.includes(a.cardId));
        if (match) {
          st.dispatchGameAction({
            type: 'ATTACH_CARDS',
            playerId: view.viewerId,
            meldId: match.meldId,
            cardIds: [match.cardId]
          });
        } else {
          st.setToast('Seleziona almeno 3 carte per calare o 1 carta compatibile da legare');
        }
      }
    }
  };

  const handleMeldClick = (meld: TableMeld) => {
    if (!inPlayStep || !view.viewerHasOpened) return;
    if (st.selectedIds.length > 0) {
      if (st.selectedIds.length === 1) {
        const swap = possibleSwaps.find(
          (s) => s.meldId === meld.id && s.replacementCardId === st.selectedIds[0]
        );
        if (swap) {
          st.dispatchGameAction({
            type: 'REPLACE_JOKER',
            playerId: view.viewerId,
            meldId: swap.meldId,
            jokerCardId: swap.jokerCardId,
            replacementCardId: swap.replacementCardId
          });
          return;
        }
      }
      st.dispatchGameAction({
        type: 'ATTACH_CARDS',
        playerId: view.viewerId,
        meldId: meld.id,
        cardIds: st.selectedIds
      });
    } else {
      const autoSwap = possibleSwaps.find((s) => s.meldId === meld.id);
      if (autoSwap) {
        st.dispatchGameAction({
          type: 'REPLACE_JOKER',
          playerId: view.viewerId,
          meldId: autoSwap.meldId,
          jokerCardId: autoSwap.jokerCardId,
          replacementCardId: autoSwap.replacementCardId
        });
      }
    }
  };

  const handleDiscard = () => {
    if (!inPlayStep) return;
    if (st.selectedIds.length !== 1) {
      st.setToast('Seleziona una sola carta da scartare');
      return;
    }
    st.dispatchGameAction({
      type: 'DISCARD',
      playerId: view.viewerId,
      cardId: st.selectedIds[0]!
    });
  };

  const selectedSingleCard =
    st.selectedIds.length === 1 ? view.viewerHand.find((c) => c.id === st.selectedIds[0]) : undefined;

  return (
    <div className="table-shell felt-surface">
      {/* Compact Top Bar */}
      <header className="table-topbar">
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label="Torna alla lobby"
          onClick={() => st.quitToLobby()}
        >
          <ArrowLeft size={18} />
        </button>

        <div className="contract-banner">
          <div className="contract-title">
            {`Mano ${view.handNumber}/${view.totalHands} • ${st.locale === 'it' ? contractMeta.it : contractMeta.en}`}
          </div>
          <div className="hand-dots" aria-label={`Progresso mani ${view.handNumber} su ${view.totalHands}`}>
            {Array.from({ length: view.totalHands }).map((_, i) => (
              <span
                key={i}
                className={`hand-dot ${i + 1 < view.handNumber ? 'done' : i + 1 === view.handNumber ? 'current' : ''}`}
              />
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
          <button className="btn coach-switch" aria-label="Coach automatico"
            aria-pressed={st.autoCoachEnabled && !st.rankedMode} disabled={st.rankedMode}
            onClick={() => {
              st.dismissTutorHint();
              st.setPref('autoCoachEnabled', !st.autoCoachEnabled);
            }}>Coach {st.autoCoachEnabled && !st.rankedMode ? 'ON' : 'OFF'}</button>
          <button
            type="button"
            className="btn btn-ghost pace-btn"
            style={{ padding: '0.2rem 0.45rem', fontSize: '0.68rem', minBlockSize: 30 }}
            aria-label="Velocità di gioco"
            onClick={() => {
              const order = ['REALISTIC', 'RELAXED', 'FAST'] as const;
              const next = order[(order.indexOf(st.gamePace) + 1) % order.length]!;
              st.setPref('gamePace', next);
              st.setToast(
                next === 'REALISTIC'
                  ? 'Ritmo intelligente: 7–10s turni rapidi, 12–15s ragionati'
                  : next === 'RELAXED'
                    ? 'Ritmo: Medio (5–9s)'
                    : 'Ritmo: Rapido (2–4s)'
              );
            }}
          >
            {st.gamePace === 'REALISTIC' ? '🧠 Reale (7–15s)' : st.gamePace === 'RELAXED' ? '⚖️ Medio' : '⚡ Rapido'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Suggerimento Tutor"
            disabled={st.rankedMode}
            onClick={() => (st.tutorHint ? st.dismissTutorHint() : st.requestTutorHint())}
          >
            <Lightbulb size={18} color={liveSuggestion ? '#38bdf8' : undefined} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Tabellone punteggi"
            onClick={() => scoreDialogRef.current?.showModal()}
          >
            <Trophy size={18} color="#fbbf24" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={st.soundOn ? 'Disattiva audio' : 'Attiva audio'}
            onClick={() => st.setPref('soundOn', !st.soundOn)}
          >
            {st.soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </header>

      {/* Oval / Circular Casino Table Stage */}
      <main className="casino-stage">
        <div className="casino-oval-felt" aria-hidden="true">
          <span className="clockwise-hint">↻ Senso orario</span>
        </div>

        {/* Opponent Seats Positioned Around the Circle */}
        <section className="oval-seats-layer" aria-label="Giocatori intorno al tavolo">
          {seatedOpponents.map(({ opp, position }) => {
            const active = view.currentTurnPlayerId === opp.id && view.phase !== 'HAND_END' && view.phase !== 'MATCH_END';
            const act = st.botActivity?.playerId === opp.id ? st.botActivity : undefined;
            return (
              <OpponentSeat
                key={opp.id}
                opp={opp}
                position={position}
                active={st.botActivity ? Boolean(act) : active && !canBuyNow}
                cardBack={st.cardBack}
                startedAt={act?.startedAt}
                durationMs={act?.durationMs ?? view.rules.turnTimeoutSec * 1000}
                openedLabel={t.opened ?? 'APERTO'}
                closedLabel={t.closed ?? 'NON APERTO'}
              />
            );
          })}
        </section>

        {/* Center Arena: Large Opened Melds Front-and-Center + Compact Tucked Side Piles */}
        <div className="oval-center">
          {/* Live Last Move Action Feed */}
          {st.lastTableAction && !view.players.some(p => p.isBot && p.id === st.lastTableAction?.playerId) && (
            <div className="action-feed-pill" aria-live="polite">
              🎯 {st.lastTableAction.summary}
            </div>
          )}

          <div className="oval-board-grid">
            {/* Prominent Front-and-Center Opened Melds */}
            <div className="melds-showcase" aria-label="Combinazioni sul tavolo">
              {view.tableMelds.length === 0 ? (
                <div className="melds-empty-hint">
                  <div className="contract-hint-pill">
                    {t.openingRequired} {t.hand} {view.handNumber}:{' '}
                    <strong>{st.locale === 'it' ? contractMeta.descIt : contractMeta.descEn}</strong>
                  </div>
                  <p className="melds-empty-sub">
                    {st.locale === 'it'
                      ? 'Le carte calate dai giocatori appariranno qui in grande al centro del tavolo.'
                      : 'Opened melds will appear large and centered here on the felt.'}
                  </p>
                </div>
              ) : (
                view.tableMelds.map((m) => {
                  const owner = view.players.find((p) => p.id === m.ownerId)?.name ?? '';
                  const isAttachTarget =
                    view.viewerHasOpened &&
                    !lockedAfterOpen &&
                    inPlayStep &&
                    (possibleAttachments.some((a) =>
                      a.meldId === m.id &&
                      (st.selectedIds.includes(a.cardId) || (st.selectedIds.length === 0 && !a.card.isJoker))
                    ) ||
                      possibleSwaps.some((s) => s.meldId === m.id));
                  return (
                    <div
                      key={m.id}
                      className={`meld-group ${isAttachTarget ? 'attachable' : ''}`}
                      onClick={() => handleMeldClick(m)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleMeldClick(m); }}
                      aria-label={`Combinazione di ${owner}`}
                    >
                      <div className="meld-header-row">
                        <span className="meld-owner">
                          {owner.split(' ')[0]} • {m.kind === 'PAIR' ? 'Coppia' : m.kind === 'SET' ? 'Tris/Poker' : 'Scala'}
                        </span>
                        {isAttachTarget && <span className="meld-attach-badge">+ Lega qui</span>}
                      </div>
                      <div className="meld-cards">
                        {m.cards.map((slot) => (
                          <CardView key={slot.card.id} card={slot.card} meld colorblind={st.colorblind} />
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Compact Tucked-Aside Stock & Discard Dock */}
            <aside className="side-piles-dock" aria-label={`${t.drawStock} e ${t.drawDiscard}`}>
              <div className="pile-slot">
                <button
                  type="button"
                  className={`pile-btn ${mustDrawNow ? 'pulse-gold' : ''}`}
                  aria-label={`Pesca dal mazzo (${view.stockCount} carte)`}
                  disabled={!mustDrawNow}
                  onClick={() => st.dispatchGameAction({ type: 'DRAW_STOCK', playerId: view.viewerId })}
                >
                  <CardBack style={st.cardBack} small badge={view.stockCount} />
                  {mustDrawNow && <span className="pile-draw-tag">{st.locale === 'it' ? 'PESCA QUI' : 'DRAW'}</span>}
                </button>
                <span className="pile-label">{t.drawStock} <span className="kbd-hint">P</span></span>
              </div>

              <div className="pile-slot">
                <button type="button"
                  className={`pile-btn discard-target ${mustDrawNow && view.discardTop ? 'pulse-gold' : ''} ${inPlayStep && (draggedCardId || st.selectedIds.length === 1) ? 'drop-ready' : ''}`}
                  aria-label={inPlayStep ? 'Scarta la carta selezionata' : 'Pesca dagli scarti'}
                  disabled={inPlayStep ? !draggedCardId && st.selectedIds.length !== 1 : !mustDrawNow || !view.discardTop}
                  onClick={() => inPlayStep ? handleDiscard() : st.dispatchGameAction({ type: 'DRAW_DISCARD', playerId: view.viewerId })}
                  onDragOver={e => { if (inPlayStep && draggedCardId) e.preventDefault(); }}
                  onDrop={e => {
                    e.preventDefault();
                    if (inPlayStep && draggedCardId) st.dispatchGameAction({ type: 'DISCARD', playerId: view.viewerId, cardId: draggedCardId });
                    setDraggedCardId(null);
                  }}>
                  {view.discardTop
                    ? <CardView key={view.discardTop.id} staticFace card={view.discardTop} small colorblind={st.colorblind} />
                    : <span className="discard-empty">Vuoto</span>}
                  {inPlayStep && (draggedCardId || st.selectedIds.length === 1) && <span className="pile-draw-tag">SCARTA</span>}
                </button>
                <span className="pile-label">{t.drawDiscard} ({view.discardCount})</span>
              </div>
            </aside>
          </div>
        </div>

        {/* Unmistakable Center-Screen "È IL TUO TURNO!" Announcement */}
        {showTurnSplash && (
          <div className="turn-splash-overlay" aria-live="assertive" role="alert">
            <div className="turn-splash-card">
              <div className="turn-splash-title">{t.yourTurn}</div>
              <div className="turn-splash-sub">
                {mustDrawNow
                  ? `1. Pesca dal ${t.drawStock} o dagli ${t.drawDiscard}`
                  : '2. Cala le combinazioni • 3. Scarta 1 carta'}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating COMPRO! Banner with Direct Coach Verdict */}
      {canBuyNow && view.buyWindow && (
        <div className="buy-banner" role="alertdialog" aria-label="Finestra per comprare la carta">
          <CardView card={view.buyWindow.card} small colorblind={st.colorblind} />
          <div style={{ flex: 1, minInlineSize: 0 }}>
            <div style={{ fontWeight: 800, color: '#fef3c7', fontSize: '0.92rem' }}>
              COMPRO {formatCard(view.buyWindow.card)}!
            </div>
            <div style={{ fontSize: '0.7rem', color: '#fde68a' }}>
              +{view.rules.buyPenaltyCards} carta penalità • {st.buySecondsLeft.toFixed(1)}s • {view.viewerBuysUsed}/{view.rules.maxBuysPerHand}
            </div>
            {buyAdvice && (
              <div style={{ fontSize: '0.68rem', fontWeight: 800, marginTop: 2, color: buyAdvice.kind === 'BUY' ? '#4edea3' : '#e2e8f0' }}>
                {buyAdvice.kind === 'BUY'
                  ? `👍 CONSIGLIO: Compra! ${buyAdvice.reasonIt}`
                  : '✋ CONSIGLIO: Lascia stare (non serve ora)'}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => st.dispatchGameAction({ type: 'REQUEST_BUY', playerId: view.viewerId })}
          >
            COMPRO! <span className="kbd-hint">C</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => st.dispatchGameAction({ type: 'PASS_BUY', playerId: view.viewerId })}
          >
            Passo
          </button>
        </div>
      )}

      {/* Player Hand Dock (Glows Gold when it's YOUR turn!) */}
      <footer className={`hand-dock ${isMyTurn ? 'my-turn-active' : 'not-my-turn'}`}>
        {/* Turn Header + 3-Step Visual Guide + Friendly Coach Bar */}
        <div className="hand-dock-top-row">
          <div className="turn-guide-row">
            {(isMyTurn || canBuyNow) && !st.botActivity && (
              <TurnClock key={view.handNumber + ':' + view.phase}
                ms={canBuyNow ? view.rules.buyWindowMs : view.rules.turnTimeoutSec * 1000} />
            )}
            <span className={`turn-pill ${isMyTurn ? 'mine' : 'waiting'}`}>
              {isMyTurn ? `🟢 ${t.yourTurn}` : `⏳ ${t.waitingTurn} ${currentTurnName}…`}
            </span>

            {isMyTurn && (
              <div className="step-tracker" aria-label="Fasi del turno">
                <span className={`step-chip ${mustDrawNow ? 'now' : 'done'}`}>① Pesca</span>
                <span className={`step-chip ${inPlayStep && !lockedAfterOpen && (possibleOpenings.length > 0 || possibleAttachments.length > 0) ? 'now' : lockedAfterOpen ? 'done' : inPlayStep ? 'opt' : ''}`}>
                  {lockedAfterOpen ? '② Aperto ✓ (altre giocate dal 2° giro)' : '② Apri/Cala'}
                </span>
                <span className={`step-chip ${inPlayStep ? 'now' : ''}`}>③ Scarta 1</span>
              </div>
            )}
          </div>

          {/* Always-On Friendly Coach Bar */}
          {!st.rankedMode && (st.tutorHint || proactiveCoach || (st.autoCoachEnabled && (liveSuggestion || preTurnTip))) && (
            <div className={`coach-bar ${proactiveCoach?.urgency === 'critical' ? 'coach-critical' : isMyTurn ? 'coach-active' : ''}`} role="status">
              <div className="coach-bar-text">
                {isMyTurn && liveSuggestion ? (
                  <>
                    <strong>🧭 Coach:</strong>{' '}
                    {proactiveCoach && !st.tutorHint ? (
                      <span>{proactiveCoach.headlineIt} — <em>{liveSuggestion.titleIt}</em></span>
                    ) : (
                      <span>{liveSuggestion.titleIt} ({liveSuggestion.reasonIt})</span>
                    )}
                  </>
                ) : st.tutorHint ? (
                  <><strong>💡 {st.tutorHint.titleIt}:</strong> {st.tutorHint.reasonIt}</>
                ) : (
                  <><strong>🧭 Coach:</strong> {preTurnTip?.statusIt}</>
                )}
              </div>
              {isMyTurn && liveSuggestion && liveSuggestion.kind !== 'PASS_BUY' && (
                <button
                  type="button"
                  className="btn btn-gold coach-exec-btn"
                  onClick={() => st.applyTutorSuggestion(liveSuggestion)}
                >
                  {liveSuggestion.kind === 'OPEN'
                    ? 'Apri ✨'
                    : liveSuggestion.kind === 'DRAW_STOCK'
                      ? 'Pesca ✨'
                      : liveSuggestion.kind === 'DRAW_DISCARD'
                        ? `Prendi ${t.drawDiscard} ✨`
                        : liveSuggestion.kind === 'DISCARD'
                          ? 'Scarta consigliata ✨'
                          : 'Fallo per me ✨'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quick Status + Sort Row */}
        <div className="action-bar hand-dock-status-bar">
          <span className={`badge ${viewerPublic.hasOpened ? 'badge-emerald' : 'badge-muted'}`}>
            {viewerPublic.hasOpened ? `${t.opened} ✓` : t.closed}
          </span>
          <span className="badge badge-gold">
            Totale: {viewerPublic.totalScore} pt • Mano: {myDeadwood} pt
          </span>
          <span className="badge badge-muted">
            {t.buysLabel}: {viewerPublic.buysUsed}/{viewerPublic.maxBuys}
          </span>
          <button type="button" className="btn btn-ghost" onClick={() => st.sortHand('suit')}>
            <ArrowUpDown size={13} /> Seme <span className="kbd-hint">S</span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => st.sortHand('rank')}>
            Valore
          </button>
          {view.canUndoTurn && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => st.dispatchGameAction({ type: 'RESET_TURN', playerId: view.viewerId })}
            >
              <RotateCcw size={13} /> Annulla <span className="kbd-hint">Z</span>
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setEmoteOpen((o) => !o)} aria-label="Reazioni rapide">
            😀
          </button>
        </div>

        {emoteOpen && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.4rem' }}>
            {QUICK_EMOTES.map((em) => (
              <button
                key={em}
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: '1.1rem', padding: '0.2rem 0.55rem' }}
                onClick={() => {
                  st.sendOnlineEmote(em);
                  setEmoteOpen(false);
                }}
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* Player Cards Strip */}
        <div className="hand-scroll" onDragEnd={() => setDraggedCardId(null)}>
          <div className="hand-cards-strip"
            onTouchStart={e => {
              suppressClick.current = false;
              const id = (e.target as HTMLElement).closest<HTMLElement>('[data-card-id]')?.dataset.cardId;
              const t = e.touches[0];
              if (e.touches.length !== 1) return finishTouch();
              if (id && t) finger.current = { id, x: t.clientX, y: t.clientY };
            }}
            onTouchMove={e => {
              const d = finger.current;
              const t = e.touches[0];
              if (!d || !t) return;
              if (!d.preview) {
                if (Math.hypot(t.clientX - d.x, t.clientY - d.y) < 10) return;
                const src = (e.target as HTMLElement).closest<HTMLElement>('[data-card-id]');
                if (!src) return;
                suppressClick.current = true;
                d.preview = src.cloneNode(true) as HTMLElement;
                d.preview.removeAttribute('data-card-id');
                d.preview.setAttribute('aria-hidden', 'true');
                d.preview.tabIndex = -1;
                d.preview.className = 'playing-card drag-preview';
                document.body.appendChild(d.preview);
                setDraggedCardId(d.id);
              }
              d.preview.style.left = t.clientX + 'px';
              d.preview.style.top = t.clientY + 'px';
            }}
            onTouchCancel={() => finishTouch()}
            onTouchEnd={e => finishTouch(e.changedTouches[0])}>
            {orderedHand.map((card) => {
              const isCoachCard = coachCardSet.has(card.id);
              return (
                <CardView
                  key={card.id}
                  cardId={card.id}
                  card={card}
                  colorblind={st.colorblind}
                  selected={st.selectedIds.includes(card.id)}
                  tutorHighlight={isCoachCard}
                  coachBadge={isCoachCard && !st.selectedIds.includes(card.id)}
                  onClick={() => { if (!suppressClick.current) st.toggleCardSelect(card.id); suppressClick.current = false; }}
                  draggable={!window.matchMedia('(pointer: coarse)').matches}
                  onDragStart={() => setDraggedCardId(card.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedCardId) st.reorderHand(draggedCardId, card.id);
                    setDraggedCardId(null);
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Direct Action Buttons */}
        <div className="action-bar hand-dock-play-bar" style={{ paddingBottom: '0.15rem' }}>
          {mustDrawNow ? (
            <>
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => st.dispatchGameAction({ type: 'DRAW_STOCK', playerId: view.viewerId })}
              >
                Pesca dal {t.drawStock} <span className="kbd-hint">P</span>
              </button>
              {view.discardTop && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => st.dispatchGameAction({ type: 'DRAW_DISCARD', playerId: view.viewerId })}
                >
                  Prendi {formatCard(view.discardTop)} dagli {t.drawDiscard}
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className={possibleOpenings.length > 0 && !view.viewerHasOpened ? 'btn btn-gold' : 'btn btn-primary'}
                disabled={!inPlayStep || lockedAfterOpen}
                onClick={handleOpenOrMeld}
              >
                {lockedAfterOpen
                  ? 'Aperto ✓ (cala dal 2° giro)'
                  : !view.viewerHasOpened
                    ? possibleOpenings.length > 0
                      ? `${t.openCta} ✨`
                      : t.openCta
                    : st.selectedIds.length >= 3
                      ? t.meldCta
                      : t.attachCta}
                <span className="kbd-hint">↵</span>
              </button>

              <button
                type="button"
                className="btn btn-danger"
                disabled={!inPlayStep || st.selectedIds.length !== 1}
                onClick={handleDiscard}
              >
                {selectedSingleCard ? `Scarta ${formatCard(selectedSingleCard)}` : 'Scarta'}
              </button>
            </>
          )}

          {view.phase === 'HAND_END' && !st.isOnlineMatch && (
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => st.dispatchGameAction({ type: 'START_NEXT_HAND' })}
            >
              Prossima Mano ({view.handNumber + 1}/{view.totalHands}) →
            </button>
          )}
        </div>
      </footer>

      {/* Scoreboard Dialog */}
      <dialog ref={scoreDialogRef} className="modal-dialog" aria-labelledby="score-title">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h2 id="score-title" style={{ margin: 0, color: '#fbbf24' }}>Tabellone Punteggi</h2>
          <button type="button" className="btn btn-ghost" onClick={() => scoreDialogRef.current?.close()}>
            Chiudi
          </button>
        </div>
        <table className="score-table">
          <thead>
            <tr>
              <th scope="col">Giocatore</th>
              {view.handHistory.map((h) => (
                <th key={h.handNumber} scope="col">M{h.handNumber}</th>
              ))}
              <th scope="col">Totale</th>
            </tr>
          </thead>
          <tbody>
            {view.players.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.name}</strong> {p.eliminated ? '❌' : ''}</td>
                {view.handHistory.map((h) => {
                  const e = h.entries.find((x) => x.playerId === p.id);
                  return (
                    <td key={h.handNumber}>
                      {e ? (
                        <span style={{ color: e.closed ? '#4edea3' : undefined, fontWeight: e.closed ? 700 : 400 }}>
                          {e.deltaPoints > 0 ? `+${e.deltaPoints}` : e.deltaPoints}
                          {e.closedInHand ? '×2' : ''}
                        </span>
                      ) : '—'}
                    </td>
                  );
                })}
                <td><strong style={{ color: '#fbbf24' }}>{p.totalScore}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.8rem' }}>
          Seed replay: <code>{view.seed}</code> • Chi ha meno punti vince!
        </p>
      </dialog>

      {/* Hand End / Match End Overlay Banner */}
      {(view.phase === 'HAND_END' || view.phase === 'MATCH_END') && view.lastHandSummary && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 55,
            background: 'rgba(3, 14, 10, 0.78)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Riepilogo mano"
        >
          <div className="glass-panel hand-end-panel" style={{ width: 'min(520px, 100%)', padding: '1.25rem' }}>
            <h2 style={{ margin: '0 0 0.25rem', color: '#fbbf24' }}>
              {view.phase === 'MATCH_END'
                ? `🏆 Vince ${view.players.find((p) => p.id === view.winnerId)?.name ?? '—'}!`
                : `Fine Mano ${view.lastHandSummary.handNumber}/${view.totalHands}`}
            </h2>
            <p style={{ margin: '0 0 0.9rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              {view.lastHandSummary.closedInHand
                ? 'Chiusura IN MANO! I punti degli avversari sono raddoppiati (2×)!'
                : view.lastHandSummary.stalemate
                  ? 'Mazzo esaurito: punteggi calcolati sulle carte rimaste.'
                  : `Ha chiuso ${view.players.find((p) => p.id === view.lastHandSummary?.closerId)?.name ?? ''}.`}
            </p>
            <table className="score-table" style={{ marginBottom: '1rem' }}>
              <thead>
                <tr>
                  <th scope="col">Giocatore</th>
                  <th scope="col">Apertura</th>
                  <th scope="col">Mano</th>
                  <th scope="col">Totale</th>
                </tr>
              </thead>
              <tbody>
                {view.lastHandSummary.entries
                  .slice()
                  .sort((a, b) => a.totalAfter - b.totalAfter)
                  .map((e) => (
                    <tr key={e.playerId}>
                      <td><strong>{e.name}</strong></td>
                      <td>{e.opened ? '✓' : '+50'}</td>
                      <td style={{ color: e.deltaPoints <= 0 ? '#4edea3' : '#fda4af', fontWeight: 700 }}>
                        {e.deltaPoints > 0 ? `+${e.deltaPoints}` : e.deltaPoints}
                      </td>
                      <td><strong style={{ color: '#fbbf24' }}>{e.totalAfter}</strong></td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <div className="cta-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={() => st.quitToLobby()}>
                Lobby
              </button>
              {view.phase === 'HAND_END' && !st.isOnlineMatch && (
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => st.dispatchGameAction({ type: 'START_NEXT_HAND' })}
                >
                  Inizia Mano {view.handNumber + 1} →
                </button>
              )}
              {view.phase === 'MATCH_END' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => st.startOfflineMatch({ quick: view.totalHands === 4 })}
                >
                  Rivincita
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
