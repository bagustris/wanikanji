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

ok('note: a comma inside brackets separates nothing', okMeaning('take off', 'take off (clothes, shoes)')
  && okMeaning('take off (clothes, shoes)', 'take off (clothes, shoes)') && !okMeaning('shoes', 'take off (clothes, shoes)')
  && !okMeaning('crab', 'shell (of a turtle/crab)'));

// --- a leading "to", article or "one's (own)" is optional ---
for (const [gloss, ...answers] of [
  ['eat', 'to eat', 'eat', 'To Eat'],
  ['to stand', 'stand', 'to stand'],
  ['the West', 'west', 'the west'],
  ["one's own grandfather", 'grandfather', 'ones own grandfather', 'one\u2019s own grandfather'],
  ["one's home", 'home'],
  ['a little', 'little'],
  ['be cured', 'to be cured', 'cured'],
  ['approve', 'to aprove'],
]) for (const a of answers) ok(`"${a}" for "${gloss}"`, okMeaning(a, gloss));
ok('leading words alone are no answer', !okMeaning('to', 'to stand') && !okMeaning('the', 'the West'));
ok('"to" stays when nothing follows', okMeaning('to', 'to'));
ok('a different word after "to" is wrong', !okMeaning('to drink', 'eat'));
ok('curly quotes', okMeaning('cow\u2019s milk', "cow's milk"));

// --- a typo is not another item's meaning ---
const item = (glyph, ...meanings) => ({ glyph, meanings });
const items = [
  item('減', 'Decrease'), item('増', 'Increase'), item('木曜日', 'Thursday'), item('火曜日', 'Tuesday'),
  item('口', 'Mouth'), item('月', 'Moon', 'Month'), item('木', 'Tree', 'Wood'), item('三', 'Three'),
  item('川', 'River'), item('河川', 'rivers'), item('中年', 'middle age'), item('中世', 'the Middle Ages'),
  item('切れる', 'be cut'), item('切る', 'cut'), item('祖父', "one's own grandfather"), item('祖母', 'grandmother'),
];
const known = G.indexMeanings(items);
const accepts = (glyph, answer) => G.gradeMeaning(answer, items.find(i => i.glyph === glyph).meanings, known).correct;
for (const [glyph, answer] of [['減', 'increase'], ['木曜日', 'tuesday'], ['口', 'month'], ['木', 'three'], ['三', 'tree'],
  ['減', 'to increase'], ['中年', 'middle ages'], ['切れる', 'cut'], ['祖父', 'grandmother']]) {
  ok(`${glyph} rejects "${answer}"`, !accepts(glyph, answer));
}
for (const [glyph, answer] of [['減', 'decreese'], ['木曜日', 'thursdy'], ['口', 'mouthe'], ['三', 'thre'], ['川', 'rivers'],
  ['河川', 'river'], ['切れる', 'be cut'], ['祖父', 'grandfathr']]) {
  ok(`${glyph} accepts "${answer}"`, accepts(glyph, answer));
}
// Another form of the same English word is no miss, whichever way round it is typed.
const forms = [['健全', 'healthy', 'sound'], ['健康', 'health'], ['困難', 'difficulty'], ['難', 'difficult'], ['暴力', 'violence'], ['暴', 'violent'],
  ['優', 'gentle'], ['柔', 'gently'], ['骨', 'bone'], ['骨っぽい', 'bony'], ['風習', 'custom'], ['関税', 'customs'], ['込める', 'put into'], ['入れる', 'put in'],
  ['基本', 'basics'], ['基準', 'basis'], ['村', 'village'], ['村人', 'villager'], ['穴', 'hole'], ['聖', 'holy'], ['軍', 'army'], ['腕', 'arm'],
  ['複数', 'multiple'], ['掛ける', 'multiply'], ['書く', 'write'], ['筆者', 'writer']].map(([g, ...m]) => item(g, ...m));
const formsKnown = G.indexMeanings(forms);
const inForms = (glyph, answer) => G.gradeMeaning(answer, forms.find(i => i.glyph === glyph).meanings, formsKnown).correct;
for (const [glyph, answer] of [['健全', 'health'], ['健康', 'healthy'], ['困難', 'difficult'], ['難', 'difficulty'], ['暴力', 'violent'], ['優', 'gently'], ['柔', 'gentle'],
  ['骨', 'bony'], ['風習', 'customs'], ['込める', 'put in'], ['基本', 'basis']]) {
  ok(`${glyph} accepts "${answer}"`, inForms(glyph, answer));
}
for (const [glyph, answer] of [['村', 'villager'], ['村人', 'village'], ['穴', 'holy'], ['聖', 'hole'], ['軍', 'arm'], ['複数', 'multiply'], ['書く', 'writer']]) {
  ok(`${glyph} rejects "${answer}"`, !inForms(glyph, answer));
}
ok('opposites are no typos', !okMeaning('impossible', 'possible') && !okMeaning('insufficient', 'sufficient')
  && !okMeaning('necessary', 'unnecessary'));
ok('another item is found by its meaning', known.get(G.meaningKey('The Month')).map(i => i.glyph).join() === '月');
ok('an unknown word names nothing', !known.has(G.meaningKey('mnth')));

// --- "onna" typed live arrives as おんあ ---
const meant = (typed, ...readings) => G.meantReading(typed, readings);
ok('おんあ means おんな', meant('おんあ', 'おんな') === 'おんな');
ok('every n-row kana', meant('てんおう', 'てんのう') === 'てんのう' && meant('さんいん', 'さんにん') === 'さんにん'
  && meant('はんゆう', 'はんにゅう') === 'はんにゅう' && meant('ざんえん', 'ざんねん') === 'ざんねん');
ok('two in one word', meant('あんあんい', 'あんなんに') === 'あんなんに');
ok('IME style in the same word', meant('こんなんあ', 'こんなんな') === 'こんなんな');
ok('a katakana reading', meant('わんあー', 'ワンナー') === 'ワンナー');
ok('a real reading stays as typed', meant('ぜんいん', 'ぜんいん', 'ぜんにん') === 'ぜんいん');
ok('one way only', meant('ぜんにん', 'ぜんいん') === 'ぜんにん');
ok('any other answer stays as typed', meant('おんあ', 'じょ') === 'おんあ' && meant('おな', 'おんな') === 'おな');

// --- levenshtein sanity ---
ok('lev equal', G.levenshtein('abc', 'abc') === 0);
ok('lev one sub', G.levenshtein('abc', 'abd') === 1);
ok('lev insert', G.levenshtein('ab', 'abc') === 1);

console.log(`grading: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
