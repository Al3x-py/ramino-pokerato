import { useEffect, useState } from 'react';
import { CONTRACT_LABELS, type OpeningContract, type PlayingCard, type Rank, type Suit } from '@ramino/shared';
import { CANONICAL_8_CONTRACTS } from '@ramino/engine';
import { CardView } from './CardView';

function exCard(id: string, rank: Rank, suit: Suit): PlayingCard {
  return { id, deck: 0, rank, suit, isJoker: false };
}

const CONTRACT_EXAMPLES: Record<OpeningContract, Array<{ card: PlayingCard; gapBefore?: boolean }>> = {
  PAIR: [
    { card: exCard('ex-p-1', 13, 'H') },
    { card: exCard('ex-p-2', 13, 'S') }
  ],
  TWO_PAIR: [
    { card: exCard('ex-tp-1', 12, 'H') },
    { card: exCard('ex-tp-2', 12, 'C') },
    { card: exCard('ex-tp-3', 8, 'S'), gapBefore: true },
    { card: exCard('ex-tp-4', 8, 'D') }
  ],
  THREE_OF_A_KIND: [
    { card: exCard('ex-t-1', 11, 'H') },
    { card: exCard('ex-t-2', 11, 'C') },
    { card: exCard('ex-t-3', 11, 'D') }
  ],
  FULL_HOUSE: [
    { card: exCard('ex-f-1', 13, 'H') },
    { card: exCard('ex-f-2', 13, 'C') },
    { card: exCard('ex-f-3', 13, 'D') },
    { card: exCard('ex-f-4', 8, 'S'), gapBefore: true },
    { card: exCard('ex-f-5', 8, 'H') }
  ],
  STRAIGHT_5: [
    { card: exCard('ex-s-1', 13, 'S') },
    { card: exCard('ex-s-2', 13, 'H') },
    { card: exCard('ex-s-3', 13, 'D') },
    { card: exCard('ex-s-4', 4, 'C'), gapBefore: true },
    { card: exCard('ex-s-5', 5, 'C') },
    { card: exCard('ex-s-6', 6, 'C') }
  ],
  FOUR_OF_A_KIND: [
    { card: exCard('ex-pk-1', 14, 'S') },
    { card: exCard('ex-pk-2', 14, 'H') },
    { card: exCard('ex-pk-3', 14, 'D') },
    { card: exCard('ex-pk-4', 14, 'C') }
  ],
  STRAIGHT_FLUSH_5: [
    { card: exCard('ex-sf-1', 7, 'H') },
    { card: exCard('ex-sf-2', 8, 'H') },
    { card: exCard('ex-sf-3', 9, 'H') },
    { card: exCard('ex-sf-4', 10, 'H') },
    { card: exCard('ex-sf-5', 11, 'H') }
  ],
  HAND_CLOSE: [
    { card: exCard('ex-hc-1', 9, 'S') },
    { card: exCard('ex-hc-2', 9, 'H') },
    { card: exCard('ex-hc-3', 9, 'D') },
    { card: exCard('ex-hc-4', 4, 'C'), gapBefore: true },
    { card: exCard('ex-hc-5', 5, 'C') },
    { card: exCard('ex-hc-6', 6, 'C') }
  ]
};

export function SingleExtractionView({
  contract,
  colorblind,
  onStart,
  onCancel
}: {
  contract: OpeningContract;
  colorblind: boolean;
  onStart: () => void;
  onCancel: () => void;
}) {
  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const targetIdx = Math.max(0, CANONICAL_8_CONTRACTS.indexOf(contract));
  const [displayIdx, setDisplayIdx] = useState(reducedMotion ? targetIdx : (targetIdx + 3) % CANONICAL_8_CONTRACTS.length);
  const [settled, setSettled] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayIdx(targetIdx);
      setSettled(true);
      return;
    }
    let cancelled = false;
    // Decelerating wheel animation lasting ~1.65s, strictly landing on targetIdx
    const delays = [65, 70, 80, 95, 110, 125, 145, 175, 210, 250, 310];
    const startOffset = (targetIdx - (delays.length % CANONICAL_8_CONTRACTS.length) + CANONICAL_8_CONTRACTS.length) % CANONICAL_8_CONTRACTS.length;
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    setDisplayIdx(startOffset);
    setSettled(false);

    const tick = () => {
      if (cancelled) return;
      step += 1;
      if (step >= delays.length) {
        setDisplayIdx(targetIdx);
        setSettled(true);
        return;
      }
      setDisplayIdx((startOffset + step) % CANONICAL_8_CONTRACTS.length);
      timer = setTimeout(tick, delays[step]!);
    };

    timer = setTimeout(tick, delays[0]!);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [contract, targetIdx, reducedMotion]);

  const shownContract = settled ? contract : CANONICAL_8_CONTRACTS[displayIdx] ?? contract;
  const meta = CONTRACT_LABELS[shownContract];
  const example = CONTRACT_EXAMPLES[shownContract];

  return (
    <main className="deal felt-surface single-extraction-screen" role="dialog" aria-modal="true" aria-label="Estrazione apertura Partita Singola">
      <div className={`extraction-card glass-panel ${settled ? 'settled' : 'spinning'}`}>
        <div className="extraction-eyebrow">PARTITA SINGOLA</div>
        <div className="extraction-subtitle">Apertura estratta</div>
        <h1 className="extraction-title" aria-live="polite">
          {meta.it.toUpperCase()}
        </h1>
        <div className="extraction-cards-row" aria-label={`Esempio di ${meta.it}`}>
          {example.map(({ card, gapBefore }) => (
            <div key={card.id} className={`extraction-card-slot ${gapBefore ? 'with-gap' : ''}`}>
              <CardView card={card} staticFace colorblind={colorblind} />
            </div>
          ))}
        </div>
        <p className="extraction-desc">{meta.descIt}</p>
        <div className="extraction-actions">
          <button type="button" className="btn btn-gold" onClick={onStart}>
            Inizia partita
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Torna alla lobby
          </button>
        </div>
      </div>
    </main>
  );
}
