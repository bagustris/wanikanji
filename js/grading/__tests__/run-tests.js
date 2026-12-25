const assert = require('assert');
const G = require('../../grading.js');

let pass = 0, fail = 0;
function ok(name, cond) {
  try { assert.ok(cond); pass++; }
  catch (e) { fail++; console.error(`FAIL: ${name}`); }
}

// --- meaning ---
ok('exact meaning', G.gradeMeaning('one', ['One']).correct);
ok('case insensitive', G.gradeMeaning('RIGHT', ['right']).correct);
ok('whitespace', G.gradeMeaning('  big  ', ['Big']).correct);
ok('typo1 tolerated', G.gradeMeaning('watter', ['Water']).correct);       // dist 1, len 5
ok('short no fuzz', !G.gradeMeaning('an', ['One']).correct);              // "one" len3 -> dist0 only
ok('comma alt accepted', G.gradeMeaning('below', ['below; under']).correct);
ok('slash alt accepted', G.gradeMeaning('under', ['below/under']).correct);
ok('number accepts singular countable form', G.gradeMeaning('one thing', ['one (thing)']).correct);
ok('number accepts plural countable form', G.gradeMeaning('seven things', ['seven']).correct);
ok('parenthetical pieces accepts bare number', G.gradeMeaning('two', ['two (pieces)']).correct);
ok('parenthetical pieces accepts thing form', G.gradeMeaning('two things', ['two (pieces)']).correct);
ok('parenthetical pieces accepts plural piece form', G.gradeMeaning('two pieces', ['two (pieces)']).correct);
ok('non-number does not accept countable suffix', !G.gradeMeaning('dog thing', ['dog']).correct);
ok('wrong meaning', !G.gradeMeaning('cat', ['Dog']).correct);
ok('exact flag set', G.gradeMeaning('dog', ['Dog']).exact === true);
ok('fuzzy flag clear', G.gradeMeaning('watter', ['Water']).exact === false);
ok('spelled number matches digit gloss', G.gradeMeaning('seventeen', ['17']).correct);
ok('digit matches digit gloss', G.gradeMeaning('17', ['17']).correct);
ok('spelled number in phrase', G.gradeMeaning('seven times', ['7 times']).correct);
ok('digits in phrase vs spelled gloss', G.gradeMeaning('7 times', ['seven times']).correct);
ok('compound spelled number', G.gradeMeaning('twenty-one', ['21']).correct);
ok('spelled large number', G.gradeMeaning('one hundred thousand yen', ['100,000 yen']).correct);
ok('ordinal word matches ordinal digits', G.gradeMeaning('third', ['3rd']).correct);
ok('ordinal digits match ordinal word', G.gradeMeaning('6th', ['sixth']).correct);
ok('digit-grouping comma not an alt split', !G.gradeMeaning('100', ['100,000 yen']).correct);
ok('grouped number answered in full', G.gradeMeaning('100,000 yen', ['100,000 yen']).correct);
ok('no fuzz across differing numbers', !G.gradeMeaning('9 hours', ['8 hours']).correct);
ok('no fuzz across differing spelled numbers', !G.gradeMeaning('nine hours', ['8 hours']).correct);
ok('typo still tolerated alongside numbers', G.gradeMeaning('8 hurs', ['8 hours']).correct);
ok('typo in a spelled-out number still tolerated', G.gradeMeaning('sevn', ['seven']).correct);
ok('typo in a spelled-out number vs digit gloss', G.gradeMeaning('seventen', ['17']).correct === false);
ok('no fuzz between two spelled numbers', !G.gradeMeaning('seven', ['eleven']).correct);
ok('empty input fails', !G.gradeMeaning('', ['One']).correct);

// --- reading ---
ok('reading exact', G.gradeReading('いち', ['いち', 'いつ']).correct);
ok('reading alt', G.gradeReading('いつ', ['いち', 'いつ']).correct);
ok('reading strips dot', G.gradeReading('ひとつ', ['ひと.つ']).correct);
ok('reading wrong', !G.gradeReading('さん', ['いち']).correct);
ok('reading empty fails', !G.gradeReading('', ['いち']).correct);
ok('reading no fuzz', !G.gradeReading('いか', ['いち']).correct);

