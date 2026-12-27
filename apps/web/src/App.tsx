import { useEffect, type CSSProperties } from 'react';
import { BarChart3, Gamepad2, Sliders, Trophy, Users } from 'lucide-react';
import { FREE_BONUS_CHIPS, getLeagueForElo, getLevelFromTrophies, getLevelWinBonus, isAdminAccount, UI_STRINGS } from '@ramino/shared';
import { useGameStore, type ScreenMode } from './store';
import { useResponsiveCardScale } from './lib/useResponsiveCardScale';
import { AuthOnboardingModal } from './components/AuthOnboardingModal';
import { CasinoBankrollBar } from './components/CasinoBankrollBar';
import { GameTable } from './components/GameTable';
import { IosHints } from './components/IosHints';
import { SingleExtractionView } from './components/SingleExtractionView';
import {
  HomeLobbyView,
  OnlineView,
  RulesEditorView,
  StatsAndReplayView,
  TournamentView,
  TutorialView
} from './components/LobbyViews';

const NAV_ITEMS: Array<{ id: ScreenMode; key: string; fallback: string; icon: React.ReactNode }> = [
  { id: 'LOBBY', key: 'play', fallback: 'Gioca', icon: <Gamepad2 size={15} /> },
  { id: 'ONLINE', key: 'online', fallback: 'Online', icon: <Users size={15} /> },
  { id: 'TOURNAMENT', key: 'tournament', fallback: 'Torneo', icon: <Trophy size={15} /> },
  { id: 'RULES', key: 'rulesShort', fallback: 'Regole', icon: <Sliders size={15} /> },
  { id: 'STATS', key: 'statsShort', fallback: 'Stats', icon: <BarChart3 size={15} /> }
];

function Distribution({ players, size }: { players: number; size: number }) {
  const seats = players === 2 ? [[0, 1], [0, -1]] :
    players === 3 ? [[0, 1], [-1, -0.55], [1, -0.55]] :
      [[0, 1], [-1, 0], [0, -1], [1, 0]];
  return (
    <div className="deal-oval" aria-label={`Distribuzione di ${size} carte per giocatore`}>
      <i className="shoe" />
      {Array.from({ length: players * size }, (_, i) => {
        const [x, y] = seats[i % players]!;
        const n = Math.floor(i / players) - (size - 1) / 2;
        return <i key={i} className="flying-card" aria-hidden="true" style={{
          '--deal-x': `${x! * 35 + (x ? 0 : n * 1.65)}cqw`,
          '--deal-y': `${y! * 34 + (x ? n * 2.4 : 0)}cqh`,
          '--deal-angle': `${x! * 90 + n * 2}deg`,
          animationDelay: `${120 + i * 3300 / (players * size)}ms`
        } as CSSProperties} />;
      })}
    </div>
  );
}

