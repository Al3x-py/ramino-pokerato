import { useEffect, useState } from 'react';
import { useGameStore } from '../store';
import { CasinoChipIcon } from './CasinoChipIcon';

export interface CasinoBankrollBarProps {
  chips: number;
  trophies: number;
  level: number;
  progressPct: number;
  levelWinBonus: number;
  lastFreeClaimAt: number;
  cooldownMs?: number; // default 14_400_000 (4h)
  freeBonusChips?: number; // default 300
  compact?: boolean;
  isAdmin?: boolean;
  onClaimFreeChips: () => void;
}

const DEFAULT_COOLDOWN_MS = 14_400_000;
const DEFAULT_FREE_BONUS_CHIPS = 300;

function formatHHMMSS(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function CasinoBankrollBar({
  chips,
  trophies,
  level,
  progressPct,
  levelWinBonus,
  lastFreeClaimAt,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  freeBonusChips = DEFAULT_FREE_BONUS_CHIPS,
  compact = false,
  isAdmin = false,
  onClaimFreeChips,
}: CasinoBankrollBarProps) {
  const highlight = useGameStore(st => st.bonusHighlight);
  const [now, setNow] = useState(() => Date.now());

  const elapsedMs = Math.max(0, now - lastFreeClaimAt);
  const remainingMs = lastFreeClaimAt > 0 ? Math.max(0, cooldownMs - elapsedMs) : 0;
  const ready = remainingMs === 0;

  const isCooling = remainingMs > 0;

  useEffect(() => {
    setNow(Date.now());
  }, [lastFreeClaimAt, cooldownMs]);

  useEffect(() => {
    if (!isCooling) return;

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isCooling, lastFreeClaimAt, cooldownMs]);

  const clampedPct = Math.max(0, Math.min(100, progressPct));

  return (
    <div className={compact ? 'bankroll-bar bankroll-compact' : 'bankroll-bar'}>
      <div
        className="bankroll-pill bankroll-chips"
        data-testid="wallet-chips"
        title={isAdmin ? 'Crediti infiniti (ADMIN)' : undefined}
      >
        <CasinoChipIcon size={18} color="gold" />
        <span className="bankroll-value">{isAdmin ? '∞' : chips.toLocaleString('it-IT')}</span>
      </div>

      <button
        type="button"
        className={`bankroll-claim-btn ${ready ? 'ready' : 'cooling'}`}
        data-testid="claim-free-chips"
        disabled={!ready}
        style={highlight && ready ? { outline: '3px solid #fff3a6', outlineOffset: 3, boxShadow: '0 0 18px #fbbf24' } : undefined}
        onClick={onClaimFreeChips}
      >
        {ready ? `+${freeBonusChips} 🎁` : `⏱ ${formatHHMMSS(remainingMs)}`}
      </button>

      <div
        className="bankroll-pill bankroll-level"
        data-testid="wallet-level"
        title={`Bonus vittoria livello: +${levelWinBonus} Fiche`}
      >
        <span className="bankroll-level-meta">
          <strong>Lv. {level}</strong>
          <span aria-hidden="true">·</span>
          <span>🏆 {trophies.toLocaleString('it-IT')}</span>
        </span>
        <div className="bankroll-progress-track" aria-hidden="true">
          <div
            className="bankroll-progress-fill"
            style={{ width: `${clampedPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
