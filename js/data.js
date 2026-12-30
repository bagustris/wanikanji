// Load + index data, build items and the unlock/dependency graph. window.Data.
//
// Radicals are NOT SRS items here — they're a lightweight, visual component
// hint subordinate to kanji (a glyph + name shown on the kanji's card), not
// a standalone lesson/review track. Only kanji enter `items`/the SRS queue.
(function (root) {
  'use strict';

  // The everyday reading of a word whose example gives a rarer one, or doesn't
  // match its own gloss (弾く ひく "snap"). It becomes the reading and first
  // meaning on the card; what the example says is still accepted.
  const VOCAB_MAIN_USE = {
    '怒る': { reading: 'おこる', gloss: 'get angry, scold' },
    '昨日': { reading: 'きのう', gloss: 'yesterday' },
    '足跡': { reading: 'あしあと', gloss: 'footprints' },
    '汚す': { reading: 'よごす', gloss: 'make dirty' },
    '汚れる': { reading: 'よごれる', gloss: 'get dirty, become dirty' },
    '弾く': { reading: 'ひく', gloss: 'play (an instrument)' },
    '卓見': { reading: 'たっけん', gloss: 'penetration, excellent idea' },
  };

  // Other readings of the same word with the same meaning. The first reading in
  // a source record remains primary for Strict readings; these are accepted
  // alternatives otherwise. Only add readings found in a dictionary.
  const VOCAB_READING_ALIASES = {
    '十四': ['じゅうよん', 'じゅうし'],
    '十七': ['じゅうなな', 'じゅうしち'],
    '東京都23区': ['とうきょうとにじゅうさんく'],
    '開く': ['あく'],
    '弾く': ['はじく'],
    '良い': ['いい'],
    '描く': ['かく'],
    '得る': ['うる'],
    '避ける': ['よける'],
    '堪える': ['こらえる', 'こたえる'],
    '脅かす': ['おびやかす'],
    '寂しい': ['さみしい'],
    '鈍い': ['のろい'],
    '逝く': ['ゆく'],
    '居る': ['おる'],
    '燃す': ['もやす'],
    '何か': ['なんか'],
    'その他': ['そのほか'],
    '毎月': ['まいげつ'],
    '昨夜': ['ゆうべ'],
    '夕飯': ['ゆうめし'],
    '悪口': ['わるぐち'],
    '白髪': ['しらが'],
    '博士': ['はかせ'],
    '故郷': ['ふるさと'],
    '工場': ['こうば'],
    '牧場': ['まきば'],
    '派出所': ['はしゅつじょ'],
    '宝物': ['ほうもつ'],
    '黄金': ['こがね'],
    '根元': ['こんげん'],
    '両端': ['りょうたん'],
    '唯一': ['ゆいつ'],
    '塩水': ['えんすい'],
    '泥水': ['どろみず'],
    '逆効果': ['ぎゃっこうか'],
    '分泌': ['ぶんぴ'],
    '卵形': ['らんけい'],
    '鋼板': ['こうばん'],
  };

  // Readings that make the same spelling another word. Not accepted, but not a
  // mistake to penalise either: the quiz says so and asks again.
  const VOCAB_OTHER_READINGS = {
    '一日': ['ついたち'],
    '止める': ['やめる', 'とどめる'],
    '止まる': ['とどまる'],
    '被る': ['かぶる'],
    '仮名': ['かめい'],
    '降る': ['くだる'],
    '潜る': ['くぐる'],
    '包む': ['くるむ'],
    '摘む': ['つまむ'],
    '解く': ['ほどく'],
    '解ける': ['ほどける'],
    '甘い': ['うまい'],
    '緩い': ['ぬるい'],
    '臭い': ['におい'],
  };

  // Extra accepted meanings beyond the source gloss (e.g. plural/singular
  // phrasing the grader's fuzz matching won't bridge on its own).
  const VOCAB_MEANING_ALIASES = {
    // Plural glosses for words that just as well mean one person.
    '善人': ['good person'],
    '年寄り': ['elderly person'],
    '庶民': ['common person'],
    // Object counters: glossed by the counter's definition ("3 (flat
    // objects)"), but the natural answer names what is being counted.
    '一枚': ['one sheet'],
    '三枚': ['3 sheets'],
    '二枚目': ['second sheet'],
    '何枚': ['how many sheets'],
    '一個': ['one item', 'one object', 'one thing'],
    '何個': ['how many items', 'how many objects', 'how many things'],
    '一冊': ['one book', 'one volume'],
    '一杯': ['a cup', 'one cup', 'one glass'],
    '二杯': ['two glasses'],
    '一度': ['one time'],
    // Size words: the gloss picks one of big/large, small/little or
    // quantity/amount. Listed per word, not as a grader-wide synonym, so
    // fixed names (北斗 "the Big Dipper") stay exact.
    '大木': ['big tree'],
    '大きい': ['large'],
    '小さい': ['little'],
    '大皿': ['big plate'],
    '大差': ['big difference', 'large difference'],
    '大仏': ['big statue of Buddha', 'great Buddha'],
    '多量': ['large amount', 'big quantity', 'big amount'],
    '多数': ['large number'],
    '少量': ['small amount'],
    '少し': ['small amount'],
    '少々': ['small amount'],
    '幼子': ['small child'],
    '巨岩': ['giant rock'],
    // River/stream direction + bed compounds: the source glosses are
    // descriptive phrases, but the one-word English equivalents are what a
    // learner naturally types.
    '川上': ['upstream', 'upper reaches', 'upper stream'],
    '川下': ['lower reaches', 'lower stream'],
    '上流': ['upstream', 'upper reaches'],
    '下流': ['lower reaches', 'lower stream'],
    '河底': ['riverbed', 'river bottom'],
    '河原': ['riverbed', 'dry riverbed', 'river bank'],
    '谷川': ['mountain stream', 'valley stream', 'creek'],
  };

  // Native-count words (一つ, 二つ, ...): glosses vary ("8 (objects)",
  // "two (pieces)", "seven"), so accept the number with any generic counter noun.
  const COUNT_WORDS = { 一: ['one', 1], 二: ['two', 2], 三: ['three', 3], 四: ['four', 4],
    五: ['five', 5], 六: ['six', 6], 七: ['seven', 7], 八: ['eight', 8], 九: ['nine', 9] };
  for (const [kj, [en, n]] of Object.entries(COUNT_WORDS)) {
    VOCAB_MEANING_ALIASES[kj + 'つ'] = [en, String(n)].flatMap(x =>
      [x, ...['thing', 'things', 'object', 'objects', 'item', 'items', 'piece', 'pieces']
        .map(c => x + ' ' + c)]);
    // People counters (三人, 五人, ...): glossed "5 people", so accept
    // "persons" too. The grader already treats "five" and "5" alike.
    if (n > 1) VOCAB_MEANING_ALIASES[kj + '人'] = [`${n} persons`];
  }

  // "take off (clothes, shoes) [v.t.]" -> ["take off (clothes, shoes)"]: the
  // [tag] goes, and a comma inside brackets or a number separates nothing.
  function splitGloss(gloss) {
    return gloss.replace(/\s*\[[^\]]*\]|\]/g, '').split(/,(?![0-9])(?![^()]*\))/)
      .map(s => s.trim()).filter(Boolean);
  }
  // The same meaning written twice ("the West", "the west") is listed once.
  function uniqueMeanings(list) {
    const seen = new Map();
    for (const m of list) {
      const key = m.toLowerCase().replace(/[.']/g, '').replace(/-/g, ' ');
      if (!seen.has(key)) seen.set(key, m);
    }
    return [...seen.values()];
  }

  const Data = {
    radicals: [],       // raw radical records (component lookup only)
    kanji: [],          // raw kanji records
    items: [],          // unified item list (kanji only)
    byId: {},           // id -> item
    _kanjiByLevel: {},   // level -> kanji items
    radicalByName: {},   // name -> radical record (glyph/name/uncertain)

    async load() {
      const [rads, kanji] = await Promise.all([
        fetch('data/radicals.json').then(r => r.json()),
        fetch('data/kanji.json').then(r => r.json()),
      ]);
      this.radicals = rads;
      this.kanji = kanji;
      this._buildItems();
      this._buildVocabItems();
      return this;
    },

    _buildItems() {
      this.items = [];
      this.byId = {};
      this.radicalByName = {};
      this._kanjiByLevel = {};

      for (const r of this.radicals) {
        this.radicalByName[r.name] = {
          glyph: r.glyph || r.name,
          name: r.name,
          uncertain: !!r.uncertain,
        };
      }
      for (const k of this.kanji) {
        const item = {
          id: 'k:' + k.char,
          type: 'kanji',
          level: k.level,
          glyph: k.char,
          char: k.char,
          meanings: k.meanings,
          readingsOn: k.readingsOn,
          readingsKun: k.readingsKun,
          kunForms: k.kunForms || {},
          primaryReadings: k.primaryReadings,
          acceptReadings: k.acceptReadings,
          radicals: k.radicals,           // names
          examples: k.examples || [],
          sentence: k.sentence || null,
          standalone: k.standalone !== false,
          context: k.context || null,
          questions: ['meaning', 'reading'],
        };
        this.items.push(item);
        this.byId[item.id] = item;
        (this._kanjiByLevel[item.level] = this._kanjiByLevel[item.level] || []).push(item);
      }
    },

    // Vocab items are derived from kanji example words (`k.examples`), not
    // sourced separately — real words built from kanji already in the
    // curriculum, so a word's level is the highest level among its
    // component kanji and it unlocks once those kanji are learned (see
    // prereqMet in app.js). The same word can be an example under several of
    // its kanji, glossed or read differently: it becomes one item that shows
    // the first reading and meaning and accepts them all.
    _buildVocabItems() {
      const uses = new Map(); // word -> its examples, in order
      for (const k of this.kanji) {
        for (const w of k.examples || []) {
          // A leading "*" in the source data flags an irregular/jukujikun
          // reading word — it's a data marker, not part of the word itself.
          const word = w.word.replace(/^\*/, '');
          if ([...word].length < 2) continue;
          if (!uses.has(word)) uses.set(word, VOCAB_MAIN_USE[word] ? [VOCAB_MAIN_USE[word]] : []);
          uses.get(word).push(w);
        }
      }
      for (const [word, examples] of uses) {
        const componentKanji = [...new Set([...word])]
          .filter(ch => this.byId['k:' + ch]);
        if (!componentKanji.length) continue;
        const level = Math.max(...componentKanji.map(ch => this.byId['k:' + ch].level));
        const meanings = uniqueMeanings([
          ...examples.flatMap(w => splitGloss(w.gloss)),
          ...(VOCAB_MEANING_ALIASES[word] || []),
        ]);
        if (!meanings.length) continue;
        const item = {
          id: 'v:' + word,
          type: 'vocab',
          level,
          glyph: word,
          meanings,
          acceptReadings: [...new Set([...examples.map(w => w.reading), ...(VOCAB_READING_ALIASES[word] || [])])],
          otherReadings: VOCAB_OTHER_READINGS[word] || [],
          primaryReadings: [examples[0].reading],
          readingsOn: [],
          readingsKun: [],
          kunForms: {},
          componentKanji,
          questions: ['meaning', 'reading'],
        };
        this.items.push(item);
        this.byId[item.id] = item;
      }
    },

    levels() {
      const set = new Set(this.items.map(i => i.level));
      return [...set].sort((a, b) => a - b);
    },

    // Indexed: the dashboard asks for this once per item when gating lessons.
    kanjiInLevel(lvl) { return this._kanjiByLevel[lvl] || []; },

    // A kanji's component radicals (resolved by name), for display only.
    radicalItemsFor(kanjiItem) {
      return (kanjiItem.radicals || []).map(n => this.radicalByName[n]).filter(Boolean);
    },
  };

  root.Data = Data;
})(typeof self !== 'undefined' ? self : this);
