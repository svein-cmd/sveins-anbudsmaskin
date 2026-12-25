# AI-vurdering og oversettelse

## Oppsett (gjøres én gang)

1. Åpne `Kode.gs` på <https://script.google.com>, og bytt ut alt med [apps-script/Code.gs](../apps-script/Code.gs). Lagre.
2. **Implementer**, **Administrer implementeringer**, blyanten, **Ny versjon**, **Implementer**.
3. Skriv noen setninger under **Søkeprofil**, **Om bedriften**. Uten dem kjenner AI-en bare nøkkelordene deres.

Du trenger ikke endre `appsscript.json` eller kjøre `authorize` denne gangen.

## AI-vurdering

1. Klikk på et anbud, og trykk **Vurder med AI**. Skriptet henter hele kunngjøringen gratis og viser prisen.
2. Trykk **Start vurderingen**. Først da sendes teksten til Claude.
3. Svaret lagres i fanen `Vurderinger` i Google-arket, så du betaler bare én gang. Kortet får en merkelapp.

Claude får kunngjøringen, «Om bedriften», nøkkelordene, ordene som utelukkes og CPV-kodene. Notatene og
sjekklisten din sendes ikke. Konkurransedokumentene leses ikke, og mange krav står bare der. Det som
mangler i kunngjøringen, havner under «Sjekk i dokumentene først».

## Oversettelse

Over beskrivelsen velger du **Original**, **Norsk** eller **Engelsk**. Google Oversetter brukes, og det er gratis.
Oversettelsen lagres ikke. Vurderingen bruker alltid originalteksten.
