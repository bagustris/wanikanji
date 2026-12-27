// localStorage persistence for WaniKanji. window.Progress.
(function (root) {
  'use strict';
  const KEY = 'wanikanji.v1';
  // Kept apart from KEY: an older version of the app still open in another tab
  // rewrites KEY with only the fields it knows, which would drop them.
  const NOTES_KEY = 'wanikanji.notes.v1'; // kanji id -> memory aid (text)
  const DEFAULT_SETTINGS = {
    showItemInfo: true,   // show example words + sentence after answering
    autoAdvance: false,   // advance automatically after a correct answer
    romajiInput: true,    // convert romaji -> hiragana in reading fields
    questionFilter: 'both', // which question types every quiz asks: 'both' | 'reading' | 'meaning'
    strictReadings: false, // grade readings only against the primary reading
    bypassSchedule: false, // treat all learned items as due (ignores SRS timing)
    batchSize: 5,         // items introduced per lesson batch
    unlockedLevel: 1,     // levels up to this one are open without passing the previous
    lessonLevel: null,    // when set, lessons are drawn only from this level
  };

  function load() {
    let raw;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) { raw = null; }
    const data = raw && typeof raw === 'object' ? raw : {};
    return {
      items: data.items || {},          // id -> SRS state
      settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
      lifetime: data.lifetime || { answered: 0, correct: 0 },
    };
  }

  let state = load();
  // True while memory holds changes storage doesn't (blocked or over quota).
  let unsaved = false;

  // Another tab wrote progress/settings: adopt it, so this tab's next save()
  // (which replaces the whole record) can't restore a stale snapshot over it.
  const changeListeners = [];
  if (typeof addEventListener === 'function' && typeof window !== 'undefined') {
    window.addEventListener('storage', e => {
      if (e.key !== KEY && e.key !== null) return;
      state = load();
      unsaved = false;
      changeListeners.forEach(fn => fn());
    });
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      unsaved = false;
    } catch (e) { unsaved = true; /* blocked or over quota: carry on in memory */ }
  }

  // A small id -> value record under its own key. Reads storage every time, so
  // a change made in another tab is never overwritten. If storage is blocked or
  // full, the record lives in memory for this visit and set() returns false.
  function sideStore(key, isValid) {
    let memory = null;
    const read = () => {
      if (memory) return memory;
      let raw;
      try { raw = JSON.parse(localStorage.getItem(key)); } catch (e) { raw = null; }
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      return Object.fromEntries(Object.entries(raw).filter(([, v]) => isValid(v)));
    };
    const write = (data) => {
      try {
        localStorage.setItem(key, JSON.stringify(data));
        memory = null;
      } catch (e) { memory = data; }
      return memory === null;
    };
    return {
      get: (id) => read()[id],
      set: (id, value) => write({ ...read(), [id]: value }),
      remove: (id) => { const data = { ...read() }; delete data[id]; return write(data); },
    };
  }
  const notes = sideStore(NOTES_KEY, v => typeof v === 'string' && v !== '');

  return (root.Progress = {
    all() { return state; },
    settings() { return state.settings; },
    setSetting(k, v) { state.settings[k] = v; save(); },
    getItem(id) { return state.items[id]; },
    setItem(id, s) { state.items[id] = s; save(); },
    hasItem(id) { return Object.prototype.hasOwnProperty.call(state.items, id); },
    items() { return state.items; },
    recordAnswer(correct) {
      state.lifetime.answered++;
      if (correct) state.lifetime.correct++;
      save();
    },
    lifetime() { return state.lifetime; },
    // The learner's own memory aids. Never part of the SRS record; an empty
    // text deletes the note. Returns false when it could not be stored.
    note(id) { return notes.get(id) || ''; },
    setNote(id, text) { return text ? notes.set(id, text) : notes.remove(id); },
    // Clears progress. Memory aids are the learner's own text, so they stay.
    reset() { state = { items: {}, settings: { ...DEFAULT_SETTINGS }, lifetime: { answered: 0, correct: 0 } }; save(); },
    // Re-read localStorage now: lets a quiz start from the latest settings even
    // if another tab's `storage` event hasn't been delivered yet. Skipped when
    // the last save failed, since storage is then older than memory and
    // reloading would discard this session's progress.
    reload() { if (!unsaved) state = load(); },
    // Called after another tab's write has been adopted (UI refresh hook).
    onExternalChange(fn) { changeListeners.push(fn); },
    save,
  });
})(typeof self !== 'undefined' ? self : this);
