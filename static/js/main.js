// Entry point for Daily Notes
const AUTOSAVE_DELAY = 500;

let current = newDraft(); // The entry in the editor
let isStored = false;     // Whether that entry exists in storage
let isDirty = false;      // Whether the editor has changes that aren't stored
let saveTimer = null;
let currentPrompt = '';
const bodyEditor = createRichEditor(el('body'), el('body-toolbar'), el('body-label'), {
  link: () => RichPopups.openLink(bodyEditor),
  emoji: () => RichPopups.openEmoji(bodyEditor),
});

function newDraft() {
  const now = new Date();
  return {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 10)}`,
    date: JournalStore.toDay(now),
    title: '',
    body: '',
    rich: '',
    mood: '',
    tags: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

function showMessage(text, isError = false) {
  el('message').textContent = text;
  el('message').classList.toggle('message--error', isError);
}

const moodOf = (id) => JournalStore.MOODS.find((mood) => mood.id === id);

function formatDate(day) {
  return JournalStore.fromDay(day).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}

function renderGreeting() {
  const hour = new Date().getHours();
  let part = 'evening';
  if (hour >= 5 && hour < 12) part = 'morning';
  else if (hour >= 12 && hour < 18) part = 'afternoon';
  el('greeting').textContent = `Good ${part}.`;
}

/* Entry list */

function matchesFilters(entry) {
  const words = el('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const mood = el('filter-mood').value;
  const tag = el('filter-tag').value;
  const haystack = [entry.title, entry.body, ...entry.tags].join(' ').toLowerCase();
  return words.every((word) => haystack.includes(word))
    && (!mood || entry.mood === mood)
    && (!tag || entry.tags.includes(tag));
}

function labelsOf(entry) {
  const mood = moodOf(entry.mood);
  return [
    mood && `${mood.icon} ${mood.label}`,
    ...entry.tags.map((tag) => `#${tag}`),
  ].filter(Boolean);
}

function createPart(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function createCard(entry) {
  const part = (name, text) => createPart(`entry-card__${name}`, text);
  const labels = labelsOf(entry);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'entry-card';
  if (isStored && entry.id === current.id) button.setAttribute('aria-current', 'true');
  const surface = part('surface', '');
  surface.append(part('title', entry.title.trim() || 'Untitled'));
  if (entry.body.trim()) surface.append(part('snippet', entry.body.trim().slice(0, 200)));
  if (labels.length) {
    const row = part('labels', '');
    labels.forEach((label) => row.append(createPart('label', label), ' '));
    surface.append(row);
  }
  button.append(part('date', formatDate(entry.date)), ' ', surface);
  button.dataset.id = entry.id;
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => readEntry(entry.id));

  const item = document.createElement('li');
  item.className = 'entries__item';
  item.append(button);
  return item;
}

function renderTagFilter(entries) {
  const select = el('filter-tag');
  const tags = [...new Set(entries.flatMap((entry) => entry.tags))].sort();
  const shown = [...select.options].slice(1).map((option) => option.value);
  if (tags.join() === shown.join()) return;
  const selected = select.value;
  select.replaceChildren(new Option('All tags', ''), ...tags.map((tag) => new Option(tag, tag)));
  select.value = tags.includes(selected) ? selected : '';
  tagSelect.refresh();
}

