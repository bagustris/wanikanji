// Answer grading for readings and meanings. Browser (window.Grading) + Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Grading = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizeMeaning(s) {
    return (s || '')
      .toLowerCase()
      .trim()
      .replace(/([0-9]),(?=[0-9])/g, '$1')
      .replace(/[.,!?;:'"()\u2018\u2019\u201c\u201d]/g, '')
      .replace(/[-\u2013\u2014]/g, ' ')
      .replace(/\s+/g, ' ');
  }

  // Iterative Levenshtein distance.
  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    let cur = new Array(n + 1);
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      [prev, cur] = [cur, prev];
    }
    return prev[n];
  }

  // Allowed typo distance: 0 for short answers, 1 for >3, 2 for long (>=8).
  function allowedDistance(len) {
    if (len >= 8) return 2;
    if (len > 3) return 1;
    return 0;
  }

  // --- number words <-> digits --------------------------------------------
  // Glosses come from mixed sources: some spell numbers out ("Seven"), some
  // use digits ("17", "8 hours"). Canonicalize spelled-out numbers to digits
  // on both sides so "seventeen" matches "17" and vice versa.
  const CARDINALS = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
    fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90
  };
  const SCALES = { hundred: 100, thousand: 1000, million: 1000000, billion: 1000000000 };
  const ORDINALS = {
    first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6,
    seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
    thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16,
    seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20,
    thirtieth: 30, fortieth: 40, fiftieth: 50, sixtieth: 60,
    seventieth: 70, eightieth: 80, ninetieth: 90, hundredth: 100,
    thousandth: 1000, millionth: 1000000
  };

  function ordinalDigits(n) {
    const tens = n % 100, ones = n % 10;
    let suffix = 'th';
    if (tens < 11 || tens > 13) {
      if (ones === 1) suffix = 'st';
      else if (ones === 2) suffix = 'nd';
      else if (ones === 3) suffix = 'rd';
    }
    return `${n}${suffix}`;
  }

  // Rewrite spelled-out number runs in an already-normalized string as digits.
  function numbersToDigits(s) {
    const words = (s || '').split(' ');
    const out = [];
    let i = 0;
    while (i < words.length) {
      const w = words[i];
      const isCardinal = CARDINALS[w] !== undefined || SCALES[w] !== undefined;
      if (!isCardinal) {
        if (ORDINALS[w] !== undefined) out.push(ordinalDigits(ORDINALS[w]));
        else out.push(w);
        i++;
        continue;
      }
      let total = 0, cur = 0, ordinalTail = false;
      while (i < words.length) {
        const t = words[i];
        if (CARDINALS[t] !== undefined) { cur += CARDINALS[t]; i++; }
        else if (SCALES[t] !== undefined) {
          const sc = SCALES[t];
          if (sc >= 1000) { total += (cur || 1) * sc; cur = 0; }
          else { cur = (cur || 1) * sc; }
          i++;
        } else if (ORDINALS[t] !== undefined) { cur += ORDINALS[t]; ordinalTail = true; i++; break; }
        else break;
      }
      const n = total + cur;
      out.push(ordinalTail ? ordinalDigits(n) : String(n));
    }
    return out.join(' ');
  }

  function digitSignature(s) {
    return ((s || '').match(/[0-9]+/g) || []).join(',');
  }

  // Split an accepted-meaning string on its alternative separators, without
  // breaking a comma that groups digits ("100,000 yen") or a bracketed note:
  // "take off (clothes, shoes)" must not accept "shoes".
  function splitAccepted(a) {
    return String(a)
      .split(/(?:\s*[/;]\s*|,(?![0-9]))(?![^()]*\))/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  const COUNTABLE_NUMBER_MEANINGS = new Set([
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
    'nine', 'ten', 'hundred', 'thousand', 'ten thousand', 'hundred million'
  ]);
  const COUNTABLE_QUALIFIER_RE = /^\s*(.*?)\s*\(\s*(things?|pieces?)\s*\)\s*$/i;

  // Drop bracketed notes: "Nakagawa (surname)" -> "Nakagawa ". Splitting on
  // commas/slashes can cut a note in half, so an unclosed "(..." at the end or
  // an unopened "...)" at the start goes too. A negation is part of the
  // meaning, not a note: "(not) always" must never accept "always".
  function withoutNotes(part) {
    const s = String(part);
    if (/\([^()]*\b(not|cannot)\b/i.test(s)) return s;
    return s
      .replace(/\([^()]*\)/g, ' ')
      .replace(/\([^()]*$/, ' ')
      .replace(/^[^()]*\)/, ' ');
  }

  function meaningVariants(part) {
    const norm = normalizeMeaning(part);
    if (!norm) return [];
    const countable = COUNTABLE_QUALIFIER_RE.exec(String(part));
    const base = countable ? normalizeMeaning(countable[1]) : norm;
    if (COUNTABLE_NUMBER_MEANINGS.has(base)) {
      return [...new Set([
        norm,
        base,
        `${base} thing`,
        `${base} things`,
        `${base} piece`,
        `${base} pieces`
      ])];
    }
    return [...new Set([norm, normalizeMeaning(withoutNotes(part))])].filter(Boolean);
  }

  // The form in which two answers count as the same: normalized, numbers as
  // digits, and without a leading "to", article or "one's (own)", which the
  // glosses use inconsistently (食べる "eat" but 立つ "to stand").
  function meaningKey(s) {
    return numbersToDigits(normalizeMeaning(s)).replace(/^(to|an?|the|ones( own)?) (?=.)/, '');
  }

  function acceptedVariants(accepted) {
    return (accepted || []).flatMap((a) => splitAccepted(a).flatMap(meaningVariants));
  }

  // Every meaning of every item: key -> items. Lets the grader tell a typo from
  // another word, and the quiz say which word was meant.
  function indexMeanings(items) {
    const index = new Map();
    for (const item of items) {
      for (const key of new Set(acceptedVariants(item.meanings).map(meaningKey))) {
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(item);
      }
    }
    return index;
  }

  // Is one answer the other in another form ("river" / "rivers", "confuse" /
  // "confused", "sudden" / "suddenly")? Not if the ending makes another word.
  const OTHER_WORDS = new Set(['arm', 'cloth', 'glass', 'good', 'hole', 'leave', 'mean', 'middle age', 'multiple', 'new', 'premise']);
  function sameEnding(a, b) {
    const [short, long] = [a, b].sort((x, y) => x.length - y.length);
    if (short.replace(/ /g, '') === long.replace(/ /g, '')) return true;
    if (OTHER_WORDS.has(short) || OTHER_WORDS.has(long)) return false;
    return [short + 's', short + 'es', short + 'ed', short.replace(/([^e]e)$/, '$1d'),
      short + 'ly', short.replace(/y$/, 'ily')].includes(long) || short.replace(/le$/, 'ly') === long.replace(/le$/, 'ly');
  }
  // Other spellings, and the noun, verb or adjective of the same English word:
  // "health" for 健全な "healthy" shows that the learner knows it. A form that
  // names something else stays out: 村 "village" is not 村人 "villager".
  const BASE_WORD = {
    elder: 'older', neighbour: 'neighbor', apologise: 'apologize', diarrhoea: 'diarrhea', speciality: 'specialty',
    gentlemen: 'gentleman', bacterium: 'bacteria', basics: 'basis', into: 'in', separately: 'separated', detailed: 'detail',
    arrogant: 'arrogance', convenient: 'convenience', different: 'difference', distant: 'distance', excellent: 'excellence',
    fragrant: 'fragrance', patient: 'patience', resistant: 'resistance', violent: 'violence', accurate: 'accuracy',
    pregnant: 'pregnancy', difficulty: 'difficult', healthy: 'health', wealthy: 'wealth', bloody: 'blood', cloudy: 'cloud',
    dirty: 'dirt', gloomy: 'gloom', risky: 'risk', salty: 'salt', smelly: 'smell', sticky: 'stick', stinky: 'stink',
    thrifty: 'thrift', glassy: 'glass', bony: 'bone', easy: 'ease', noisy: 'noise', smoky: 'smoke', bathe: 'bath',
    breathe: 'breath', loss: 'lose', restraint: 'restrain', exposure: 'expose', enclosure: 'enclose', approval: 'approve',
    response: 'respond', opposite: 'oppose', conquest: 'conquer', criticism: 'criticize', solidity: 'solidify',
    reflection: 'reflect on', narrative: 'narration', negative: 'negate', negation: 'negate', straighten: 'straight',
    strengthen: 'strength', threaten: 'threat', loosen: 'loose', national: 'nation', traditional: 'tradition',
    original: 'origin', nostalgic: 'nostalgia', historic: 'history', hygienic: 'hygiene', fortunate: 'fortune', expensive: 'expense'
  };
  const BASE_WORD_RE = new RegExp(`\\b(${Object.keys(BASE_WORD).join('|')})\\b`, 'g');
  const baseWords = (key) => key.replace(BASE_WORD_RE, (w) => BASE_WORD[w]);
  const sameWord = (a, b) => sameEnding(a, b) || sameEnding(baseWords(a), baseWords(b));

  // "insufficient" is never a typo for "sufficient".
  const NEGATION = /^(un|in|im|il|ir|dis|non)/;
  function isOpposite(a, b) {
    return a !== b && (a.replace(NEGATION, '') === b || b.replace(NEGATION, '') === a);
  }

  // Grade a meaning. accepted: array of accepted meaning strings.
  // known (optional): indexMeanings() of all items. An answer that is exactly
  // another item's meaning is that word, not a typo ("increase" for 減).
  // Returns { correct, exact }.
  function gradeMeaning(input, accepted, known) {
    const g = normalizeMeaning(input);
    if (!g) return { correct: false, exact: false };
    const gd = numbersToDigits(g);
    const key = meaningKey(input);
    const variants = acceptedVariants(accepted);
    for (const v of variants) {
      const vKey = meaningKey(v);
      if (key === vKey) return { correct: true, exact: true };
      // "be" is optional too, unless leaving it out gives another word's
      // meaning: 切れる "be cut" is not 切る "cut".
      if (vKey === `be ${key}` && !(known && known.has(key))) return { correct: true, exact: true };
    }
    // Fuzzy pass, on the raw pair AND the number-canonical pair: raw keeps
    // typo tolerance for a spelled-out number ("sevn" -> "seven"), canonical
    // keeps it for a phrase around one ("8 hurs" -> "8 hours"). Neither is
    // allowed to fuzz across a difference in the numbers themselves, so
    // "9 hours" is not accepted for "8 hours". The key pair does the same
    // without a leading "to" ("to aprove" -> "approve").
    const otherWord = !!known && known.has(key);
    for (const v of variants) {
      const vKey = meaningKey(v);
      if (isOpposite(key, vKey) || (otherWord && !sameWord(key, vKey))) continue;
      for (const [a, b] of [[g, v], [gd, numbersToDigits(v)], [key, vKey]]) {
        if (digitSignature(a) !== digitSignature(b)) continue;
        if (levenshtein(a, b) <= allowedDistance(b.length)) {
          return { correct: true, exact: false };
        }
      }
    }
    return { correct: false, exact: false };
  }

  // Grade a reading. input is already-converted hiragana; accepted is an array
  // of hiragana readings. Readings must match exactly (kana, no fuzz), but we
  // strip a leading/trailing okurigana dot notation like "ひと.つ" -> "ひとつ".
  function stripReading(r) {
    return (r || '').replace(/[.\-]/g, '').trim();
  }
  // Vocab readings keep katakana for loanword parts (ローマじ, バスてい) but
  // the learner types hiragana, so compare with katakana folded to hiragana.
  function foldKana(r) {
    return stripReading(r).replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  }
  function gradeReading(input, accepted) {
    const g = foldKana(input);
    if (!g) return { correct: false };
    for (const a of accepted || []) {
      if (g === foldKana(a)) return { correct: true };
    }
    return { correct: false };
  }

  // Typing "onna" key by key gives おんあ: "nn" has to become ん at once, since
  // "kinnenn" means きんえん. So おんあ may stand for おんな. Returns the
  // reading that was meant, or the typed text when it already is a reading or
  // stands for none. One way only: ぜんにん is never taken for ぜんいん.
  const AFTER_NN = { な: 'あ', に: 'い', ぬ: 'う', ね: 'え', の: 'お', にゃ: 'や', にゅ: 'ゆ', にょ: 'よ' };
  function meantReading(typed, readings) {
    const g = foldKana(typed);
    if (!/ん[あいうえおやゆよ]/.test(g) || gradeReading(typed, readings).correct) return typed;
    const meant = (r) => foldKana(r).replace(/ん(に[ゃゅょ]|[なにぬねの])/g, (_, n) => `ん(${n}|${AFTER_NN[n]})`);
    const hit = readings.find((r) => new RegExp(`^${meant(r)}$`).test(g));
    return hit ? stripReading(hit) : typed;
  }

  // Three-way verdict for a reading question. `accepted` is what THIS prompt
  // asks for; `others` are readings that are valid for the character but not
  // for this prompt (正's ただ when 正 is shown alone; 文's もん when the
  // prompt shows 文章). Answering one of those isn't a mistake to punish —
  // it's a misread of the question — so it gets its own verdict and the
  // caller can nudge instead of marking it wrong.
  function classifyReading(input, accepted, others) {
    if (gradeReading(input, accepted).correct) return 'correct';
    if (gradeReading(input, others || []).correct) return 'off-prompt';
    return 'wrong';
  }

  // Did the learner answer the OTHER question? Only called once an answer has
  // already failed to grade correct, so it never rescues a real answer — it
  // just decides whether a miss is a slip about which question is showing.
  // Exact, not heuristic: a reading question answered with the item's own
  // meaning, or a meaning question answered in kana/kanji (meanings are never
  // Japanese). `hira` is `raw` run through romaji->hiragana, which is what the
  // live input field holds under Romaji input, so the meanings are compared in
  // that form too (`meaningsHira`: each meaning run through the same
  // conversion). Romaji readings typed into a meaning question are NOT
  // treated as a slip: 'me' is as likely a wrong guess for 目 as a reading.
  const JP_CHARS = /[\u3040-\u30ff\u4e00-\u9fff\uff66-\uff9f]/;
  function isWrongType(qtype, raw, hira, meanings, meaningsHira) {
    if (qtype === 'reading') {
      // .exact, not .correct: typo tolerance would turn a near-miss reading
      // ('さむら' for さむらい, meaning "Samurai") into a penalty-free nudge.
      return gradeMeaning(raw, meanings || []).exact ||
        gradeMeaning(hira, meaningsHira || []).exact;
    }
    if (gradeMeaning(raw, meanings || []).correct) return false;
    return JP_CHARS.test(raw);
  }

  return {
    isWrongType, normalizeMeaning, levenshtein, gradeMeaning, gradeReading, stripReading,
    numbersToDigits, splitAccepted, classifyReading, meaningKey, indexMeanings, meantReading
  };
});
