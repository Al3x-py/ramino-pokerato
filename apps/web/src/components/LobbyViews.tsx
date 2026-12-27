import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { CASINO_TABLES, CONTRACT_LABELS, getCasinoTableById, getLevelFromTrophies, getLevelWinBonus, isAdminAccount } from '@ramino/shared';
import { useGameStore } from '../store';
import { CasinoSaloonSelector } from './CasinoSaloonSelector';

export function HomeLobbyView() {
  const st = useGameStore();
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const lvlInfo = getLevelFromTrophies(st.wallet.trophies);
  const lvlWinBonus = getLevelWinBonus(lvlInfo.level);
  const activeTable = getCasinoTableById(st.wallet.selectedTableId);
  const isAdmin = isAdminAccount(st.playerName);

  useEffect(() => {
    if (!tablePickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTablePickerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tablePickerOpen]);

  return (
    <>
      <section className="sanremo-home-stage" aria-label="Tavolo principale Circolo Sanremo">
        <div className="sanremo-baize">
          <div className="sanremo-title-row">
            <h1 className="hero-title">Ramino Pokerato</h1>
            <button
              type="button"
              className="active-saloon-chip sanremo-table-pill"
              data-testid="open-table-picker"
              aria-label={`${activeTable.nameIt} — Cambia tavolo`}
              onClick={() => setTablePickerOpen(true)}
            >
              <span aria-hidden="true">{activeTable.badge}</span>
              <span>{activeTable.nameIt.split(' ')[0]} · {activeTable.entryFee.toLocaleString('it-IT')} ·</span>
              <span className="sanremo-table-change">{st.locale === 'en' ? 'Change ›' : 'Cambia ›'}</span>
            </button>
          </div>

          <div className="sanremo-modes-grid">
            <button
              type="button"
              className="sanremo-mode-card is-full"
              onClick={() => st.startOfflineMatch({ quick: false })}
            >
              <span className="sanremo-mini-fan" aria-hidden="true">
                <span className="sanremo-mini-card is-red">K♥</span>
                <span className="sanremo-mini-card">A♠</span>
                <span className="sanremo-mini-card is-red">Q♦</span>
              </span>
              <span className="sanremo-mode-copy">
                <span className="sanremo-mode-title">Partita Completa</span>
                <span className="sanremo-mode-hands">(8 Mani)</span>
                <span className="sanremo-mode-bonus">+15%/mano · 1.8×</span>
              </span>
            </button>

            <button
              type="button"
              className="sanremo-mode-card is-quick"
              onClick={() => st.startOfflineMatch({ quick: true })}
            >
              <span className="sanremo-mini-fan" aria-hidden="true">
                <span className="sanremo-mini-card">7♣</span>
                <span className="sanremo-mini-card">8♣</span>
              </span>
              <span className="sanremo-mode-copy">
                <span className="sanremo-mode-title">Partita Veloce</span>
                <span className="sanremo-mode-hands">(4 Mani)</span>
                <span className="sanremo-mode-bonus">+15%/mano · 1.35×</span>
              </span>
            </button>

            <button
              type="button"
              className="sanremo-mode-card is-single"
              onClick={() => st.startSingleMatchExtraction()}
            >
              <span className="sanremo-mini-fan" aria-hidden="true">
                <span className="sanremo-mini-card is-joker">★J</span>
              </span>
              <span className="sanremo-mode-copy">
                <span className="sanremo-mode-title">Partita Singola</span>
                <span className="sanremo-mode-hands">(1 Mano)</span>
              </span>
            </button>
          </div>

          {st.localGame && st.localGame.phase !== 'MATCH_END' && (
            <button type="button" className="sanremo-resume-btn" onClick={() => st.resumeSavedMatch()}>
              <RotateCcw size={15} aria-hidden="true" />
              {st.localGame.rules.isSingleMatch || st.localGame.rules.totalHands === 1
                ? `Riprendi Singola · ${CONTRACT_LABELS[st.localGame.rules.handContracts[0] ?? 'PAIR'].it}`
                : `Riprendi Mano ${st.localGame.handNumber}/${st.localGame.rules.totalHands}`}
            </button>
          )}
        </div>
      </section>

      {tablePickerOpen && (
        <div
          className="sanremo-picker-backdrop"
          onClick={() => setTablePickerOpen(false)}
        >
          <div
            className="sanremo-picker-modal"
            role="dialog"
            aria-modal="true"
            aria-label={st.locale === 'en' ? 'Choose Club Table' : 'Scegli il Tavolo del Circolo'}
            data-testid="table-picker-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sanremo-picker-header">
              <h2>{st.locale === 'en' ? 'Choose Club Table' : 'Scegli il Tavolo del Circolo'}</h2>
              <button
                type="button"
                className="sanremo-picker-close"
                aria-label={st.locale === 'en' ? 'Close' : 'Chiudi'}
                onClick={() => setTablePickerOpen(false)}
              >
                ✕
              </button>
            </div>
            <CasinoSaloonSelector
              tables={CASINO_TABLES}
              selectedTableId={st.wallet.selectedTableId}
              playerLevel={isAdmin ? 100 : lvlInfo.level}
              playerChips={isAdmin ? 999_999_999 : st.wallet.chips}
              levelWinBonus={lvlWinBonus}
              locale={st.locale}
              onSelectTable={(id) => {
                if (st.selectCasinoTable(id)) setTablePickerOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
