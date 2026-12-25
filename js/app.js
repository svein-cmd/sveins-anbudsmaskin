// Phase 1: shows the layout with made-up data. Nothing is saved.

const COLUMNS = [
  { status: 'new', name: 'Nye', empty: 'Ingen nye anbud.' },
  { status: 'bidding', name: 'Skal by', empty: 'Anbud dere vil svare på, havner her.' },
  { status: 'submitted', name: 'Levert', empty: 'Ingen leverte tilbud ennå.' },
  { status: 'finished', name: 'Ferdig', empty: 'Ingen avsluttede anbud ennå.' },
];

let selectedId = null;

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

// ---------- Board ----------

function createCard(tender) {
  const item = el('li');
  const card = el('button', 'card');
  card.type = 'button';
  card.dataset.id = tender.id;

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
  card.addEventListener('click', () => {
    selectTender(tender.id);
    // On phones and tablets the details are far below the board, so move down to them.
    if (window.matchMedia('(max-width: 1000px)').matches) {
      document.getElementById('details').scrollIntoView();
    }
  });
  item.append(card);
  return item;
}

function renderBoard() {
  const board = document.getElementById('board');
  board.replaceChildren(...COLUMNS.map((column) => {
    const tenders = SAMPLE_TENDERS
      .filter((t) => t.status === column.status)
      .sort((a, b) => b.score - a.score);

    const panel = el('div', 'panel column');
    panel.dataset.status = column.status;
    const header = el('div', 'panel-header');
    const heading = el('h2', '', `${column.name} `);
    heading.append(el('span', 'count', tenders.length));
    header.append(heading);

    const list = el('ul', 'card-list');
    list.append(...tenders.map(createCard));
    panel.append(header, tenders.length ? list : el('p', 'placeholder', column.empty));
    return panel;
  }));
}

function selectTender(id) {
  selectedId = id;
  document.querySelectorAll('.card').forEach((card) => {
    const isSelected = card.dataset.id === id;
    card.classList.toggle('card-selected', isSelected);
    card.setAttribute('aria-pressed', isSelected);
  });
  renderDetails();
}

// ---------- Details ----------

function fact(label, value) {
  const box = el('div');
  box.append(el('dt', '', label), el('dd', '', value));
  return box;
}

function renderDetails() {
  const panel = document.getElementById('details');
  const tender = SAMPLE_TENDERS.find((t) => t.id === selectedId);
  if (!tender) {
    panel.replaceChildren(el('p', 'placeholder', 'Klikk på et anbud for å se detaljer.'));
    return;
  }

  const header = el('div', 'panel-header');
  const titles = el('div');
  titles.append(el('h2', 'detail-title', tender.title), el('p', 'detail-buyer', tender.buyer));
  header.append(titles, tender.result ? resultTag(tender.result) : scoreBadge(tender.score));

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
    links.append(button);
  });
  about.append(
    el('div', 'field-label', 'Beskrivelse'), el('p', '', tender.description),
    el('div', 'field-label', 'Derfor fikk det treff'), matches,
    el('div', 'field-label', 'Lenker'), links,
  );

  const notes = el('div');
  const notesLabel = el('label', 'field-label', 'Mine notater');
  notesLabel.htmlFor = 'notes';
  notesLabel.style.display = 'block';
  const textarea = el('textarea');
  textarea.id = 'notes';
  textarea.rows = 7;
  textarea.placeholder = 'Notater kommer i fase 2';
  textarea.disabled = true;
  notes.append(notesLabel, textarea);

  const tasks = el('div');
  const checklist = el('ul', 'checklist');
  tender.checklist.forEach((text, i) => {
    const row = el('li');
    const box = el('input');
    box.type = 'checkbox';
    box.id = `check-${i}`;
    box.disabled = true;
    const label = el('label', '', text);
    label.htmlFor = box.id;
    row.append(box, label);
    checklist.append(row);
  });
  tasks.append(el('div', 'field-label', 'Sjekkliste'), checklist);

  const grid = el('div', 'detail-grid');
  grid.append(about, notes, tasks);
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

renderBoard();
selectTender(SAMPLE_TENDERS.find((t) => t.status === 'bidding').id);
renderWords('words-included', SAMPLE_PROFILE.included, 'included');
renderWords('words-excluded', SAMPLE_PROFILE.excluded, 'excluded');
renderWords('words-cpv', SAMPLE_PROFILE.cpv, 'cpv');
