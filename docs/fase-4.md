# Fase 4: søkeprofil og AI-analyse av nettsidene

Appen kan lese nettsidene til bedriften og foreslå nøkkelord, ord som utelukkes og CPV-koder.
Lesingen og AI-kallet skjer i Google Apps Script, fordi nettleseren ikke får lese andre
nettsider, og fordi en nøkkel på en offentlig nettside ikke er hemmelig.

## Oppsett (gjøres én gang)

Google kan vise menyene på norsk eller engelsk. Begge navnene står her.

### 1. Lag en Claude-nøkkel

1. Gå til <https://platform.claude.com> og logg inn. Dette er en egen konto, ikke det samme som
   abonnementet på claude.ai.
2. Fyll på et lite beløp under **Billing**, for eksempel 5 dollar. Slå gjerne av automatisk påfyll.
3. Lag en nøkkel under **API keys**. Den vises bare én gang, så la fanen stå åpen til den er limt inn.

### 2. Lag Apps Script-prosjektet

1. Logg inn med den **private** Google-kontoen, og gå til <https://script.google.com>.
2. Velg **Nytt prosjekt** (New project). Gi det navnet «Svein's Anbudsmaskin».
3. Åpne [apps-script/Code.gs](../apps-script/Code.gs) og kopier alt med kopier-knappen øverst til høyre.
4. Slett det som står i Apps Script fra før, lim inn koden, og lagre med Ctrl+S.

### 3. Legg inn nøkkelen

1. Trykk på tannhjulet, **Prosjektinnstillinger** (Project Settings).
2. Nederst: **Legg til skriptegenskap** (Add script property).
3. Egenskap: `CLAUDE_API_KEY`. Verdi: nøkkelen fra steg 1. Lagre.

Lim aldri nøkkelen inn i koden, i GitHub eller i en chat.

### 4. Publiser

1. Øverst til høyre: **Distribuer** (Deploy), så **Ny distribusjon** (New deployment).
2. Trykk på tannhjulet ved «Velg type», og velg **Nettapp** (Web app).
3. Kjør som: **Meg** (Me). Hvem har tilgang: **Alle** (Anyone), ikke «Alle med Google-konto».
4. Trykk **Distribuer**, og gi tilgang. Google advarer om at appen ikke er bekreftet. Det er fordi
   du har laget den selv. Velg **Avansert** (Advanced), og gå videre til prosjektet.
5. Kopier adressen til nettappen. Den slutter med `/exec`.

«Alle» betyr at adressen kan nås av alle, men koden avviser alle andre enn eieren av skriptet.

### 5. Koble til i appen

Gå til **Søkeprofil**, trykk **Analyser nettsider**, lim inn adressen, og trykk **Test og lagre**.

## Når koden i Code.gs endres

Lim inn den nye koden og lagre. Velg så **Distribuer**, **Administrer distribusjoner**
(Manage deployments), blyanten, versjon **Ny versjon** (New version), og **Distribuer**.
Da beholder du den samme adressen.

## Slik virker det

1. Appen leser opptil 12 sider til sammen, fra høyst 5 nettsteder. Sider om tjenester kommer først.
2. Den teller hvor mye tekst det er, og viser omtrent hva analysen koster. Det er gratis.
3. Først når du trykker **Start analysen**, sendes teksten til Claude.
4. Forslagene lagres i Google-arket til du har godkjent eller avvist dem. De brukes ikke før det.

Modellen er Claude Opus 5.6. Den og prisen står øverst i `Code.gs`. Anthropic lagrer teksten i
opptil 30 dager. Det er bare tekst fra åpne nettsider som sendes.
CPV-kodene AI-en kan velge mellom, ligger i `js/cpv.js`, og alle er sjekket mot TED.
