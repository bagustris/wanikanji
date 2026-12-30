# Changelog

Versions are `YYYY-MM-DD.N`: the release date plus a counter (`.1` for the first
release merged that day, `.2` for the next). They are stamped automatically when
a PR is merged to `main` (see `scripts/bump-version.py`), so describe your change
under `## [Unreleased]`. Settings → About shows the latest version below.

## [2026-12-30.1]

### Added
- **Backup** (Settings, at the bottom): save your progress, settings and memory
  aids to a file, and restore them here or on another device. Restoring asks
  first and keeps a copy of what it replaces. The dashboard now says so when the
  browser can't save your progress.
- **Tap a word to hear it** (or **P**): the reading on a vocab card, and the
  example words.
- **わからない · Show answer** button in quizzes, for phones without an Esc key.
- A wrong meaning that belongs to a word you have learned is named: "month = 月".

### Changed
- **Extra Study comes in sets of ten**: first what can count as a review now, then
  what you miss most. "つづける · 10 more" goes on with other items.
- **Reviews are asked in blocks of ten items**, so quitting a long session loses at
  most the unfinished ones.
- **More everyday readings are accepted**, such as 開く あく, 良い いい, 何か なんか
  and 白髪 しらが. The cards of 怒る, 昨日, 足跡, 汚す and 汚れる now show おこる,
  きのう, あしあと, よごす and よごれる first, and 弾く is ひく "play (an instrument)".
  A reading that makes it another word (一日 ついたち) gets a hint, not a miss.

### Fixed
- Typing "onna", "minna" or "sannin" gave おんあ, みんあ, さんいん and was wrong.
  "shimbun" works too.
- Another word's meaning no longer passes as a typo: 減 "increase", 木曜日
  "tuesday", 口 "month". Another form of the same word does: "health" for 健全な.
- "to eat" for 食べる, "stand" for 立つ, "west" for 西洋 and "grandfather" for 祖父
  are correct, and so is every meaning shown for a word on any kanji card.
