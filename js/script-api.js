// The connection to our Google Apps Script (see apps-script/Code.gs), used for everything the
// browser cannot do itself: fetching tenders, reading websites and asking Claude.

const KRONER_PER_DOLLAR = 10; // rough rate, only used to show about what AI costs

function formatCost(dollars) {
  const number = (value, digits) => value.toLocaleString('nb-NO', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${number(Math.max(dollars, 0.01), 2)} dollar, rundt ${number(Math.max(dollars * KRONER_PER_DOLLAR, 0.1), 1)} kr`;
}

const Script = (() => {
  const TIMEOUT_MS = 5 * 60 * 1000;

  function parseUrl(text) {
    const url = text.trim();
    // Your sign-in is sent to this address, so only accept Google's own Apps Script addresses
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      throw new Error('Adressen skal begynne med https://script.google.com/macros/s/ og slutte med /exec.');
    }
    return url;
  }

  // The saved address, or null
  function savedUrl() {
    try {
      return parseUrl(Store.settings().appsScript || '');
    } catch (err) {
      return null;
    }
  }

  async function call(action, data = {}, url = savedUrl()) {
    const token = await Auth.getToken();
    let result;
    try {
      // Sent as plain text: Apps Script cannot answer the extra check browsers do for JSON
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...data, action, token }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      result = await response.json();
    } catch (err) {
      console.error(err);
      if (err.name === 'TimeoutError') throw new Error('Apps Script svarte ikke i tide. Prøv igjen.');
      throw new Error(navigator.onLine
        ? 'Fikk ikke kontakt med Apps Script. Sjekk adressen, og at «Hvem har tilgang» står på «Alle».'
        : 'Du er uten nett. Koble til og prøv igjen.');
    }
    if (!result.ok) {
      if (result.error === 'Ukjent forespørsel.') throw new Error('Apps Script har en eldre versjon av koden. Lim inn den nye, og publiser en ny versjon.');
      throw new Error(result.error || 'Apps Script svarte med en ukjent feil.');
    }
    return result;
  }

  return { parseUrl, url: savedUrl, call };
})();
