// WaniKanji controller. Depends on Kana, Grading, SRS, Progress, Data, Notes,
// SentencePractice, Writing, WritingPad.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const now = () => Date.now();

  // Explicit sentence playback is an on-demand aid, independent of voice
  // input and of the automatic-advance preference.
  function canSpeakJapanese() {
    return typeof window !== 'undefined' && !!window.speechSynthesis;
  }
  function speakJapanese(text) {
    if (!text || !canSpeakJapanese()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    window.speechSynthesis.speak(utterance);
  }

  // ---- unlock / progress helpers ----
  const stateOf = (id) => Progress.getItem(id);
  const isLearned = (id) => Progress.hasItem(id);
  const allKanji = () => Data.items.filter(i => i.type === 'kanji');
  const isShown = (id) => !$(id).classList.contains('hidden');

  // A kanji counts from the first time it reaches Guru (see SRS.hasPassed), so
  // a passed level stays passed.
  const passedKanji = (lvl) => Data.kanjiInLevel(lvl).filter(k => SRS.hasPassed(stateOf(k.id))).length;
  const kanjiNeeded = (lvl) => Math.ceil(Data.kanjiInLevel(lvl).length * 0.9);
  function levelPassed(lvl) {
    return Data.kanjiInLevel(lvl).length > 0 && passedKanji(lvl) >= kanjiNeeded(lvl);
  }
  // A level is open if it was jumped to (unlockedLevel) or the previous one
  // is passed; jumping never fakes SRS state for the skipped levels.
  function levelUnlocked(lvl) {
    return lvl === 1 || lvl <= Progress.settings().unlockedLevel || levelPassed(lvl - 1);
  }

  function prereqMet(item) {
    if (!levelUnlocked(item.level)) return false;
    if (item.type === 'vocab') return item.componentKanji.every(ch => isLearned('k:' + ch));
    return true;
  }
  function availableLessons() {
    const focus = Progress.settings().lessonLevel;
    // Kanji of the level being worked on come first, ahead of vocab left over
    // from earlier levels, because only kanji move the learner up a level.
    // After a jump that's the level jumped to or later, not a skipped one.
    const open = Data.levels().filter(l => levelUnlocked(l) && !levelPassed(l));
    const current = open.find(l => l >= Progress.settings().unlockedLevel) || open[0];
    const rank = i => (i.type === 'kanji' && i.level === current ? 0 : i.level);
    return Data.items
      .filter(i => !isLearned(i.id) && prereqMet(i) && (focus == null || i.level === focus))
      .sort((a, b) => rank(a) - rank(b));
  }
  function dueReviews(t) {
    // Bypass mode: every learned, non-burned item counts as due (ignores SRS
    // timing). Reviews still update the SRS, unlike Extra Study.
    if (Progress.settings().bypassSchedule) return learnedActive();
    return Data.items.filter(i => { const s = stateOf(i.id); return s && SRS.isDue(s, t); });
  }
  function learnedActive() {
    return Data.items.filter(i => { const s = stateOf(i.id); return s && !SRS.isBurned(s.stage); });
  }

  // ---- screen switching ----
  const SCREENS = ['dashboard', 'lesson', 'quiz', 'writing', 'summary'];
  function show(name) {
    stopMic(); // every screen change interrupts any active question
    Notes.close(); // keeps a memory aid still being typed
    if (name !== 'writing') writing = null;
    SCREENS.forEach(s => $('screen-' + s).classList.toggle('hidden', s !== name));
  }

  // ============================ DASHBOARD ============================
  function renderDashboard() {
    const t = now();
    const lessons = availableLessons();
    const reviews = dueReviews(t);
    const active = learnedActive();

    $('num-lessons').textContent = lessons.length;
    $('num-reviews').textContent = reviews.length;
    $('btn-lessons').disabled = lessons.length === 0;
    $('btn-reviews').disabled = reviews.length === 0;
    $('btn-extra').disabled = active.length === 0;
    $('btn-sentences').disabled = sentenceItems().length === 0;
    $('btn-writing').classList.toggle('hidden', !Progress.settings().writingPractice);
    $('btn-writing').disabled = !allKanji().some(k => isLearned(k.id));

    // SRS distribution
    const cats = { apprentice: 0, guru: 0, master: 0, enlightened: 0, burned: 0 };
    for (const i of Data.items) { const s = stateOf(i.id); if (s) cats[SRS.category(s.stage)]++; }
    const en = { apprentice: 'Apprentice', guru: 'Guru', master: 'Master', enlightened: 'Enlightened', burned: 'Burned' };
    // How many correct-in-a-row reviews move an item from the START of this
    // category into the next one (best case, no incorrect answers) — e.g.
    // a freshly-lessoned item enters Apprentice at stage 1 and needs 4
    // correct reviews to reach Guru (stage 5). Answers "how many reviews
    // until this kanji levels up?", which the tiles alone don't convey.
    const toNext = { apprentice: '4 correct to Guru', guru: '2 correct to Master', master: '1 correct to Enlightened', enlightened: '1 correct to Burned', burned: 'Max stage' };
    $('srs-distribution').innerHTML = Object.keys(cats).map(c =>
      `<div class="srs-cell srs-${c}"><span class="n">${cats[c]}</span><span class="k">${en[c]}</span><span class="nx">${toNext[c]}</span></div>`
    ).join('');

    // Level progress — show only unlocked levels plus the first locked one
    // (rendering all 60 would be an unusable wall of rows).
    const allLevels = Data.levels();
    const firstLocked = allLevels.find(l => !levelUnlocked(l));
    const shownLevels = allLevels.filter(l => levelUnlocked(l) || l === firstLocked);
    $('level-progress').innerHTML = shownLevels.map(lvl => {
      const ks = Data.kanjiInLevel(lvl);
      const kGuru = passedKanji(lvl);
      // Partial credit for kanji still on their way to Guru.
      const progress = ks.reduce((sum, k) => sum + SRS.guruProgress(stateOf(k.id)), 0);
      const unlocked = levelUnlocked(lvl);
      const passed = levelPassed(lvl);
      const status = passed ? '✓ passed' : unlocked ? 'in progress' : '🔒 locked';
      const focused = Progress.settings().lessonLevel === lvl;
      const action = !unlocked ? ''
        : `<button type="button" class="level-focus-btn${focused ? ' active' : ''}" data-focus="${lvl}" aria-pressed="${focused}">${focused ? 'Focused' : 'Study'}</button>`;
      return `<div class="level-row">
        <div class="level-row-head"><strong>Level ${lvl}</strong><span class="level-row-status"><span class="${unlocked ? '' : 'locked'}">${status}</span>${action}</span></div>
        <div class="level-bars">
          <div class="level-bar">
            <div class="level-bar-track"><div class="level-bar-fill fill-kanji-partial" style="width:${pct(progress, ks.length)}%"></div><div class="level-bar-fill fill-kanji" style="width:${pct(kGuru, ks.length)}%"></div></div>
            <div class="level-bar-label"><span>Kanji at Guru${passed ? '' : ` (${kanjiNeeded(lvl)} to pass)`}</span><span>${kGuru}/${ks.length}</span></div>
          </div>
        </div>
      </div>`;
    }).join('');

    // Lesson focus chip + jump control
    const focusLvl = Progress.settings().lessonLevel;
    $('lesson-focus').classList.toggle('hidden', focusLvl == null);
    if (focusLvl != null) $('lesson-focus-label').textContent = `Lessons from Level ${focusLvl} only`;
    const maxLvl = allLevels[allLevels.length - 1] || 1;
    $('level-jump-input').max = maxLvl;

    // Next review hint
    if (reviews.length === 0) {
      const upcoming = Data.items.map(i => stateOf(i.id)).filter(s => s && s.dueAt && s.dueAt > t);
      if (upcoming.length) {
        const next = Math.min(...upcoming.map(s => s.dueAt));
        $('next-review-hint').textContent = `Next review ${relTime(next - t)}. Extra Study counts from halfway through an item's wait.`;
      } else if (active.length === 0) {
        $('next-review-hint').textContent = 'Start with Lessons to learn your first kanji.';
      } else {
        $('next-review-hint').textContent = '';
      }
    } else {
      $('next-review-hint').textContent = '';
    }
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  function relTime(ms) {
    const h = ms / 3600000;
    if (h < 1) return `in ${Math.max(1, Math.round(ms / 60000))} min`;
    if (h < 24) return `in ${Math.round(h)} h`;
    return `in ${Math.round(h / 24)} d`;
  }

  // ============================ LESSONS ============================
  let lessonBatch = [], lessonIdx = 0;
  let lessonNote = null; // the shown card's memory aid; vocab cards have none

  // `continueId`: the button that gets the focus once the editor closes, so
  // Enter goes on as usual.
  function mountNote(box, item, continueId) {
    return Notes.mount(box, item, {
      parts: Data.radicalItemsFor(item),
      onEdit: () => { if (quiz) quiz.noteEdited = quiz.qToken; },
      onDone: () => $(continueId).focus(),
    });
  }

  function startLessons() {
    const size = Progress.settings().batchSize;
    lessonBatch = availableLessons().slice(0, size);
    if (!lessonBatch.length) return;
    lessonIdx = 0;
    show('lesson');
    renderLessonCard();
  }
  function renderLessonCard() {
    const item = lessonBatch[lessonIdx];
    $('lesson-progress').textContent = `${lessonIdx + 1} / ${lessonBatch.length}`;
    Notes.close();
    $('lesson-card').innerHTML = itemCardHTML(item);
    const noteBox = $('lesson-card').querySelector('.note');
    lessonNote = noteBox && mountNote(noteBox, item, 'btn-lesson-next');
    $('btn-lesson-prev').disabled = lessonIdx === 0;
    $('btn-lesson-next').innerHTML = lessonIdx === lessonBatch.length - 1
      ? 'クイズへ<span>Quiz Enter</span>' : '次 &rarr;<span>Enter</span>';
  }
  function lessonNext() {
    if (lessonIdx < lessonBatch.length - 1) { lessonIdx++; renderLessonCard(); }
    else startQuiz(lessonBatch.slice(), 'lesson');
  }
  function lessonPrev() { if (lessonIdx > 0) { lessonIdx--; renderLessonCard(); } }

  // Kanji with no independent reading (bound on'yomi morphemes like 性, 工)
  // are shown inside their most common compound/okurigana word instead of
  // alone, so the learner reads them the way they're actually used. The
  // OTHER character(s) get furigana (or are already kana); the target
  // itself is highlighted. Shared by the lesson card (first exposure) and
  // the reading-quiz glyph.
  function contextGlyphHTML(context) {
    return context.segments.map(seg => seg.target
      ? `<span class="ctx-target">${seg.text}</span>`
      : (seg.furigana ? `<ruby>${seg.text}<rt>${seg.furigana}</rt></ruby>` : `<span class="ctx-kana">${seg.text}</span>`)
    ).join('');
  }

  // Kun'yomi are stored as bare STEMS (正 -> ただ), which is not a word on its
  // own -- ただ only surfaces as 正しい / 正す. `kunForms` carries the
  // okurigana the stem needs, so render them dictionary-style with "・" at the
  // okurigana boundary (ただ・しい) and never teach a naked stem. `perStem`
  // caps how many forms of one stem to show: 1 for the compact card line, more
  // where there's room. Returns HTML: the okurigana is greyed, since it's
  // written after the kanji rather than read from it; the "・" stays so the
  // boundary doesn't depend on colour alone.
  function kunReadingList(item, perStem = 1) {
    const forms = item.kunForms || {};
    const out = [];
    for (const stem of item.readingsKun || []) {
      const f = forms[stem];
      if (f && f.length) out.push(...f.slice(0, perStem).map(x => x.replace(/\.(.*)$/, '<span class="okurigana">・$1</span>')));
      else out.push(stem);
    }
    return out;
  }

  function itemCardHTML(item) {
    if (item.type === 'vocab') {
      return `<span class="type-badge badge-vocab">Vocab 単語</span>
        <div class="glyph badge-vocab-glyph">${item.glyph}</div>
        <div class="primary-meaning">${item.meanings[0]}</div>
        <div class="readings">reading: <b>${item.primaryReadings.join('、')}</b></div>`;
    }
    const on = item.readingsOn.join('、') || '—';
    const kun = kunReadingList(item).join('、') || '—';
    // Radicals are a lightweight visual hint here, not a quizzable item:
    // just glyph + name, no SRS state of their own.
    const rads = Data.radicalItemsFor(item)
      .map(r => `<span class="rad${r.uncertain ? ' rad-uncertain' : ''}">${r.glyph} ${r.name}</span>`).join('');
    const glyphHTML = item.context
      ? `<div class="glyph badge-kanji-glyph quiz-glyph-context">${contextGlyphHTML(item.context)}</div>
         ${item.context.gloss ? `<p class="quiz-context-caption">${item.context.gloss}</p>` : ''}`
      : `<div class="glyph badge-kanji-glyph">${item.char}</div>`;
    // A context kanji is quizzed on the reading it has in THAT word (see
    // readingPrompt), so the lesson card has to say which of its readings
    // that is — otherwise the card teaches せい、しょう and the quiz then
    // accepts only one of them.
    const ctxReading = item.context && item.context.targetReading
      ? `<div class="readings">in <b>${item.context.word}</b>, ${item.char} is <b>${item.context.targetReading}</b></div>`
      : '';
    return `<span class="type-badge badge-kanji">Kanji 漢字</span>
      ${glyphHTML}
      <div class="primary-meaning">${item.meanings[0]}</div>
      <div class="readings">on: <b>${on}</b> &nbsp; kun: <b>${kun}</b></div>
      ${ctxReading}
      <div class="composition">Made of: ${rads || '—'}</div>
      <div class="note"></div>
      ${itemInfoHTML(item).html}`;
  }

  // ============================ QUIZ ENGINE ============================
  // Shared by lessons-quiz, reviews, extra study.
  // mode: 'lesson' | 'review' | 'extra' | 'redrill' | 'sentence'
  let quiz = null;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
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

  // Restrict every quiz (lessons, reviews, extra study, redrill) to one
  // question type, e.g. reading-only for learners who don't read English.
  // An item's SRS state advances once all the questions *asked* are cleared,
  // so a reading-only review still schedules normally. Items left with no
  // questions are dropped. Never falls back to the excluded type (a
  // reading-only learner must not suddenly get meanings): a redrill whose
  // misses were all on the other side simply has nothing to ask.
  function applyQuestionFilter(items) {
    const f = Progress.settings().questionFilter;
    if (f !== 'reading' && f !== 'meaning') return { items, filtered: false };
    // Sentence practice has one question type of its own, so it isn't filtered.
    const kept = items
      .map(it => (it.type === 'sentence' ? it : { ...it, questions: it.questions.filter(q => q === f) }))
      .filter(it => it.questions.length);
    return { items: kept, filtered: true };
  }

  function startQuiz(allItems, mode) {
    Progress.reload(); // pick up a filter change made in another tab
    const { items, filtered } = applyQuestionFilter(allItems);
    if (!items.length) return;
    const perItem = {};
    const tiers = [[], [], [], []];
    for (const it of items) {
      perItem[it.id] = { item: it, incorrect: 0, remaining: new Set(it.questions), erred: false, erredTypes: new Set() };
      for (const q of it.questions) {
        tiers[priorityTier(it, q)].push({ id: it.id, qtype: q });
      }
    }
    const queue = tiers.flatMap(shuffle);
    quiz = { queue, perItem, mode, filtered, total: queue.length, done: 0, finished: [], answeredCorrect: 0, answeredWrong: 0, credited: 0, qToken: 0 };
    show('quiz');
    nextQuestion();
  }

  // Practice sessions don't touch the lifetime answer stats.
  function isPractice() { return ['extra', 'redrill', 'sentence'].includes(quiz.mode); }

  function sentenceItems() { return SentencePractice.itemsFor(allKanji(), isLearned); }

  function startSentences() {
    const items = shuffle(sentenceItems()).slice(0, SentencePractice.SESSION_SIZE);
    if (items.length) startQuiz(items, 'sentence');
  }

  function sentenceHTML(item) {
    const { before, target, after } = SentencePractice.split(item);
    return `${before}<mark class="ctx-target">${target}</mark>${after}`;
  }

  function recordMiss(id) {
    if (!isPractice()) return Progress.recordAnswer(false);
    // Saved at once, so quitting the session doesn't lose it.
    const s = stateOf(id);
    if (s) Progress.setItem(id, SRS.practiceMiss(s, now()));
  }

  function currentItem() { return quiz.perItem[quiz.queue[0].id].item; }

  // The answer input and mic button always enable/disable together (no mic
  // input once an answer is locked in) — one place to pair them so a future
  // terminal state can't forget one half.
  function setAnswerInputEnabled(enabled) {
    $('quiz-input').disabled = !enabled;
    $('quiz-mic').disabled = !enabled;
  }

  function nextQuestion() {
    stopMic();
    quiz.qToken++; // invalidates any stale auto-advance timer from the previous question
    if (quiz.queue.length === 0) return finishQuiz();
    const q = quiz.queue[0];
    const item = quiz.perItem[q.id].item;
    $('quiz-progress').textContent = `${quiz.done} / ${quiz.total}`;
    const isReading = q.qtype === 'reading';
    const glyph = $('quiz-glyph');
    const caption = $('quiz-context-caption');
    // The context is what gets graded, not just displayed: showing 可能性
    // makes せい the only answer for 性 (see readingPrompt). No caption
    // here: contextGlyphHTML already renders the full context word, and no
    // gloss is shown (reading and meaning are both quizzed this session, so
    // a gloss would give away the meaning answer).
    if (item.type === 'sentence') {
      glyph.innerHTML = sentenceHTML(item);
      glyph.className = 'quiz-glyph quiz-sentence';
    } else if (isReading && item.context) {
      glyph.innerHTML = contextGlyphHTML(item.context);
      glyph.className = 'quiz-glyph quiz-glyph-context ' + item.type;
    } else {
      glyph.textContent = item.glyph;
      glyph.className = 'quiz-glyph ' + item.type;
    }
    caption.textContent = '';
    caption.classList.add('hidden');
    $('quiz-type-badge').textContent = { vocab: 'Vocab', sentence: 'Sentence' }[item.type] || 'Kanji';
    $('quiz-type-badge').className = 'type-badge badge-' + item.type;
    const qtypeClass = isReading ? 'qtype-reading' : 'qtype-meaning';
    const label = item.type === 'sentence'
      ? `読み方 <b class="${qtypeClass}">Reading</b> of the highlighted word (hiragana)`
      : isReading
      ? `読み方 <b class="${qtypeClass}">Reading</b> (hiragana)`
      : `意味 <b class="${qtypeClass}">Meaning</b>`;
    // The reading<->meaning switch is the easiest thing to miss, and a missed
    // switch means a typed answer in the wrong language. So the whole card
    // takes the question type's colour, and the prompt becomes a banner that
    // flashes when the type differs from the previous question.
    const switched = quiz.lastQtype && quiz.lastQtype !== q.qtype;
    quiz.lastQtype = q.qtype;
    const card = $('quiz-card');
    card.classList.remove('card-reading', 'card-meaning');
    card.classList.add(isReading ? 'card-reading' : 'card-meaning');
    $('quiz-prompt').innerHTML = label;
    $('quiz-prompt').classList.remove('switched');
    if (switched) { void $('quiz-prompt').offsetWidth; $('quiz-prompt').classList.add('switched'); }
    const input = $('quiz-input');
    input.value = '';
    input.className = 'quiz-input ' + (isReading ? 'mode-reading' : 'mode-meaning');
    setAnswerInputEnabled(true);
    input.lang = isReading ? 'ja' : 'en';
    input.placeholder = isReading ? 'reading (hiragana)…' : 'meaning (English)…';
    $('quiz-feedback').textContent = '';
    $('quiz-feedback').className = 'quiz-feedback';
    $('quiz-continue').classList.add('hidden');
    $('item-info').classList.add('hidden');
    $('item-info').replaceChildren();
    Notes.close();
    quiz.note = null;
    $('item-note').classList.add('hidden');
    $('item-note').replaceChildren();
    quiz.awaitingContinue = false;
    input.focus();
  }

  // What a reading question accepts depends on WHAT THE PROMPT SHOWS.
  //
  //   context prompt (可能性 with 性 highlighted) — the question has exactly
  //     one answer, the reading the target has in THAT word. Accepting 性's
  //     other on'yomi here taught nothing: the word on screen decides.
  //   bare glyph (正) — "how is this kanji read on its own", so a bound kun
  //     stem is not an answer to it: ただ only exists as 正しい / 正す. The
  //     keys of `kunForms` ARE the bound stems, and each form's okurigana
  //     rebuilds the word it lives in (ただ.しい -> 正しい) for the nudge.
  //
  // Readings that are valid for the character but not for this prompt come
  // back as `others`: answering one is a misread of the question, not a
  // mistake to penalise, so the caller nudges instead of marking it wrong.
  function readingPrompt(item) {
    if (item.type === 'sentence') return SentencePractice.readingPrompt(item);
    const all = item.acceptReadings || [];
    if (item.type !== 'kanji') {
      // Vocab: every listed reading, or just the primary one under Strict.
      let accept = Progress.settings().strictReadings ? (item.primaryReadings || []) : all;
      if (!accept.length) accept = all;
      return {
        accept,
        others: all.filter(r => !accept.includes(r)),
        note: (r) => `${r} is an accepted reading of ${item.glyph}, but this card is looking for ${accept.slice(0, 3).join('、')}.`,
      };
    }
    const ctx = item.context;
    if (ctx && ctx.targetReading) {
      return {
        accept: [ctx.targetReading],
        others: all,
        note: (r) => `${r} is a reading of ${item.char}, but in ${ctx.word} it's ${ctx.targetReading}.`,
      };
    }
    const bound = item.kunForms || {};
    let accept = Progress.settings().strictReadings
      ? (item.primaryReadings || [])
      : all.filter(r => !bound[r]);
    if (!accept.length) accept = all;                 // never leave a question unanswerable
    const others = all.filter(r => !accept.includes(r));
    return {
      accept,
      others,
      note: (r) => bound[r]
        ? `${r} is how ${item.char} is read in ${stemWords(item, r).join('・')} — this card asks for ${item.char} on its own.`
        : `${r} is a reading of ${item.char}, but this card is looking for ${accept.slice(0, 3).join('、')}.`,
    };
  }

  // 正 + the okurigana of ただ.しい / ただ.す -> ["正しい", "正す"]. Two is
  // enough to make the point; 直's third form (直き) is just noise.
  function stemWords(item, stem) {
    return ((item.kunForms || {})[stem] || [])
      .slice(0, 2)
      .map(f => item.char + (f.split('.')[1] || ''));
  }

  function acceptedFor(item, qtype) {
    if (qtype === 'reading') return readingPrompt(item).accept;
    return item.meanings;
  }

  // Shared "answer again, no penalty" display for reading nudges and
  // wrong-type slips.
  function showNudge(val, modeClass, message) {
    const input = $('quiz-input');
    stopMic();
    input.value = val;
    input.className = `quiz-input ${modeClass} nudge shake`;
    $('quiz-feedback').textContent = message;
    $('quiz-feedback').className = 'quiz-feedback nudge';
    setTimeout(() => input.classList.remove('shake'), 300);
    input.select();
  }

  function submitAnswer() {
    if (quiz.awaitingContinue) return advance();
    const q = quiz.queue[0];
    const rec = quiz.perItem[q.id];
    const item = rec.item;
    const input = $('quiz-input');
    let val = input.value.trim();
    if (!val) return;
    const raw = val;
    let result;
    if (q.qtype === 'reading') {
      val = Kana.toHiragana(val);
      const prompt = readingPrompt(item);
      const verdict = Grading.classifyReading(val, prompt.accept, prompt.others);
      // A real reading of the character, just not the one this prompt asks
      // for: say which and let them answer again. No SRS effect, no stat —
      // penalising this would teach that the reading itself is wrong.
      if (verdict === 'off-prompt') {
        showNudge(val, 'mode-reading', prompt.note(Grading.stripReading(val)));
        return;
      }
      if (verdict === 'wrong' && Grading.isWrongType('reading', raw, val, item.meanings, (item.meanings || []).map(Kana.toHiragana))) {
        showNudge(raw, 'mode-reading', 'This is a Reading question — answer in hiragana. (No penalty.)');
        return;
      }
      result = { correct: verdict === 'correct', exact: true };
    } else {
      result = Grading.gradeMeaning(val, acceptedFor(item, 'meaning'));
      if (!result.correct) {
        if (Grading.isWrongType('meaning', raw, raw, item.meanings)) {
          showNudge(raw, 'mode-meaning', 'This is a Meaning question — answer in English. (No penalty.)');
          return;
        }
      }
    }

    if (result.correct) {
      stopMic();
      input.value = val;
      input.className = 'quiz-input correct';
      setAnswerInputEnabled(false);
      $('quiz-feedback').textContent = result.exact === false ? '正解！ (close enough)' : '正解！ Correct';
      $('quiz-feedback').className = 'quiz-feedback correct';
      quiz.answeredCorrect++;
      if (!isPractice()) Progress.recordAnswer(true);
      rec.remaining.delete(q.qtype);
      quiz.queue.shift();
      quiz.done++;
      const itemResolved = rec.remaining.size === 0;
      if (itemResolved) resolveItem(rec);
      const infoShown = maybeShowItemInfo(item, q.qtype, itemResolved);
      const noteShown = maybeShowNote(rec, itemResolved);
      $('quiz-continue').classList.remove('hidden');
      quiz.awaitingContinue = true;
      // Guarded by qToken (not just awaitingContinue): a fast run of correct
      // answers with Auto-advance on could otherwise let this timer fire
      // after the learner has already moved on to a *later* question, and
      // cut that question's own feedback display short.
      if (Progress.settings().autoAdvance) {
        // Longer hold when item info actually rendered something to read —
        // not just because the setting is on (a placeholder needs no hold).
        const delay = infoShown || noteShown ? 5000 : 700;
        const token = quiz.qToken;
        setTimeout(() => {
          // Opening the memory aid's editor cancels the advance for good.
          if (quiz && quiz.awaitingContinue && quiz.qToken === token && quiz.noteEdited !== token) advance();
        }, delay);
      }
    } else {
      stopMic(); // don't let a stale in-flight result overwrite the retry
      input.className = 'quiz-input incorrect shake';
      $('quiz-feedback').textContent = 'ちがう… try again (or press Esc to reveal)';
      $('quiz-feedback').className = 'quiz-feedback incorrect';
      rec.incorrect++;
      rec.erred = true;
      rec.erredTypes.add(q.qtype);
      quiz.answeredWrong++;
      recordMiss(rec.item.id);
      setTimeout(() => input.classList.remove('shake'), 300);
      input.select();
    }
  }

  const REVEAL_READING_CAP = 6;
  function revealReadings(item) {
    const accepted = readingPrompt(item).accept.map(Grading.stripReading);
    const primary = (item.primaryReadings || []).map(Grading.stripReading).filter(r => accepted.includes(r));
    const ordered = [...new Set([...primary, ...accepted])];
    return ordered.slice(0, REVEAL_READING_CAP).join('、') + (ordered.length > REVEAL_READING_CAP ? '、…' : '');
  }

  // Reveal answer & skip this question (counts as incorrect, clears it).
  function revealSkip() {
    if (quiz.awaitingContinue) return;
    stopMic();
    const q = quiz.queue[0];
    const rec = quiz.perItem[q.id];
    const item = rec.item;
    // Reveal what grading would accept (respects Strict-readings mode), with
    // the primary reading(s) first and the tail capped -- the accepted list
    // includes every kun stem plus its okurigana forms, which for a kanji like
    // 下 runs to a dozen entries nobody reads off a feedback line.
    const answer = q.qtype === 'reading'
      ? revealReadings(item)
      : item.meanings.join(', ');
    const input = $('quiz-input');
    input.value = answer;
    input.className = 'quiz-input incorrect';
    setAnswerInputEnabled(false);
    rec.erred = true;
    rec.erredTypes.add(q.qtype);
    rec.incorrect++;
    recordMiss(rec.item.id);
    $('quiz-feedback').textContent = `Answer: ${answer}`;
    $('quiz-feedback').className = 'quiz-feedback incorrect';
    rec.remaining.delete(q.qtype);
    quiz.queue.shift();
    quiz.done++;
    const itemResolved = rec.remaining.size === 0;
    if (itemResolved) resolveItem(rec);
    maybeShowItemInfo(item, q.qtype, itemResolved);
    maybeShowNote(rec, itemResolved);
    $('quiz-continue').classList.remove('hidden');
    quiz.awaitingContinue = true;
  }

  function resolveItem(rec) {
    quiz.finished.push(rec);
    // Sides answered without error — under a one-sided filter only one side
    // is asked, and SRS.applyReview won't burn an item until both are cleared.
    const cleared = rec.item.questions.filter(q => !rec.erredTypes.has(q));
    const fast = SRS.isFastLevel(rec.item.level);
    if (quiz.mode === 'lesson') {
      Progress.setItem(rec.item.id, SRS.newItem(now(), cleared, fast));
    } else if (quiz.mode === 'review') {
      // No state means progress was reset mid-review (here or in another tab):
      // drop the result rather than bring the item back.
      const cur = stateOf(rec.item.id);
      if (cur) Progress.setItem(rec.item.id, SRS.applyReview(cur, rec.incorrect, now(), cleared, fast));
    } else if (quiz.mode === 'extra' && !rec.erred) {
      // Extra Study can only help: a correct answer counts as a review once the
      // item is far enough into its wait, a miss changes nothing.
      const next = SRS.creditPractice(stateOf(rec.item.id), now(), cleared, fast);
      if (next) { Progress.setItem(rec.item.id, next); quiz.credited++; }
    }
    // redrill: no SRS change (the answer was shown a moment ago)
  }

  function advance() {
    quiz.awaitingContinue = false;
    nextQuestion();
  }

  // Items missed in the most recently finished session, offered back for
  // an immediate redrill (see btn-summary-redrill below) — retrieval
  // practice right after a miss is one of the more effective uses of a
  // typed-input trainer, and doesn't need to wait for the SRS to re-queue
  // the item hours/days later.
  let lastMissedItems = [];

  // Redrill is offered only when the current question filter leaves something
  // to ask (a reading-only learner whose misses were all meanings has nothing).
  function updateRedrillButton() {
    const askable = applyQuestionFilter(lastMissedItems).items.length > 0;
    $('btn-summary-redrill').classList.toggle('hidden', !askable);
  }

  function finishQuiz() {
    const missed = quiz.finished.filter(r => r.erred);
    const correctItems = quiz.finished.filter(r => !r.erred);
    show('summary');
    const titleMap = { lesson: 'レッスン完了！', review: '復習完了！', extra: '練習完了！', redrill: '練習完了！', sentence: '練習完了！' };
    $('summary-title').innerHTML = `${titleMap[quiz.mode]}<span>Session complete</span>`;
    $('summary-stats').innerHTML =
      `<div class="summary-stat"><strong>${quiz.finished.length}</strong><span>Items</span></div>
       <div class="summary-stat"><strong style="color:var(--correct)">${correctItems.length}</strong><span>No errors</span></div>
       <div class="summary-stat"><strong style="color:var(--incorrect)">${missed.length}</strong><span>Had errors</span></div>`
      + (quiz.mode === 'extra' ? `<div class="summary-stat"><strong>${quiz.credited}</strong><span>Counted as reviews</span></div>` : '');
    $('summary-items').innerHTML = quiz.finished.map(r =>
      `<span class="summary-chip ${r.erred ? 'missed' : ''}">${r.item.glyph}</span>`).join('');
    // Redrill only the side(s) actually missed — an item erred on reading
    // shouldn't force a meaning question back into the redrill queue (and
    // vice versa), since that's a needless double drill of an already-known side.
    lastMissedItems = missed.map(r => ({ ...r.item, questions: [...r.erredTypes] }));
    updateRedrillButton();
    quiz = null;
  }

  // ============================ ITEM INFO ============================
  // `qtype` is the question just answered, `resolved` means both the
  // item's reading and meaning questions are now answered this session.
  // Meanings/readings are shown only for the side just tested (plus the
  // other side once resolved) — reading and meaning questions for the
  // same item land in different queue blocks (see startQuiz), so showing
  // the meaning right after a correct *reading* answer would hand the
  // learner that item's still-pending meaning question, and vice versa.
  // In a filtered session the other side is never asked, so it stays hidden
  // for kanji; vocab still shows it, since a word's reading is of little use
  // without its meaning and there is no pending question to give away.
  // Returns whether the panel ended up with real content (vs. just the
  // "no examples" placeholder), so callers can size a hold time around it.
  function maybeShowItemInfo(item, qtype, resolved) {
    // The sentence's reading and translation are the answer, not extra info.
    if (item.type === 'sentence') {
      $('item-info').innerHTML = sentenceInfoHTML(item);
      $('item-info').classList.remove('hidden');
      enableSentencePlayback(item);
      return true;
    }
    if (!Progress.settings().showItemInfo) return false;
    const showBoth = resolved && (!quiz.filtered || item.type === 'vocab');
    const { html, hasContent } = itemInfoHTML(item, {
      showMeanings: qtype === 'meaning' || showBoth,
      showReadings: qtype === 'reading' || showBoth,
    });
    $('item-info').innerHTML = html;
    $('item-info').classList.remove('hidden');
    enableSentencePlayback(item);
    return hasContent;
  }

  function enableSentencePlayback(item) {
    const sentence = $('item-info').querySelector('.sentence-play');
    if (!sentence || !item.sentence || !canSpeakJapanese()) return;
    sentence.classList.add('is-playable');
    sentence.addEventListener('click', () => speakJapanese(item.sentence.sentence));
  }

  // The kanji's memory aid, only once none of its questions are pending: a note
  // often contains the answer.
  function maybeShowNote(rec, resolved) {
    const { item } = rec;
    if (!Notes.showInQuiz({ type: item.type, resolved, erred: rec.erred, note: Progress.note(item.id) })) return false;
    $('item-note').classList.remove('hidden');
    quiz.note = mountNote($('item-note'), item, 'quiz-continue');
    return true;
  }

  function sentenceInfoHTML(item) {
    const s = item.sentence;
    return `<div class="item-info">
      <div class="info-section info-reading"><h4>読み · Reading here</h4><p class="meta-line">${s.target}（${s.reading}）</p></div>
      ${s.gloss ? `<div class="info-section info-meaning"><h4>意味 · Meaning</h4><p class="meta-line">${s.gloss}</p></div>` : ''}
      <div class="info-section info-sentence"><h4>例文 · Sentence</h4>
        <button type="button" class="sentence sentence-play" aria-label="例文を読み上げる Play the sentence">${s.sentence}</button>
        ${s.translation ? `<p class="sentence-tr">${s.translation}</p>` : ''}
      </div></div>`;
  }

  function itemInfoHTML(item, { showMeanings = false, showReadings = false } = {}) {
    let meaning = '';
    if (showMeanings && item.meanings && item.meanings.length) {
      meaning = `<div class="info-section info-meaning"><h4>意味 · Meanings</h4><p class="meta-line">${item.meanings.join(', ')}</p></div>`;
    }
    // Vocab puts the reading first, with the meaning below it.
    let meta = item.type === 'vocab' ? '' : meaning;
    if (showReadings && item.type === 'vocab' && item.primaryReadings && item.primaryReadings.length) {
      meta += `<div class="info-section info-reading"><h4>読み · Reading</h4><p class="meta-line">${item.primaryReadings.join('、')}</p></div>`;
    } else if (showReadings && ((item.readingsOn && item.readingsOn.length) || (item.readingsKun && item.readingsKun.length))) {
      meta += '<div class="info-section info-reading"><h4>読み · Readings</h4><p class="meta-line">';
      if (item.readingsOn && item.readingsOn.length) meta += `<span class="reading-group">音 On: ${item.readingsOn.join('、')}</span>`;
      if (item.readingsKun && item.readingsKun.length) meta += `<span class="reading-group">訓 Kun: ${kunReadingList(item, 3).join('、')}</span>`;
      meta += '</p></div>';
    }
    if (item.type === 'vocab') meta += meaning;
    let examples = '';
    if (item.examples && item.examples.length) {
      examples += '<div class="info-section info-words"><h4>例の言葉 · Example words</h4><div class="word-list">';
      examples += item.examples.map(w =>
        `<div class="word"><span class="jp">${w.word}</span><span class="rd">${w.reading}</span><span class="gl">${w.gloss}</span></div>`
      ).join('');
      examples += '</div></div>';
    }
    if (item.sentence) {
      examples += '<div class="info-section info-sentence"><h4>例文 · Example sentence</h4>';
      examples += `<button type="button" class="sentence sentence-play" aria-label="例文を読み上げる Play example sentence">${item.sentence.sentence}</button>`;
      if (item.sentence.translation) examples += `<p class="sentence-tr">${item.sentence.translation}</p>`;
      examples += '</div>';
    }
    const hasContent = !!(meta || examples);
    const body = meta + (examples || '<p class="sentence-tr">No example words available.</p>');
    return { html: `<div class="item-info">${body}</div>`, hasContent };
  }

  // ============================ WRITING FROM MEMORY ============================
  // Optional practice. Results go to Progress.setWriting only; nothing here
  // touches an item's SRS state, the answer stats or the level gates.
  // `writing`: { queue: [{ item, prompt, retry }], card, done, total, results }
  let writing = null;
  let writingPad = null;

  // Stroke data is one 1.7 MB file, fetched when writing practice is on. A
  // failed fetch is retried next time; without it the plain glyph is shown.
  let strokesRequest = null;
  function loadStrokes() {
    strokesRequest = strokesRequest || fetch('data/strokes.json')
      .then(res => { if (!res.ok) throw new Error(res.status); return res.json(); })
      .then(data => data.strokes)
      .catch(() => { strokesRequest = null; return {}; });
    return strokesRequest;
  }

  function startWriting() {
    const kanji = allKanji();
    const index = Writing.indexWords(kanji);
    const prompts = new Map();
    const askable = kanji.filter(k => {
      if (!isLearned(k.id)) return false;
      const prompt = Writing.promptFor(k, index, kanji);
      if (prompt) prompts.set(k.id, prompt);
      return !!prompt;
    });
    const items = Writing.pick(askable, Progress.writing());
    if (!items.length) return;
    loadStrokes();
    show('writing');
    writing = {
      queue: items.map(item => ({ item, prompt: prompts.get(item.id), retry: false })),
      card: null, done: 0, total: items.length, results: [],
    };
    nextWriting();
  }

  function nextWriting() {
    if (!writing.queue.length) return finishWriting();
    const { item, prompt, retry } = writing.queue[0];
    writing.card = Writing.newCard(now());
    $('writing-progress').textContent = retry ? 'もう一度 Again' : `${writing.done} / ${writing.total}`;
    const readings = [
      item.readingsOn.length ? `on: <b>${item.readingsOn.join('、')}</b>` : '',
      item.readingsKun.length ? `kun: <b>${kunReadingList(item).join('、')}</b>` : '',
    ].filter(Boolean).join(' &nbsp; ');
    $('writing-prompt').innerHTML = `<div class="primary-meaning">${prompt.meanings.join(', ')}</div>
      <div class="readings">${readings}</div>
      ${prompt.word ? `<p class="writing-word"><span class="jp">${prompt.word.text.replaceAll(Writing.BLANK, `<b class="writing-blank">${Writing.BLANK}</b>`)}</span>
        <span class="rd">${prompt.word.reading}</span> <span class="gl">${prompt.word.gloss}</span></p>` : ''}`;
    // The answer is not in the page until it is asked for.
    $('writing-model').replaceChildren();
    $('writing-model-box').classList.add('hidden');
    $('writing-boxes').classList.remove('revealed');
    $('writing-also').classList.add('hidden');
    $('writing-also').textContent = '';
    $('writing-grade-row').classList.add('hidden');
    $('writing-grade-row').querySelector('.writing-question').textContent = '';
    $('writing-reveal-row').classList.remove('hidden');
    writingPad.clear();
    $('btn-writing-reveal').focus();
  }

  function revealWriting() {
    const card = Writing.reveal(writing.card, now());
    if (card === writing.card) return;
    writing.card = card;
    const { item, prompt } = writing.queue[0];
    $('writing-model').textContent = item.char;
    $('writing-model-box').classList.remove('hidden');
    $('writing-boxes').classList.add('revealed');
    loadStrokes().then(strokes => {
      if (!writing || writing.card.state !== 'revealed' || writing.queue[0].item !== item || !strokes[item.char]) return;
      $('writing-model').innerHTML = strokeOrderSVG(item.char, strokes[item.char]);
    });
    if (prompt.alsoFits.length) {
      $('writing-also').textContent = `Also fits ${prompt.word.text}（${prompt.word.reading}）: `
        + prompt.alsoFits.map(k => `${k.char} ${k.meanings[0]}`).join(', ');
      $('writing-also').classList.remove('hidden');
    }
    $('writing-reveal-row').classList.add('hidden');
    $('writing-grade-row').classList.remove('hidden');
    $('writing-grade-row').querySelector('.writing-question').textContent = `${item.char} — did you write it from memory?`;
  }

  // Strokes draw themselves one after another; the numbers give the order
  // without the animation too (reduced motion, or once it has finished).
  function strokeOrderSVG(char, paths) {
    const strokes = paths.map((d, i) => `<path d="${d}" pathLength="1" style="animation-delay:${i * 0.45}s"/>`).join('');
    const numbers = Writing.numberSpots(paths).map((spot, i) =>
      (spot ? `<text x="${spot.x}" y="${spot.y}">${i + 1}</text>` : '')).join('');
    return `<svg viewBox="0 0 109 109" role="img" aria-label="Stroke order of ${char}, ${paths.length} strokes">${strokes}${numbers}</svg>`;
  }

  function gradeWriting(ok) {
    const card = Writing.grade(writing.card, ok, now());
    if (card === writing.card) return;
    const { item, prompt, retry } = writing.queue.shift();
    // The first try is what counts; a repeat at the end is only practice.
    if (!retry) {
      Progress.setWriting(item.id, Writing.record(Progress.writing()[item.id], ok, now()));
      writing.results.push({ item, ok });
      writing.done++;
    }
    if (!ok) writing.queue.push({ item, prompt, retry: true });
    nextWriting();
  }

  function finishWriting() {
    const { results } = writing;
    const written = results.filter(r => r.ok).length;
    lastMissedItems = []; // nothing here belongs to the typed redrill
    show('summary');
    $('summary-title').innerHTML = '練習完了！<span>Writing practice complete</span>';
    $('summary-stats').innerHTML =
      `<div class="summary-stat"><strong>${results.length}</strong><span>Kanji</span></div>
       <div class="summary-stat"><strong style="color:var(--correct)">${written}</strong><span>Written first time</span></div>
       <div class="summary-stat"><strong style="color:var(--incorrect)">${results.length - written}</strong><span>Not yet</span></div>`;
    $('summary-items').innerHTML = results.map(r =>
      `<span class="summary-chip ${r.ok ? '' : 'missed'}">${r.item.glyph}</span>`).join('');
    updateRedrillButton();
  }

  function initWriting() {
    writingPad = WritingPad.create($('writing-canvas'), isEmpty => {
      $('btn-writing-undo').disabled = isEmpty;
      $('btn-writing-clear').disabled = isEmpty;
    });
    $('btn-writing-undo').addEventListener('click', () => writingPad.undo());
    $('btn-writing-clear').addEventListener('click', () => writingPad.clear());
    $('btn-writing-reveal').addEventListener('click', () => { if (writing) revealWriting(); });
    $('btn-writing-again').addEventListener('click', () => { if (writing) gradeWriting(false); });
    $('btn-writing-ok').addEventListener('click', () => { if (writing) gradeWriting(true); });
  }

  // ============================ SETTINGS ============================
  // Shared by the gear-icon click and the 's' keyboard shortcut, so opening
  // settings always stops any in-flight mic recognition first — the
  // settings overlay layers on top of the quiz screen rather than hiding
  // it (so show() doesn't run), and a stray voice result landing while
  // (or after) settings is open would otherwise overwrite #quiz-input out
  // from under the learner.
  function openSettings() {
    stopMic();
    $('settings-overlay').classList.remove('hidden');
  }

  function syncSettings() {
    const s = Progress.settings();
    $('setting-item-info').checked = s.showItemInfo;
    $('setting-romaji').checked = s.romajiInput;
    $('setting-strict').checked = s.strictReadings;
    $('setting-bypass').checked = s.bypassSchedule;
    $('setting-writing').checked = s.writingPractice;
    document.querySelectorAll('#setting-qfilter .segmented-btn').forEach(b => {
      const on = b.dataset.value === s.questionFilter;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
    });
    $('setting-auto-next').checked = s.autoAdvance;
    const batchBtns = [...document.querySelectorAll('#setting-batch .segmented-btn')];
    batchBtns.forEach(b => {
      const on = +b.dataset.value === s.batchSize;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
    });
    updateRedrillButton(); // depends on the question filter
  }

  function initSettings() {
    syncSettings();
    // Another tab changed settings/progress: refresh the controls instead of
    // showing the old choice.
    Progress.onExternalChange(() => {
      syncSettings();
      if (!$('screen-dashboard').classList.contains('hidden')) renderDashboard();
    });
    const batchBtns = [...document.querySelectorAll('#setting-batch .segmented-btn')];
    function selectBatch(btn) {
      batchBtns.forEach(x => { x.classList.remove('active'); x.setAttribute('aria-checked', 'false'); });
      btn.classList.add('active');
      btn.setAttribute('aria-checked', 'true');
      Progress.setSetting('batchSize', +btn.dataset.value);
    }

    $('setting-item-info').addEventListener('change', e => Progress.setSetting('showItemInfo', e.target.checked));
    $('setting-romaji').addEventListener('change', e => Progress.setSetting('romajiInput', e.target.checked));
    $('setting-strict').addEventListener('change', e => Progress.setSetting('strictReadings', e.target.checked));
    $('setting-bypass').addEventListener('change', e => { Progress.setSetting('bypassSchedule', e.target.checked); renderDashboard(); });
    $('setting-auto-next').addEventListener('change', e => Progress.setSetting('autoAdvance', e.target.checked));
    $('setting-writing').addEventListener('change', e => {
      Progress.setSetting('writingPractice', e.target.checked);
      if (e.target.checked) loadStrokes(); // now, so it is there offline later
      renderDashboard();
    });
    batchBtns.forEach(b => b.addEventListener('click', () => selectBatch(b)));
    const qfBtns = [...document.querySelectorAll('#setting-qfilter .segmented-btn')];
    qfBtns.forEach(b => b.addEventListener('click', () => {
      Progress.setSetting('questionFilter', b.dataset.value);
      syncSettings();
    }));
    $('setting-qfilter').addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const idx = qfBtns.indexOf(document.activeElement);
      if (idx === -1) return;
      const dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      const next = qfBtns[(idx + dir + qfBtns.length) % qfBtns.length];
      next.focus();
      next.click();
    });
    // Arrow keys move focus AND selection between options, matching native
    // radiogroup behavior — this app is typing-first, so every control
    // should be reachable/operable without a mouse.
    $('setting-batch').addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const idx = batchBtns.indexOf(document.activeElement);
      if (idx === -1) return;
      const dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      const next = batchBtns[(idx + dir + batchBtns.length) % batchBtns.length];
      next.focus();
      selectBatch(next);
    });

    $('btn-settings').addEventListener('click', openSettings);
    $('btn-settings-close').addEventListener('click', () => $('settings-overlay').classList.add('hidden'));
    $('settings-overlay').addEventListener('click', e => { if (e.target === $('settings-overlay')) $('settings-overlay').classList.add('hidden'); });
    $('btn-reset').addEventListener('click', () => {
      if (confirm('Reset all progress? This cannot be undone. Your own memory aids are kept.')) {
        Progress.reset(); syncSettings(); $('settings-overlay').classList.add('hidden'); renderDashboard();
      }
    });
  }

  // ============================ INPUT / KEYBOARD ============================
  function initInput() {
    const input = $('quiz-input');
    // live romaji -> hiragana for reading questions
    input.addEventListener('input', () => {
      if (!quiz || quiz.awaitingContinue) return;
      const q = quiz.queue[0];
      if (!q || q.qtype !== 'reading' || !Progress.settings().romajiInput) return;
      const v = input.value;
      const caret = input.selectionStart;
      let conv;
      if (/n$/i.test(v) && !/nn$/i.test(v)) conv = Kana.toHiragana(v.slice(0, -1)) + v.slice(-1);
      else conv = Kana.toHiragana(v);
      if (conv !== v) {
        input.value = conv;
        // Reassigning .value always moves the caret to the end — restore it
        // (shifted by however much the conversion changed the length before
        // it) so fixing a typo mid-string doesn't bounce the cursor away.
        if (caret !== null) {
          const newCaret = Math.max(0, Math.min(conv.length, caret + (conv.length - v.length)));
          input.setSelectionRange(newCaret, newCaret);
        }
      }
    });
    $('quiz-form').addEventListener('submit', e => { e.preventDefault(); submitAnswer(); });

    document.addEventListener('keydown', e => {
      const settingsOpen = !$('settings-overlay').classList.contains('hidden');
      if (settingsOpen) {
        if (e.key === 'Escape') $('settings-overlay').classList.add('hidden');
        return;
      }
      // Alt+M toggles the mic from the keyboard, same as clicking it — a
      // plain 'm' can't be used since it's a valid romaji/English answer
      // character and would get eaten by the quiz input while typing.
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'm') {
        const micBtn = $('quiz-mic');
        if (!micBtn.classList.contains('hidden') && !micBtn.disabled) { micBtn.click(); e.preventDefault(); }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Typing a memory aid: every key belongs to the text field, including
      // the Enter that confirms an IME conversion. Esc discards the change.
      if (e.target.closest && e.target.closest('.note')) {
        if (e.key === 'Escape' && Notes.isEditing() && !e.isComposing) { Notes.cancel(); e.preventDefault(); return; }
        // Enter/Space on Edit, Delete, Save or Cancel press that button.
        if (Notes.isEditing() || e.key === 'Enter' || e.key === ' ') return;
      }
      if (e.key === 'Escape') {
        if (!$('settings-overlay').classList.contains('hidden')) { $('settings-overlay').classList.add('hidden'); return; }
        if (!$('screen-quiz').classList.contains('hidden') && quiz && !quiz.awaitingContinue) { revealSkip(); e.preventDefault(); return; }
      }
      const key = e.key.toLowerCase();

      // dashboard: L/R/E mirror the Lessons/Reviews/Extra Study buttons
      if (!$('screen-dashboard').classList.contains('hidden')) {
        if (key === 'l' && !$('btn-lessons').disabled) { $('btn-lessons').click(); e.preventDefault(); return; }
        if (key === 'r' && !$('btn-reviews').disabled) { $('btn-reviews').click(); e.preventDefault(); return; }
        if (key === 'e' && !$('btn-extra').disabled) { $('btn-extra').click(); e.preventDefault(); return; }
        if (key === 'c' && !$('btn-sentences').disabled) { $('btn-sentences').click(); e.preventDefault(); return; }
        if (key === 'w' && isShown('btn-writing') && !$('btn-writing').disabled) { $('btn-writing').click(); e.preventDefault(); return; }
      }
      // lesson navigation: arrows or vim h/l, Q to quit (no text input on this screen)
      if (!$('screen-lesson').classList.contains('hidden')) {
        if (key === 'n' && lessonNote) { lessonNote.edit(); e.preventDefault(); return; }
        if (e.key === 'Enter' || e.key === 'ArrowRight' || key === 'l') { lessonNext(); e.preventDefault(); return; }
        if (e.key === 'ArrowLeft' || key === 'h') { lessonPrev(); e.preventDefault(); return; }
        if (key === 'q') { document.querySelector('#screen-lesson .btn-quit-session').click(); e.preventDefault(); return; }
      }
      // quiz continue: input is disabled while awaiting continue, so letter shortcuts are safe here
      if (!$('screen-quiz').classList.contains('hidden') && quiz && quiz.awaitingContinue) {
        if (key === 'n' && quiz.note) { quiz.note.edit(); e.preventDefault(); return; }
        if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ' || key === 'l' || key === 'j') { advance(); e.preventDefault(); return; }
        if (key === 'q') { document.querySelector('#screen-quiz .btn-quit-session').click(); e.preventDefault(); return; }
      }
      // writing: Enter, Space or → shows the kanji; then only 1 and 2 grade, so
      // a second Enter can't score the card by accident.
      if (writing && isShown('screen-writing')) {
        const onTool = e.target.closest && e.target.closest('.writing-tools, .btn-quit-session, .app-header, #writing-grade-row');
        const press = e.key === 'Enter' || e.key === ' ';
        if (press && onTool) return; // the focused button's own key press
        if (e.repeat) return;
        if (writing.card.state === 'writing' && (press || e.key === 'ArrowRight')) { revealWriting(); e.preventDefault(); return; }
        if (writing.card.state === 'revealed' && (key === '1' || key === '2')) { gradeWriting(key === '2'); e.preventDefault(); return; }
        if (key === 'q') { document.querySelector('#screen-writing .btn-quit-session').click(); e.preventDefault(); return; }
      }
      // summary: Enter/Space/D go back to the dashboard, R redrills misses (no text input on this screen)
      if (!$('screen-summary').classList.contains('hidden')) {
        if (e.key === 'Enter' || e.key === ' ' || key === 'd') { $('btn-summary-home').click(); e.preventDefault(); return; }
        if (key === 'r' && !$('btn-summary-redrill').classList.contains('hidden')) { $('btn-summary-redrill').click(); e.preventDefault(); return; }
      }

      // Global, app-wide shortcuts — D (dashboard) and S (settings) work from
      // any screen, since this is a typing-first app and the mouse-only path
      // (clicking the hamburger icon, clicking "Back to dashboard") shouldn't
      // be the only way to reach them. Suppressed while the settings dialog
      // is open (Escape closes it) or while actively typing a quiz answer
      // (the reading/meaning input is enabled and would eat the letter).
      const activelyTyping = !$('screen-quiz').classList.contains('hidden') && quiz && !quiz.awaitingContinue;
      if (!settingsOpen && !activelyTyping) {
        if (key === 'd') { quiz = null; show('dashboard'); renderDashboard(); e.preventDefault(); return; }
        if (key === 's') { openSettings(); e.preventDefault(); return; }
      }
    });
  }

  // ============================ VOICE INPUT (optional) ============================
  // Progressive enhancement on top of typed input via the Web Speech API —
  // absent entirely (button stays hidden) in browsers that don't support
  // it. English ASR for meaning questions, Japanese ASR for reading
  // questions; never auto-submits, so a mishearing is always caught by the
  // learner before it's graded. See js/speech.js for the recognizer +
  // katakana-to-hiragana normalization.
  // Single source of truth for "is a recognizer active" — callbacks below
  // compare their own captured `rec` against this by identity to ignore
  // stale events (e.g. a result arriving after the question changed),
  // instead of a separately-incremented generation counter that could
  // drift out of sync with it.
  let micRecognizer = null;
  // Snapshot of #quiz-input's value when listening started, so a result
  // doesn't clobber text the learner has since typed by hand instead.
  let micValueAtStart = '';

  const MIC_LABEL_IDLE = 'Speak your answer';
  const MIC_LABEL_LISTENING = 'Stop listening';

  // Resets the button/status back to idle without touching #quiz-input —
  // shared by every path that ends a recognition (stopMic, a result, an
  // error, and a natural 'end'), so there's exactly one place that defines
  // what "done listening" looks like.
  function resetMicUI() {
    micRecognizer = null;
    const btn = $('quiz-mic');
    if (btn) { btn.classList.remove('listening'); btn.setAttribute('aria-label', MIC_LABEL_IDLE); }
  }

  // Called from every place a question or screen is interrupted or left, so
  // a stray recognizer never keeps listening (and possibly overwriting a
  // later, unrelated input) after the moment it was started for has
  // passed. A safe no-op when nothing is listening.
  function stopMic() {
    if (micRecognizer) { try { micRecognizer.abort(); } catch (e) { /* already stopped */ } }
    resetMicUI();
    $('quiz-mic-status').classList.add('hidden');
  }

  // aria-live="polite" only reliably announces a mutation on a node that's
  // already in the accessibility tree — #quiz-mic-status is `display:none`
  // via .hidden, which removes it entirely, so unhide it BEFORE writing new
  // text rather than after.
  function setMicStatus(text) {
    const status = $('quiz-mic-status');
    status.classList.remove('hidden');
    status.textContent = text;
  }

  function initMic() {
    const btn = $('quiz-mic');
    if (!Speech.supported()) return; // stays hidden per its default class
    btn.classList.remove('hidden');
    btn.addEventListener('click', () => {
      if (micRecognizer) { stopMic(); return; } // toggle off if already listening
      if (!quiz || quiz.awaitingContinue) return;
      const q = quiz.queue[0];
      const item = quiz.perItem[q.id].item;
      const isReading = q.qtype === 'reading';
      const lang = isReading ? 'ja-JP' : 'en-US';
      const input = $('quiz-input');
      micValueAtStart = input.value;
      const rec = Speech.createRecognizer(lang, {
        onResult: (transcript) => {
          if (rec !== micRecognizer) return;
          resetMicUI(); // a result ends the recognition; don't wait for 'end'
          if (input.value !== micValueAtStart) {
            // Learner started typing a manual answer while we were
            // listening — respect that instead of overwriting it.
            setMicStatus(`Heard "${transcript.trim()}", but you'd already started typing — click the mic again to use it.`);
            return;
          }
          const trimmed = transcript.trim();
          input.value = isReading
            ? Speech.resolveReadingTranscript(trimmed, {
                char: item.char,
                word: (item.context && item.context.word) || item.glyph,
                reading: readingPrompt(item).accept[0],
              })
            : trimmed;
          input.dispatchEvent(new Event('input'));
          setMicStatus(`Heard "${trimmed}" — review, then press Enter`);
          input.focus();
        },
        onError: (err) => {
          if (rec !== micRecognizer) return;
          resetMicUI();
          setMicStatus(err === 'not-allowed' ? 'Microphone permission denied.'
            : err === 'no-speech' ? 'No speech detected — try again.'
            : `Voice input error: ${err}`);
        },
        onEnd: () => {
          // Not guarded by rec !== micRecognizer: onResult already resets
          // (and nulls micRecognizer) before 'end' fires, so this only
          // still applies when recognition ended with no result/error at
          // all — clear the now-stale "Listening…" status for that case.
          if (rec !== micRecognizer) return;
          resetMicUI();
          $('quiz-mic-status').classList.add('hidden');
        },
      });
      if (!rec) { setMicStatus('Voice input unavailable in this browser.'); return; }
      micRecognizer = rec;
      btn.classList.add('listening');
      btn.setAttribute('aria-label', MIC_LABEL_LISTENING);
      setMicStatus('Listening…');
      // A browser can expose SpeechRecognition but still refuse to actually
      // run it (restrictive Permissions-Policy, some embedded webviews) --
      // start() then throws synchronously instead of firing 'error'. Catch
      // that so the click always ends in the same visible failure state
      // rather than doing nothing with no feedback.
      try {
        rec.start();
      } catch (e) {
        resetMicUI();
        setMicStatus('Voice input unavailable in this browser.');
      }
    });
  }

  // ============================ WIRE UP ============================
  function initLevelControls() {
    // Delegated: the level rows are re-rendered on every dashboard refresh.
    $('level-progress').addEventListener('click', e => {
      const btn = e.target.closest('[data-focus]');
      if (!btn) return;
      const lvl = +btn.dataset.focus;
      Progress.setSetting('lessonLevel', Progress.settings().lessonLevel === lvl ? null : lvl);
      renderDashboard();
    });
    $('lesson-focus-clear').addEventListener('click', () => {
      Progress.setSetting('lessonLevel', null);
      renderDashboard();
    });
    $('level-jump-form').addEventListener('submit', e => {
      e.preventDefault();
      const max = Data.levels().slice(-1)[0] || 1;
      const lvl = Math.floor(+$('level-jump-input').value);
      if (!Number.isFinite(lvl) || lvl < 1 || lvl > max) {
        $('level-jump-msg').textContent = `Enter a level from 1 to ${max}.`;
        return;
      }
      if (lvl <= Progress.settings().unlockedLevel || levelUnlocked(lvl)) {
        $('level-jump-msg').textContent = `Level ${lvl} is already unlocked.`;
        return;
      }
      if (!confirm(`Unlock levels up to ${lvl}? Skipped levels stay unlearned; they just stop blocking you.`)) return;
      Progress.setSetting('unlockedLevel', lvl);
      Progress.setSetting('lessonLevel', lvl);
      $('level-jump-msg').textContent = `Unlocked up to level ${lvl}. Lessons now come from level ${lvl}.`;
      renderDashboard();
    });
  }

  function initButtons() {
    $('btn-lessons').addEventListener('click', startLessons);
    $('btn-reviews').addEventListener('click', () => startQuiz(dueReviews(now()), 'review'));
    $('btn-extra').addEventListener('click', () => startQuiz(learnedActive(), 'extra'));
    $('btn-sentences').addEventListener('click', startSentences);
    $('btn-writing').addEventListener('click', startWriting);
    $('btn-lesson-next').addEventListener('click', lessonNext);
    $('btn-lesson-prev').addEventListener('click', lessonPrev);
    $('btn-home-title').addEventListener('click', () => { quiz = null; show('dashboard'); renderDashboard(); });
    $('quiz-continue').addEventListener('click', () => { if (quiz && quiz.awaitingContinue) advance(); });
    $('btn-summary-home').addEventListener('click', () => { show('dashboard'); renderDashboard(); });
    $('btn-summary-redrill').addEventListener('click', () => {
      if (applyQuestionFilter(lastMissedItems).items.length) startQuiz(lastMissedItems, 'redrill');
      else updateRedrillButton();
    });
    document.querySelectorAll('.btn-quit-session').forEach(b =>
      b.addEventListener('click', () => { quiz = null; show('dashboard'); renderDashboard(); }));
  }

  // Manual "check for updates". The service worker serves the cache first and
  // refreshes it in the background, so a new release normally shows up only on
  // a later visit. This forces the check: ask the browser to re-fetch sw.js
  // (its CACHE_VERSION changes every release), wait for the new worker to take
  // over, then reload so the page runs the new files.
  function initUpdateButton() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) {
      $('settings-update-row').classList.add('hidden');
      return;
    }
    const button = $('btn-update'), hint = $('settings-update-hint');
    const say = (text) => { hint.textContent = text; hint.classList.remove('hidden'); };
    const updated = () => { say('更新しました — Updated, reloading…'); setTimeout(() => location.reload(), 400); };
    const failed = () => { say('更新できませんでした。もう一度お試しください — Update failed, try again'); button.disabled = false; };

    // sw.js skips waiting and claims clients, so an update found on page load
    // can take over while this page still runs the old files. A controller
    // change when one already existed means exactly that: just reload.
    let staleBehindWorker = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) staleBehindWorker = true; });

    button.addEventListener('click', async () => {
      button.disabled = true;
      say('確認中… — Checking…');
      try {
        if (staleBehindWorker) return updated();
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) return location.reload();
        await reg.update();
        const worker = reg.installing || reg.waiting;
        // The update may have activated while reg.update() was in flight.
        if (!worker && staleBehindWorker) return updated();
        if (!worker) { say('最新バージョンです — Already up to date'); button.disabled = false; return; }
        say('更新中… — Updating…');
        if (worker.state === 'activated') return updated();
        const giveUp = setTimeout(failed, 30000); // stalled download
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') { clearTimeout(giveUp); updated(); }
          else if (worker.state === 'redundant') { clearTimeout(giveUp); failed(); }
        });
      } catch {
        say('更新を確認できませんでした (オフライン?) — Could not check (offline?)');
        button.disabled = false;
      }
    });
  }

  // The About panel's version is read from CHANGELOG.md (the single source of
  // truth) rather than duplicated here: parse the newest `## [YYYY-MM-DD.N]`
  // (or legacy `YYYY.MM.DD` / `vX.Y.Z`) heading and show it. The static value
  // in index.html is the offline/pre-fetch fallback.
  async function loadAppVersion() {
    try {
      const res = await fetch('CHANGELOG.md');
      if (!res.ok) return;
      const text = await res.text();
      const match = text.match(/^##\s*\[?v?(\d{4}-\d{2}-\d{2}\.\d+|\d+\.\d+\.\d+)\b/m);
      if (match) $('about-version').textContent = `v${match[1]}`;
    } catch {
      // offline / fetch blocked — keep the static fallback from index.html
    }
  }

  async function main() {
    if (location.protocol === 'file:') { $('file-protocol-warning').classList.remove('hidden'); return; }
    initSettings();
    initUpdateButton();
    initInput();
    initButtons();
    initWriting();
    initLevelControls();
    // Voice input is optional progressive enhancement — if js/speech.js
    // failed to load or execute for any reason, initMic() would throw on
    // the undefined `Speech` global. Isolate that from the rest of startup
    // (Data.load, renderDashboard, ...) rather than let it abort main().
    try { initMic(); } catch (e) { /* voice input unavailable; typed input still works */ }
    loadAppVersion();
    try {
      await Data.load();
    } catch (err) {
      $('load-error-banner').textContent = 'Failed to load data: ' + err.message;
      $('load-error-banner').classList.remove('hidden');
      return;
    }
    renderDashboard();
    if (Progress.settings().writingPractice) loadStrokes();
  }

  document.addEventListener('DOMContentLoaded', main);
})();