- Meanings with a comma inside brackets were cut in two: 脱ぐ was "take off
  (clothes" and accepted "shoes".
- 徹, 撤, 抹, 錯 and 窒 couldn't be answered in romaji; てつ now counts for the てっ
  of 徹底. A small っ can be typed as "xtsu".
- Half-typed romaji or kanji in a reading answer ask again instead of counting as
  a miss, full-width letters work, and pressing Enter again on the same wrong
  answer isn't another miss.
- After a kanji's meaning question, the example words no longer show the reading
  that is asked next.
- An open dashboard now notices when reviews fall due.
- Phones: the dashboard, the Extra Study summary and some example words were wider
  than the screen.
- After finishing a focused level, Lessons goes on with the next one.
- Esc while a Japanese IME is converting no longer reveals the answer.
- Enter on a focused button presses that button.
- Typing "ni" in the middle of a reading gives に, not んい.
- With auto-advance on, an old timer could cut the next session's first answer short.
- 尺八 is only "bamboo flute".

## [2026-12-27.1]

### Added
- **Your own memory aids**: an optional one-line note per kanji, on the lesson card
  and after a miss. Hidden in quizzes until that kanji's questions are settled.
- **Sentence practice** (C): type how the highlighted word is read in a real
  sentence. Practice only; the SRS doesn't change.

### Changed
- "Reset all progress" keeps your memory aids.
- README: vocabulary has been part of the SRS for a while; it now says so.

## [2026-12-25.1]

### Added
- **Faster leveling**, closer to WaniKani:
  - Levels 1–2 use WaniKani's shorter first waits (2h, 4h, 8h, 1 day). Items
    already waiting switch over at their next review.
  - Extra Study counts: a correct answer is a review once at least half of the
    item's wait is over. Misses there still cost
    nothing, but the item then needs another half wait before it can count.
  - A passed level stays passed, even if some of its kanji later drop.
  - A new level's kanji are taught before vocab left over from earlier levels.
  - The level bar also shows progress before Guru, and how many kanji are needed
    to pass.

### Changed
- **Okurigana in kun readings is now grey** (ただ・しい), so the part read from
  the kanji itself stands out.
- **Question-type filter now applies to lessons and scheduled reviews too**, so
  a reading-only learner is never asked English meanings. An item advances in
  the SRS once the questions actually asked are answered; the filter is global,
  so a reading-only item's meaning is never tested while it is set.
- **Vocab answers show the meaning below the reading**, including under a
  Reading-/Meaning-only filter, where the other side used to stay hidden. With
  both types on, it still waits until both questions are answered.

### Added
- **Check for updates** button in Settings: looks for a new version, installs it
  and reloads, instead of waiting for a later visit.
- Versions are now `YYYY-MM-DD.N`, stamped automatically on merge to `main`.

### Fixed
- **Bracketed notes in a meaning are now optional**: 中川 accepts "nakagawa" as
  well as "Nakagawa (surname)", 牛乳 accepts "milk" for "(cow's) milk", and so on
  for every word with such a note. Negations still count: 必ずしも needs
  "not always".
- **One-sided study can't Burn an item.** Under a Reading-/Meaning-only filter
  items still advance through Enlightened, but are held there until both sides
  have been answered correctly at least once (Burned is never asked again).
  Switch the filter back to Both and the next review lets them burn.
- 五人 accepts "5 persons" / "five persons" as well as "people", like 三人. Also,
  善人, 年寄り and 庶民 accept the singular ("good person").
- Object counters accept the everyday word for what is counted: 三枚 "3 sheets",
  一冊 "one book", 一個 "one item", 二杯 "two glasses", and so on.
- 大木 accepts "big tree" as well as "large tree"; likewise big/large and
  small/little for a dozen other words (大きい, 小さい, 大皿, 少量, ...).
- Starting a quiz now re-reads saved settings, and the Settings controls refresh
  when another tab changes them, so a just-changed question filter is never
  ignored by a tab that hadn't received the change yet.
- The summary's Redrill button is hidden when the current question filter leaves
  nothing to ask (e.g. Reading-only after a session whose misses were meanings),
  instead of appearing to do nothing. It also updates when the filter is changed
  from Settings while the summary is showing.
- Starting a quiz no longer discards the session's progress and settings when
  the browser can't save them (storage blocked or full).
- Resetting progress in the middle of a review no longer brings back the items
  answered afterwards.
- Bumped the offline cache version so updated scripts are installed together.

## 2026.12.14

### Added
- **Question-type filter** (Settings): Extra study and the redrill can ask only
  readings, only meanings, or both. Lessons and scheduled reviews always ask
  both, because an item only advances in the SRS once both sides are cleared.
- **Wrong-question nudge**: answering the other question (the meaning in a
  reading question, or kana/kanji in a meaning question) now shows a
  "this is a Reading/Meaning question" prompt and lets you answer again, with no
  SRS penalty and no stat recorded — it's a slip about which question is showing,
  not a gap in knowledge.

### Changed
- The switch between a Reading and a Meaning question is now much harder to
  miss: the whole quiz card gets a coloured top edge, the prompt is a tinted
  full-width banner, and the banner flashes when the question type changes
  from the previous one (no animation under reduced-motion).

### Fixed
- Updating this app no longer deletes the offline caches of other apps on the same
  site; only this app's old caches are removed.

## 2026.09.07

### Added
- **The prompt now decides which reading is correct.** A reading question
  shown as a bare kanji (正) asks how that kanji reads *on its own*, so a
  bound kun stem is no longer accepted there — ただ only exists as 正しい /
  正す. A question shown in context (可能性 with 性 highlighted) has exactly
  one answer, the reading the target has *in that word* (`targetReading`, new
  in `tools/furigana.js`); 性's other on'yomi しょう is no longer accepted
  under a word that doesn't use it.
- A third answer outcome to go with it: a reading that is genuinely the
  character's but not what the prompt asks for is neither accepted nor
  counted wrong. It gets an amber nudge naming the mismatch — "ただ is how 正
  is read in 正しい・正す — this card asks for 正 on its own", "もん is a
  reading of 文, but in 文章 it's ぶん" — and you answer again with no SRS
  penalty and no hit to your stats. Penalising it would teach that the
  reading itself is wrong (`Grading.classifyReading`).

### Changed
- Kun'yomi are now taught as words instead of stems. The source data gives
  them as bare stems (正 → ただ), which is not something you can say: ただ
  only surfaces as 正しい / 正す. Cards now show ただ・しい、ただ・す, taken
  from the okurigana that was already in the source data and being discarded
  at build time (new `tools/kun-readings.js`, `kunForms` in
  `data/kanji.json`). Free-standing kun readings (一's ひと) are unchanged.

### Fixed
- **Strict readings** no longer demands a bound kun stem for a kanji shown
  alone, and no longer rejects the on'yomi: 正 now expects せい/しょう/まさ
  rather than ただ, 一 expects いち/いつ rather than ひと. Kanji with no
  on'yomi fall back to the whole word (込 → こむ, 咲 → さく) instead of the
  naked stem — this also covers kanji whose readings carry no preferred-mark
  at all (込, 拾, 刈), which previously fell through to the stem.
- Reading answers written out with okurigana are now accepted: ただしい for
  正, ひとつ for 一, こむ for 込 — previously only the bare stem graded.
- Revealing a reading answer (Esc) no longer prints a dozen readings on one
  line: the primary reading(s) come first and the list is capped.
- Meaning grading now treats spelled-out numbers and digits as the same
  answer, so "seventeen" is accepted for 十七 ("17"), "seven times" for
  "7 times", "one hundred thousand yen" for "100,000 yen", and ordinals
  match either way ("third" / "3rd"). Previously only the form the gloss
  happened to use was accepted.
- A comma grouping digits in a gloss is no longer mistaken for an
  alternative-answer separator — "100,000 yen" used to split into "100" and
  "000 yen", so a bare "100" was accepted while the real answer was not.
- Typo tolerance no longer bridges a difference in the numbers themselves:
  "9 hours" is no longer accepted for "8 hours".
- Hyphens in meanings are now treated as word breaks rather than deleted,
  so "twenty-one" and "twenty one" grade alike.
- Bumped the service-worker cache version so installed clients pick up the
  fixed grading code.

## 2026.08.31

### Added
- Adaptive SRS pacing: a streak of consecutive fully-correct reviews now
  compresses the wait before an item's next review (10% shorter per streak
  review, floored at 50% of the normal interval), so well-known items reach
  Guru/Burn faster than WaniKani's fixed ladder. Any miss resets the streak
  (the existing stage-drop penalty already makes a miss slower on its own).
- Quiz queue is now ordered by priority tier — vocab reading, then vocab
  meaning, then kanji meaning, then kanji reading (shuffled within each
  tier) — instead of a flat reading-then-meaning split, so the
  highest-value skill (reading real vocabulary) is drilled first.

### Fixed
- Bumped the service-worker cache version (`sw.js`) — it hadn't been bumped
  since v0.8.6, so installed PWA clients/open tabs kept serving a stale
  `js/app.js` and could still exhibit already-fixed bugs (e.g. redrill
  re-asking both sides) until a hard refresh.

- Parenthetical source glosses such as  one (thing)  and  two (pieces)
  now accept the bare number plus all natural  thing(s)  and  piece(s)
  forms. This also makes  seven things  valid for  seven .            
- Revealing an answer now records an incorrect attempt in lifetime  
  statistics, consistent with typed incorrect answers.               
- Added regression cases for parenthetical piece/thing variants and   
  verified the full existing test suite: 125 passed. The final targeted     
  grading suite also passed: 26 passed. 

## v0.8.7 -- 2026-08-28

### Changed
- Color-code the item-info panel's sections (meanings, readings, example
  words, example sentence) with a left accent border and matching heading
  color, so each is identifiable at a glance instead of by heading text alone.

