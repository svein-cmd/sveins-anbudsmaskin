// The parts of the details panel that ask Apps Script for help with one tender:
// the AI assessment (costs a little, so the price is shown first) and the translation (free).

const Assess = (() => {
  const FITS = {
    good: ['Passer godt', 'good'], possible: ['Kan passe', 'possible'], poor: ['Passer dårlig', 'poor'], unclear: ['Uklart', 'unclear'],
  };
  const LISTS = [
    ['requirements', 'Krav og kriterier'], ['strengths', 'Taler for'], ['risks', 'Vær obs på'], ['checkFirst', 'Sjekk i dokumentene først'],
  ];
  const LANGUAGES = [['', 'Original'], ['no', 'Norsk'], ['en', 'Engelsk']];

  // What is going on with each tender: { [id]: { isBusy, text, isError, offer } }
  // offer: { notice, isComplete, dollars }, waiting for you to accept the price
  const work = {};
  const translations = {}; // { [id + language]: [title, description] }, forgotten when the page is closed
  const chosenLanguage = {}; // { [id]: language }

  function button(text, style, onClick) {
    const element = el('button', `btn ${style} btn-small`, text);
    element.type = 'button';
    element.addEventListener('click', onClick);
    return element;
  }

  // Runs one request, and shows how it goes in the box of that tender
  async function run(id, text, step) {
    if (work[id] && work[id].isBusy) return;
    work[id] = { isBusy: true, text };
    update(id);
    try {
      work[id] = await step();
    } catch (err) {
      work[id] = { text: err.message, isError: true };
    }
    update(id);
  }

  // ---------- AI assessment ----------

  function askForPrice(id) {
    if (!Script.url()) {
      work[id] = { text: 'Koble til Apps Script først. Gå til Søkeprofil og trykk «Analyser nettsider».', isError: true };
      update(id);
      return;
    }
    run(id, 'Leser kunngjøringen. Dette koster ingenting…', async () => {
      await Store.flush(); // Apps Script reads your profile from the spreadsheet
      return { offer: await Script.call('notice', { id, spreadsheetId: Store.spreadsheetId() }) };
    });
  }

  function assess(id, { notice, isComplete }) {
    run(id, 'Claude leser og vurderer. Det tar opptil ett minutt…', async () => {
      const { assessment, dollars } = await Script.call('assess', { id, notice, isComplete, spreadsheetId: Store.spreadsheetId() });
      Store.setAssessment(id, assessment);
      renderBoard(); // the card shows the result too
      return { text: `Vurderingen kostet omtrent ${formatCost(dollars)}.` };
    });
  }

  function createResult(assessment) {
    const result = el('div', 'assessment');
    const top = el('p', 'assessment-top');
    top.append(createTag(assessment), ` ${assessment.fitReason}`);
    result.append(top, el('p', '', assessment.summary));
    const columns = el('div', 'assessment-lists');
    LISTS.filter(([name]) => assessment[name].length).forEach(([name, title]) => {
      const box = el('div');
      const list = el('ul');
      list.append(...assessment[name].map((text) => el('li', '', text)));
      box.append(el('div', 'field-label', title), list);
      columns.append(box);
    });
    const basis = assessment.isComplete ? 'kunngjøringen, ikke konkurransedokumentene' : 'den korte beskrivelsen, for hele kunngjøringen kunne ikke hentes';
    result.append(columns, el('p', 'hint', `Laget av AI ${formatDate(assessment.madeAt.slice(0, 10))}. Bygger bare på ${basis}. AI kan ta feil, så sjekk selv før dere bestemmer dere.`));
    return result;
  }

  function createTag({ fit }) {
    const [text, kind] = FITS[fit] || FITS.unclear;
    const tag = el('span', 'tag', `AI: ${text}`);
    tag.dataset.fit = kind;
    return tag;
  }

  function fillAssessment(box, id) {
    const { isBusy, text, isError, offer } = work[id] || {};
    const saved = Store.assessment(id);
    const header = el('div', 'assessment-header');
    header.append(el('div', 'field-label', 'AI-vurdering'));
    if (!isBusy && !offer) header.append(button(saved ? 'Vurder på nytt' : 'Vurder med AI', saved ? 'btn-secondary' : 'btn-primary', () => askForPrice(id)));
    box.replaceChildren(header);

    if (text) {
      const status = el('p', isError ? 'form-message' : 'hint');
      status.setAttribute('role', 'status');
      if (isBusy) status.append(el('span', 'spinner spinner-dark'));
      status.append(text);
      box.append(status);
    }
    if (offer) {
      const question = el('div', 'assessment-header');
      const what = offer.isComplete ? 'Hele kunngjøringen er lest.' : 'Fikk ikke hentet hele kunngjøringen, så Claude får bare beskrivelsen under.';
      question.append(
        el('p', '', `${what} Vurderingen koster omtrent ${formatCost(offer.dollars)}.`),
        button('Start vurderingen', 'btn-primary', () => assess(id, offer)),
        button('Avbryt', 'btn-secondary', () => {
          delete work[id];
          update(id);
        }),
      );
      box.append(question);
    }
    if (saved) box.append(createResult(saved));
    else if (!text && !offer) box.append(el('p', 'hint', 'Få en kort oppsummering, krav og om anbudet passer for dere. Du ser prisen før du starter.'));
  }

  // ---------- Translation ----------

  async function translate(tender, language) {
    const { id } = tender;
    const box = findBox('translation', id);
    chosenLanguage[id] = language;
    if (language && !translations[id + language]) {
      if (box) fillDescription(box, tender, 'Oversetter…');
      try {
        if (!Script.url()) throw new Error('Koble til Apps Script først. Gå til Søkeprofil og trykk «Analyser nettsider».');
        const { texts } = await Script.call('translate', { to: language, texts: [tender.title, tender.description] });
        translations[id + language] = texts.map(String);
      } catch (err) {
        if (chosenLanguage[id] !== language) return; // you chose something else in the meantime
        chosenLanguage[id] = '';
        const current = findBox('translation', id);
        if (current) fillDescription(current, tender, err.message, true);
        return;
      }
    }
    const current = findBox('translation', id);
    if (current) fillDescription(current, tender);
  }

  function fillDescription(box, tender, message = '', isError = false) {
    const language = chosenLanguage[tender.id] || '';
    const translated = translations[tender.id + language];
    const header = el('div', 'description-header');
    const choices = el('div', 'segments');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', 'Språk på beskrivelsen');
    choices.append(...LANGUAGES.map(([code, name]) => {
      const choice = button(name, 'segment', () => translate(tender, code));
      choice.setAttribute('aria-pressed', code === language);
      return choice;
    }));
    header.append(el('div', 'field-label', 'Beskrivelse'), choices);
    box.replaceChildren(header);
    if (message) {
      const status = el('p', isError ? 'form-message' : 'hint', message);
      status.setAttribute('role', 'status');
      box.append(status);
    }
    if (translated) box.append(el('p', 'translated-title', translated[0]));
    const [, description] = translated || ['', tender.description];
    box.append(el('p', 'description', description || 'Ingen beskrivelse.'));
    if (translated) box.append(el('p', 'hint', 'Oversatt av Google. Originalen gjelder.'));
  }

  // ---------- Boxes in the details panel ----------
  // Only these boxes are drawn again when an answer comes, so your notes are left alone while you type.

  function createBox(kind, id) {
    const box = el('div', `${kind}-box`);
    box.dataset.kind = kind;
    box.dataset.tender = id;
    return box;
  }

  const findBox = (kind, id) => [...document.querySelectorAll(`[data-kind="${kind}"]`)].find((box) => box.dataset.tender === id);

  function update(id) {
    const box = findBox('assessment', id);
    if (box) fillAssessment(box, id);
  }

  return {
    createTag,

    createAssessment(tender) {
      const box = createBox('assessment', tender.id);
      fillAssessment(box, tender.id);
      return box;
    },

    createDescription(tender) {
      const box = createBox('translation', tender.id);
      const language = chosenLanguage[tender.id];
      const isWaiting = Boolean(language) && !translations[tender.id + language];
      fillDescription(box, tender, isWaiting ? 'Oversetter…' : '');
      return box;
    },
  };
})();
