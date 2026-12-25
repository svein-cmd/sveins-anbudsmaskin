# Svein's Anbudsmaskin

En personlig nettapp som finner og følger opp offentlige anbud. Ikke skriv app-kode før
uklarheter er avklart og Svein har sagt ja til en plan.

## Om meg og hvordan vi jobber

- Jeg heter Svein, jobber med salg, pre-sales og markedsføring i basis.no, og er ikke
  utvikler. Jeg vil lære git underveis.
- Snakk norsk med meg. Kode, kommentarer og commits på engelsk. Appen på norsk.
- Forklar nye git-kommandoer kort. Små steg, én branch og pull request per fase.
- Jeg skal se resultatet live før vi går videre til neste fase.

## Teknisk

- Ren HTML, CSS og JavaScript på GitHub Pages, uten byggesteg. SortableJS (dra og slipp)
  ligger i `vendor/`.
- `js/storage.js` er datalaget. Hentede anbud og mine egne data lagres hver for seg.
- Gjenbruk innlogging og datalag fra `svein-cmd/task-manager` (`js/auth.js`, `js/storage.js`).
  Bruk egne navn i `localStorage` (ikke `tm.`), så appene ikke blander data.
- Jeg logger inn med min private Google-konto, som i Task Manager. Bare jeg bruker appen nå.
- Bruk samme Google Cloud-prosjekt og klient-ID som Task Manager. Begge appene ligger på
  `https://svein-cmd.github.io`, så adressen er allerede godkjent der.
- Utlogging skal bare glemme tokenet i denne appen. Ikke kall `revoke` slik Task Manager
  gjør, for det kan også trekke tilbake tilgangen til den andre appen.
- Data lagres i et eget Google Sheet, «Svein's Anbudsmaskin – Data», på den private kontoen.
  Fanen `MineData` har én rad per anbud, og `Innstillinger` én rad per valg,
  der søkeprofilen ligger som lister. Ikke legg konfidensiell
  informasjon fra Basis der (for eksempel priser, tilbudstekst eller kundedata).
- `apps-script/Code.gs` er koden i Google Apps Script. Den limes inn for hånd, så si fra til Svein
  hver gang den endres (se `docs/fase-4.md`).
- Google Apps Script henter anbud hver morgen, skriver til arket og sender e-post. Bare Apps Script
  skriver til fanene `Anbud`, `Status` og `Vurderinger`. Appen leser dem bare.
- API-nøkler, søkeprofil og anbudsdata skal aldri ligge i repoet eller på nettsiden.
  Repoet skal være offentlig, fordi vi bruker gratis GitHub Pages.

## Søkeprofil

- Jeg kan legge inn én eller flere nettadresser til bedriften min.
- Appen leser sidene, finner hvilke tjenester vi leverer, og foreslår nøkkelord på norsk
  og engelsk, synonymer og CPV-koder (EUs kategorier for anbud).
- Bruk AI (Claude API) til å analysere nettsiden. Kjør den bare når jeg ber om det, og vis
  omtrent hva det koster. API-nøkkelen lagres i Apps Script.
- Jeg kan godkjenne, endre, slette og legge til ord, også ord som skal utelukkes.
  Ingenting brukes i søk før jeg har godkjent det.

## Anbud

- Kilder: Doffin og TED. Norge er på som standard. Jeg kan slå på europeiske land.
- Slå sammen anbud som ligger begge steder.
- Vis tittel, oppdragsgiver, land/sted, verdi, publisert, frist, kilde og lenke.
- Gi hvert anbud poeng, og vis hvilke ord og koder som ga treff.
- Søk, filtrer og sorter på poeng, frist, land og verdi.

## Kanban-tavle

- Fire kolonner fra venstre: Nye, Skal by, Levert, Ferdig.
- Bredden på kolonnene og høyden på tavlen endres ved å dra i skillelinjene (`js/resize.js`). Lagres i nettleseren.
- Kort i Ferdig har et resultat: Vunnet, Tapt eller Ikke aktuelt. Kort i Nye og Ferdig kan fjernes fra tavlen,
  med mulighet for å angre. Fjernede anbud skal ikke komme tilbake ved neste henting.
- Detaljer for valgt kort vises i et panel i full bredde under tavlen.
- Utseendet følger Task Manager (farger, katt, kort og paneler).
- Dra kort fritt mellom kolonnene, som i Task Manager.
- Klikk på et kort for detaljer, egne notater og sjekkliste. Lagres automatisk.
- Nye hentinger skal aldri flytte kort eller overskrive notatene mine.
- Fremhev frister som nærmer seg.

## Varsling

- E-post med nye treff siden forrige e-post, best først. Ingen e-post uten treff.
- Jeg velger i Søkeprofil hvor ofte: hver dag, hver onsdag, eller hver uke på valgt ukedag.
  Anbud hentes uansett hver morgen.
- Varsel 7 og 2 dager før frist for anbud i «Skal by», uansett valgt hyppighet.
- Si fra hvis en datakilde feiler, så jeg ikke tror at det er null treff.

## Faser

0. Test at Doffin, TED, innlogging og Apps Script fungerer med den private kontoen.
1. Utseende med eksempeldata.
2. Kanban-tavle og detaljer.
3. Google-innlogging og Google Sheet.
4. Søkeprofil og analyse av nettside.
5. Daglig henting, poeng og sammenslåing.
6. E-postvarsler og finpuss.

Senere: AI-sammendrag og vurdering, lesing av konkurransedokumenter, hjelp til tilbudstekst,
kobling til Task Manager og flere brukere.

## Versjonsnummer

`index.html` laster CSS og JS med et versjonsnummer (for eksempel `?v=2`). Øk det alle steder ved hver
endring i CSS eller JS, så nettleseren ikke bruker gamle filer.
