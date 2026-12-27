// Node tests for js/notes.js (text rules; the editor itself is browser-only).
'use strict';
const assert = require('assert');
const Notes = require('../../notes.js');

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.error(`FAIL ${name}: ${e.message}`); } }

test('clean keeps one trimmed line', () => {
  assert.strictEqual(Notes.clean('  a person\n\tby a　tree \u2028'), 'a person by a tree');
  for (const empty of ['', '  \n', null, undefined]) assert.strictEqual(Notes.clean(empty), '');
});
test('clean keeps markup as plain text', () => {
  assert.strictEqual(Notes.clean('<img src=x onerror=alert(1)> & "人"'), '<img src=x onerror=alert(1)> & "人"');
});
test('clean caps the length without splitting a character', () => {
  const long = Notes.clean('𠮟'.repeat(300));
  assert.strictEqual([...long].length, Notes.MAX_LENGTH);
  assert.ok([...long].every(ch => ch === '𠮟'));
});

test('a note is never shown while a question of its kanji is pending', () => {
  for (const erred of [true, false]) for (const note of ['rest', '']) {
    assert.strictEqual(Notes.showInQuiz({ type: 'kanji', resolved: false, erred, note }), false);
  }
});
test('once settled: shown when it exists, offered after a miss', () => {
  const show = (erred, note, type = 'kanji') => Notes.showInQuiz({ type, resolved: true, erred, note });
  assert.strictEqual(show(false, 'rest'), true);
  assert.strictEqual(show(true, 'rest'), true);
  assert.strictEqual(show(true, ''), true);
  assert.strictEqual(show(false, ''), false);
  assert.strictEqual(show(true, '', 'vocab'), false);
  assert.strictEqual(show(true, '', 'sentence'), false);
});

test('parts: known shapes only, approximate ones marked, gaps admitted', () => {
  const leader = { glyph: '亻', name: 'Leader' }, tree = { glyph: '木', name: 'Tree' };
  assert.strictEqual(Notes.partsLine([leader, tree], 2), 'Parts: 亻 Leader ＋ 木 Tree');
  assert.strictEqual(Notes.partsLine([{ ...tree, uncertain: true }], 1), 'Parts: ~木 Tree');
  assert.strictEqual(Notes.partsLine([tree], 2), 'Parts: 木 Tree (some have no symbol)');
  assert.strictEqual(Notes.partsLine([], 2), '');
});

console.log(`notes: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
