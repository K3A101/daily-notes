// The popups of the formatting editor: adding a link and choosing an emoji.
const RichPopups = (() => {
  let editor = null;
  let putCursorBack = () => {};
  let isLink = false;

  function open(dialog, newEditor) {
    editor = newEditor;
    putCursorBack = editor.keepSelection();
    dialog.showModal();
  }

  // Every way of closing a popup ends here, so the cursor always returns to the text
  function closeAnd(dialog, action = () => {}) {
    dialog.close();
    putCursorBack();
    action();
  }

  /* Link */

  function openLink(newEditor) {
    const link = newEditor.getLink();
    isLink = link.isLink;
    el('link-heading').textContent = isLink ? 'Edit link' : 'Add a link';
    el('link-address').value = link.address.replace(/^mailto:/, '');
    el('link-text').value = link.text;
    el('link-remove').hidden = !isLink;
    el('link-error').textContent = '';
    // If the selected text is an address itself, it is filled in already
    if (!isLink && RichText.toTypedAddress(link.text)) el('link-address').value = link.text.trim();
    open(el('link-dialog'), newEditor);
    el('link-address').focus();
  }

  el('link-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const typed = el('link-address').value.trim();
    const address = RichText.toTypedAddress(typed);
    if (!address) {
      el('link-error').textContent = 'Enter a web address like example.com, or an email address.';
      el('link-address').focus();
      return;
    }
    const text = el('link-text').value.trim() ? el('link-text').value : typed;
    closeAnd(el('link-dialog'), () => editor.setLink(address, text));
  });
  el('link-remove').addEventListener('click', () => closeAnd(el('link-dialog'), () => editor.removeLink()));
  el('link-cancel').addEventListener('click', () => closeAnd(el('link-dialog')));

  /* Emoji */

  function renderEmojis() {
    const words = el('emoji-search').value.toLowerCase().split(/\s+/).filter(Boolean);
    const groups = Object.entries(EMOJIS).flatMap(([name, emojis]) => {
      const found = emojis.filter(([emoji, names]) =>
        words.every((word) => names.includes(word) || name.toLowerCase().includes(word) || emoji === word));
      if (!found.length) return [];
      const heading = document.createElement('h3');
      heading.className = 'emoji-picker__group';
      heading.textContent = name;
      const grid = document.createElement('div');
      grid.className = 'emoji-picker__grid';
      grid.append(...found.map(([emoji, names]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'emoji-picker__emoji';
        button.textContent = emoji;
        button.title = names;
        button.setAttribute('aria-label', names);
        return button;
      }));
      return [heading, grid];
    });
    el('emoji-list').replaceChildren(...groups);
    el('emoji-list').scrollTop = 0;
    el('emoji-empty').textContent = groups.length ? '' : 'No emoji found. Try another word.';
  }

  function openEmoji(newEditor) {
    el('emoji-search').value = '';
    renderEmojis();
    open(el('emoji-dialog'), newEditor);
    el('emoji-search').focus();
  }

  el('emoji-search').addEventListener('input', renderEmojis);
  // Enter in the search field picks the first result
  el('emoji-search').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    el('emoji-list').querySelector('button')?.click();
  });
  el('emoji-list').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) closeAnd(el('emoji-dialog'), () => editor.insertText(button.textContent));
  });
  el('emoji-close').addEventListener('click', () => closeAnd(el('emoji-dialog')));

  // Esc closes a popup by itself; this also puts the cursor back
  [el('link-dialog'), el('emoji-dialog')].forEach((dialog) => {
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeAnd(dialog);
    });
  });

  return { openLink, openEmoji };
})();
