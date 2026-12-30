// WaniKanji controller. Depends on Kana, Grading, SRS, Progress, Data, Notes,
// SentencePractice.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const now = () => Date.now();

  // Explicit playback is an on-demand aid, independent of voice input and of
  // the automatic-advance preference.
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
  // Japanese text that is read aloud when pressed; plain text where the browser
  // can't speak. Words use their kana reading, so 怒る isn't misread.
  function playHTML(text, className, title) {
    return canSpeakJapanese()
      ? `<button type="button" class="play ${className}" title="${title}">${text}</button>`
      : `<span class="${className}">${text}</span>`;
  }
  function playFirst(boxId) {
    const play = $(boxId).querySelector('.play');
    if (play) play.click();
  }

  // ---- unlock / progress helpers ----
  const stateOf = (id) => Progress.getItem(id);
  const isLearned = (id) => Progress.hasItem(id);
  const allKanji = () => Data.items.filter(i => i.type === 'kanji');
  let meaningIndex = null; // see Grading.indexMeanings; built at the first meaning answer
  const knownMeanings = () => (meaningIndex = meaningIndex || Grading.indexMeanings(Data.items));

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
    const lessons = Data.items
      .filter(i => !isLearned(i.id) && prereqMet(i))
      .sort((a, b) => rank(a) - rank(b));
    // A focused level with nothing left to learn must not hide the others.
    const focused = lessons.filter(i => i.level === focus);
    return focused.length ? focused : lessons;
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
  const SCREENS = ['dashboard', 'lesson', 'quiz', 'summary'];
  const isShown = (name) => !$('screen-' + name).classList.contains('hidden');
  function show(name) {
    stopMic(); // every screen change interrupts any active question
    Notes.close(); // keeps a memory aid still being typed
    if (document.activeElement) document.activeElement.blur(); // the button that led here must not get the next Enter
    SCREENS.forEach(s => $('screen-' + s).classList.toggle('hidden', s !== name));
  }

  function goHome() {
    quiz = null;
    show('dashboard');
    renderDashboard();
  }

  // ============================ DASHBOARD ============================
  // An open dashboard keeps up with the clock: it is drawn again when the next
  // review falls due and when the page comes back into view.
  const MAX_REFRESH_WAIT = 3600000;
  let refreshTimer = 0;
  function refreshDashboard() { if (Data.items.length && isShown('dashboard')) renderDashboard(); }
  function initDashboardRefresh() {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDashboard(); });
    window.addEventListener('pageshow', refreshDashboard);
  }

  function renderDashboard() {
    const t = now();
    const lessons = availableLessons();
    const focus = Progress.settings().lessonLevel;
    if (focus != null && lessons.length && lessons[0].level !== focus) Progress.setSetting('lessonLevel', null); // used up
    const reviews = dueReviews(t);
    const active = learnedActive();
    $('unsaved-warning').classList.toggle('hidden', !Progress.isUnsaved());

    $('num-lessons').textContent = lessons.length;
    $('num-reviews').textContent = reviews.length;
    $('btn-lessons').disabled = lessons.length === 0;
    $('btn-reviews').disabled = reviews.length === 0;
    $('btn-extra').disabled = active.length === 0;
    $('btn-sentences').disabled = sentenceItems().length === 0;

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
    const upcoming = Data.items.map(i => stateOf(i.id)).filter(s => s && s.dueAt && s.dueAt > t);
    const next = Math.min(...upcoming.map(s => s.dueAt));
    clearTimeout(refreshTimer);
    if (upcoming.length) refreshTimer = setTimeout(refreshDashboard, Math.min(next - t, MAX_REFRESH_WAIT));
    if (reviews.length === 0) {
      if (upcoming.length) {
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
        <div class="readings">reading: <b>${item.primaryReadings.map(r => playHTML(r, 'rd', '聞く Listen')).join('、')}</b></div>`;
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
    for (const it of items) {
      perItem[it.id] = { item: it, incorrect: 0, remaining: new Set(it.questions), erred: false, erredTypes: new Set() };
    }
    const queue = SRS.quizQueue(items);
    quiz = { queue, perItem, mode, filtered, total: queue.length, done: 0, finished: [], answeredCorrect: 0, answeredWrong: 0, credited: 0, qToken: 0 };
    show('quiz');
    nextQuestion();
  }

  // Practice sessions don't touch the lifetime answer stats.
  function isPractice() { return ['extra', 'redrill', 'sentence'].includes(quiz.mode); }

  // Extra Study runs in short sets. `practiced` holds the ids of this run, so
  // "10 more" goes on with other items; null outside Extra Study.
  let practiced = null;
  const leftToPractice = () => learnedActive().filter(i => !practiced.has(i.id));
  function startExtra(more) {
    if (!more) practiced = new Set();
    const set = SRS.pickPractice(leftToPractice().map(item => ({ item, state: stateOf(item.id), fast: SRS.isFastLevel(item.level) })), now());
    set.forEach(e => practiced.add(e.item.id));
    startQuiz(set.map(e => e.item), 'extra');
  }

  function sentenceItems() { return SentencePractice.itemsFor(allKanji(), isLearned); }

  function startSentences() {
    const items = SRS.shuffle(sentenceItems()).slice(0, SentencePractice.SESSION_SIZE);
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

  // The answer input, mic and "Show answer" button always enable/disable
  // together (nothing to answer once an answer is locked in) — one place to
  // pair them so a future terminal state can't forget one.
  function setAnswerInputEnabled(enabled) {
    $('quiz-input').disabled = !enabled;
    $('quiz-mic').disabled = !enabled;
    $('quiz-reveal').classList.toggle('hidden', !enabled);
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
    quiz.rejected = null; // the last wrong answer to this question
    input.focus();
  }

  // What a reading question accepts depends on WHAT THE PROMPT SHOWS.
  //
  //   context prompt (可能性 with 性 highlighted) — the question has exactly
  //     one answer, the reading the target has in THAT word. Accepting 性's
  //     other on'yomi here taught nothing: the word on screen decides.
  //     A sound change that swallows the end (徹底 てっ) also takes the full
  //     reading (てつ): that is what is being learned.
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
      const others = item.otherReadings || [];
      return {
        accept,
        others: [...all.filter(r => !accept.includes(r)), ...others],
        note: (r) => others.includes(r)
          ? `${item.glyph} read ${r} has another meaning. Try its other reading. (No penalty.)`
          : `${r} is an accepted reading of ${item.glyph}, but this card is looking for ${accept.slice(0, 3).join('、')}.`,
      };
    }
    const ctx = item.context;
    if (ctx && ctx.targetReading) {
      return {
        accept: [ctx.targetReading, ...all.filter(r => /[つくちき]$/.test(r) && r.slice(0, -1) + 'っ' === ctx.targetReading)],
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

  // Learned items that mean exactly what was typed: "month = 月", so a mix-up
  // teaches something. Never one whose meaning is still to be asked.
  function namedInstead(typed) {
    const isOpen = (id) => { const rec = quiz.perItem[id]; return !!rec && rec.remaining.has('meaning'); };
    const items = (knownMeanings().get(Grading.meaningKey(typed)) || []).filter(i => isLearned(i.id) && !isOpen(i.id));
    return items.length ? ` · ${typed} = ${items.slice(0, 2).map(i => i.glyph).join('、')}` : '';
  }

  function submitAnswer() {
    if (quiz.awaitingContinue) return advance();
    const q = quiz.queue[0];
    const rec = quiz.perItem[q.id];
    const item = rec.item;
    const input = $('quiz-input');
    const raw = input.value.normalize('NFKC').trim(); // full-width letters count as plain ones
    if (!raw) return;
    let val = raw;
    let result;
    if (q.qtype === 'reading') {
      const prompt = readingPrompt(item);
      val = Grading.meantReading(Kana.toHiragana(raw), [...prompt.accept, ...prompt.others]);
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
      // Kanji or letters left over: a slip of the keyboard, not a reading.
      if (verdict === 'wrong' && /[^ぁ-ゖァ-ヺー]/.test(val)) {
        showNudge(val, 'mode-reading', 'Type the reading in kana. (No penalty.)');
        return;
      }
      result = { correct: verdict === 'correct', exact: true };
    } else {
      result = Grading.gradeMeaning(val, acceptedFor(item, 'meaning'), knownMeanings());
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
      // Guarded by quiz + qToken (not just awaitingContinue): a fast run of correct
      // answers with Auto-advance on could otherwise let this timer fire
      // after the learner has already moved on to a *later* question, and
      // cut that question's own feedback display short.
      if (Progress.settings().autoAdvance) {
        // Longer hold when item info actually rendered something to read —
        // not just because the setting is on (a placeholder needs no hold).
        const delay = infoShown || noteShown ? 5000 : 700;
        const mine = quiz, token = quiz.qToken;
        setTimeout(() => {
          // Opening the memory aid's editor cancels the advance for good.
          if (quiz === mine && quiz.awaitingContinue && quiz.qToken === token && quiz.noteEdited !== token) advance();
        }, delay);
      }
    } else {
      stopMic(); // don't let a stale in-flight result overwrite the retry
      input.className = 'quiz-input incorrect shake';
      setTimeout(() => input.classList.remove('shake'), 300);
      input.select();
      $('quiz-feedback').textContent = `ちがう… try again${q.qtype === 'meaning' ? namedInstead(raw) : ''}`;
      $('quiz-feedback').className = 'quiz-feedback incorrect';
      if (val === quiz.rejected) return; // the same answer again is not another miss
      quiz.rejected = val;
      rec.incorrect++;
      rec.erred = true;
      rec.erredTypes.add(q.qtype);
      quiz.answeredWrong++;
      recordMiss(rec.item.id);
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
    if (quiz.mode !== 'extra' && quiz.mode !== 'redrill') practiced = null;
    const left = practiced ? Math.min(leftToPractice().length, SRS.SET_SIZE) : 0;
    $('btn-summary-more').classList.toggle('hidden', !left);
    $('btn-summary-more').querySelector('span').textContent = `${left} more · E`;
    quiz = null;
  }

  // ============================ ITEM INFO ============================
  // `qtype` is the question just answered, `resolved` means both the
  // item's reading and meaning questions are now answered this session.
  // Meanings/readings are shown only for the side just tested (plus the
  // other side once resolved) — reading and meaning questions for the
  // same item land in different queue tiers (see SRS.quizQueue), so showing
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
      return true;
    }
    if (!Progress.settings().showItemInfo) return false;
    const showBoth = resolved && (!quiz.filtered || item.type === 'vocab');
    const { html, hasContent } = itemInfoHTML(item, {
      showMeanings: qtype === 'meaning' || showBoth,
      showReadings: qtype === 'reading' || showBoth,
      readingPending: qtype === 'meaning' && !resolved,
    });
    $('item-info').innerHTML = html;
    $('item-info').classList.remove('hidden');
    return hasContent;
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
        ${playHTML(s.sentence, 'sentence', '例文を聞く Play the sentence')}
        ${s.translation ? `<p class="sentence-tr">${s.translation}</p>` : ''}
      </div></div>`;
  }

  // `readingPending`: the reading is asked later in this session, so the
  // example words come without theirs, and nothing can be played.
  function itemInfoHTML(item, { showMeanings = false, showReadings = false, readingPending = false } = {}) {
    let meaning = '';
    if (showMeanings && item.meanings && item.meanings.length) {
      meaning = `<div class="info-section info-meaning"><h4>意味 · Meanings</h4><p class="meta-line">${item.meanings.join(', ')}</p></div>`;
    }
    // Vocab puts the reading first, with the meaning below it.
    let meta = item.type === 'vocab' ? '' : meaning;
    if (showReadings && item.type === 'vocab' && item.primaryReadings && item.primaryReadings.length) {
      meta += `<div class="info-section info-reading"><h4>読み · Reading</h4><p class="meta-line">${item.primaryReadings.map(r => playHTML(r, 'rd', '聞く Listen')).join('、')}</p></div>`;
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
        `<div class="word"><span class="jp">${w.word}</span>${readingPending ? '<span></span>' : playHTML(w.reading, 'rd', '聞く Listen')}<span class="gl">${w.gloss}</span></div>`
      ).join('');
      examples += '</div></div>';
    }
    if (item.sentence) {
      examples += '<div class="info-section info-sentence"><h4>例文 · Example sentence</h4>';
      examples += readingPending ? `<span class="sentence">${item.sentence.sentence}</span>` : playHTML(item.sentence.sentence, 'sentence', '例文を聞く Play the sentence');
      if (item.sentence.translation) examples += `<p class="sentence-tr">${item.sentence.translation}</p>`;
      examples += '</div>';
    }
    const hasContent = !!(meta || examples);
    const body = meta + (examples || '<p class="sentence-tr">No example words available.</p>');
    return { html: `<div class="item-info">${body}</div>`, hasContent };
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
    $('btn-settings').blur(); // so that Enter goes on with the session after closing
    $('settings-overlay').classList.remove('hidden');
  }

  function syncSettings() {
    const s = Progress.settings();
    $('setting-item-info').checked = s.showItemInfo;
    $('setting-romaji').checked = s.romajiInput;
    $('setting-strict').checked = s.strictReadings;
    $('setting-bypass').checked = s.bypassSchedule;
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
      refreshDashboard();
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

  function initBackup() {
    const picker = $('backup-file'), hint = $('backup-hint');
    const say = (text) => { hint.textContent = text; hint.classList.toggle('hidden', !text); };
    $('btn-backup-save').addEventListener('click', () => {
      say('');
      const d = new Date();
      const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(Progress.makeBackup(d))], { type: 'application/json' }));
      link.download = `wanikanji-backup-${day}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    });
    $('btn-backup-restore').addEventListener('click', () => { say(''); picker.click(); });
    picker.addEventListener('change', async () => {
      const chosen = picker.files[0];
      if (!chosen) return;
      try {
        const file = Progress.readBackup(await chosen.text());
        Notes.close(); // a memory aid still being typed belongs to the replaced record
        const inFile = Progress.counts(file), here = Progress.counts();
        const some = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
        const list = (n) => `${some(n.items, 'learned item')} and ${some(n.notes, 'memory aid')}`;
        const day = new Date(file.savedAt).toLocaleDateString();
        if (!confirm(`このバックアップ（${day}）は学習した項目${inFile.items}、覚え方${inFile.notes}です。いまの項目${here.items}、覚え方${here.notes}と設定を置きかえますか？\n`
          + `This backup (${day}) holds ${list(inFile)}. Replace ${list(here)}, and the settings, on this device?`)) return;
        if (!Progress.restoreBackup(file)) throw new Error('空き容量が足りません。記録は元のままです — Not enough storage. Nothing was changed');
        syncSettings();
        goHome();
        say('読み込みました — Restored');
      } catch (err) {
        say(err.message);
      } finally {
        picker.value = ''; // the same file can be chosen again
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
      const typed = Kana.convertTyped(input.value, input.selectionStart);
      if (typed.value !== input.value) {
        input.value = typed.value;
        // Reassigning .value always moves the caret to the end — put it back
        // so fixing a typo mid-string doesn't bounce the cursor away.
        input.setSelectionRange(typed.caret, typed.caret);
      }
    });
    $('quiz-form').addEventListener('submit', e => { e.preventDefault(); submitAnswer(); });

    document.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return; // the key belongs to the IME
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
        if (Notes.isEditing()) return;
      }
      // Enter/Space on a focused button press that button. (A button that was
      // just hidden or disabled can still be the target in Firefox.)
      if (e.key === 'Enter' || e.key === ' ') {
        const pressed = e.target.closest && e.target.closest('button');
        if (pressed && !pressed.disabled && pressed.offsetParent) return;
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
      }
      // lesson navigation: arrows or vim h/l, Q to quit (no text input on this screen)
      if (!$('screen-lesson').classList.contains('hidden')) {
        if (key === 'n' && lessonNote) { lessonNote.edit(); e.preventDefault(); return; }
        if (key === 'p') { playFirst('lesson-card'); e.preventDefault(); return; }
        if (e.key === 'Enter' || e.key === 'ArrowRight' || key === 'l') { lessonNext(); e.preventDefault(); return; }
        if (e.key === 'ArrowLeft' || key === 'h') { lessonPrev(); e.preventDefault(); return; }
        if (key === 'q') { document.querySelector('#screen-lesson .btn-quit-session').click(); e.preventDefault(); return; }
      }
      // quiz continue: input is disabled while awaiting continue, so letter shortcuts are safe here
      if (!$('screen-quiz').classList.contains('hidden') && quiz && quiz.awaitingContinue) {
        if (key === 'n' && quiz.note) { quiz.note.edit(); e.preventDefault(); return; }
        if (key === 'p') { playFirst('item-info'); e.preventDefault(); return; }
        if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ' || key === 'l' || key === 'j') { advance(); e.preventDefault(); return; }
        if (key === 'q') { document.querySelector('#screen-quiz .btn-quit-session').click(); e.preventDefault(); return; }
      }
      // summary: Enter/Space/D go back to the dashboard, R redrills misses (no text input on this screen)
      if (!$('screen-summary').classList.contains('hidden')) {
        if (e.key === 'Enter' || e.key === ' ' || key === 'd') { $('btn-summary-home').click(); e.preventDefault(); return; }
        if (key === 'r' && !$('btn-summary-redrill').classList.contains('hidden')) { $('btn-summary-redrill').click(); e.preventDefault(); return; }
        if (key === 'e' && !$('btn-summary-more').classList.contains('hidden')) { $('btn-summary-more').click(); e.preventDefault(); return; }
      }

      // Global, app-wide shortcuts — D (dashboard) and S (settings) work from
      // any screen, since this is a typing-first app and the mouse-only path
      // (clicking the hamburger icon, clicking "Back to dashboard") shouldn't
      // be the only way to reach them. Suppressed while the settings dialog
      // is open (Escape closes it) or while actively typing a quiz answer
      // (the reading/meaning input is enabled and would eat the letter).
      const activelyTyping = !$('screen-quiz').classList.contains('hidden') && quiz && !quiz.awaitingContinue;
      if (!settingsOpen && !activelyTyping) {
        if (key === 'd') { goHome(); e.preventDefault(); return; }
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
      const on = Progress.settings().lessonLevel !== lvl;
      Progress.setSetting('lessonLevel', on ? lvl : null);
      renderDashboard();
      const refused = on && Progress.settings().lessonLevel !== lvl;
      $('level-jump-msg').textContent = refused ? `Level ${lvl} has no lessons left right now.` : '';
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
    $('btn-extra').addEventListener('click', () => startExtra());
    $('btn-sentences').addEventListener('click', startSentences);
    $('btn-lesson-next').addEventListener('click', lessonNext);
    $('btn-lesson-prev').addEventListener('click', e => {
      lessonPrev();
      if (e.detail) $('btn-lesson-next').focus({ preventScroll: true }); // after a mouse click, Enter goes on
    });
    $('btn-home-title').addEventListener('click', goHome);
    $('quiz-reveal').addEventListener('click', () => { if (quiz) revealSkip(); });
    $('quiz-continue').addEventListener('click', () => { if (quiz && quiz.awaitingContinue) advance(); });
    $('btn-summary-home').addEventListener('click', goHome);
    $('btn-summary-more').addEventListener('click', () => startExtra(true));
    $('btn-summary-redrill').addEventListener('click', () => {
      if (applyQuestionFilter(lastMissedItems).items.length) startQuiz(lastMissedItems, 'redrill');
      else updateRedrillButton();
    });
    document.querySelectorAll('.btn-quit-session').forEach(b => b.addEventListener('click', goHome));
    for (const [id, next] of [['lesson-card', 'btn-lesson-next'], ['item-info', 'quiz-continue']]) {
      $(id).addEventListener('click', e => {
        const play = e.target.closest('.play');
        if (!play) return;
        speakJapanese(play.textContent);
        if (e.detail) $(next).focus({ preventScroll: true }); // after a mouse click, Enter goes on
      });
    }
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
    initBackup();
    initUpdateButton();
    initInput();
    initButtons();
    initLevelControls();
    initDashboardRefresh();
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
  }

  document.addEventListener('DOMContentLoaded', main);
})();
