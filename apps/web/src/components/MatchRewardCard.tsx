import { useEffect, useState } from 'react';
import { Sparkles, Trophy } from 'lucide-react';
import './MatchRewardCard.css';

export interface MatchRewardCardData {
  won: boolean;
  xpAwarded: number;
  totalXp: number;
  trophiesAwarded: number;
  totalChipsAwarded: number;
  tablePrize: number;
  levelBonus: number;
  handBonusChips?: number;
  prevLevel: number;
  newLevel: number;
  leveledUp: boolean;
  prevProgressPct: number;
  newProgressPct: number;
  newTrophies: number;
  nextLevelTrophies: number;
  nextLevelWinBonus: number;
}

export type MatchRewardCardProps =
  | { reward: MatchRewardCardData; data?: never }
  | { data: MatchRewardCardData; reward?: never };

const clampPct = (value: number): number =>
  Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

export function MatchRewardCard(props: MatchRewardCardProps) {
  const reward = props.reward ?? props.data;
  const isMaxLevel = reward.newLevel >= 100;
  const startPct = reward.leveledUp ? 0 : clampPct(reward.prevProgressPct);
  const targetPct = isMaxLevel ? 100 : clampPct(reward.newProgressPct);

  const [displayPct, setDisplayPct] = useState<number>(startPct);

  useEffect(() => {
    setDisplayPct(startPct);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setDisplayPct(targetPct);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [startPct, targetPct]);

  const roundedPct = Math.round(displayPct);

  return (
    <section
      className={`match-reward-banner mrc-card ${reward.leveledUp ? 'leveled-up' : ''}`}
      data-testid="match-reward-banner"
      aria-label="Ricompense partita"
    >
      <div className="mrc-badges">
        <span className="mrc-badge mrc-badge-xp" title={`XP totali: ${reward.totalXp}`}>
          <Sparkles size={13} aria-hidden="true" />
          <span>+{reward.xpAwarded} XP</span>
        </span>
        <span className="mrc-badge mrc-badge-trophy">
          <span>🏆 +{reward.trophiesAwarded}</span>
        </span>
        {reward.won && (
          <span
            className="mrc-badge mrc-badge-chips"
            title={`${reward.tablePrize} Tavolo + ${reward.levelBonus} Bonus Lv.${reward.prevLevel}`}
          >
            <span>🪙 +{reward.totalChipsAwarded}</span>
          </span>
        )}
        {(reward.handBonusChips ?? 0) > 0 && (
          <span className="mrc-badge mrc-badge-chips">
            <span>+{(reward.handBonusChips ?? 0).toLocaleString('it-IT')} bonus mani</span>
          </span>
        )}
      </div>

      <div className="mrc-progress-wrap">
        <div className="mrc-progress-meta">
          <span className="mrc-level-label">
            <Trophy size={12} aria-hidden="true" />
            <span>Livello {reward.newLevel}/100</span>
          </span>
          <span className="mrc-trophy-count">
            {isMaxLevel
              ? 'LIVELLO MAX'
              : `${reward.newTrophies} / ${reward.nextLevelTrophies} 🏆`}
          </span>
        </div>

        <div
          className="mrc-progress-track"
          role="progressbar"
          data-testid="level-progress-bar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={roundedPct}
          aria-label={`Progresso livello ${reward.newLevel}`}
        >
          <div
            className="mrc-progress-fill"
            style={{ width: '100%', transformOrigin: 'left', transform: `scaleX(${displayPct / 100})` }}
          />
        </div>
      </div>

      {reward.leveledUp && (
        <div className="mrc-levelup-line">
          🎉 SALITO AL LIVELLO {reward.newLevel}! Bonus vittoria: +{reward.nextLevelWinBonus} Fiche
        </div>
      )}
    </section>
  );
}
