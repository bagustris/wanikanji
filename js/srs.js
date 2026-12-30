// WaniKani-faithful SRS engine. Browser (window.SRS) + Node.
// Stages 1..9. 9 = Burned (retired). Guru starts at stage 5.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SRS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HOUR = 3600 * 1000;
  const STAGES = {
    1: { name: 'Apprentice 1', interval: 4 * HOUR },
    2: { name: 'Apprentice 2', interval: 8 * HOUR },
    3: { name: 'Apprentice 3', interval: 23 * HOUR },       // ~1 day
    4: { name: 'Apprentice 4', interval: 47 * HOUR },       // ~2 days
    5: { name: 'Guru 1', interval: 167 * HOUR },            // ~1 week
    6: { name: 'Guru 2', interval: 335 * HOUR },            // ~2 weeks
    7: { name: 'Master', interval: 719 * HOUR },            // ~1 month
    8: { name: 'Enlightened', interval: 2879 * HOUR },      // ~4 months
    9: { name: 'Burned', interval: null },
  };
  // Levels 1-2 use WaniKani's accelerated Apprentice waits, so a beginner
  // isn't stuck for days on a handful of kanji. Guru and up are unchanged.
  const FAST_INTERVALS = { 1: 2 * HOUR, 2: 4 * HOUR, 3: 8 * HOUR, 4: 23 * HOUR };
  const MIN_STAGE = 1;
  const MAX_STAGE = 9;
  const GURU = 5;

  function stageName(stage) { return (STAGES[stage] || {}).name || '—'; }
  function isGuru(stage) { return stage >= GURU; }
  function isBurned(stage) { return stage >= MAX_STAGE; }
  function isFastLevel(level) { return level <= 2; }

  // Once an item has reached Guru it stays passed, even if it later drops, so
  // a level that was passed can't lock again. A stage at Guru also counts:
  // states saved before the `passed` flag existed don't carry it.
  function hasPassed(state) { return !!state && (!!state.passed || isGuru(state.stage)); }

  // 0..1 progress toward Guru, so the level bar moves on every stage gained.
  function guruProgress(state) {
    if (!state) return 0;
    return hasPassed(state) ? 1 : state.stage / GURU;
  }

  // Categorise for dashboard counts.
  function category(stage) {
    if (stage >= 9) return 'burned';
    if (stage === 8) return 'enlightened';
    if (stage === 7) return 'master';
    if (stage >= 5) return 'guru';
    return 'apprentice';
  }

  // Compute the next stage after a review.
  // incorrect = number of incorrect answers accrued this review for the item.
  // Correct (incorrect 0) advances one stage. Incorrect drops by
  // ceil(incorrect/2) * penalty, penalty=2 at/above Guru else 1 (WaniKani rule).
  function nextStage(current, incorrect) {
    if (incorrect <= 0) return Math.min(current + 1, MAX_STAGE);
    const penalty = isGuru(current) ? 2 : 1;
    const drop = Math.ceil(incorrect / 2) * penalty;
    return Math.max(current - drop, MIN_STAGE);
  }

  // Adaptive pacing: a streak of consecutive fully-correct reviews (no
  // incorrect answers on either subject) compresses the wait before the
  // next review, so consistently-known items reach Guru/Burn sooner than
  // WaniKani's fixed ladder — 10% shorter per streak review, floored at
  // 50% of the normal interval (never so fast it undermines retention).
  // A single incorrect review resets the streak to 0 (back to the normal
  // interval) — the existing stage-drop penalty in nextStage already
  // makes a miss slower, so this only needs to handle the speed-up side.
  function streakMultiplier(streak) {
    return Math.max(0.5, 1 - (streak || 0) * 0.1);
  }

  // Given a new stage and the current time (ms), return the next due timestamp.
  // Burned items return null (never scheduled again).
  // `fast`: use the accelerated waits (see isFastLevel).
  function nextDueAt(stage, nowMs, streak, fast) {
    const s = STAGES[stage];
    if (!s || s.interval == null) return null;
    const interval = (fast && FAST_INTERVALS[stage]) || s.interval;
    return nowMs + interval * streakMultiplier(streak);
  }

  // Whether a correct Extra Study answer counts as a review: the item is due,
  // or at least half its wait is over. Answering again right away doesn't
  // count, since that shows short-term memory rather than retention; nor does
  // answering soon after a practice miss, which showed the answer.
  function canCredit(state, nowMs, fast) {
    if (!state || state.dueAt == null || isBurned(state.stage)) return false;
    const wait = nextDueAt(state.stage, 0, state.streak, fast);
    if (state.missedAt && nowMs - state.missedAt < wait / 2) return false;
    return state.dueAt - nowMs <= wait / 2;
  }

  // A miss in Extra Study or a redrill: no penalty, only remembered for
  // canCredit. The next review clears it.
  function practiceMiss(state, nowMs) { return { ...state, missedAt: nowMs }; }

  // New state for a correct Extra Study answer, or null when it earns nothing.
  // Credit must gain a stage: an item held at Enlightened by a one-sided
  // filter would otherwise only have its review pushed further away.
  function creditPractice(state, nowMs, askedCleared, fast) {
    if (!canCredit(state, nowMs, fast)) return null;
    const next = applyReview(state, 0, nowMs, askedCleared, fast);
    return next.stage > state.stage ? next : null;
  }

  const SIDES = ['reading', 'meaning'];

  // Apply a review result to an item state
  // {stage, dueAt, correct, incorrect, streak, sides?}. Returns a new state object.
  //
  // `askedCleared` (optional) lists the question types answered without error
  // in this review. Under a one-sided question filter only one side is ever
  // asked, so each state remembers the sides cleared so far in `sides`
  // (JSON array; a state without it predates the filter and counts as both).
  // Burned is never scheduled again, so promotion into it is held at
  // Enlightened until both sides have been cleared at least once — a
  // one-sided learner still advances everywhere else.
  function applyReview(state, incorrect, nowMs, askedCleared, fast) {
    const cur = state.stage || 1;
    let ns = nextStage(cur, incorrect);
    let sides = state.sides;
    if (askedCleared) {
      sides = SIDES.filter(q => (state.sides || SIDES).includes(q) || askedCleared.includes(q));
    }
    if (ns === MAX_STAGE && sides && !SIDES.every(q => sides.includes(q))) ns = MAX_STAGE - 1;
    const streak = incorrect <= 0 ? (state.streak || 0) + 1 : 0;
    const { missedAt, ...rest } = state; // cleared by a review, see practiceMiss
    return {
      ...rest,
      stage: ns,
      streak,
      dueAt: nextDueAt(ns, nowMs, streak, fast),
      correct: (state.correct || 0) + (incorrect <= 0 ? 1 : 0),
      incorrect: (state.incorrect || 0) + (incorrect > 0 ? 1 : 0),
      burnedAt: isBurned(ns) ? nowMs : state.burnedAt || null,
      ...(sides ? { sides } : {}),
      ...(hasPassed(state) || isGuru(ns) ? { passed: true } : {}),
    };
  }

  // Fresh state for a newly-learned item.
  // `sides` (optional): question types cleared in the lesson, see applyReview.
  function newItem(nowMs, sides, fast) {
    return { stage: 1, dueAt: nextDueAt(1, nowMs, 0, fast), correct: 0, incorrect: 0, streak: 0, burnedAt: null,
      ...(sides ? { sides: [...sides] } : {}) };
  }

  function isDue(state, nowMs) {
    return state && state.dueAt != null && state.dueAt <= nowMs && !isBurned(state.stage);
  }

  // ---- planning a session: which items, in which order ----
  const SET_SIZE = 10;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // The next Extra Study set out of [{ state, fast }]: first the items that can
  // earn credit now, the closest to due first, then the ones missed most.
  // Ties are random.
  function pickPractice(entries, nowMs, n = SET_SIZE) {
    const missRate = ({ correct = 0, incorrect = 0 }) => incorrect / (correct + incorrect || 1);
    return shuffle(entries.map(entry => ({ entry, state: entry.state, credit: canCredit(entry.state, nowMs, entry.fast) })))
      .sort((a, b) => b.credit - a.credit || (a.credit && a.state.dueAt - b.state.dueAt) || missRate(b.state) - missRate(a.state))
      .slice(0, n)
      .map(x => x.entry);
  }

  // Blocked, not interleaved, by priority tier — reading before meaning for
  // the same type (a fresh reading shouldn't be spoiled by having just
  // typed the meaning), and vocab before kanji within each (reading real
  // words transfers to actual text more directly than isolated-glyph
  // drilling, so it's reinforced first): vocab reading, vocab meaning,
  // kanji meaning, kanji reading. Each tier is shuffled internally.
  function priorityTier(item, qtype) {
    if (item.type === 'vocab') return qtype === 'reading' ? 0 : 1;
    return qtype === 'meaning' ? 2 : 3;
  }

  // The questions of a quiz. An item is only saved once all its questions are
  // answered, so the tiers run over SET_SIZE items at a time: quitting a long
  // session loses the unfinished answers of one block, not of everything.
  function quizQueue(items) {
    const mixed = shuffle([...items]);
    const queue = [];
    for (let i = 0; i < mixed.length; i += SET_SIZE) {
      const tiers = [[], [], [], []];
      for (const item of mixed.slice(i, i + SET_SIZE)) {
        for (const qtype of item.questions) tiers[priorityTier(item, qtype)].push({ id: item.id, qtype });
      }
      queue.push(...tiers.flatMap(shuffle));
    }
    return queue;
  }

  return {
    STAGES, GURU, MAX_STAGE, MIN_STAGE, SET_SIZE,
    stageName, isGuru, isBurned, isFastLevel, hasPassed, guruProgress, canCredit, practiceMiss, creditPractice, category,
    nextStage, nextDueAt, streakMultiplier, applyReview, newItem, isDue,
    shuffle, pickPractice, quizQueue,
  };
});
