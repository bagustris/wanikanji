const assert = require('assert');
const SRS = require('../../srs.js');

let pass = 0, fail = 0;
function ok(name, cond) {
  try { assert.ok(cond); pass++; }
  catch (e) { fail++; console.error(`FAIL: ${name}`); }
}
function eq(name, a, b) {
  try { assert.strictEqual(a, b); pass++; }
  catch (e) { fail++; console.error(`FAIL: ${name} (${a} !== ${b})`); }
}

// nextStage: correct advances one
eq('correct advances', SRS.nextStage(1, 0), 2);
eq('correct caps at burned', SRS.nextStage(9, 0), 9);
// incorrect below guru: ceil(inc/2)*1
eq('1 wrong apprentice', SRS.nextStage(4, 1), 3);      // ceil(1/2)=1, drop1 -> 3
eq('2 wrong apprentice', SRS.nextStage(4, 2), 3);      // ceil(2/2)=1 -> 3
eq('3 wrong apprentice', SRS.nextStage(4, 3), 2);      // ceil(3/2)=2 -> 2
// incorrect at/above guru: penalty 2
eq('1 wrong guru', SRS.nextStage(5, 1), 3);            // ceil(1/2)=1 *2 =2 -> 3
eq('2 wrong guru', SRS.nextStage(6, 2), 4);            // ceil(2/2)=1 *2 =2 -> 4
eq('never below 1', SRS.nextStage(2, 5), 1);

// categories
eq('cat apprentice', SRS.category(4), 'apprentice');
eq('cat guru', SRS.category(5), 'guru');
eq('cat master', SRS.category(7), 'master');
eq('cat enlightened', SRS.category(8), 'enlightened');
eq('cat burned', SRS.category(9), 'burned');
ok('isGuru true at 5', SRS.isGuru(5));
ok('isGuru false at 4', !SRS.isGuru(4));

// scheduling
const now = 1_000_000_000_000;
eq('due at apprentice1 = +4h', SRS.nextDueAt(1, now), now + 4 * 3600 * 1000);
eq('burned has no due', SRS.nextDueAt(9, now), null);

// newItem
const it = SRS.newItem(now);
eq('new stage 1', it.stage, 1);
ok('new due set', it.dueAt === now + 4 * 3600 * 1000);
ok('not due before time', !SRS.isDue(it, now));
ok('due at time', SRS.isDue(it, it.dueAt));

// applyReview correct then incorrect
const r1 = SRS.applyReview(it, 0, it.dueAt);
eq('review correct -> stage 2', r1.stage, 2);
eq('correct count', r1.correct, 1);
const r2 = SRS.applyReview(r1, 2, r1.dueAt);
eq('review wrong -> stage 1', r2.stage, 1);      // stage2, 2 wrong -> ceil1*1=1 -> 1
eq('incorrect count', r2.incorrect, 1);

// burned flow
let b = { stage: 8, dueAt: now, correct: 5, incorrect: 1, burnedAt: null };
const burned = SRS.applyReview(b, 0, now);
eq('advance to burned', burned.stage, 9);
ok('burnedAt set', burned.burnedAt === now);
ok('burned not due', !SRS.isDue(burned, now + 999 * 3600 * 1000));

// adaptive streak pacing
eq('no streak = full interval', SRS.streakMultiplier(0), 1);
eq('streak 1 = 90%', SRS.streakMultiplier(1), 0.9);
eq('streak floors at 50%', SRS.streakMultiplier(5), 0.5);
eq('streak floors at 50%, never below', SRS.streakMultiplier(20), 0.5);
eq('nextDueAt honors streak', SRS.nextDueAt(1, now, 1), now + 4 * 3600 * 1000 * 0.9);

const s0 = SRS.newItem(now);
eq('newItem starts with streak 0', s0.streak, 0);
const s1 = SRS.applyReview(s0, 0, s0.dueAt);
eq('correct review builds streak', s1.streak, 1);
eq('stage-2 interval compressed by streak 1', s1.dueAt, s0.dueAt + 8 * 3600 * 1000 * 0.9);
const s2 = SRS.applyReview(s1, 2, s1.dueAt); // incorrect resets streak
eq('incorrect resets streak', s2.streak, 0);

