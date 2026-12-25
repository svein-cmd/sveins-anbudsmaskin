// AI analysis of the company's websites. The reading and the Claude call happen in Google
// Apps Script (see apps-script/Code.gs). This file shows the price, starts the analysis and
// lets you approve, edit or reject each suggestion. Nothing is used before it is approved.

const Analysis = (() => {
  const TIMEOUT_MS = 3 * 60 * 1000;
  const KRONER_PER_DOLLAR = 10; // rough rate, only used to show about what it costs
  // The groups of suggestions: which list in the profile each of them is added to
  const GROUPS = [
    { title: 'Nøkkelord på norsk', list: 'included', from: 'keywords', filter: (item) => item.language !== 'en' },
    { title: 'Nøkkelord på engelsk', list: 'included', from: 'keywords', filter: (item) => item.language === 'en' },
    { title: 'Ord som utelukkes', list: 'excluded', from: 'excluded', filter: () => true },
    { title: 'CPV-koder', list: 'cpv', from: 'cpv', filter: () => true },
  ];

  let pagesToAnalyze = null; // read, and waiting for you to accept the price
  let isBusy = false;

  // ---------- Talking to Apps Script ----------

  function parseScriptUrl(text) {
    const url = text.trim();
    // Your sign-in is sent to this address, so only accept Google's own Apps Script addresses
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      throw new Error('Adressen skal begynne med https://script.google.com/macros/s/ og slutte med /exec.');
    }
    return url;
  }

  function scriptUrl() {
    try {
      return parseScriptUrl(Store.settings().appsScript || '');
    } catch (err) {
      return null;
    }
  }

  async function call(url, action, data = {}) {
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
    if (!result.ok) throw new Error(result.error || 'Apps Script svarte med en ukjent feil.');
    return result;
  }

  // ---------- Status and buttons ----------

  function showStatus(text, isError = false) {
    $('analysis-status').textContent = text;
    $('analysis-status').classList.toggle('is-error', isError);
  }

  // Runs one step with the buttons turned off, and shows the error if it fails
  async function run(text, step) {
    if (isBusy) return;
    isBusy = true;
    showStatus(text);
    renderControls();
    try {
      await step();
    } catch (err) {
      showStatus(err.message, true);
    } finally {
      isBusy = false;
      renderControls();
    }
  }

  function renderControls() {
    $('analyze').disabled = isBusy;
    $('analysis-start').disabled = isBusy;
    $('analysis-cancel').disabled = isBusy;
    $('script-save').disabled = isBusy;
    $('analysis-spinner').hidden = !isBusy;
    $('analysis-confirm').hidden = !pagesToAnalyze;
    $('script-change').hidden = !scriptUrl();
  }

  function showSetup(isOpen) {
    $('script-setup').hidden = !isOpen;
    if (!isOpen) return;
    $('script-url').value = Store.settings().appsScript || '';
    $('script-url').focus();
  }

  const number = (value, digits) => value.toLocaleString('nb-NO', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const cost = (dollars) => `${number(Math.max(dollars, 0.01), 2)} dollar, rundt ${number(Math.max(dollars * KRONER_PER_DOLLAR, 0.1), 1)} kr`;
  const shortUrl = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

  // ---------- The steps ----------

  function saveScriptUrl(event) {
    event.preventDefault();
    run('Tester koblingen…', async () => {
      const url = parseScriptUrl($('script-url').value);
      const { hasKey } = await call(url, 'ping');
      Store.saveSettings({ appsScript: url });
      showSetup(false);
      if (hasKey) showStatus('Koblingen virker, og Claude-nøkkelen er på plass. Trykk «Analyser nettsider».');
      else showStatus('Koblingen virker, men Claude-nøkkelen mangler. Legg den inn som CLAUDE_API_KEY i Apps Script.', true);
    });
  }

  function readPages() {
    if (!scriptUrl()) {
      showStatus('Koble til Apps Script først. Det gjør du bare én gang.');
      showSetup(true);
      return;
    }
    const { websites } = Store.profile();
    if (!websites.length) {
      showStatus('Legg inn minst én nettside først.', true);
      $('websites-input').focus();
      return;
    }
    pagesToAnalyze = null;
    run('Leser nettsidene. Dette koster ingenting…', async () => {
      const { pages, failed, dollars } = await call(scriptUrl(), 'read', { websites, cpv: [...CPV_NAMES] });
      pagesToAnalyze = pages;
      $('analysis-pages').replaceChildren(...pages.map((page) => el('li', '', shortUrl(page.url))));
      $('analysis-cost').textContent = `Analysen koster omtrent ${cost(dollars)}.`;
      const count = pages.length === 1 ? 'Leste 1 side.' : `Leste ${pages.length} sider.`;
      showStatus(failed.length ? `${count} Fikk ikke lest: ${failed.map(shortUrl).join(', ')}.` : count);
    });
  }

  function analyze() {
    run('Claude leser tekstene og lager forslag. Det tar opptil ett minutt…', async () => {
      const { suggestions, dollars } = await call(scriptUrl(), 'analyze', { pages: pagesToAnalyze, cpv: [...CPV_NAMES] });
      pagesToAnalyze = null;
      const clean = cleanSuggestions(suggestions);
      saveSuggestions(clean);
      const total = countSuggestions(clean);
      showStatus(`Ferdig. Det kostet omtrent ${cost(dollars)}. ${total ? 'Gå gjennom forslagene under.' : 'Ingen nye forslag: alt ligger allerede i profilen.'}`);
      renderSuggestions();
    });
  }

  // ---------- Suggestions ----------
  // Kept in the spreadsheet until you have gone through them, so a paid analysis is never lost.

  function suggestions() {
    let saved = null;
    try { saved = JSON.parse(Store.settings().forslag); } catch (err) { /* none yet */ }
    return Object.fromEntries(['keywords', 'excluded', 'cpv'].map((name) => (
      [name, saved && Array.isArray(saved[name]) ? saved[name].filter((item) => item && typeof item === 'object') : []]
    )));
  }

  const saveSuggestions = (data) => Store.saveSettings({ forslag: JSON.stringify(data) });
  const countSuggestions = (data) => Object.values(data).reduce((sum, items) => sum + items.length, 0);

  // Drop duplicates and everything that is already in the profile
  function cleanSuggestions(raw) {
    const profile = Store.profile();
    const seen = new Set([...profile.included, ...profile.excluded, ...profile.cpv].map((word) => word.toLowerCase()));
    const clean = (items, key) => (Array.isArray(items) ? items : []).filter((item) => {
      const value = String(item[key] || '').trim().toLowerCase();
      if (!value || seen.has(value)) return false;
      seen.add(value);
      return true;
    });
    return {
      keywords: clean(raw.keywords, 'word').map(({ word, language, reason }) => ({ word, language, reason })),
      excluded: clean(raw.excluded, 'word').map(({ word, reason }) => ({ word, reason })),
      cpv: clean(raw.cpv, 'code').filter((item) => CPV_NAMES.has(item.code)).map(({ code, reason }) => ({ code, reason })),
    };
  }

  const valueOf = (item) => String(item.code || item.word || '');

  function removeSuggestions(group, items) {
    const values = items.map(valueOf);
    const data = suggestions();
    data[group.from] = data[group.from].filter((item) => !values.includes(valueOf(item)));
    saveSuggestions(data);
  }

  // entries: [{ item, text }], where text is the word as you may have edited it
  function approve(group, entries) {
    const added = [];
    let problem = '';
    entries.forEach(({ item, text }) => {
      const error = Profile.add(group.list, text);
      if (error) problem = error;
      else added.push(item);
    });
    removeSuggestions(group, added);
    renderSuggestions();
    $('suggestions-message').textContent = problem;
  }

  function renderGroup(group) {
    const items = suggestions()[group.from].filter(group.filter);
    if (!items.length) return null;
    const box = el('div', 'suggestion-group');
    const rows = items.map((item) => {
      const row = el('li', 'suggestion');
      let read = () => valueOf(item);
      if (item.code) {
        row.append(el('span', 'suggestion-word', `${item.code} ${CPV_NAMES.get(item.code) || ''}`));
      } else {
        const input = el('input', 'suggestion-word');
        input.type = 'text';
        input.value = valueOf(item);
        input.maxLength = 80;
        input.setAttribute('aria-label', 'Rediger forslaget');
        input.addEventListener('keydown', (event) => { if (event.key === 'Enter') approve(group, [{ item, text: read() }]); });
        read = () => input.value;
        row.append(input);
      }
      const yes = el('button', 'btn btn-small btn-secondary', 'Godkjenn');
      const no = el('button', 'word-remove', '×');
      yes.type = 'button';
      no.type = 'button';
      yes.setAttribute('aria-label', `Godkjenn ${valueOf(item)}`);
      no.setAttribute('aria-label', `Avvis ${valueOf(item)}`);
      yes.addEventListener('click', () => approve(group, [{ item, text: read() }]));
      no.addEventListener('click', () => {
        removeSuggestions(group, [item]);
        renderSuggestions();
      });
      row.append(yes, no, el('span', 'suggestion-reason', String(item.reason || '')));
      return { row, item, read: () => read() };
    });
    const header = el('div', 'suggestion-header');
    const all = el('button', 'link-btn', 'Godkjenn alle');
    all.type = 'button';
    all.setAttribute('aria-label', `Godkjenn alle: ${group.title}`);
    all.addEventListener('click', () => approve(group, rows.map(({ item, read }) => ({ item, text: read() }))));
    header.append(el('h3', '', `${group.title} (${items.length})`), all);
    const list = el('ul', 'suggestion-list');
    list.append(...rows.map(({ row }) => row));
    box.append(header, list);
    return box;
  }

  function renderSuggestions() {
    const groups = GROUPS.map(renderGroup).filter(Boolean);
    $('suggestions').hidden = !groups.length;
    $('suggestions-message').textContent = '';
    $('suggestion-groups').replaceChildren(...groups);
  }

  return {
    init() {
      $('analyze').addEventListener('click', readPages);
      $('script-setup').addEventListener('submit', saveScriptUrl);
      $('script-change').addEventListener('click', () => showSetup($('script-setup').hidden));
      $('analysis-start').addEventListener('click', analyze);
      $('analysis-cancel').addEventListener('click', () => {
        pagesToAnalyze = null;
        showStatus('');
        renderControls();
      });
      $('suggestions-reject').addEventListener('click', () => {
        if (!window.confirm('Vil du avvise alle forslagene som er igjen?')) return;
        saveSuggestions({ keywords: [], excluded: [], cpv: [] });
        renderSuggestions();
      });
    },

    render() {
      renderControls();
      // Do not replace a word you are editing when data comes from another device
      if (!$('suggestions').contains(document.activeElement)) renderSuggestions();
    },
  };
})();
