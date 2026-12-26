# PROMPT PER GEMINI CARBON — "Ramino Pokerato" webapp (iPhone + Mac)

> Copia tutto il testo sotto la riga e incollalo in Gemini Carbon (Antigravity).

---

## RUOLO E MODALITÀ DI LAVORO

Sei un team senior composto da game designer, sviluppatore full-stack TypeScript, esperto di UI/UX mobile Apple e ingegnere di AI per giochi di carte. Devi costruire **in un'unica sessione, dall'inizio alla fine**, un gioco completo di **Ramino Pokerato** online come webapp (PWA) ottimizzata per **iPhone (Safari, installabile nella schermata Home)** e **Mac (Safari/Chrome, desktop)**.

**Regole operative (IMPORTANTI per risparmiare crediti AI):**
1. **Non farmi domande.** Se un dettaglio non è specificato, scegli l'opzione più sensata, annotala in `DECISIONS.md` e vai avanti.
2. Lavora **in un'unica soluzione**: prima scrivi un piano breve (`PLAN.md`, massimo una pagina), poi implementa tutto senza fermarti, poi verifica, poi pubblica. Niente iterazioni inutili, niente riscritture complete dei file: modifiche mirate.
3. Usa **subagent/workflow in parallelo** per le parti indipendenti (motore di regole, AI dei bot, UI, asset grafici, backend multiplayer, test).
4. Prima di dichiarare finito, **esegui test, build e lint** e mostrami l'output reale. Niente "dovrebbe funzionare".
5. Alla fine dammi un riepilogo breve con: URL della repo, URL del deploy, come avviarlo in locale, cosa resta da fare.

## PLUGIN E STRUMENTI DA USARE (usali tutti dove servono)

- **GitHub (`gh` CLI)**: crea sul mio account la repo **`ramino-pokerato`** (privata), con README, licenza MIT, `.gitignore`, GitHub Actions (lint + test + build ad ogni push) e commit atomici con messaggi chiari. Fai il push di tutto. Se `gh` non è autenticato, dimmelo e fermati solo su quel passaggio.
- **Firecrawl / ricerca web**: analizza le app "Rummy" / "Ramino" / "Scala 40" più popolari su App Store e Google Play (funzioni, recensioni negative, cosa chiedono gli utenti) e scrivi in `docs/COMPETITOR_ANALYSIS.md` cosa copiamo e cosa miglioriamo. Verifica anche le regole del Ramino Pokerato (vedi sotto) e annota le varianti regionali.
- **Mobbin**: cerca riferimenti di UI per giochi di carte, lobby, classifiche, profili e onboarding su iOS.
- **Stitch (StitchMCP)**: crea un design system (colori, tipografia, componenti) e le schermate principali prima di scrivere il codice della UI.
- **Image generator (Nano Banana)**: genera gli asset originali: dorso delle carte (2-3 stili), tavolo in feltro, logo, icona dell'app (tutte le misure iOS/PWA), 300 avatar per i bot (genera un set di base e varia colori/accessori via codice se serve, non 300 chiamate).
- **Context7**: consulta la documentazione aggiornata delle librerie che usi (React, Vite, Zustand, Framer Motion, Socket/WebSocket, Vitest, Playwright).
- **Modern Web Guidance**: segui le best practice per PWA, safe area iPhone (notch / Dynamic Island), `viewport-fit=cover`, touch, accessibilità, performance (Core Web Vitals), dark mode.
- **Netlify**: deploy di produzione + deploy preview per ogni PR. Usa Netlify Server (WebSocket) o Functions + Blobs/Database per il multiplayer online, gli account e le classifiche.
- **Sentry**: monitoraggio errori e performance in produzione.
- **Gemini API** (opzionale, dietro flag): chat "personalità" dei bot e suggerimenti del tutor.

## STACK TECNICO

- **Frontend**: Vite + React + TypeScript (strict), Zustand per lo stato, Framer Motion per le animazioni, CSS moderno (container queries, `dvh`, safe-area-inset). PWA con service worker: **giocabile offline contro i bot**.
- **Motore di gioco**: pacchetto TypeScript **puro e deterministico** (`/packages/engine`), senza dipendenze dalla UI, con RNG seedabile (replay e anti-cheat). Lo stesso motore gira sul client (offline) e sul server (online, autoritativo).
- **Backend online**: server autoritativo via WebSocket (stanze da 2–4 giocatori, riconnessione, timeout del turno, sostituzione con bot se un giocatore abbandona).
- **Test**: Vitest (motore, almeno 90% di copertura su regole e punteggio), Playwright (flusso completo su viewport iPhone 15 e MacBook), simulazione headless di **10.000 partite bot vs bot** per controllare che non ci siano crash, stalli o mazzi incoerenti.
- Monorepo: `apps/web`, `apps/server`, `packages/engine`, `packages/bots`, `packages/shared`.

