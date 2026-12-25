# Fase 6: e-post om nye anbud og frister

E-posten sendes fra den private Google-kontoen til den samme kontoen, etter hentingen mellom 6 og 7.

## Oppsett (gjøres én gang)

1. Åpne prosjektet på <https://script.google.com> med den private kontoen.
2. Åpne `appsscript.json`, og bytt ut alt med [apps-script/appsscript.json](../apps-script/appsscript.json).
   Lagre. Den nye linjen, `script.send_mail`, gir skriptet lov til å sende e-post som deg.
3. Åpne `Kode.gs`, og bytt ut alt med [apps-script/Code.gs](../apps-script/Code.gs). Lagre.
4. Velg funksjonen **authorize**, og trykk **Kjør**. Kryss av alle boksene. Står det at tilgangen er
   nullstilt, laster du siden på nytt og kjører den en gang til.
5. **Implementer**, **Administrer implementeringer**, blyanten, **Ny versjon**, **Implementer**.
6. Trykk **Hent nå** på tavlen. Da tar den daglige hentingen i bruk den nye koden.
7. Gå til **Søkeprofil** og trykk **Send prøve-e-post**.

## Når du får e-post

- **Nye anbud:** på dagene du har valgt, og bare når det har kommet noe nytt siden sist. Anbud du
  allerede har flyttet, notert på eller fjernet, er ikke med. De 15 med flest poeng vises.
- **Frister:** når et anbud i «Skal by» har 7 eller færre dager igjen, og igjen når det er 2 eller færre.
  Flyttes fristen, får du nytt varsel.
- **Feil:** når en kilde har feilet i et døgn. Du får ett varsel, og et nytt først hvis den har virket i mellomtiden.

Alt som gjelder samme morgen, kommer i én e-post. Svarer TED ikke, venter e-posten om nye anbud mens
skriptet prøver igjen, i opptil fire timer. Frister venter ikke.
