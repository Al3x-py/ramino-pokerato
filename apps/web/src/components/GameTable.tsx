import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowLeft,
  ArrowUpDown,
  Lightbulb,
  Maximize2,
  Minimize2,
  RotateCcw,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import {
  CONTRACT_LABELS,
  getCasinoTableById,
  getHandWinBonus,
  getLevelWinBonus,
  UI_STRINGS,
  type PlayingCard,
  type Rank,
  type Suit,
  type TableMeld
} from '@ramino/shared';
import {
  buildPreTurnCoachTip,
  detectPlayerDifficulty,
  findPlayableHandMeldCardIds,
  findPossibleAttachments,
  findPossibleJokerSwaps,
  findPossibleOpenings,
  formatCard,
  getPlayerView,
  RANK_LABELS,
  suggestBestMove,
  SUIT_SYMBOLS,
  validateAttach,
  validateTableMeld,
  type PublicPlayerView
} from '@ramino/engine';
import { getBotById } from '@ramino/bots';
import { useGameStore } from '../store';
import { haptic, playTone } from '../audio';
import { BotAvatar } from './BotAvatar';
import { CardBack, CardView, type CardBackStyle } from './CardView';
import { MatchRewardCard } from './MatchRewardCard';
import { TableFlightLayer } from './TableFlightLayer';

import './PokerSweep.css';

