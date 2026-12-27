// Node tests for js/sentence-practice.js, on small cases and on the real data.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const S = require('../../sentence-practice.js');
const G = require('../../grading.js');
const Kana = require('../../kana.js');
const { Data } = require('../../data.js');

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.error(`FAIL ${name}: ${e.message}`); } }

const root = path.join(__dirname, '../../..');
global.fetch = async p => ({ json: async () => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')) });

const kanji = (char, sentence, acceptReadings = []) => ({ id: 'k:' + char, char, level: 1, acceptReadings, sentence });
const box = { sentence: 'はこに入れる。', translation: 'I put it into the box.', target: '入れる', reading: 'いれる', gloss: 'put in' };
const all = () => true;
// What the quiz does with a typed answer.
const verdict = (item, typed) => {
  const p = S.readingPrompt(item);
  return G.classifyReading(Kana.toHiragana(typed), p.accept, p.others);
};

test('readings fit the okurigana', () => {
  assert.ok(S.readingFits('入れる', 'いれる'));
  assert.ok(S.readingFits('バス停', 'ばすてい'));
  assert.ok(S.readingFits('学校', 'がっこう'));
  assert.ok(!S.readingFits('入れる', 'いる'));
  assert.ok(!S.readingFits('一つ', 'いち'));
});

test('missing, ambiguous or answer-revealing examples are skipped', () => {
  assert.ok(S.isUsable(kanji('入', box)));
  for (const bad of [
    null,
    { sentence: 'はこに入れる。', translation: 'old data without a target' },
    { ...box, sentence: '入れるか入れるか。' },           // twice: which one?
    { ...box, sentence: 'はこにいれる。' },               // target not there
    { ...box, sentence: 'はこに入れる（いれる）。' },     // reading printed
    { ...box, reading: '' }, { ...box, reading: 'ireru' }, { ...box, reading: 'いる' },
  ]) assert.ok(!S.isUsable(kanji('入', bad)), JSON.stringify(bad));
  assert.ok(!S.isUsable(kanji('木', box)), 'target without this kanji');
});

test('only learned kanji, with every kanji of the word learned', () => {
  const school = { sentence: '学校へ行く。', target: '学校', reading: 'がっこう', gloss: 'school', translation: '' };
  const items = [kanji('学', school), kanji('校', school), kanji('入', box)];
  const ids = known => S.itemsFor(items, id => known.includes(id)).map(i => i.id);
  assert.deepStrictEqual(ids([]), []);
  assert.deepStrictEqual(ids(['k:学']), []);
  assert.deepStrictEqual(ids(['k:学', 'k:校']), ['s:学']); // the shared sentence once
  assert.deepStrictEqual(ids(['k:学', 'k:校', 'k:入']), ['s:学', 's:入']);
});

test('typed answers: romaji, kana, okurigana, compounds', () => {
  const [item] = S.itemsFor([kanji('入', box, ['にゅう', 'い', 'はい', 'いれる', 'はいる'])], all);
  for (const ok of ['ireru', 'いれる', 'IRERU']) assert.strictEqual(verdict(item, ok), 'correct', ok);
  assert.strictEqual(verdict(item, 'i'), 'off-prompt');     // the kanji alone
  assert.strictEqual(verdict(item, 'nyuu'), 'off-prompt');  // a real reading, not here
  assert.strictEqual(verdict(item, 'ueru'), 'wrong');
});

test('feedback on a real but different reading never gives the answer', () => {
  const angry = { sentence: '父が怒る。', target: '怒る', reading: 'おこる', gloss: 'get angry', translation: '', otherReadings: ['いかる'] };
  const [item] = S.itemsFor([kanji('怒', angry, ['ど', 'おこ', 'いか'])], all);
  const { others, note } = S.readingPrompt(item);
  assert.ok(others.includes('いかる') && others.includes('ど'));
  for (const r of others.filter(r => r !== 'おこ')) assert.ok(!note(r).includes('おこ'), note(r));
  assert.ok(note('いかる').includes('can be read いかる'));
  assert.ok(note('ど').includes('whole highlighted word'));
});

Data.load().then(() => {
  const kanjiItems = Data.items.filter(i => i.type === 'kanji');
  const items = S.itemsFor(kanjiItems, all);

  test('real data: nearly every sentence is usable', () => assert.ok(items.length > 1800, String(items.length)));
  test('real data: ids are unique and match no SRS item', () => {
    assert.strictEqual(new Set(items.map(i => i.id)).size, items.length);
    assert.ok(items.every(i => !Data.byId[i.id]));
  });
  test('real data: the reading is accepted and not on screen before the answer', () => {
    for (const item of items) {
      const { before, target, after } = S.split(item);
      assert.strictEqual(before + target + after, item.sentence.sentence);
      assert.strictEqual(verdict(item, item.sentence.reading), 'correct', target);
      assert.ok(!(before + '|' + after).includes(item.sentence.reading), target);
    }
  });
  test('real data: no other reading is both accepted and refused', () => {
    for (const item of items) {
      const { others, note } = S.readingPrompt(item);
      for (const r of others) assert.ok(note(r), `${item.glyph} ${r}`);
    }
  });

  console.log(`sentence practice: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
});
