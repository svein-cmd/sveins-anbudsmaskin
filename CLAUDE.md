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

- Ren HTML, CSS og JavaScript på GitHub Pages, uten byggesteg.
- Gjenbruk innlogging og datalag fra `svein-cmd/task-manager` (`js/auth.js`, `js/storage.js`).
  Bruk egne navn i `localStorage` (ikke `tm.`), så appene ikke blander data.
- Jeg logger inn med Google-kontoen min hos basis.no. Bare jeg bruker appen nå.
- Data lagres i et eget Google Sheet på den kontoen.
- Google Apps Script henter anbud hver morgen, skriver til arket og sender e-post.
- API-nøkler, søkeprofil og anbudsdata skal aldri ligge i repoet eller på nettsiden.
  Repoet er privat nå, men kan bli offentlig for å bruke gratis GitHub Pages.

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

- Kolonner: Nye, Vurderes, Skal by, Levert, Vunnet, Tapt, Ikke aktuelt.
- Dra kort fritt mellom kolonnene, som i Task Manager.
- Klikk på et kort for detaljer, egne notater og sjekkliste. Lagres automatisk.
- Nye hentinger skal aldri flytte kort eller overskrive notatene mine.
- Fremhev frister som nærmer seg.

## Varsling

- Én e-post hver morgen med nye treff, best først. Ingen e-post uten treff.
- Varsel 7 og 2 dager før frist for anbud i «Vurderes» og «Skal by».
- Si fra hvis en datakilde feiler, så jeg ikke tror at det er null treff.

## Faser

0. Test at Doffin, TED, innlogging og Apps Script fungerer med jobbkontoen.
1. Utseende med eksempeldata.
2. Kanban-tavle og detaljer.
3. Google-innlogging og Google Sheet.
4. Søkeprofil og analyse av nettside.
5. Daglig henting, poeng og sammenslåing.
6. E-postvarsler og finpuss.

Senere: AI-sammendrag og vurdering, lesing av konkurransedokumenter, hjelp til tilbudstekst,
kobling til Task Manager og flere brukere.