// Keeps completed 4-card natural Pokers grouped compactly on the table with edge peeks behind the last card.
const PokerStacksCluster = memo(function PokerStacksCluster({
  melds,
  label,
  players,
  colorMap,
  colorblind,
  onInspect
}: {
  melds: TableMeld[];
  label: string;
  players: PublicPlayerView[];
  colorMap: Map<string, string>;
  colorblind: boolean;
  onInspect: (meldId: string) => void;
}) {
  if (melds.length === 0) return null;
  const visibleMelds = melds.slice(-2);
  return (
    <div className="poker-stacks-cluster" data-testid="poker-stacks-cluster" aria-label={`${label}: ${melds.length}`}>
      <span className="poker-stacks-label" data-testid="cleared-pokers-pill" title="Poker chiusi">×{melds.length}</span>
      <div className="poker-stacks-row">
        {visibleMelds.map((m) => {
          const owner = players.find((p) => p.id === m.ownerId)?.name ?? '';
          const ownerColor = colorMap.get(m.ownerId) ?? '#fbbf24';
          const rankLbl = RANK_LABELS[(m.cards[0]?.asRank ?? 2) as Rank];
          return (
            <button
              key={m.id}
              type="button"
              className="poker-stack-group"
              data-testid="poker-stack"
              data-poker-stack-id={m.id}
              onClick={() => onInspect(m.id)}
              aria-label={`Poker di ${rankLbl} di ${owner} (4 carte)`}
              title={`${owner} · Poker di ${rankLbl}`}
            >
              <span className="meld-owner-pip" style={{ backgroundColor: ownerColor }} aria-hidden="true" />
              <span className="poker-stack-cards">
                {m.cards.map((slot) => (
                  <CardView key={slot.card.id} card={slot.card} meld staticFace colorblind={colorblind} />
                ))}
              </span>
              <span className="poker-stack-badge" aria-hidden="true">×{m.cards.length}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

type SeatSlot = 'north' | 'west' | 'east';

const SEAT_COLORS = {
  human: '#fbbf24',
  west: '#38bdf8',
  north: '#f472b6',
  east: '#a78bfa'
} as const;

function meldKindLabel(kind: TableMeld['kind'], count: number): string {
  if (kind === 'PAIR') return 'Coppia';
  if (kind === 'SET') return count >= 4 ? 'Poker' : 'Tris';
  return 'Scala';
}

interface MeldGridLayout {
  cardW: number;
  cardH: number;
  gap: number;
  steps: number[];
}

/**
 * Computes the largest readable card dimensions so EVERY table meld fits
 * inside boxW x boxH with ZERO scrollbars, ZERO clipping, and ZERO overlap.
 */
function solveMeldGrid(melds: readonly TableMeld[], boxW: number, boxH: number): MeldGridLayout {
  if (melds.length === 0 || boxW <= 0 || boxH <= 0) {
    return { cardW: 54, cardH: 76, gap: 6, steps: [] };
  }
  const count = melds.length;
  const maxW =
    boxH < 230
      ? count <= 3 ? 56 : count <= 6 ? 45 : count <= 9 ? 38 : 32
      : boxW >= 800 && boxH >= 320
        ? count <= 3 ? 86 : count <= 6 ? 68 : count <= 9 ? 54 : 46
        : count <= 3 ? 72 : count <= 6 ? 58 : count <= 9 ? 48 : 42;
  const availW = Math.max(120, boxW - 10);
  const availH = Math.max(54, boxH - 8);
  const gap = boxH < 230 ? 4 : 7;
  const groupPadX = 6;
  const groupPadY = 6;

  for (let cardW = maxW; cardW >= 16; cardW--) {
    const cardH = Math.round(cardW * 1.38);
    const steps: number[] = [];
    const widths: number[] = [];
    let fitsWidth = true;

    for (const m of melds) {
      const n = Math.max(1, m.cards.length);
      if (n === 1) {
        steps.push(cardW);
        widths.push(cardW + groupPadX);
        continue;
      }
      const alpha = n >= 9 ? 0.33 : n >= 6 ? 0.40 : 0.50;
      let step = Math.max(Math.min(13, cardW - 3), Math.round(cardW * alpha));
      if (cardW + (n - 1) * step + groupPadX > availW) {
        step = Math.floor((availW - groupPadX - cardW) / (n - 1));
      }
      const minStep = Math.min(9, Math.max(5, Math.floor((availW - groupPadX - cardW) / (n - 1))));
      if (step < minStep) {
        fitsWidth = false;
        break;
      }
      steps.push(step);
      widths.push(cardW + (n - 1) * step + groupPadX);
    }
    if (!fitsWidth) continue;

    let rows = 1;
    let curW = 0;
    for (const mw of widths) {
      if (curW === 0) {
        curW = mw;
      } else if (curW + gap + mw <= availW) {
        curW += gap + mw;
      } else {
        rows += 1;
        curW = mw;
      }
    }

    const totalH = rows * (cardH + groupPadY) + (rows - 1) * gap;
    if (totalH <= availH) {
      return { cardW, cardH, gap, steps };
    }
  }

  // Ultra-crowded fallback: guarantee totalH <= availH with zero overflow
  const cardW = 16;
  const fallbackGap = 3;
  const steps = melds.map((m) => {
    const n = Math.max(1, m.cards.length);
    if (n === 1) return cardW;
    return Math.max(6, Math.min(10, Math.floor((availW - groupPadX - cardW) / (n - 1))));
  });
  let rows = 1;
  let curW = 0;
  for (let i = 0; i < melds.length; i++) {
    const n = Math.max(1, melds[i]!.cards.length);
    const mw = cardW + (n - 1) * steps[i]! + groupPadX;
    if (curW === 0) curW = mw;
    else if (curW + fallbackGap + mw <= availW) curW += fallbackGap + mw;
    else { rows += 1; curW = mw; }
  }
  const cardH = Math.max(20, Math.floor((availH - (rows - 1) * fallbackGap) / rows) - 4);
  return { cardW, cardH, gap: fallbackGap, steps };
}

function getMeldExtensionHints(meld: TableMeld): string[] {
  const hints: string[] = [];
  if (meld.kind === 'RUN' || meld.kind === 'POKER_STRAIGHT') {
    const suit = meld.kind === 'RUN' ? meld.cards.find((s) => s.asSuit)?.asSuit ?? null : null;
    const suitLabel = suit ? SUIT_SYMBOLS[suit] : 'qualsiasi seme';
    const ranks = meld.cards.map((s) => s.asRank);
    const minR = Math.min(...ranks);
    const maxR = Math.max(...ranks);
    if (minR > 1) {
      const lowLabel = minR - 1 === 1 ? 'A' : RANK_LABELS[(minR - 1) as Rank] ?? String(minR - 1);
      hints.push(`${lowLabel}${suit ? suitLabel : ''}`);
    }
    if (maxR < 14) {
      const highLabel = RANK_LABELS[(maxR + 1) as Rank] ?? String(maxR + 1);
      hints.push(`${highLabel}${suit ? suitLabel : ''}`);
    }
  } else {
    const rank = meld.cards.find((s) => !s.card.isJoker)?.asRank ?? meld.cards[0]?.asRank;
    if (rank) {
      const rLabel = RANK_LABELS[rank as Rank] ?? String(rank);
      const usedSuits = new Set<Suit>(
        meld.cards.filter((s) => !s.card.isJoker && s.card.suit).map((s) => s.card.suit!)
      );
      for (const s of ['S', 'H', 'D', 'C'] as const) {
        if (!usedSuits.has(s)) hints.push(`${rLabel}${SUIT_SYMBOLS[s]}`);
      }
    }
  }
  return hints;
}

/**
 * Sleek stacked mini-deck + numeric counter replacing wide 9-card opponent fan.
 */
const OpponentMiniDeck = memo(function OpponentMiniDeck({
  count,
  cardBack,
  active
}: {
  count: number;
  cardBack: CardBackStyle;
  active: boolean;
}) {
  const src = cardBack === 'royal' ? '/assets/card-back-royal.png' : '/assets/card-back-crimson.svg';
  return (
    <div className={`opp-mini-deck ${active ? 'active' : ''}`} aria-label={`${count} carte coperte`}>
      <span className="opp-mini-stack" aria-hidden="true">
        <img src={src} alt="" className="opp-mini-card back-2" />
        <img src={src} alt="" className="opp-mini-card back-1" />
        <img src={src} alt="" className="opp-mini-card front" />
      </span>
      <span className="opp-mini-count">{count}</span>
    </div>
  );
});

const BuyCountdown = memo(function BuyCountdown({ deadlineAt }: { deadlineAt: number | null }) {
  const [sec, setSec] = useState(() =>
    deadlineAt ? Math.max(0, (deadlineAt - Date.now()) / 1000) : 0
  );
  useEffect(() => {
    if (!deadlineAt) {
      setSec(0);
      return;
    }
    const tick = () => setSec(Math.max(0, (deadlineAt - Date.now()) / 1000));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [deadlineAt]);
  return <>{sec.toFixed(1)}s</>;
});

function TurnClock({ ms, start }: { ms: number; start?: number }) {
  // Keep one clock mounted across all decisions of a bot turn. No store updates on animation frames.
  const [offset] = useState(() => start ? Math.max(0, Date.now() - start) : 0);
  const [seconds, setSeconds] = useState(Math.ceil((ms - offset) / 1000));
  useEffect(() => {
    const end = Date.now() + ms - offset;
    let timer: number;
    function tick() {
      const remaining = Math.max(0, end - Date.now());
      setSeconds(Math.ceil(remaining / 1000));
      if (remaining > 0) timer = window.setTimeout(tick, remaining % 1000 || 1000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [ms, offset]);
  return (
    <svg className="turn-clock" viewBox="0 0 40 40" role="img" aria-label={`Tempo di gioco: ${Math.max(0, seconds)} secondi`}>
      <circle cx="20" cy="20" r="18" stroke="#ffffff30" />
      <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100"
        style={{ animationDuration: `${ms}ms`, animationDelay: `-${offset}ms` }} />
      <text x="20" y="21" transform="rotate(90 20 20)" textAnchor="middle" dominantBaseline="middle">{Math.max(0, seconds)}</text>
    </svg>
  );
}

const OpponentSeat = memo(function OpponentSeat({
  opp,
  position,
  active,
  cardBack,
  startedAt,
  durationMs,
  openedLabel,
  closedLabel,
  color
}: {
  opp: PublicPlayerView;
  position: SeatSlot;
  active: boolean;
  cardBack: CardBackStyle;
  startedAt?: number;
  durationMs?: number;
  openedLabel: string;
  closedLabel: string;
  color: string;
}) {
  const bot = opp.botProfileId ? getBotById(opp.botProfileId) : undefined;
  return (
    <div className={`oval-seat seat-${position} ${active ? 'active-turn' : ''}`} data-seat-id={opp.id}>
      <div className="seat-card">
        <div className="seat-card-top">
          <div className="clock-avatar">
            <BotAvatar config={bot?.avatar} name={opp.name} size={30} />
            {active && durationMs && <TurnClock key={startedAt} ms={durationMs} start={startedAt} />}
          </div>
          <div className="seat-card-info">
            <span className="seat-name">
              <span className="seat-color-dot" style={{ backgroundColor: color }} aria-hidden="true" />
              {opp.name.split(' ')[0]}
            </span>
            <div className="seat-stats">
              <span className={`badge ${opp.hasOpened ? 'badge-emerald' : 'badge-muted'}`} style={{ fontSize: '0.5rem', padding: '0.04rem 0.24rem' }}>
                {opp.hasOpened ? openedLabel : closedLabel}
              </span>
              <strong style={{ color: '#fbbf24' }}>{opp.totalScore}pt</strong>
            </div>
          </div>
        </div>
        <div className="seat-deck-row">
          <OpponentMiniDeck count={opp.handCount} cardBack={cardBack} active={active} />
        </div>
      </div>
    </div>
  );
});

export function GameTable() {
  const st = useGameStore(
    useShallow((s) => ({
      localGame: s.localGame,
      onlineView: s.onlineView,
      isOnlineMatch: s.isOnlineMatch,
      locale: s.locale,
      cardBack: s.cardBack,
      colorblind: s.colorblind,
      soundOn: s.soundOn,
      hapticsOn: s.hapticsOn,
      autoCoachEnabled: s.autoCoachEnabled,
      rankedMode: s.rankedMode,
      selectedIds: s.selectedIds,
      groups: s.groups,
      handOrder: s.handOrder,
      tutorHint: s.tutorHint,
      botActivity: s.botActivity,
      lastTableAction: s.lastTableAction,
      invalidAttempts: s.invalidAttempts,
      unopenedTurns: s.unopenedTurns,
      lastMatchReward: s.lastMatchReward,
      activeMatchStake: s.activeMatchStake,
      selectedTableId: s.wallet.selectedTableId,
      buyDeadlineAt: s.buyDeadlineAt,
      setPref: s.setPref,
      setToast: s.setToast,
      quitToLobby: s.quitToLobby,
      dispatchGameAction: s.dispatchGameAction,
      toggleCardSelect: s.toggleCardSelect,
      reorderHand: s.reorderHand,
      sortHand: s.sortHand,
      groupSelection: s.groupSelection,
      ungroup: s.ungroup,
      dismissTutorHint: s.dismissTutorHint,
      applyTutorSuggestion: s.applyTutorSuggestion,
      stepBotsIfNeeded: s.stepBotsIfNeeded,
      rematchSingleSameContract: s.rematchSingleSameContract,
      startSingleMatchExtraction: s.startSingleMatchExtraction,
      startOfflineMatch: s.startOfflineMatch
    }))
  );
  const { localGame, onlineView, isOnlineMatch } = st;
  const view = useMemo(() => isOnlineMatch ? onlineView : localGame ? getPlayerView(localGame, 'human') : null,
    [localGame, onlineView, isOnlineMatch]);
  const [scoreOpen, setScoreOpen] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const showcaseRef = useRef<HTMLDivElement>(null);
  const [showcaseBox, setShowcaseBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [reorderTargetId, setReorderTargetId] = useState<string | null>(null);
  const [hoveredMeldId, setHoveredMeldId] = useState<string | null>(null);
  const [inspectedMeldId, setInspectedMeldId] = useState<string | null>(null);
  const [panoramic, setPanoramic] = useState(false);
  const finger = useRef<{
    id: string;
    x: number;
    y: number;
    scroll?: number;
    preview?: HTMLElement;
    frame?: number;
    dragSet?: Set<string>;
    cache?: {
      handCards: Array<{ id: string; left: number; right: number; top: number; bottom: number }>;
      melds: Array<{ id: string; left: number; right: number; top: number; bottom: number }>;
      showcase: DOMRect | null;
      discard: DOMRect | null;
    };
  } | null>(null);
  const suppressClick = useRef<string | null>(null);
  useEffect(() => () => {
    const drag = finger.current;
    if (drag?.frame !== undefined) cancelAnimationFrame(drag.frame);
    drag?.preview?.remove();
  }, []);
  const [hesitationSec, setHesitationSec] = useState(0);
  const [coachDismissedKey, setCoachDismissedKey] = useState<string | null>(null);
  const [showTurnSplash, setShowTurnSplash] = useState(false);
  const prevMyTurnRef = useRef(false);

  const hasView = Boolean(view);
  // Measure available meld area accurately with ResizeObserver (avoids layout thrashing)
  useEffect(() => {
    const el = showcaseRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setShowcaseBox((prev) =>
          Math.abs(prev.w - w) >= 2 || Math.abs(prev.h - h) >= 2 ? { w, h } : prev
        );
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [hasView]);

  // Auto-close inspected meld popover on hand end / removal
  useEffect(() => {
    if (!inspectedMeldId) return;
    const exists = Boolean(
      view && (
        view.tableMelds.some((m) => m.id === inspectedMeldId) ||
        (view.clearedMelds ?? []).some((m) => m.id === inspectedMeldId)
      )
    );
    if (!view || view.phase === 'HAND_END' || view.phase === 'MATCH_END' || !exists) {
      setInspectedMeldId(null);
    }
  }, [view, inspectedMeldId]);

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
      prevMyTurnRef.current = true;
    }
    if (!canAct) {
      prevMyTurnRef.current = false;
      setShowTurnSplash(false);
    }
  }, [isMyTurn, activePhase, activeViewerId, view?.buyWindow?.nextTurnPlayerId, st.soundOn, st.hapticsOn]);

  useEffect(() => {
    if (!showTurnSplash) return;
    const timer = setTimeout(() => setShowTurnSplash(false), 1500);
    return () => clearTimeout(timer);
  }, [showTurnSplash]);

  // Track hesitation time on human turn for proactive Coach assistance
  useEffect(() => {
    setHesitationSec(0);
    setCoachDismissedKey(null);
    if (!st.autoCoachEnabled || st.rankedMode || !activeViewerId || activeTurnPlayer !== activeViewerId || (activePhase !== 'DRAW' && activePhase !== 'PLAY')) {
      return;
    }
    // The tutor changes advice at two thresholds. Avoid a full render each second.
    const elapsed = Date.now() - useGameStore.getState().turnStartedAt;
    const timers = [5, 10].map(sec => setTimeout(() => setHesitationSec(sec), Math.max(0, sec * 1000 - elapsed)));
    return () => timers.forEach(clearTimeout);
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
      view.buyWindow && !view.buyWindow.card.isJoker &&
      view.buyWindow.eligibleBuyers.includes(view.viewerId) &&
      !view.buyWindow.buyRequests.includes(view.viewerId) &&
      !view.buyWindow.passedBuyers.includes(view.viewerId)
  );
  const canClaimPriority = Boolean(
    view &&
      view.phase === 'BUY_WINDOW' &&
      view.buyWindow && !view.buyWindow.card.isJoker &&
      view.buyWindow.nextTurnPlayerId === view.viewerId &&
      !view.buyWindow.turnPlayerPassedPriority
  );

  // Map player IDs to consistent subtle seat colors
  const playerColorMap = useMemo(() => {
    const map = new Map<string, string>();
    if (view) map.set(view.viewerId, SEAT_COLORS.human);
    for (const { opp, position } of seatedOpponents) {
      map.set(opp.id, SEAT_COLORS[position]);
    }
    return map;
  }, [view, seatedOpponents]);

  const meldLayout = useMemo(() => {
    if (!view) return { cardW: 54, cardH: 76, gap: 6, steps: [] as number[] };
    const pokerReserveH = 0;
    return solveMeldGrid(view.tableMelds, showcaseBox.w, Math.max(48, showcaseBox.h - pokerReserveH));
  }, [view, showcaseBox.w, showcaseBox.h]);

  const playableMeldCardSet = useMemo(() => {
    if (!view || view.phase === 'HAND_END' || view.phase === 'MATCH_END') return new Set<string>();
    return new Set(
      findPlayableHandMeldCardIds(
        view.viewerHand,
        view.contract,
        view.viewerHasOpened,
        view.viewerOpenedThisTurn,
        view.rules
      )
    );
  }, [view]);

  // Mac keyboard shortcuts: Escape=Close zoom/panoramic, S=Sort, P=Pesca/Draw, C=Compro, Enter=Apri/Cala, Z=Undo
  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (scoreOpen) {
          setScoreOpen(false);
        } else if (inspectedMeldId) {
          setInspectedMeldId(null);
        } else if (panoramic) {
          setPanoramic(false);
        }
        return;
      }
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
  }, [view, st, canBuyNow, canClaimPriority, isMyTurn, possibleOpenings, inspectedMeldId, panoramic, scoreOpen]);

  useEffect(() => {
    st.stepBotsIfNeeded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.handNumber]);

  const coachCardSet = useMemo(
    () => new Set(liveSuggestion?.cardIds ?? (preTurnTip?.readyToOpen ? preTurnTip.cardIds : [])),
    [liveSuggestion, preTurnTip]
  );
  const mustDrawNow = isMyTurn && (view?.phase === 'DRAW' || canClaimPriority);
  const inPlayStep = isMyTurn && view?.phase === 'PLAY';

  const dragIds = useCallback(
    (id: string) =>
      st.selectedIds.includes(id)
        ? st.selectedIds
        : st.groups.find((group) => group.includes(id)) ?? [id],
    [st.selectedIds, st.groups]
  );
  const moving = useMemo(() => (draggedCardId ? dragIds(draggedCardId) : []), [draggedCardId, dragIds]);
  const compatibleDragMeldIds = useMemo(() => {
    const out = new Set<string>();
    if (!view || !moving.length || !inPlayStep || !view.viewerHasOpened || lockedAfterOpen) return out;
    const movingCards = orderedHand.filter((c) => moving.includes(c.id));
    if (movingCards.length !== moving.length) return out;
    for (const m of view.tableMelds) {
      if (validateAttach(m, movingCards, view.rules)) {
        out.add(m.id);
      } else if (
        movingCards.length === 1 &&
        possibleSwaps.some((s) => s.meldId === m.id && s.replacementCardId === movingCards[0]!.id)
      ) {
        out.add(m.id);
      }
    }
    return out;
  }, [view, moving, inPlayStep, lockedAfterOpen, orderedHand, possibleSwaps]);

  const toggleCardSelect = st.toggleCardSelect;
  const reorderHandFn = st.reorderHand;

  const handleCardClick = useCallback((id: string) => {
    if (suppressClick.current !== id) toggleCardSelect(id);
    suppressClick.current = null;
  }, [toggleCardSelect]);

  const handleCardDragStart = useCallback((id: string, e: React.DragEvent) => {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    const ids = dragIds(id);
    if (ids.length > 1) {
      const strip = (e.currentTarget as HTMLElement).parentElement!;
      const preview = document.createElement('div');
      preview.className = 'drag-preview';
      preview.setAttribute('aria-hidden', 'true');
      preview.dataset.count = String(ids.length);
      for (const el of strip.querySelectorAll<HTMLElement>('[data-card-id]')) {
        if (!ids.includes(el.dataset.cardId!) || preview.childElementCount >= 6) continue;
        const copy = el.cloneNode(true) as HTMLElement;
        copy.removeAttribute('data-card-id');
        copy.tabIndex = -1;
        copy.className = 'playing-card';
        preview.appendChild(copy);
      }
      document.body.appendChild(preview);
      preview.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -95%) rotate(3deg)`;
      e.dataTransfer.setDragImage(preview, preview.offsetWidth / 2, 60);
      requestAnimationFrame(() => preview.remove());
    }
    setDraggedCardId(id);
  }, [dragIds]);

  const handleCardDragOver = useCallback((id: string, e: React.DragEvent) => {
    e.preventDefault();
    if (!draggedCardId) return;
    const next = !moving.includes(id) ? id : null;
    setReorderTargetId((prev) => (prev === next ? prev : next));
  }, [draggedCardId, moving]);

  const handleCardDrop = useCallback((id: string) => {
    if (draggedCardId) reorderHandFn(draggedCardId, id);
    setDraggedCardId(null);
    setReorderTargetId(null);
  }, [draggedCardId, reorderHandFn]);

  if (!view) return null;

  const t = UI_STRINGS[st.locale];
  const isSingleMatch = Boolean(view.rules.isSingleMatch || view.totalHands === 1);
  const contractMeta = CONTRACT_LABELS[view.contract];
  const inspectedMeld = inspectedMeldId
    ? view.tableMelds.find((m) => m.id === inspectedMeldId) ??
      (view.clearedMelds ?? []).find((m) => m.id === inspectedMeldId) ??
      null
    : null;
  const groupOf = (id?: string) => id ? st.groups.findIndex(g => g.includes(id)) : -1;
  const canSeparate = st.groups.some(g => g.some(id => st.selectedIds.includes(id)));
  const discardReady = inPlayStep && (draggedCardId ? moving.length === 1 : st.selectedIds.length === 1);

  const makePreview = (id: string, strip: HTMLElement) => {
    const ids = dragIds(id);
    const preview = document.createElement('div');
    preview.className = 'drag-preview';
    preview.setAttribute('aria-hidden', 'true');
    if (ids.length > 1) preview.dataset.count = String(ids.length);
    for (const card of strip.querySelectorAll<HTMLElement>('[data-card-id]')) {
      if (!ids.includes(card.dataset.cardId!) || preview.childElementCount >= 6) continue;
      const copy = card.cloneNode(true) as HTMLElement;
      copy.removeAttribute('data-card-id');
      copy.tabIndex = -1;
      copy.className = 'playing-card';
      preview.appendChild(copy);
    }
    document.body.appendChild(preview);
    return preview;
  };

  const finishTouch = (touch?: React.Touch) => {
    const drag = finger.current;
    finger.current = null;
    if (!drag?.preview) return;
    if (drag.frame !== undefined) cancelAnimationFrame(drag.frame);
    drag.preview.remove();
    setDraggedCardId(null);
    setHoveredMeldId(null);
    setReorderTargetId(null);
    if (!touch) return;
    const x = touch.clientX;
    const y = touch.clientY;
    const hitCard = drag.cache?.handCards.find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    if (hitCard) {
      st.reorderHand(drag.id, hitCard.id);
      return;
    }
    const target = document.elementFromPoint(x, y);
    const id = target?.closest<HTMLElement>('[data-card-id]')?.dataset.cardId;
    if (id) st.reorderHand(drag.id, id);
    else if (target?.closest('.melds-showcase')) dropOnTable(drag.id, target);
    else if (target?.closest('.discard-target') && inPlayStep && dragIds(drag.id).length === 1 && orderedHand.some(c => c.id === drag.id)) {
      st.dispatchGameAction({ type: 'DISCARD', playerId: view.viewerId, cardId: drag.id });
    }
  };

  const playCards = (ids: string[]) => {
    if (!inPlayStep) return st.setToast('Puoi calare dopo aver pescato, durante il tuo turno');
    if (lockedAfterOpen) return st.setToast('Hai appena aperto. Ora puoi solo scartare.');
    const cards = orderedHand.filter(c => ids.includes(c.id));
    if (cards.length !== ids.length) return;
    if (!view.viewerHasOpened) {
      if (view.contract !== 'HAND_CLOSE' && cards.some(card => card.isJoker)) {
        return st.setToast(st.locale === 'en' ? 'Open without jokers. Deselect the joker.' : 'Per aprire servono carte senza jolly. Deseleziona il jolly.');
      }
      let opening: PlayingCard[][] | undefined;
      if (view.contract === 'HAND_CLOSE') {
        if (ids.length === 0) {
          opening = possibleOpenings[0];
        } else {
          const handCloseOptions = findPossibleOpenings(cards, 'HAND_CLOSE', view.rules, 4);
          opening = handCloseOptions[0];
          if (!opening && ids.length >= view.viewerHand.length - 1) {
            opening = possibleOpenings[0];
          }
        }
      } else {
        const options = ids.length ? findPossibleOpenings(cards, view.contract, view.rules, 12) : possibleOpenings;
        opening = options.find(groups => !ids.length || groups.flat().length === ids.length);
      }
      if (!opening) return st.setToast(contractMeta.descIt);
      st.dispatchGameAction({ type: 'OPEN_HAND', playerId: view.viewerId,
        groups: opening.map(group => group.map(c => c.id)) });
    } else if (ids.length >= 3) {
      st.dispatchGameAction({ type: 'PLAY_MELD', playerId: view.viewerId, cardIds: ids });
    } else {
      const link = possibleAttachments.find(a => ids.length === 1 && ids.includes(a.cardId));
      if (!link) return st.setToast('Trascina le carte sulla combinazione a cui vuoi legarle');
      st.dispatchGameAction({ type: 'ATTACH_CARDS', playerId: view.viewerId, meldId: link.meldId, cardIds: ids });
    }
  };

  const dropOnTable = (id: string, target: Element) => {
    const ids = dragIds(id);
    const meldId = target.closest<HTMLElement>('[data-meld-id]')?.dataset.meldId;
    const meld = view.tableMelds.find(m => m.id === meldId);
    if (meld && view.viewerHasOpened && inPlayStep && !lockedAfterOpen) {
      const cards = orderedHand.filter(c => ids.includes(c.id));
      if (cards.length >= 3 && !validateAttach(meld, cards, view.rules) && validateTableMeld(cards, view.rules)) {
        playCards(ids);
      } else handleMeldClick(meld, ids);
    } else playCards(ids);
  };

  const handleMeldClick = (meld: TableMeld, ids = st.selectedIds) => {
    // When no cards are selected, tapping inspects/magnifies the meld WITHOUT auto-swapping Jokers.
    if (ids.length === 0) {
      setInspectedMeldId((cur) => (cur === meld.id ? null : meld.id));
      return;
    }
    if (!inPlayStep || !view.viewerHasOpened) {
      setInspectedMeldId((cur) => (cur === meld.id ? null : meld.id));
      return;
    }
    if (ids.length === 1) {
      const swap = possibleSwaps.find(
        (s) => s.meldId === meld.id && s.replacementCardId === ids[0]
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
      cardIds: ids
    });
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
    <div ref={tableRef} className={`table-shell felt-surface ${panoramic ? 'panoramic' : ''}`}>
      {/* Minimal Floating Table HUD (no bar) */}
      <header className="table-hud">
        <div className="hud-left">
          <button
            type="button"
            className="hud-back-btn"
            aria-label="Torna alla lobby"
            onClick={() => st.quitToLobby()}
          >
            <ArrowLeft size={15} />
          </button>
          <button
            type="button"
            className="hud-hand-label"
            aria-label={
              isSingleMatch
                ? `${t.singlePrefix ?? 'Singola'} ${st.locale === 'it' ? contractMeta.it : contractMeta.en} — Tabellone punteggi`
                : `Mano ${view.handNumber}/${view.totalHands} ${st.locale === 'it' ? contractMeta.it : contractMeta.en} — Tabellone punteggi`
            }
            onClick={() => setScoreOpen(true)}
          >
            {isSingleMatch
              ? `${t.singlePrefix ?? 'Singola'} · ${st.locale === 'it' ? contractMeta.it : contractMeta.en}`
              : `Mano ${view.handNumber}/${view.totalHands} · ${st.locale === 'it' ? contractMeta.it : contractMeta.en}`}
          </button>
        </div>

        <div className="hud-right">
          <button
            type="button"
            className="hud-stemma"
            aria-label={panoramic ? 'Riduci tavolo panoramico' : 'Tavolo panoramico'}
            aria-pressed={panoramic}
            onClick={() => setPanoramic((p) => !p)}
          >
            {panoramic ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span className="stemma-dot" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="hud-stemma"
            aria-label="Coach automatico"
            aria-pressed={st.autoCoachEnabled && !st.rankedMode}
            disabled={st.rankedMode}
            onClick={() => {
              const next = !st.autoCoachEnabled;
              st.dismissTutorHint();
              st.setPref('autoCoachEnabled', next);
              st.setToast(next ? 'Coach attivo' : 'Coach spento');
            }}
          >
            <Lightbulb size={16} />
            <span className="stemma-dot" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="hud-stemma"
            aria-label={st.soundOn ? 'Disattiva audio' : 'Attiva audio'}
            aria-pressed={st.soundOn}
            onClick={() => st.setPref('soundOn', !st.soundOn)}
          >
            {st.soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span className="stemma-dot" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Oval / Circular Casino Table Stage */}
      <main className="casino-stage">
        <div className="casino-oval-felt" aria-hidden="true" />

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
                durationMs={act?.durationMs ?? (opp.isBot ? undefined : view.rules.turnTimeoutSec * 1000)}
                openedLabel={t.opened ?? 'APERTO'}
                closedLabel={t.closed ?? 'NON APERTO'}
                color={SEAT_COLORS[position]}
              />
            );
          })}
        </section>

        {/* Center Arena: Dynamic Zero-Scroll Opened Melds + Compact Tucked Side Piles */}
        <div className="oval-center">
          {/* Live Last Move Action Feed (player only) */}
          {st.lastTableAction && !view.players.some(p => p.isBot && p.id === st.lastTableAction?.playerId) && (
            <div className="action-feed-pill" aria-live="polite">
              🎯 {st.lastTableAction.summary}
            </div>
          )}

          <div className="oval-board-grid">
            {/* Prominent Front-and-Center Dynamic Zero-Scroll Melds */}
            <div
              ref={showcaseRef}
              className={`melds-showcase ${meldLayout.cardW < 36 ? 'meld-compact' : ''} ${moving.length && inPlayStep && !lockedAfterOpen ? 'table-ready' : ''}`}
              aria-label="Combinazioni sul tavolo"
              style={{
                '--meld-card-w': `${meldLayout.cardW}px`,
                '--meld-card-h': `${meldLayout.cardH}px`,
                gap: `${meldLayout.gap}px`
              } as React.CSSProperties}
              onDragOver={(e) => {
                if (!draggedCardId) return;
                e.preventDefault();
                const mid = (e.target as Element).closest<HTMLElement>('[data-meld-id]')?.dataset.meldId ?? null;
                setHoveredMeldId((prev) => (prev === mid ? prev : mid));
              }}
              onDragLeave={(e) => {
                if (e.currentTarget === e.target) setHoveredMeldId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedCardId) dropOnTable(draggedCardId, e.target as Element);
                setDraggedCardId(null);
                setHoveredMeldId(null);
              }}
            >
              {moving.length >= 2 && inPlayStep && !lockedAfterOpen && (
                <div className="drop-caption">{view.viewerHasOpened ? 'Cala' : 'Apri'} · {moving.length} carte</div>
              )}
              <PokerStacksCluster
                melds={view.clearedMelds ?? []}
                label="Poker"
                players={view.players}
                colorMap={playerColorMap}
                colorblind={st.colorblind}
                onInspect={(meldId) => setInspectedMeldId((cur) => (cur === meldId ? null : meldId))}
              />
              {view.tableMelds.length === 0 ? (!view.viewerHasOpened && (view.clearedMelds?.length ?? 0) === 0 && (
                <div className="melds-empty-hint">
                  <div className="contract-hint-pill">
                    <span>{st.locale === 'it' ? 'Per aprire' : 'To open'} · {st.locale === 'it' ? contractMeta.it : contractMeta.en}</span>
                    <strong>{st.locale === 'it' ? contractMeta.descIt : contractMeta.descEn}</strong>
                    {inPlayStep && possibleOpenings.length > 0 && !st.selectedIds.length && (
                      <small>{st.locale === 'it' ? 'Tocca “Apri il gioco” o trascina le carte qui' : 'Tap “Open” or drag cards here'}</small>
                    )}
                  </div>
                </div>
              )) : (
                view.tableMelds.map((m, idx) => {
                  const owner = view.players.find((p) => p.id === m.ownerId)?.name ?? '';
                  const ownerColor = playerColorMap.get(m.ownerId) ?? '#fbbf24';
                  const kindLbl = meldKindLabel(m.kind, m.cards.length);
                  const isDragCompatible = compatibleDragMeldIds.has(m.id);
                  const isDragHovered = hoveredMeldId === m.id && isDragCompatible;
                  const isAttachTarget =
                    view.viewerHasOpened &&
                    !lockedAfterOpen &&
                    inPlayStep &&
                    (possibleAttachments.some((a) =>
                      a.meldId === m.id &&
                      (st.selectedIds.includes(a.cardId) || (st.selectedIds.length === 0 && !a.card.isJoker))
                    ) ||
                      possibleSwaps.some((s) => s.meldId === m.id));
                  const step = meldLayout.steps[idx] ?? Math.round(meldLayout.cardW * 0.48);
                  const overlap = step - meldLayout.cardW;
                  return (
                    <div
                      key={m.id}
                      data-meld-id={m.id}
                      className={`meld-group ${isAttachTarget ? 'attachable' : ''} ${isDragCompatible ? 'drag-compatible' : ''} ${isDragHovered ? 'drag-target' : ''}`}
                      style={{ '--meld-overlap': `${overlap}px` } as React.CSSProperties}
                      onClick={() => handleMeldClick(m)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleMeldClick(m); }}
                      aria-label={`Combinazione di ${owner} (${kindLbl})`}
                      title={`${owner} · ${kindLbl}`}
                    >
                      <span
                        className="meld-owner-pip"
                        style={{ backgroundColor: ownerColor }}
                        aria-hidden="true"
                      />
                      <div className="meld-cards">
                        {m.cards.map((slot) => (
                          <CardView key={slot.card.id} card={slot.card} meld staticFace colorblind={st.colorblind} />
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
                  data-flight-anchor="stock"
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
                  data-flight-anchor="discard"
                  className={`pile-btn discard-target ${mustDrawNow && view.discardTop && !view.discardTop.isJoker ? 'pulse-gold' : ''} ${discardReady ? 'drop-ready' : ''}`}
                  aria-label={inPlayStep ? 'Scarta la carta selezionata' : view.discardTop?.isJoker ? t.discardedJoker : 'Pesca dagli scarti'}
                  disabled={inPlayStep ? !discardReady : !mustDrawNow || !view.discardTop || view.discardTop.isJoker}
                  onClick={() => inPlayStep ? handleDiscard() : st.dispatchGameAction({ type: 'DRAW_DISCARD', playerId: view.viewerId })}
                  onDragOver={e => { if (discardReady && draggedCardId) e.preventDefault(); }}
                  onDrop={e => {
                    e.preventDefault();
                    if (discardReady && draggedCardId) st.dispatchGameAction({ type: 'DISCARD', playerId: view.viewerId, cardId: draggedCardId });
                    setDraggedCardId(null);
                  }}>
                  {view.discardTop
                    ? <CardView key={view.discardTop.id} staticFace card={view.discardTop} small colorblind={st.colorblind} />
                    : <span className="discard-empty">Vuoto</span>}
                  {view.discardTop?.isJoker && !inPlayStep && <span className="pile-draw-tag" title={t.discardedJoker}>⊘ Jolly</span>}
                  {discardReady && <span className="pile-draw-tag">SCARTA</span>}
                </button>
                <span className="pile-label">{t.drawDiscard} ({view.discardCount})</span>
              </div>
            </aside>
          </div>
        </div>

        {/* Unmistakable Center-Screen "È IL TUO TURNO!" Announcement */}
        {showTurnSplash && mustDrawNow && (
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
          <div className="buy-banner-top">
            <CardView card={view.buyWindow.card} small colorblind={st.colorblind} />
            <div className="buy-banner-info">
              <div className="buy-banner-title">COMPRO {formatCard(view.buyWindow.card)}</div>
              <div className="buy-banner-meta">
                +{view.rules.buyPenaltyCards} carta · <BuyCountdown deadlineAt={st.buyDeadlineAt} /> · {view.viewerBuysUsed}/{view.rules.maxBuysPerHand}
              </div>
              {buyAdvice && (
                <div className={`buy-banner-advice ${buyAdvice.kind === 'BUY' ? 'is-buy' : ''}`}>
                  {buyAdvice.kind === 'BUY' ? '👍 Compra!' : '✋ Lascia stare'}
                </div>
              )}
            </div>
          </div>
          <div className="buy-banner-actions">
            <button type="button" className="btn btn-gold" onClick={() => st.dispatchGameAction({ type: 'REQUEST_BUY', playerId: view.viewerId })}>
              COMPRO! <span className="kbd-hint">C</span>
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => st.dispatchGameAction({ type: 'PASS_BUY', playerId: view.viewerId })}>
              Passo
            </button>
          </div>
        </div>
      )}

      {/* Directional Card Flight Animations */}
      <TableFlightLayer
        view={view}
        tableRef={tableRef}
        cardBack={st.cardBack}
        colorblind={st.colorblind}
      />

      {/* Compact Player Hand Dock */}
      <footer data-flight-anchor="hand" className={`hand-dock ${isMyTurn ? 'my-turn-active' : 'not-my-turn'}`}>
        {/* Friendly Coach Bar (ONLY when Coach is ON) */}
        {!st.rankedMode && st.autoCoachEnabled && (st.tutorHint || proactiveCoach || liveSuggestion || preTurnTip) && (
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

        {/* Player Cards Strip */}
        <div
          className="hand-scroll"
          onDragEnd={() => { setDraggedCardId(null); setHoveredMeldId(null); setReorderTargetId(null); }}
          onDragLeave={(e) => { if (e.currentTarget === e.target) setReorderTargetId(null); }}
        >
          <div className="hand-cards-strip"
            onTouchStart={e => {
              suppressClick.current = null;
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
                const dx = t.clientX - d.x;
                const dy = t.clientY - d.y;
                if (Math.hypot(dx, dy) < 10) return;
                const scroller = e.currentTarget.parentElement!;
                if (d.scroll !== undefined || (scroller.scrollWidth > scroller.clientWidth + 1 && Math.abs(dx) > Math.abs(dy) * 1.4)) {
                  d.scroll ??= scroller.scrollLeft;
                  scroller.scrollLeft = d.scroll - dx;
                  suppressClick.current = d.id;
                  return;
                }
                suppressClick.current = d.id;
                d.preview = makePreview(d.id, e.currentTarget);
                d.dragSet = new Set(dragIds(d.id));
                const tableEl = tableRef.current;
                d.cache = {
                  handCards: Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-card-id]')).map((el) => {
                    const r = el.getBoundingClientRect();
                    return { id: el.dataset.cardId!, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
                  }),
                  melds: tableEl
                    ? Array.from(tableEl.querySelectorAll<HTMLElement>('[data-meld-id]')).map((el) => {
                        const r = el.getBoundingClientRect();
                        return { id: el.dataset.meldId!, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
                      })
                    : [],
                  showcase: showcaseRef.current?.getBoundingClientRect() ?? null,
                  discard: tableEl?.querySelector('.discard-target')?.getBoundingClientRect() ?? null
                };
                d.preview.style.transform = `translate3d(${t.clientX}px, ${t.clientY}px, 0) translate(-50%, -95%) rotate(3deg)`;
                setDraggedCardId(d.id);
              }
              // Once dragging, reuse the origin as the latest position for the next frame.
              d.x = t.clientX;
              d.y = t.clientY;
              if (d.frame !== undefined) return;
              d.frame = requestAnimationFrame(() => {
                d.frame = undefined;
                if (finger.current !== d || !d.preview) return;
                d.preview.style.transform = `translate3d(${d.x}px, ${d.y}px, 0) translate(-50%, -95%) rotate(3deg)`;
                // Zero-reflow hit testing against cached rects (avoids document.elementFromPoint layout thrash)
                const cache = d.cache;
                let mid: string | null = null;
                let cid: string | null = null;
                if (cache) {
                  for (const m of cache.melds) {
                    if (d.x >= m.left && d.x <= m.right && d.y >= m.top && d.y <= m.bottom) {
                      mid = m.id;
                      break;
                    }
                  }
                  for (let i = cache.handCards.length - 1; i >= 0; i--) {
                    const c = cache.handCards[i]!;
                    if (d.x >= c.left && d.x <= c.right && d.y >= c.top && d.y <= c.bottom) {
                      if (!d.dragSet?.has(c.id)) cid = c.id;
                      break;
                    }
                  }
                }
                setHoveredMeldId((prev) => (prev === mid ? prev : mid));
                setReorderTargetId((prev) => (prev === cid ? prev : cid));
              });
            }}
            onTouchCancel={() => finishTouch()}
            onTouchEnd={e => finishTouch(e.changedTouches[0])}>
            {orderedHand.map((card, index) => {
              const group = groupOf(card.id);
              const previous = groupOf(orderedHand[index - 1]?.id);
              const isCoachCard = coachCardSet.has(card.id);
              let dropIndicator: 'before' | 'after' | undefined;
              if (draggedCardId && reorderTargetId === card.id && !moving.includes(card.id)) {
                const fromIdx = orderedHand.findIndex((c) => c.id === draggedCardId);
                dropIndicator = fromIdx >= 0 && fromIdx < index ? 'after' : 'before';
              }
              return (
                <CardView
                  key={card.id}
                  cardId={card.id}
                  group={group >= 0 ? group % 4 : undefined}
                  gap={index > 0 && previous !== group}
                  dropIndicator={dropIndicator}
                  card={card}
                  colorblind={st.colorblind}
                  selected={st.selectedIds.includes(card.id)}
                  tutorHighlight={isCoachCard}
                  playableMeld={playableMeldCardSet.has(card.id)}
                  coachBadge={isCoachCard && !st.selectedIds.includes(card.id)}
                  onCardClick={handleCardClick}
                  draggable={!window.matchMedia('(pointer: coarse)').matches}
                  onCardDragStart={handleCardDragStart}
                  onCardDragOver={handleCardDragOver}
                  onCardDrop={handleCardDrop}
                />
              );
            })}
          </div>
        </div>

        {/* Compact Footer: Sort (Seme / Valore) + 2 Main Action Buttons */}
        <div className="hand-dock-footer">
          <div className="hand-sort-cluster" role="group" aria-label={st.locale === 'it' ? 'Organizza la mano' : 'Organize hand'}>
            <button type="button" className="btn btn-ghost sort-pill" onClick={() => st.sortHand('suit')}>
              <ArrowUpDown size={12} /> Seme
            </button>
            <button type="button" className="btn btn-ghost sort-pill" onClick={() => st.sortHand('rank')}>
              Valore
            </button>
            {st.selectedIds.length >= 2 && (
              <button type="button" className="btn group-action sort-pill" onClick={st.groupSelection}>
                Raggruppa
              </button>
            )}
            {canSeparate && (
              <button type="button" className="btn btn-ghost sort-pill" onClick={st.ungroup}>
                Separa
              </button>
            )}
            {view.canUndoTurn && (
              <button
                type="button"
                className="btn btn-ghost sort-pill"
                onClick={() => st.dispatchGameAction({ type: 'RESET_TURN', playerId: view.viewerId })}
              >
                <RotateCcw size={12} /> Annulla
              </button>
            )}
          </div>

          <div className="action-bar hand-dock-play-bar" role="group" aria-label={st.locale === 'it' ? 'Azioni di gioco' : 'Game actions'}>
            {(isMyTurn || canBuyNow) && !st.botActivity && (
              <TurnClock
                key={`${view.handNumber}:${view.phase}`}
                ms={canBuyNow ? view.rules.buyWindowMs : view.rules.turnTimeoutSec * 1000}
              />
            )}
            {view.phase === 'HAND_END' && !st.isOnlineMatch ? (
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => st.dispatchGameAction({ type: 'START_NEXT_HAND' })}
              >
                Prossima Mano ({view.handNumber + 1}/{view.totalHands}) →
              </button>
            ) : mustDrawNow ? (
              <>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => st.dispatchGameAction({ type: 'DRAW_STOCK', playerId: view.viewerId })}
                >
                  {st.locale === 'it' ? 'Pesca dal mazzo' : 'Draw from deck'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!view.discardTop || view.discardTop.isJoker}
                  onClick={() => st.dispatchGameAction({ type: 'DRAW_DISCARD', playerId: view.viewerId })}
                >
                  {view.discardTop?.isJoker ? (st.locale === 'it' ? 'Jolly bloccato' : 'Joker locked') : view.discardTop ? `Prendi ${formatCard(view.discardTop)}` : t.drawDiscard}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={possibleOpenings.length > 0 && !view.viewerHasOpened ? 'btn btn-gold' : 'btn btn-primary'}
                  disabled={!inPlayStep || lockedAfterOpen}
                  onClick={() => playCards(st.selectedIds)}
                >
                  {lockedAfterOpen
                    ? 'Aperto ✓'
                    : !view.viewerHasOpened
                      ? view.contract === 'HAND_CLOSE'
                        ? possibleOpenings.length > 0
                          ? 'Chiudi in mano ✨'
                          : 'Chiudi in mano'
                        : possibleOpenings.length > 0
                          ? `${t.openCta} ✨`
                          : t.openCta
                      : st.selectedIds.length >= 3
                        ? t.meldCta
                        : t.attachCta}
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
          </div>
        </div>
      </footer>

      {/* Scoreboard Dialog */}
      {scoreOpen && (
        <div
          className="meld-inspect-backdrop"
          onClick={() => setScoreOpen(false)}
          role="presentation"
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="score-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h2 id="score-title" style={{ margin: 0, color: '#fbbf24' }}>Tabellone Punteggi</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setScoreOpen(false)}>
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
              Chi ha meno punti vince!
            </p>
          </div>
        </div>
      )}

      {/* Magnified Meld Inspection Overlay (non-blocking, closes on backdrop click or Escape) */}
      {inspectedMeld && (() => {
        const owner = view.players.find((p) => p.id === inspectedMeld.ownerId)?.name ?? '';
        const ownerColor = playerColorMap.get(inspectedMeld.ownerId) ?? '#fbbf24';
        const kindLbl = meldKindLabel(inspectedMeld.kind, inspectedMeld.cards.length);
        const extHints = (view.clearedMelds ?? []).some((m) => m.id === inspectedMeld.id)
          ? []
          : getMeldExtensionHints(inspectedMeld);
        const myAtts =
          inPlayStep && view.viewerHasOpened && !lockedAfterOpen
            ? possibleAttachments.filter((a) => a.meldId === inspectedMeld.id)
            : [];
        const mySwaps =
          inPlayStep && view.viewerHasOpened && !lockedAfterOpen
            ? possibleSwaps.filter((s) => s.meldId === inspectedMeld.id)
            : [];
        return (
          <div
            className="meld-inspect-backdrop"
            onClick={() => setInspectedMeldId(null)}
            role="presentation"
          >
            <div
              className="meld-inspect-panel glass-panel"
              role="dialog"
              aria-label={`Dettaglio combinazione di ${owner}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="meld-inspect-header">
                <div className="meld-inspect-title">
                  <span className="meld-owner-dot-lg" style={{ backgroundColor: ownerColor }} />
                  <strong>{owner}</strong>
                  <span className="badge badge-muted">{kindLbl} ({inspectedMeld.cards.length})</span>
                </div>
                <button
                  type="button"
                  className="hud-back-btn"
                  aria-label="Chiudi dettaglio"
                  onClick={() => setInspectedMeldId(null)}
                >
                  <X size={15} />
                </button>
              </div>
              <div className="meld-inspect-cards">
                {inspectedMeld.cards.map((slot) => (
                  <CardView key={slot.card.id} card={slot.card} staticFace colorblind={st.colorblind} />
                ))}
              </div>
              {extHints.length > 0 && (
                <div className="meld-inspect-hints">
                  <span>Posizioni compatibili:</span>
                  {extHints.map((h) => (
                    <span key={h} className="badge badge-emerald">+ {h}</span>
                  ))}
                </div>
              )}
              {(myAtts.length > 0 || mySwaps.length > 0) && (
                <div className="meld-inspect-actions">
                  {myAtts.slice(0, 4).map((a) => (
                    <button
                      key={`${a.meldId}:${a.cardId}`}
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        st.dispatchGameAction({
                          type: 'ATTACH_CARDS',
                          playerId: view.viewerId,
                          meldId: a.meldId,
                          cardIds: [a.cardId]
                        });
                        setInspectedMeldId(null);
                      }}
                    >
                      Lega {formatCard(a.card)}
                    </button>
                  ))}
                  {mySwaps.slice(0, 2).map((s) => (
                    <button
                      key={`${s.meldId}:${s.jokerCardId}:${s.replacementCardId}`}
                      type="button"
                      className="btn btn-gold"
                      onClick={() => {
                        st.dispatchGameAction({
                          type: 'REPLACE_JOKER',
                          playerId: view.viewerId,
                          meldId: s.meldId,
                          jokerCardId: s.jokerCardId,
                          replacementCardId: s.replacementCardId
                        });
                        setInspectedMeldId(null);
                      }}
                    >
                      Scambia Jolly con {formatCard(s.card)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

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
            <div className="summary-label">
              {isSingleMatch
                ? `♛ PARTITA SINGOLA · Apertura estratta: ${contractMeta.it}`
                : `♛ ${contractMeta.it} · Mano ${view.handNumber} di ${view.totalHands}`}
            </div>
            <h2 style={{ margin: '0 0 0.25rem', color: '#fbbf24' }}>
              {view.phase === 'MATCH_END'
                ? `🏆 Vince ${view.players.find((p) => p.id === view.winnerId)?.name ?? '—'}!`
                : `Fine Mano ${view.lastHandSummary.handNumber}/${view.totalHands}`}
            </h2>
            {view.phase === 'MATCH_END' && st.lastMatchReward && st.lastMatchReward.matchId === view.matchId && (
              <MatchRewardCard
                reward={{
                  ...st.lastMatchReward,
                  nextLevelWinBonus: getLevelWinBonus(st.lastMatchReward.newLevel)
                }}
              />
            )}
            <p style={{ margin: '0 0 0.9rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              {view.lastHandSummary.closedInHand
                ? `Chiusura in mano di ${view.players.find(p => p.id === view.lastHandSummary?.closerId)?.name ?? '—'} · Punti avversari ×${view.rules.handCloseMultiplier}`
                : view.lastHandSummary.stalemate
                  ? 'Mazzo esaurito: punteggi calcolati sulle carte rimaste.'
                  : `Ha chiuso ${view.players.find((p) => p.id === view.lastHandSummary?.closerId)?.name ?? ''}.`}
            </p>
            {view.phase === 'HAND_END' && view.lastHandSummary.closerId === view.viewerId && view.totalHands >= 4 && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  margin: '0 0 0.75rem',
                  padding: '0.28rem 0.72rem',
                  borderRadius: '999px',
                  background: 'linear-gradient(135deg, rgba(239, 202, 130, 0.22), rgba(180, 130, 48, 0.14))',
                  border: '1px solid rgba(239, 202, 130, 0.58)',
                  color: '#ffe4aa',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.24)'
                }}
              >
                {`🎁 +${getHandWinBonus(getCasinoTableById(st.activeMatchStake?.tableId ?? st.selectedTableId).entryFee, view.totalHands)} fiche bonus mano vinta!`}
              </div>
            )}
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
                      <td>
                        {e.playerId === view.lastHandSummary?.closerId
                          ? e.closedInHand ? 'In mano ×2' : 'Chiusura'
                          : e.opened
                            ? 'Sì'
                            : view.contract === 'HAND_CLOSE' ? 'No' : 'No (+50)'}
                      </td>
                      <td style={{ color: e.deltaPoints <= 0 ? '#4edea3' : '#fda4af', fontWeight: 700 }}>
                        {e.deltaPoints > 0 ? `+${e.deltaPoints}` : e.deltaPoints}
                      </td>
                      <td><strong style={{ color: '#fbbf24' }}>{e.totalAfter}</strong></td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <div className="cta-row" style={{ justifyContent: 'flex-end' }}>
              {isSingleMatch ? (
                <>
                  <button
                    type="button"
                    className="btn btn-gold"
                    onClick={() => st.rematchSingleSameContract(view.contract)}
                  >
                    Rivincita con stessa apertura
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => st.startSingleMatchExtraction({ skipConfirm: true })}
                  >
                    Nuova apertura casuale
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => st.quitToLobby()}>
                    Torna alla lobby
                  </button>
                </>
              ) : (
                <>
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
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
