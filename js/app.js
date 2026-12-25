// The board, the details panel and the pages. All reading and saving goes through storage.js.

const COLUMNS = [
  { status: 'new', name: 'Nye', empty: 'Ingen nye anbud.' },
  { status: 'bidding', name: 'Skal by', empty: 'Dra anbud hit når dere vil levere tilbud.' },
  { status: 'submitted', name: 'Levert', empty: 'Dra anbud hit når tilbudet er levert.' },
  { status: 'finished', name: 'Ferdig', empty: 'Dra anbud hit når de er avgjort eller ikke aktuelle.' },
];
const RESULTS = ['Vunnet', 'Tapt', 'Ikke aktuelt'];

let tenders = [];
let selectedId = null;
let sortBy = 'score';

const $ = (id) => document.getElementById(id);
const findTender = (id) => tenders.find((t) => t.id === id);

// ---------- Small helpers ----------

// Create an element. Text is always set as text, never as HTML, because tender texts come from outside.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatValue({ value, isApproximate }) {
  if (value === null) return 'Ukjent verdi';
  const amount = value < 1e5
    ? `${value.toLocaleString('nb-NO')} kr`
    : `${(value / 1e6).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mill. kr`;
  return isApproximate ? `ca. ${amount}` : amount; // converted from another currency
}

// text: a day (2027-01-31) or a point in time. The time of day is shown if there is one.
function formatDate(text) {
  if (!text) return 'Ikke oppgitt';
  const date = new Date(text);
  const day = date.toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'short', year: 'numeric' });
  const time = date.toLocaleTimeString('nb-NO', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit' });
  return text.length === 10 || time === '00:00' ? day : `${day} kl. ${time}`;
}

function deadlineText(tender) {
  const days = tender.deadlineInDays;
  if (days === null) return 'Uten frist';
  if (days < 0) return 'Frist utløpt';
  const label = { participation: 'Søk om å delta', tender: 'Tilbudsfrist' }[tender.deadlineType] || 'Frist';
  if (days === 0) return `${label}: i dag`;
  if (days > 365) return `Åpen til ${tender.deadline.slice(0, 4)}`; // purchasing systems that stay open for years
  return `${label}: ${days} ${days === 1 ? 'dag' : 'dager'}`;
}

function urgency(days) {
  if (days === null) return 'normal';
  if (days < 0) return 'passed';
  if (days <= 2) return 'critical';
  if (days <= 7) return 'soon';
  return 'normal';
}

function scoreBadge(score) {
  const badge = el('span', 'score', score);
  badge.dataset.level = score >= 80 ? 'high' : score >= 50 ? 'medium' : 'low';
  badge.title = `${score} av 100 poeng`;
  return badge;
}

function resultTag(result) {
  const tag = el('span', 'tag', result);
  tag.dataset.result = result;
  return tag;
}

// ---------- Saving ----------

// Update tenders on screen and in storage. changes: { [id]: { field: value } }
function saveChanges(changes) {
  Object.entries(changes).forEach(([id, fields]) => Object.assign(findTender(id), fields));
  Store.save(changes);
}

let lastSaveError = null;

// Shows in the header whether your changes have reached Google Sheets
function showSaveStatus(state, err = null) {
  lastSaveError = err;
  const signedOut = err instanceof Auth.AuthError;
  let text = { saving: 'Lagrer…', saved: 'Lagret ✓' }[state];
  if (state === 'error') {
    if (!navigator.onLine) text = 'Uten nett. Lagres når du er tilbake.';
    else text = signedOut ? 'Ikke lagret. Innloggingen er utløpt.' : 'Ikke lagret.';
  }
  $('sync-status').classList.toggle('is-error', state === 'error');
  $('sync-status').title = err ? err.message : '';
  $('sync-text').textContent = text;
  $('sync-retry').hidden = state !== 'error' || !navigator.onLine;
  $('sync-retry').textContent = signedOut ? 'Logg inn igjen' : 'Prøv igjen';
}

// ---------- Search, filters and sorting ----------

function matchesFilters(tender) {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const text = [tender.title, tender.buyer, tender.place, tender.description, tender.notes, ...tender.matches].join(' ').toLowerCase();
  if (!words.every((word) => text.includes(word))) return false;

  const country = $('filter-country').value;
  if (country && (tender.country === 'NOR') !== (country === 'no')) return false;

  const { value } = tender;
  switch ($('filter-value').value) {
    case 'small': return value !== null && value < 5e6;
    case 'medium': return value !== null && value >= 5e6 && value <= 20e6;
    case 'large': return value !== null && value > 20e6;
    case 'unknown': return value === null;
    default: return true;
  }
}

