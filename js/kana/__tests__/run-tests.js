// Node-builtin test runner for kana.js
const assert = require('assert');
const { toHiragana, convertTyped } = require('../../kana.js');

let pass = 0, fail = 0;
function eq(input, expected) {
  const got = toHiragana(input);
  try { assert.strictEqual(got, expected); pass++; }
  catch (e) { fail++; console.error(`FAIL: toHiragana(${JSON.stringify(input)}) => ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`); }
}

// basic gojuon
eq('a', 'あ'); eq('ka', 'か'); eq('shi', 'し'); eq('chi', 'ち'); eq('tsu', 'つ');
eq('konnichiwa', 'こんにちわ');
eq('sushi', 'すし');
// youon
eq('kyo', 'きょ'); eq('sha', 'しゃ'); eq('ryuu', 'りゅう'); eq('jya', 'じゃ');
// sokuon (double consonant)
eq('kitte', 'きって'); eq('gakkou', 'がっこう'); eq('itta', 'いった');
// n handling (IME rule: n before vowel/y is a syllable, else ん)
eq('n', 'ん'); eq('hon', 'ほん'); eq('kanji', 'かんじ');
eq('onna', 'おんな'); eq('konnichiwa', 'こんにちわ');
eq("hon'ya", 'ほんや'); eq('sensei', 'せんせい'); eq('shinbun', 'しんぶん');
// dakuten/handakuten
eq('ga', 'が'); eq('pa', 'ぱ'); eq('da', 'だ'); eq('ji', 'じ'); eq('zu', 'ず');
// long vowel dash
eq('ra-men', 'らーめん');
// mixed / passthrough (already kana)
eq('ひと', 'ひと'); eq('あka', 'あか');
// full word examples from data
eq('ichi', 'いち'); eq('hitotsu', 'ひとつ'); eq('yon', 'よん'); eq('mizu', 'みず');
eq('matcha', 'まっちゃ'); eq('kitchin', 'きっちん');
// traditional Hepburn: m before b/p/m
eq('shimbun', 'しんぶん'); eq('kampai', 'かんぱい'); eq('sammyaku', 'さんみゃく'); eq('amma', 'あんま');
eq('mama', 'まま'); eq('m', 'm');
// small kana on their own
eq('xtsu', 'っ'); eq('xtu', 'っ'); eq('ltsu', 'っ'); eq('ltu', 'っ'); eq('texxtsu', 'てっっ');
eq('kixyo', 'きょ'); eq('kilyu', 'きゅ');

// --- live typing, one key at a time; "<" moves the cursor back one character ---
function live(keys, expected, start = '') {
  let value = start, caret = start.length;
  for (const key of keys) {
    if (key === '<') { caret--; continue; }
    ({ value, caret } = convertTyped(value.slice(0, caret) + key + value.slice(caret), caret + 1));
  }
  const got = `${value.slice(0, caret)}|${value.slice(caret)}`;
  if (got === expected) pass++;
  else { fail++; console.error(`FAIL: typing ${keys} => ${got}, expected ${expected}`); }
}
live('hitotsu', 'ひとつ|');
live('kinnenn', 'きんえん|');   // IME style: nn is ん
live('onna', 'おんあ|');        // see Grading.meantReading
live('onnna', 'おんな|');
live('kan', 'かn|');            // a single n waits for the next key
live('kani', 'かに|');
live('kanji', 'かんじ|');
live('shimbun', 'しんぶn|');
live('<ni', 'かに|い', 'かい');  // n waits before the cursor too, not only at the end
live('<ta', 'かた|い', 'かい');
live('<<n', 'n|かい', 'かい');
live('<nn', 'かん|い', 'かい');
live('<<ka', 'か|んい', 'んい');

console.log(`kana: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
