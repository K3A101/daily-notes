// Custom select. Builds a styled dropdown on top of a normal <select>, which stays
// in the page (hidden) and keeps the value, so other code can read it as usual.
// The <select> needs a <label> with an id. Call refresh() after changing its
// options or value from code.
function createSelect(select) {
  const label = select.labels[0];
  const wrapper = document.createElement('div');
  const button = document.createElement('button');
  const value = document.createElement('span');
  const list = document.createElement('ul');
  let active = 0;
  let typed = '';
  let typedTimer = null;

  wrapper.className = 'select';
  value.className = 'select__value';
  button.type = 'button';
  button.className = 'field__input select__button';
  button.id = `${select.id}-button`;
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-labelledby', label.id);
  button.setAttribute('aria-controls', `${select.id}-list`);
  button.append(value);
  button.insertAdjacentHTML('beforeend',
    '<svg class="icon select__arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>');
  list.id = `${select.id}-list`;
  list.className = 'select__list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-labelledby', label.id);
  list.hidden = true;

  select.before(wrapper);
  wrapper.append(button, list, select);
  select.hidden = true;

  const isOpen = () => !list.hidden;

  function refresh() {
    value.textContent = select.selectedOptions[0]?.textContent ?? '';
    list.replaceChildren(...[...select.options].map((option, index) => {
      const item = document.createElement('li');
      item.id = `${select.id}-option-${index}`;
      item.className = 'select__option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.selected));
      item.textContent = option.textContent;
      return item;
    }));
    if (isOpen()) setActive(Math.min(active, select.options.length - 1));
  }

  function setActive(index) {
    active = index;
    [...list.children].forEach((item, i) => item.classList.toggle('select__option--active', i === index));
    button.setAttribute('aria-activedescendant', list.children[index].id);
    list.children[index].scrollIntoView({ block: 'nearest' });
  }

  function open() {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    setActive(Math.max(select.selectedIndex, 0));
  }

  function close() {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
  }

  function choose(index) {
    const changed = index !== select.selectedIndex;
    select.selectedIndex = index;
    close();
    refresh();
    if (changed) select.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Typing letters jumps to the first option that starts with them
  function typeAhead(key) {
    clearTimeout(typedTimer);
    typedTimer = setTimeout(() => { typed = ''; }, 600);
    typed += key.toLowerCase();
    const index = [...select.options].findIndex((option) =>
      option.textContent.toLowerCase().startsWith(typed));
    if (!isOpen()) open();
    if (index >= 0) setActive(index);
  }

  button.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey) return;
    const { key } = event;
    const last = select.options.length - 1;

    if (key === 'Tab') {
      if (isOpen()) choose(active);
      return;
    }
    if (key === 'Escape') {
      if (isOpen()) close();
      return;
    }
    if (key === 'Enter' || (key === ' ' && !typed)) {
      if (isOpen()) choose(active);
      else open();
    } else if (key === 'ArrowDown') {
      if (isOpen()) setActive(Math.min(active + 1, last));
      else open();
    } else if (key === 'ArrowUp') {
      if (isOpen()) setActive(Math.max(active - 1, 0));
      else open();
    } else if (key === 'Home' || key === 'End') {
      if (!isOpen()) open();
      setActive(key === 'Home' ? 0 : last);
    } else if (key.length === 1) {
      typeAhead(key);
    } else {
      return;
    }
    event.preventDefault();
  });
  // Firefox still fires a click when the space bar is released
  button.addEventListener('keyup', (event) => {
    if (event.key === ' ') event.preventDefault();
  });
  button.addEventListener('click', () => (isOpen() ? close() : open()));
  button.addEventListener('blur', close);

  // Keeps focus on the button, so choosing an option doesn't trigger blur first
  list.addEventListener('mousedown', (event) => event.preventDefault());
  list.addEventListener('click', (event) => {
    const item = event.target.closest('[role="option"]');
    if (item) choose([...list.children].indexOf(item));
  });
  label.addEventListener('click', (event) => {
    event.preventDefault();
    button.focus();
  });

  refresh();
  return { refresh };
}
