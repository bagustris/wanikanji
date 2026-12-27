// Writing from memory: what a card shows, which presses count, and which kanji
// come next. Pure, works in browser (window.Writing) + Node.
//
// Records live in their own storage (see Progress.writing), never in the SRS.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Writing = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SESSION_SIZE = 10;
  const BLANK = '〇';
  // A second press this soon after a change is a double tap, not a decision.
  const SETTLE_MS = 300;

  const plainWord = w => w.replace(/^\*/, ''); // "*" marks an irregular reading
  const blank = (text, char) => (text || '').split(char).join(BLANK);
  const meaningsOf = item => item.meanings.map(m => m.toLowerCase());
  const shareMeaning = (a, b) => meaningsOf(a).some(m => meaningsOf(b).includes(m));
  const readingsOf = item => [...item.readingsOn, ...item.readingsKun];

  // Which kanji fit a blanked word with that reading: "〇く|きく" -> 聞, 聴.
  function indexWords(kanjiItems) {
    const index = new Map();
    for (const item of kanjiItems) {
      for (const w of item.examples) {
        const word = plainWord(w.word);
        if (!word.includes(item.char)) continue;
        const key = `${blank(word, item.char)}|${w.reading}`;
        if (!index.has(key)) index.set(key, new Set());
        index.get(key).add(item);
      }
    }
    return index;
  }

  // The prompt for one kanji, or null when its meaning, readings and word also
  // describe another kanji. `alsoFits`: kanji that fit the blank but differ in
  // meaning, named after the reveal.
  function promptFor(item, index, kanjiItems) {
    let best = null;
    for (const w of item.examples) {
      const word = plainWord(w.word);
      if (!word.includes(item.char)) continue;
      const rivals = [...index.get(`${blank(word, item.char)}|${w.reading}`)].filter(k => k !== item);
      if (rivals.some(k => shareMeaning(k, item))) continue;
      if (!best || rivals.length < best.alsoFits.length) {
        best = {
          word: { text: blank(word, item.char), reading: w.reading, gloss: blank(w.gloss, item.char) },
          alsoFits: rivals,
        };
      }
    }
    if (!best) {
      const twin = kanjiItems.some(k => k !== item && shareMeaning(k, item)
        && readingsOf(k).some(r => readingsOf(item).includes(r)));
      if (twin) return null;
      best = { word: null, alsoFits: [] };
    }
    return { meanings: item.meanings.map(m => blank(m, item.char)), ...best };
  }

  // ---- card states: writing -> revealed -> graded ----
  const newCard = now => ({ state: 'writing', changedAt: now });
  const settled = (card, now) => now - card.changedAt >= SETTLE_MS;

  // Both return the same card when the press doesn't count.
  function reveal(card, now) {
    if (card.state !== 'writing' || !settled(card, now)) return card;
    return { state: 'revealed', changedAt: now };
  }
  function grade(card, ok, now) {
    if (card.state !== 'revealed' || !settled(card, now)) return card;
    return { state: 'graded', changedAt: now, ok: !!ok };
  }

  // Where each stroke's number goes in the 109x109 drawing: beside the stroke's
  // start, moved when an earlier number is already there (口: 1 and 2).
  const NUMBER_OFFSETS = [[-6, 1], [2, -3], [-6, 8], [4, 6], [-11, 1], [2, 11]];
  function numberSpots(paths) {
    const placed = [];
    return paths.map(d => {
      const m = /^[Mm]\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/.exec(d);
      if (!m) return null;
      const spots = NUMBER_OFFSETS.map(([dx, dy]) => ({
        x: Math.min(102, Math.max(1, +m[1] + dx)), y: Math.min(108, Math.max(6, +m[2] + dy)),
      }));
      const free = spots.find(s => placed.every(p => Math.abs(p.x - s.x) >= 5 || Math.abs(p.y - s.y) >= 6));
      const spot = free || spots[0];
      placed.push(spot);
      return spot;
    });
  }

  // ---- records ----
  function record(prev, ok, now) {
    const p = prev || { seen: 0, ok: 0 };
    return { seen: p.seen + 1, ok: p.ok + (ok ? 1 : 0), last: now, lastOk: !!ok };
  }

  // Missed last time first, then never written, then the longest ago.
  function pick(items, records, rng = Math.random, size = SESSION_SIZE) {
    const rank = r => (!r ? 1 : r.lastOk ? 2 : 0);
    return items
      .map(item => ({ item, r: records[item.id], tie: rng() }))
      .sort((a, b) => rank(a.r) - rank(b.r)
        || (a.r && b.r ? a.r.last - b.r.last : 0) || a.tie - b.tie)
      .slice(0, size)
      .map(x => x.item);
  }

  return { SESSION_SIZE, BLANK, SETTLE_MS, indexWords, promptFor, newCard, reveal, grade, numberSpots, record, pick };
});
