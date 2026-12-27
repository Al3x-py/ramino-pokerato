import { useState } from 'react';
import { useGameStore } from '../store';
import { apiOrigin, nativePlatform, policyVersion } from '../account';
import type { Preferences } from '../push';

export function ConsentScreen() {
  const lang = useGameStore(st => st.locale);
  const en = lang === 'en';
  const [checked, setChecked] = useState(false);
  return <div className="aom-backdrop" role="dialog" aria-modal="true" aria-labelledby="consent-title" data-testid="consent-modal">
    <div className="aom-panel aom-form aom-settings" lang={lang}>
      <div className="aom-line">
        <h2 className="aom-title" id="consent-title">♠ Circolo Sanremo</h2>
        <button className="aom-secondary" onClick={() => useGameStore.getState().setPref('locale', en ? 'it' : 'en')}>
          {en ? 'Italiano' : 'English'}
        </button>
      </div>
      <p>{en ? 'Play for fun. Chips are free virtual tokens with no monetary value. You cannot buy them or exchange them for cash.'
        : 'Si gioca per divertimento. Le fiche sono virtuali e gratuite, senza valore monetario. Non puoi acquistarle né convertirle in denaro.'}</p>
      <p>{en ? 'We use your account, nickname and match data to save progress and run online games. Notifications are optional. Delete your data from Profile.'
        : 'Usiamo account, nickname e dati di gioco per salvare i progressi e gestire le partite online. Le notifiche sono facoltative. Puoi eliminare i dati dal Profilo.'}</p>
      <div className="aom-line">
        <a href={apiOrigin() + '/terms?lang=' + lang} target="_blank" rel="noopener noreferrer">{en ? 'Terms of Use' : 'Termini di Utilizzo'}</a>
        <a href={apiOrigin() + '/privacy?lang=' + lang} target="_blank" rel="noopener noreferrer">{en ? 'Privacy Policy' : 'Informativa sulla Privacy'}</a>
      </div>
      <label className="aom-check"><input type="checkbox" data-testid="consent-checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} />
        {en ? 'I have read and accept the Terms and Privacy Policy and confirm I am at least 13 (16 where required).'
          : 'Ho letto e accetto Termini e Privacy e confermo di avere almeno 13 anni (16 dove richiesto).'}
      </label>
      <button className="aom-submit-btn" disabled={!checked} data-testid="consent-continue" onClick={() =>
        useGameStore.setState({ consent: { privacyPolicyVersion: policyVersion, termsAcceptedAt: Date.now() } })
      }>{en ? 'Continue' : 'Continua'}</button>
    </div>
  </div>;
}

export function NotificationSettings({ prompt = false }: { prompt?: boolean }) {
  const en = useGameStore(st => st.locale === 'en');
  const prefs = useGameStore(st => st.push.preferences);
  const wallet = useGameStore(st => st.serverWallet);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save(next: Preferences) {
    setSaving(true);
    setError('');
    try { await useGameStore.getState().updatePush(next); }
    catch (e) { setError(en ? 'Unable to save. Check notification permissions and connection.' : e instanceof Error ? e.message : 'Errore di rete.'); }
    finally { setSaving(false); }
  }
  const labels = {
    bonus: en ? 'Bonus every 4 hours' : 'Bonus ogni 4 ore',
    invites: en ? 'Private invitations' : 'Inviti privati',
    turn: en ? 'Your turn' : 'È il tuo turno',
    daily: en ? 'Daily missions' : 'Missioni giornaliere',
  };
  return <div className="aom-form aom-settings">
    {!prompt && wallet && <p>{en ? 'Online balance' : 'Saldo online'} · {wallet.chips} {en ? 'chips' : 'fiche'} · {wallet.xp} XP<br />
      {en ? 'Bot results stay on this device.' : 'I risultati contro i bot restano su questo dispositivo.'}</p>}
    <h3 className="aom-title">{prompt ? (en ? 'Want to know when your next bonus is ready?' : 'Vuoi sapere quando il prossimo bonus è pronto?') : (en ? 'Notifications' : 'Notifiche')}</h3>
    {!nativePlatform() && <p>{en ? 'On iPhone, use Add to Home Screen in Safari, then open the app there (iOS 16.4+).' : 'Su iPhone con iOS 16.4 o successivo, scegli “Aggiungi alla schermata Home” in Safari e apri il gioco da lì.'}</p>}
    {error && <div role="alert" className="aom-error">{error}</div>}
    {prompt ? <>
      <button disabled={saving} className="aom-submit-btn" data-testid="push-enable" onClick={() => save({ ...prefs, bonus: true })}>{en ? 'Enable bonus reminders' : 'Attiva promemoria bonus'}</button>
      <button disabled={saving} className="aom-secondary" data-testid="push-dismiss" onClick={() => useGameStore.setState({ pushPrompt: false })}>{en ? 'Not now' : 'Non ora'}</button>
    </> : <div className="aom-switches">{(Object.keys(labels) as Array<keyof Preferences>).map(key =>
      <label className="aom-check" key={key}><input type="checkbox" data-testid={'push-' + key}
        checked={prefs[key]} disabled={saving} onChange={event => save({ ...prefs, [key]: event.target.checked })} />{labels[key]}</label>)}</div>}
  </div>;
}

export function DeleteAccount() {
  const [step, setStep] = useState(0);
  const en = useGameStore(st => st.locale === 'en');
  const [error, setError] = useState(false);
  async function remove() {
    setStep(3);
    try { await useGameStore.getState().deleteAccount(); }
    catch { setStep(0); setError(true); }
  }
  return <div className="aom-form aom-settings">
    {error && <p role="alert">{en ? 'Deletion failed. Try again.' : 'Eliminazione non riuscita. Riprova.'}</p>}
    {step > 0 && <p>{en ? 'Your profile, chips, stats and progress will be permanently deleted.' : 'Profilo, fiche, statistiche e progressi saranno eliminati definitivamente.'}</p>}
    <div className="aom-line">
      {step > 0 && <button className="aom-secondary" disabled={step === 3} onClick={() => setStep(0)}>{en ? 'Cancel' : 'Annulla'}</button>}
      <button type="button" className="aom-secondary aom-danger" data-testid={'delete-account-' + step}
        disabled={step === 3} onClick={() => step === 2 ? remove() : setStep(step + 1)}>
        {(en ? ['Delete account and data','Confirm deletion','Delete permanently','Deleting…'] : ['Elimina Account e Dati','Conferma eliminazione','Elimina definitivamente','Eliminazione…'])[step]}
      </button>
    </div>
  </div>;
}
