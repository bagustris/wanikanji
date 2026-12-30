// Node tests for js/progress.js, with a fake localStorage.
'use strict';
const assert = require('assert');

const KEY = 'wanikanji.v1';
let stored = null; // the main record
let side = {};     // every other key
let blocked = false;
let room = Infinity; // how many characters storage holds
global.localStorage = {
  getItem(k) { if (blocked) throw new Error('blocked'); return k === KEY ? stored : k in side ? side[k] : null; },
  setItem(k, v) {
    const others = Object.entries({ ...side, [KEY]: stored || '' }).filter(([key]) => key !== k);
    if (blocked || others.reduce((sum, [, text]) => sum + text.length, v.length) > room) throw new Error('quota');
    if (k === KEY) stored = v; else side[k] = v;
  },
  removeItem(k) { if (blocked) throw new Error('blocked'); if (k === KEY) stored = null; else delete side[k]; },
};
const SRS = require('../../srs.js');
const Progress = require('../../progress.js').Progress; // attaches to module.exports under Node

let pass = 0, fail = 0;
function test(name, fn) {
  stored = null; side = {}; blocked = false; room = Infinity; Progress.reset();
  try { fn(); pass++; } catch (e) { fail++; console.error(`FAIL ${name}: ${e.message}`); }
}
const otherTabSets = (filter) => {
  const d = JSON.parse(stored);
  d.settings.questionFilter = filter;
  stored = JSON.stringify(d);
};

test('reload adopts what another tab saved', () => {
  otherTabSets('reading');
  Progress.reload();
  assert.strictEqual(Progress.settings().questionFilter, 'reading');
});

test('reload keeps in-memory progress when the last save failed', () => {
  blocked = true;
  Progress.setItem('k1', { stage: 1 });
  Progress.setSetting('questionFilter', 'reading');
  Progress.reload();
  assert.ok(Progress.hasItem('k1'));
  assert.strictEqual(Progress.settings().questionFilter, 'reading');
});

test('over quota: readable but older storage does not replace memory', () => {
  blocked = true;
  Progress.setItem('k1', { stage: 1 });
  blocked = false; // reads work again, but storage still lacks k1
  Progress.reload();
  assert.ok(Progress.hasItem('k1'));
});

test('reload resumes once a later save succeeds', () => {
  blocked = true;
  Progress.setItem('k1', { stage: 1 });
  blocked = false;
  Progress.setItem('k2', { stage: 1 });
  otherTabSets('meaning');
  Progress.reload();
  assert.ok(Progress.hasItem('k1') && Progress.hasItem('k2'));
  assert.strictEqual(Progress.settings().questionFilter, 'meaning');
});

// --- memory aids: separate storage ---
test('notes: create, edit, delete', () => {
  assert.strictEqual(Progress.note('k:休'), '');
  assert.ok(Progress.setNote('k:休', 'person by a tree'));
  assert.strictEqual(Progress.note('k:休'), 'person by a tree');
  Progress.setNote('k:休', 'resting');
  assert.strictEqual(Progress.note('k:休'), 'resting');
  Progress.setNote('k:休', '');
  assert.strictEqual(Progress.note('k:休'), '');
  assert.strictEqual(side['wanikanji.notes.v1'], '{}');
});

test('notes never touch the SRS record', () => {
  Progress.setItem('k:休', { stage: 3 });
  const before = stored;
  Progress.setNote('k:休', 'x');
  assert.strictEqual(stored, before);
});

test('an older version rewriting the main record keeps the notes', () => {
  Progress.setNote('k:休', 'x');
  stored = JSON.stringify({ items: {}, settings: {}, lifetime: { answered: 0, correct: 0 } });
  Progress.reload();
  assert.strictEqual(Progress.note('k:休'), 'x');
});

test('a note saved in another tab is not overwritten', () => {
  Progress.setNote('k:休', 'x');
  side['wanikanji.notes.v1'] = JSON.stringify({ 'k:休': 'x', 'k:木': 'other tab' });
  Progress.setNote('k:林', 'y');
  assert.strictEqual(Progress.note('k:木'), 'other tab');
});

