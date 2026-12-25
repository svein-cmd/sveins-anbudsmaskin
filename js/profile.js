// The "Søkeprofil" page: websites, words, CPV codes, countries and email settings.
// Everything is saved as settings in the spreadsheet through storage.js.

const Profile = (() => {
  const COUNTRIES = [
    ['NOR', 'Norge'],
    ['SWE', 'Sverige'],
    ['DNK', 'Danmark'],
    ['FIN', 'Finland'],
    ['ISL', 'Island'],
    ['DEU', 'Tyskland'],
    ['OTHER', 'Resten av EU/EØS'],
  ];

  // Each list on the page. parse() returns the value to save, or throws an Error with a message to show.
  const LISTS = {
    websites: { split: /[\s,;]+/, parse: parseUrl, label: (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, '') },
    included: { split: /[,;\n]+/, parse: (text) => parseWord(text, 'excluded', 'Ord som utelukkes'), label: (word) => word },
    excluded: { split: /[,;\n]+/, parse: (text) => parseWord(text, 'included', 'Nøkkelord'), label: (word) => word },
    cpv: { split: /[\s,;]+/, parse: parseCpv, label: (code) => (CPV_NAMES.has(code) ? `${code} ${CPV_NAMES.get(code)}` : code) },
  };

  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  function parseWord(text, otherList, otherName) {
    const word = text.replace(/\s+/g, ' ');
    if (word.length < 2) throw new Error('Ordet må ha minst to tegn.');
    if (word.length > 80) throw new Error('Ordet er for langt. Bruk maks 80 tegn.');
    if (Store.profile()[otherList].some((other) => same(other, word))) {
      throw new Error(`«${word}» ligger allerede i «${otherName}».`);
    }
    return word;
  }

  function parseCpv(text) {
    const match = text.match(/^(\d{8})(-\d)?$/); // the check digit after the dash is not needed
    if (!match) throw new Error(`«${text}» er ikke en CPV-kode. Den skal ha åtte sifre, for eksempel 72000000.`);
    return match[1];
  }

  function parseUrl(text) {
    let url = null;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    } catch (err) { /* handled below */ }
    if (!url || !['http:', 'https:'].includes(url.protocol) || !/\.[a-z]{2,}$/i.test(url.hostname) || url.username) {
      throw new Error(`«${text}» er ikke en gyldig nettadresse.`);
    }
    return url.origin + url.pathname;
  }

  // ---------- Lists ----------

  function showMessage(name, text) {
    $(`${name}-message`).textContent = text;
  }

  // Adds one or more items to a list. Returns a message if something is wrong, otherwise ''.
  function add(name, text) {
    const list = LISTS[name];
    const parts = text.split(list.split).map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return 'Skriv inn et ord først.';
    const before = Store.profile()[name];
    const items = [...before];
    try {
      parts.map(list.parse).forEach((item) => {
        if (!items.some((other) => same(other, item))) items.push(item);
      });
    } catch (err) {
      return err.message;
    }
    if (items.length > before.length) Store.saveProfile({ [name]: items });
    showMessage(name, items.length > before.length ? '' : 'Ligger allerede i listen.');
    renderList(name);
    return '';
  }

  // Used by the forms. Returns true when the input can be cleared.
  function addItems(name, text) {
    if (!text.trim()) return false;
    const error = add(name, text);
    if (error) showMessage(name, error);
    return !error;
  }

  function removeItem(name, item) {
    Store.saveProfile({ [name]: Store.profile()[name].filter((other) => other !== item) });
    showMessage(name, '');
    renderList(name);
    $(`${name}-input`).focus();
  }

  function renderList(name) {
    const items = Store.profile()[name];
    const box = $(`${name}-list`);
    box.replaceChildren(...items.map((item) => {
      const label = LISTS[name].label(item);
      const tag = el('span', 'tag word', label);
      tag.dataset.kind = name;
      const remove = el('button', 'word-remove', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Fjern ${label}`);
      remove.addEventListener('click', () => removeItem(name, item));
      tag.append(remove);
      return tag;
    }));
    if (!items.length) box.append(el('span', 'placeholder', 'Ingen lagt til ennå.'));
    if (name === 'cpv') renderCpvSuggestions(items);
  }

  function renderCpvSuggestions(chosen) {
    const codes = [...CPV_NAMES.keys()].slice(0, CPV_COMMON).filter((code) => !chosen.includes(code));
    $('cpv-suggestions').replaceChildren(...codes.map((code) => {
      const button = el('button', 'chip', `+ ${LISTS.cpv.label(code)}`);
      button.type = 'button';
      button.addEventListener('click', () => addItems('cpv', code));
      return button;
    }));
    $('cpv-suggestions-label').hidden = codes.length === 0;
  }

  // ---------- Countries ----------

  function renderCountries() {
    const { countries } = Store.profile();
    $('countries').replaceChildren(...COUNTRIES.map(([code, name]) => {
      const label = el('label', 'check');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = countries.includes(code);
      box.addEventListener('change', () => {
        const chosen = Store.profile().countries.filter((other) => other !== code);
        if (box.checked) chosen.push(code);
        if (!chosen.length) {
          box.checked = true;
          $('countries-message').textContent = 'Velg minst ett land.';
          return;
        }
        $('countries-message').textContent = '';
        Store.saveProfile({ countries: chosen });
      });
      label.append(box, name);
      return label;
    }));
  }

  // ---------- Email ----------

  function renderEmail() {
    const { emailFrequency = 'daily', emailDay = '1' } = Store.settings();
    $('email-frequency').value = emailFrequency;
    $('email-day').value = emailDay;
    $('email-day-label').hidden = emailFrequency !== 'weekly';
  }

  async function sendTestEmail() {
    const show = (text, isError = false) => {
      $('email-message').textContent = text;
      $('email-message').className = isError ? 'form-message' : 'hint';
    };
    if (!Script.url()) {
      show('Koble til Apps Script først, med «Analyser nettsider» øverst på siden.', true);
      return;
    }
    $('email-test').disabled = true;
    show('Sender…');
    try {
      await Script.call('testmail', { spreadsheetId: Store.spreadsheetId() });
      show(`Sendt til ${Auth.email()}. Finner du den ikke, så se i søppelposten.`);
    } catch (err) {
      show(err.message, true);
    } finally {
      $('email-test').disabled = false;
    }
  }

  function saveEmail() {
    Store.saveSettings({ emailFrequency: $('email-frequency').value, emailDay: $('email-day').value });
    renderEmail();
  }

  return {
    add,

    init() {
      Object.keys(LISTS).forEach((name) => {
        $(`${name}-form`).addEventListener('submit', (event) => {
          event.preventDefault();
          const input = $(`${name}-input`);
          if (addItems(name, input.value)) input.value = '';
          input.focus();
        });
      });
      $('email-frequency').addEventListener('change', saveEmail);
      $('email-day').addEventListener('change', saveEmail);
      $('email-test').addEventListener('click', sendTestEmail);
      $('about-company').addEventListener('input', () => Store.saveSettings({ omBedriften: $('about-company').value }));
    },

    render() {
      Object.keys(LISTS).forEach(renderList);
      renderCountries();
      renderEmail();
      // Do not replace the text while you are writing it
      if (document.activeElement !== $('about-company')) $('about-company').value = Store.settings().omBedriften || '';
    },
  };
})();
