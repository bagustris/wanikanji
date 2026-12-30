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
      all: read,
      forget: () => { memory = null; }, // storage was replaced: read it again
      get: (id) => read()[id],
      set: (id, value) => write({ ...read(), [id]: value }),
      remove: (id) => { const data = { ...read() }; delete data[id]; return write(data); },
    };
  }
  const notes = sideStore(NOTES_KEY, v => typeof v === 'string' && v !== '');

  // ---- backup file ----
  // { app, format, savedAt, data: { "<localStorage key>": <parsed value> } }
  const APP = 'wanikanji', FORMAT = 1;
  const isRecord = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const isNumber = v => typeof v === 'number' && Number.isFinite(v);
  const isItemState = s => isRecord(s) && Number.isInteger(s.stage) && s.stage >= 1 && s.stage <= 9
    && (s.dueAt == null || isNumber(s.dueAt));
  const isSettings = v => isRecord(v) && Object.entries(DEFAULT_SETTINGS).every(([k, d]) =>
    v[k] === undefined || (d === null ? v[k] === null || isNumber(v[k]) : typeof v[k] === typeof d));
  const RECORDS = {
    [KEY]: v => isRecord(v) && isRecord(v.items) && Object.values(v.items).every(isItemState)
      && isSettings(v.settings) && isRecord(v.lifetime) && isNumber(v.lifetime.answered) && isNumber(v.lifetime.correct),
    [NOTES_KEY]: v => isRecord(v) && Object.values(v).every(text => typeof text === 'string'),
  };

  function makeBackup(now = new Date()) {
    return { app: APP, format: FORMAT, savedAt: now.toISOString(), data: { [KEY]: state, [NOTES_KEY]: notes.all() } };
  }

  // The parsed backup, or an Error that says what is wrong. Touches nothing.
  function readBackup(text) {
    let file;
    try { file = JSON.parse(text); } catch (e) { throw new Error('バックアップではないか、途中で切れています — Not a backup file, or it is cut off'); }
    if (!isRecord(file) || typeof file.app !== 'string' || !isRecord(file.data) || Number.isNaN(Date.parse(file.savedAt))) {
      throw new Error('バックアップファイルではありません — Not a backup file');
    }
    if (file.app !== APP) throw new Error(`別のアプリのバックアップです — This is a backup of another app (${file.app})`);
    if (file.format !== FORMAT || Object.keys(file.data).some(key => !Object.hasOwn(RECORDS, key))) {
      throw new Error('新しいバージョンのバックアップです。先にアプリを更新してください — Made by a newer version: update the app first');
    }
    if (!Object.entries(RECORDS).every(([key, isValid]) => isValid(file.data[key]))) {
      throw new Error('バックアップファイルが壊れています — This backup file is damaged');
    }
    return file;
  }

  const count = (record, noteRecord) => ({ items: Object.keys(record.items).length, notes: Object.keys(noteRecord).length });

  // Replaces everything with the backup and keeps what was there under
  // "<key>.before-restore". All or nothing: if storage is full or blocked,
  // every key goes back to what it was, newest change first so it always fits,
  // and the result is false.
  function restoreBackup(file) {
    const undo = [];
    const put = (key, value) => {
      const old = localStorage.getItem(key);
      localStorage.setItem(key, value);
      undo.unshift(() => (old === null ? localStorage.removeItem(key) : localStorage.setItem(key, old)));
    };
    try {
      const current = { [KEY]: unsaved ? JSON.stringify(state) : localStorage.getItem(KEY), [NOTES_KEY]: JSON.stringify(notes.all()) };
      for (const key of Object.keys(RECORDS)) if (current[key] !== null) put(`${key}.before-restore`, current[key]);
      for (const key of Object.keys(RECORDS)) put(key, JSON.stringify(file.data[key]));
    } catch (e) {
      undo.forEach(step => step());
      return false;
    }
    notes.forget();
    state = load();
    unsaved = false;
    return true;
  }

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
    makeBackup, readBackup, restoreBackup,
    // How many items and memory aids are here now, or in a backup.
    counts(file) { return file ? count(file.data[KEY], file.data[NOTES_KEY]) : count(state, notes.all()); },
    // Did the last save fail? Progress then lives in this open page only.
    isUnsaved() { return unsaved; },
    // Called after another tab's write has been adopted (UI refresh hook).
    onExternalChange(fn) { changeListeners.push(fn); },
    save,
  });
})(typeof self !== 'undefined' ? self : this);