const deadlineRank = ({ deadlineInDays: days }) => (days === null ? 1 : days < 0 ? 2 : 0);
const SORTERS = {
  score: (a, b) => b.score - a.score,
  // Nearest deadline first, then unknown deadlines, passed deadlines last
  deadline: (a, b) => deadlineRank(a) - deadlineRank(b) || a.deadlineInDays - b.deadlineInDays,
  // Highest value first, unknown values last
  value: (a, b) => (a.value === null) - (b.value === null) || b.value - a.value,
  published: (a, b) => a.publishedDaysAgo - b.publishedDaysAgo,
  manual: (a, b) => a.order - b.order,
};

function sortedColumn(status) {
  return tenders.filter((t) => t.status === status).sort(SORTERS[sortBy]);
}

function setSort(value) {
  sortBy = SORTERS[value] ? value : 'score';
  $('sort').value = sortBy;
}

// ---------- Fetching ----------

const DONE_MESSAGE_MS = 15 * 1000;

let isFetching = false;
let fetchError = '';
let doneMessage = ''; // shown for a while after a fetch

function lastFetchedText() {
  if (isFetching) return 'Henter nå…';
  const status = Store.fetchStatus();
  if (!status) return '';
  const time = new Date(status.fetchedAt).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `Sist hentet: ${time} · ${status.added} ${status.added === 1 ? 'nytt' : 'nye'}`;
}

// Says clearly when something is missing, so an empty board is not mistaken for no tenders
function fetchProblem() {
  const status = Store.fetchStatus();
  if (!status) return 'Ingen anbud er hentet ennå. Fyll ut søkeprofilen, og trykk «Hent nå».';
  const failed = Object.entries(status.errors || {});
  if (failed.length) return `Hentingen er ikke komplett. ${failed.map(([source, message]) => `${source}: ${message}`).join(' ')}`;
  if (Date.now() - new Date(status.fetchedAt) > 36 * 60 * 60 * 1000) return 'Anbudene er ikke oppdatert på over et døgn. Trykk «Hent nå».';
  if (status.isLimited) return 'Søket gir svært mange treff utenfor Norge. Bare de nyeste er tatt med. Velg færre land eller mer presise ord.';
  return '';
}

// The bar at the top: what is happening now, or what needs your attention
function currentNotice() {
  if (isFetching) return { kind: 'working', text: 'Henter anbud fra Doffin og TED. Det kan ta noen minutter, så la siden stå åpen.' };
  if (fetchError) return { kind: 'error', text: fetchError };
  const problem = fetchProblem();
  if (problem) return { kind: 'warning', text: [doneMessage, problem].filter(Boolean).join(' ') };
  return { kind: 'done', text: doneMessage };
}

function renderFetch() {
  const { kind, text } = currentNotice();
  $('notice').className = `notice notice-${kind}`;
  $('notice').hidden = !text;
  $('notice-text').textContent = text;
  $('fetch').disabled = isFetching;
  $('fetch').textContent = isFetching ? 'Henter…' : 'Hent nå';
  $('toolbar-status').dataset.kind = kind;
}

