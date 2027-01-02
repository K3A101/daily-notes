// The formatting editor. It uses the browser's own editing commands (execCommand):
// they are officially outdated, but every browser supports them and they keep undo working.
// `popups` has a function for each button that asks for something first: link and emoji.
function createRichEditor(root, toolbar, label, popups) {
  const INLINE = ['bold', 'italic', 'underline', 'link', 'code']; // Not possible inside a code block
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
    // Links look underlined, but that is not the same as underlined text
    underline: () => document.queryCommandState('underline') && (!around('a') || Boolean(around('u'))),
    heading: () => Boolean(around('h3')),
    quote: () => Boolean(around('blockquote')),
    link: () => Boolean(around('a')),
    code: () => Boolean(around('code')),
    codeblock: () => Boolean(around('pre')),
    emoji: () => false,
    bullets: () => around('ul, ol')?.tagName === 'UL',
    numbers: () => around('ul, ol')?.tagName === 'OL',
  };

  // Headings, quotes and code blocks can't be inside a list, so the other one is removed first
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
    if (around('h3, blockquote, pre')) run('formatBlock', '<p>');
    run(command);
  }

  function select(change) {
    const range = document.createRange();
    change(range);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  }

  // Browsers have no command for code. An invisible character (\u200b) gives the
  // cursor a place to be; rich-text.js removes it before saving.
  function toggleCode() {
    const selection = window.getSelection();
    const code = around('code');
    if (code && selection.isCollapsed) {
      const after = document.createTextNode('\u200b');
      code.after(after);
      select((range) => { range.setStart(after, 1); });
    } else if (code) {
      const text = document.createTextNode(code.textContent);
      code.replaceWith(text);
      select((range) => range.selectNodeContents(text));
      root.dispatchEvent(new InputEvent('input', { bubbles: true })); // So the change is saved
    } else if (selection.isCollapsed) {
      const created = document.createElement('code');
      created.textContent = '\u200b';
      selection.getRangeAt(0).insertNode(created);
      select((range) => { range.setStart(created.firstChild, 1); });
    } else {
      const text = selection.toString().replace(/\s*\n\s*/g, ' ');
      run('insertHTML', `<code>${RichText.textHtml(text)}</code>\u200b`);
    }
  }

  const COMMANDS = {
    link: () => popups.link(),
    emoji: () => popups.emoji(),
    code: toggleCode,
    codeblock: () => toggleBlock('codeblock', 'pre'),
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
      const { format } = button.dataset;
      if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', String(inside && ACTIVE[format]()));
      button.setAttribute('aria-disabled', String(inside && ACTIVE.codeblock() && INLINE.includes(format)));
    });
  }

  function selectEnd() {
    select((range) => {
      range.selectNodeContents(root.lastElementChild ?? root);
      range.collapse(false);
    });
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
    if (ACTIVE.codeblock() && INLINE.includes(format)) return;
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

  // Popups take the focus away. This returns a function that puts the cursor back.
  function keepSelection() {
    const range = savedRange?.cloneRange();
    return () => {
      if (range) savedRange = range;
      root.focus();
      if (savedRange && root.contains(savedRange.commonAncestorContainer)) {
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(savedRange);
      }
    };
  }

  // The link at the cursor, or the selected text that will become one
  function getLink() {
    const link = around('a');
    return {
      isLink: Boolean(link),
      address: link?.getAttribute('href') ?? '',
      text: link ? link.textContent : window.getSelection().toString().replace(/\s+/g, ' '),
    };
  }

  function setLink(address, text) {
    const before = getLink();
    if (before.isLink) select((range) => range.selectNode(around('a')));
    if (!before.isLink && before.text && before.text === text) {
      run('createLink', address); // Keeps bold and italic in the selected text
    } else {
      run('insertHTML', `${RichText.linkHtml(address, text)}\u200b`);
    }
    updateToolbar();
  }

  function removeLink() {
    const link = around('a');
    if (link) select((range) => range.selectNodeContents(link));
    run('unlink');
    updateToolbar();
  }

  function insertText(text) {
    run('insertText', text);
    updateToolbar();
  }

  // Enter in a code block starts a new line in the same block. On an empty last line it ends the block.
  function enterInCode(block) {
    const { startContainer, startOffset } = window.getSelection().getRangeAt(0);
    const textIn = (setRange) => {
      const range = document.createRange();
      range.selectNodeContents(block);
      setRange(range);
      const holder = document.createElement('div');
      holder.append(range.cloneContents());
      holder.querySelectorAll('br').forEach((element) => element.replaceWith('\n'));
      return holder.textContent;
    };
    const before = textIn((range) => range.setEnd(startContainer, startOffset));
    const after = textIn((range) => range.setStart(startContainer, startOffset));
    if (!after.trim() && before.endsWith('\n')) {
      run('delete');
      // The browser's own command would put the new paragraph inside the block
      const paragraph = emptyParagraph();
      block.after(paragraph);
      select((range) => range.setStart(paragraph, 0));
      updateToolbar();
    } else {
      run('insertLineBreak');
    }
  }

  root.addEventListener('focus', () => run('defaultParagraphSeparator', 'p'));

  root.addEventListener('input', () => {
    // After deleting everything, start again with an empty paragraph
    if (!root.textContent && !root.querySelector('p, h3, blockquote, pre, li')) {
      root.replaceChildren(emptyParagraph());
      selectEnd();
    }
    updateToolbar();
  });

  root.addEventListener('keydown', (event) => {
    // Enter on an empty line ends a quote or heading, like it does in a list
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    const block = around('blockquote, h3, pre');
    if (!block) return;
    if (block.textContent.trim()) {
      if (block.tagName !== 'PRE') return;
      event.preventDefault();
      enterInCode(block);
      return;
    }
    event.preventDefault();
    run('formatBlock', '<p>');
  });

  root.addEventListener('paste', (event) => {
    event.preventDefault();
    if (ACTIVE.codeblock()) {
      event.clipboardData.getData('text/plain').split(/\r\n?|\n/).forEach((line, index) => {
        if (index) run('insertLineBreak');
        if (line) run('insertText', line);
      });
      return;
    }
    const html = event.clipboardData.getData('text/html');
    const content = html ? RichText.parse(html) : RichText.fromText(event.clipboardData.getData('text/plain'));
    if (!content.childNodes.length) return;
    // One paragraph is added to the current line instead of starting a new one
    const only = content.childNodes.length === 1 && content.firstChild.tagName === 'P' ? content.firstChild : null;
    run('insertHTML', only ? only.innerHTML : RichText.toHtml(content));
  });

  // Shortcuts like Cmd+B do nothing in a code block
  root.addEventListener('beforeinput', (event) => {
    const isInline = ['formatBold', 'formatItalic', 'formatUnderline'].includes(event.inputType);
    if (isInline && ACTIVE.codeblock()) event.preventDefault();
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

  return { getValue: () => RichText.toEntry(root), setValue, appendParagraph, keepSelection, getLink, setLink, removeLink, insertText };
}