## REGOLE DEL RAMINO POKERATO (da implementare fedelmente)

Tutte le regole devono essere **configurabili** in `packages/engine/src/rules.config.ts` (ci sono varianti regionali), con i valori di default qui sotto.

### Materiale e distribuzione
- 2 mazzi di carte francesi da 52 + **4 jolly** = 108 carte.
- Da 2 a **4 giocatori massimo**.
- **13 carte** a testa; il mazziere ruota in senso orario ad ogni mano; la prima carta del tallone viene scoperta e inizia il pozzo degli scarti.

### La partita: 8 mani con aperture di difficoltà crescente
Una partita completa = **8 mani**. In ogni mano, per "aprire" (calare per la prima volta) bisogna mettere giù **esattamente** la combinazione di poker richiesta:

| Mano | Apertura obbligatoria |
|---|---|
| 1 | **Coppia** (default: di figure o assi, J-Q-K-A; variante: coppia qualsiasi) |
| 2 | **Doppia coppia** (almeno una di figure/assi) |
| 3 | **Tris** |
| 4 | **Full** (tris + coppia) |
| 5 | **Scala** di 5 carte (variante: scala di 4 / "scala 40" da 40 punti) |
| 6 | **Poker** (4 carte dello stesso valore) |
| 7 | **Scala colore** di 5 carte dello stesso seme |
| 8 | **Chiusura in mano**: non si cala nulla durante la mano, si chiude calando tutto in un'unica volta |

Opzioni configurabili: uso del jolly nell'apertura (default: massimo 1 jolly per combinazione, nessun jolly nella scala colore), ordine delle mani, numero di mani (partita rapida da 4 mani, completa da 8).