test('reset keeps notes', () => {
  Progress.setNote('k:休', 'x');
  Progress.reset();
  assert.strictEqual(Progress.note('k:休'), 'x');
});

test('old progress loads as before', () => {
  stored = JSON.stringify({ items: { 'k:一': { stage: 4 } }, settings: { batchSize: 3 }, lifetime: { answered: 9, correct: 8 } });
  Progress.reload();
  assert.strictEqual(Progress.getItem('k:一').stage, 4);
  assert.strictEqual(Progress.settings().batchSize, 3);
  assert.strictEqual(Progress.lifetime().answered, 9);
  assert.strictEqual(Progress.note('k:一'), '');
});

test('a damaged notes record is ignored', () => {
  for (const bad of ['{', '[]', 'null', '"x"', '{"k:休":5}']) {
    side['wanikanji.notes.v1'] = bad;
    assert.strictEqual(Progress.note('k:休'), '');
  }
});

test('blocked storage: the note stays for this visit and the caller is told', () => {
  blocked = true;
  assert.strictEqual(Progress.setNote('k:休', 'x'), false);
  assert.strictEqual(Progress.note('k:休'), 'x');
  blocked = false;
  assert.ok(Progress.setNote('k:木', 'y'));
  assert.deepStrictEqual(JSON.parse(side['wanikanji.notes.v1']), { 'k:休': 'x', 'k:木': 'y' });
});

// --- backup file ---
const NOTES = 'wanikanji.notes.v1';
// Learned items in every stage, a setting and a memory aid.
function fill(...ids) {
  ids.forEach((id, n) => {
    let s = SRS.newItem(1e12, ['reading'], n % 2 === 0);
    for (let i = 0; i < n; i++) s = SRS.applyReview(s, 0, 1e12 + i, ['reading', 'meaning']);
    Progress.setItem(id, n === 2 ? SRS.practiceMiss(s, 1e12) : s);
  });
  Progress.setSetting('batchSize', 10);
  Progress.recordAnswer(true);
  Progress.setNote(ids[0], 'note of ' + ids[0]);
}
const NINE = ['k:一', 'k:二', 'k:三', 'v:四つ', 'v:五つ', 'k:六', 'k:七', 'k:八', 'k:九'];
const everything = () => JSON.stringify([stored, side, Progress.all(), NINE.concat('k:木').map(id => Progress.note(id))]);

test('backup: saved and restored without a change', () => {
  fill(...NINE);
  const before = everything();
  const file = JSON.parse(JSON.stringify(Progress.makeBackup(new Date(5e12))));
  assert.deepStrictEqual([file.app, file.format, file.savedAt], ['wanikanji', 1, new Date(5e12).toISOString()]);
  assert.deepStrictEqual(Object.keys(file.data), [KEY, NOTES]);
  Progress.reset(); Progress.setNote(NINE[0], '');
  assert.notStrictEqual(everything(), before);
  assert.strictEqual(Progress.restoreBackup(Progress.readBackup(JSON.stringify(file))), true);
  assert.deepStrictEqual(Progress.all().items['k:九'].stage, 9);
  side = { [NOTES]: side[NOTES] }; // without the kept copies
  assert.strictEqual(everything(), before);
});

test('backup: what was replaced is kept once', () => {
  fill('k:木');
  const [old, oldNotes] = [stored, side[NOTES]];
  const file = JSON.stringify({ app: 'wanikanji', format: 1, savedAt: '2026-12-30T00:00:00Z',
    data: { [KEY]: { items: { 'k:一': { stage: 2, dueAt: 5 } }, settings: { batchSize: 3 }, lifetime: { answered: 1, correct: 1 } }, [NOTES]: {} } });
  const backup = Progress.readBackup(file);
  assert.deepStrictEqual(Progress.counts(backup), { items: 1, notes: 0 });
  assert.deepStrictEqual(Progress.counts(), { items: 1, notes: 1 });
  Progress.restoreBackup(backup);
  assert.strictEqual(side[KEY + '.before-restore'], old);
  assert.strictEqual(side[NOTES + '.before-restore'], oldNotes);
  assert.ok(!Progress.hasItem('k:木') && Progress.hasItem('k:一'));
  assert.strictEqual(Progress.note('k:木'), '');
  assert.strictEqual(Progress.settings().batchSize, 3);
  assert.strictEqual(Progress.settings().questionFilter, 'both'); // a setting the file doesn't have yet
});

