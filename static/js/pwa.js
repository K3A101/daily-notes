// Makes Daily Notes installable: offline support, lasting storage and the install card.
const JournalApp = (() => {
  // navigator.standalone only exists on iPhone and iPad; it is true in an installed app
  const isApple = 'standalone' in navigator && navigator.maxTouchPoints > 0;
  const isInstalled = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let installPrompt = null;

  function updateCard() {
    const canInstall = !isInstalled && (isApple || installPrompt !== null);
    el('install-card').hidden = !canInstall;
    el('install-button').hidden = !installPrompt;
    el('install-apple').hidden = !isApple;
  }

  // Installed iPhone apps can't always download a file, but they can share it, for example to Files.
  // Returns false if the normal download should be used.
  async function shareFile(file) {
    if (!isApple || !isInstalled || !navigator.canShare?.({ files: [file] })) return false;
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      return error.name === 'AbortError'; // The share menu was closed on purpose
    }
  }

  // Service workers don't exist when the page is opened as a file
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('../sw.js').catch(() => { /* works fine, but not offline */ });
  }

  // Asks the browser not to clear the entries when the device runs low on space
  if (isInstalled) navigator.storage?.persist?.().catch(() => {});

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    updateCard();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    updateCard();
    showMessage('Daily Notes is installed.');
  });
  el('install-button').addEventListener('click', async () => {
    const prompt = installPrompt;
    installPrompt = null; // Can only be used once
    await prompt.prompt();
    updateCard();
  });

  updateCard();
  return { shareFile };
})();