// Counts the time, so you can see that something is happening. Returns a function that stops it.
function startClock() {
  const start = Date.now();
  const show = () => {
    const seconds = Math.floor((Date.now() - start) / 1000);
    $('notice-time').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  show();
  const timer = setInterval(show, 1000);
  return () => {
    clearInterval(timer);
    $('notice-time').textContent = '';
  };
}

function showDone() {
  const { added } = Store.fetchStatus() || { added: 0 };
  const count = { 0: 'Ingen nye anbud', 1: '1 nytt anbud' }[added] || `${added} nye anbud`;
  const message = `Hentingen er ferdig. ${count}.`;
  doneMessage = message;
  setTimeout(() => {
    if (doneMessage !== message) return;
    doneMessage = '';
    renderFetch();
  }, DONE_MESSAGE_MS);
}

async function fetchNow() {
  if (isFetching) return;
  if (!Script.url()) {
    fetchError = 'Koble til Apps Script først. Gå til Søkeprofil og trykk «Analyser nettsider».';
    renderFetch();
    return;
  }
  isFetching = true;
  fetchError = '';
  doneMessage = '';
  const stopClock = startClock();
  renderFetch();
  renderBoard();
  try {
    await Store.flush(); // Apps Script reads your profile and columns from the spreadsheet
    if (Store.hasUnsaved()) throw new Error('Endringene dine er ikke lagret ennå. Prøv igjen når det står «Lagret».');
    await Script.call('fetch', { spreadsheetId: Store.spreadsheetId() });
    await Store.refresh();
    showDone();
  } catch (err) {
    fetchError = err.message;
  } finally {
    stopClock();
    isFetching = false;
    showData();
  }
}

// ---------- Board ----------

function createCard(tender) {
  const item = el('li');
  item.dataset.id = tender.id;
  // A div, not a button: Firefox cannot drag buttons
  const card = el('div', 'card');
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-pressed', tender.id === selectedId);
  card.classList.toggle('card-selected', tender.id === selectedId);

  const top = el('div', 'card-top');
  top.append(el('div', 'card-title', tender.title), scoreBadge(tender.score));

  const meta = el('div', 'card-meta');
  meta.append(el('span', '', `${formatValue(tender)} · ${tender.source}`));
  if (tender.result) {
    meta.append(resultTag(tender.result));
  } else {
    const deadline = el('span', 'deadline', deadlineText(tender));
    deadline.dataset.urgency = urgency(tender.deadlineInDays);
    meta.append(deadline);
  }
  const assessment = Store.assessment(tender.id);
  if (assessment) meta.append(Assess.createTag(assessment));

  card.append(top, el('div', 'card-buyer', tender.buyer), meta);
  const open = () => {
    selectTender(tender.id);
    // On phones and tablets the details are far below the board, so move down to them.
    if (window.matchMedia('(max-width: 1000px)').matches) $('details').scrollIntoView();
  };
  card.addEventListener('click', open);
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    open();
  });
  item.append(card);
  if (canRemove(tender)) {
    const remove = el('button', 'icon-btn card-remove', '×');
    remove.type = 'button';
    remove.title = 'Fjern fra tavlen';
    remove.setAttribute('aria-label', `Fjern «${tender.title}» fra tavlen`);
    remove.addEventListener('click', () => removeTender(tender.id));
    item.append(remove);
  }
  return item;
}

// Build the empty columns once. renderBoard() fills them with cards.
function createColumns() {
  COLUMNS.forEach((column) => {
    const panel = el('div', 'panel column');
    panel.dataset.status = column.status;
    const header = el('div', 'panel-header');
    const heading = el('h2', '', `${column.name} `);
    heading.append(el('span', 'count'));
    header.append(heading);
    const list = el('ul', 'card-list');
    list.dataset.status = column.status;
    list.setAttribute('aria-label', column.name);
    panel.append(header, el('p', 'empty-hint'), list);
    $('board').append(panel);

    new Sortable(list, {
      group: 'tenders',
      animation: 150,
      ghostClass: 'card-ghost',
      delay: 200, // on touch screens: hold a moment to drag, so scrolling still works
      delayOnTouchOnly: true,
      onEnd: handleDrop,
    });
  });
}

function renderBoard() {
  let shown = 0;
  COLUMNS.forEach((column) => {
    const panel = document.querySelector(`.column[data-status="${column.status}"]`);
    const all = sortedColumn(column.status);
    const visible = all.filter(matchesFilters);
    shown += visible.length;
    panel.querySelector('.count').textContent = visible.length === all.length ? all.length : `${visible.length} av ${all.length}`;
    panel.querySelector('.empty-hint').textContent = all.length ? 'Ingen treff med dette filteret.' : column.empty;
    panel.classList.toggle('is-empty', visible.length === 0);
    panel.querySelector('.card-list').replaceChildren(...visible.map(createCard));
  });
  const isFiltered = Boolean($('search').value.trim() || $('filter-country').value || $('filter-value').value);
  $('clear-filters').hidden = !isFiltered;
  $('toolbar-status').textContent = isFiltered ? `Viser ${shown} av ${tenders.length} anbud` : lastFetchedText();
}

function selectTender(id) {
  selectedId = id;
  document.querySelectorAll('.card-list li').forEach((item) => {
    const isSelected = item.dataset.id === id;
    item.firstChild.classList.toggle('card-selected', isSelected);
    item.firstChild.setAttribute('aria-pressed', isSelected);
  });
  renderDetails();
}

// ---------- Moving tenders ----------

// Ask how it went. Gives null if you cancel.
function askResult(tender) {
  return new Promise((resolve) => {
    const dialog = $('result-dialog');
    $('result-title').textContent = tender.title;
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue || null), { once: true });
    dialog.showModal();
  });
}

