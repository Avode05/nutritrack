# Architettura

Versioni, licenze e date lette dal registro npm il 22/12/2026.

## Sistema rilevato
Windows 11, Node 26.12.1, npm 11.20.0, Git 2.56.0. Questa versione di Node rientra negli intervalli dichiarati dalle librerie scelte.

## Principio
Un'app statica (HTML, JS, CSS) che gira tutta nel browser. Nessun backend. Escono dal dispositivo solo le ricerche e i codici a barre inviati a Open Food Facts e, se attivi il modulo foto, il download del modello da Hugging Face.

## Moduli
```
src/
  domain/     calcoli puri: nutrienti, energia, pasti, digiuno, statistiche, assistente
  security/   derivazione della chiave e cifratura
  db/         archivio cifrato, migrazioni, backup
  services/   Open Food Facts, catalogo degli alimenti generici, scanner, foto, notifiche, file
  validation/ schemi Zod: tipi, dati salvati, backup
  features/   una schermata per file
  ui/         componenti riutilizzabili e grafico
  state.tsx   collegamento tra archivio e schermate, formati, navigazione
tests/        test dei moduli; tests/e2e: test nel browser
tools/        generazione degli alimenti generici (Ciqual, CoFID, USDA)
```
`domain` non dipende da React né dall'archivio, quindi si prova senza browser.

## Librerie

| Uso | Scelta | Licenza | Note |
|---|---|---|---|
| Interfaccia | react 19.3.1 | MIT | |
| Linguaggio | typescript 7.1.2 | Apache-2.0 | fuori dall'intervallo di typescript-eslint (`<6.1.0`): per il lint uso oxlint |
| Lint | oxlint 1.99.0 | MIT | |
| Build | vite 8.4.5, @vitejs/plugin-react 6.4.0 | MIT | |
| Stile | tailwindcss 4.3.5 | MIT | |
| Database | dexie 4.4.7 | Apache-2.0 | |
| Grafici | recharts 3.11.3 | MIT | caricati solo nelle pagine che li usano |
| Icone | lucide-react 1.96.0 | ISC | |
| Scanner | barcode-detector 3.2.6 (zxing-wasm 3.1.9) | MIT | vedi sotto |
| PWA | vite-plugin-pwa 2.0.0 | MIT | |
| Validazione | zod 4.6.7 | MIT | |
| Test | vitest 5.1.2, Testing Library 16.3.3, Playwright 1.66.1, fake-indexeddb 6.2.9 | MIT / Apache-2.0 | |
| Foto (opzionale) | onnxruntime-web | MIT | al posto di transformers.js: basta per un solo modello. Si carica solo aprendo "Da foto" |

**Scanner.** `@zxing/library` dichiara di essere in sola manutenzione (README del pacchetto, 22/12/2026). `barcode-detector` usa ZXing-C++ compilato in WebAssembly ed è aggiornato (11/12/2026). Di default scarica il modulo da una CDN: noi lo includiamo nell'app (circa 0,96 MB), altrimenti offline non funzionerebbe.

**Librerie escluse.** Zustand/Redux: i dati decifrati vivono in un solo oggetto in memoria, collegato a React con `useSyncExternalStore`. React Router: per 8 sezioni basta la navigazione via `#`, che funziona anche su hosting statico.

## Vincolo principale: serve HTTPS
Fotocamera, notifiche e installazione richiedono un contesto sicuro ([MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), letto il 22/12/2026). `localhost` va bene sul PC, ma dal telefono un indirizzo tipo `http://192.168…` non basta.

**Scelta approvata: GitHub Pages**, gratuito con repository pubblico ([GitHub Docs](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), letto il 22/12/2026). È pubblico solo il codice; i dati restano nel dispositivo. Il flusso si avvia solo a mano.

Tutti i progetti sotto lo stesso `utente.github.io` condividono la stessa origine, quindi anche l'archivio del browser ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), letto il 22/12/2026). Meglio non pubblicarci altre app di terzi.

I dati sono legati all'indirizzo dell'app: se l'indirizzo cambia, si riparte da un backup. Quindi **niente dati reali prima di avere l'indirizzo definitivo**.

## Limiti

| Funzione | Cosa si può fare | Alternativa gratuita |
|---|---|---|
| Sincronizzazione PC ↔ telefono | Non automatica: sono due archivi separati | Esporta e importa un file, con unione dei dati |
| Notifiche ad app chiusa | Non garantite: servirebbe un server push. Le notifiche programmate risultano ancora sperimentali ([Chrome Status](https://chromestatus.com/feature/5133150283890688), scheda aggiornata il 13/09/2022, letta il 22/12/2026) | Notifica ad app aperta, più promemoria `.ics` per il calendario |
| Timer del digiuno | Sempre corretto: si salva l'ora di inizio, non un contatore | – |
| Garmin, Health Connect, Polar ecc. | Non realizzabile in questa app web senza backend o app nativa | Inserimento manuale |
| Oltre 3000 ricette YAZIO | Contenuto proprietario | Ricette tue, più una piccola raccolta originale |
| Riconoscimento foto | Il modello valutato conosce 101 piatti, pesa 53–93 MB nelle versioni ridotte e non stima i grammi | Modulo opzionale, con conferma manuale |
| Assistente | Regole e ricerca sui tuoi dati, non una chat libera | Risposte che mostrano i dati usati |
| Database italiano generico | Nessuna fonte aperta italiana verificata | Ciqual con nomi tradotti e controllati |

## Perdita dei dati
- Safari cancella i dati dei siti dopo 7 giorni senza interazione, ma le app nella schermata Home sono esenti e hanno un archivio separato ([WebKit](https://webkit.org/tracking-prevention/), letto il 22/12/2026). Su iPhone l'app chiede quindi di installarsi **prima** della configurazione.
- L'app chiede al browser l'archiviazione persistente (`navigator.storage.persist()`), che può essere negata.
- Un avviso ricorda il backup. Disinstallare l'app o svuotare i dati del browser cancella tutto: il backup è l'unica vera protezione.

## Sicurezza
| Rischio | Protezione |
|---|---|
| Qualcuno copia i file del browser | Ogni record è cifrato con AES-256-GCM, IV nuovo a ogni scrittura, e legato al proprio id |
| Tentativi sulla password | PBKDF2-SHA-256, 600.000 iterazioni ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), letto il 22/12/2026), sale casuale, minimo 8 caratteri (scelta dell'utente). Il numero di iterazioni è salvato, quindi si può alzare |
| Dispositivo lasciato aperto | Blocco dopo 5 minuti di inattività (modificabile) e pulsante Blocca |
| Dati inviati all'esterno | Content Security Policy: connessioni solo verso l'app, Open Food Facts e Hugging Face (modulo foto) |
| Ricerche leggibili nella cache | Le risposte di Open Food Facts non finiscono in cache |
| File o risposte alterate | Tutto passa da Zod prima di essere salvato |
| Formule nei CSV | Celle neutralizzate |

La password protegge una chiave casuale che cifra i dati: cambiarla riscrive un solo record.

**Non protegge da:** un dispositivo infetto, estensioni malevole, chi lo usa mentre è sbloccato, chi modifica il codice pubblicato. I file CSV e JSON esportati sono in chiaro, e l'app lo dice.
