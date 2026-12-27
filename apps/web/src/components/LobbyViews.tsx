import { useMemo, useState } from 'react';
import {
  BookOpen,
  Play,
  RefreshCw,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Trophy,
  Users
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  ARCHETYPE_LABELS,
  CASINO_TABLES,
  CONTRACT_LABELS,
  getCasinoTableById,
  getLeagueForElo,
  getLevelFromTrophies,
  getLevelWinBonus,
  type BotArchetype,
  type DifficultyMode,
  type RulesConfig
} from '@ramino/shared';
import { RULES_PRESETS } from '@ramino/engine';
import { BOT_ROSTER, getBotById } from '@ramino/bots';
import { useGameStore } from '../store';
import { BotAvatar } from './BotAvatar';
import { CasinoBankrollBar } from './CasinoBankrollBar';
import { CasinoSaloonSelector } from './CasinoSaloonSelector';

export function HomeLobbyView() {
  const st = useGameStore();
  const league = getLeagueForElo(st.offlineElo);
  const lvlInfo = getLevelFromTrophies(st.wallet.trophies);
  const lvlWinBonus = getLevelWinBonus(lvlInfo.level);
  const activeTable = getCasinoTableById(st.wallet.selectedTableId);
  const selectedBots = st.selectedBotIds
    .map((id) => getBotById(id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const today = new Date().toISOString().slice(0, 10);
  const daily = st.stats.dailyProgress.date === today ? st.stats.dailyProgress : { plays: 0, buys: 0, opens: 0 };

  return (
    <div className="lobby-grid">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Hero */}
        <section className="glass-panel hero-card">
          <img className="club-logo" width="65" height="65" alt="" src="/assets/pwa-192x192.png" />
          <div className="hero-badges" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span className="badge badge-gold">8 Aperture di Poker</span>
            <span className="badge badge-emerald">Regola COMPRO! 7,5s</span>
            <span className="badge badge-muted">v1.4 • Offline & Online</span>
          </div>
          <h1 className="hero-title">Ramino Pokerato</h1>
          <div className="active-saloon-chip">
            <span>{activeTable.badge} <strong>{activeTable.nameIt}</strong></span>
            <span>· Ingresso <strong>{activeTable.entryFee.toLocaleString('it-IT')}</strong></span>
            <span>· Vincita <strong>{(activeTable.tablePrize + lvlWinBonus).toLocaleString('it-IT')}</strong></span>
          </div>
          <p className="hero-subtitle">
            Scegli la durata della partita e siediti al tavolo.
          </p>
          <div className="cta-row">
            <button
              type="button"
              className="btn btn-gold"
              style={{ fontSize: '1rem', padding: '0.72rem 1.25rem' }}
              onClick={() => st.startOfflineMatch({ quick: false })}
            >
              <Play size={18} /> Partita Completa (8 Mani)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => st.startOfflineMatch({ quick: true })}
            >
              <Sparkles size={17} /> Partita Veloce (4 Mani)
            </button>
            <button
              type="button"
              className="btn btn-ghost single-match-cta"
              onClick={() => st.startSingleMatchExtraction()}
            >
              🎲 Partita Singola (1 Mano)
            </button>
            {st.localGame && st.localGame.phase !== 'MATCH_END' && (
              <button type="button" className="btn btn-ghost" onClick={() => st.resumeSavedMatch()}>
                {st.localGame.rules.isSingleMatch || st.localGame.rules.totalHands === 1
                  ? `Riprendi Singola · ${CONTRACT_LABELS[st.localGame.rules.handContracts[0] ?? 'PAIR'].it}`
                  : `Riprendi Mano ${st.localGame.handNumber}/${st.localGame.rules.totalHands}`}
              </button>
            )}
          </div>
        </section>

        {/* 8 Ball Pool Style Casino Saloons + Compact Bankroll on Mobile Landscape */}
        <section className="glass-panel saloon-wrapper-panel" style={{ padding: '0.85rem' }}>
          <div className="compact-bankroll-slot" style={{ marginBottom: '0.55rem' }}>
            <CasinoBankrollBar
              compact
              chips={st.wallet.chips}
              trophies={st.wallet.trophies}
              level={lvlInfo.level}
              progressPct={lvlInfo.progressPct}
              levelWinBonus={lvlWinBonus}
              lastFreeClaimAt={st.wallet.lastFreeClaimAt}
              onClaimFreeChips={st.claimFreeChips}
            />
          </div>
          <CasinoSaloonSelector
            tables={CASINO_TABLES}
            selectedTableId={st.wallet.selectedTableId}
            playerLevel={lvlInfo.level}
            playerChips={st.wallet.chips}
            levelWinBonus={lvlWinBonus}
            locale={st.locale}
            onSelectTable={st.selectCasinoTable}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem', marginBottom: '0.55rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '0.98rem' }}>Avversari</h2>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Abbinati ±150 ELO dal pool di 300 bot
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <select
                aria-label="Difficoltà bot"
                value={st.difficulty}
                onChange={(e) => {
                  st.setPref('difficulty', e.target.value as DifficultyMode);
                  setTimeout(() => st.refreshAdaptiveOpponents(3), 0);
                }}
                className="btn btn-ghost"
              >
                <option value="ADAPTIVE">Adattiva</option>
                <option value="EASY">Facile</option>
                <option value="NORMAL">Normale</option>
                <option value="HARD">Difficile</option>
              </select>
              <button type="button" className="btn btn-ghost" onClick={() => st.refreshAdaptiveOpponents(3)}>
                <RefreshCw size={15} /> Cambia
              </button>
            </div>
          </div>

          <div className="opponent-row">
            {selectedBots.map((bot) => {
              const arch = ARCHETYPE_LABELS[bot.archetype];
              const isChallenge = bot.elo >= st.offlineElo + 180;
              return (
                <article key={bot.id} className="bot-card">
                  <div className="bot-card-head">
                    <BotAvatar config={bot.avatar} name={bot.name} size={44} />
                    <div style={{ minInlineSize: 0 }}>
                      <strong style={{ display: 'block', fontSize: '0.92rem' }}>{bot.name}</strong>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{bot.city} • {st.botElos[bot.id]?.elo ?? bot.elo} ELO</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <span className="badge badge-emerald" style={{ borderColor: arch.color, color: arch.color, background: 'rgba(255,255,255,0.06)' }}>
                      {arch.it}
                    </span>
                    {isChallenge && <span className="badge badge-gold">⚔️ Sfida</span>}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-muted)' }}>{bot.bio}</p>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Side Panel */}
      <aside style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <section className="glass-panel" style={{ padding: '1rem' }}>
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '1.05rem', color: '#fbbf24' }}>Missioni Giornaliere</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.84rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>Apri 3 mani</span>
                <strong>{Math.min(3, daily.opens)}/3</strong>
              </div>
              <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, (daily.opens / 3) * 100)}%` }} /></div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>Compra 2 carte con COMPRO!</span>
                <strong>{Math.min(2, daily.buys)}/2</strong>
              </div>
              <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, (daily.buys / 2) * 100)}%` }} /></div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>Completa 1 partita</span>
                <strong>{Math.min(1, daily.plays)}/1</strong>
              </div>
              <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, daily.plays * 100)}%` }} /></div>
            </div>
          </div>
        </section>

        <section className="glass-panel" style={{ padding: '1rem' }}>
          <h2 style={{ margin: '0 0 0.6rem', fontSize: '1.05rem' }}>Il tuo Profilo</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '0.8rem' }}>
            <div className="bot-card">
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>ELO Offline</span>
              <strong style={{ fontSize: '1.25rem', color: league.color }}>{st.offlineElo}</strong>
              <span style={{ fontSize: '0.72rem' }}>Lega {league.labelIt}</span>
            </div>
            <div className="bot-card">
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Chiusure in mano</span>
              <strong style={{ fontSize: '1.25rem', color: '#4edea3' }}>{st.stats.handCloseWins}</strong>
              <span style={{ fontSize: '0.72rem' }}>{st.stats.matchesWon}/{st.stats.matchesPlayed} vinte</span>
            </div>
          </div>
          <div className="cta-row">
            <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => st.setScreen('TUTORIAL')}>
              <BookOpen size={15} /> Tutorial
            </button>
            <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => st.setScreen('RULES')}>
              <Sliders size={15} /> Regole Casa
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}

export function OnlineView() {
  const st = useGameStore();
  const [joinCode, setJoinCode] = useState('');
  const [chatText, setChatText] = useState('');

  const shareUrl = st.online.roomCode
    ? `${location.protocol === 'ramino:' || location.protocol === 'file:' ? 'https://ramino-pokerato.onrender.com' : location.origin}/?room=${st.online.roomCode}`
    : '';
  const whatsappUrl = shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(`Vieni a giocare a Ramino Pokerato! Codice stanza: ${st.online.roomCode} — ${shareUrl}`)}`
    : '';
  const copyRoomCode = () => {
    if (!st.online.roomCode) return;
    navigator.clipboard?.writeText(shareUrl || st.online.roomCode).then(
      () => st.setToast(`Link stanza ${st.online.roomCode} copiato!`),
      () => st.setToast(`Codice stanza: ${st.online.roomCode}`)
    );
  };

  return (
    <div className="grid-2">
      <section className="glass-panel" style={{ padding: '1.2rem' }}>
        <h2 style={{ margin: '0 0 0.5rem', color: '#fbbf24' }}><Users size={20} style={{ verticalAlign: 'middle' }} /> Multiplayer Online (2–4 Giocatori)</h2>
        <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
          Server autoritativo con RNG lato server anti-cheat, riconnessione automatica e sostituzione bot se qualcuno abbandona.
        </p>

        <div className="field" style={{ marginBottom: '0.85rem' }}>
          <label htmlFor="online-name">Il tuo nome al tavolo</label>
          <input
            id="online-name"
            type="text"
            value={st.playerName}
            maxLength={24}
            onChange={(e) => st.setPref('playerName', e.target.value)}
          />
        </div>

        <div className="cta-row" style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            className="btn btn-gold"
            disabled={Boolean(st.online.connecting)}
            onClick={() =>
              st.connectOnlineAndSend({
                type: 'CREATE_ROOM',
                playerName: st.playerName,
                isPrivate: true,
                maxPlayers: 4,
                rules: st.customRules
              })
            }
          >
            {st.online.connecting ? 'Connessione...' : 'Crea Stanza Privata'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(st.online.connecting)}
            onClick={() =>
              st.connectOnlineAndSend({
                type: 'QUICK_MATCH',
                playerName: st.playerName,
                elo: st.onlineElo
              })
            }
          >
            Matchmaking Pubblico
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'end' }}>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="join-code">Entra con codice stanza</label>
            <input
              id="join-code"
              type="text"
              placeholder="Es. ABCD12"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            />
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={joinCode.trim().length < 4}
            onClick={() =>
              st.connectOnlineAndSend({
                type: 'JOIN_ROOM',
                roomCode: joinCode,
                playerName: st.playerName,
                secret: st.online.secret ?? undefined
              })
            }
          >
            Entra
          </button>
        </div>

        {st.online.error && (
          <p role="alert" style={{ color: '#fda4af', fontSize: '0.82rem', marginTop: '0.75rem' }}>
            {st.online.error}
          </p>
        )}
      </section>

      <section className="glass-panel" style={{ padding: '1.2rem' }}>
        <h3 style={{ margin: '0 0 0.6rem' }}>Stato Stanza</h3>
        {!st.online.roomCode ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <p style={{ margin: 0 }}>Come creare una stanza privata con gli amici:</p>
            <ol style={{ margin: 0, paddingLeft: '1.15rem', lineHeight: 1.5 }}>
              <li>Inserisci il tuo nome e premi <strong>Crea Stanza Privata</strong>.</li>
              <li>Condividi il <strong>codice a 6 caratteri</strong> o il link WhatsApp con 1–3 amici.</li>
              <li>Quando siete pronti, avvia la partita solo tra amici oppure riempi i posti vuoti con i bot.</li>
            </ol>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
              <span className="badge badge-gold" style={{ fontSize: '1rem', padding: '0.35rem 0.75rem' }}>
                {st.online.roomCode}
              </span>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-ghost" onClick={copyRoomCode}>
                  Copia link
                </button>
                <a className="btn btn-primary" href={whatsappUrl} target="_blank" rel="noreferrer">
                  <Share2 size={15} /> Invita su WhatsApp
                </a>
              </div>
            </div>
            <div>
              {st.online.players.map((p) => (
                <div key={p.id} className="toggle-row">
                  <span>{p.name} {p.isHost ? '👑' : ''} {p.isBot ? '(Bot)' : ''}</span>
                  <span className="badge badge-emerald">{p.elo} ELO</span>
                </div>
              ))}
            </div>
            <div className="cta-row">
              {st.online.players.length >= 2 && (
                <button type="button" className="btn btn-primary" onClick={() => st.startOnlineRoom(false)}>
                  Avvia solo tra amici ({st.online.players.length})
                </button>
              )}
              <button type="button" className="btn btn-gold" onClick={() => st.startOnlineRoom(true)}>
                Riempi con Bot & Inizia
              </button>
              <button type="button" className="btn btn-danger" onClick={() => st.leaveOnlineRoom()}>
                Esci
              </button>
            </div>
            {st.online.isPrivate && (
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <input
                  type="text"
                  aria-label="Messaggio chat privata"
                  placeholder="Chat solo tra amici..."
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  style={{ flex: 1, background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-gold)', borderRadius: 8, padding: '0.4rem 0.6rem' }}
                />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    st.sendOnlineChat(chatText);
                    setChatText('');
                  }}
                >
                  Invia
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function BotsAndLeaderboardView() {
  const st = useGameStore();
  const [query, setQuery] = useState('');
  const [archFilter, setArchFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BOT_ROSTER.map((b) => ({
      ...b,
      currentElo: st.botElos[b.id]?.elo ?? b.elo
    }))
      .filter((b) => (archFilter === 'ALL' ? true : b.archetype === archFilter))
      .filter((b) => !q || b.name.toLowerCase().includes(q) || b.city.toLowerCase().includes(q))
      .sort((a, b) => b.currentElo - a.currentElo);
  }, [query, archFilter, st.botElos]);

  return (
    <section className="glass-panel" style={{ padding: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.9rem' }}>
        <div>
          <h2 style={{ margin: 0, color: '#fbbf24' }}>300 Bot Unici & Classifica</h2>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Ogni bot ha 9 parametri continui, città italiana, ELO persistente e zero accesso alle carte nascoste.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            aria-label="Cerca bot per nome o città"
            placeholder="Cerca nome o città..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ background: 'rgba(0,0,0,0.28)', border: '1px solid var(--border-gold)', borderRadius: 8, padding: '0.45rem 0.7rem' }}
          />
          <select
            aria-label="Filtra per archetipo"
            value={archFilter}
            onChange={(e) => setArchFilter(e.target.value)}
            className="btn btn-ghost"
          >
            <option value="ALL">Tutti i 10 archetipi (300)</option>
            {(Object.keys(ARCHETYPE_LABELS) as BotArchetype[]).map((a) => (
              <option key={a} value={a}>{ARCHETYPE_LABELS[a].it}</option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="score-table">
          <thead>
            <tr>
              <th scope="col">Bot</th>
              <th scope="col">Archetipo</th>
              <th scope="col">Città</th>
              <th scope="col">ELO</th>
              <th scope="col">Skill / Compra</th>
              <th scope="col">Azione</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 60).map((b) => {
              const selected = st.selectedBotIds.includes(b.id);
              const arch = ARCHETYPE_LABELS[b.archetype];
              return (
                <tr key={b.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <BotAvatar config={b.avatar} name={b.name} size={30} />
                      <span><strong>{b.name}</strong></span>
                    </div>
                  </td>
                  <td><span className="badge badge-muted" style={{ color: arch.color }}>{arch.it}</span></td>
                  <td>{b.city}</td>
                  <td><strong style={{ color: '#fbbf24' }}>{b.currentElo}</strong></td>
                  <td>{Math.round(b.skill * 100)}% / {Math.round(b.buyTendency * 100)}%</td>
                  <td>
                    <button
                      type="button"
                      className={`btn ${selected ? 'btn-emerald btn-primary' : 'btn-ghost'}`}
                      style={{ padding: '0.28rem 0.65rem', fontSize: '0.75rem' }}
                      onClick={() => st.toggleBotOpponent(b.id)}
                    >
                      {selected ? 'Al tavolo ✓' : 'Sfida'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.6rem' }}>
        Visualizzati {Math.min(60, filtered.length)} di {filtered.length} bot filtrati.
      </p>
    </section>
  );
}

export function RulesEditorView() {
  const st = useGameStore();
  const [draft, setDraft] = useState<RulesConfig>(st.customRules);

  const patch = <K extends keyof RulesConfig>(key: K, val: RulesConfig[K]) => {
    setDraft((d) => ({ ...d, [key]: val }));
  };

  return (
    <div className="grid-2">
      <section className="glass-panel" style={{ padding: '1.1rem' }}>
        <h2 style={{ margin: '0 0 0.6rem', color: '#fbbf24' }}>Editor Regole della Casa</h2>
        <div className="cta-row" style={{ marginBottom: '0.85rem' }}>
          {RULES_PRESETS.map((p) => (
            <button key={p.id} type="button" className="btn btn-ghost" style={{ fontSize: '0.76rem' }} onClick={() => setDraft(p)}>
              {p.name}
            </button>
          ))}
        </div>

        <div className="toggle-row">
          <label htmlFor="r-honor">Mano 1: Coppia richiede figure o Assi</label>
          <input id="r-honor" type="checkbox" checked={draft.pairRequiresHonor} onChange={(e) => patch('pairRequiresHonor', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-joker">Jolly consentiti nelle aperture (max 1)</label>
          <input id="r-joker" type="checkbox" checked={draft.allowJokerInOpening} onChange={(e) => patch('allowJokerInOpening', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-sfj">Jolly nella Scala Colore (Mano 7)</label>
          <input id="r-sfj" type="checkbox" checked={draft.allowJokerInStraightFlush} onChange={(e) => patch('allowJokerInStraightFlush', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-scala40">Mano 5 in variante Scala 40 (40 pt)</label>
          <input id="r-scala40" type="checkbox" checked={draft.straight5Scala40Points} onChange={(e) => patch('straight5Scala40Points', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-buy">Abilita regola COMPRO!</label>
          <input id="r-buy" type="checkbox" checked={draft.buyEnabled} onChange={(e) => patch('buyEnabled', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-pen">Carte di penalità su acquisto</label>
          <select id="r-pen" value={draft.buyPenaltyCards} onChange={(e) => patch('buyPenaltyCards', Number(e.target.value) as 1 | 2)}>
            <option value={1}>1 carta</option>
            <option value={2}>2 carte</option>
          </select>
        </div>
        <div className="toggle-row">
          <label htmlFor="r-maxbuy">Max acquisti per mano</label>
          <input id="r-maxbuy" type="number" min={0} max={6} value={draft.maxBuysPerHand} onChange={(e) => patch('maxBuysPerHand', Number(e.target.value))} style={{ width: 72 }} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-noextra">Nel turno di apertura si può solo aprire e scartare</label>
          <input id="r-noextra" type="checkbox" checked={draft.noExtraMeldsOnOpenTurn} onChange={(e) => patch('noExtraMeldsOnOpenTurn', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="r-elim">Modalità eliminazione a 301 punti</label>
          <input id="r-elim" type="checkbox" checked={draft.eliminationThreshold === 301} onChange={(e) => patch('eliminationThreshold', e.target.checked ? 301 : null)} />
        </div>

        <div className="cta-row" style={{ marginTop: '1rem' }}>
          <button type="button" className="btn btn-gold" onClick={() => st.saveCustomRules(draft, true)}>
            Salva Preset
          </button>
          <button type="button" className="btn btn-primary" onClick={() => st.startOfflineMatch({ customRules: draft })}>
            Gioca con queste regole
          </button>
        </div>
      </section>

      <section className="glass-panel" style={{ padding: '1.1rem' }}>
        <h2 style={{ margin: '0 0 0.6rem' }}>Le 8 Aperture + Accessibilità</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1rem' }}>
          {draft.handContracts.map((c, idx) => (
            <div key={idx} className="bot-card" style={{ padding: '0.5rem 0.7rem', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <span><strong style={{ color: '#fbbf24' }}>Mano {idx + 1}:</strong> {CONTRACT_LABELS[c].it}</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{CONTRACT_LABELS[c].descIt}</span>
            </div>
          ))}
        </div>
        <h3 style={{ margin: '0.75rem 0 0.35rem', fontSize: '0.96rem' }}>Preferenze Tavolo</h3>
        <div className="toggle-row">
          <label htmlFor="p-cb">Semi a 4 colori (daltonici)</label>
          <input id="p-cb" type="checkbox" checked={st.colorblind} onChange={(e) => st.setPref('colorblind', e.target.checked)} />
        </div>
        <div className="toggle-row">
          <label htmlFor="p-back">Dorso carte</label>
          <select id="p-back" value={st.cardBack} onChange={(e) => st.setPref('cardBack', e.target.value as 'royal' | 'crimson')}>
            <option value="royal">Royal Emerald (Oro)</option>
            <option value="crimson">Veneziano Cremisi</option>
          </select>
        </div>
        <div className="toggle-row">
          <label htmlFor="p-theme">Tema</label>
          <select id="p-theme" value={st.theme} onChange={(e) => st.setPref('theme', e.target.value as 'dark' | 'light' | 'system')}>
            <option value="dark">Scuro (Casinò)</option>
            <option value="light">Chiaro</option>
            <option value="system">Sistema</option>
          </select>
        </div>
        <div className="toggle-row">
          <label htmlFor="p-pace">Ritmo dei bot (tempi realistici)</label>
          <select id="p-pace" value={st.gamePace} onChange={(e) => st.setPref('gamePace', e.target.value as 'REALISTIC' | 'RELAXED' | 'FAST')}>
            <option value="REALISTIC">Intelligente (7–10s apertura, 12–15s ragionato)</option>
            <option value="RELAXED">Medio (5–9s)</option>
            <option value="FAST">Rapido (2–4s)</option>
          </select>
        </div>
        <div className="toggle-row">
          <label htmlFor="p-coach">Coach automatico (ti aiuta se esiti)</label>
          <input id="p-coach" type="checkbox" checked={st.autoCoachEnabled} onChange={(e) => st.setPref('autoCoachEnabled', e.target.checked)} />
        </div>
      </section>
    </div>
  );
}

export function TournamentView() {
  const st = useGameStore();
  const t = st.tournament;
  const rounds = t ? Array.from(new Set(t.matches.map((m) => m.round))).sort((a, b) => a - b) : [];

  return (
    <section className="glass-panel" style={{ padding: '1.15rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, color: '#fbbf24' }}><Trophy size={20} style={{ verticalAlign: 'middle' }} /> Modalità Torneo a Eliminazione</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Tabellone a 8 o 16 partecipanti (tu + i bot dal roster italiano).
          </p>
        </div>
        <div className="cta-row">
          <button type="button" className="btn btn-gold" onClick={() => st.createTournament(8)}>Nuovo Torneo (8)</button>
          <button type="button" className="btn btn-primary" onClick={() => st.createTournament(16)}>Nuovo Torneo (16)</button>
          {t && !t.championName && (
            <button type="button" className="btn btn-ghost" onClick={() => st.playTournamentRound()}>
              Gioca Prossimo Turno →
            </button>
          )}
        </div>
      </div>

      {t?.championName && (
        <div className="bot-card" style={{ borderColor: '#fbbf24', marginBottom: '1rem', textAlign: 'center' }}>
          <strong style={{ fontSize: '1.2rem', color: '#fbbf24' }}>🏆 Campione: {t.championName}!</strong>
        </div>
      )}

      {t ? (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${rounds.length}, minmax(200px, 1fr))`, gap: '0.8rem', overflowX: 'auto' }}>
          {rounds.map((r) => (
            <div key={r} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.86rem', color: '#6ee7b7' }}>
                {t.size / Math.pow(2, r) === 1 ? 'Finale' : t.size / Math.pow(2, r) === 2 ? 'Semifinali' : `Turno ${r}`}
              </h3>
              {t.matches.filter((m) => m.round === r).map((m) => (
                <div key={m.id} className="bot-card" style={{ fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: m.winnerId === m.p1.id ? 800 : 400, color: m.winnerId === m.p1.id ? '#fbbf24' : undefined }}>
                    <span>{m.p1.name} {m.p1.isHuman ? '👤' : ''}</span>
                    <span>{m.p1.elo}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: m.winnerId === m.p2.id ? 800 : 400, color: m.winnerId === m.p2.id ? '#fbbf24' : undefined }}>
                    <span>{m.p2.name} {m.p2.isHuman ? '👤' : ''}</span>
                    <span>{m.p2.elo}</span>
                  </div>
                  {m.scoreText && <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Punti: {m.scoreText}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)' }}>Crea un torneo per generare il tabellone ad eliminazione diretta.</p>
      )}
    </section>
  );
}

export function StatsAndReplayView() {
  const st = useGameStore();
  const avgPts = st.stats.handsPlayed > 0 ? (st.stats.totalPoints / st.stats.handsPlayed).toFixed(1) : '—';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section className="glass-panel" style={{ padding: '1.1rem' }}>
        <h2 style={{ margin: '0 0 0.7rem', color: '#fbbf24' }}>Statistiche & Achievement</h2>
        <div className="opponent-row" style={{ marginBottom: '1rem' }}>
          <div className="bot-card"><span className="badge badge-muted">Partite Vinte</span><strong style={{ fontSize: '1.5rem' }}>{st.stats.matchesWon}/{st.stats.matchesPlayed}</strong></div>
          <div className="bot-card"><span className="badge badge-muted">Punti Medi/Mano</span><strong style={{ fontSize: '1.5rem', color: '#fbbf24' }}>{avgPts}</strong></div>
          <div className="bot-card"><span className="badge badge-muted">Carte Comprate</span><strong style={{ fontSize: '1.5rem', color: '#38bdf8' }}>{st.stats.totalBuys}</strong></div>
          <div className="bot-card"><span className="badge badge-muted">Chiusure in mano</span><strong style={{ fontSize: '1.5rem', color: '#4edea3' }}>{st.stats.handCloseWins}</strong></div>
        </div>
        <div className="opponent-row">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = st.stats.unlockedAchievements.includes(a.id);
            return (
              <div key={a.id} className="bot-card" style={{ opacity: unlocked ? 1 : 0.52, borderColor: unlocked ? '#fbbf24' : undefined }}>
                <strong style={{ fontSize: '0.88rem' }}>{a.icon} {a.titleIt}</strong>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{a.descIt}</span>
                {unlocked && <span className="badge badge-gold">Sbloccato ✓</span>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="glass-panel" style={{ padding: '1.1rem' }}>
        <h3 style={{ margin: '0 0 0.6rem' }}><Shield size={16} style={{ verticalAlign: 'middle' }} /> Replay Seedati delle Ultime Partite</h3>
        {st.replays.length === 0 ? (
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Completa una partita per salvare automaticamente seed, mosse e riepilogo condivisibile.</p>
        ) : (
          st.replays.map((r) => (
            <div key={r.id} className="toggle-row">
              <span><strong>Vincitore: {r.winnerName}</strong> • {r.date} • Seed <code>{r.seed}</code> ({r.actions.length} mosse)</span>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  navigator.clipboard?.writeText(`Ramino Pokerato Replay — Seed: ${r.seed} — Vincitore: ${r.winnerName} (${r.handCount} mani)`);
                  st.setToast('Seed replay copiato!');
                }}
              >
                Condividi
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

const TUTORIAL_STEPS = [
  {
    title: '1. Le 8 Mani Progressive di Poker',
    body: 'Ogni partita completa dura 8 mani. Devi aprire esattamente con la combinazione della mano: Coppia (J-Q-K-A, semi diversi anche nelle coppie di Doppia Coppia e Full) → Doppia Coppia → Tris → Full → Scala → Poker → Scala Colore → Chiusura in mano. Nel turno in cui apri cali solo l’apertura e scarti; dal giro successivo puoi calare altre giocate o legare carte.'
  },
  {
    title: '2. La Regola "COMPRO!" fuori turno',
    body: 'Quando un avversario scarta, appare la barra dorata COMPRO! per 7,5 secondi. Se premi, prendi la carta scartata più 1 carta di penalità dal mazzo (max 3 acquisti per mano, priorità al giocatore di turno).'
  },
  {
    title: '3. Jolly & Sostituzione',
    body: 'I 4 Jolly valgono 25 punti se restano in mano. Puoi usarli nelle aperture (tranne Scala Colore di default). Chi ha già aperto può sostituire un Jolly sul tavolo con la carta reale, rigiocandolo nello stesso turno.'
  },
  {
    title: '4. Punteggio & Chiusura in mano (2×)',
    body: 'Chi chiude prende -10 punti. Gli altri contano le carte rimaste (+50 se non hanno aperto). Chi chiude "in mano" senza aver aperto prima raddoppia tutti i punti avversari! Vince chi ha meno punti.'
  }
];

export function TutorialView() {
  const st = useGameStore();
  const [step, setStep] = useState(0);
  const current = TUTORIAL_STEPS[step]!;

  return (
    <section className="glass-panel" style={{ padding: '1.4rem', maxWidth: 680, margin: '0 auto' }}>
      <span className="badge badge-gold">Tutorial Interattivo • Step {step + 1}/{TUTORIAL_STEPS.length}</span>
      <h2 style={{ margin: '0.6rem 0 0.4rem', fontSize: '1.45rem' }}>{current.title}</h2>
      <p style={{ color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: '1.2rem' }}>{current.body}</p>
      <div className="progress-track" style={{ marginBottom: '1rem' }}>
        <div className="progress-fill" style={{ width: `${((step + 1) / TUTORIAL_STEPS.length) * 100}%` }} />
      </div>
      <div className="cta-row" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="btn btn-ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          ← Indietro
        </button>
        {step < TUTORIAL_STEPS.length - 1 ? (
          <button type="button" className="btn btn-gold" onClick={() => setStep((s) => s + 1)}>
            Avanti →
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              st.unlockAchievement('tutorial_done');
              st.startOfflineMatch({ quick: true });
            }}
          >
            Completa & Gioca Partita Veloce!
          </button>
        )}
      </div>
    </section>
  );
}
