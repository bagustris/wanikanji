// Node tests for js/writing.js, on small cases and on the real data.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const W = require('../../writing.js');
const { Data } = require('../../data.js');

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.error(`FAIL ${name}: ${e.message}`); } }

const root = path.join(__dirname, '../../..');
const readJSON = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
global.fetch = async p => ({ json: async () => readJSON(p) });

test('card: nothing can be graded before the reveal', () => {
  const card = W.newCard(0);
  assert.strictEqual(W.grade(card, true, 1000), card);
  assert.strictEqual(W.reveal(card, 1000).state, 'revealed');
});
test('card: a double tap neither reveals the next card nor grades this one', () => {
  const card = W.newCard(1000);
  assert.strictEqual(W.reveal(card, 1100), card);
  const shown = W.reveal(card, 1400);
  assert.strictEqual(W.grade(shown, true, 1500), shown);
  assert.strictEqual(W.grade(shown, true, 1800).state, 'graded');
});
test('card: revealed once, graded once', () => {
  const shown = W.reveal(W.newCard(0), 1000);
  assert.strictEqual(W.reveal(shown, 2000), shown);
  const graded = W.grade(shown, false, 2000);
  assert.strictEqual(graded.ok, false);
  assert.strictEqual(W.grade(graded, true, 3000), graded);
});

test('stroke numbers do not overlap when strokes start together', () => {
  const [a, b] = W.numberSpots(['M20,30c1,1', 'M20.5,30.5c1,1']);
  assert.ok(Math.abs(a.x - b.x) >= 5 || Math.abs(a.y - b.y) >= 6, JSON.stringify([a, b]));
  assert.strictEqual(W.numberSpots(['bad'])[0], null);
});

test('records count tries and remember the last one', () => {
  const first = W.record(undefined, true, 10);
  assert.deepStrictEqual(first, { seen: 1, ok: 1, last: 10, lastOk: true });
  assert.deepStrictEqual(W.record(first, false, 20), { seen: 2, ok: 1, last: 20, lastOk: false });
});
test('next: missed last time, then never written, then the longest ago', () => {
  const items = ['recent', 'old', 'new', 'missed'].map(id => ({ id }));
  const records = {
    recent: { last: 90, lastOk: true }, old: { last: 10, lastOk: true }, missed: { last: 50, lastOk: false },
  };
  assert.deepStrictEqual(W.pick(items, records, () => 0.5).map(i => i.id), ['missed', 'new', 'old', 'recent']);
  assert.deepStrictEqual(W.pick(items, records, () => 0.5, 2).map(i => i.id), ['missed', 'new']);
});

const kanji = (char, meanings, on, kun, examples) => ({ id: 'k:' + char, char, meanings, readingsOn: on, readingsKun: kun, examples });
const prompt = (item, all) => W.promptFor(item, W.indexWords(all), all);

test('prompt: the kanji is blanked everywhere, "*" marks are dropped', () => {
  const k = kanji('時', ['Time'], ['じ'], ['とき'], [{ word: '*時々', reading: 'ときどき', gloss: 'sometimes (as in 時々)' }]);
  assert.deepStrictEqual(prompt(k, [k]).word, { text: '〇々', reading: 'ときどき', gloss: 'sometimes (as in 〇々)' });
});
test('prompt: a word only this kanji fits is preferred', () => {
  const hear = kanji('聞', ['Hear'], ['ぶん'], ['き'], [{ word: '聞く', reading: 'きく', gloss: 'hear' }, { word: '新聞', reading: 'しんぶん', gloss: 'newspaper' }]);
  const listen = kanji('聴', ['Listen'], ['ちょう'], ['き'], [{ word: '聴く', reading: 'きく', gloss: 'listen' }]);
  assert.strictEqual(prompt(hear, [hear, listen]).word.text, '新〇');
  assert.deepStrictEqual(prompt(listen, [hear, listen]).alsoFits, [hear]); // named after the reveal
});
test('prompt: skipped when it describes another kanji just as well', () => {
  const a = kanji('丘', ['Hill'], ['きゅう'], ['おか'], [{ word: '丘', reading: 'おか', gloss: 'hill' }]);
  const b = kanji('岡', ['Hill'], [], ['おか'], [{ word: '岡', reading: 'おか', gloss: 'hill' }]);
  assert.strictEqual(prompt(a, [a, b]), null);
});
test('prompt: without example words, meaning and readings remain', () => {
  const k = kanji('鰐', ['Crocodile'], ['がく'], ['わに'], []);
  assert.deepStrictEqual(prompt(k, [k]), { meanings: ['Crocodile'], word: null, alsoFits: [] });
});

Data.load().then(() => {
  const all = Data.items.filter(i => i.type === 'kanji');
  const index = W.indexWords(all);
  const prompts = all.map(k => [k, W.promptFor(k, index, all)]);
  test('real data: only a few kanji have no clear prompt', () => {
    const skipped = prompts.filter(([, p]) => !p).length;
    assert.ok(skipped < 20, String(skipped));
  });
  test('real data: no prompt contains its own kanji', () => {
    for (const [k, p] of prompts) if (p) assert.ok(!JSON.stringify([p.meanings, p.word]).includes(k.char), k.char);
  });
  test('stroke data: strokes in order for nearly all, never empty', () => {
    const { strokes, licence } = readJSON('data/strokes.json');
    assert.ok(/CC BY-SA 3\.0/.test(licence));
    assert.ok(all.filter(k => strokes[k.char]).length > 1900);
    assert.ok(Object.values(strokes).every(s => s.length && s.every(d => /^[Mm]\s*-?[\d.]+/.test(d))));
    assert.strictEqual(strokes['休'].length, 6);
    assert.strictEqual(strokes['一'].length, 1);
  });

  console.log(`writing: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
});