### Added
- Vocabulary is now a first-class SRS item, quizzed for reading + meaning
  alongside isolated kanji in the same Lessons/Reviews/Extra Study queues.
  Vocab items are derived from each kanji's example words (`examples[]`,
  ~4,800 deduped words) and unlock once every kanji in the word has been
  learned. Kanji glyphs read correctly in isolation, but a reading learned
  in isolation doesn't reliably transfer to real text — drilling the same
  kanji inside actual words closes that gap.

### Fixed
- Redrill misses now only re-asks the side(s) actually missed (reading or
  meaning) instead of always re-asking both, avoiding an unnecessary double
  drill of an already-known side.

## v0.8.6 — 2026-08-27

### Changed
- Center the reading in each example-word row, with the Japanese word kept
  left-aligned and its English gloss right-aligned for easier scanning.

### Fixed
- Settings now consumes application keyboard shortcuts while its modal is
  open, so `L`, `R`, `E`, and `Alt+M` cannot start lessons, reviews, extra
  study, or voice input behind the dialog.
- Resetting progress no longer re-runs settings initialization and attaches
  duplicate event listeners after each reset.
- Bump the service-worker cache for the updated stylesheet and controller,
  so installed PWA clients do not retain a stale version after upgrading.

## v0.8.5 — 2026-08-26

