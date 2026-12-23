# Fonti dati, licenze e formule

Tutte le fonti sono state lette o provate il 22/12/2026, salvo indicazione diversa.

## Open Food Facts: prodotti confezionati
| | |
|---|---|
| Licenza | Database [ODbL](https://opendatacommons.org/licenses/odbl/1.0/), contenuti DbCL, immagini CC BY-SA ([documentazione](https://openfoodfacts.github.io/openfoodfacts-server/api/)) |
| Costo e chiave | Gratis, nessuna chiave per leggere |
| Limiti | 15 letture prodotto e 10 ricerche al minuto per IP; la ricerca mentre si scrive è vietata |
| Dal browser | Provato: entrambi gli indirizzi accettano richieste da un'altra origine HTTPS |
| Affidabilità | Dati di volontari, senza garanzia di correttezza: l'app non li chiamerà "verificati" |

**Come lo usiamo**
1. Codice a barre: `GET world.openfoodfacts.org/api/v3.6/product/{codice}.json`. La v2 è dichiarata deprecata.
2. Testo o marca: `GET search.openfoodfacts.org/search?q=…`, solo quando premi "Cerca". La ricerca v2 ha risposto 503 nella nostra prova.
3. Scelto il prodotto, si rilegge dalla v3.6 per avere la provenienza dei valori, poi si salva in locale.

**Attenzione ai valori stimati.** Per gli spaghetti Barilla (8076800195057) i carboidrati hanno `source: "manufacturer"`, mentre calcio e rame hanno `source: "estimate"`. L'app li tiene distinti e di default esclude le stime dai totali.

**Non letti:** i termini d'uso (`/terms-of-use`, errore 403 in due tentativi). Mi sono basato sulla documentazione API e sulla pagina ufficiale della licenza. L'attribuzione compare nella ricerca, nella scheda prodotto e in Profilo → Fonti.

## Alimenti generici (mela, riso, pollo)

| Fonte | Licenza | Decisione |
|---|---|---|
| [Ciqual 2025, Anses](https://zenodo.org/records/17550133) (19/11/2025) | CC BY 4.0 | **Usata**: 467 alimenti scelti tra 3484. Nome originale sempre visibile, 11 traduzioni segnalate come incerte. "Tracce" vale 0 ed è indicato; "-" è ignoto |
| [CoFID 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) (19/03/2021), Public Health England | Open Government Licence v3.0 | **Usata**: 23 alimenti e 181 valori mancanti in Ciqual |
| [USDA FoodData Central, SR Legacy](https://fdc.nal.usda.gov/download-datasets) (04/2018) | [CC0](https://fdc.nal.usda.gov/api-guide) | **Usata**: 181 alimenti e 113 valori mancanti in Ciqual |
| [Banca dati svizzera 7.1](https://naehrwertdaten.ch/it/downloads/) | Gratuita citando la fonte | Non usata: una nota legale, segnalata da una ricerca esterna e non riletta, chiederebbe un permesso scritto |
| [CREA 2019](https://www.alimentinutrizione.it/sezioni/tabelle-nutrizionali) | Consultazione libera, con richiesta di rispettare la proprietà intellettuale | **Non inclusa**: nessuna licenza aperta trovata. Puoi consultarla e inserire valori a mano |

La traduzione dei nomi è mia: non è stata rivista da un nutrizionista. Sette alimenti non hanno le calorie nella tabella (porro cotto, pomodori secchi, pomodori secchi sott'olio, tartufo nero, ricotta vaccina, feta, capperi) e restano senza.

### Come sono unite (23/12/2026)
`tools/generici.py` crea `src/data/generici.json`: 671 alimenti. Precedenza: Ciqual, poi CoFID, poi USDA, un nutriente alla volta. Ogni valore conserva la sua tabella.

- **Equivalenti scelti a mano** (`tools/equivalenti.txt`) e accettati solo se calorie, proteine e grassi sono vicini. 31 coppie sono state scartate.
- **Massimi di Ciqual**: se dichiara "< N", un valore più alto preso altrove viene rifiutato.
- **Prodotti arricchiti**: da farine, pane e latte inglesi o americani non si prendono vitamine A, D, B1, B2, B3, B9, ferro e calcio, spesso aggiunti.
- **Carboidrati USDA**: "per differenza" meno le fibre, solo se ci sono entrambi.
- **Carboidrati CoFID**: espressi come monosaccaridi, riportati al peso reale (amido ÷ 1,10; disaccaridi ÷ 1,05). Se gli zuccheri non sono distinti, l'errore massimo è 0,25 g per 100 g. Dove il conto non torna, l'alimento è escluso.
- **Vitamina A**: Ciqual 2025 divide il beta-carotene per 12 (541 righe su 618 con almeno 50 µg), come USDA. CoFID è ricalcolato allo stesso modo.
- **Vitamina E**: Ciqual e USDA riportano l'alfa-tocoferolo; CoFID gli equivalenti, che possono essere un po' più alti.

## Formule

| Calcolo | Formula | Fonte |
|---|---|---|
| Metabolismo a riposo | Uomini: 10×kg + 6,25×cm − 5×età + 5. Donne: stessa formula, − 161 | [Mifflin et al., 1990](https://pubmed.ncbi.nlm.nih.gov/2305711/), 498 persone sane di 19–78 anni, R² 0,71 |
| Fabbisogno | Metabolismo × livello di attività: 1,40–1,69 sedentario/leggero; 1,70–1,99 attivo; 2,00–2,40 molto attivo | [FAO/OMS/UNU](https://www.fao.org/4/y5686e/y5686e07.htm) |
| Energia dai nutrienti | Carboidrati e proteine 4 kcal/g, grassi 9 kcal/g, polioli 2,4, alcol 7, fibre 2, acidi organici 3 kcal/g. Le kcal in etichetta hanno la precedenza | Reg. UE 1169/2011, all. XIV |
| Riferimenti vitamine e minerali | A 800 µg, D 5 µg, E 12 mg, K 75 µg, C 80 mg, B1 1,1 mg, B2 1,4 mg, niacina 16 mg, B6 1,4 mg, folico 200 µg, B12 2,5 µg, calcio 800 mg, ferro 14 mg, magnesio 375 mg, potassio 2000 mg, zinco 10 mg | [Reg. UE 1169/2011, all. XIII](https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101), testo consolidato 01/01/2018 |
| Riferimenti generali adulti | 2000 kcal, grassi 70 g, saturi 20 g, carboidrati 260 g, zuccheri 90 g, proteine 50 g, sale 6 g. Per il sodio l'allegato indica solo il sale | Stesso allegato, parte B |
| Proteine | 0,83 g/kg al giorno | [EFSA 2012](https://www.efsa.europa.eu/en/press/news/120209) |
| Proteine per aumentare la massa | 1,6 g/kg | meta-analisi [PMID 28698222](https://pubmed.ncbi.nlm.nih.gov/28698222/) |
| Fibre 25 g, acqua 2,0 L donne e 2,5 L uomini, grassi 20–35%, carboidrati 45–60% | | [EFSA 2010](https://www.efsa.europa.eu/en/press/news/nda100326) |
| Consumo delle attività | (MET − 1) × kg × ore | [Compendium 2024](https://pacompendium.com/), codici 17190, 12020, 01014, 02054. Condizioni di riuso non verificate |
| "Ricco di fibre" | almeno 6 g per 100 g | Reg. CE 1924/2006 |

I riferimenti UE nascono per le etichette, non per la singola persona.

**Scelte mie, senza fonte:** −15% di calorie per dimagrire, +10% per la massa, 1,2 g/kg di proteine per dimagrire, un quarto delle calorie nei giorni 5:2. L'app lo dichiara e sono tutte modificabili.

**Protezioni:** la formula non si applica sotto i 19 anni; avviso se l'obiettivo calorico è sotto il metabolismo stimato o se il peso obiettivo risulta sottopeso.

## YAZIO: analisi funzionale
Fonti: [sito](https://www.yazio.com/it), [confronto ufficiale](https://www.yazio.com/it/yazio-vs-myfitnesspal), [Google Play](https://play.google.com/store/apps/details?id=com.yazio.android&hl=it), [App Store](https://apps.apple.com/it/app/id946099227). La pagina di aiuto su PRO era bloccata da una verifica anti-bot che non ho aggirato: **l'elenco PRO può essere incompleto**.

| Funzione PRO trovata | In NutriTrack |
|---|---|
| Registrazione da foto con IA | Parziale, opzionale |
| 20 piani di digiuno, anche settimanali | Parziale: i 7 richiesti. I giorni settimanali sono configurabili, quindi anche 6:1 |
| Oltre 3000 ricette, modalità passo passo | Ricette tue e passo passo; non il catalogo |
| Lista della spesa | Sì |
| Analisi di nutrienti, vitamine e minerali | Sì, dove i dati esistono |
| Piani alimentari specifici | Pianificatore manuale, nessuna dieta preconfezionata |
| Garmin, Health Connect, Polar ecc. | No |
| Note, umore e sintomi | Sì. Nel tuo brief c'erano solo le note |

## Modello per le foto
[swin-finetuned-food101-ONNX](https://huggingface.co/onnx-community/swin-finetuned-food101-ONNX), Apache-2.0: 53–93 MB nelle versioni ridotte. L'app usa la versione da 60 MB. Le foto restano sul dispositivo; il modello si scarica solo su tua richiesta. **Non l'ho scaricato: il riconoscimento vero non è provato.** Accuratezza su piatti italiani: non verificata.
