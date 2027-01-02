// The only file that reads and writes saved entries.
// Every change starts from what is stored right now, so two open tabs
// don't overwrite each other's entries.
//
// Without a passcode, entries are saved as plain text under KEY.
// With a passcode, they are encrypted under LOCKED_KEY. Encrypting takes a moment,
// so a change is applied in memory first and waits in `unsaved` until it is stored.
const JournalStore = (() => {
  const KEY = 'daily-notes.entries';
  const LOCKED_KEY = 'daily-notes.locked';
  const MOODS = [
    { id: 'great', label: 'Great', icon: '😄' },
    { id: 'good', label: 'Good', icon: '🙂' },
    { id: 'okay', label: 'Okay', icon: '😐' },
    { id: 'low', label: 'Low', icon: '😔' },
    { id: 'rough', label: 'Rough', icon: '😣' },
  ];

  const text = (value) => (typeof value === 'string' ? value : '');

  // Local date as YYYY-MM-DD (toISOString would use UTC and can be a day off)
  function toDay(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  // Noon avoids problems on days when the clock changes
  const fromDay = (day) => new Date(`${day}T12:00:00`);

  function isDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(value))) return false;
    const date = fromDay(value);
    return !Number.isNaN(date.getTime()) && toDay(date) === value;
  }

  function parseTags(value) {
    const tags = value.split(',').map((tag) => tag.trim().replace(/^#+/, '').trim().toLowerCase());
    return [...new Set(tags.filter(Boolean))];
  }

  // Checks an entry from storage or a backup file. Returns null if it is unusable.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !text(raw.id) || !isDay(raw.date)) return null;
    const time = (value) => {
      const date = new Date(text(value));
      return Number.isNaN(date.getTime()) ? fromDay(raw.date).toISOString() : date.toISOString();
    };
    return {
      id: raw.id,
      date: raw.date,
      title: text(raw.title),
      body: text(raw.body),
      rich: text(raw.rich), // Made safe by rich-text.js when it is shown
      mood: MOODS.some((mood) => mood.id === raw.mood) ? raw.mood : '',
      tags: Array.isArray(raw.tags) ? parseTags(raw.tags.map(text).join(',')) : [],
      createdAt: time(raw.createdAt),
      updatedAt: time(raw.updatedAt),
    };
  }

  function readBackup(json) {
    const data = JSON.parse(json);
    if (!data || !Array.isArray(data.entries)) throw new Error('Not a Daily Notes backup');
    return data.entries.map(clean).filter(Boolean);
  }

  const toJSON = (entries) => JSON.stringify({ app: 'daily-notes', version: 1, entries }, null, 2);

  const sort = (entries) => [...entries].sort((a, b) =>
    b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  function getItem(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  /* Without a passcode */

  function readPlain() {
    const raw = getItem(KEY);
    if (raw === null) return [];
    try {
      return readBackup(raw);
    } catch {
      // Keep unreadable data under another name instead of losing it
      try { localStorage.setItem(`${KEY}.damaged`, raw); } catch { /* storage is full or blocked */ }
      return [];
    }
  }

  // Returns false when the browser refuses to store (full or blocked)
  function writePlain(entries) {
    try {
      localStorage.setItem(KEY, toJSON(entries));
      return true;
    } catch {
      return false;
    }
  }

  /* With a passcode */

  let session = null;       // The key, while the journal is unlocked
  let memory = [];          // The readable entries, while the journal is unlocked
  let unsaved = [];         // Changes that are not stored yet
  let queue = Promise.resolve();
  let writeListener = () => {};

  const hasPasscode = () => getItem(LOCKED_KEY) !== null;
  const isLocked = () => hasPasscode() && !session;
  const hasUnsaved = () => unsaved.length > 0;
  const applyAll = (changes, entries) => changes.reduce((result, change) => change(result), entries);

  // One tab at a time, where the browser supports it
  async function exclusively(task) {
    if (!navigator.locks) return task();
    let started = false;
    try {
      return await navigator.locks.request('daily-notes', () => {
        started = true;
        return task();
      });
    } catch (error) {
      if (started) throw error;
      return task(); // Locks are not allowed here, such as in a page opened as a file
    }
  }

  // Runs tasks one after the other
  function enqueue(task) {
    const result = queue.then(() => exclusively(task));
    queue = result.catch(() => {});
    return result;
  }

  async function readLocked() {
    const box = JSON.parse(getItem(LOCKED_KEY));
    // Never write over entries that were locked with another passcode
    if (!box || !session || box.salt !== session.salt) throw new Error('Passcode changed in another tab');
    return readBackup(await JournalCrypto.decrypt(box, session));
  }

  async function writeLocked(entries, key) {
    const text = toJSON(entries);
    const box = await JournalCrypto.encrypt(text, key);
    if (await JournalCrypto.decrypt(box, key) !== text) throw new Error('Encryption check failed');
    localStorage.setItem(LOCKED_KEY, JSON.stringify(box));
  }

  async function storeUnsaved() {
    const changes = [...unsaved];
    const entries = applyAll(changes, await readLocked());
    if (changes.length) await writeLocked(entries, session);
    unsaved = unsaved.slice(changes.length);
    memory = applyAll(unsaved, entries);
  }

  // Resolves to true when everything is stored. After a failure the changes stay in the list.
  async function flush() {
    if (!session) return true;
    try {
      await enqueue(storeUnsaved);
    } catch {
      writeListener(false);
      return false;
    }
    writeListener(true);
    return !hasUnsaved();
  }

  // Returns false if the passcode is wrong. Throws if the stored data is damaged.
  async function openWith(passcode) {
    const box = JSON.parse(getItem(LOCKED_KEY));
    const key = await JournalCrypto.keyFor(passcode, box);
    try {
      return { key, entries: readBackup(await JournalCrypto.decrypt(box, key)) };
    } catch (error) {
      if (error.name === 'OperationError') return false;
      throw error;
    }
  }

  async function unlock(passcode) {
    const opened = await openWith(passcode);
    if (!opened) return false;
    session = opened.key;
    memory = opened.entries;
    // Readable entries can be left behind if setting the passcode was interrupted
    if (getItem(KEY) !== null) {
      const leftover = readPlain();
      update((entries) => merge(entries, leftover).entries);
      if (await flush()) localStorage.removeItem(KEY);
    }
    return true;
  }

  const checkPasscode = async (passcode) => Boolean(await openWith(passcode));

  // Sets the first passcode or replaces the current one. Throws if it could not be saved.
  async function setPasscode(passcode) {
    if (isLocked()) throw new Error('The journal is locked');
    if (!(await flush())) throw new Error('There are unsaved changes');
    const key = await JournalCrypto.newKey(passcode);
    await enqueue(async () => {
      if (isLocked()) throw new Error('Another tab set a passcode');
      const entries = session ? await readLocked() : readPlain();
      await writeLocked(entries, key);
      session = key;
      memory = entries;
      localStorage.removeItem(KEY); // Only after the encrypted copy is stored
    });
  }

  async function removePasscode() {
    if (!(await flush())) throw new Error('There are unsaved changes');
    await enqueue(async () => {
      if (!writePlain(await readLocked())) throw new Error('Storage is full or blocked');
      localStorage.removeItem(LOCKED_KEY);
      session = null;
      memory = [];
    });
  }

  // For a forgotten passcode: removes the entries that can no longer be read
  const eraseLocked = () => localStorage.removeItem(LOCKED_KEY);

  // Another tab changed something. Returns false if the page has to start again,
  // because the passcode was set, changed or removed there.
  async function sync() {
    if (!session) return !hasPasscode();
    try {
      await enqueue(async () => { memory = applyAll(unsaved, await readLocked()); });
      return true;
    } catch {
      return false;
    }
  }

  /* Used by the page, with or without a passcode */

  const all = () => {
    if (session) return sort(memory);
    return hasPasscode() ? [] : sort(readPlain());
  };

  // Returns false if the change could not be saved. With a passcode, storing happens
  // a moment later and the result goes to the function passed to onWrite.
  function update(change) {
    if (session) {
      memory = change(memory);
      unsaved.push(change);
      flush();
      return true;
    }
    if (hasPasscode()) return false;
    return writePlain(change(readPlain()));
  }

  // Adds new entries; for entries that exist in both places the newest version wins
  function merge(current, incoming) {
    const entries = new Map(current.map((entry) => [entry.id, entry]));
    let added = 0;
    let updated = 0;
    incoming.forEach((entry) => {
      const existing = entries.get(entry.id);
      if (!existing) added += 1;
      else if (entry.updatedAt > existing.updatedAt) updated += 1;
      else return;
      entries.set(entry.id, entry);
    });
    return { entries: [...entries.values()], added, updated };
  }

  const save = (entry) => update((entries) => [...entries.filter((item) => item.id !== entry.id), entry]);
  const remove = (id) => update((entries) => entries.filter((item) => item.id !== id));

  function restore(json) {
    const incoming = readBackup(json);
    const { added, updated } = merge(all(), incoming);
    return { ok: update((entries) => merge(entries, incoming).entries), added, updated };
  }

  const onWrite = (listener) => { writeListener = listener; };

  // Days in a row with an entry, ending today (or yesterday, if today is still empty)
  function streak(entries, today = new Date()) {
    const days = new Set(entries.map((entry) => entry.date));
    const day = fromDay(toDay(today));
    if (!days.has(toDay(day))) day.setDate(day.getDate() - 1);
    let count = 0;
    while (days.has(toDay(day))) {
      count += 1;
      day.setDate(day.getDate() - 1);
    }
    return count;
  }

  return {
    KEY, LOCKED_KEY, MOODS,
    all, save, remove, restore, streak, toJSON, toDay, fromDay, isDay, parseTags,
    hasPasscode, isLocked, unlock, checkPasscode, setPasscode, removePasscode, eraseLocked,
    hasUnsaved, flush, sync, onWrite,
  };
})();
