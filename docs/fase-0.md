# Fase 0: sjekkliste

## Svein
- [ ] IT i Basis tillater Google Cloud-prosjekt med OAuth på basis.no-kontoen
- [ ] IT i Basis tillater Google Apps Script (daglig kjøring, Sheets, e-post, eksterne kall)
- [ ] IT i Basis tillater Claude API til analyse av egne, åpne nettsider
- [ ] Finne 3–5 anbud som passer for Basis, og et par som ikke gjør det
      (ikke legg listen i repoet)
- [ ] Velge: offentlig repo med gratis GitHub Pages, eller betalt GitHub og privat repo

- [ ] Hente Doffin-nøkkel (produktet «Public») på
      https://dof-notices-prod-api.developer.azure-api.net/
      (nøkkelen skal aldri inn i repoet eller i chatten)

## Claude
- [x] TED: søk etter norske IT-anbud, og se at feltene vi trenger finnes
      (testet 25.12.2026, se under)
- [x] Doffin: finne ut hvordan vi får tilgang (API-et krever nøkkel)
- [ ] Doffin: teste søk med nøkkel
- [ ] Finne en sikker måte å kjenne igjen samme anbud i Doffin og TED

## Sammen
- [ ] Test-script i Apps Script: hente ett anbud, skrive til et ark, sende én e-post
- [ ] Google-innlogging med basis.no-kontoen

## Funn

**TED:** `POST https://api.ted.europa.eu/v3/notices/search`, uten nøkkel. Siste 30 dager,
CPV 72000000 (IT-tjenester): 111 utlysninger fra norske oppdragsgivere, 2778 fra alle land.
I et utvalg på 100 norske:

- Tittel, oppdragsgiver, dato og prosedyre-ID finnes på alle.
- Verdi for hele anskaffelsen finnes på 70. Appen må tåle at verdi mangler.
- Fristen ligger i ulike felt: tilbudsfrist på 62, frist for å be om å delta på 36.
  Begge må leses.
- Søk må avgrenses med `form-type=competition`, ellers kommer også tildelte kontrakter med.

**Doffin:** `https://api.doffin.no/public/v2/search` svarer 401 uten nøkkel.
Portalen oppgir maks 30 kall i minuttet for «Notices API». Om det også gjelder søk, er ikke
bekreftet.

**Duplikater:** Prosedyre-ID er en god kandidat til å kjenne igjen samme anbud, men det må
bekreftes mot data fra Doffin.
