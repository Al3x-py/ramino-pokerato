import { policy } from './database.js';

const copy = {
  '/terms': [
    ['Termini di utilizzo',
      'Ramino Pokerato è un gioco di carte per intrattenimento. Devi avere almeno 13 anni, 16 dove richiesto, o l’età minima superiore prevista dove vivi. Accettando confermi di aver letto questi termini e l’informativa sulla privacy.',
      'Le fiche sono valuta virtuale gratuita, non acquistabile, non convertibile in denaro reale e senza valore monetario. Sono vietati scommesse, premi in denaro, compravendita di account e scambio di fiche per beni o servizi.',
      'Scegli un nickname rispettoso e custodisci il dispositivo. Un account ospite può diventare irrecuperabile se perdi i dati locali. Collegalo a Google o Apple prima di cambiare dispositivo. Non condividere codici di accesso, dati sensibili o contenuti offensivi in chat.',
      'Usa il gioco per scopi personali. Sono vietati automazioni abusive, impersonificazione e manipolazione dei risultati. Le violazioni possono comportare la sospensione dell’account. Manutenzione e guasti possono interrompere una partita. Restano salvi i diritti inderogabili dei consumatori.',
      'Puoi smettere di giocare ed eliminare il tuo account in qualsiasi momento. Per modifiche sostanziali sarà richiesta una nuova accettazione.'],
    ['Terms of use',
      'Ramino Pokerato is a card game for entertainment. You must be at least 13, 16 where required, or the higher minimum age where you live. Accepting confirms that you have read these terms and the privacy notice.',
      'Chips are free virtual currency. They cannot be purchased or converted into real money and have no monetary value. Betting, cash prizes, account sales and exchanging chips for goods or services are prohibited.',
      'Choose a respectful nickname and protect your device. Losing local data may permanently lock you out of a guest account. Link it to Google or Apple before switching devices. Keep access codes, sensitive information and offensive material out of chat.',
      'Personal use only. Abusive automation, impersonation and result manipulation may lead to suspension. Maintenance or faults can interrupt games. Mandatory consumer rights remain unaffected.',
      'You can stop playing and delete your account at any time. Material changes will require renewed acceptance.']
  ],
  '/privacy': [
    ['Informativa sulla privacy',
      'Per creare il profilo ed eseguire il servizio trattiamo nickname, identificativo ospite o identificativo Google/Apple, sessioni, data di accettazione, versione dell’informativa, fiche, risultati, XP, trofei, livello, statistiche ed ELO. Non archiviamo la password del provider. Gli altri giocatori vedono nickname, punteggi e messaggi della stanza.',
      'L’esecuzione del contratto è la base del trattamento per account e gioco. Per il legittimo interesse alla sicurezza gestiamo dati tecnici di connessione. Per le notifiche facoltative usiamo, con consenso revocabile dalle impostazioni, token o endpoint, lingua, fuso orario e preferenze. La revoca non pregiudica i trattamenti precedenti.',
      'Il dispositivo conserva la sessione e i progressi locali. Render ospita il servizio. Con il database cloud attivo, Turso conserva i dati degli account. Google e Apple verificano l’identità se li scegli. I servizi push di Apple, Google o del browser recapitano gli avvisi. Se il coach Gemini è attivo, Google riceve informazioni della mano per generare il suggerimento.',
      'Conserviamo il profilo fino all’eliminazione e le iscrizioni push fino alla disattivazione o cancellazione. Le stanze e la chat sono temporanee. Per accesso, rettifica, cancellazione, portabilità, limitazione e opposizione contatta il titolare. Puoi presentare reclamo all’autorità di controllo competente.'],
    ['Privacy notice',
      'To provide the service we process a nickname, guest or Google/Apple identifier, sessions, acceptance date, policy version, chips, match results, XP, trophies, level, statistics and ELO. We do not store provider passwords. Other players see your nickname, scores and room messages.',
      'Account and gameplay processing is necessary to perform our contract. We process connection data for our legitimate interest in security. Optional notifications use a token or endpoint, language, time zone and preferences with your consent. You can withdraw consent in settings without affecting past processing.',
      'Your device stores your session and local progress. Render hosts the service. When cloud storage is enabled, Turso stores account data. Google and Apple verify identity if selected. Apple, Google or browser push services deliver alerts. If Gemini coaching is enabled, Google receives hand details to generate a hint.',
      'We keep your profile until deletion and push subscriptions until disabled or deleted. Rooms and chat are temporary. Contact the controller for access, correction, erasure, portability, restriction or objection. You may lodge a complaint with your local supervisory authority.']
  ],
  '/delete-account': [
    ['Elimina account e dati',
      'Apri Ramino Pokerato sul dispositivo con la sessione ospite o accedi con il provider collegato. Apri Profilo, scegli “Elimina Account e Dati” e conferma due volte.',
      'La cancellazione è irreversibile. Rimuove dal database attivo il profilo, le sessioni, i collegamenti, fiche, progressi, risultati e notifiche. Non cancella il tuo account Google o Apple. Rimuovi i dati del sito sugli altri dispositivi per eliminare le copie locali.',
      'Se hai perso l’accesso, scrivi al contatto indicato con il nickname e il provider. Verificheremo la titolarità. Non inviare password o token.'],
    ['Delete account and data',
      'Open Ramino Pokerato on your guest device or sign in with your linked provider. Open Profile, select “Delete Account and Data” and confirm twice.',
      'Deletion permanently removes your profile, sessions, linked identities, chips, progress, results and push subscriptions from the active database. Your Google or Apple account remains intact. Clear site data on any other devices to remove local copies.',
      'If you lost access, contact us with your nickname and provider for ownership verification. Never send passwords or tokens.']
  ]
};
function escapeHtml(text:string) {
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
export function legal(url:URL) {
  if (!Object.hasOwn(copy,url.pathname)) return;
  const en = url.searchParams.get('lang')==='en';
  const lang = en?'en':'it';
  const [title,...paragraphs] = copy[url.pathname as keyof typeof copy][en?1:0]!;
  const contact = [process.env.LEGAL_CONTROLLER,process.env.PRIVACY_CONTACT,process.env.PRIVACY_DISCLOSURES].filter(Boolean).join(' · ');
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Ramino Pokerato</title><style>body{background:#0b342a;color:#fff4d9;font:1.1rem/1.6 system-ui;margin:4vw auto;max-width:65ch;padding:1rem}a,h1{color:#ebc987}a{display:inline-block;margin-right:1rem}h1{font:2rem Georgia}</style>
  <a href="/">Ramino Pokerato</a> · v${policy} · <a href="?lang=${en?'it':'en'}">${en?'Italiano':'English'}</a>
  <h1>${title}</h1>${paragraphs.map(p=>'<p>'+p+'</p>').join('')}
  <p>${escapeHtml(contact || (en?'Draft · controller and contact pending':'Bozza · titolare e contatto da configurare'))}</p>
  <nav>${Object.entries(copy).map(([path,text])=>'<a href="'+path+'?lang='+lang+'">'+text[en?1:0]![0]+'</a>').join('')}</nav></html>`;
}
