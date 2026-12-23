# Report dei test – Fase 2 (23/12/2026)

Eseguiti sul PC Windows, sulla build di produzione. "Telefono" è un Pixel 7 **simulato** in Chromium: non sostituisce la prova sul telefono vero.

## Esito
| Prova | Esito |
|---|---|
| Tipi (`tsc`) e lint (`oxlint`) | ✅ nessun errore |
| Test dei moduli (`npm test`) | ✅ 31 su 31 |
| Test nel browser (`npm run test:e2e`) | ✅ 37 superati, 1 saltato di proposito (fotocamera simulata solo su desktop) |
| Build in sottocartella, come su GitHub Pages | ✅ si apre, si installa il service worker, riparte offline |

## Cosa coprono
| Area | Verificato |
|---|---|
| Accesso | creazione, password errata, cambio password, blocco dopo 5 minuti, eliminazione dell'archivio |
| Cifratura | su disco non compaiono testi, date, nomi delle tabelle, codici a barre né password; un record spostato non si apre |
| Archivio | modifica non valida non scrive nulla; 30 scritture insieme senza perdite; record danneggiato segnalato e conservato; migrazioni in ordine |
| Backup | andata e ritorno con foto; file corrotto, alterato, estraneo o futuro rifiutato; unione con cancellazioni; sostituzione con copia di sicurezza |
| Calcoli | mancante ≠ zero, stime escluse, ricette, Mifflin-St Jeor, obiettivi nel tempo, weekend, 5:2, cambio d'ora |
| Open Food Facts | risposte simulate (404, 429, dati incompleti, offline) e, una volta, lettura e ricerca **vere** |
| Scanner | codice letto da immagine e da fotocamera simulata; permesso negato |
| Digiuno | conteggio giusto dopo la chiusura della pagina; giorno 5:2 con obiettivo ridotto |
| Diario e piano | aggiunta, modifica, annulla, copia giornata, pasto salvato, valori fissati quando l'alimento è mangiato, lista della spesa |
| Corpo, attività, esportazione | peso, corsa con stima, foto aggiunta ed eliminata, contenuto di CSV e JSON |
| Due dispositivi | unione di un backup dall'interfaccia, su due archivi separati |
| Offline | riapertura, sblocco e scrittura senza rete |
| Schermate | 17 viste per due formati: nessun errore, nessuno scorrimento orizzontale, nessuna violazione della CSP |
| Modulo foto | il motore funziona con un modello minimo di prova |

**Due anni di dati (circa 15.400 record).** Sblocco 1,4–2 s sul PC e 2,6–8,1 s con processore rallentato di 4 volte. Statistiche su due anni: circa 0,5 s e 1–1,9 s.

## Versione pubblicata (23/12/2026)
Pubblicazione da GitHub Actions riuscita. Su https://avode05.github.io/nutritrack/, PC e telefono simulato: creazione del diario, 671 alimenti, lettura da Open Food Facts, riapertura e sblocco senza rete, nessun errore. L'app contatta solo il proprio indirizzo e Open Food Facts.

## NON verificato
| Cosa | Perché |
|---|---|
| Telefono Android reale: installazione, fotocamera, tastiera, notifiche, tempi | ora possibile, da fare sul tuo telefono |
| Riconoscimento delle foto con il modello vero | richiede un download di 60 MB non ancora autorizzato |
| Notifiche e file `.ics` nel calendario | la logica c'è, l'arrivo non è provato |
| Aggiornamento da una versione all'altra | previsto in Fase 3 |
| Schermate viste ma non usate dai test | filtri delle ricette, spostamento di pasti e riquadri, unità kJ/libbre/pollici, misure personalizzate, note del giorno, confronti a date libere |
| Firefox, Safari, lettori di schermo | non provati |

## Vulnerabilità note (`npm audit`, 23/12/2026)
4 moderate, tutte nella stessa catena (`minimatch`, usato da `workbox-build`). Servono solo a costruire l'app e non finiscono nel codice pubblicato. La correzione automatica installerebbe una versione più vecchia e incompatibile: non applicata.

## Prova esterna, da fare in Fase 3
Questi test li ha scritti chi ha scritto il codice. Per una conferma indipendente servono:
1. 10 etichette reali confrontate con i valori mostrati.
2. Una ricetta calcolata a parte in un foglio di calcolo.
3. Un backup creato sul telefono e aperto sul PC.
