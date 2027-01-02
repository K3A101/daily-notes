// Formatted text. An entry always has its plain text in `body`, which is used for
// searching and for the list. `rich` holds the same text as HTML, but only if it has
// formatting that plain text can't show.
//
// HTML is never trusted, because it can come from a pasted web page or a backup file.
// It is rebuilt from scratch with only the elements below. The only attribute that is
// kept is the address of a link, and only if it is a web or email address.
const RichText = (() => {
  const INLINE = { B: 'strong', STRONG: 'strong', I: 'em', EM: 'em', U: 'u', CODE: 'code', KBD: 'code', SAMP: 'code', TT: 'code' };
  const IGNORED = 'script, style, template, title, head, iframe, object, svg, math, noscript, select, textarea';
  const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre, section, article, header, footer, main, aside, table, tbody, thead, tr, td, th, dl, dt, dd, figure, hr';

  const create = (name, ...children) => {
    const element = document.createElement(name);
    element.append(...children);
    return element;
  };
  // The editor uses invisible characters to put the cursor inside or after code
  const withoutMarkers = (text) => text.replace(/\u200b/g, '');
  const isElement = (node) => node.nodeType === Node.ELEMENT_NODE;
  const isIgnored = (node) => (isElement(node) ? node.matches(IGNORED) : node.nodeType !== Node.TEXT_NODE);
  const isBlock = (node) => isElement(node) && (node.matches(BLOCKS) || node.querySelector(BLOCKS) !== null);
  const isBlank = (nodes) => nodes.every((node) => !isElement(node) && !/[^\t\n\r ]/.test(node.textContent));

  // Returns a safe address, or '' if it can't be used. Addresses like javascript: can run code.
  function toAddress(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  // For an address someone typed, which often has no https:// in front of it
  function toTypedAddress(value) {
    const typed = value.trim();
    if (!typed || /\s/.test(typed)) return '';
    if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(typed)) return toAddress(`mailto:${typed}`);
    if (/^(https?:\/\/|mailto:)/i.test(typed)) return toAddress(typed);
    return /^[^/:?#]+\.[^/:?#]+(:\d+)?([/?#]|$)/.test(typed) ? toAddress(`https://${typed}`) : '';
  }

  function createLink(address, ...children) {
    const link = create('a', ...children);
    link.href = address;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  // Text, line breaks, links, code, bold, italic and underline
  function toInline(node) {
    if (isIgnored(node)) return [];
    if (!isElement(node)) {
      const text = withoutMarkers(node.textContent).replace(/[\t\n\r ]+/g, ' ');
      return text ? [document.createTextNode(text)] : [];
    }
    if (node.tagName === 'BR') return [create('br')];
    const children = [...node.childNodes].flatMap(toInline);
    const address = node.tagName === 'A' ? toAddress(node.getAttribute('href') ?? '') : '';
    if (address && children.length) return [createLink(address, ...children)];
    const name = INLINE[node.tagName];
    // Google Docs wraps everything it copies in a <b> that isn't bold
    const isFakeBold = name === 'strong' && /^(normal|400)$/.test(node.style?.fontWeight ?? '');
    if (!name || isFakeBold || !children.length) return children;
    return [create(name, ...children)];
  }

  // A code block holds only text and line breaks; its spaces are kept
  function toCode(node) {
    const copy = node.cloneNode(true);
    copy.querySelectorAll(IGNORED).forEach((element) => element.remove());
    copy.querySelectorAll('br').forEach((element) => element.replaceWith('\n'));
    const lines = withoutMarkers(copy.textContent).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    return create('pre', ...lines.flatMap((line, index) => (index ? [create('br'), line] : [line])));
  }

  // Splits content into paragraphs (or another block), headings, quotes and lists
  function toBlocks(parent, name = 'p') {
    const blocks = [];
    let line = [];
    const endLine = () => {
      // Browsers add an invisible line break at the end of some lines
      if (line.length > 1 && line.at(-1).nodeName === 'BR') line.pop();
      if (!isBlank(line)) blocks.push(create(name, ...line));
      line = [];
    };
    [...parent.childNodes].forEach((node) => {
      if (isIgnored(node)) return;
      if (!isBlock(node)) {
        line.push(...toInline(node));
        return;
      }
      endLine();
      if (node.matches('ul, ol')) blocks.push(toList(node));
      else if (node.tagName === 'PRE') blocks.push(toCode(node));
      else if (/^H[1-6]$/.test(node.tagName)) blocks.push(...toBlocks(node, 'h3'));
      else if (node.tagName === 'BLOCKQUOTE') blocks.push(...toBlocks(node, 'blockquote'));
      else blocks.push(...toBlocks(node, name));
    });
    endLine();
    return joinCode(blocks.filter((block) => block.textContent || block.querySelector('br, li')));
  }

  // Code blocks right below each other become one, because browsers make one for every line
  function joinCode(blocks) {
    return blocks.reduce((result, block) => {
      const previous = result.at(-1);
      if (block.tagName === 'PRE' && previous?.tagName === 'PRE') previous.append(create('br'), ...block.childNodes);
      else result.push(block);
      return result;
    }, []);
  }

  function toList(list) {
    const items = [];
    [...list.children].forEach((child) => {
      if (isIgnored(child)) return;
      if (child.matches('ul, ol')) {
        // Some browsers put a nested list next to the item instead of inside it
        if (items.length) items[items.length - 1].append(toList(child));
        else items.push(create('li', toList(child)));
        return;
      }
      const item = create('li');
      toBlocks(child).forEach((block) => {
        if (block.matches('ul, ol')) {
          item.append(block);
          return;
        }
        if (item.childNodes.length) item.append(create('br'));
        item.append(...block.childNodes);
      });
      items.push(item);
    });
    return create(list.tagName.toLowerCase(), ...items);
  }

  function clean(parent) {
    const fragment = document.createDocumentFragment();
    fragment.append(...toBlocks(parent));
    return fragment;
  }

  // A parsed document is inactive: no scripts run and no images load
  const parse = (html) => clean(new DOMParser().parseFromString(html, 'text/html').body);

  // An empty line starts a new paragraph, a single line break stays a line break
  function fromText(text) {
    const fragment = document.createDocumentFragment();
    const spaced = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
      .replace(/^ | {2,}/gm, (spaces) => '\u00a0'.repeat(spaces.length));
    spaced.split(/\n{2,}/).filter((part) => part.trim()).forEach((part) => {
      const lines = part.replace(/^\n+|\n+$/g, '').split('\n');
      fragment.append(create('p', ...lines.flatMap((line, index) => (index ? [create('br'), line] : [line]))));
    });
    return fragment;
  }

  function textOf(node, indent = '') {
    if (!isElement(node)) return node.textContent;
    if (node.tagName === 'BR') return '\n';
    if (node.matches('ul, ol')) {
      return [...node.children].map((item, index) => {
        const mark = node.tagName === 'OL' ? `${index + 1}. ` : '- ';
        const nested = [...item.children].filter((child) => child.matches('ul, ol'));
        const own = [...item.childNodes].filter((child) => !nested.includes(child)).map((child) => textOf(child)).join('').trim();
        return [own && indent + mark + own, ...nested.map((list) => textOf(list, `${indent}  `))].filter(Boolean).join('\n');
      }).filter(Boolean).join('\n');
    }
    return [...node.childNodes].map((child) => textOf(child)).join('');
  }

  const toText = (fragment) => [...fragment.childNodes].map((block) => textOf(block).replace(/\n$/, ''))
    .join('\n\n').replace(/\u00a0/g, ' ').trim();

  const toHtml = (fragment) => create('div', fragment.cloneNode(true)).innerHTML;

  // What to save for the content of the editor
  function toEntry(parent) {
    const fragment = clean(parent);
    const body = toText(fragment);
    const html = toHtml(fragment);
    return { body, rich: body && html !== toHtml(fromText(body)) ? html : '' };
  }

  // What to show for an entry, as new elements
  const render = (entry) => (entry.rich ? parse(entry.rich) : fromText(entry.body));

  const linkHtml = (address, text) => createLink(address, text).outerHTML;
  const textHtml = (text) => create('span', text).innerHTML.replace(/\r\n?|\n/g, '<br>');

  return { toAddress, toTypedAddress, linkHtml, textHtml, parse, fromText, toHtml, toEntry, render };
})();
