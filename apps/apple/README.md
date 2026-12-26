# Ramino Pokerato per iPhone e Mac

La finestra principale SwiftUI carica il tavolo completo tramite WebKit. Il pacchetto contiene i file della PWA, caricati dal bundle locale. Il gioco locale e il coach funzionano senza servizi esterni. Le stanze online richiedono un server WebSocket raggiungibile. Le partite restano separate fra sito e applicazione.

Su macOS il menu Finestra permette anche di aprire il tavolo classico SwiftUI. Questo conserva il salvataggio del prototipo in Application Support/RaminoPokerato/partita.json.

## Compilazione

Dalla radice del repository con Node 22 o successivo eseguire npm ci, npm run apple:prepare e npm run apple:test. Il comando di preparazione rigenera apps/apple/Game e engine.js. Ripeterlo dopo modifiche alla PWA o al motore.

Aprire apps/apple/Ramino.xcodeproj in Xcode. Selezionare Mac o iPhone. Per un dispositivo fisico scegliere il team di firma ed eventualmente un identificatore disponibile. Il progetto usa it.ramino.pokerato come valore provvisorio. Target iOS 16 in orizzontale e macOS 13. Prima della distribuzione servono prove su dispositivo, icone di distribuzione e firma Apple.

## Verifiche

npm run e2e prova la configurazione della partita e lo scarto tramite selezione e trascinamento su tre formati in Chromium. npm run apple:test simula due partite del tavolo classico. I test non sostituiscono le prove su dispositivo.
