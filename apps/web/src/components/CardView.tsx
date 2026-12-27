import { memo, useCallback } from 'react';
import type { PlayingCard, Suit } from '@ramino/shared';
import { RANK_LABELS, SUIT_SYMBOLS } from '@ramino/engine';

export type CardBackStyle = 'royal' | 'crimson';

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

export const CardView = memo(function CardView({
  card,
  selected = false,
  tutorHighlight = false,
  playableMeld = false,
  coachBadge = false,
  small = false,
  meld = false,
  colorblind = true,
  onClick,
  onCardClick,
  draggable = false,
  onDragStart,
  onCardDragStart,
  onDragOver,
  onCardDragOver,
  onDrop,
  onCardDrop,
  staticFace = false,
  cardId, group, gap,
  dropIndicator,
  style
}: {
  card: PlayingCard;
  selected?: boolean;
  tutorHighlight?: boolean;
  playableMeld?: boolean;
  coachBadge?: boolean;
  small?: boolean;
  meld?: boolean;
  colorblind?: boolean;
  onClick?: () => void;
  onCardClick?: (cardId: string) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onCardDragStart?: (cardId: string, e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onCardDragOver?: (cardId: string, e: React.DragEvent) => void;
  staticFace?: boolean;
  cardId?: string;
  group?: number;
  gap?: boolean;
  dropIndicator?: 'before' | 'after';
  onDrop?: (e: React.DragEvent) => void;
  onCardDrop?: (cardId: string, e: React.DragEvent) => void;
  style?: React.CSSProperties;
}) {
  const rankText = card.isJoker ? '★' : card.rank ? RANK_LABELS[card.rank] : '?';
  const suitSym = card.isJoker ? 'JOK' : card.suit ? SUIT_SYMBOLS[card.suit] : '';
  const color = getSuitColor(card.suit, colorblind);
  const label = card.isJoker
    ? 'Jolly'
    : `${rankText} di ${card.suit === 'H' ? 'Cuori' : card.suit === 'D' ? 'Quadri' : card.suit === 'C' ? 'Fiori' : 'Picche'}`;

  const handleClick = useCallback(() => {
    if (onCardClick && cardId) onCardClick(cardId);
    else if (onClick) onClick();
  }, [onCardClick, cardId, onClick]);

  const handleDragStart = useCallback((e: React.DragEvent) => {
    if (onCardDragStart && cardId) onCardDragStart(cardId, e);
    else if (onDragStart) onDragStart(e);
  }, [onCardDragStart, cardId, onDragStart]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (onCardDragOver && cardId) onCardDragOver(cardId, e);
    else if (onDragOver) onDragOver(e);
  }, [onCardDragOver, cardId, onDragOver]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    if (onCardDrop && cardId) onCardDrop(cardId, e);
    else if (onDrop) onDrop(e);
  }, [onCardDrop, cardId, onDrop]);

  const Face = staticFace ? 'span' : 'button';
  return (
    <Face
      data-card-id={cardId}
      data-group={group}
      data-gap={gap || undefined}
      data-drop-indicator={dropIndicator}
      type={staticFace ? undefined : 'button'}
      className={`playing-card ${small ? 'small' : ''} ${meld ? 'meld-card' : ''} ${card.isJoker ? 'joker' : ''} ${selected ? 'selected' : ''} ${tutorHighlight ? 'tutor-highlight' : ''} ${playableMeld ? 'playable-meld' : ''} ${dropIndicator ? `drop-${dropIndicator}` : ''}`}
      style={{ color, ...style }}
      aria-label={label}
      aria-pressed={staticFace ? undefined : selected}
      onClick={staticFace ? undefined : handleClick}
      draggable={draggable}
      onDragStart={draggable ? handleDragStart : undefined}
      onDragOver={onCardDragOver || onDragOver ? handleDragOver : undefined}
      onDrop={onCardDrop || onDrop ? handleDrop : undefined}
    >
      <span className="card-corner">
        <span>{rankText}</span>
        <span style={{ fontSize: card.isJoker ? '0.52em' : '0.88em' }}>{suitSym}</span>
      </span>
      <span className="card-center-suit" aria-hidden="true">
        {card.isJoker ? '🃏' : suitSym}
      </span>
      <span className="card-corner" style={{ alignSelf: 'flex-end', transform: 'rotate(180deg)' }} aria-hidden="true">
        <span>{rankText}</span>
        <span style={{ fontSize: card.isJoker ? '0.52em' : '0.88em' }}>{suitSym}</span>
      </span>
      {coachBadge && !small && (
        <span className="coach-card-badge" aria-hidden="true">★</span>
      )}
    </Face>
  );
});

export const CardBack = memo(function CardBack({
  style = 'royal',
  small = false,
  badge
}: {
  style?: CardBackStyle;
  small?: boolean;
  badge?: string | number;
}) {
  const src = style === 'royal' ? '/assets/card-back-royal.png' : '/assets/card-back-crimson.svg';
  return (
    <div className={`playing-card back ${small ? 'small' : ''}`} aria-hidden="true">
      <img src={src} alt="" decoding="async" />
      {badge !== undefined && (
        <span
          style={{
            position: 'absolute',
            bottom: 4,
            right: 4,
            background: 'rgba(4, 20, 14, 0.88)',
            color: '#fcd34d',
            border: '1px solid #fbbf24',
            borderRadius: 999,
            fontSize: '0.68rem',
            fontWeight: 800,
            padding: '1px 5px'
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
});
