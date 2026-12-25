// The data layer: Google Sheets. The rest of the app only uses the functions at the bottom.
//
// Apps Script writes the tenders to "Anbud" and the result of the last fetch to "Status".
// The app only reads those two. Your own data (column, notes, checklist...) is kept apart from
// them, so new fetches can never overwrite what you have written.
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
  // Written by Apps Script (see writeTenders, writeStatus and saveAssessment in apps-script/Code.gs)
  const SCRIPT_TABS = {
    Anbud: ['id', 'tittel', 'oppdragsgiver', 'frist', 'poeng', 'data'],
    Status: ['navn', 'verdi'],
    Vurderinger: ['id', 'tittel', 'data'],
  };
  // The search profile is saved as lists in "Innstillinger": { name in the app: name in the sheet }
  const PROFILE_NAMES = {
    websites: 'nettsider', included: 'nokkelord', excluded: 'utelukk', cpv: 'cpv', countries: 'land',
  };
  const STATUSES = ['new', 'bidding', 'submitted', 'finished'];

  let spreadsheetId = null;
  let userData = {}; // { [tenderId]: { status, order, result, notes, checklist, removed } }
  let tenderRows = []; // the tenders as Apps Script saved them
  let assessments = {}; // { [tenderId]: the AI assessment }
  let fetchStatus = null; // { fetchedAt, added, total, isLimited, errors: { [source]: message } }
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
    const sheets = Object.entries({ ...TABS, ...SCRIPT_TABS }).map(([title, columns]) => ({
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

  // Spreadsheets made by an older version of the app do not have all the tabs
  async function addMissingTabs() {
    const file = await api(`${SHEETS_API}/${spreadsheetId}?fields=sheets.properties.title`);
    const titles = file.sheets.map((sheet) => sheet.properties.title);
    const missing = Object.keys(SCRIPT_TABS).filter((title) => !titles.includes(title));
    if (!missing.length) return;
    await post(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, {
      requests: missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })),
    });
    await post(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, {
      valueInputOption: 'RAW', data: missing.map((title) => ({ range: `${title}!A1`, values: [SCRIPT_TABS[title]] })),
    });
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

  function parseObject(text) {
    try {
      const value = JSON.parse(text);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch (err) {
      return null;
    }
  }

  // Days from today, by the calendar in Norway. The date is a day (2027-01-31) or a point in time.
  const norwegianDay = (date) => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });
  function daysFromToday(text) {
    const date = new Date(text);
    if (!text || Number.isNaN(date.getTime())) return null;
    const day = /^\d{4}-\d\d-\d\d$/.test(text) ? text : norwegianDay(date);
    return Math.round((Date.parse(day) - Date.parse(norwegianDay(new Date()))) / (24 * 60 * 60 * 1000));
  }

  const list = (value) => (Array.isArray(value) ? value.map(String) : []);

  // Turn a saved tender into what the board needs. Rows that make no sense are left out.
  function toTender(row) {
    const saved = parseObject(row.data);
    if (!saved || !saved.id || !saved.title) return null;
    return {
      status: 'new',
      order: 0,
      result: null,
      notes: '',
      checklist: [],
      id: String(saved.id),
      title: String(saved.title),
      buyer: String(saved.buyer || 'Ukjent oppdragsgiver'),
      place: String(saved.place || ''),
      country: String(saved.country || ''),
      value: Number.isFinite(saved.value) ? saved.value : null,
      isApproximate: saved.isApproximate === true,
      score: Number(saved.score) || 0,
      matches: list(saved.matches),
      description: String(saved.description || ''),
      deadline: saved.deadline ? String(saved.deadline) : null,
      deadlineInDays: daysFromToday(saved.deadline),
      deadlineType: String(saved.deadlineType || 'unknown'),
      published: String(saved.published || ''),
      publishedDaysAgo: -(daysFromToday(saved.published) || 0),
      doffinId: saved.doffinId ? String(saved.doffinId) : null,
      tedId: saved.tedId ? String(saved.tedId) : null,
      source: [saved.doffinId && 'Doffin', saved.tedId && 'TED'].filter(Boolean).join(' + '),
    };
  }

  function toAssessment(saved) {
    if (!saved || !saved.fit) return null;
    return {
      fit: String(saved.fit),
      fitReason: String(saved.fitReason || ''),
      summary: String(saved.summary || ''),
      requirements: list(saved.requirements),
      strengths: list(saved.strengths),
      risks: list(saved.risks),
      checkFirst: list(saved.checkFirst),
      madeAt: String(saved.madeAt || ''),
      isComplete: saved.isComplete === true,
    };
  }

  async function readAll() {
    const [dataRows, settingRows, savedTenders, statusRows, assessmentRows] = await readTabs(['MineData', 'Innstillinger', 'Anbud', 'Status', 'Vurderinger']);
    tenderRows = rowsToObjects(savedTenders).map(toTender).filter(Boolean);
    const statusRow = rowsToObjects(statusRows).find((row) => row.navn === 'henting');
    fetchStatus = statusRow ? parseObject(statusRow.verdi) : null;
    assessments = {};
    rowsToObjects(assessmentRows).forEach((row) => {
      const assessment = toAssessment(parseObject(row.data));
      if (row.id && assessment) assessments[row.id] = assessment;
    });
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
      await addMissingTabs();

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
      return tenderRows
        .map((tender) => ({ ...tender, ...userData[tender.id] }))
        .filter((tender) => !tender.removed)
        // New tenders you never got to are hidden when the deadline has passed, unless you made notes
        .filter((tender) => tender.status !== 'new' || tender.deadlineInDays === null || tender.deadlineInDays >= 0
          || tender.notes || tender.checklist.length);
    },

    fetchStatus: () => fetchStatus,

    // The AI assessment of a tender, or null. Apps Script has saved it in the spreadsheet already.
    assessment: (id) => assessments[id] || null,
    setAssessment(id, saved) {
      const assessment = toAssessment(saved);
      if (assessment) assessments[id] = assessment;
    },

    spreadsheetId: () => spreadsheetId,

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
