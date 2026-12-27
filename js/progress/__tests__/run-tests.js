// Node tests for js/progress.js, with a fake localStorage.
'use strict';
const assert = require('assert');

const KEY = 'wanikanji.v1';
let stored = null; // the main record
let side = {};     // every other key
let blocked = false;
global.localStorage = {
  getItem(k) { if (blocked) throw new Error('blocked'); return k === KEY ? stored : k in side ? side[k] : null; },
  setItem(k, v) { if (blocked) throw new Error('quota'); if (k === KEY) stored = v; else side[k] = v; },
};
const Progress = require('../../progress.js').Progress; // attaches to module.exports under Node

let pass = 0, fail = 0;
function test(name, fn) {
  stored = null; side = {}; blocked = false; Progress.reset();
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

// --- memory aids and writing records: separate storage ---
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

test('notes and writing never touch the SRS record', () => {
  Progress.setItem('k:休', { stage: 3 });
  const before = stored;
  Progress.setNote('k:休', 'x');
  Progress.setWriting('k:休', { seen: 1, ok: 1, last: 5, lastOk: true });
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

test('reset clears writing records and keeps notes', () => {
  Progress.setNote('k:休', 'x');
  Progress.setWriting('k:休', { seen: 1, ok: 0, last: 5, lastOk: false });
  Progress.reset();
  assert.deepStrictEqual(Progress.writing(), {});
  assert.strictEqual(Progress.note('k:休'), 'x');
});

test('old progress loads as before, with the new setting off', () => {
  stored = JSON.stringify({ items: { 'k:一': { stage: 4 } }, settings: { batchSize: 3 }, lifetime: { answered: 9, correct: 8 } });
  Progress.reload();
  assert.strictEqual(Progress.getItem('k:一').stage, 4);
  assert.strictEqual(Progress.settings().batchSize, 3);
  assert.strictEqual(Progress.settings().writingPractice, false);
  assert.strictEqual(Progress.lifetime().answered, 9);
  assert.strictEqual(Progress.note('k:一'), '');
  assert.deepStrictEqual(Progress.writing(), {});
});

test('damaged side records are ignored', () => {
  for (const bad of ['{', '[]', 'null', '"x"', '{"k:休":5}']) {
    side['wanikanji.notes.v1'] = bad;
    side['wanikanji.writing.v1'] = bad;
    assert.strictEqual(Progress.note('k:休'), '');
    assert.deepStrictEqual(Progress.writing(), {});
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

console.log(`progress: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
