// Personal memory aids: one short line per kanji, written by the learner.
// Text rules are pure (Node-tested); mount() is the small editor shown on the
// lesson card and, once a kanji's questions are settled, under its answer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.Notes = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const MAX_LENGTH = 200;

  // One line, no control characters, capped without splitting a character.
  function clean(text) {
    const line = String(text == null ? '' : text)
      .replace(/[\u0000-\u001f\u007f\u2028\u2029\s]+/g, ' ').trim();
    return [...line].slice(0, MAX_LENGTH).join('').trim();
  }

  // During a quiz a note may contain the answer, so it waits until every
  // question asked about the kanji is settled. Without a note, writing one is
  // only offered after a miss.
  function showInQuiz({ type, resolved, erred, note }) {
    return type === 'kanji' && resolved && (erred || !!note);
  }

  // The parts to build a story from. Only parts with a known shape are listed;
  // `partial` says that some were left out, `~` marks an approximate shape.
  function partsLine(parts, total) {
    if (!parts.length) return '';
    const list = parts.map(p => `${p.uncertain ? '~' : ''}${p.glyph} ${p.name}`).join(' ＋ ');
    return `Parts: ${list}${parts.length < total ? ' (some have no symbol)' : ''}`;
  }

  // ---- editor (browser only) ----
  let open = null; // the editor being typed in: { save, cancel }

  const isEditing = () => open !== null;
  // Leaving the card keeps what was typed; Cancel and Esc discard it.
  function close() { if (open) open.save(); }
  function cancel() { if (open) open.cancel(); }

  // Everything is built with textContent/value: a note is never parsed as HTML.
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function button(label, className, onClick) {
    const b = el('button', className, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  // `parts`: component records; `onEdit`: called when the editor opens;
  // `onDone`: called when the learner closes it, so the caller can put the
  // focus back where Enter continues.
  function mount(box, item, { parts = [], onEdit = () => {}, onDone = () => {} } = {}) {
    const store = root.Progress;
    let message = '';

    function view() {
      open = null;
      box.replaceChildren();
      const text = store.note(item.id);
      box.classList.toggle('note-empty', !text);
      if (!text) {
        box.append(button('💡 覚え方を書く · Add a memory aid (N)', 'link-btn note-edit', edit));
      } else {
        box.append(el('h4', 'note-title', '💡 自分の覚え方 · My memory aid'), el('p', 'note-text', text));
        const row = el('div', 'note-actions');
        row.append(button('編集 Edit (N)', 'link-btn note-edit', edit), button('削除 Delete', 'link-btn note-delete', remove));
        box.append(row);
      }
      if (message) {
        const status = el('p', 'note-message', message);
        status.setAttribute('role', 'status');
        box.append(status);
      }
    }

    function persist(text) {
      message = store.setNote(item.id, text) ? '' : 'Could not save: this browser is blocking storage or it is full.';
    }

    function remove() {
      if (!confirm('Delete this memory aid?')) return;
      persist('');
      view();
      onDone();
    }

    function edit() {
      if (box.querySelector('.note-form')) return;
      close();
      onEdit();
      box.replaceChildren();
      box.classList.remove('note-empty');
      const form = el('form', 'note-form');
      form.autocomplete = 'off';
      const label = el('label', 'note-title', '💡 自分の覚え方 · My memory aid');
      const input = el('input', 'note-input');
      input.type = 'text';
      input.maxLength = MAX_LENGTH;
      input.value = store.note(item.id);
      input.placeholder = 'e.g. a person resting by a tree';
      input.id = 'note-input';
      label.htmlFor = input.id;
      const saveButton = el('button', 'secondary-btn', '保存 Save');
      saveButton.type = 'submit';
      const row = el('div', 'note-actions');
      row.append(saveButton, button('やめる Cancel', 'link-btn', () => { view(); onDone(); }));
      form.append(label, input);
      const known = partsLine(parts, (item.radicals || []).length);
      if (known) form.append(el('p', 'note-hint', known));
      form.append(el('p', 'note-hint', 'Your own story to help you remember, not the history of the character.'), row);

      function commit() {
        const text = clean(input.value);
        if (text !== store.note(item.id)) persist(text);
        view();
      }
      form.addEventListener('submit', e => { e.preventDefault(); commit(); onDone(); });
      open = { save: commit, cancel: () => { view(); onDone(); } };
      box.append(form);
      input.focus();
    }

    view();
    return { edit };
  }

  return { MAX_LENGTH, clean, showInQuiz, partsLine, mount, isEditing, close, cancel };
});
