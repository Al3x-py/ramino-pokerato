# Ramino Pokerato su iOS e Android

Dalla radice del monorepo, con Node 22 o successivo, eseguire `npm ci`, poi `npm run build`. Per sincronizzare il bundle appena compilato con entrambi i progetti, eseguire `cd apps/web && npx cap sync`. In seguito da apps/web si può ricompilare e sincronizzare con `npm run mobile:sync`. Aprire il progetto con `npm run mobile:ios` o `npm run mobile:android`. Il progetto Mac in apps/apple rimane separato.

## Configurazione prima dei test su dispositivo

- Usare il bundle e package ID `it.ramino.pokerato`. Verificare che versione e numero build superino le ultime build caricate.
- In Google Cloud registrare i client web, iOS e Android, includendo i certificati di debug e Play App Signing. Configurare su Render `GOOGLE_CLIENT_IDS` con ID web per primo, seguito dagli altri separati da virgola. Per la build web incorporata configurare `VITE_GOOGLE_IOS_CLIENT_ID` in apps/web/.env.local. In Xcode impostare `GOOGLE_REVERSED_CLIENT_ID` come build setting utente per tutte le configurazioni usando lo schema invertito del client iOS.
- In Apple Developer abilitare Sign in with Apple, Associated Domains e Push Notifications. Su Render impostare `APPLE_CLIENT_IDS` con Services ID web per primo e bundle ID a seguire. Verificare le callback Apple sul dominio autorizzato. Selezionare il Team in Xcode. Configurare APNs lato server con ambiente coerente con la firma, sandbox per sviluppo e produzione per TestFlight.
- Configurare Firebase per Android e generare `android/app/google-services.json` da una variabile protetta della CI prima di Gradle. Il file è ignorato da Git. Le credenziali server FCM e APNs restano nelle variabili di Render. Custodire separatamente la chiave di firma Android.
- Per gli inviti HTTPS pubblicare sul dominio ramino-pokerato.onrender.com i file `/.well-known/apple-app-site-association` e `/.well-known/assetlinks.json` con Team ID, bundle ID e impronta SHA-256 del certificato Play effettivi. Verificare anche `ramino://play?room=ABC123` a freddo e ad app aperta.

## Prima di pubblicare

- Verificare su iPhone e Android orientamento orizzontale, lati invertiti, gesture Home, notch, audio, vibrazione, gioco offline e ripresa alla riconnessione.
- Testare accesso, collegamento ospite, eliminazione dati, diniego notifiche e ricezione APNs/FCM con apertura del bonus e degli inviti.
- Compilare i questionari di classificazione età indicando il contenuto effettivo del gioco, inclusi eventuali elementi di gioco simulato. Preparare schede IT/EN, screenshot reali per dispositivi supportati, assistenza, privacy, URL per eliminazione dati e istruzioni di revisione.
- Verificare App Privacy e Data Safety in base a dati raccolti, identificatori, SDK, finalità, condivisioni e conservazione reali. Confermare modalità ADMIN disattivata, testare su TestFlight e Play Internal Testing prima di inviare in revisione.