// Move a tender to another column. beforeId: the card it should be placed above (null = last).
async function moveTender(id, status, beforeId = null) {
  const tender = findTender(id);
  const changesColumn = tender.status !== status;
  let { result } = tender;
  if (changesColumn) {
    result = status === 'finished' ? await askResult(tender) : null;
    if (status === 'finished' && !result) {
      renderBoard(); // cancelled: put the card back
      renderDetails();
      return;
    }
  }

  const changes = {};
  // Reordering inside a column only makes sense with your own order, so switch to it
  // and keep the order you see now as the starting point.
  if (!changesColumn && sortBy !== 'manual') {
    COLUMNS.forEach((column) => sortedColumn(column.status).forEach((t, i) => { changes[t.id] = { order: i }; }));
    setSort('manual');
    saveSort();
  }
  if (sortBy === 'manual') {
    const ids = tenders
      .filter((t) => t.status === status && t.id !== id)
      .sort((a, b) => (changes[a.id] || a).order - (changes[b.id] || b).order)
      .map((t) => t.id);
    ids.splice(beforeId ? ids.indexOf(beforeId) : ids.length, 0, id);
    ids.forEach((otherId, i) => { changes[otherId] = { order: i }; });
  }
  changes[id] = { ...changes[id], status, result };
  saveChanges(changes);
  renderBoard();
  renderDetails();
}

// ---------- Removing tenders ----------

// Tenders you are working on must be moved first, so they are not removed by mistake
const canRemove = (tender) => tender.status === 'new' || tender.status === 'finished';

let toastTimer = null;

function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
}

function removeTender(id) {
  const tender = findTender(id);
  saveChanges({ [id]: { removed: true } });
  tenders = tenders.filter((t) => t !== tender);
  if (selectedId === id) selectedId = null;
  renderBoard();
  renderDetails();

  $('toast-text').textContent = `Fjernet «${tender.title}».`;
  $('toast-undo').onclick = () => {
    hideToast();
    tenders.push(tender);
    saveChanges({ [id]: { removed: false } });
    renderBoard();
    selectTender(id);
  };
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 10000);
}

function handleDrop(event) {
  if (event.from === event.to && event.oldIndex === event.newIndex) return;
  const next = event.item.nextElementSibling;
  moveTender(event.item.dataset.id, event.to.dataset.status, next ? next.dataset.id : null);
}

function saveSort() {
  Store.saveSettings({ sort: sortBy });
}

// ---------- Details ----------

function fact(label, value) {
  const box = el('div');
  box.append(el('dt', '', label), el('dd', '', value));
  return box;
}

function createSelect(label, options, value, onChange) {
  const wrapper = el('label', '', label);
  const select = el('select');
  options.forEach(([optionValue, text]) => select.append(new Option(text, optionValue)));
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  wrapper.append(select);
  return wrapper;
}

function createNotes(tender) {
  const box = el('div');
  const label = el('label', 'field-label', 'Mine notater');
  label.htmlFor = 'notes';
  label.style.display = 'block';
  const textarea = el('textarea');
  textarea.id = 'notes';
  textarea.rows = 7;
  textarea.maxLength = 40000; // a cell in Google Sheets has room for 50 000 characters
  textarea.placeholder = 'Skriv egne notater…';
  textarea.value = tender.notes;
  textarea.addEventListener('input', () => saveChanges({ [tender.id]: { notes: textarea.value } }));
  box.append(label, textarea);
  return box;
}

