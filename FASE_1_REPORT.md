# Fase 1: report

Data: 22/12/2026

## In breve
Il progetto è realizzabile a costo zero. Si può coprire quasi tutto quello che YAZIO PRO fa con i dati, ma non il catalogo di ricette, la sincronizzazione con gli orologi e una stima affidabile delle porzioni da foto.

Il punto debole non è il codice, sono i dati: gli alimenti freschi in italiano e i micronutrienti.

## Decisioni da approvare
Se approvi senza commenti, valgono le scelte consigliate.

| # | Decisione | Scelta consigliata | Conseguenza |
|---|---|---|---|
| 1 | Come arriva sul telefono | GitHub Pages | **Eccezione ai tuoi requisiti**: serve un account GitHub e un servizio esterno per i file dell'app (i dati no). Il codice è pubblico. Alternativa senza account: HTTPS in casa, più scomodo. Non serve per la Fase 2, e pubblico solo con un tuo sì |
| 2 | PC e telefono | Telefono come archivio principale, PC tramite file | Nessuna sincronizzazione automatica |
| 3 | Alimenti generici | Circa 300 voci Ciqual tradotte e controllate, **da confermare** quando apro il file | Valori da tabella ufficiale francese |
| 4 | Nutrienti stimati da Open Food Facts | Esclusi dai totali, visibili a richiesta | Meno micronutrienti, ma nessun numero spacciato per certo |
| 5 | Backup | Anticipato alla tappa 3.4 | Dati protetti da subito |
| 6 | Modulo foto | Ultimo e opzionale | Si decide dopo una prova su foto tue |
| 7 | Schema del database | 5 accorpamenti rispetto alle tue 17 entità | Nessun dato perso, meno duplicati. Motivi in [DATABASE.md](DATABASE.md) |

## Ipotesi che cambiano il risultato
- Una sola persona usa l'app, e ha almeno 19 anni (limite della formula scelta).
- Accetti di fare un backup manuale.
- **Manca un dato: il tuo telefono è Android o iPhone?** Non blocca la Fase 2. Su iPhone l'app va installata nella schermata Home prima di inserire dati.

## Cosa farebbe un esperto che non hai chiesto
Un tecnologo dei dati nutrizionali partirebbe dalle tabelle di composizione originali e dal tuo diario di una settimana, non dalle schermate di YAZIO. Poi:
- terrebbe la provenienza di ogni singolo valore e mostrerebbe quanto è completo ogni totale;
- sceglierebbe i primi 300 alimenti da ciò che mangi davvero.

**Materiale utile da te:** un elenco di quello che mangi in una settimana normale.

## Cosa manca nella richiesta (4D)
- **Delegation:** non è detto chi controlla traduzioni e valori degli alimenti. Propongo: io preparo, tu controlli un campione.
- **Description:** mancano telefono, abitudini alimentari e le 3 funzioni che useresti ogni giorno.
- **Discernment:** non c'è un criterio per dire "è giusto". Proposto in [TEST_REPORT.md](TEST_REPORT.md).
- **Diligence:** non è detto dove conservare i backup, che contengono dati sulla salute e non sono cifrati.

## Report di fase
1. **Sviluppato:** analisi, architettura, database, roadmap e criteri di test. Nessun codice.
2. **File creati:** README, ARCHITECTURE, DATABASE, API_SOURCES, ROADMAP, TEST_REPORT, CHANGELOG e questo report.
3. **File modificati:** nessuno.
4. **Dipendenze installate:** nessuna, solo una simulazione.
5. **Test eseguiti:** 6 prove di fattibilità. I test dell'app non sono eseguiti, perché l'app non esiste.
6. **Risultati:** 5 riuscite. La ricerca v2 di Open Food Facts ha dato errore 503 ed è stata sostituita.
7. **Problemi:**
   - pagina di aiuto YAZIO PRO bloccata da una verifica anti-bot: uso le pagine degli store e il confronto ufficiale;
   - termini d'uso di Open Food Facts non leggibili (403);
   - npm sul PC usa una cache su `D:`, disco ora non disponibile. In Fase 2 userò una cache temporanea, senza cambiare la tua configurazione.
8. **Limitazioni:** tabella in [ARCHITECTURE.md](ARCHITECTURE.md#limiti). Restano senza fonte verificata gli obiettivi predefiniti di fibre, acqua e proteine, il deficit calorico e i consumi delle attività.
9. **Prossimi passaggi:** con la tua approvazione, Fase 2. Il download della tabella Ciqual avverrà nella tappa 3.2.
