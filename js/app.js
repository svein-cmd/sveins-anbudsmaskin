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

function formatValue(value) {
  if (value === null) return 'Ukjent verdi';
  return `${(value / 1e6).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mill. kr`;
}

function formatDate(daysFromToday) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  return date.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
}

function deadlineText(tender) {
  const days = tender.deadlineInDays;
  if (days < 0) return 'Frist utløpt';
  const label = tender.deadlineType === 'participation' ? 'Søk om å delta' : 'Tilbudsfrist';
  if (days === 0) return `${label}: i dag`;
  return `${label}: ${days} ${days === 1 ? 'dag' : 'dager'}`;
}

function urgency(days) {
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
async function saveChanges(changes) {
  Object.entries(changes).forEach(([id, fields]) => Object.assign(findTender(id), fields));
  try {
    await Store.save(changes);
    $('error-banner').hidden = true;
    return true;
  } catch (err) {
    $('error-banner').textContent = 'Endringen ble ikke lagret. Nettleseren tillater ikke lagring, eller lageret er fullt.';
    $('error-banner').hidden = false;
    return false;
  }
}

// ---------- Search, filters and sorting ----------

function matchesFilters(tender) {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const text = [tender.title, tender.buyer, tender.place, tender.description, tender.notes, ...tender.matches].join(' ').toLowerCase();
  if (!words.every((word) => text.includes(word))) return false;

  const country = $('filter-country').value;
  if (country && (tender.country === 'NO') !== (country === 'no')) return false;

  const { value } = tender;
  switch ($('filter-value').value) {
    case 'small': return value !== null && value < 5e6;
    case 'medium': return value !== null && value >= 5e6 && value <= 20e6;
    case 'large': return value !== null && value > 20e6;
    case 'unknown': return value === null;
    default: return true;
  }
}

const SORTERS = {
  score: (a, b) => b.score - a.score,
  // Nearest deadline first, passed deadlines last
  deadline: (a, b) => (a.deadlineInDays < 0) - (b.deadlineInDays < 0) || a.deadlineInDays - b.deadlineInDays,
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
  meta.append(el('span', '', `${formatValue(tender.value)} · ${tender.source}`));
  if (tender.result) {
    meta.append(resultTag(tender.result));
  } else {
    const deadline = el('span', 'deadline', deadlineText(tender));
    deadline.dataset.urgency = urgency(tender.deadlineInDays);
    meta.append(deadline);
  }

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
  if (tender.status === 'finished') {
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
  $('toolbar-status').textContent = isFiltered ? `Viser ${shown} av ${tenders.length} anbud` : 'Sist hentet: ikke koblet til ennå';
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
  await saveChanges(changes);
  renderBoard();
  renderDetails();
}

// ---------- Removing finished tenders ----------

let toastTimer = null;

function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
}

async function removeTender(id) {
  const tender = findTender(id);
  if (!(await saveChanges({ [id]: { removed: true } }))) return;
  tenders = tenders.filter((t) => t !== tender);
  if (selectedId === id) selectedId = null;
  renderBoard();
  renderDetails();

  $('toast-text').textContent = `Fjernet «${tender.title}».`;
  $('toast-undo').onclick = async () => {
    hideToast();
    tenders.push(tender);
    await saveChanges({ [id]: { removed: false } });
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
  try { Store.saveSettings({ sort: sortBy }); } catch (err) { /* only a preference, not important */ }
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
  const label = el('label', 'field-label', 'Mine notater ');
  label.htmlFor = 'notes';
  label.style.display = 'block';
  const status = el('span', 'save-status');
  status.setAttribute('aria-live', 'polite');
  label.append(status);
  const textarea = el('textarea');
  textarea.id = 'notes';
  textarea.rows = 7;
  textarea.placeholder = 'Skriv egne notater…';
  textarea.value = tender.notes;
  textarea.addEventListener('input', async () => {
    const saved = await saveChanges({ [tender.id]: { notes: textarea.value } });
    status.textContent = saved ? 'Lagret ✓' : '';
  });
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
    actions.append(createSelect('Resultat', RESULTS.map((r) => [r, r]), tender.result, async (result) => {
      await saveChanges({ [tender.id]: { result } });
      renderBoard();
    }));
    const remove = el('button', 'btn btn-secondary btn-small', 'Fjern fra tavlen');
    remove.type = 'button';
    remove.addEventListener('click', () => removeTender(tender.id));
    actions.append(remove);
  }
  header.append(titles, actions);

  const facts = el('dl', 'facts');
  facts.append(
    fact(tender.deadlineType === 'participation' ? 'Frist for å søke om å delta' : 'Tilbudsfrist', formatDate(tender.deadlineInDays)),
    fact('Verdi', formatValue(tender.value)),
    fact('Sted', tender.place),
    fact('Publisert', formatDate(-tender.publishedDaysAgo)),
    fact('Kilde', tender.source),
    fact('Poeng', `${tender.score} av 100`),
  );

  const about = el('div');
  const matches = el('div', 'tags');
  matches.append(...tender.matches.map((word) => el('span', 'tag match', word)));
  const links = el('div', 'tags');
  tender.source.split(' + ').forEach((source) => {
    const button = el('button', 'btn btn-secondary btn-small', `Åpne i ${source}`);
    button.type = 'button';
    button.disabled = true;
    button.title = 'Lenker kommer med ekte anbud i fase 5';
    links.append(button);
  });
  about.append(
    el('div', 'field-label', 'Beskrivelse'), el('p', '', tender.description),
    el('div', 'field-label', 'Derfor fikk det treff'), matches,
    el('div', 'field-label', 'Lenker'), links,
  );

  const grid = el('div', 'detail-grid');
  grid.append(about, createNotes(tender), createChecklist(tender));
  panel.replaceChildren(header, facts, grid);
}

// ---------- Search profile ----------

function renderWords(id, words, kind) {
  document.getElementById(id).replaceChildren(...words.map((word) => {
    const tag = el('span', 'tag word', word);
    tag.dataset.kind = kind;
    return tag;
  }));
}

// ---------- Email settings ----------

function renderEmailSettings() {
  const { emailFrequency = 'daily', emailDay = '1' } = Store.loadSettings();
  $('email-frequency').value = emailFrequency;
  $('email-day').value = emailDay;
  $('email-day-label').hidden = emailFrequency !== 'weekly';
  $('email-status').textContent = '';
}

function saveEmailSettings() {
  $('email-day-label').hidden = $('email-frequency').value !== 'weekly';
  try {
    Store.saveSettings({ emailFrequency: $('email-frequency').value, emailDay: $('email-day').value });
    $('email-status').textContent = 'Lagret ✓';
  } catch (err) {
    $('email-status').textContent = 'Ikke lagret';
  }
}

$('email-frequency').addEventListener('change', saveEmailSettings);
$('email-day').addEventListener('change', saveEmailSettings);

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
document.getElementById('open-demo').addEventListener('click', () => {
  document.body.dataset.screen = 'app';
  showPage('board');
});
document.getElementById('signout').addEventListener('click', () => {
  document.body.dataset.screen = 'signin';
});

// ---------- Start ----------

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
$('reset-demo').addEventListener('click', async () => {
  if (!window.confirm('Vil du slette alle endringene dine i demoen og starte på nytt?')) return;
  hideToast();
  await Store.reset();
  await start();
});

async function start() {
  tenders = await Store.load();
  setSort(Store.loadSettings().sort);
  renderEmailSettings();
  const first = sortedColumn('bidding')[0] || tenders[0];
  selectedId = first ? first.id : null;
  renderBoard();
  renderDetails();
}

createColumns();
start();
renderWords('words-included', SAMPLE_PROFILE.included, 'included');
renderWords('words-excluded', SAMPLE_PROFILE.excluded, 'excluded');
renderWords('words-cpv', SAMPLE_PROFILE.cpv, 'cpv');
