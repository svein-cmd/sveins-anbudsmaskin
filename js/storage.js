// The data layer. The rest of the app only uses the functions returned at the bottom,
// so localStorage can be replaced with Google Sheets in phase 3 without changing app.js.
//
// Tenders (from the sources) and your own data (column, notes, checklist...) are kept apart.
// That way new fetches can never overwrite what you have written.

const Store = (() => {
  const KEY = 'am.userData'; // { [tenderId]: { status, order, result, notes, checklist, removed } }
  const SETTINGS_KEY = 'am.settings'; // { sort, emailFrequency, emailDay }

  function read(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch (err) {
      return {};
    }
  }

  return {
    // Returns every tender with your own data added. Removed tenders are only marked as removed,
    // so the next fetch does not bring them back as new.
    async load() {
      const userData = read(KEY);
      return SAMPLE_TENDERS.map((tender) => ({
        order: 0,
        result: null,
        notes: '',
        ...tender,
        checklist: tender.checklist.map((text) => ({ text, done: false })),
        ...userData[tender.id],
      })).filter((tender) => !tender.removed);
    },

    // changes: { [tenderId]: { field: value } }. Reads first, so changes from another tab are kept.
    async save(changes) {
      const userData = read(KEY);
      Object.entries(changes).forEach(([id, fields]) => {
        userData[id] = { ...userData[id], ...fields };
      });
      localStorage.setItem(KEY, JSON.stringify(userData));
    },

    loadSettings: () => read(SETTINGS_KEY),
    // Only changes the settings you pass in
    saveSettings: (changes) => localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...read(SETTINGS_KEY), ...changes })),

    async reset() {
      localStorage.removeItem(KEY);
      localStorage.removeItem(SETTINGS_KEY);
    },
  };
})();
