import { memo, useEffect, useRef } from 'react';
import type { PlayingCard, Suit } from '@ramino/shared';
import { RANK_LABELS, SUIT_SYMBOLS, type GameEventLog, type PlayerGameView } from '@ramino/engine';
import type { CardBackStyle } from './CardView';
import './TableFlightLayer.css';

export interface TableFlightLayerProps {
  view: PlayerGameView;
  tableRef: React.RefObject<HTMLDivElement | null>;
  cardBack: CardBackStyle;
  colorblind: boolean;
}

interface FlightSpec {
  type: GameEventLog['type'];
  card?: PlayingCard;
  faceDown: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromRot: number;
  toRot: number;
  delayMs: number;
  durationMs: number;
  pendingEl?: HTMLElement | null;
}

type FlightEvent = GameEventLog & {
  cards?: PlayingCard[];
  meldId?: string;
};

interface PooledNode {
  el: HTMLDivElement;
  busy: boolean;
  anim: Animation | null;
  pendingEl: HTMLElement | null;
  fallbackTimer: number | null;
}

const INITIAL_POOL_SIZE = 16;

function escapeSelectorAttr(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

function getSuitColor(suit: Suit | null, colorblind: boolean): string {
  if (!suit) return '#b45309';
  if (colorblind) {
    switch (suit) {
      case 'H': return '#dc2626';
      case 'D': return '#2563eb';
      case 'C': return '#15803d';
      case 'S': return '#111827';
    }
  }
  return suit === 'H' || suit === 'D' ? '#dc2626' : '#111827';
}

function setNodeFace(
  el: HTMLDivElement,
  card: PlayingCard | undefined,
  faceDown: boolean,
  cardBack: CardBackStyle,
  colorblind: boolean
): void {
  if (faceDown || !card) {
    const src = cardBack === 'royal' ? '/assets/card-back-royal.png' : '/assets/card-back-crimson.svg';
    el.innerHTML = `<div class="playing-card back small"><img src="${src}" alt="" decoding="async" /></div>`;
    return;
  }
  const rankText = card.isJoker ? '★' : card.rank ? RANK_LABELS[card.rank] : '?';
  const suitSym = card.isJoker ? 'JOK' : card.suit ? SUIT_SYMBOLS[card.suit] : '';
  const color = getSuitColor(card.suit, colorblind);
  const centerSym = card.isJoker ? '🃏' : suitSym;
  const jokerCls = card.isJoker ? ' joker' : '';
  const symSize = card.isJoker ? '0.52em' : '0.88em';
  el.innerHTML =
    `<span class="playing-card small${jokerCls}" style="color:${color}">` +
    `<span class="card-corner"><span>${rankText}</span><span style="font-size:${symSize}">${suitSym}</span></span>` +
    `<span class="card-center-suit">${centerSym}</span>` +
    `<span class="card-corner" style="align-self:flex-end;transform:rotate(180deg)"><span>${rankText}</span><span style="font-size:${symSize}">${suitSym}</span></span>` +
    `</span>`;
}

function incrementPending(el: HTMLElement | null | undefined, map: Map<HTMLElement, number>): void {
  if (!el) return;
  const count = (map.get(el) ?? 0) + 1;
  map.set(el, count);
  el.setAttribute('data-flight-pending', '1');
}

function decrementPending(el: HTMLElement | null | undefined, map: Map<HTMLElement, number>): void {
  if (!el) return;
  const next = (map.get(el) ?? 1) - 1;
  if (next <= 0) {
    map.delete(el);
    el.removeAttribute('data-flight-pending');
  } else {
    map.set(el, next);
  }
}

export const TableFlightLayer = memo(function TableFlightLayer({
  view,
  tableRef,
  cardBack,
  colorblind,
}: TableFlightLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const poolRef = useRef<PooledNode[]>([]);
  const pendingCountsRef = useRef<Map<HTMLElement, number>>(new Map());
  const lastSeqRef = useRef<number | null>(null);
  const lastScopeRef = useRef<string>('');
  const pendingRafRef = useRef<number>(0);

  const scopeKey = `${view.matchId}:${view.handNumber}`;

  // Release a pooled flight node back to idle state (zero DOM thrashing)
  const releaseNode = useRef((node: PooledNode) => {
    if (!node.busy) return;
    node.busy = false;
    if (node.fallbackTimer !== null) {
      window.clearTimeout(node.fallbackTimer);
      node.fallbackTimer = null;
    }
    if (node.anim) {
      try { node.anim.cancel(); } catch { /* ignore */ }
      node.anim = null;
    }
    if (node.pendingEl) {
      decrementPending(node.pendingEl, pendingCountsRef.current);
      node.pendingEl = null;
    }
    node.el.removeAttribute('data-testid');
    node.el.removeAttribute('data-flight-type');
    node.el.style.willChange = 'auto';
    node.el.style.display = 'none';
  });

  const cancelAllFlights = useRef(() => {
    if (pendingRafRef.current) {
      window.cancelAnimationFrame(pendingRafRef.current);
      pendingRafRef.current = 0;
    }
    for (const node of poolRef.current) {
      releaseNode.current(node);
    }
    for (const el of pendingCountsRef.current.keys()) {
      el.removeAttribute('data-flight-pending');
    }
    pendingCountsRef.current.clear();
  });

  // Pre-warm DOM node pool once & handle background suspension cleanly
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    while (poolRef.current.length < INITIAL_POOL_SIZE) {
      const el = document.createElement('div');
      el.className = 'flight-card';
      el.style.display = 'none';
      el.style.willChange = 'auto';
      layer.appendChild(el);
      poolRef.current.push({ el, busy: false, anim: null, pendingEl: null, fallbackTimer: null });
    }

    const cancelAll = cancelAllFlights.current;
    const onVisibility = () => {
      if (document.hidden) cancelAll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAll();
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    if (lastScopeRef.current !== scopeKey || lastSeqRef.current === null) {
      lastScopeRef.current = scopeKey;
      lastSeqRef.current = view.events.at(-1)?.seq ?? 0;
      cancelAllFlights.current();
      return;
    }

    const prevSeq = lastSeqRef.current;
    const newEvents = view.events.filter((e) => e.seq > prevSeq) as FlightEvent[];
    if (newEvents.length === 0) return;

    lastSeqRef.current = newEvents.at(-1)!.seq;

    if (
      typeof window === 'undefined' ||
      document.hidden ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      return;
    }

    let cancelled = false;
    pendingRafRef.current = window.requestAnimationFrame(() => {
      pendingRafRef.current = 0;
      if (cancelled) return;
      const tableEl = tableRef.current;
      if (!tableEl) return;

      // === SINGLE-PASS READ PHASE (prevents forced layout thrashing) ===
      const base = tableEl.getBoundingClientRect();
      const fallback = { x: base.width * 0.5, y: base.height * 0.5 };

      const centerOf = (el: Element | null): { x: number; y: number } | null => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return null;
        return {
          x: r.left - base.left + r.width * 0.5,
          y: r.top - base.top + r.height * 0.5,
        };
      };

      const stockPt = centerOf(tableEl.querySelector('[data-flight-anchor="stock"]')) ?? fallback;
      const discardPt = centerOf(tableEl.querySelector('[data-flight-anchor="discard"]')) ?? fallback;
      const handEl = tableEl.querySelector('[data-flight-anchor="hand"]');
      const handPt = centerOf(handEl) ?? fallback;
      const showcasePt = centerOf(tableEl.querySelector('.melds-showcase')) ?? fallback;

      const seatCache = new Map<string, { x: number; y: number }>();
      const playerAnchor = (pid?: string): { x: number; y: number } => {
        if (!pid) return fallback;
        if (pid === view.viewerId) return handPt;
        const cached = seatCache.get(pid);
        if (cached) return cached;
        const escaped = escapeSelectorAttr(pid);
        const pt = centerOf(tableEl.querySelector(`[data-seat-id="${escaped}"]`)) ?? fallback;
        seatCache.set(pid, pt);
        return pt;
      };

      const meldCache = new Map<string, { x: number; y: number }>();
      const meldAnchor = (meldId?: string): { x: number; y: number } => {
        if (!meldId) return showcasePt;
        const cached = meldCache.get(meldId);
        if (cached) return cached;
        const escaped = escapeSelectorAttr(meldId);
        const target =
          tableEl.querySelector(`[data-meld-id="${escaped}"]`) ??
          tableEl.querySelector(`[data-poker-stack-id="${escaped}"]`);
        const pt = centerOf(target) ?? showcasePt;
        meldCache.set(meldId, pt);
        return pt;
      };

      const findHandCardEl = (cardId?: string): HTMLElement | null => {
        if (!cardId) return null;
        const escaped = escapeSelectorAttr(cardId);
        return tableEl.querySelector<HTMLElement>(`.hand-cards-strip [data-card-id="${escaped}"]`);
      };

      const findMeldCardEl = (meldId: string | undefined, idx: number, total: number): HTMLElement | null => {
        if (!meldId) return null;
        const escaped = escapeSelectorAttr(meldId);
        const cards = tableEl.querySelectorAll<HTMLElement>(`[data-meld-id="${escaped}"] .playing-card`);
        if (cards.length === 0) return null;
        return cards[Math.min(cards.length - 1, Math.max(0, cards.length - total + idx))] ?? null;
      };

      const specs: FlightSpec[] = [];
      const latestViewerCard = view.viewerHand.at(-1);

      for (const ev of newEvents) {
        switch (ev.type) {
          case 'DRAW_STOCK': {
            const toPlayer = ev.playerId === view.viewerId;
            const pendingEl = toPlayer ? findHandCardEl(latestViewerCard?.id) : null;
            const to = (pendingEl ? centerOf(pendingEl) : null) ?? playerAnchor(ev.playerId);
            specs.push({
              type: ev.type,
              faceDown: true,
              fromX: stockPt.x,
              fromY: stockPt.y,
              toX: to.x,
              toY: to.y,
              fromRot: -5,
              toRot: 0,
              delayMs: 0,
              durationMs: 440,
              pendingEl,
            });
            break;
          }
          case 'DRAW_DISCARD': {
            const toPlayer = ev.playerId === view.viewerId;
            const pendingEl = toPlayer ? findHandCardEl(ev.card?.id) : null;
            const to = (pendingEl ? centerOf(pendingEl) : null) ?? playerAnchor(ev.playerId);
            specs.push({
              type: ev.type,
              card: ev.card,
              faceDown: !ev.card,
              fromX: discardPt.x,
              fromY: discardPt.y,
              toX: to.x,
              toY: to.y,
              fromRot: -4,
              toRot: 0,
              delayMs: 0,
              durationMs: 440,
              pendingEl,
            });
            break;
          }
          case 'BUY': {
            const toPlayer = ev.playerId === view.viewerId;
            const pendingMain = toPlayer ? findHandCardEl(ev.card?.id) : null;
            const to = (pendingMain ? centerOf(pendingMain) : null) ?? playerAnchor(ev.playerId);
            specs.push({
              type: ev.type,
              card: ev.card,
              faceDown: !ev.card,
              fromX: discardPt.x,
              fromY: discardPt.y,
              toX: to.x,
              toY: to.y,
              fromRot: -4,
              toRot: 0,
              delayMs: 0,
              durationMs: 460,
              pendingEl: pendingMain,
            });
            const parsed = parseInt((ev.detail ?? '').replace(/\D/g, ''), 10);
            const penaltyCount = Math.min(3, Math.max(1, Number.isFinite(parsed) && parsed > 0 ? parsed : 1));
            const fallbackTo = playerAnchor(ev.playerId);
            for (let i = 0; i < penaltyCount; i++) {
              specs.push({
                type: ev.type,
                faceDown: true,
                fromX: stockPt.x,
                fromY: stockPt.y,
                toX: fallbackTo.x,
                toY: fallbackTo.y,
                fromRot: -6,
                toRot: (i - (penaltyCount - 1) * 0.5) * 2.5,
                delayMs: 65 * (i + 1),
                durationMs: 420,
              });
            }
            break;
          }
          case 'DISCARD': {
            const from = playerAnchor(ev.playerId);
            const pendingEl =
              view.discardTop?.id === ev.card?.id
                ? tableEl.querySelector<HTMLElement>('.discard-target .playing-card')
                : null;
            specs.push({
              type: ev.type,
              card: ev.card,
              faceDown: !ev.card,
              fromX: from.x,
              fromY: from.y,
              toX: discardPt.x,
              toY: discardPt.y,
              fromRot: -3,
              toRot: 3,
              delayMs: 0,
              durationMs: 420,
              pendingEl,
            });
            break;
          }
          case 'OPEN':
          case 'MELD': {
            const cards = (ev.cards && ev.cards.length > 0 ? ev.cards : ev.card ? [ev.card] : []).slice(0, 13);
            const from = playerAnchor(ev.playerId);
            const baseTo = meldAnchor(ev.meldId);
            cards.forEach((card, i) => {
              const targetCard = findMeldCardEl(ev.meldId, i, cards.length);
              const to = (targetCard ? centerOf(targetCard) : null) ?? baseTo;
              specs.push({
                type: ev.type,
                card,
                faceDown: false,
                fromX: from.x,
                fromY: from.y,
                toX: to.x,
                toY: to.y,
                fromRot: -3,
                toRot: (i - (cards.length - 1) * 0.5) * 2.2,
                delayMs: i * (cards.length > 6 ? 55 : 70),
                durationMs: 460,
                pendingEl: targetCard,
              });
            });
            break;
          }
          case 'ATTACH': {
            const cards = (ev.cards && ev.cards.length > 0 ? ev.cards : ev.card ? [ev.card] : []).slice(0, 4);
            const from = playerAnchor(ev.playerId);
            const baseTo = meldAnchor(ev.meldId);
            cards.forEach((card, i) => {
              const targetCard = findMeldCardEl(ev.meldId, i, cards.length);
              const to = (targetCard ? centerOf(targetCard) : null) ?? baseTo;
              specs.push({
                type: ev.type,
                card,
                faceDown: false,
                fromX: from.x,
                fromY: from.y,
                toX: to.x,
                toY: to.y,
                fromRot: -3,
                toRot: 0,
                delayMs: i * 65,
                durationMs: 450,
                pendingEl: targetCard,
              });
            });
            break;
          }
          case 'JOKER_SWAP': {
            const player = playerAnchor(ev.playerId);
            const meld = meldAnchor(ev.meldId);
            if (ev.cards?.[0]) {
              specs.push({
                type: ev.type,
                card: ev.cards[0],
                faceDown: false,
                fromX: player.x,
                fromY: player.y,
                toX: meld.x,
                toY: meld.y,
                fromRot: -4,
                toRot: 0,
                delayMs: 0,
                durationMs: 460,
              });
            }
            if (ev.cards?.[1]) {
              const toPlayer = ev.playerId === view.viewerId;
              const pendingEl = toPlayer ? findHandCardEl(ev.cards[1].id) : null;
              specs.push({
                type: ev.type,
                card: ev.cards[1],
                faceDown: false,
                fromX: meld.x,
                fromY: meld.y,
                toX: player.x,
                toY: player.y,
                fromRot: 4,
                toRot: 0,
                delayMs: 65,
                durationMs: 460,
                pendingEl,
              });
            }
            break;
          }
          default:
            break;
        }
      }

      if (specs.length === 0) return;

      // === WRITE PHASE (pooled DOM nodes + GPU WAAPI, zero React setState!) ===
      const acquireNode = (): PooledNode => {
        const idle = poolRef.current.find((n) => !n.busy);
        if (idle) return idle;
        const el = document.createElement('div');
        el.className = 'flight-card';
        el.style.display = 'none';
        el.style.willChange = 'auto';
        layer.appendChild(el);
        const created: PooledNode = { el, busy: false, anim: null, pendingEl: null, fallbackTimer: null };
        poolRef.current.push(created);
        return created;
      };

      for (const spec of specs) {
        const node = acquireNode();
        node.busy = true;
        node.pendingEl = spec.pendingEl ?? null;
        if (node.pendingEl) {
          incrementPending(node.pendingEl, pendingCountsRef.current);
        }

        const el = node.el;
        setNodeFace(el, spec.card, spec.faceDown, cardBack, colorblind);
        el.setAttribute('data-testid', 'card-flight');
        el.setAttribute('data-flight-type', spec.type);
        el.style.willChange = 'transform, opacity';
        el.style.transform = `translate3d(${spec.fromX}px, ${spec.fromY}px, 0) rotate(${spec.fromRot}deg) scale(0.93)`;
        el.style.opacity = '0.15';
        el.style.display = 'block';

        const midX = (spec.fromX + spec.toX) * 0.5;
        const midY = (spec.fromY + spec.toY) * 0.5 - 10;
        const midRot = (spec.fromRot + spec.toRot) * 0.5;

        if (typeof el.animate === 'function') {
          const anim = el.animate(
            [
              {
                transform: `translate3d(${spec.fromX}px, ${spec.fromY}px, 0) rotate(${spec.fromRot}deg) scale(0.93)`,
                opacity: 0.15,
                offset: 0,
              },
              {
                transform: `translate3d(${spec.fromX * 0.86 + spec.toX * 0.14}px, ${spec.fromY * 0.86 + spec.toY * 0.14 - 3}px, 0) rotate(${spec.fromRot * 0.86 + spec.toRot * 0.14}deg) scale(0.96)`,
                opacity: 1,
                offset: 0.12,
              },
              {
                transform: `translate3d(${midX}px, ${midY}px, 0) rotate(${midRot}deg) scale(1)`,
                opacity: 1,
                offset: 0.5,
              },
              {
                transform: `translate3d(${spec.toX}px, ${spec.toY}px, 0) rotate(${spec.toRot}deg) scale(0.98)`,
                opacity: 1,
                offset: 0.92,
              },
              {
                transform: `translate3d(${spec.toX}px, ${spec.toY}px, 0) rotate(${spec.toRot}deg) scale(0.98)`,
                opacity: 0,
                offset: 1,
              },
            ],
            {
              duration: spec.durationMs,
              delay: spec.delayMs,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'both',
            }
          );
          node.anim = anim;
          anim.onfinish = () => releaseNode.current(node);
          anim.oncancel = () => releaseNode.current(node);
          // Safety net in case a browser suspends WAAPI callbacks
          node.fallbackTimer = window.setTimeout(
            () => releaseNode.current(node),
            spec.durationMs + spec.delayMs + 220
          );
        } else {
          node.fallbackTimer = window.setTimeout(
            () => releaseNode.current(node),
            spec.durationMs + spec.delayMs
          );
        }
      }
    });

    return () => {
      cancelled = true;
      if (pendingRafRef.current) {
        window.cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = 0;
      }
    };
  }, [scopeKey, view.events, view.viewerId, view.viewerHand, view.discardTop, cardBack, colorblind, tableRef]);

  return <div ref={layerRef} className="table-flight-layer" aria-hidden="true" />;
});