### Il turno
1. **Pesca**: dal tallone oppure l'ultima carta del pozzo (se la prendi dal pozzo e non hai aperto, default: devi usarla subito nell'apertura).
2. **Gioco**: se non hai ancora aperto puoi solo fare l'apertura richiesta. Dopo l'apertura puoi calare nuove combinazioni (tris/poker dello stesso valore e semi diversi, scale di 3 o più carte dello stesso seme; l'asso vale sia A-2-3 che Q-K-A, mai K-A-2) e **attaccare** carte alle combinazioni di chiunque sul tavolo.
3. **Scarto**: obbligatorio, una carta nel pozzo. Si chiude restando senza carte (con o senza scarto finale, configurabile).
- **Sostituzione del jolly**: chi ha aperto può prendere un jolly dal tavolo mettendo al suo posto la carta vera, ma deve riutilizzarlo subito nello stesso turno.
- Tallone esaurito: si rimescola il pozzo tranne l'ultima carta.

### "COMPRARE" la carta (regola che le app Rummy non hanno)
- Quando un giocatore scarta, **chiunque non sia di turno** può **comprare** quella carta entro una finestra di tempo (default 3 secondi, con pulsante grande "COMPRO!" e vibrazione su iPhone).
- Chi compra prende la carta scartata **più 1 carta di penalità** coperta dal tallone (configurabile: 1 o 2).
- Priorità se più giocatori comprano: il più vicino in ordine di turno al giocatore di turno.
- Limiti (configurabili): **massimo 3 acquisti per giocatore per mano**; il giocatore di turno ha la precedenza (se la prende dal pozzo nessuno può comprarla); nessun acquisto nell'ultima mano o quando il tallone ha meno di N carte.
- Contatore degli acquisti visibile sull'avatar di ogni giocatore.

### Punteggio (vere partite a punti)
- Chi chiude la mano: **0 punti** (default bonus: −10).
- Gli altri sommano le carte rimaste in mano: **jolly 25**, **asso 11** (1 se usato in A-2-3 calata), **figure 10**, **numeri al valore nominale**.
- Chi non ha aperto in quella mano: penalità fissa aggiuntiva (default **+50** o il conteggio raddoppiato, configurabile).
- **Chiusura in mano** (chiudere calando tutto in un turno senza aver aperto prima): i punti degli avversari **raddoppiano**.
- Dopo 8 mani **vince chi ha meno punti**. Opzione "eliminazione": chi supera 301 punti è fuori.
- Tabellone dei punti sempre visibile, con lo storico di ogni mano.

## 300 BOT CON STILI DIVERSI E ADATTIVI

- Genera **300 bot unici** in `packages/bots/roster.json` (generazione procedurale seedata), ognuno con: nome italiano credibile, città, avatar, biografia di una riga, **rating ELO** iniziale e un **profilo di stile** con parametri continui:
  - `skill` (0–1): profondità di valutazione, errori volontari ai livelli bassi
  - `memory`: quante carte scartate/comprate dagli avversari ricorda
  - `aggressiveness`: apre subito o aspetta di chiudere "in mano"
  - `buyTendency`: quanto spesso compra le carte (e quanto accetta la penalità)
  - `riskTolerance`: quanti punti si tiene in mano
  - `discardStrategy`: difensiva (non dà carte utili ai vicini) / offensiva
  - `jokerHoarding`, `speed` (tempo di "riflessione" simulato), `tiltFactor` (gioca peggio dopo una mano persa)
- Archetipi di base da cui derivare i 300 bot: Principiante, Prudente, Accumulatore, Compratore seriale, Squalo, Calcolatore, Bluffatore, Chiusore in mano, Difensore, Imprevedibile.
- **Motore AI**: euristiche + valutazione dei "outs" + simulazione Monte Carlo con informazioni imperfette (il bot **non vede mai** le carte nascoste: niente imbrogli, verificalo con un test).
- **Matchmaking adattivo**: in base all'ELO e alle statistiche del giocatore vero, la lobby propone bot di livello simile (±150 ELO), con a volte un bot più forte come "sfida". Modalità di difficoltà: Facile / Normale / Difficile / Adattiva (default).
- Ogni bot ha statistiche persistenti (partite, vittorie, ELO) e compare in classifica insieme ai giocatori veri.

## MODALITÀ DI GIOCO

- **Partita rapida vs bot** (offline, 2–4 giocatori).
- **Online**: stanza privata con codice / link da condividere (invita amici via WhatsApp), matchmaking pubblico; i posti vuoti vengono riempiti dai bot.
- **Partita completa da 8 mani** e **partita veloce da 4 mani**.
- **Tutorial interattivo** guidato sulle 8 aperture e sulla regola del "comprare".

## UI/UX (iPhone + Mac)

- Tavolo in feltro, carte grandi e leggibili, **drag & drop e tap** per selezionare; ordinamento automatico della mano per seme o per valore; evidenziazione delle combinazioni possibili.
- iPhone: orizzontale e verticale, safe area, haptics (dove supportati), suoni ridotti al minimo e disattivabili, nessuno zoom involontario, installabile come PWA a schermo intero.
- Mac: layout più ampio, scorciatoie da tastiera (S = ordina, P = pesca, C = compra, invio = conferma).
- Indicatore chiaro della **apertura richiesta per la mano corrente** e di "aperto / non aperto" per ogni giocatore.
- Animazioni fluide a 60fps, dark/light mode, accessibilità (VoiceOver, contrasto, opzione daltonici con semi a 4 colori).
- Interfaccia in italiano (predisposta per l'inglese con i18n).

## IDEE EXTRA DA INCLUDERE

1. **Tutor / modalità suggerimento**: evidenzia la mossa migliore e spiega perché (disattivabile, disattivata nelle partite classificate).
2. **Replay** di ogni mano (grazie al seed) e condivisione della "giocata più bella".
3. **Statistiche personali**: % aperture riuscite per mano, carte comprate, punti medi, chiusure in mano.
4. **Missioni giornaliere** e **achievements** (es. "Chiudi in mano la mano 8", "Vinci senza comprare").
5. **Stagioni e classifica** con leghe (Bronzo → Diamante); ELO separato per online e offline.
6. **Reazioni rapide/emote** al tavolo (niente chat libera con estranei per sicurezza; chat libera solo tra amici).
7. **Modalità torneo** a eliminazione con 8/16 partecipanti (bot + umani).
8. **Anti-cheat**: server autoritativo, RNG lato server, validazione di ogni mossa.
9. **Salvataggio automatico**: si riprende la partita esattamente dove la si è lasciata.
10. **Editor di regole della casa**: l'utente può creare e salvare le proprie varianti (penalità di acquisto, jolly nelle aperture, ecc.) e giocarle con gli amici.
11. Nessuna pubblicità invasiva e **nessun gioco con soldi veri** (solo punti/fiches virtuali gratuite).

## DEFINIZIONE DI "FATTO"

- [ ] Repo `ramino-pokerato` su GitHub con CI verde.
- [ ] Motore delle regole completo e testato (tutte le 8 aperture, comprare, jolly, punteggio, chiusura in mano).
- [ ] 300 bot generati, con almeno 10 archetipi distinguibili, e simulazione da 10.000 partite superata senza errori.
- [ ] Webapp PWA installabile su iPhone e funzionante su Mac, giocabile offline contro i bot.
- [ ] Multiplayer online fino a 4 giocatori con stanze tramite codice.
- [ ] Deploy di produzione su Netlify + Sentry configurato.
- [ ] `README.md` (setup, architettura, regole), `DECISIONS.md`, `docs/RULES.md` (regolamento completo per i giocatori).
- [ ] Test Playwright su viewport iPhone e Mac passati, con screenshot salvati in `docs/screenshots/`.

Inizia ora. Lavora in autonomia fino al completamento di tutta la checklist.
