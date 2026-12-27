import { useEffect, useState } from 'react';
import type { MatchRewardSummary } from '@ramino/shared';
import './LobbyProfileRewardModal.css';

export interface LobbyProfileRewardModalProps {
  reward: MatchRewardSummary | null;
  playerName: string;
  isAdmin?: boolean;
  onClose: () => void;
}

const clampPct = (value: number): number =>
  Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

export function LobbyProfileRewardModal({
  reward,
  playerName,
  isAdmin = false,
  onClose
}: LobbyProfileRewardModalProps) {
  const [barPct, setBarPct] = useState<number>(() =>
    reward ? clampPct(reward.prevProgressPct) : 0
  );
  const [barTransition, setBarTransition] = useState<boolean>(false);
  const [displayLevel, setDisplayLevel] = useState<number>(() =>
    reward ? reward.prevLevel : 1
  );
  const [levelZooming, setLevelZooming] = useState<boolean>(false);

  useEffect(() => {
    if (!reward) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [reward, onClose]);

  useEffect(() => {
    if (!reward) return;

    const targetPct = reward.newLevel >= 100 ? 100 : clampPct(reward.newProgressPct);
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setBarTransition(false);
      setBarPct(targetPct);
      setDisplayLevel(reward.newLevel);
      setLevelZooming(reward.leveledUp);
      return;
    }

    setBarTransition(false);
    setBarPct(clampPct(reward.prevProgressPct));
    setDisplayLevel(reward.prevLevel);
    setLevelZooming(false);

    let t2 = 0;
    let t3 = 0;
    let rafId = 0;

    const t1 = window.setTimeout(() => {
      setBarTransition(true);
      setBarPct(reward.leveledUp ? 100 : targetPct);
    }, 180);

    if (reward.leveledUp) {
      t2 = window.setTimeout(() => {
        setDisplayLevel(reward.newLevel);
        setLevelZooming(true);
        setBarTransition(false);
        setBarPct(0);

        t3 = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(() => {
            setBarTransition(true);
            setBarPct(targetPct);
          });
        }, 32);
      }, 1600);
    }

    return () => {
      window.clearTimeout(t1);
      if (t2) window.clearTimeout(t2);
      if (t3) window.clearTimeout(t3);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reward]);

  if (!reward) return null;

  const trimmedName = playerName.trim() || 'Giocatore';
  const avatarLetter = trimmedName.charAt(0).toUpperCase();
  const handBonusChips = reward.handBonusChips ?? 0;
  const handsWon = reward.handsWon ?? 0;
  const isMaxLevel = displayLevel >= 100;

  return (
    <div
      className="lprm-overlay"
      data-testid="lobby-reward-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Avanzamento profilo"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="lprm-card" onClick={(event) => event.stopPropagation()}>
        <header className="lprm-header">
          <div className="lprm-avatar" aria-hidden="true">
            {avatarLetter}
          </div>
          <div className="lprm-header-copy">
            <span className="lprm-eyebrow">Circolo Sanremo · {reward.tableNameIt}</span>
            <h2 className="lprm-player-name">{trimmedName}</h2>
            <p className={`lprm-status ${reward.won ? 'is-won' : ''}`}>
              {reward.won ? 'Vittoria al tavolo!' : 'Partita completata'}
            </p>
          </div>
        </header>

        <section className="lprm-progress-section" aria-label="Progresso livello">
          <div className="lprm-level-row">
            <div className="lprm-level-badge-wrap">
              <span className={`lprm-level-badge ${levelZooming ? 'is-zooming' : ''}`}>
                Lv. {displayLevel}
              </span>
              {reward.leveledUp && levelZooming && (
                <span className="lprm-levelup-callout">LIVELLO {reward.newLevel}!</span>
              )}
            </div>
            <span className="lprm-trophy-meta">
              {isMaxLevel
                ? 'LIVELLO MAX'
                : `${reward.newTrophies.toLocaleString('it-IT')} / ${reward.nextLevelTrophies.toLocaleString('it-IT')} 🏆`}
            </span>
          </div>

          <div
            className="lprm-progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(barPct)}
            aria-label={`Progresso livello ${displayLevel}`}
          >
            <div
              className={`lprm-progress-fill ${barTransition ? 'is-animated' : ''}`}
              style={{ width: '100%', transformOrigin: 'left', transform: `scaleX(${barPct / 100})` }}
            />
          </div>
        </section>

        <div className="lprm-pills">
          <span className="lprm-pill lprm-pill-xp">+{reward.xpAwarded} XP</span>
          <span className="lprm-pill lprm-pill-trophy">+{reward.trophiesAwarded} 🏆</span>
          <span className="lprm-pill lprm-pill-chips">
            +{isAdmin ? '∞' : reward.totalChipsAwarded.toLocaleString('it-IT')} Fiche
          </span>
          {handBonusChips > 0 && (
            <span className="lprm-pill lprm-pill-bonus">
              +{handBonusChips.toLocaleString('it-IT')} bonus mani ({handsWon})
            </span>
          )}
        </div>

        <div className="lprm-actions">
          <button
            type="button"
            className="lprm-continue-btn"
            onClick={onClose}
          >
            Continua
          </button>
        </div>
      </div>
    </div>
  );
}
