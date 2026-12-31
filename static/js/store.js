// The only file that reads and writes saved entries.
// Every change starts from what is stored right now, so two open tabs
// don't overwrite each other's entries.
const JournalStore = (() => {
  const KEY = 'daily-notes.entries';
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

  function all() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw === null) return [];
      return readBackup(raw).sort((a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    } catch {
      // Keep unreadable data under another name instead of losing it
      try { if (raw) localStorage.setItem(`${KEY}.damaged`, raw); } catch { /* storage is full or blocked */ }
      return [];
    }
  }

  // Returns false when the browser refuses to store (full or blocked)
  function write(entries) {
    try {
      localStorage.setItem(KEY, toJSON(entries));
      return true;
    } catch {
      return false;
    }
  }

  const save = (entry) => write([...all().filter((item) => item.id !== entry.id), entry]);
  const remove = (id) => write(all().filter((item) => item.id !== id));

  // Adds new entries; for entries that exist in both places the newest version wins
  function restore(json) {
    const entries = new Map(all().map((entry) => [entry.id, entry]));
    let added = 0;
    let updated = 0;
    readBackup(json).forEach((entry) => {
      const existing = entries.get(entry.id);
      if (!existing) added += 1;
      else if (entry.updatedAt > existing.updatedAt) updated += 1;
      else return;
      entries.set(entry.id, entry);
    });
    return { ok: write([...entries.values()]), added, updated };
  }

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

  return { KEY, MOODS, all, save, remove, restore, streak, toJSON, toDay, fromDay, isDay, parseTags };
})();
