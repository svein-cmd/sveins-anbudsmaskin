// The data layer: Google Sheets. The rest of the app only uses the functions at the bottom.
//
// Tenders (from the sources) and your own data (column, notes, checklist...) are kept apart.
// That way new fetches can never overwrite what you have written.
//
// The spreadsheet has one row per tender in "MineData" and one row per setting in "Innstillinger".
// A save reads the tab first and only writes the rows that changed, so changes made on
// another device are kept. Changes wait in localStorage until Google has confirmed them.

const Store = (() => {
  const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
  const DRIVE_API = 'https://www.googleapis.com/drive/v3';
  const SPREADSHEET_ID_KEY = 'am.spreadsheetId';
  const UNSAVED_KEY = 'am.unsaved';
  const SAVE_DELAY_MS = 800; // wait for a short pause in the typing before saving

  // The first column is the key of the row
  const TABS = {
    MineData: ['id', 'status', 'order', 'result', 'notes', 'checklist', 'removed'],
    Innstillinger: ['navn', 'verdi'],
  };
  // The search profile is saved as lists in "Innstillinger": { name in the app: name in the sheet }
  const PROFILE_NAMES = {
    websites: 'nettsider', included: 'nokkelord', excluded: 'utelukk', cpv: 'cpv', countries: 'land',
  };
  const STATUSES = ['new', 'bidding', 'submitted', 'finished'];

  let spreadsheetId = null;
  let userData = {}; // { [tenderId]: { status, order, result, notes, checklist, removed } }
  let settings = {}; // { sort, emailFrequency, emailDay, and the search profile }
  let pending = emptyChanges(); // not sent yet
  let sending = emptyChanges(); // being sent right now
  let timer = null;
  let running = null;
  let onStatus = () => {};

  // ---------- Unsaved changes: { [tab]: { [rowKey]: { column: value } } } ----------

  function emptyChanges() {
    return { MineData: {}, Innstillinger: {} };
  }

  function isEmpty(changes) {
    return Object.values(changes).every((rows) => Object.keys(rows).length === 0);
  }

  // Combine two sets of changes. The newest wins.
  function merge(older, newer) {
    const result = emptyChanges();
    Object.keys(result).forEach((tab) => {
      [older, newer].forEach((changes) => Object.entries(changes[tab] || {}).forEach(([key, fields]) => {
        result[tab][key] = { ...result[tab][key], ...fields };
      }));
    });
    return result;
  }

  function keepUnsaved() {
    const unsaved = merge(sending, pending);
    try {
      if (isEmpty(unsaved)) localStorage.removeItem(UNSAVED_KEY);
      else localStorage.setItem(UNSAVED_KEY, JSON.stringify(unsaved));
    } catch (err) { /* only a safety net: the changes are still sent to Google */ }
  }

  function readObject(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch (err) {
      return {};
    }
  }

  // ---------- Talking to Google ----------

  async function api(url, options = {}, retried = false) {
    const token = await Auth.getToken();
    const response = await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (response.status === 401 && !retried) {
      Auth.forgetToken(); // the token was not accepted: get a new one and try once more
      return api(url, options, true);
    }
    if (!response.ok) {
      const err = new Error(`Google ${response.status}: ${(await response.text()).slice(0, 300)}`);
      err.status = response.status;
      throw err;
    }
    return response.json();
  }

  const post = (url, body) => api(url, { method: 'POST', body: JSON.stringify(body) });

  // ---------- Finding or creating the spreadsheet ----------

  async function stillExists(id) {
    try {
      return !(await api(`${DRIVE_API}/files/${id}?fields=id,trashed`)).trashed;
    } catch (err) {
      if (err.status === 404) return false;
      throw err;
    }
  }

  async function findSpreadsheet() {
    const name = CONFIG.SPREADSHEET_NAME.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const q = `name = '${name}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
    const result = await api(`${DRIVE_API}/files?q=${encodeURIComponent(q)}&orderBy=createdTime&fields=files(id)`);
    return result.files.length ? result.files[0].id : null;
  }

  async function createSpreadsheet() {
    // The header row is written here, in the same call, so the file is never half finished
    const sheets = Object.entries(TABS).map(([title, columns]) => ({
      properties: { title, gridProperties: { frozenRowCount: 1 } },
      data: [{
        rowData: [{
          values: columns.map((name) => ({
            userEnteredValue: { stringValue: name },
            userEnteredFormat: { textFormat: { bold: true } },
          })),
        }],
      }],
    }));
    return (await post(SHEETS_API, { properties: { title: CONFIG.SPREADSHEET_NAME }, sheets })).spreadsheetId;
  }

  // ---------- Reading ----------

  async function readTabs(tabs) {
    const ranges = tabs.map((tab) => `ranges=${encodeURIComponent(`${tab}!A1:Z`)}`).join('&');
    const data = await api(`${SHEETS_API}/${spreadsheetId}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`);
    return data.valueRanges.map((range) => range.values || []);
  }

  function rowsToObjects(rows) {
    const header = (rows[0] || []).map(String);
    return rows.slice(1).map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])));
  }

  // Turn a row into fields. Empty or invalid cells are left out, so the tender's own value is used.
  function rowToUserData(row) {
    const fields = {
      result: row.result ? String(row.result) : null,
      notes: String(row.notes),
      removed: String(row.removed).toUpperCase() === 'TRUE',
    };
    if (STATUSES.includes(row.status)) fields.status = row.status;
    if (row.order !== '' && Number.isFinite(Number(row.order))) fields.order = Number(row.order);
    try {
      const checklist = JSON.parse(row.checklist);
      if (Array.isArray(checklist)) {
        fields.checklist = checklist
          .filter((item) => item && typeof item === 'object')
          .map((item) => ({ text: String(item.text ?? ''), done: item.done === true }));
      }
    } catch (err) { /* empty cell */ }
    return fields;
  }

  async function readAll() {
    const [dataRows, settingRows] = await readTabs(['MineData', 'Innstillinger']);
    const unsaved = merge(sending, pending);
    userData = {};
    rowsToObjects(dataRows).filter((row) => row.id).forEach((row) => { userData[row.id] = rowToUserData(row); });
    settings = {};
    rowsToObjects(settingRows).filter((row) => row.navn).forEach((row) => { settings[row.navn] = String(row.verdi); });
    Object.entries(unsaved.MineData).forEach(([id, fields]) => { userData[id] = { ...userData[id], ...fields }; });
    Object.entries(unsaved.Innstillinger).forEach(([name, { verdi }]) => { settings[name] = verdi; });
  }

  // ---------- Writing ----------

  function toCell(value) {
    if (value === null || value === undefined) return '';
    return typeof value === 'object' ? JSON.stringify(value) : value;
  }

  async function writeTab(tab, changes) {
    const [rows] = await readTabs([tab]);
    const columns = TABS[tab];
    const header = (rows[0] || []).map(String);
    const missing = columns.filter((name) => !header.includes(name));
    const updates = [];
    if (missing.length) {
      header.push(...missing);
      updates.push({ range: `${tab}!A1`, values: [header] });
    }

    const keyIndex = header.indexOf(columns[0]);
    const newRows = [];
    Object.entries(changes).forEach(([key, fields]) => {
      const index = rows.findIndex((row, i) => i > 0 && String(row[keyIndex]) === key);
      const old = index > 0 ? rows[index] : [];
      const row = header.map((name, i) => (name in fields ? toCell(fields[name]) : old[i] ?? ''));
      row[keyIndex] = key;
      if (index > 0) updates.push({ range: `${tab}!A${index + 1}`, values: [row] });
      else newRows.push(row);
    });

    const base = `${SHEETS_API}/${spreadsheetId}/values`;
    if (updates.length) await post(`${base}:batchUpdate`, { valueInputOption: 'RAW', data: updates });
    if (newRows.length) {
      await post(`${base}/${encodeURIComponent(`${tab}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values: newRows });
    }
  }

  // Send everything that is waiting. Only one save runs at a time.
  function flush() {
    clearTimeout(timer);
    if (running) return running;
    if (isEmpty(pending)) return Promise.resolve();
    running = (async () => {
      onStatus('saving');
      try {
        while (!isEmpty(pending)) {
          sending = pending;
          pending = emptyChanges();
          for (const tab of Object.keys(TABS)) {
            if (Object.keys(sending[tab]).length) await writeTab(tab, sending[tab]);
          }
          sending = emptyChanges();
          keepUnsaved();
        }
        running = null;
        onStatus('saved');
      } catch (err) {
        console.error(err);
        pending = merge(sending, pending);
        sending = emptyChanges();
        running = null;
        onStatus('error', err);
      }
    })();
    return running;
  }

  function queue(tab, changes) {
    pending = merge(pending, { [tab]: changes });
    keepUnsaved();
    onStatus('saving');
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY_MS);
  }

  // ---------- Public functions ----------

  return {
    // Find the spreadsheet (or create it on first sign-in) and load your data
    async connect() {
      spreadsheetId = localStorage.getItem(SPREADSHEET_ID_KEY);
      if (spreadsheetId && !(await stillExists(spreadsheetId))) spreadsheetId = null;
      if (!spreadsheetId) spreadsheetId = await findSpreadsheet();
      if (!spreadsheetId) spreadsheetId = await createSpreadsheet();
      localStorage.setItem(SPREADSHEET_ID_KEY, spreadsheetId);

      // Changes that were not sent before the page was closed last time
      pending = merge(readObject(UNSAVED_KEY), pending);
      await readAll();
      flush();
    },

    // Get changes made on another device. Does nothing while there are unsaved changes here.
    async refresh() {
      if (!isEmpty(merge(sending, pending))) return false;
      await readAll();
      return true;
    },

    // Every tender with your own data added. Removed tenders are only marked as removed,
    // so the next fetch does not bring them back as new.
    tenders() {
      return SAMPLE_TENDERS.map((tender) => ({
        order: 0,
        result: null,
        notes: '',
        ...tender,
        checklist: tender.checklist.map((text) => ({ text, done: false })),
        ...userData[tender.id],
      })).filter((tender) => !tender.removed);
    },

    // changes: { [tenderId]: { field: value } }
    save(changes) {
      Object.entries(changes).forEach(([id, fields]) => { userData[id] = { ...userData[id], ...fields }; });
      queue('MineData', changes);
    },

    settings: () => ({ ...settings }),

    // Only changes the settings you pass in
    saveSettings(changes) {
      settings = { ...settings, ...changes };
      queue('Innstillinger', Object.fromEntries(Object.entries(changes).map(([name, verdi]) => [name, { verdi }])));
    },

    // The search profile: { websites, included, excluded, cpv, countries }, each a list of texts
    profile() {
      return Object.fromEntries(Object.entries(PROFILE_NAMES).map(([key, name]) => {
        let list = null;
        try { list = JSON.parse(settings[name]); } catch (err) { /* not set yet */ }
        if (!Array.isArray(list)) list = key === 'countries' ? ['NOR'] : [];
        return [key, list.map(String)];
      }));
    },

    // changes: { included: [...] }. Only the lists you pass in are changed.
    saveProfile(changes) {
      this.saveSettings(Object.fromEntries(Object.entries(changes)
        .map(([key, list]) => [PROFILE_NAMES[key], JSON.stringify(list)])));
    },

    flush,
    hasUnsaved: () => !isEmpty(merge(sending, pending)),
    onStatus(callback) { onStatus = callback; },
    spreadsheetUrl: () => `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,

    async whoAmI() {
      return (await api(`${DRIVE_API}/about?fields=user(emailAddress)`)).user.emailAddress;
    },

    // Forget everything this browser knows, when you sign out
    forget() {
      clearTimeout(timer);
      [SPREADSHEET_ID_KEY, UNSAVED_KEY].forEach((key) => localStorage.removeItem(key));
    },
  };
})();
