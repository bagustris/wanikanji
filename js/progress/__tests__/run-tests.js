// Node tests for js/progress.js, with a fake localStorage.
'use strict';
const assert = require('assert');

let stored = null;
let blocked = false;
global.localStorage = {
  getItem() { if (blocked) throw new Error('blocked'); return stored; },
  setItem(k, v) { if (blocked) throw new Error('quota'); stored = v; },
};
const Progress = require('../../progress.js').Progress; // attaches to module.exports under Node

let pass = 0, fail = 0;
function test(name, fn) {
  stored = null; blocked = false; Progress.reset();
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

console.log(`progress: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
