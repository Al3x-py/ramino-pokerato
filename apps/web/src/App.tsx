import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Gamepad2, Settings, Trophy, User, Users } from 'lucide-react';
import { FREE_BONUS_CHIPS, getLevelFromTrophies, getLevelWinBonus, isAdminAccount } from '@ramino/shared';
import { useGameStore, type ScreenMode } from './store';
import { useResponsiveCardScale } from './lib/useResponsiveCardScale';
import { AuthOnboardingModal } from './components/AuthOnboardingModal';
import { CasinoBankrollBar } from './components/CasinoBankrollBar';
import { GameTable } from './components/GameTable';
import { IosHints } from './components/IosHints';
import { LobbyProfileRewardModal } from './components/LobbyProfileRewardModal';
import { SingleExtractionView } from './components/SingleExtractionView';
import {
  HomeLobbyView,
  OnlineView,
  ProfileHubView,
  TournamentView
} from './components/LobbyViews';
import './components/CircoloSanremo.css';

type NavId = 'LOBBY' | 'ONLINE' | 'TOURNAMENT' | 'PROFILE';

const NAV_ITEMS: Array<{ id: NavId; labelIt: string; labelEn: string; icon: ReactNode }> = [
  { id: 'LOBBY', labelIt: 'Gioca', labelEn: 'Play', icon: <Gamepad2 size={15} /> },
  { id: 'ONLINE', labelIt: 'Online', labelEn: 'Online', icon: <Users size={15} /> },
  { id: 'TOURNAMENT', labelIt: 'Tornei', labelEn: 'Tournaments', icon: <Trophy size={15} /> },
  { id: 'PROFILE', labelIt: 'Profilo', labelEn: 'Profile', icon: <User size={15} /> }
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
          animationDelay: `${80 + i * 1950 / (players * size)}ms`
        } as CSSProperties} />;
      })}
    </div>
  );
}

export function App() {
  const st = useGameStore();
  useResponsiveCardScale();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const lvlInfo = getLevelFromTrophies(st.wallet.trophies);
  const lvlWinBonus = getLevelWinBonus(lvlInfo.level);
  const isAdmin = isAdminAccount(st.playerName);
  const playerInitial = (st.playerName.trim()[0] || 'G').toUpperCase();
  const screenStr = st.screen as string;
  const isProfileSection =
    screenStr === 'PROFILE' || screenStr === 'RULES' || screenStr === 'STATS' || screenStr === 'TUTORIAL';

  // Close settings popover on outside click or Escape
  useEffect(() => {
    if (!settingsOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen]);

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
    const id = window.setTimeout(st.dealMatch, 2600);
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
    <div className="app-shell felt-surface sanremo-shell">
      <header className="lobby-header sanremo-header">
        <button
          type="button"
          className="sanremo-profile-btn"
          aria-label={`Profilo di ${st.playerName}, Livello ${lvlInfo.level}`}
          onClick={() => st.setAccountModalOpen(true)}
        >
          <span className="sanremo-avatar" aria-hidden="true">{playerInitial}</span>
          <span className="sanremo-player-name">{st.playerName}</span>
          <span className="sanremo-level-tag">Lv. {lvlInfo.level}</span>
        </button>

        <div className="sanremo-header-right">
          <CasinoBankrollBar
            compact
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

          <div className="sanremo-settings-wrap" ref={settingsRef}>
            <button
              type="button"
              className="sanremo-gear-btn"
              aria-label={st.locale === 'en' ? 'Settings' : 'Impostazioni'}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <Settings size={16} aria-hidden="true" />
            </button>

            {settingsOpen && (
              <div
                className="sanremo-settings-popover"
                role="dialog"
                aria-label={st.locale === 'en' ? 'Quick settings' : 'Impostazioni rapide'}
              >
                <h2 className="sanremo-popover-title">
                  {st.locale === 'en' ? 'Preferences' : 'Impostazioni'}
                </h2>

                <div className="sanremo-setting-row">
                  <span>{st.locale === 'en' ? 'Language' : 'Lingua'}</span>
                  <button
                    type="button"
                    className="sanremo-setting-btn"
                    onClick={() => st.setPref('locale', st.locale === 'it' ? 'en' : 'it')}
                  >
                    {st.locale === 'it' ? '🇮🇹 IT' : '🇬🇧 EN'}
                  </button>
                </div>

                <div className="sanremo-setting-row">
                  <span>Audio</span>
                  <button
                    type="button"
                    className="sanremo-setting-btn"
                    aria-pressed={st.soundOn}
                    onClick={() => st.setPref('soundOn', !st.soundOn)}
                  >
                    {st.soundOn ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="sanremo-setting-row">
                  <span>{st.locale === 'en' ? 'Colorblind' : 'Daltonismo'}</span>
                  <button
                    type="button"
                    className="sanremo-setting-btn"
                    aria-pressed={st.colorblind}
                    onClick={() => st.setPref('colorblind', !st.colorblind)}
                  >
                    {st.colorblind ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="sanremo-setting-row">
                  <label htmlFor="sanremo-theme-select">
                    {st.locale === 'en' ? 'Theme' : 'Tema'}
                  </label>
                  <select
                    id="sanremo-theme-select"
                    className="sanremo-setting-select"
                    value={st.theme}
                    onChange={(e) => st.setPref('theme', e.target.value as 'dark' | 'light' | 'system')}
                  >
                    <option value="dark">{st.locale === 'en' ? 'Dark' : 'Scuro'}</option>
                    <option value="light">{st.locale === 'en' ? 'Light' : 'Chiaro'}</option>
                    <option value="system">{st.locale === 'en' ? 'System' : 'Sistema'}</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <nav className="nav-tabs sanremo-nav" aria-label="Navigazione principale">
        {NAV_ITEMS.map((item) => {
          const isCurrent = item.id === 'PROFILE' ? isProfileSection : screenStr === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className="nav-tab"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => st.setScreen(item.id as ScreenMode)}
            >
              {item.icon}
              <span>{st.locale === 'en' ? item.labelEn : item.labelIt}</span>
            </button>
          );
        })}
      </nav>

      <main className={`lobby-main${st.screen === 'LOBBY' ? ' is-lobby' : ''}`}>
        {st.screen === 'LOBBY' && <HomeLobbyView />}
        {st.screen === 'ONLINE' && <OnlineView />}
        {st.screen === 'TOURNAMENT' && <TournamentView />}
        {screenStr === 'PROFILE' && <ProfileHubView initialTab="overview" />}
        {st.screen === 'STATS' && <ProfileHubView initialTab="stats" />}
        {st.screen === 'RULES' && <ProfileHubView initialTab="rules" />}
        {st.screen === 'TUTORIAL' && <ProfileHubView initialTab="tutorial" />}
      </main>

      <AuthOnboardingModal
        open={st.accountModalOpen || (!st.account?.onboarded && !st.localGame && st.screen === 'LOBBY')}
        initialAccount={st.account}
        canClose={Boolean(st.account?.onboarded)}
        onComplete={st.registerAccount}
        onClose={() => st.setAccountModalOpen(false)}
      />

      <LobbyProfileRewardModal
        reward={st.screen === 'LOBBY' ? st.pendingLobbyReward : null}
        playerName={st.playerName}
        isAdmin={isAdmin}
        onClose={st.dismissLobbyReward}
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
