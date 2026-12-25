# Fase 0: sjekkliste

## Svein
- [x] Velge konto: privat Google-konto, som i Task Manager (erstatter jobbkontoen)
- [ ] Avklare med Basis at egne anbudsnotater kan ligge på en privat konto
- [ ] Finne 3–5 anbud som passer for Basis, og et par som ikke gjør det
      (ikke legg listen i repoet)
- [x] Velge: offentlig repo med gratis GitHub Pages

- [x] Hente Doffin-nøkkel (produktet «Public») på
      https://dof-notices-prod-api.developer.azure-api.net/
      (nøkkelen skal aldri inn i repoet eller i chatten)

## Claude
- [x] TED: søk etter norske IT-anbud, og se at feltene vi trenger finnes
      (testet 25.12.2026, se under)
- [x] Doffin: finne ut hvordan vi får tilgang (API-et krever nøkkel)
- [x] Doffin: teste søk med nøkkel (testet 25.12.2026, se under)
- [x] Finne en sikker måte å kjenne igjen samme anbud i Doffin og TED

## Sammen
- [ ] Test-script i Apps Script: hente ett anbud, skrive til et ark, sende én e-post
- [x] Google-innlogging med den private kontoen (gjøres i fase 3)

## Funn

**TED:** `POST https://api.ted.europa.eu/v3/notices/search`, uten nøkkel. Siste 30 dager,
CPV 72000000 (IT-tjenester): 111 utlysninger fra norske oppdragsgivere, 2778 fra alle land.
I et utvalg på 100 norske:

- Tittel, oppdragsgiver, dato og prosedyre-ID finnes på alle.
- Verdi for hele anskaffelsen finnes på 70. Appen må tåle at verdi mangler.
- Fristen ligger i ulike felt: tilbudsfrist på 62, frist for å be om å delta på 36.
  Begge må leses.
- Søk må avgrenses med `form-type=competition`, ellers kommer også tildelte kontrakter med.

**Doffin:** `GET https://api.doffin.no/public/v2/search`, med nøkkel i headeren
`Ocp-Apim-Subscription-Key`. Siste 30 dager, CPV 72000000: 92 aktive konkurranser.

- Alle 92 hadde frist, 64 hadde verdi.
- Disse filtrene virker: `searchString`, `cpvCode`, `type=COMPETITION`, `status=ACTIVE`,
  `issueDateFrom`. Ukjente parametere ignoreres uten feilmelding, så skrivefeil må testes for.
- Alle treff på `cpvCode=72000000` hadde nøyaktig den koden. Regn med at underkoder
  (for eksempel 72222300) må søkes opp hver for seg.
- Et søk gir tilgang til maks 1000 treff.
- `download/{id}` gir hele kunngjøringen som XML. Den stoppet med 429 etter omtrent
  10 nedlastinger i minuttet. Følg `Retry-After`, og last bare ned nye anbud.

**Oppdatert i fase 5:** Doffin-søket tar også med overordnede CPV-koder. Flere sider på 100 treff kan gi
duplikater og hull, men én side på 1000 er komplett. TED må sorteres på `publication-number`, for
sortering på dato hopper over noen treff mellom sidene.

**Duplikater:** `ContractFolderID` i XML-en fra Doffin er den samme som
`procedure-identifier` i TED. I et utvalg på 15 hadde alle ID, og 14 ble funnet i TED.
Det siste ble ikke funnet i TED. Bruk ID-en som nøkkel når anbud slås sammen.
