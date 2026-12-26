import { useEffect } from 'react';
import { BarChart3, Gamepad2, Sliders, Trophy, Users } from 'lucide-react';
import { getLeagueForElo } from '@ramino/shared';
import { useGameStore, type ScreenMode } from './store';
import { GameTable } from './components/GameTable';
import {
  BotsAndLeaderboardView,
  HomeLobbyView,
  OnlineView,
  RulesEditorView,
  StatsAndReplayView,
  TournamentView,
  TutorialView
} from './components/LobbyViews';

const NAV_ITEMS: Array<{ id: ScreenMode; label: string; icon: React.ReactNode }> = [
  { id: 'LOBBY', label: 'Gioca', icon: <Gamepad2 size={15} /> },
  { id: 'ONLINE', label: 'Online', icon: <Users size={15} /> },
  { id: 'TOURNAMENT', label: 'Torneo', icon: <Trophy size={15} /> },
  { id: 'BOTS', label: '300 Bot', icon: <Users size={15} /> },
  { id: 'RULES', label: 'Regole', icon: <Sliders size={15} /> },
  { id: 'STATS', label: 'Stats', icon: <BarChart3 size={15} /> }
];

export function App() {
  const st = useGameStore();
  const league = getLeagueForElo(st.offlineElo);

  // Sync theme attribute on mount
  useEffect(() => {
    if (st.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', st.theme);
  }, [st.theme]);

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
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="badge badge-gold" style={{ padding: '0.32rem 0.7rem', color: league.color, borderColor: league.color }}>
          {st.offlineElo} • {league.labelIt}
        </div>
      </header>

      <main className="lobby-main">
        {st.screen === 'LOBBY' && <HomeLobbyView />}
        {st.screen === 'ONLINE' && <OnlineView />}
        {st.screen === 'TOURNAMENT' && <TournamentView />}
        {st.screen === 'BOTS' && <BotsAndLeaderboardView />}
        {st.screen === 'RULES' && <RulesEditorView />}
        {st.screen === 'STATS' && <StatsAndReplayView />}
        {st.screen === 'TUTORIAL' && <TutorialView />}
      </main>

      {st.toast && (
        <div className="toast-float" role="status" aria-live="polite">
          {st.toast}
        </div>
      )}
    </div>
  );
}
export default App;
