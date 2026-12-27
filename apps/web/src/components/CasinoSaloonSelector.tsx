import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CasinoChipIcon, type ChipColor } from './CasinoChipIcon';

export interface SaloonItem {
  id: string;
  nameIt: string;
  nameEn: string;
  subtitleIt: string;
  subtitleEn: string;
  badge: string;
  chipColor: ChipColor;
  accent: string;
  minLevel: number;
  entryFee: number;
  tablePrize: number;
  winTrophies: number;
}

export interface CasinoSaloonSelectorProps {
  tables: readonly SaloonItem[];
  selectedTableId: string;
  playerLevel: number;
  playerChips: number;
  levelWinBonus: number;
  locale?: 'it' | 'en';
  onSelectTable: (tableId: string) => void;
}

export function CasinoSaloonSelector({
  tables,
  selectedTableId,
  playerLevel,
  playerChips,
  levelWinBonus,
  locale = 'it',
  onSelectTable,
}: CasinoSaloonSelectorProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const { scrollLeft, scrollWidth, clientWidth } = track;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const track = trackRef.current;
    if (!track) return;

    const handleScroll = () => updateScrollButtons();
    track.addEventListener('scroll', handleScroll, { passive: true });

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollButtons());
      ro.observe(track);
    }

    return () => {
      track.removeEventListener('scroll', handleScroll);
      ro?.disconnect();
    };
  }, [tables.length, updateScrollButtons]);

  const scrollByCard = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const firstCard = track.querySelector<HTMLElement>('.saloon-card');
    const nextCard = firstCard?.nextElementSibling;
    if (!firstCard || !(nextCard instanceof HTMLElement)) return;
    const step = nextCard.offsetLeft - firstCard.offsetLeft;
    track.scrollBy({
      left: direction * step,
      behavior: 'smooth',
    });
  };

  const isEn = locale === 'en';

  return (
    <section className="glass-panel saloon-section" aria-label={isEn ? 'Casino Tables' : 'Sale del Casinò'}>
      <header className="saloon-header">
        <div className="saloon-header-copy">
          <h2 className="saloon-title">
            {isEn ? 'Monte Carlo Saloons' : 'Sale del Casinò'}
          </h2>
          <p className="saloon-subtitle">
            {isEn
              ? 'Choose your table stake and climb the ranks'
              : 'Scegli il tavolo e scala le sale di Monte Carlo'}
          </p>
        </div>

        <div className="saloon-nav">
          <button
            type="button"
            className="saloon-nav-btn"
            aria-label={isEn ? 'Previous tables' : 'Tavoli precedenti'}
            disabled={!canScrollLeft}
            onClick={() => scrollByCard(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="saloon-nav-btn"
            aria-label={isEn ? 'Next tables' : 'Tavoli successivi'}
            disabled={!canScrollRight}
            onClick={() => scrollByCard(1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </header>

      <div ref={trackRef} className="saloon-track" role="list">
        {tables.map((t) => {
          const isSelected = t.id === selectedTableId;
          const isLocked = playerLevel < t.minLevel;
          const isLowChips = !isLocked && playerChips < t.entryFee;
          const name = isEn ? t.nameEn : t.nameIt;
          const subtitle = isEn ? t.subtitleEn : t.subtitleIt;
          const totalPrize = t.tablePrize + levelWinBonus;

          const cardClasses = [
            'saloon-card',
            isSelected ? 'is-selected' : '',
            isLocked ? 'is-locked' : '',
            isLowChips ? 'is-low-chips' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <article
              key={t.id}
              role="listitem"
              className={cardClasses}
              data-testid={`saloon-card-${t.id}`}
              data-selected={isSelected}
              style={{ '--saloon-accent': t.accent } as CSSProperties}
            >
              <div className="saloon-card-top">
                <div className="saloon-card-identity">
                  <span className="saloon-badge">{t.badge}</span>
                  <strong className="saloon-card-name">{name}</strong>
                  <span className="saloon-card-sub">{subtitle}</span>
                </div>
                <CasinoChipIcon size={26} color={t.chipColor} />
              </div>

              <div className="saloon-stats">
                <div className="saloon-stat-row">
                  <span className="saloon-stat-label">{isEn ? 'Entry' : 'Ingresso'}</span>
                  <strong className="saloon-stat-value">
                    {isEn ? `Entry: ${t.entryFee.toLocaleString('it-IT')}` : `Ingresso: ${t.entryFee.toLocaleString('it-IT')}`}
                  </strong>
                </div>

                <div className="saloon-stat-row">
                  <span className="saloon-stat-label">{isEn ? 'Prize' : 'Vincita'}</span>
                  <div className="saloon-prize-wrap">
                    <strong className="saloon-stat-value saloon-stat-prize">
                      {isEn ? `Prize: ${totalPrize.toLocaleString('it-IT')}` : `Vincita: ${totalPrize.toLocaleString('it-IT')}`}
                    </strong>
                    <span className="saloon-prize-note">
                      {t.tablePrize.toLocaleString('it-IT')} + {levelWinBonus.toLocaleString('it-IT')} Lv.
                    </span>
                  </div>
                </div>

                <div className="saloon-stat-row">
                  <span className="saloon-stat-label">{isEn ? 'Trophies' : 'Trofei'}</span>
                  <strong className="saloon-stat-trophies">+{t.winTrophies} 🏆</strong>
                </div>
              </div>

              <div className="saloon-card-footer">
                {isLocked ? (
                  <button
                    type="button"
                    className="saloon-action-btn is-locked"
                    disabled
                  >
                    {isEn ? `🔒 Level ${t.minLevel}` : `🔒 Livello ${t.minLevel}`}
                  </button>
                ) : isSelected ? (
                  <button
                    type="button"
                    className={`saloon-action-btn is-selected${isLowChips ? ' is-low-chips' : ''}`}
                    onClick={() => onSelectTable(t.id)}
                  >
                    <span>{isEn ? 'Active Table ✓' : 'Tavolo Attivo ✓'}</span>
                    {isLowChips && (
                      <span className="saloon-low-chip-tag">
                        {isEn ? 'Low chips' : 'Fiche basse'}
                      </span>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`saloon-action-btn is-available${isLowChips ? ' is-low-chips' : ''}`}
                    onClick={() => onSelectTable(t.id)}
                  >
                    <span>{isEn ? 'Select Table' : 'Scegli Tavolo'}</span>
                    {isLowChips && (
                      <span className="saloon-low-chip-tag">
                        {isEn ? 'Low chips' : 'Fiche basse'}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