function createChecklist(tender) {
  const box = el('div');
  const heading = el('div', 'field-label');
  const list = el('ul', 'checklist');

  const save = (checklist) => {
    saveChanges({ [tender.id]: { checklist } });
    render();
  };

  function render() {
    const { checklist } = tender;
    heading.textContent = `Sjekkliste ${checklist.filter((item) => item.done).length}/${checklist.length}`;
    list.replaceChildren(...checklist.map((item, i) => {
      const row = el('li', item.done ? 'is-done' : '');
      const checkbox = el('input');
      checkbox.type = 'checkbox';
      checkbox.id = `check-${i}`;
      checkbox.checked = item.done;
      checkbox.addEventListener('change', () => {
        save(checklist.map((other, j) => (j === i ? { ...other, done: checkbox.checked } : other)));
        $(`check-${i}`).focus();
      });
      const label = el('label', '', item.text);
      label.htmlFor = checkbox.id;
      const remove = el('button', 'icon-btn', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Slett «${item.text}»`);
      remove.addEventListener('click', () => save(checklist.filter((_, j) => j !== i)));
      row.append(checkbox, label, remove);
      return row;
    }));
  }

  const form = el('form', 'inline-form');
  const input = el('input');
  input.type = 'text';
  input.maxLength = 300;
  input.placeholder = 'Nytt punkt…';
  input.setAttribute('aria-label', 'Nytt punkt i sjekklisten');
  const add = el('button', 'btn btn-secondary btn-small', 'Legg til');
  form.append(input, add);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    save([...tender.checklist, { text, done: false }]);
    input.value = '';
  });

  render();
  box.append(heading, list, form);
  return box;
}

function renderDetails() {
  const panel = $('details');
  const tender = findTender(selectedId);
  if (!tender) {
    panel.replaceChildren(el('p', 'placeholder', 'Klikk på et anbud for å se detaljer.'));
    return;
  }

  const header = el('div', 'panel-header');
  const titles = el('div');
  titles.append(el('h2', 'detail-title', tender.title), el('p', 'detail-buyer', tender.buyer));
  const actions = el('div', 'detail-actions');
  actions.append(createSelect('Kolonne', COLUMNS.map((c) => [c.status, c.name]), tender.status, (status) => moveTender(tender.id, status)));
  if (tender.status === 'finished') {
    actions.append(createSelect('Resultat', RESULTS.map((r) => [r, r]), tender.result, (result) => {
      saveChanges({ [tender.id]: { result } });
      renderBoard();
    }));
  }
  if (canRemove(tender)) {
    const remove = el('button', 'btn btn-secondary btn-small', 'Fjern fra tavlen');
    remove.type = 'button';
    remove.addEventListener('click', () => removeTender(tender.id));
    actions.append(remove);
  }
  header.append(titles, actions);

  const facts = el('dl', 'facts');
  facts.append(
    fact({ participation: 'Frist for å søke om å delta', tender: 'Tilbudsfrist' }[tender.deadlineType] || 'Frist', formatDate(tender.deadline)),
    fact('Verdi', formatValue(tender)),
    fact('Sted', tender.place),
    fact('Publisert', formatDate(tender.published)),
    fact('Kilde', tender.source),
    fact('Poeng', `${tender.score} av 100`),
  );

  const about = el('div');
  const matches = el('div', 'tags');
  matches.append(...tender.matches.map((word) => el('span', 'tag match', word)));
  const links = el('div', 'tags');
  [
    ['Doffin', tender.doffinId && `https://doffin.no/notices/${encodeURIComponent(tender.doffinId)}`],
    ['TED', tender.tedId && `https://ted.europa.eu/en/notice/-/detail/${encodeURIComponent(tender.tedId)}`],
  ].filter(([, url]) => url).forEach(([source, url]) => {
    const link = el('a', 'btn btn-secondary btn-small', `Åpne i ${source}`);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  });
  about.append(
    Assess.createDescription(tender),
    el('div', 'field-label', 'Derfor fikk det treff'), matches,
    el('div', 'field-label', 'Lenker'), links,
  );

  const grid = el('div', 'detail-grid');
  grid.append(about, createNotes(tender), createChecklist(tender));
  panel.replaceChildren(header, facts, Assess.createAssessment(tender), grid);
}

// ---------- Navigation ----------

function showPage(page) {
  document.getElementById('page-board').hidden = page !== 'board';
  document.getElementById('page-profile').hidden = page !== 'profile';
  document.querySelectorAll('.nav-btn').forEach((button) => {
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

document.querySelectorAll('.nav-btn').forEach((button) => {
  button.addEventListener('click', () => showPage(button.dataset.page));
});
// ---------- Start ----------

$('fetch').addEventListener('click', fetchNow);
$('search').addEventListener('input', renderBoard);
$('filter-country').addEventListener('change', renderBoard);
$('filter-value').addEventListener('change', renderBoard);
$('sort').addEventListener('change', () => {
  // The first time you pick your own order, start from the order you see now
  if ($('sort').value === 'manual') {
    const isUnset = tenders.every((t) => t.order === 0);
    if (isUnset) {
      const changes = {};
      COLUMNS.forEach((column) => sortedColumn(column.status).forEach((t, i) => { changes[t.id] = { order: i }; }));
      saveChanges(changes);
    }
  }
  setSort($('sort').value);
  saveSort();
  renderBoard();
});
$('clear-filters').addEventListener('click', () => {
  $('search').value = '';
  $('filter-country').value = '';
  $('filter-value').value = '';
  renderBoard();
  $('search').focus();
});
// Show the data from storage. Used at start and when changes come from another device.
function showData() {
  tenders = Store.tenders();
  setSort(Store.settings().sort);
  if (!findTender(selectedId)) {
    const first = sortedColumn('bidding')[0] || tenders[0];
    selectedId = first ? first.id : null;
  }
  Profile.render();
  Analysis.render();
  renderFetch();
  renderBoard();
  renderDetails();
}

// Screens: 'loading', 'signin', 'error' and 'app'
function showScreen(name, message = '') {
  document.body.dataset.screen = name;
  if (name === 'loading') $('loading-text').textContent = message || 'Laster…';
  if (name === 'error') $('error-text').textContent = message;
  $('signin-error').textContent = name === 'signin' ? message : '';
  $('signin-error').hidden = !$('signin-error').textContent;
}

const OFFLINE_MESSAGE = 'Du er uten nett. Koble til og prøv igjen.';

async function openApp() {
  showScreen('loading', 'Henter dataene dine fra Google Sheets…');
  try {
    await Store.connect();
    const email = await Store.whoAmI();
    Auth.rememberEmail(email);
    $('user-email').textContent = email;
  } catch (err) {
    console.error(err);
    if (err instanceof Auth.AuthError) showScreen('signin', 'Du må logge inn på nytt.');
    else showScreen('error', navigator.onLine ? `Fikk ikke hentet dataene fra Google Sheets. (${err.message})` : OFFLINE_MESSAGE);
    return;
  }
  $('sheet-link').href = Store.spreadsheetUrl();
  lastRefresh = Date.now();
  showData();
  showPage('board');
  showScreen('app');
}

$('signin').addEventListener('click', async () => {
  try {
    await Auth.signIn();
  } catch (err) {
    showScreen('signin', err.message);
    return;
  }
  openApp();
});

$('signout').addEventListener('click', () => {
  if (Store.hasUnsaved() && !window.confirm('Noen endringer er ikke lagret ennå og går tapt. Vil du logge ut likevel?')) return;
  isSigningOut = true;
  Store.forget();
  Auth.signOut();
  window.location.reload();
});

$('error-retry').addEventListener('click', () => {
  if (!window.google) window.location.reload(); // Google's sign-in script never loaded
  else if (Auth.isSignedIn()) openApp();
  else showScreen('signin');
});

$('sync-retry').addEventListener('click', async () => {
  if (lastSaveError instanceof Auth.AuthError) {
    try {
      await Auth.signIn(); // from a click, so the browser lets the Google window open
    } catch (err) {
      showSaveStatus('error', err);
      return;
    }
  }
  Store.flush();
});

window.addEventListener('offline', () => { if (Store.hasUnsaved()) showSaveStatus('error', lastSaveError); });
window.addEventListener('online', () => {
  if (!Store.hasUnsaved()) return;
  if (lastSaveError instanceof Auth.AuthError) showSaveStatus('error', lastSaveError);
  else Store.flush();
});

// Save at once when you leave the page, and get changes from other devices when you come back
let lastRefresh = 0;
let isSigningOut = false;
const REFRESH_AFTER_MS = 30 * 1000;

document.addEventListener('visibilitychange', async () => {
  if (document.body.dataset.screen !== 'app') return;
  if (document.hidden) {
    Store.flush();
    return;
  }
  // Not when the sign-in has expired: renewing it needs a click
  if (!Auth.isSignedIn() || Date.now() - lastRefresh < REFRESH_AFTER_MS) return;
  lastRefresh = Date.now();
  try {
    const updated = await Store.refresh();
    const isBusy = $('result-dialog').open || Store.hasUnsaved() || document.activeElement.matches('#details input, #details textarea');
    if (updated && !isBusy) showData();
  } catch (err) {
    console.error(err); // keep showing what we have
  }
});

window.addEventListener('beforeunload', (event) => {
  if (Store.hasUnsaved() && !isSigningOut) event.preventDefault();
});

async function init() {
  try {
    await Auth.init();
  } catch (err) {
    showScreen('error', navigator.onLine ? err.message : OFFLINE_MESSAGE);
    return;
  }
  if (Auth.isSignedIn()) openApp();
  else showScreen('signin');
}

Store.onStatus(showSaveStatus);
createColumns();
Resize.init();
Profile.init();
Analysis.init();
init();
