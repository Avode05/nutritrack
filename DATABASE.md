# Database

## Su disco (IndexedDB con Dexie)
| Archivio | Contenuto |
|---|---|
| `vault` | sale, numero di iterazioni e chiave dati, cifrata con la password |
| `records` | un record cifrato per riga |
| `photos` | una foto cifrata per riga |

Restano leggibili solo il numero e la dimensione dei record. Gli id su disco sono casuali: quelli veri, che per i prodotti contengono il codice a barre, stanno dentro la parte cifrata.

Dopo lo sblocco i dati si decifrano in memoria e lì si cercano; al blocco la memoria si svuota.

## Tabelle logiche
Definite una sola volta in `src/validation/schemas.ts`, da cui derivano i tipi e i controlli.

| Tabella | Contenuto |
|---|---|
| `profile` | anno di nascita, sesso per la formula, altezza, attività, obiettivo |
| `goals` | obiettivi con `validFrom`, variante weekend e giorni ridotti (5:2) |
| `foods` | alimenti personali, commerciali salvati, generici usati o preferiti |
| `mealItems` | voci di diario e piano: `status` mangiato o pianificato, copia dei nutrienti |
| `mealTemplates` | pasti salvati |
| `recipes` | ingredienti, passaggi, porzioni, tempo, etichette |
| `groceryLists` | periodo, voci, spunte |
| `bodyEntries`, `waterEntries`, `activities`, `fastingSessions`, `notes` | registri |
| `photoInfo` | data e tipo della foto; stesso id dell'immagine in `photos` |
| `settings` | preferenze |

## Regole
1. **Mancante ≠ zero.** Un nutriente ignoto è assente. In una ricetta basta un ingrediente ignoto per rendere ignoto il totale.
2. **Ogni valore ha la sua provenienza**: etichetta, tabella, utente, stimato, tracce, sconosciuta.
3. **I totali dicono la copertura** ("dati per 6 su 9"). Le stime restano fuori, salvo scelta contraria.
4. **Il diario conserva una copia dei valori**: correggere un alimento non riscrive il passato.
5. Date del diario come testo locale `AAAA-MM-GG`; per il digiuno si salva l'istante di inizio.
6. Grammi e millilitri non si convertono né si sommano tra loro.
7. Chi viene eliminato lascia un segnaposto, così la cancellazione passa all'altro dispositivo.

## Backup
- Un file JSON cifrato con una password a scelta. Quello in chiaro richiede una conferma e non contiene foto.
- Il ripristino controlla integrità, versione e ogni record prima di scrivere, poi scrive in una sola transazione.
- **Unisci**: vince la modifica più recente. **Sostituisci**: scarica prima una copia cifrata dei dati attuali.
- Un backup senza foto non cancella le foto presenti.

## Migrazioni
Ogni record contiene la versione dello schema e si aggiorna all'apertura (`src/db/migrations.ts`). Una versione futura viene rifiutata. Un record danneggiato viene segnalato, mai cancellato.
