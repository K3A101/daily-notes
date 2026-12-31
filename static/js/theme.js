// Loaded in <head> without defer, so dark mode is set before the page is drawn.
const JournalTheme = (() => {
  const KEY = 'daily-notes.theme';
  const root = document.documentElement;

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage is blocked */ }
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  root.classList.toggle('dark-mode', saved ? saved === 'dark' : systemDark);

  const isDark = () => root.classList.contains('dark-mode');

  function toggle() {
    root.classList.toggle('dark-mode');
    try { localStorage.setItem(KEY, isDark() ? 'dark' : 'light'); } catch { /* storage is blocked */ }
  }

  return { isDark, toggle };
})();
