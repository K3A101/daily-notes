// The formatting editor. It uses the browser's own editing commands (execCommand):
// they are officially outdated, but every browser supports them and they keep undo working.
function createRichEditor(root, toolbar, label) {
  const buttons = [...toolbar.querySelectorAll('button')];
  let savedRange = null;

  const run = (command, value) => document.execCommand(command, false, value);

  // The closest element around the cursor that matches, within the editor
  function around(selector) {
    const node = window.getSelection().anchorNode;
    const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    const match = element?.closest(selector);
    return match && match !== root && root.contains(match) ? match : null;
  }

  const ACTIVE = {
    bold: () => document.queryCommandState('bold'),
    italic: () => document.queryCommandState('italic'),
    underline: () => document.queryCommandState('underline'),
    heading: () => Boolean(around('h3')),
    quote: () => Boolean(around('blockquote')),
    bullets: () => around('ul, ol')?.tagName === 'UL',
    numbers: () => around('ul, ol')?.tagName === 'OL',
  };

  // Headings and quotes can't be inside a list, so the other one is removed first
  function toggleBlock(format, name) {
    if (ACTIVE[format]()) {
      run('formatBlock', '<p>');
      return;
    }
    if (ACTIVE.bullets()) run('insertUnorderedList');
    else if (ACTIVE.numbers()) run('insertOrderedList');
    run('formatBlock', `<${name}>`);
  }

  function toggleList(command) {
    if (around('h3, blockquote')) run('formatBlock', '<p>');
    run(command);
  }

  const COMMANDS = {
    bold: () => run('bold'),
    italic: () => run('italic'),
    underline: () => run('underline'),
    heading: () => toggleBlock('heading', 'h3'),
    quote: () => toggleBlock('quote', 'blockquote'),
    bullets: () => toggleList('insertUnorderedList'),
    numbers: () => toggleList('insertOrderedList'),
  };

  function hasSelection() {
    const selection = window.getSelection();
    return selection.rangeCount > 0 && root.contains(selection.anchorNode) && root.contains(selection.focusNode);
  }

  function updateToolbar() {
    const inside = hasSelection();
    if (inside) savedRange = window.getSelection().getRangeAt(0).cloneRange();
    buttons.forEach((button) => {
      button.setAttribute('aria-pressed', String(inside && ACTIVE[button.dataset.format]()));
    });
  }

  function selectEnd() {
    const range = document.createRange();
    range.selectNodeContents(root.lastElementChild ?? root);
    range.collapse(false);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  }

  // A selection that is still there is left alone: setting it again would make the
  // browser forget that bold was just turned on or off
  function restoreSelection() {
    if (document.activeElement === root && hasSelection()) return;
    root.focus();
    if (savedRange && root.contains(savedRange.commonAncestorContainer)) {
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(savedRange);
    } else {
      selectEnd();
    }
  }

  function applyFormat(format) {
    restoreSelection();
    run('styleWithCSS', false);
    run('defaultParagraphSeparator', 'p');
    COMMANDS[format]();
    updateToolbar();
  }

  function emptyParagraph() {
    const paragraph = document.createElement('p');
    paragraph.append(document.createElement('br'));
    return paragraph;
  }

  function setValue(entry) {
    savedRange = null;
    root.replaceChildren(RichText.render(entry));
    // Without a paragraph, browsers put the first line directly in the editor
    if (!root.childNodes.length) root.append(emptyParagraph());
    updateToolbar();
  }

  // Adds a paragraph at the end and puts the cursor on a new line below it
  function appendParagraph(text) {
    if (!root.textContent.trim()) root.replaceChildren();
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    root.append(paragraph, emptyParagraph());
    root.focus();
    selectEnd();
  }

  root.addEventListener('focus', () => run('defaultParagraphSeparator', 'p'));

  root.addEventListener('input', () => {
    // After deleting everything, start again with an empty paragraph
    if (!root.textContent && !root.querySelector('p, h3, blockquote, li')) {
      root.replaceChildren(emptyParagraph());
      selectEnd();
    }
    updateToolbar();
  });

  root.addEventListener('keydown', (event) => {
    // Enter on an empty line ends a quote or heading, like it does in a list
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    const block = around('blockquote, h3');
    if (!block || block.textContent.trim()) return;
    event.preventDefault();
    run('formatBlock', '<p>');
  });

  root.addEventListener('paste', (event) => {
    event.preventDefault();
    const html = event.clipboardData.getData('text/html');
    const content = html ? RichText.parse(html) : RichText.fromText(event.clipboardData.getData('text/plain'));
    if (!content.childNodes.length) return;
    // One paragraph is added to the current line instead of starting a new one
    const only = content.childNodes.length === 1 && content.firstChild.tagName === 'P' ? content.firstChild : null;
    run('insertHTML', only ? only.innerHTML : RichText.toHtml(content));
  });

  // Dropped content could bring in images and styles from other pages
  root.addEventListener('drop', (event) => event.preventDefault());

  // Keeps the selected text selected when a button is clicked
  toolbar.addEventListener('mousedown', (event) => event.preventDefault());
  toolbar.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) applyFormat(button.dataset.format);
  });

  // The toolbar is one stop for the Tab key; arrow keys move between its buttons
  const focusButton = (index) => {
    buttons.forEach((button, i) => { button.tabIndex = i === index ? 0 : -1; });
    buttons[index].focus();
  };
  buttons.forEach((button, index) => { button.tabIndex = index ? -1 : 0; });
  toolbar.addEventListener('keydown', (event) => {
    const index = buttons.indexOf(document.activeElement);
    const target = {
      ArrowRight: (index + 1) % buttons.length,
      ArrowLeft: (index - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (target === undefined || index < 0) return;
    event.preventDefault();
    focusButton(target);
  });

  label.addEventListener('click', () => root.focus());
  document.addEventListener('selectionchange', updateToolbar);

  return { getValue: () => RichText.toEntry(root), setValue, appendParagraph };
}
