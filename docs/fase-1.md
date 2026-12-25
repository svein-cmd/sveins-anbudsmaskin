# Fase 1: utseende med eksempeldata

**Status:** Bygget på branchen `feature/layout`. Venter på at Svein ser over.

Målet er å se og klikke seg rundt i appen før vi kobler på ekte data. Ingenting lagres.

## Skjermbilder

**Tavle (startsiden)**

    [katt] Svein's Anbudsmaskin      Tavle | Søkeprofil          Logg ut
    [Søk...] [Land v] [Verdi v] [Sorter: Poeng v]     Sist hentet: i dag 06:40
    +-------------+-------------+-------------+-------------+
    | Nye         | Skal by     | Levert      | Ferdig      |
    | [kort]      | [kort]      | [kort]      | [kort]      |
    +-------------+-------------+-------------+-------------+
    +-------------------------------------------------------+
    | Detaljer for valgt kort                               |
    +-------------------------------------------------------+

- Kort i Ferdig viser resultatet: Vunnet, Tapt eller Ikke aktuelt.
- Kort: tittel, oppdragsgiver, poeng, verdi eller «Ukjent verdi», frist og kilde.
- Frist: oransje når det er 7 dager eller mindre igjen, rød ved 2 dager eller mindre.
  Teksten sier alltid hvor mange dager som er igjen, og om fristen gjelder tilbud eller
  forespørsel om å delta.
- Detaljer vises under tavlen i full bredde: beskrivelse, hvorfor det ga treff, lenker til Doffin/TED,
  notater og sjekkliste.

**Søkeprofil**

- Nettadresser med knappen «Analyser nettside»
- Nøkkelord, ord som utelukkes og CPV-koder, som merkelapper
- Land: Norge på, resten av Europa av

**Innlogging:** samme oppsett som Task Manager.

## Steg

1. Branch `feature/layout`
2. Topplinje, farger og innloggingsside, basert på Task Manager
3. Tavle og kort med omtrent 15 oppdiktede anbud i `js/sample-data.js`
4. Detaljpanel
5. Søkeprofil
6. Tilpasning til mobil, og test i nettleser
7. Pull request, som Svein ser over og merger
8. GitHub Pages, så Svein ser resultatet live

## Ikke med i fase 1

Dra og slipp, søk og filtre som virker, lagring (fase 2), innlogging som virker (fase 3),
analyse av nettside (fase 4) og ekte anbud (fase 5). Knapper som ikke virker ennå, merkes.

## Ferdig når

- Svein har sett tavle, detaljer og søkeprofil live og er fornøyd med utseendet
- Det fungerer på PC og mobil
- Repoet inneholder ingen nøkler, ekte søkeprofil eller ekte vurderinger
