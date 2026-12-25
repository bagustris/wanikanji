// Node tests for the vocab items js/data.js builds, graded on the real data.
'use strict';
const fs = require('fs');
const path = require('path');
const { Data } = require('../../data.js'); // attaches to module.exports under Node
const G = require('../../grading.js');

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

  console.log(`data: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1); });
