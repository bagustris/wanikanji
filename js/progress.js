// localStorage persistence for WaniKanji. window.Progress.
(function (root) {
  'use strict';
  const KEY = 'wanikanji.v1';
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
