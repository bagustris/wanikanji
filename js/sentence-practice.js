// Sentence practice: read a highlighted word inside a real sentence.
// Pure, works in browser (window.SentencePractice) + Node.
//
// The questions run through the normal typed quiz, but they are practice only:
// their ids start with "s:", so no SRS record can ever match one.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SentencePractice = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SESSION_SIZE = 10;
  const KANJI = /[\u3400-\u9fff\uf900-\ufaff々]/;
  const KANA_ONLY = /^[ぁ-ゖァ-ヶー]+$/;
  const fold = s => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  const kanjiIn = word => [...new Set([...word])].filter(ch => KANJI.test(ch) && ch !== '々');

  // Does the reading fit the word as written? Kana in the word must appear in
  // the reading in the same places: 入れる -> (.+)れる fits いれる, not いる.
  function readingFits(target, reading) {
    let pattern = '';
    for (const ch of target) {
      if (!KANJI.test(ch)) pattern += fold(ch).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      else if (!pattern.endsWith('(.+)')) pattern += '(.+)';
    }
    return new RegExp(`^${pattern}$`).test(fold(reading));
  }

  // A sentence is only asked when there is no doubt about what is asked: the
  // word occurs once, contains this kanji, and has a reading that fits it and
  // isn't printed elsewhere in the sentence.
  function isUsable(item) {
    const s = item.sentence;
    if (!s || !s.sentence || !s.target || !s.reading) return false;
    const parts = s.sentence.split(s.target);
    return parts.length === 2 && s.target.includes(item.char) && KANA_ONLY.test(s.reading)
      && readingFits(s.target, s.reading) && !fold(parts.join(' ')).includes(fold(s.reading));
  }

  // Questions for the learned kanji. The other kanji of the word must be
  // learned too, and a sentence shared by two kanji is asked once.
  function itemsFor(kanjiItems, isLearned) {
    const byChar = new Map(kanjiItems.map(k => [k.char, k]));
    const key = k => `${k.sentence.target}|${k.sentence.sentence}`;
    const seen = new Set();
    const out = [];
    for (const k of kanjiItems) {
      if (!isLearned(k.id) || !isUsable(k) || seen.has(key(k))) continue;
      const chars = kanjiIn(k.sentence.target);
      if (!chars.every(ch => byChar.has(ch) && isLearned('k:' + ch))) continue;
      seen.add(key(k));
      const s = k.sentence;
      out.push({
        id: 's:' + k.char,
        type: 'sentence',
        level: k.level,
        glyph: s.target,
        meanings: s.gloss ? [s.gloss] : [],
        primaryReadings: [s.reading],
        acceptReadings: [s.reading],
        otherReadings: s.otherReadings || [],
        kanjiReadings: chars.map(ch => ({ char: ch, readings: byChar.get(ch).acceptReadings || [] })),
        sentence: s,
        questions: ['reading'],
      });
    }
    return out;
  }

  // What the reading question accepts. A reading that exists but isn't the one
  // used here comes back as `others`; its note must not give the answer away.
  function readingPrompt(item) {
    const word = item.glyph;
    const notes = new Map();
    for (const { char, readings } of item.kanjiReadings) {
      for (const r of readings) {
        const key = fold(r);
        if (notes.has(key)) continue;
        notes.set(key, char === word
          ? `${r} is a reading of ${word}, but not the one used in this sentence. Try again. (No penalty.)`
          : `${r} is a reading of ${char}. Type how the whole highlighted word, ${word}, is read. (No penalty.)`);
      }
    }
    for (const r of item.otherReadings) {
      notes.set(fold(r), `${word} can be read ${r}, but this sentence is looking for another reading. (No penalty.)`);
    }
    return { accept: item.acceptReadings, others: [...notes.keys()], note: r => notes.get(fold(r)) };
  }

  // The sentence cut around the highlighted word.
  function split(item) {
    const [before, after] = item.sentence.sentence.split(item.glyph);
    return { before, target: item.glyph, after };
  }

  return { SESSION_SIZE, readingFits, isUsable, itemsFor, readingPrompt, split };
});
