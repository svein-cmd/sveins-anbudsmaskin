# Fase 5: ekte anbud fra Doffin og TED

Apps Script henter anbud hver morgen mellom 6 og 7, også når appen er lukket. Du kan også trykke **Hent nå**.

## Oppsett (gjøres én gang)

1. Åpne prosjektet på <https://script.google.com> med den private kontoen.
2. Åpne [apps-script/Code.gs](../apps-script/Code.gs), kopier alt, lim det inn over den gamle koden, og lagre med Ctrl+S.
3. Tannhjulet, **Prosjektinnstillinger**: legg til skriptegenskapen `DOFFIN_API_KEY` med Doffin-nøkkelen.
4. Samme sted: kryss av for å vise manifestfilen `appsscript.json` i redigeringsprogrammet. Gå tilbake
   til koden, åpne `appsscript.json`, og bytt ut alt med innholdet i
   [apps-script/appsscript.json](../apps-script/appsscript.json). Lagre. Filen sier hvilken tilgang
   skriptet trenger. Uten den kan Google be om for lite.
5. Åpne `Code.gs` igjen, velg funksjonen **authorize** i menyen øverst, og trykk **Kjør** (Run). Gi tilgang,
   og kryss av alle boksene.
   I loggen under skal det stå «på plass» ved begge nøklene.
6. **Distribuer** (Deploy), **Administrer distribusjoner** (Manage deployments), blyanten, versjon
   **Ny versjon** (New version), **Distribuer**. Adressen er den samme som før.
7. Trykk **Hent nå** på tavlen i appen. Da slås også den daglige hentingen på.

Google spør om tilgang til regneark, til å kontakte andre nettsteder og til å kjøre etter en tidsplan.
Tilgangen til regneark gjelder alle regnearkene på kontoen, for Apps Script har ikke noe smalere valg her.
Koden åpner bare arket til Anbudsmaskin.

## Slik virker det

- **Doffin:** alle aktive norske konkurranser fra de siste 60 dagene hentes, og koden plukker ut dem som passer.
- **TED:** gir lenke for de norske, og anbud fra de andre landene du har valgt.
- **Sammenslåing:** norske anbud kjennes igjen på organisasjonsnummer, CPV-koder og fristdato. Er det
  tvil, vises anbudet uten TED-lenke heller enn med feil lenke.
- **Dine kort:** anbud du har flyttet, notert på eller fjernet, røres aldri. Urørte anbud i «Nye»
  forsvinner når fristen er ute eller konkurransen er lukket.
- **Tempo:** TED avviser oss når vi spør for ofte. Koden spør derfor ett søk om gangen, og venter og prøver
  igjen i opptil tre minutter. Svarer en kilde fortsatt ikke, prøver skriptet hver time, opptil fire ganger.
  TED ser ut til å gi alle som bruker Google Apps Script en felles kvote, så dette kan skje av og til.
- **Feil:** svarer ikke en kilde, står det øverst på tavlen, og anbudene derfra beholdes til neste gang.

## Poeng (0 til 100)

| Treff | Poeng |
| --- | --- |
| Nøkkelord i tittelen | 45 for det første, 15 for det neste |
| Nøkkelord i beskrivelsen | 12 for hvert, høyst 30 |
| Presis CPV-kode | 30, og 4 for hver ekstra, høyst 40 |
| Bare en bred CPV-kode, som 72000000 | 20 |
| IT er bare en liten del av anskaffelsen | trekk på 15 |

Anbud under 25 poeng og anbud med et ord som utelukkes, vises ikke.
Reglene ligger i `createScorer` i `Code.gs`.
