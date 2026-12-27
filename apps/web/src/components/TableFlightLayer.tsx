import { useEffect, useRef, useState } from 'react';
import type { PlayingCard } from '@ramino/shared';
import type { GameEventLog, PlayerGameView } from '@ramino/engine';
import { CardBack, CardView, type CardBackStyle } from './CardView';
import './TableFlightLayer.css';

export interface TableFlightLayerProps {
  view: PlayerGameView;
  tableRef: React.RefObject<HTMLDivElement | null>;
  cardBack: CardBackStyle;
  colorblind: boolean;
}

interface FlightItem {
  id: string;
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
}

type FlightEvent = GameEventLog & {
  cards?: PlayingCard[];
  meldId?: string;
};

const MAX_CONCURRENT_FLIGHTS = 20;

function escapeSelectorAttr(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

export function TableFlightLayer({
  view,
  tableRef,
  cardBack,
  colorblind,
}: TableFlightLayerProps) {
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const lastSeqRef = useRef<number | null>(null);
  const lastScopeRef = useRef<string>('');
  const timersRef = useRef<number[]>([]);

  const scopeKey = `${view.matchId}:${view.handNumber}`;

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (lastScopeRef.current !== scopeKey || lastSeqRef.current === null) {
      lastScopeRef.current = scopeKey;
      lastSeqRef.current = view.events.at(-1)?.seq ?? 0;
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
      timersRef.current = [];
      setFlights([]);
      return;
    }

    const prevSeq = lastSeqRef.current;
    const newEvents = view.events.filter((e) => e.seq > prevSeq) as FlightEvent[];
    if (newEvents.length === 0) return;

    lastSeqRef.current = newEvents.at(-1)!.seq;

    if (
      typeof window === 'undefined' || document.hidden ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      return;
    }

    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const tableEl = tableRef.current;
      if (!tableEl) return;

      const base = tableEl.getBoundingClientRect();
      const fallback = { x: base.width / 2, y: base.height / 2 };

      const centerOf = (el: Element | null): { x: number; y: number } | null => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          x: r.left - base.left + r.width / 2,
          y: r.top - base.top + r.height / 2,
        };
      };

      const playerAnchor = (pid?: string): { x: number; y: number } => {
        if (!pid) return fallback;
        if (pid === view.viewerId) {
          return centerOf(tableEl.querySelector('[data-flight-anchor="hand"]')) ?? fallback;
        }
        const escaped = escapeSelectorAttr(pid);
        return centerOf(tableEl.querySelector(`[data-seat-id="${escaped}"]`)) ?? fallback;
      };

      const stockAnchor = (): { x: number; y: number } =>
        centerOf(tableEl.querySelector('[data-flight-anchor="stock"]')) ?? fallback;

      const discardAnchor = (): { x: number; y: number } =>
        centerOf(tableEl.querySelector('[data-flight-anchor="discard"]')) ?? fallback;

      const meldAnchor = (meldId?: string): { x: number; y: number } => {
        if (meldId) {
          const escaped = escapeSelectorAttr(meldId);
          const target =
            tableEl.querySelector(`[data-meld-id="${escaped}"]`) ??
            tableEl.querySelector(`[data-poker-stack-id="${escaped}"]`);
          const pt = centerOf(target);
          if (pt) return pt;
        }
        return centerOf(tableEl.querySelector('.melds-showcase')) ?? fallback;
      };

      const created: FlightItem[] = [];
      let subIdx = 0;
      const nextId = (seq: number) => `${scopeKey}:${seq}:${subIdx++}`;

      for (const ev of newEvents) {
        switch (ev.type) {
          case 'DRAW_STOCK': {
            const from = stockAnchor();
            const to = playerAnchor(ev.playerId);
            created.push({
              id: nextId(ev.seq),
              type: ev.type,
              faceDown: true,
              fromX: from.x,
              fromY: from.y,
              toX: to.x,
              toY: to.y,
              fromRot: -6,
              toRot: 0,
              delayMs: 0,
              durationMs: 440,
            });
            break;
          }
          case 'DRAW_DISCARD': {
            const from = discardAnchor();
            const to = playerAnchor(ev.playerId);
            created.push({
              id: nextId(ev.seq),
              type: ev.type,
              card: ev.card,
              faceDown: !ev.card,
              fromX: from.x,
              fromY: from.y,
              toX: to.x,
              toY: to.y,
              fromRot: -5,
              toRot: 0,
              delayMs: 0,
              durationMs: 440,
            });
            break;
          }
          case 'BUY': {
            const fromDiscard = discardAnchor();
            const fromStock = stockAnchor();
            const to = playerAnchor(ev.playerId);
            created.push({
              id: nextId(ev.seq),
              type: ev.type,
              card: ev.card,
              faceDown: !ev.card,
              fromX: fromDiscard.x,
              fromY: fromDiscard.y,
              toX: to.x,
              toY: to.y,
              fromRot: -5,
              toRot: 0,
              delayMs: 0,
              durationMs: 460,
            });
            const parsed = parseInt((ev.detail ?? '').replace(/\D/g, ''), 10);
            const penaltyCount = Math.min(3, Math.max(1, Number.isFinite(parsed) && parsed > 0 ? parsed : 1));
            for (let i = 0; i < penaltyCount; i++) {
              created.push({
                id: nextId(ev.seq),
                type: ev.type,
                faceDown: true,
                fromX: fromStock.x,
                fromY: fromStock.y,
                toX: to.x,
                toY: to.y,
                fromRot: -8,
                toRot: (i - (penaltyCount - 1) / 2) * 3,
                delayMs: 70 * (i + 1),
                durationMs: 420,
              });
            }
            break;
          }
          case 'DISCARD': {
            const from = playerAnchor(ev.playerId);
            const to = discardAnchor();
            created.push({
              id: nextId(ev.seq),
              type: ev.type,
              card: ev.card,
              faceDown: !ev.card,
              fromX: from.x,
              fromY: from.y,
              toX: to.x,
              toY: to.y,
              fromRot: -4,
              toRot: 5,
              delayMs: 0,
              durationMs: 420,
            });
            break;
          }
          case 'OPEN':
          case 'MELD': {
            const cards = (
              ev.cards && ev.cards.length > 0 ? ev.cards : ev.card ? [ev.card] : []
            ).slice(0, 13);
            const from = playerAnchor(ev.playerId);
            const to = meldAnchor(ev.meldId);
            cards.forEach((card, i) => {
              created.push({
                id: nextId(ev.seq),
                type: ev.type,
                card,
                faceDown: false,
                fromX: from.x,
                fromY: from.y,
                toX: to.x,
                toY: to.y,
                fromRot: -4,
                toRot: (i - (cards.length - 1) / 2) * 3.5,
                delayMs: i * (cards.length > 6 ? 55 : 75),
                durationMs: 480,
              });
            });
            break;
          }
          case 'ATTACH': {
            const cards = (
              ev.cards && ev.cards.length > 0 ? ev.cards : ev.card ? [ev.card] : []
            ).slice(0, 4);
            const from = playerAnchor(ev.playerId);
            const to = meldAnchor(ev.meldId);
            cards.forEach((card, i) => {
              created.push({
                id: nextId(ev.seq),
                type: ev.type,
                card,
                faceDown: false,
                fromX: from.x,
                fromY: from.y,
                toX: to.x,
                toY: to.y,
                fromRot: -4,
                toRot: 0,
                delayMs: i * 75,
                durationMs: 460,
              });
            });
            break;
          }
          case 'JOKER_SWAP': {
            const player = playerAnchor(ev.playerId);
            const meld = meldAnchor(ev.meldId);
            if (ev.cards?.[0]) {
              created.push({
                id: nextId(ev.seq),
                type: ev.type,
                card: ev.cards[0],
                faceDown: false,
                fromX: player.x,
                fromY: player.y,
                toX: meld.x,
                toY: meld.y,
                fromRot: -5,
                toRot: 0,
                delayMs: 0,
                durationMs: 460,
              });
            }
            if (ev.cards?.[1]) {
              created.push({
                id: nextId(ev.seq),
                type: ev.type,
                card: ev.cards[1],
                faceDown: false,
                fromX: meld.x,
                fromY: meld.y,
                toX: player.x,
                toY: player.y,
                fromRot: 5,
                toRot: 0,
                delayMs: 70,
                durationMs: 460,
              });
            }
            break;
          }
          default:
            break;
        }
      }

      if (created.length === 0) return;

      setFlights((prev) => [...prev, ...created].slice(-MAX_CONCURRENT_FLIGHTS));

      for (const item of created) {
        const timer = window.setTimeout(() => {
          setFlights((prev) => prev.filter((f) => f.id !== item.id));
          timersRef.current = timersRef.current.filter((t) => t !== timer);
        }, item.durationMs + item.delayMs + 90);
        timersRef.current.push(timer);
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [scopeKey, view.events, view.viewerId, tableRef]);

  if (flights.length === 0) return null;

  return (
    <div className="table-flight-layer" aria-hidden="true">
      {flights.map((f) => (
        <div
          key={f.id}
          className="flight-card"
          data-testid="card-flight"
          data-flight-type={f.type}
          style={
            {
              '--from-x': `${f.fromX}px`,
              '--from-y': `${f.fromY}px`,
              '--to-x': `${f.toX}px`,
              '--to-y': `${f.toY}px`,
              '--from-rot': `${f.fromRot}deg`,
              '--to-rot': `${f.toRot}deg`,
              '--flight-ms': `${f.durationMs}ms`,
              '--flight-delay': `${f.delayMs}ms`,
            } as React.CSSProperties
          }
        >
          {f.faceDown || !f.card ? (
            <CardBack style={cardBack} small />
          ) : (
            <CardView card={f.card} small staticFace colorblind={colorblind} />
          )}
        </div>
      ))}
    </div>
  );
}
