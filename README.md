# NutriTrack

Diario alimentare personale: pasti, ricette, piano settimanale, digiuno, peso, acqua e attività. Gratuito, in italiano, senza account. I dati sono cifrati e restano sul dispositivo.

**App: https://avode05.github.io/nutritrack/** – Fase 3 in corso: resta la prova sul telefono reale.

## Installazione
- **Android (Chrome):** apri l'indirizzo, menu ⋮ → *Aggiungi a schermata Home* → *Installa*.
- **Windows (Chrome o Edge):** icona di installazione nella barra dell'indirizzo.

Ogni dispositivo ha il suo archivio: per unirli usa il backup in Profilo → Sicurezza.

## Avvio dal codice
Serve Node 24 o successivo.

```
npm install
npm run build
npm run preview
```
Poi apri l'indirizzo mostrato. `npm run dev` serve solo per modificare il codice.

L'archivio è legato all'indirizzo: i dati inseriti in locale non compaiono nella versione pubblicata, si portano con un backup.

## La password
Nessuno può recuperarla. Se la dimentichi e non hai un backup di cui conosci la password, i dati sono persi. Fai backup regolari e tienine una copia fuori dal dispositivo.

## Comandi
| Comando | Cosa fa |
|---|---|
| `npm test` | test di calcoli, cifratura, archivio, backup, Open Food Facts |
| `npm run build` poi `npm run test:e2e` | test nel browser, su desktop e telefono simulato |
| `npm run lint` | controllo del codice |
| `python tools/generici.py <Ciqual.xlsx> <CoFID.xlsx> <SR_Legacy.zip>` | rigenera gli alimenti generici |

## Pubblicazione
In *Actions* avvia a mano "Pubblica su GitHub Pages". Non parte mai da sola. `.gitignore` esclude backup ed esportazioni.

## Documenti
[Report Fase 2](FASE_2_REPORT.md) · [Architettura](ARCHITECTURE.md) · [Database](DATABASE.md) · [Fonti](API_SOURCES.md) · [Roadmap](ROADMAP.md) · [Test](TEST_REPORT.md) · [Changelog](CHANGELOG.md) · [Report Fase 1](FASE_1_REPORT.md)

Le stime dell'app non sono prescrizioni mediche. NutriTrack non è collegata a YAZIO.
