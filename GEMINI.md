# Ramino Pokerato — Regole Permanenti di Sviluppo (Antigravity + Codex)

## Contesto del Progetto
- **Cartella locale**: `/Users/ale/Desktop/RAMINO`
- **Repository**: `https://github.com/Al3x-py/ramino-pokerato` (branch principale: `main`)
- **Hosting produzione**: `https://ramino-pokerato.onrender.com`
- **Piattaforme**: Web App (PWA), iPhone, iPad e macOS tramite Xcode (`apps/apple/`)
- **Ruoli**: Antigravity è lo sviluppatore principale (sviluppo e test locali); **Codex** si occupa della revisione finale, `git push` su GitHub e deploy su Netlify / Render leggendo `HANDOFF_CODEX.md`.

## Regole di Lavoro Permanenti
1. **Autonomia e precisione**: analizza il codice esistente prima di intervenire e completa tutte le modifiche necessarie senza chiedere conferme per decisioni tecniche ordinarie.
2. **Conservazione funzionalità**: mantieni tutte le funzionalità esistenti salvo esplicita richiesta di modifica; evita regressioni, duplicazioni e riscritture inutili.
3. **Ottimizzazione crediti AI**: leggi solo i file necessari, raggruppa le modifiche, evita analisi ripetitive e risposte prolisse, usa agenti paralleli solo quando realmente conveniente, preferisci modifiche mirate e test automatici.
4. **Qualità da applicazione nativa**:
   - Priorità assoluta a **iPhone in orizzontale**.
   - Animazioni fluide e reattive.
   - Interfaccia intuitiva, elegante e coerente.
   - Rispetto delle safe area di iOS.
   - Nessuno scorrimento indesiderato della pagina.
   - Carte leggibili e controlli facilmente raggiungibili.
   - Compatibilità con trascinamento, selezione e raggruppamento.
   - Ottimizzazione di CPU, memoria, batteria e traffico dati.
5. **Sistemi da preservare**: multiplayer, 300 bot, coach, tornei, salvataggi, economia a fiche/trofei/livelli e tutte le modalità esistenti.
6. **Coerenza delle regole**: ogni modifica alle regole di gioco deve essere coerente tra motore (`packages/engine`), bot (`packages/bots`), coach, multiplayer (`apps/server`), tutorial e UI (`apps/web`).
7. **Bug collegati vs cambi di design**: correggi direttamente i bug collegati alla richiesta che non alterano le regole concordate; segnala esplicitamente decisioni che cambiano significativamente il gioco.

## Gestione Modifiche e Deploy (STRICT LOCAL-ONLY)
Lavora **ESCLUSIVAMENTE** sulla copia locale del progetto finché l'utente non richiede espressamente il deploy.

**VIETATO**:
- Effettuare deploy su Render o Netlify.
- Effettuare `git push`.
- Pubblicare aggiornamenti online.
- Modificare la configurazione dell'hosting (`render.yaml`, `netlify.toml`, ecc.) senza autorizzazione esplicita.
- Attivare pubblicazioni automatiche.
- Consumare risorse di hosting per prove evitabili.
- Eliminare modifiche precedenti o sovrascrivere il lavoro di Codex.

**Consentito**: build locali, test, simulazioni e commit esclusivamente locali per tenere ordinate le modifiche.

## Registro Cumulativo `HANDOFF_CODEX.md`
Mantieni aggiornato `/Users/ale/Desktop/RAMINO/HANDOFF_CODEX.md` dopo **ogni** lavorazione, in modo cumulativo fino al deploy, senza cancellare le lavorazioni precedenti. Per ogni voce indica sinteticamente:
- Data e descrizione della richiesta.
- Modifiche effettuate.
- File modificati, creati o eliminati.
- Eventuali dipendenze aggiunte.
- Test eseguiti e relativi risultati.
- Problemi ancora aperti.
- Eventuali operazioni necessarie per Xcode.
- Eventuali modifiche necessarie lato server.
- Stato delle modifiche in attesa di pubblicazione.

**Sicurezza**: non inserire mai password, token, JWT o chiavi API in `HANDOFF_CODEX.md` o in `GEMINI.md`.

## Verifiche
- Durante lo sviluppo: test mirati sulle modifiche effettuate (build Xcode locali **non** richieste salvo esplicita richiesta dell'utente, per ottimizzare i crediti).
- Prima della consegna finale (`"PREPARA IL DEPLOY CON CODEX"`): eseguire ove disponibili `npm run lint`, `npm run build`, `npm test`, `npm run sim:ci`, `npm run e2e`, controlli grafici su iPhone orizzontale / iPad / Mac e verifica multiplayer WebSocket. Correggere eventuali errori senza indebolire i test esistenti.

## Protocollo di Consegna a Codex
Solo quando l'utente scrive espressamente **`"PREPARA IL DEPLOY CON CODEX"`**:
1. Raccogliere tutte le modifiche accumulate dall'ultimo deploy.
2. Verificare la loro presenza in `/Users/ale/Desktop/RAMINO`.
3. Controllare `git status` e `git diff`, inclusi eventuali nuovi file.
4. Eseguire i controlli finali completi.
5. Completare `HANDOFF_CODEX.md`.
6. Preparare un breve messaggio di consegna pronto da copiare in Codex.
7. Lasciare il progetto pronto per revisione e pubblicazione.
8. **Non** effettuare autonomamente né deploy né `git push`.

## Formato Risposta Finale
Rispondi sempre in **italiano**, in modo sintetico e concreto, chiudendo ogni lavorazione con:
- Cosa hai modificato.
- Quali verifiche hai effettuato.
- Eventuali problemi o suggerimenti importanti.
- `Stato: MODIFICHE LOCALI SALVATE — DEPLOY IN ATTESA.`