// --- three-way reading verdict ---
ok('classify correct', G.classifyReading('せい', ['せい', 'しょう'], ['ただ']) === 'correct');
ok('classify off-prompt', G.classifyReading('ただ', ['せい', 'しょう'], ['ただ']) === 'off-prompt');
ok('classify wrong', G.classifyReading('あか', ['せい'], ['ただ']) === 'wrong');
ok('classify prefers correct over off-prompt', G.classifyReading('せい', ['せい'], ['せい']) === 'correct');
ok('classify tolerates missing others', G.classifyReading('せい', ['せい']) === 'correct');
ok('classify empty input is wrong', G.classifyReading('', ['せい'], ['ただ']) === 'wrong');
ok('classify strips okurigana dots', G.classifyReading('ただしい', ['ただ.しい'], []) === 'correct');

// katakana in a stored vocab reading matches typed hiragana
ok('reading folds katakana', G.gradeReading('ろーまじ', ['ローマじ']).correct === true);
ok('reading katakana input too', G.gradeReading('バスてい', ['ばすてい']).correct === true);
ok('reading katakana still exact', G.gradeReading('ろーまし', ['ローマじ']).correct === false);

// --- wrong-type (answered the other question) ---
// Under Romaji input the field already holds converted text ('どg'), so the
// meanings are compared in converted form too.
ok('wrong-type: meaning typed raw into reading q', G.isWrongType('reading', 'dog', 'dog', ['dog'], ['dog']));
ok('wrong-type: meaning as converted by live romaji input', G.isWrongType('reading', 'どg', 'どg', ['dog'], ['どg']));
ok('wrong-type: multiword meaning as converted', G.isWrongType('reading', 'tへ どg', 'tへ どg', ['the dog'], ['tへ どg']));
ok('wrong-type: typo in reading q is not', !G.isWrongType('reading', 'かt', 'かt', ['dog'], ['どg']));
ok('wrong-type: near-miss reading is not a converted meaning', !G.isWrongType('reading', 'さむら', 'さむら', ['Samurai'], ['さむらい']));
ok('wrong-type: near-miss meaning is not', !G.isWrongType('reading', 'samurau', 'さむらう', ['Samurai'], ['さむらい']));
ok('wrong-type: half-width katakana in meaning q', G.isWrongType('meaning', 'ｲﾇ', 'ｲﾇ', ['dog']));
ok('wrong-type: kana in meaning q', G.isWrongType('meaning', 'いぬ', 'いぬ', ['dog']));
ok('wrong-type: kanji in meaning q', G.isWrongType('meaning', '犬', '犬', ['dog']));
ok('wrong-type: romaji guess in meaning q is not', !G.isWrongType('meaning', 'me', 'め', ['eye']));
ok('wrong-type: plain wrong meaning is not', !G.isWrongType('meaning', 'cat', 'cあt', ['dog']));
ok('wrong-type: correct meaning is never wrong-type', !G.isWrongType('meaning', 'ten', 'てん', ['ten']));

// --- bracketed notes in a gloss are optional ---
const okMeaning = (input, gloss) => G.gradeMeaning(input, [gloss]).correct;
ok('note: name without it', okMeaning('nakagawa', 'Nakagawa (surname)'));
ok('note: name with it', okMeaning('Nakagawa (surname)', 'Nakagawa (surname)'));
ok('note: name with it, no brackets', okMeaning('nakagawa surname', 'Nakagawa (surname)'));
ok('note: another name is still wrong', !okMeaning('nakamura', 'Nakagawa (surname)'));
ok('note: the note alone is wrong', !okMeaning('surname', 'Nakagawa (surname)'));
ok('note: leading', okMeaning('milk', "(cow's) milk"));
ok('note: middle', okMeaning('keep waiting', 'keep (a person) waiting'));
ok('note: optional suffix', okMeaning('emotion', 'emotion(s)') && okMeaning('emotions', 'emotion(s)'));
// data.js splits glosses on commas, which can cut a note in half
ok('note: cut off at the end', okMeaning('take off', 'take off (clothes'));
ok('note: cut off at the start', okMeaning('presence', 'personal) presence'));
ok('note: slash inside', okMeaning('shell', 'shell (of a turtle/crab)'));
ok('note: negation is required', !okMeaning('always', '(not) always') && !okMeaning('possibly', '(cannot) possibly'));
ok('note: negation in full', okMeaning('not always', '(not) always') && okMeaning('cannot possibly', '(cannot) possibly'));
ok('note: nothing but a note', okMeaning('place name use', '(place name use)') && !okMeaning('x', '(place name use)'));

// --- levenshtein sanity ---
ok('lev equal', G.levenshtein('abc', 'abc') === 0);
ok('lev one sub', G.levenshtein('abc', 'abd') === 1);
ok('lev insert', G.levenshtein('ab', 'abc') === 1);

console.log(`grading: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