// one-sided filter: Burned is held until both sides are cleared
const oneSided = { stage: 8, dueAt: now, correct: 5, incorrect: 0, burnedAt: null, sides: ['reading'] };
const held = SRS.applyReview(oneSided, 0, now, ['reading']);
eq('one-sided item held at Enlightened', held.stage, 8);
eq('held item not burned', held.burnedAt, null);
ok('held item keeps sides', JSON.stringify(held.sides) === '["reading"]');
ok('held item still scheduled', SRS.isDue(held, held.dueAt + 1));
const both = SRS.applyReview(held, 0, now, ['meaning']);
eq('both sides cleared -> burns', both.stage, 9);
ok('both sides recorded', JSON.stringify(both.sides) === '["reading","meaning"]');
const legacy = SRS.applyReview({ stage: 8, dueAt: now, correct: 5, incorrect: 0, burnedAt: null }, 0, now, ['reading']);
eq('state without sides counts as both (backward compatible)', legacy.stage, 9);
const adv = SRS.applyReview({ stage: 7, dueAt: now, sides: ['meaning'] }, 0, now, ['meaning']);
eq('one-sided item still advances to Enlightened', adv.stage, 8);
const miss = SRS.applyReview(held, 1, now, []);
ok('a miss lowers the stage but keeps sides', miss.stage < 8 && JSON.stringify(miss.sides) === '["reading"]');
ok('newItem(sides) records the lesson side', JSON.stringify(SRS.newItem(now, ['reading']).sides) === '["reading"]');
ok('newItem() without sides adds no field', !('sides' in SRS.newItem(now)));

// --- levels 1-2 use WaniKani's accelerated Apprentice waits ---
const H = 3600 * 1000;
ok('levels 1 and 2 are fast, 3 is not', SRS.isFastLevel(1) && SRS.isFastLevel(2) && !SRS.isFastLevel(3));
eq('fast apprentice1 = 2h', SRS.nextDueAt(1, now, 0, true), now + 2 * H);
eq('fast apprentice2 = 4h', SRS.nextDueAt(2, now, 0, true), now + 4 * H);
eq('fast apprentice3 = 8h', SRS.nextDueAt(3, now, 0, true), now + 8 * H);
eq('fast apprentice4 = ~1d', SRS.nextDueAt(4, now, 0, true), now + 23 * H);
eq('guru wait is the same when fast', SRS.nextDueAt(5, now, 0, true), SRS.nextDueAt(5, now, 0));
eq('newItem fast', SRS.newItem(now, ['reading'], true).dueAt, now + 2 * H);
eq('applyReview fast', SRS.applyReview(SRS.newItem(now), 0, now, undefined, true).dueAt, now + 4 * H * 0.9);

// --- extra study credit: only once at least half the wait is over ---
const wait = { stage: 2, streak: 0, dueAt: now + 8 * H };
ok('no credit right after a review', !SRS.canCredit(wait, now));
ok('no credit just before halfway', !SRS.canCredit(wait, now + 4 * H - 1));
ok('credit from halfway', SRS.canCredit(wait, now + 4 * H));
ok('credit when due', SRS.canCredit(wait, now + 9 * H));
ok('halfway follows the streak-shortened wait', !SRS.canCredit({ stage: 2, streak: 5, dueAt: now + 4 * H }, now + 1 * H));
ok('halfway follows the fast wait', !SRS.canCredit({ stage: 2, streak: 0, dueAt: now + 4 * H }, now + 1 * H, true));
ok('no credit for burned or missing', !SRS.canCredit({ stage: 9, dueAt: null }, now) && !SRS.canCredit(undefined, now));
let rep = SRS.newItem(now), credits = 0;
for (let i = 0; i < 5; i++) if (SRS.canCredit(rep, now + 4 * H)) { rep = SRS.applyReview(rep, 0, now + 4 * H); credits++; }
eq('repeating at once is credited only once', credits, 1);

// --- a practice miss blocks credit, since the answer was just shown ---
const dueItem = { stage: 4, streak: 0, dueAt: now - H, correct: 3, incorrect: 0 };
const missed = SRS.practiceMiss(dueItem, now);
ok('practice miss leaves the schedule alone', missed.stage === 4 && missed.dueAt === dueItem.dueAt && missed.incorrect === 0);
eq('no credit right after a miss', SRS.creditPractice(missed, now + 1000), null);
ok('credit again half a wait after the miss', SRS.creditPractice(missed, now + 23.5 * H).stage === 5);
ok('a real review still works and clears the miss', SRS.applyReview(missed, 0, now).stage === 5
  && SRS.applyReview(missed, 0, now).missedAt === undefined);

// --- practice credit never just postpones a review ---
const heldItem = { stage: 8, streak: 0, dueAt: now, sides: ['reading'] };
eq('no credit when one-sided hold keeps the stage', SRS.creditPractice(heldItem, now, ['reading']), null);
eq('credit when the other side completes it', SRS.creditPractice(heldItem, now, ['meaning']).stage, 9);
eq('no credit too early', SRS.creditPractice(wait, now), null);

