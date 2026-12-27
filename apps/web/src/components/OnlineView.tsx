import { useState } from 'react';
import { Share2, Users } from 'lucide-react';
import { useGameStore } from '../store';

export function OnlineView() {
  const st = useGameStore();
  const [joinCode, setJoinCode] = useState('');
  const [chatText, setChatText] = useState('');

  const shareUrl = st.online.roomCode
    ? `${location.hostname === 'localhost' || location.protocol === 'capacitor:' || location.protocol === 'ramino:' || location.protocol === 'file:' ? 'https://ramino-pokerato.onrender.com' : location.origin}/?room=${st.online.roomCode}`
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
          Crea una stanza privata per invitare amici su WhatsApp oppure entra in un tavolo pubblico.
        </p>

        <div className="field" style={{ marginBottom: '0.85rem' }}>
          <label htmlFor="online-name">Il tuo nome al tavolo</label>
          <input
            id="online-name"
            type="text"
            value={st.playerName}
            maxLength={20} readOnly={Boolean(st.account?.onboarded)}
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
            {st.online.isPrivate && st.token && <form className="cta-row" onSubmit={event => {
              event.preventDefault();
              const name = new FormData(event.currentTarget).get('friend');
              if (typeof name === 'string') st.inviteOnline(name.trim());
            }}>
              <input aria-label="Nickname amico" name="friend" placeholder="Nickname amico" minLength={3} maxLength={20} required />
              <button className="btn btn-ghost">Invita al tavolo</button>
            </form>}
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