### Changed
- `tools/build-data.js`'s example-word/sentence source repointed from a
  fragile `../kanji-drill` sibling-checkout assumption (broke for anyone
  who didn't clone both repos side by side, and couldn't work in CI) to
  the `vendor/kanji-data` submodule — first `kanji-drill/data/`
  (single directory), then split into `kanji/kyoiku-grade*.json` +
  `sentences/kyoiku-sentences*.json` when kanji-data reorganized by data
  domain. No data changed either time — regenerated `data/kanji.json`/
  `data/radicals.json` verified byte-identical (aside from one legitimate
  upstream fix: 基's example word corrected from 基/もとい to 基本/きほん).
  The live site is unaffected either way — it fetches its own committed
  `data/kanji.json`/`data/radicals.json`, never the submodule.

- Add 5 seconds hold if both show item info and autoadvace are on

### Fixed
- Item info panel leaked answers: reading and meaning questions for the
  same kanji are queued in separate blocks of a session (all readings
  first, then all meanings — see `startQuiz`), but the post-answer item
  info panel always showed the full meanings *and* on/kun readings, so a
  correct reading answer handed you that kanji's still-pending meaning
  answer (and vice versa). The 5-second auto-advance hold above made this
  far more visible. Now `itemInfoHTML`/`maybeShowItemInfo` (js/app.js)
  gate meanings/readings on which question was just answered, only
  showing both once the item is fully resolved.
- The new auto-advance hold used a flat 5s whenever "Show item info" was
  on, even for items with no example words/sentence (where the panel was
  just a placeholder). The hold now depends on whether the panel actually
  rendered content.

### Added
- "Redrill misses" button (and `R` shortcut) on the session-summary
  screen — immediately restart an Extra Study session over just the
  items missed that session, instead of waiting for the SRS to re-queue
  them hours/days later.

## v0.8.4 — 2026-08-20

### Fixed
- The duplicate-word bug in js/app.js. Also fix duplicate word in context 
  display (from earlier this session, already
  committed to the working tree) — the reading-context glyph and its caption
  both rendered the same word.
- SRS penalty under-counted on reveal/skip (js/app.js:328) — revealSkip() set
  rec.incorrect = Math.max(rec.incorrect, 1) instead of incrementing. Per
  the design ("incorrect answers on either [reading/meaning] accumulate"),
  every failed subject should add one strike — submitAnswer()'s wrong-answer
  path already does rec.incorrect++, but revealSkip() only floored to 1.
  Concretely: fail the reading via bad submits (incorrect=2), then
  reveal-skip the meaning too → should be 3 strikes, but the bug left it at
  2, giving a smaller SRS stage-drop than deserved. Fixed to rec.incorrect++.
- Caret jump during romaji→hiragana conversion (js/app.js in initInput) —
  every live conversion reassigned input.value, which unconditionally snaps
  the cursor to the end. Editing a typo in the middle of a reading answer was
  broken: any keystroke there bounced the caret to the end. Now the caret
  position is preserved (shifted by the conversion's length delta).
- Stale auto-advance timer could clip the next question (js/app.js,
  submitAnswer/nextQuestion) — with "Auto-advance" on, a correct answer
  schedules a 700ms timer to auto-continue. It only checked
  quiz.awaitingContinue, not which question that was for — a fast run of
  correct answers could let an old timer fire after the learner had already
  moved to (and correctly answered) a later question, cutting its feedback
  display short. Added a per-question qToken that the timer checks before
  firing.

### Removed 
- Removed the dead, misleading MAX_LEVEL = 3 constant from js/data.js — a
  leftover from the original Level 1–3 MVP, unused anywhere, and now flatly
  wrong since the app covers all 60 levels (Data.levels() already derives the
  range dynamically from loaded items).


## v0.8.3 — 2026-08-17

### Fixed
- **Japanese ASR could transcribe kanji instead of hiragana for a reading
  answer** — Chrome's `ja-JP` recognizer sometimes guesses a short spoken
  word and returns its kanji spelling rather than transliterating the
  sound, which could never match the kana-only grading check. When the
  transcript (after katakana normalization) still contains kanji and
  exactly matches the quizzed kanji or its example word, it's now resolved
  to the item's own known reading instead of being left ungradeable; any
  other kanji transcript is still surfaced as-is (no dictionary, so no
  guessing).

### Added
- **`Alt+M` keyboard shortcut to toggle the mic**, in addition to clicking
  it — consistent with the app's typing-first, keyboard-driven design.
  Listed in the Settings keyboard-shortcuts reference and the mic button's
  tooltip.

## v0.8.2 — 2026-08-17

### Fixed
- **Voice-input result could still overwrite a manually-typed answer** — the
  previous fix stopped a *stale* recognizer from overwriting a retry, but a
  *still-active* one (question unchanged) would unconditionally overwrite
  the input even if the learner started typing by hand while it was
  listening. Now compares the input's value at recognition-start time
  against its current value, and if they differ, shows the transcript in
  the status line instead of overwriting.
- **A `js/speech.js` load failure could silently hang the whole app** —
  `initMic()` referenced the `Speech` global with no guard; if the script
  failed to load (blocked extension, bad cache entry, etc.), the resulting
  `ReferenceError` was unhandled inside `main()`, so `Data.load()` and
  `renderDashboard()` never ran and nothing indicated why. `initMic()` is
  now called inside a try/catch, isolated from the rest of startup.
- **"Listening…" status could get stuck** after a recognizer ended with no
  result and no error (e.g. the user stopped it via the browser's own mic
  indicator) — `onEnd` now clears the status line, not just the button.
- **Mic pulse-ring animation (added last round) never actually appeared** —
  its 50% keyframe was fully transparent, so it only flickered a tight glow
  on/off instead of pulsing outward. Fixed to the standard sonar-ping
  pattern (visible-and-tight → expand-while-fading).

### Changed
- **Deduplicated the mic UI-reset logic** (repeated across `onError`,
  `onEnd`, and the `start()` failure branch) into one `resetMicUI()`
  helper, and the answer-input/mic-button disable pairing into one
  `setAnswerInputEnabled()` helper — both were flagged as duplication that
  a future terminal state could easily forget one half of.
- **Clicking the mic again immediately after a result now starts a new
  recording** instead of requiring a second click to "stop" the
  already-finished previous one first.
- **`#quiz-mic-status` now unhidden before its text is set**, not after —
  `aria-live` only reliably announces mutations on a node already in the
  accessibility tree, and `.hidden` (`display:none`) removes it entirely.

## v0.8.1 — 2026-08-17

### Fixed
- **Stale voice-input result could overwrite a manually-retyped wrong answer**
  — if the mic was tapped and a recognition was still pending when the
  learner instead typed and submitted an incorrect answer, an in-flight
  recognizer wasn't stopped; a later result could silently overwrite the
  retry input and yank focus mid-retype.
- **Opening Settings while the mic was listening didn't stop it** — the
  gear-icon click bypassed the guard the `S` keyboard shortcut had; a
  result arriving while (or after) the settings dialog was open could
  overwrite the quiz input from underneath it. Both entry points now go
  through one `openSettings()` helper.
- **Silent failure if a browser exposes `SpeechRecognition` but refuses to
  run it** (e.g. a restrictive microphone Permissions-Policy) — construction
  and `start()` weren't guarded, so the exception could propagate out of the
  click handler with no visible feedback. Both are now caught and surfaced
  as the same "Voice input unavailable" status message other failures show.

### Changed
- **Mic lifecycle centralized into `show()`** (the single choke point every
  screen transition already goes through) instead of being hand-called at
  five separate sites — the two bugs above were exactly this kind of gap.
  Simplified the stale-callback guard from a separately-incremented counter
  to comparing each callback's own recognizer against the current one by
  identity, removing a second piece of state that could drift out of sync
  with it.
- **Mic button now disables alongside the answer input** after a correct
  answer or reveal/skip, instead of staying clickable but silently
  no-opping; its `aria-label` also switches to "Stop listening" while active.

## v0.8.0 — 2026-08-17

### Added
- **Optional voice input** — a mic button next to the answer field lets you
  speak instead of type, via the Web Speech API (`js/speech.js`). English
  ASR (`en-US`) for meaning questions, Japanese ASR (`ja-JP`) for reading
  questions. Feature-detected: the button is simply absent in browsers
  without `SpeechRecognition` support (Firefox, most Safari). A result only
  fills the input — it never auto-submits, so a mishearing is always
  caught before grading. Katakana transcripts (common for isolated-word
  Japanese ASR) are converted to hiragana automatically; kanji
  transcriptions are left as-is and shown to the user rather than guessed
  at, since there's no dictionary here to recover a reading from them.
  Note: unlike the rest of this offline-first PWA, voice input needs an
  internet connection in most browsers (the ASR itself runs server-side).

## v0.7.2 — 2026-08-17

### Changed
- **Compound-context target kanji: highlight box instead of underline** — an
  underline under a kanji glyph can visually merge with its bottom strokes;
  a tinted background box around the character reads more clearly as "this
  is the one to answer" without touching the glyph itself.

## v0.7.1 — 2026-08-17

### Fixed
- **Near-duplicate example words** (e.g. 丁寧な *and* 丁寧, 幸せな *and* 幸せ) —
  the build pipeline's sentence-word-folding step matched by exact string, so
  a sentence targeting a na-adjective's bare stem ("丁寧") wasn't recognized
  as the same word as the already-listed inflected form ("丁寧な") and got
  folded in as a spurious 5th entry. 11 kanji affected. Fixed by matching
  modulo a trailing な, and — when a match is found — keeping the surface
  form the example *sentence* actually uses instead of carrying both.
  (kanji-drill's source only lists 4 example words per kanji, so there was
  no other distinct word to substitute in; the fix dedupes to the 4
  original words rather than inventing a fake 5th.)

## v0.7.0 — 2026-08-17

Keyboard-navigation pass (this app is typing-first — every control should be
reachable without a mouse) plus clearer SRS-stage info.

### Added
- **`D` (dashboard) and `S` (settings) shortcuts** — work from any screen,
  including the session summary screen, which previously had no keyboard
  shortcut at all (mouse-only "Back to dashboard" button). Suppressed while
  actively typing a quiz answer, so a `d`/`s` reading/meaning never gets
  eaten. A "Keyboard shortcuts" reference row was added to Settings listing
  every binding.
- **Arrow-key navigation for the lesson-batch-size selector** (3/5/10) —
  `←`/`→`/`↑`/`↓` move focus and selection between options (wraps at the
  ends), matching native radiogroup behavior; previously mouse/click-only.
- **"Reviews needed to level up" on each SRS-stage tile** — e.g. Apprentice
  now shows "4 correct to Guru", Guru shows "2 correct to Master", etc.
  Learners previously had no way to know how many correct reviews move a
  kanji from one SRS stage to the next.

### Changed
- **Full SRS-stage names instead of abbreviations** — "Appr." → "Apprentice",
  "Enlt." → "Enlightened" on the dashboard's SRS-stage tiles.

### Fixed
- **Reading/meaning question type shown twice** — the quiz prompt showed a
  redundant badge (e.g. "MEANING 意味") directly above the identical
  "意味 Meaning" label. Removed the duplicate badge and its now-dead CSS.
- **Bold example words unreadable for some kanji** — `.item-info .word .jp`
  no longer forces `font-weight: 700`; bold strokes were clipping/merging on
  visually dense kanji.

## v0.6.0 — 2026-08-17

Dashboard restyled around a new "Zenith Kanji" design system (see
`DESIGN.md`), inspired by a Google Stitch mockup.

### Changed
- **Dashboard/visual redesign** — new color tokens, radius scale, and
  typography roles (mono for technical labels/readings, headline font for
  numbers/glyphs) applied throughout. Lessons/Reviews CTA cards changed from
  solid gradient fills to white "tonal" cards with a colored status dot and
  pill-shaped "Start" button. Root font size raised to 19px for PC reading
  distance. Accessibility pass: `role="radio"`/`aria-checked` on the lesson-
  batch-size control, `aria-live` on quiz feedback and banners, heading
  hierarchy fix.

### Fixed
- **White text unreadable on pastel buttons/tiles in dark mode** — several
  category colors intentionally go pastel-light in dark mode (correct for
  text drawn on the dark background), but were also reused as *backgrounds*
  paired with hardcoded white text (CTA buttons, SRS-stage tiles, primary
  buttons, radical chips, toggle switches, the active batch-size pill) —
  nearly invisible in dark mode. Added theme-constant `--fill-*` tokens
  (≥4.5:1 contrast against white in both themes) for anything pairing a
  solid color with white text/icons.
- **`--enlightened` SRS-stage color failed contrast even in light mode**
  (2.56:1, vs. the 4.5:1 AA minimum) — replaced with a darker blue (4.90:1).
- **`--incorrect` (wrong-answer red) had no dark-mode override** — stayed at
  its light-mode value, ~2.5:1 contrast against the dark background for
  quiz feedback text/borders and the "Reset progress" button.
- **Stale PWA theme colors** — `manifest.json` and `index.html`'s
  `theme-color` still referenced the pre-redesign dark background.
- **Service worker cache version not bumped** despite `style.css`/`app.js`/
  `index.html` all changing — installed-PWA users would see one stale load
  before updating.

## v0.5.0 — 2026-08-16

Non-standalone kanji (bound on'yomi morphemes with no independent reading,
e.g. 性, 工, 的) are now taught and quizzed inside their most common
compound/okurigana word instead of in isolation.

### Added
- **Compound/okurigana context for non-standalone kanji** — 448 of 2026 kanji
  have no kun'yomi and no standalone example word (e.g. 研 in 研究, 美 in
  美しい). For these, the lesson card and reading quiz now show the kanji
  inside its most common compound (other character furigana'd) or with its
  okurigana, highlighting the target character. Grading is unaffected — it
  still checks the target's own accepted readings; the context is
  presentation only. Resolved for 423/448 (94%) via a build-time
  reading-matching algorithm (`tools/furigana.js`, rendaku/sokuon-aware);
  the rest fall back to the plain isolated glyph, unchanged from before.
- **Meanings + readings in item info** — after answering a lesson/review item,
  the info panel now shows the kanji's meanings and On/Kun readings, in
  addition to the existing example words and example sentence.

### Changed
- **Wider desktop layout** — `--maxw` raised from 560px to 900px. Unlike its
  mobile-first siblings (kanji-drill, kotoba, jlpt), WaniKanji targets PC, so
  the app no longer sits in a narrow centered column on desktop screens.

### Fixed
- **`^`-marked readings/meanings leaking into grading and display** — the
  WaniKani source data prefixes uncommon readings/meanings with `^` (e.g.
  工's second on'yomi is `^く`), separate from the `!` primary-reading marker.
  Only `!` was being stripped, so a literal `^` landed in `acceptReadings`
  for 80 kanji — breaking their exact-match reading grading — and in
  `meanings`, showing raw text like "^Industry" in the UI.

## v0.3.1 — 2026-08-16

### Fixed
- **Romaji `nn` mis-conversion** — typing `nn` (e.g. as the WaniKani-style way to
  force a single ん) produced んん instead of ん. Also fixed the related case
  `"konnya"` converting to こんにゃ instead of こんや. `"onna"` → おんな (second
  `n` starting a new syllable before a plain vowel) is unaffected.

## v0.3.0 — 2026-08-14

Authoritative radical glyphs, radical item info, and a schedule-bypass setting.

### Added
- **Authoritative radical glyphs** — radical shapes now come from WaniKani's real
  Unicode characters (vendored `tools/wk-radicals-source.json`,
  [baerrach/wanikani_exporter], MIT), resolving **359 radicals** (was 223) and
  cutting un-gated kanji from 239 to 83. Precedence: override → authoritative →
  trusted single-radical → curated. Each radical records its `source`.
- **Radical item info** — after answering a radical (or on its lesson card), the
  panel lists the kanji that use it, with meanings (mirrors kanji example words).
- **Bypass schedule** setting — treat all learned items as due, ignoring SRS
  timing (reviews still update the SRS). For cramming/testing.

### Changed
- Dropped the meaning-match heuristic entirely (measured ~8% plausible glyphs).
- Service worker cache bumped to `wanikanji-v3`.

[baerrach/wanikani_exporter]: https://github.com/baerrach/wanikani_exporter

## v0.2.0 — 2026-08-14

Scaled to all 60 WaniKani levels and refined radical/reading handling.

### Added
- **All 60 WaniKani levels** (2,026 kanji, 223 radicals). Dashboard renders only
  unlocked levels plus the next one, so the level list stays usable.
- **Strict readings** setting — grade readings against only the primary reading
  instead of accepting any valid reading (default off).

### Changed
- Radical glyph resolution now uses only trustworthy sources: single-radical
  kanji (192, trusted) + curated Kangxi shapes (31, flagged uncertain). The
  meaning-match heuristic was removed after measurement showed only ~8% of its
  glyphs were plausible radical shapes. 255 unresolvable custom-art radicals are
  omitted from the curriculum rather than shown with faked glyphs; L1–3 kanji
  are unaffected (0 lose their radical prerequisite).
- `data/kanji.json` minified (~944 KB for all 60 levels).
- Example sentences now attach to a kanji only when it is part of the sentence's
  focus (target) word — no incidental matches.
- Service worker cache bumped to `wanikanji-v2`.

## v0.1.0 — 2026-08-14

Initial MVP: PC-first, typed-input WaniKani-style kanji trainer, Levels 1–3.

### Added
- Data pipeline (`tools/build-data.js`) generating `data/kanji.json` (85 kanji)
  and `data/radicals.json` (72 radicals) from `kanji-wanikani.json` plus
  example words/sentences from the `kanji-drill` dataset.
- Romaji→hiragana engine (`js/kana.js`) with as-you-type conversion.
- Answer grading (`js/grading.js`): reading match + fuzzy meaning match
  (Levenshtein-tolerant).
- Full 9-stage SRS engine (`js/srs.js`) with WaniKani intervals and the
  incorrect-answer penalty formula.
- App: dashboard (SRS distribution, level progress), lessons, typed reviews,
  Extra Study, session summary, item-info panel (words + sentence, toggleable),
  settings, localStorage persistence.
- PWA: manifest + service worker (offline), light/dark theme.
- Node-builtin test suites for all three engines; end-to-end progression and
  headless-browser smoke tests.

### Notes
- Four WaniKani custom-art radicals (Narwhal, Fingers, Leaf, Triceratops) use
  best-effort Unicode glyphs, flagged `"uncertain": true` in `radicals.json`.