// --- an item that reached Guru stays passed ---
const guru = SRS.applyReview({ stage: 4, dueAt: now, streak: 3 }, 0, now);
ok('reaching guru passes', guru.stage === 5 && SRS.hasPassed(guru));
const dropped = SRS.applyReview(guru, 1, now);
ok('dropping below guru keeps the pass', dropped.stage < 5 && SRS.hasPassed(dropped));
ok('pass survives saved states from before the flag', SRS.hasPassed(SRS.applyReview({ stage: 6, dueAt: now }, 3, now)));
ok('apprentice has not passed', !SRS.hasPassed({ stage: 4 }) && !SRS.hasPassed(undefined));

// --- progress toward guru, for the level bar ---
eq('progress: not learned', SRS.guruProgress(undefined), 0);
ok('progress: grows every stage', [1, 2, 3, 4].every(n => SRS.guruProgress({ stage: n }) < SRS.guruProgress({ stage: n + 1 })));
eq('progress: full once passed', SRS.guruProgress(dropped), 1);

// --- Extra Study set: what can earn credit first, then what is missed most ---
const learned = (name, dueIn, correct, incorrect, more) => ({ name, state: { stage: 2, streak: 0, dueAt: now + dueIn * H, correct, incorrect, ...more } });
const pool = [
  learned('fine', 7, 9, 1), learned('new', 8, 0, 0), learned('hard', 7, 1, 3), learned('halfway', 4, 5, 0),
  learned('due', -1, 5, 0), learned('soon', 1, 0, 5), learned('just missed', 1, 1, 1, { missedAt: now - H }),
  { name: 'burned', state: { stage: 9, dueAt: null, correct: 9, incorrect: 0 } },
];
const names = (set) => set.map(e => e.name).join();
eq('set order', names(SRS.pickPractice(pool, now, 6)), 'due,soon,halfway,hard,just missed,fine');
eq('set size', SRS.pickPractice(pool, now, 3).length, 3);
eq('all when fewer', SRS.pickPractice(pool, now).length, pool.length);
eq('default size', SRS.pickPractice(Array.from({ length: 30 }, (_, i) => learned(i, i, 1, 0)), now).length, SRS.SET_SIZE);
eq('nothing learned', SRS.pickPractice([], now).length, 0);
eq('fast levels count from half of their own wait', names(SRS.pickPractice([learned('normal', 3, 1, 0), { ...learned('fast', 2, 1, 0), fast: true }, { ...learned('fast early', 2.5, 1, 0), fast: true }], now)), 'fast,normal,fast early');
const picks = new Set(Array.from({ length: 200 }, () => names(SRS.pickPractice([learned('a', 7, 1, 0), learned('b', 7, 1, 0)], now, 1))));
eq('ties are random', picks.size, 2);

// --- quiz order: blocks of ten items, each in the tier order ---
const quizItems = Array.from({ length: 34 }, (_, i) => ({ id: i, type: i % 3 ? 'vocab' : 'kanji', questions: i === 5 ? ['meaning'] : ['meaning', 'reading'] }));
const queue = SRS.quizQueue(quizItems);
eq('every question once', new Set(queue.map(q => q.id + q.qtype)).size, 67);
eq('no question extra', queue.length, 67);
let open = new Map(), mostOpen = 0, blocksOk = true;
for (const { id, qtype } of queue) {
  const left = open.get(id) || new Set(quizItems[id].questions);
  left.delete(qtype);
  if (left.size) open.set(id, left); else open.delete(id);
  mostOpen = Math.max(mostOpen, open.size);
}
ok(`at most ten items half answered (${mostOpen})`, mostOpen <= SRS.SET_SIZE);
for (let i = 0, start = 0; i < quizItems.length; i += SRS.SET_SIZE) {
  const ids = new Set();
  let end = start;
  while (end < queue.length && (ids.has(queue[end].id) || ids.size < Math.min(SRS.SET_SIZE, quizItems.length - i))) ids.add(queue[end++].id);
  const tiers = queue.slice(start, end).map(q => (quizItems[q.id].type === 'vocab' ? (q.qtype === 'reading' ? 0 : 1) : (q.qtype === 'meaning' ? 2 : 3)));
  if (tiers.some((t, n) => n && t < tiers[n - 1])) blocksOk = false;
  start = end;
}
ok('vocab reading, vocab meaning, kanji meaning, kanji reading in each block', blocksOk);
eq('the items are not reordered in place', quizItems.map(i => i.id).join(), Array.from({ length: 34 }, (_, i) => i).join());

console.log(`srs: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