function renderList() {
  renderGreeting();
  const entries = JournalStore.all();
  renderTagFilter(entries);
  const visible = entries.filter(matchesFilters);
  el('entry-list').replaceChildren(...visible.map(createCard));

  let count = `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;
  if (!entries.length) count = 'Nothing here yet. Write your first entry.';
  else if (visible.length !== entries.length) count = `${visible.length} of ${count} match`;
  el('entry-count').textContent = count;

  const days = JournalStore.streak(entries);
  el('streak').textContent = days ? `${days}-day streak` : 'Write today to start a streak';
}

/* Reading an entry */

let readingId = '';

// Returns false if the entry no longer exists
function fillReader(id) {
  const entry = JournalStore.all().find((item) => item.id === id);
  if (!entry) return false;
  const isEmpty = !entry.body.trim();
  el('reader-date').textContent = formatDate(entry.date);
  el('reader-title').textContent = entry.title.trim() || 'Untitled';
  el('reader-body').replaceChildren(isEmpty ? 'There is no text in this entry.' : RichText.render(entry));
  el('reader-body').classList.toggle('reader__body--empty', isEmpty);
  el('reader-labels').replaceChildren(...labelsOf(entry).flatMap((label) => [createPart('label', label), ' ']));
  return true;
}

function readEntry(id) {
  if (!saveNow()) return; // So the popup also shows what was just typed
  if (!fillReader(id)) {
    renderList();
    return;
  }
  readingId = id;
  el('reader').showModal();
  el('reader-content').scrollTop = 0;
  el('reader-title').focus();
}

function editFromReader() {
  const id = readingId;
  readingId = ''; // Keeps the focus from going back to the list
  el('reader').close();
  openEntry(id);
}

/* Editor */

function fillEditor() {
  el('title').value = current.title;
  el('date').value = current.date;
  bodyEditor.setValue(current);
  el('tags').value = current.tags.join(', ');
  document.querySelector(`input[name="mood"][value="${current.mood}"]`).checked = true;
  updateEditorState();
}

function updateEditorState() {
  el('editor-heading').textContent = isStored ? 'Edit entry' : 'New entry';
  el('delete-entry').hidden = !isStored;
  let status = 'Saves automatically while you write.';
  if (isDirty || JournalStore.hasUnsaved()) status = 'Saving…';
  else if (isStored) {
    const time = new Date(current.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    status = `Saved ${time}`;
  }
  el('save-status').textContent = status;
}

function readEditor() {
  const date = el('date').value;
  return {
    ...current,
    title: el('title').value,
    ...bodyEditor.getValue(),
    date: JournalStore.isDay(date) ? date : current.date,
    mood: document.querySelector('input[name="mood"]:checked').value,
    tags: JournalStore.parseTags(el('tags').value),
  };
}

function scheduleSave() {
  isDirty = true;
  updateEditorState();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, AUTOSAVE_DELAY);
}

function showSaveError() {
  el('save-status').textContent = 'Not saved';
  showMessage('This entry could not be saved: your browser\'s storage is full or blocked, or the passcode was changed in another tab. Copy your text somewhere safe before closing this page.', true);
}

// Returns false only when the browser refused to save
function saveNow() {
  clearTimeout(saveTimer);
  if (!isDirty) return true;

  const entry = readEditor();
  const isEmpty = !entry.title.trim() && !entry.body.trim() && !entry.mood && !entry.tags.length;
  if (!isEmpty || isStored) {
    entry.updatedAt = new Date().toISOString();
    if (!JournalStore.save(entry)) {
      showSaveError();
      return false;
    }
    isStored = true;
    if (!JournalStore.hasPasscode()) clearError();
  }
  current = entry;
  isDirty = false;
  updateEditorState();
  renderList();
  return true;
}

function clearError() {
  if (el('message').classList.contains('message--error')) showMessage('');
}

function setView(view) {
  el('journal').dataset.view = view;
}

function showEntry(entry, stored) {
  current = entry;
  isStored = stored;
  isDirty = false;
  clearTimeout(saveTimer);
  fillEditor();
  renderList();
}

function openEntry(id) {
  if (!saveNow()) return;
  const entry = JournalStore.all().find((item) => item.id === id);
  if (!entry) return renderList();
  showMessage('');
  showEntry(entry, true);
  setView('editor');
  el('editor-heading').focus();
}

function startNewEntry() {
  if (!saveNow()) return;
  showMessage('');
  showEntry(newDraft(), false);
  setView('editor');
  el('title').focus();
}

function deleteCurrent() {
  if (!JournalStore.remove(current.id)) {
    showMessage('The entry could not be deleted: your browser\'s storage is blocked.', true);
    return;
  }
  showEntry(newDraft(), false);
  setView('list');
  showMessage('Entry deleted.');
  el('entries-heading').focus();
}

/* Prompts */

function nextPrompt() {
  const choices = JOURNAL_PROMPTS.filter((prompt) => prompt !== currentPrompt);
  currentPrompt = choices[Math.floor(Math.random() * choices.length)];
  el('prompt-text').hidden = false;
  el('prompt-text').textContent = currentPrompt;
  el('prompt-next').textContent = 'Another prompt';
  el('prompt-use').hidden = false;
}

function usePrompt() {
  if (!el('title').value.trim()) {
    el('title').value = currentPrompt;
    el('body').focus();
  } else {
    bodyEditor.appendParagraph(currentPrompt);
  }
  scheduleSave();
}

/* Backup */

async function downloadBackup() {
  if (!saveNow()) return;
  const entries = JournalStore.all();
  if (!entries.length) {
    showMessage('There are no entries to back up yet.');
    return;
  }
  const name = `daily-notes-backup-${JournalStore.toDay(new Date())}.json`;
  const file = new File([JournalStore.toJSON(entries)], name, { type: 'application/json' });
  if (await JournalApp.shareFile(file)) return;
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restoreBackup(file) {
  if (!file || !saveNow()) return;
  let result;
  try {
    result = JournalStore.restore(await file.text());
  } catch {
    showMessage('That file is not a Daily Notes backup. Your entries have not changed.', true);
    return;
  }
  if (!result.ok) {
    showMessage('The backup could not be restored: your browser\'s storage is full or blocked.', true);
    return;
  }
  syncFromStorage();
  showMessage(`Backup restored: ${result.added} added, ${result.updated} updated.`);
}

// Storage changed outside the editor (another tab, or a restored backup)
function syncFromStorage() {
  if (el('reader').open && !fillReader(readingId)) el('reader').close();
  if (isStored && !isDirty) {
    const latest = JournalStore.all().find((entry) => entry.id === current.id);
    if (!latest) {
      showEntry(newDraft(), false);
      return;
    }
    if (latest.updatedAt !== current.updatedAt) {
      showEntry(latest, true);
      return;
    }
  }
  renderList();
}

/* Set up the page */

function updateThemeButton() {
  el('theme-toggle').textContent = JournalTheme.isDark() ? 'Light mode' : 'Dark mode';
}

[{ id: '', label: 'Not set', icon: '' }, ...JournalStore.MOODS].forEach((mood) => {
  const label = document.createElement('label');
  label.className = 'moods__option';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'mood';
  input.value = mood.id;
  label.append(input);
  if (mood.icon) {
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = mood.icon;
    label.append(icon);
    el('filter-mood').add(new Option(mood.label, mood.id));
  }
  label.append(mood.label);
  el('mood-options').append(label);
});

// Created after the mood options above have been added
createSelect(el('filter-mood'));
const tagSelect = createSelect(el('filter-tag'));

['title', 'body', 'date', 'tags', 'mood-options'].forEach((id) => el(id).addEventListener('input', scheduleSave));
['search', 'filter-mood', 'filter-tag'].forEach((id) => el(id).addEventListener('input', renderList));

el('new-entry').addEventListener('click', startNewEntry);
el('back').addEventListener('click', () => {
  if (!saveNow()) return;
  setView('list');
  el('entries-heading').focus();
});
el('prompt-next').addEventListener('click', nextPrompt);
el('prompt-use').addEventListener('click', usePrompt);
el('theme-toggle').addEventListener('click', () => {
  JournalTheme.toggle();
  updateThemeButton();
});

el('reader-edit').addEventListener('click', editFromReader);
el('reader-close').addEventListener('click', () => el('reader').close());
// The popup's content fills it completely, so a click on the dialog itself is next to it
el('reader').addEventListener('click', (event) => {
  if (event.target === el('reader')) el('reader').close();
});
el('reader').addEventListener('close', () => {
  const cards = [...document.querySelectorAll('.entry-card')];
  cards.find((card) => card.dataset.id === readingId)?.focus();
  readingId = '';
});

el('delete-entry').addEventListener('click', () => {
  el('delete-dialog').returnValue = '';
  el('delete-dialog').showModal();
});
el('delete-dialog').addEventListener('close', () => {
  if (el('delete-dialog').returnValue === 'delete') deleteCurrent();
});

el('backup-download').addEventListener('click', downloadBackup);
el('backup-restore').addEventListener('click', () => el('backup-file').click());
el('backup-file').addEventListener('change', async (event) => {
  await restoreBackup(event.target.files[0]);
  event.target.value = ''; // Lets the same file be chosen again
});

// With a passcode, storing finishes a moment after saveNow()
JournalStore.onWrite((isStoredNow) => {
  if (!isStoredNow) {
    showSaveError();
    return;
  }
  clearError();
  updateEditorState();
});

window.addEventListener('storage', async (event) => {
  if (![JournalStore.KEY, JournalStore.LOCKED_KEY, null].includes(event.key)) return;
  if (JournalLock.isShowing()) {
    if (!JournalStore.isLocked()) window.location.reload();
  } else if (await JournalStore.sync()) {
    syncFromStorage();
  } else {
    window.location.reload();
  }
});
window.addEventListener('pagehide', saveNow);
window.addEventListener('beforeunload', (event) => {
  if (!saveNow() || JournalStore.hasUnsaved()) event.preventDefault();
});
document.addEventListener('visibilitychange', () => {
  if (JournalLock.isShowing()) return;
  if (document.hidden) {
    saveNow();
  } else if (!isStored && !isDirty) {
    // A blank page left open overnight should get today's date
    current = newDraft();
    fillEditor();
    renderList();
  } else {
    renderList();
  }
});

updateThemeButton();
JournalLock.start(() => {
  fillEditor();
  renderList();
});
