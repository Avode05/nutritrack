# Report Fase 2 – 23/12/2026

## Sviluppato
| Sezione | Contenuto |
|---|---|
| Accesso | password, blocco automatico, cambio password, ripristino da backup |
| Oggi | arco delle calorie diviso per pasto, macronutrienti, acqua, digiuno, attività, peso, analisi; riquadri riordinabili |
| Diario | pasti personalizzabili, modifica, duplica, copia tra giorni, pasti salvati, analisi del pasto, note e umore |
| Alimenti | 467 generici, prodotti online, codice a barre, alimenti personali, preferiti, unità come "fetta" |
| Ricette | 8 originali, creazione, filtri, foto, passo passo |
| Pianificazione | settimana, previsioni, duplicazione, lista della spesa |
| Digiuno | 5 programmi, ore a scelta, 5:2, calendario, storico, statistiche |
| Progressi | nutrienti, confronti, corpo e foto, acqua, attività, esportazione CSV e JSON |
| Profilo | obiettivi con formule e fonti, preferenze, avvisi, backup |
| Assistente | risposte a regole sui dati locali |

## File e dipendenze
- Creati: `src/`, `tests/`, `tools/`, `public/`, `.github/workflows/pages.yml`, configurazioni, questo report.
- Aggiornati: README, ARCHITECTURE, DATABASE, API_SOURCES, ROADMAP, TEST_REPORT, CHANGELOG. Copie della Fase 1 in `.backup/fase1/`.
- Dipendenze: elenco in [ARCHITECTURE.md](ARCHITECTURE.md). Aggiunta rispetto al progetto: `onnxruntime-web`, per il modulo foto.

## Test
30 test dei moduli e 37 nel browser superati. Elenco completo, tempi e **cose non verificate** in [TEST_REPORT.md](TEST_REPORT.md).

## Problemi trovati e risolti
- Un ripristino da backup senza foto avrebbe cancellato le foto presenti.
- L'unione di due dispositivi avrebbe creato due profili.
- Un solo record danneggiato avrebbe impedito l'accesso a tutto.
- Gli id su disco rivelavano i codici a barre dei prodotti usati.
- Aggiungere un'unità dal diario sovrascriveva l'alimento salvato con una copia parziale.
- Alla scansione, un prodotto corretto a mano poteva perdere contro l'originale.
- L'assistente rispondeva sull'acqua a chi chiedeva dei carboidrati (segnalato dall'utente).
- La frittata con Grana Padano era etichettata "vegetariana": il Grana usa caglio animale.

## Limiti
- Nessuna sincronizzazione automatica: si uniscono i backup a mano.
- Avvisi solo ad app aperta e sbloccata; per il resto c'è il promemoria nel calendario.
- Valori Ciqual francesi, nomi tradotti da me; 11 traduzioni incerte segnalate nell'app.
- Vitamine e minerali spesso mancanti nei prodotti confezionati: l'app lo mostra.
- Il riconoscimento foto conosce 101 piatti, in gran parte non italiani, e non stima le quantità.
- Il modulo foto richiede la rete anche dopo aver scaricato il modello.
- "Cucina passo passo" tiene acceso lo schermo, ma il blocco automatico scatta comunque dopo 5 minuti senza tocchi.
- Alcuni valori di partenza (−15%, +10%, 1,2 g/kg, quarto di calorie nel 5:2) sono scelte mie, senza fonte.

## Prossimi passi
Fase 3, in [ROADMAP.md](ROADMAP.md). Il primo passo è la pubblicazione su GitHub Pages, che richiede la tua autorizzazione.
