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
  type PlayingCard,
  type TableMeld
} from '@ramino/shared';
import {
  detectPlayerDifficulty,
  findPossibleAttachments,
  findPossibleJokerSwaps,
  findPossibleOpenings,
  formatCard,
  handPoints
} from '@ramino/engine';
import { getBotById } from '@ramino/bots';
import { getActiveGameView, useGameStore } from '../store';
import { BotAvatar } from './BotAvatar';
import { CardBack, CardView } from './CardView';

export function GameTable() {
  const st = useGameStore();
  const view = getActiveGameView(st);
  const scoreDialogRef = useRef<HTMLDialogElement>(null);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [hesitationSec, setHesitationSec] = useState(0);
  const [coachDismissedKey, setCoachDismissedKey] = useState<string | null>(null);

  const activeTurnPlayer = view?.currentTurnPlayerId;
  const activePhase = view?.phase;
  const activeHandNum = view?.handNumber;
  const activeViewerId = view?.viewerId;
  const activeHandLen = view?.viewerHand.length;

  // Track hesitation time on human turn for proactive Coach assistance
  useEffect(() => {
    setHesitationSec(0);
    setCoachDismissedKey(null);
    if (!activeViewerId || activeTurnPlayer !== activeViewerId || (activePhase !== 'DRAW' && activePhase !== 'PLAY')) {
      return;
    }
    const iv = setInterval(() => {
      setHesitationSec(Math.floor((Date.now() - useGameStore.getState().turnStartedAt) / 1000));
    }, 1000);
    return () => clearInterval(iv);
  }, [activeTurnPlayer, activePhase, activeHandNum, activeViewerId, activeHandLen]);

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

  const possibleAttachments = useMemo(() => {
    if (!view || !view.viewerHasOpened) return [];
    return findPossibleAttachments(view.viewerHand, view.tableMelds, view.rules);
  }, [view]);

  const possibleSwaps = useMemo(() => {
    if (!view || !view.viewerHasOpened) return [];
    return findPossibleJokerSwaps(view.viewerHand, view.tableMelds);
  }, [view]);

  const isMyTurn = Boolean(view && view.currentTurnPlayerId === view.viewerId);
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
        if (view.phase === 'PLAY' && isMyTurn && !view.viewerHasOpened && possibleOpenings.length > 0) {
          st.dispatchGameAction({
            type: 'OPEN_HAND',
            playerId: view.viewerId,
            groups: possibleOpenings[0]!.map((g) => g.map((c) => c.id))
          });
        } else if (view.phase === 'PLAY' && isMyTurn && st.selectedIds.length === 1) {
          st.dispatchGameAction({ type: 'DISCARD', playerId: view.viewerId, cardId: st.selectedIds[0]! });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, st, canBuyNow, canClaimPriority, isMyTurn, possibleOpenings]);

  // Step bots on mount / return to table
  useEffect(() => {
    st.stepBotsIfNeeded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.handNumber]);

  if (!view) return null;

  const contractMeta = CONTRACT_LABELS[view.contract];
  const opponents = view.players.filter((p) => p.id !== view.viewerId);
  const viewerPublic = view.players.find((p) => p.id === view.viewerId)!;
  const activeHint = st.tutorHint ?? proactiveCoach?.suggestion ?? null;
  const tutorCardSet = new Set(activeHint?.cardIds ?? []);
  const myDeadwood = handPoints(view.viewerHand, view.rules);

  const handleOpenOrMeld = () => {
    if (view.phase !== 'PLAY' || !isMyTurn) return;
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
      // Try matching selected cards directly or split into 2 groups for TWO_PAIR/FULL_HOUSE
      let groups: string[][] = [st.selectedIds];
      if (view.contract === 'TWO_PAIR' && st.selectedIds.length === 4) {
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
      } else if (view.contract === 'FULL_HOUSE' && st.selectedIds.length === 5) {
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
        // Auto-attach to first compatible table meld
        const match = possibleAttachments.find((a) => st.selectedIds.includes(a.cardId));
        if (match) {
          st.dispatchGameAction({
            type: 'ATTACH_CARDS',
            playerId: view.viewerId,
            meldId: match.meldId,
            cardIds: [match.cardId]
          });
        } else {
          st.setToast('Seleziona almeno 3 carte per calare o 1 carta compatibile per attaccare');
        }
      }
    }
  };

  const handleMeldClick = (meld: TableMeld) => {
    if (view.phase !== 'PLAY' || !isMyTurn || !view.viewerHasOpened) return;
    if (st.selectedIds.length > 0) {
      // Check joker swap first if 1 card selected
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
    if (view.phase !== 'PLAY' || !isMyTurn) return;
    if (st.selectedIds.length !== 1) {
      st.setToast('Seleziona esattamente 1 carta da scartare');
      return;
    }
    st.dispatchGameAction({
      type: 'DISCARD',
      playerId: view.viewerId,
      cardId: st.selectedIds[0]!
    });
  };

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
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.2rem 0.45rem', fontSize: '0.68rem', minBlockSize: 30 }}
            aria-label="Velocità di gioco"
            onClick={() => {
              const order = ['REALISTIC', 'RELAXED', 'FAST'] as const;
              const next = order[(order.indexOf(st.gamePace) + 1) % order.length]!;
              st.setPref('gamePace', next);
              st.setToast(next === 'REALISTIC' ? 'Ritmo: Reale' : next === 'RELAXED' ? 'Ritmo: Calmo' : 'Ritmo: Rapido');
            }}
          >
            {st.gamePace === 'REALISTIC' ? '🐢 Reale' : st.gamePace === 'RELAXED' ? '☕ Calmo' : '⚡ Rapido'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Suggerimento Tutor"
            disabled={st.rankedMode}
            onClick={() => (st.tutorHint ? st.dismissTutorHint() : st.requestTutorHint())}
          >
            <Lightbulb size={18} color={activeHint ? '#38bdf8' : undefined} />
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

      {/* Opponent Seats */}
      <section className="opponents-bar" aria-label="Avversari al tavolo">
        {opponents.map((opp) => {
          const bot = opp.botProfileId ? getBotById(opp.botProfileId) : undefined;
          const active = view.currentTurnPlayerId === opp.id && view.phase !== 'HAND_END' && view.phase !== 'MATCH_END';
          return (
            <div key={opp.id} className={`seat-pill ${active ? 'active-turn' : ''}`} style={{ position: 'relative' }}>
              <BotAvatar config={bot?.avatar} name={opp.name} size={34} />
              <div className="seat-meta">
                <span className="seat-name">
                  {opp.name}
                  {st.botActivity?.playerId === opp.id && (
                    <span className="thinking-dots" aria-hidden="true"> •••</span>
                  )}
                </span>
                <div className="seat-stats">
                  <span className={`badge ${opp.hasOpened ? 'badge-emerald' : 'badge-muted'}`} style={{ fontSize: '0.58rem', padding: '0.08rem 0.32rem' }}>
                    {opp.hasOpened ? 'APERTO' : 'CHIUSA'}
                  </span>
                  <span>🃏{opp.handCount}</span>
                  <span><ShoppingCart size={10} style={{ verticalAlign: 'middle' }} /> {opp.buysUsed}/{opp.maxBuys}</span>
                  <strong style={{ color: '#fbbf24' }}>{opp.totalScore}pt</strong>
                </div>
                {st.botActivity?.playerId === opp.id && (
                  <span className="bot-status-line">
                    {st.botActivity.bubbleText ? `«${st.botActivity.bubbleText}»` : st.botActivity.statusText}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Center Table Arena */}
      <main className="center-arena">
        {/* Turn status chip */}
        <div
          className="glass-pill"
          style={{
            padding: '0.25rem 0.75rem',
            fontSize: '0.76rem',
            fontWeight: 700,
            color: isMyTurn ? '#fcd34d' : '#d1fae5'
          }}
        >
          {view.phase === 'BUY_WINDOW'
            ? canBuyNow
              ? 'Finestra COMPRO attiva!'
              : canClaimPriority
                ? 'Tocca a te: Pozzo (Priorità) o Tallone'
                : 'Attesa decisioni di acquisto...'
            : view.phase === 'DRAW'
              ? isMyTurn
                ? 'Tocca a te: Pesca una carta'
                : `Sta pescando ${view.players.find((p) => p.id === view.currentTurnPlayerId)?.name ?? ''}`
              : view.phase === 'PLAY'
                ? isMyTurn
                  ? view.pendingJokers.length > 0
                    ? 'Rigioca il Jolly sostituito prima di scartare!'
                    : view.drewFromDiscardThisTurn && !view.viewerHasOpened
                      ? 'Hai pescato dal pozzo: apri ora o premi Annulla'
                      : 'Cala combinazioni o seleziona 1 carta e Scarta'
                  : `Turno di ${view.players.find((p) => p.id === view.currentTurnPlayerId)?.name ?? ''}`
                : 'Mano conclusa'}
        </div>

        {/* Live Last Move Action Feed */}
        {st.lastTableAction && (
          <div className="action-feed-pill" aria-live="polite">
            <span>🎯 {st.lastTableAction.summary}</span>
          </div>
        )}

        {/* Tutor / Proactive Coach Banner */}
        {(st.tutorHint || proactiveCoach) && (
          <div
            className={`tutor-banner ${proactiveCoach?.urgency === 'critical' ? 'coach-critical' : ''}`}
            role="status"
          >
            <div>
              {proactiveCoach && !st.tutorHint && (
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: proactiveCoach.urgency === 'critical' ? '#fde047' : '#7dd3fc', marginBottom: 2 }}>
                  🧭 Coach: {proactiveCoach.headlineIt}
                </div>
              )}
              <strong>💡 {activeHint!.titleIt}:</strong> {activeHint!.reasonIt}
            </div>
            <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
              {activeHint && activeHint.kind !== 'PASS_BUY' && (
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem', minBlockSize: 30 }}
                  onClick={() => st.applyTutorSuggestion(activeHint)}
                >
                  Esegui ✨
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem', minBlockSize: 30 }}
                onClick={() => {
                  st.dismissTutorHint();
                  if (proactiveCoach) setCoachDismissedKey(proactiveCoach.key);
                }}
              >
                OK
              </button>
            </div>
          </div>
        )}

        {/* Stock & Discard Piles */}
        <div className="piles-row">
          <div className="pile-slot">
            <button
              type="button"
              className={`pile-btn ${(view.phase === 'DRAW' || canClaimPriority) && isMyTurn ? 'pulse-gold' : ''}`}
              aria-label={`Pesca dal tallone (${view.stockCount} carte)`}
              disabled={!((view.phase === 'DRAW' || canClaimPriority) && isMyTurn)}
              onClick={() => st.dispatchGameAction({ type: 'DRAW_STOCK', playerId: view.viewerId })}
            >
              <CardBack style={st.cardBack} badge={view.stockCount} />
            </button>
            <span className="pile-label">Tallone <span className="kbd-hint">P</span></span>
          </div>

          <div className="pile-slot">
            {view.discardTop ? (
              <button
                type="button"
                className={`pile-btn ${(view.phase === 'DRAW' || canClaimPriority) && isMyTurn ? 'pulse-gold' : ''}`}
                aria-label={`Pesca dal pozzo ${formatCard(view.discardTop)}`}
                disabled={!((view.phase === 'DRAW' || canClaimPriority) && isMyTurn)}
                onClick={() => st.dispatchGameAction({ type: 'DRAW_DISCARD', playerId: view.viewerId })}
              >
                <CardView card={view.discardTop} colorblind={st.colorblind} />
              </button>
            ) : (
              <div
                style={{
                  width: 68,
                  height: 98,
                  borderRadius: 9,
                  border: '2px dashed rgba(251,191,36,0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.7rem',
                  color: '#a7f3d0'
                }}
              >
                Vuoto
              </div>
            )}
            <span className="pile-label">Pozzo ({view.discardCount})</span>
          </div>
        </div>

        {/* Table Melds */}
        <div className="melds-area" aria-label="Combinazioni sul tavolo">
          {view.tableMelds.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: 'rgba(209,250,229,0.6)', padding: '0.6rem' }}>
              Obiettivo: {contractMeta.descIt}
            </div>
          ) : (
            view.tableMelds.map((m) => {
              const owner = view.players.find((p) => p.id === m.ownerId)?.name ?? '';
              const isAttachTarget =
                view.viewerHasOpened &&
                isMyTurn &&
                view.phase === 'PLAY' &&
                (possibleAttachments.some((a) => a.meldId === m.id && (st.selectedIds.length === 0 || st.selectedIds.includes(a.cardId))) ||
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
                  <div className="meld-cards">
                    {m.cards.map((slot) => (
                      <CardView key={slot.card.id} card={slot.card} small colorblind={st.colorblind} />
                    ))}
                  </div>
                  <span className="meld-owner">{owner.split(' ')[0]} • {m.kind === 'PAIR' ? 'Coppia' : m.kind === 'SET' ? 'Tris/Poker' : 'Scala'}</span>
                </div>
              );
            })
          )}
        </div>
      </main>

      {/* Floating 3-Second COMPRO! Banner */}
      {canBuyNow && view.buyWindow && (
        <div className="buy-banner" role="alertdialog" aria-label="Finestra per comprare la carta">
          <CardView card={view.buyWindow.card} small colorblind={st.colorblind} />
          <div style={{ flex: 1, minInlineSize: 0 }}>
            <div style={{ fontWeight: 800, color: '#fef3c7', fontSize: '0.94rem' }}>
              COMPRO {formatCard(view.buyWindow.card)}!
            </div>
            <div style={{ fontSize: '0.72rem', color: '#fde68a' }}>
              +{view.rules.buyPenaltyCards} carta penalità • {st.buySecondsLeft.toFixed(1)}s • {view.viewerBuysUsed}/{view.rules.maxBuysPerHand}
            </div>
            {proactiveCoach?.reason === 'CRUCIAL_BUY' && (
              <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#4edea3', marginTop: 2 }}>
                🔥 {proactiveCoach.headlineIt}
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

      {/* Player Hand Dock */}
      <footer className="hand-dock">
        <div className="action-bar">
          <span className={`badge ${viewerPublic.hasOpened ? 'badge-emerald' : 'badge-muted'}`}>
            {viewerPublic.hasOpened ? 'APERTO ✓' : 'CHIUSA'}
          </span>
          <span className="badge badge-gold">
            {viewerPublic.totalScore} pt ({myDeadwood} in mano)
          </span>
          <span className="badge badge-muted">
            🛒 {viewerPublic.buysUsed}/{viewerPublic.maxBuys}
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

        <div className="hand-scroll">
          <div className="hand-cards-strip">
            {orderedHand.map((card) => (
              <CardView
                key={card.id}
                card={card}
                colorblind={st.colorblind}
                selected={st.selectedIds.includes(card.id)}
                tutorHighlight={tutorCardSet.has(card.id)}
                onClick={() => st.toggleCardSelect(card.id)}
                draggable
                onDragStart={() => setDraggedCardId(card.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedCardId) st.reorderHand(draggedCardId, card.id);
                  setDraggedCardId(null);
                }}
              />
            ))}
          </div>
        </div>

        <div className="action-bar" style={{ paddingBottom: '0.15rem' }}>
          <button
            type="button"
            className={possibleOpenings.length > 0 && !view.viewerHasOpened ? 'btn btn-gold' : 'btn btn-primary'}
            disabled={view.phase !== 'PLAY' || !isMyTurn}
            onClick={handleOpenOrMeld}
          >
            {!view.viewerHasOpened
              ? possibleOpenings.length > 0
                ? 'Apri Ora! ✨'
                : 'Apri'
              : st.selectedIds.length >= 3
                ? 'Cala Combinazione'
                : 'Attacca'}
            <span className="kbd-hint">↵</span>
          </button>

          <button
            type="button"
            className="btn btn-danger"
            disabled={view.phase !== 'PLAY' || !isMyTurn || st.selectedIds.length !== 1}
            onClick={handleDiscard}
          >
            Scarta
          </button>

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
          <div className="glass-panel" style={{ width: 'min(520px, 100%)', padding: '1.25rem' }}>
            <h2 style={{ margin: '0 0 0.25rem', color: '#fbbf24' }}>
              {view.phase === 'MATCH_END'
                ? `🏆 Vince ${view.players.find((p) => p.id === view.winnerId)?.name ?? '—'}!`
                : `Fine Mano ${view.lastHandSummary.handNumber}/${view.totalHands}`}
            </h2>
            <p style={{ margin: '0 0 0.9rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              {view.lastHandSummary.closedInHand
                ? 'Chiusura IN MANO! I punti degli avversari sono raddoppiati (2×)!'
                : view.lastHandSummary.stalemate
                  ? 'Tallone esaurito: punteggi calcolati sulle carte rimaste.'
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
