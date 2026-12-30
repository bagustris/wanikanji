// Node tests for the vocab items js/data.js builds, graded on the real data.
'use strict';
const fs = require('fs');
const path = require('path');
const { Data } = require('../../data.js'); // attaches to module.exports under Node
const G = require('../../grading.js');
const Kana = require('../../kana.js');

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) pass++; else { fail++; console.error('FAIL:', name); } }

const root = path.join(__dirname, '../../..');
global.fetch = async p => ({ json: async () => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')) });

Data.load().then(() => {
  const accepts = (word, answer) => G.gradeMeaning(answer, Data.byId['v:' + word].meanings).correct;

  // --- counting people ---
  for (const a of ['5 people', '5 persons', 'five people', 'five persons']) ok(`五人 accepts ${a}`, accepts('五人', a));
  for (const a of ['3 people', '3 persons', 'three people', 'three persons']) ok(`三人 accepts ${a}`, accepts('三人', a));
  for (const a of ['1 person', 'one person']) ok(`一人 accepts ${a}`, accepts('一人', a));
  ok('五人 rejects another number', !accepts('五人', '4 people') && !accepts('五人', 'six persons'));
  ok('五人 rejects the bare noun', !accepts('五人', 'persons'));

  // --- other counters: the everyday English for what is counted ---
  const COUNTED = {
    一枚: ['one sheet', '1 sheet', 'one flat object'],
    三枚: ['3 sheets', 'three sheets', '3 flat objects'],
    二枚目: ['second sheet', '2nd sheet'],
    何枚: ['how many sheets'],
    一個: ['one piece', '1 item', 'one object', 'one thing'],
    何個: ['how many pieces', 'how many items', 'how many objects', 'how many things'],
    一冊: ['one book', '1 volume'],
    一杯: ['a cup', 'one cup', '1 glass'],
    二杯: ['2 cups', 'two glasses'],
    一匹: ['one animal'], 六匹: ['six animals'],
    一度: ['once', 'one time'],
  };
  for (const [w, answers] of Object.entries(COUNTED)) for (const a of answers) ok(`${w} accepts ${a}`, accepts(w, a));
  ok('三枚 rejects another number', !accepts('三枚', '4 sheets'));
  ok('一冊 rejects another counter', !accepts('一冊', 'one sheet'));

  // --- size words: big/large, small/little, quantity/amount ---
  const SIZED = {
    大木: ['big tree', 'large tree'],
    大きい: ['big', 'large'], 小さい: ['small', 'little'],
    大皿: ['big plate'], 大差: ['big difference', 'large difference'],
    大仏: ['big statue of Buddha', 'great Buddha'],
    多量: ['large amount', 'big quantity'], 多数: ['large number', 'great number'],
    少量: ['small amount'], 少し: ['small amount'], 少々: ['small amount'],
    幼子: ['small child', 'little child'], 巨岩: ['giant rock', 'huge rock'],
  };
  for (const [w, answers] of Object.entries(SIZED)) for (const a of answers) ok(`${w} accepts ${a}`, accepts(w, a));
  ok('大木 rejects the opposite', !accepts('大木', 'small tree'));
  ok('大木 rejects another noun', !accepts('大木', 'big plate'));
  ok('北斗 is a fixed name', !accepts('北斗', 'the large dipper'));

  // --- plural glosses for one person ---
  ok('善人 singular', accepts('善人', 'good person') && accepts('善人', 'good people'));
  ok('年寄り singular', accepts('年寄り', 'elderly person') && accepts('年寄り', 'elderly people'));
  ok('庶民 singular', accepts('庶民', 'common person') && accepts('庶民', 'common people'));

  // --- glosses: brackets stay whole, [tags] go, every gloss of a word counts ---
  const item = word => Data.byId['v:' + word];
  ok('no cut or tagged meaning', Data.items.every(i => i.meanings.every(m => !/[\[\]]/.test(m) && m.split('(').length === m.split(')').length)));
  ok('脱ぐ', item('脱ぐ').meanings[0] === 'take off (clothes, shoes)' && accepts('脱ぐ', 'take off') && !accepts('脱ぐ', 'shoes'));
  ok('終了する', item('終了する').meanings[0] === 'end');
  for (const [w, a] of [['石油', 'oil'], ['石油', 'petroleum'], ['太陽', 'solar'], ['午後', 'p.m.'], ['祖父', 'grandfather'], ['漫画', 'manga']]) {
    ok(`${w} accepts ${a}`, accepts(w, a));
  }
  const refused = Data.kanji.flatMap(k => k.examples || []).map(w => ({ ...w, word: w.word.replace(/^\*/, '') }))
    .filter(w => item(w.word) && !G.splitAccepted(w.gloss.replace(/\s*\[[^\]]*\]|\]/g, '')).every(a => accepts(w.word, a)));
  ok(`every gloss on a kanji card is accepted by the word: ${refused.map(w => w.word)}`, !refused.length);
  ok('尺八 is only a flute', item('尺八').meanings.join() === 'bamboo flute');

  // --- readings: the everyday one is on the card, the others are accepted ---
  const verdict = (word, r) => G.classifyReading(r, item(word).acceptReadings, item(word).otherReadings);
  for (const [w, main, ...also] of [['怒る', 'おこる', 'いかる'], ['昨日', 'きのう', 'さくじつ'], ['足跡', 'あしあと', 'そくせき'],
    ['汚れる', 'よごれる', 'けがれる'], ['汚す', 'よごす', 'けがす'], ['弾く', 'ひく', 'はじく'], ['開く', 'ひらく', 'あく'],
    ['良い', 'よい', 'いい'], ['何か', 'なにか', 'なんか'], ['白髪', 'はくはつ', 'しらが'], ['寒気', 'さむけ', 'かんき'],
    ['堪える', 'たえる', 'こらえる', 'こたえる'], ['得る', 'える', 'うる']]) {
    ok(`${w} shows ${main}`, item(w).primaryReadings.join() === main);
    ok(`${w} accepts all`, [main, ...also].every(r => verdict(w, r) === 'correct'));
  }
  ok('a reading that is another word is a nudge', verdict('一日', 'ついたち') === 'off-prompt' && verdict('止める', 'やめる') === 'off-prompt');
  ok('no reading is both accepted and refused', Data.items.every(i => !(i.otherReadings || []).some(r => i.acceptReadings.includes(r))));

  // --- every accepted reading can be typed in romaji, key by key ---
  const ROMAJI = { し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'di', づ: 'du', を: 'wo', ー: '-',
    しゃ: 'sha', しゅ: 'shu', しょ: 'sho', ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', じゃ: 'ja', じゅ: 'ju', じょ: 'jo' };
  for (const [consonant, row] of Object.entries({ '': 'あいうえお', k: 'かきくけこ', s: 'さ すせそ', t: 'た  てと', n: 'なにぬねの', h: 'はひ へほ',
    m: 'まみむめも', y: 'や ゆ よ', r: 'らりるれろ', w: 'わ   ', g: 'がぎぐげご', z: 'ざ ずぜぞ', d: 'だ  でど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' })) {
    [...row].forEach((kana, i) => { if (kana !== ' ') ROMAJI[kana] = consonant + 'aiueo'[i]; });
  }
  for (const [i, c] of Object.entries({ き: 'ky', に: 'ny', ひ: 'hy', み: 'my', り: 'ry', ぎ: 'gy', び: 'by', ぴ: 'py' })) {
    for (const [small, vowel] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']]) ROMAJI[i + small] = c + vowel;
  }
  // Hepburn: ん is n (n' before a vowel or y), っ doubles the next consonant.
  function romaji(kana) {
    let out = '';
    for (let i = 0; i < kana.length; i++) {
      const pair = kana.slice(i, i + 2);
      if (ROMAJI[pair]) { out += ROMAJI[pair]; i++; } else if (ROMAJI[kana[i]]) out += ROMAJI[kana[i]];
      else out += kana[i];
    }
    return out.replace(/っ(?=(.))/g, (_, next) => (/[a-z]/.test(next) ? next : 'xtsu')).replace(/っ$/, 'xtsu')
      .replace(/ん(?=[aiueoy])/g, "n'").replace(/ん/g, 'n');
  }
  const typeLive = keys => Kana.toHiragana([...keys].reduce((text, key) => Kana.convertTyped(text + key).value, ''));
  const hiragana = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  ok('romaji of the test itself', romaji('いっしょにほんやさんな') === "isshonihon'yasanna" && typeLive('onna') === 'おんあ');
  let typed = 0;
  const lost = [];
  for (const i of Data.items) {
    for (const r of i.acceptReadings) {
      if (/[0-9]/.test(r)) continue; // 東京都23区, also accepted in kana
      typed++;
      const keys = romaji(hiragana(G.stripReading(r)));
      if (/[^a-z'-]/.test(keys) || !G.gradeReading(G.meantReading(typeLive(keys), i.acceptReadings), i.acceptReadings).correct) lost.push(`${i.glyph} ${r} ${keys}`);
    }
  }
  ok(`all ${typed} readings: ${lost.slice(0, 5)}`, typed > 10000 && !lost.length);

  // --- typo tolerance over all items: another word's meaning is not a typo ---
  const known = G.indexMeanings(Data.items);
  const meaningOf = (id, answer) => G.gradeMeaning(answer, Data.byId[id].meanings, known);
  for (const [id, answer] of [['k:減', 'increase'], ['v:減る', 'increase'], ['v:木曜日', 'tuesday'], ['k:口', 'month'], ['k:木', 'three'], ['k:三', 'tree'],
    ['k:右', 'eight'], ['k:可', 'impossible'], ['v:可能', 'impossible'], ['v:内部', 'exterior'], ['v:北半球', 'southern hemisphere'], ['v:男子学生', 'female student']]) {
    ok(`${id} rejects ${answer}`, Data.byId[id] && !meaningOf(id, answer).correct);
  }
  for (const [id, answer] of [['v:食べる', 'to eat'], ['v:立つ', 'stand'], ['v:西洋', 'west'], ['v:祖父', 'grandfather'], ['k:川', 'rivers'], ['k:減', 'decrese'],
    ['v:習慣', 'customs'], ['v:健全な', 'health'], ['v:困難', 'difficult'], ['v:暴力', 'violent'], ['v:基本', 'basis'], ['v:込める', 'put in']]) {
    ok(`${id} accepts ${answer}`, meaningOf(id, answer).correct);
  }
  const own = Data.items.filter(i => !i.meanings.flatMap(G.splitAccepted).filter(G.normalizeMeaning).every(a => meaningOf(i.id, a).exact));
  ok(`every item accepts its own meanings: ${own.map(i => i.id)}`, !own.length);

  console.log(`data: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1); });