export function App() {
  const st = useGameStore();
  useResponsiveCardScale();
  const league = getLeagueForElo(st.offlineElo);
  const lvlInfo = getLevelFromTrophies(st.wallet.trophies);
  const lvlWinBonus = getLevelWinBonus(lvlInfo.level);
  const isAdmin = isAdminAccount(st.playerName);
  const t = UI_STRINGS[st.locale];

  // Sync theme attribute on mount
  useEffect(() => {
    if (st.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', st.theme);
  }, [st.theme]);

  // Lock viewport scroll on TABLE screen for native iOS feel
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('is-table', st.screen === 'TABLE');
    return () => {
      root.classList.remove('is-table');
    };
  }, [st.screen]);

  // Deep-link invite ?room=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room) {
      st.setScreen('ONLINE');
      st.connectOnlineAndSend({
        type: 'JOIN_ROOM',
        roomCode: room,
        playerName: st.playerName
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const boot = document.getElementById('boot');
    const id = window.setTimeout(() => boot?.remove(), Math.max(0, 1150 - performance.now()));
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!st.pendingMatch) return;
    const id = window.setTimeout(st.dealMatch, 4000);
    return () => window.clearTimeout(id);
  }, [st.pendingMatch, st.dealMatch]);

  if (st.singleExtraction) {
    return (
      <SingleExtractionView
        contract={st.singleExtraction.contract}
        colorblind={st.colorblind}
        onStart={st.confirmSingleMatchStart}
        onCancel={st.cancelSingleExtraction}
      />
    );
  }

  const playerCount = Math.min(st.selectedBotIds.length + 1, Math.max(2, st.pendingMatch?.playerCount ?? 4));
  const handCount = st.pendingMatch?.quick ? 4 : (st.pendingMatch?.customRules ?? st.customRules).totalHands;
  if (st.pendingMatch) return (
    <main className="deal felt-surface" role="status">
      <small>RAMINO POKERATO</small>
      <Distribution players={playerCount} size={(st.pendingMatch.customRules ?? st.customRules).handSize} />
      <h1>Prepariamo il tavolo</h1>
      <span>{handCount === 1 ? '1 mano' : `${handCount} mani`} · {playerCount} giocatori</span>
      <div className="deal-progress" aria-hidden="true" />
      <button className="btn btn-ghost" onClick={() => st.cancelPendingMatch()}>Annulla</button>
    </main>
  );

  if (st.screen === 'TABLE') {
    return (
      <>
        <GameTable />
        {st.toast && <div className="toast-float" role="status" aria-live="polite">{st.toast}</div>}
      </>
    );
  }

  return (
    <div className="app-shell felt-surface">
      <header className="lobby-header">
        <div className="brand-mark">
          <img src="/assets/pwa-192x192.png" alt="Logo Ramino Pokerato" />
          <span>Ramino Pokerato</span>
        </div>

        <nav className="nav-tabs" aria-label="Navigazione principale">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-tab"
              aria-current={st.screen === item.id ? 'page' : undefined}
              onClick={() => st.setScreen(item.id)}
            >
              {item.icon}
              <span>{item.key === 'botsShort' ? (st.locale === 'it' ? '300 Bot' : '300 Bots') : item.key === 'rulesShort' ? (st.locale === 'it' ? 'Regole' : 'Rules') : item.key === 'statsShort' ? 'Stats' : t[item.key] ?? item.fallback}</span>
            </button>
          ))}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <div className="desktop-bankroll-slot">
            <CasinoBankrollBar
              chips={st.wallet.chips}
              trophies={st.wallet.trophies}
              level={lvlInfo.level}
              progressPct={lvlInfo.progressPct}
              levelWinBonus={lvlWinBonus}
              lastFreeClaimAt={st.wallet.lastFreeClaimAt}
              freeBonusChips={FREE_BONUS_CHIPS}
              isAdmin={isAdmin}
              onClaimFreeChips={st.claimFreeChips}
            />
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.26rem 0.6rem', fontSize: '0.72rem', minBlockSize: 30 }}
            aria-label="Cambia lingua / Change language"
            onClick={() => st.setPref('locale', st.locale === 'it' ? 'en' : 'it')}
          >
            {st.locale === 'it' ? '🇮🇹 IT' : '🇬🇧 EN'}
          </button>
          <div className="badge badge-gold" style={{ padding: '0.32rem 0.7rem', color: league.color, borderColor: league.color }}>
            {st.offlineElo} • {st.locale === 'it' ? league.labelIt : league.labelEn}
          </div>
        </div>
      </header>

      <main className="lobby-main">
        {st.screen === 'LOBBY' && <HomeLobbyView />}
        {st.screen === 'ONLINE' && <OnlineView />}
        {st.screen === 'TOURNAMENT' && <TournamentView />}
        {st.screen === 'RULES' && <RulesEditorView />}
        {st.screen === 'STATS' && <StatsAndReplayView />}
        {st.screen === 'TUTORIAL' && <TutorialView />}
      </main>

      <AuthOnboardingModal
        open={st.accountModalOpen || (!st.account?.onboarded && !st.localGame && st.screen === 'LOBBY')}
        initialAccount={st.account}
        canClose={Boolean(st.account?.onboarded)}
        onComplete={st.registerAccount}
        onClose={() => st.setAccountModalOpen(false)}
      />

      <IosHints screen={st.screen} />

      {st.toast && (
        <div className="toast-float" role="status" aria-live="polite">
          {st.toast}
        </div>
      )}
    </div>
  );
}
export default App;