test('backup: another file is refused and changes nothing', () => {
  fill(...NINE);
  const good = JSON.stringify(Progress.makeBackup());
  const change = (fn) => { const f = JSON.parse(good); fn(f); return JSON.stringify(f); };
  const before = everything();
  for (const [name, text, message] of [
    ['empty', '', /cut off/], ['truncated', good.slice(0, -20), /cut off/], ['text', 'hello', /cut off/],
    ['array', '[]', /Not a backup/], ['null', 'null', /Not a backup/], ['other JSON', '{"items":{}}', /Not a backup/],
    ['no date', change(f => { delete f.savedAt; }), /Not a backup/],
    ['another app', change(f => { f.app = 'kotoba'; }), /another app \(kotoba\)/],
    ['newer format', change(f => { f.format = 2; }), /newer version/],
    ['unknown key', change(f => { f.data['wanikanji.x.v1'] = {}; }), /newer version/],
    ['no progress', change(f => { delete f.data[KEY]; }), /damaged/], ['no notes', change(f => { delete f.data[NOTES]; }), /damaged/],
    ['items as a list', change(f => { f.data[KEY].items = []; }), /damaged/],
    ['no such stage', change(f => { f.data[KEY].items['k:一'].stage = 10; }), /damaged/],
    ['stage as text', change(f => { f.data[KEY].items['k:一'].stage = '3'; }), /damaged/],
    ['due as text', change(f => { f.data[KEY].items['k:一'].dueAt = 'soon'; }), /damaged/],
    ['setting of another kind', change(f => { f.data[KEY].settings.batchSize = 'ten'; }), /damaged/],
    ['no answer count', change(f => { delete f.data[KEY].lifetime; }), /damaged/],
    ['note as a number', change(f => { f.data[NOTES]['k:一'] = 5; }), /damaged/],
  ]) {
    assert.throws(() => Progress.readBackup(text), message, name);
    assert.strictEqual(everything(), before, name);
  }
});

test('backup: full storage puts everything back', () => {
  fill(...NINE);
  const file = Progress.readBackup(JSON.stringify(Progress.makeBackup()));
  Progress.reset(); fill('k:木', 'k:林');
  side['wanikanji.v1.before-restore'] = 'an earlier copy';
  const before = everything();
  const size = () => Object.values(side).reduce((sum, text) => sum + text.length, stored.length);
  let failed = 0;
  for (room = size(); !Progress.restoreBackup(file); room += 5) {
    failed++;
    assert.strictEqual(everything(), before, `room for ${room}`);
  }
  assert.ok(failed > 50, String(failed));
  assert.ok(Progress.hasItem('k:九') && !Progress.hasItem('k:木'));
});

test('backup: blocked storage changes nothing either', () => {
  fill('k:木');
  const file = Progress.readBackup(JSON.stringify(Progress.makeBackup()));
  Progress.setItem('k:林', SRS.newItem(1));
  blocked = true;
  assert.strictEqual(Progress.restoreBackup(file), false);
  assert.ok(Progress.hasItem('k:林'));
});

test('backup: progress that could not be saved is in the file and in the kept copy', () => {
  fill('k:木');
  blocked = true;
  Progress.setItem('k:林', SRS.newItem(1));
  assert.ok(Progress.isUnsaved());
  const file = JSON.parse(JSON.stringify(Progress.makeBackup()));
  assert.ok(file.data[KEY].items['k:林']);
  blocked = false;
  assert.ok(Progress.restoreBackup(file) && !Progress.isUnsaved());
  assert.ok(JSON.parse(side[KEY + '.before-restore']).items['k:林']);
});

console.log(`progress: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
