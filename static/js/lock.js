// The lock screen, the passcode settings and automatic locking.
// Locking reloads the page, so no readable entries stay behind in it.
const el = (id) => document.getElementById(id);

const JournalLock = (() => {
  const MIN_LENGTH = 8;
  const IDLE_LIMIT = 5 * 60 * 1000; // Locks after five minutes without activity

  let mode = 'set'; // What the passcode dialog is for: set, change or remove
  let onUnlocked = () => {};
  let lastActive = Date.now();
  let isLocking = false;

  const isShowing = () => !el('lock-screen').hidden;

  function setAppHidden(hidden) {
    ['journal', 'streak', 'bottom'].forEach((id) => { el(id).hidden = hidden; });
    el('lock-now').hidden = hidden || !JournalStore.hasPasscode();
  }

  function updateSettings() {
    const hasPasscode = JournalStore.hasPasscode();
    el('lock-now').hidden = !hasPasscode;
    el('passcode-remove').hidden = !hasPasscode;
    el('passcode-set').textContent = hasPasscode ? 'Change passcode' : 'Set a passcode';
    el('passcode-status').textContent = hasPasscode
      ? 'The lock is on. Your entries are encrypted, and the journal locks when you close it or after five minutes without activity.'
      : 'Encrypt your entries, so nobody else who uses this device can read them.';
    if (!JournalCrypto.isAvailable()) {
      el('passcode-set').hidden = true;
      el('passcode-status').textContent = 'The passcode lock only works on a secure (https) page.';
    }
  }

  async function lockNow() {
    if (isLocking || isShowing() || !JournalStore.hasPasscode()) return;
    if (!saveNow()) return;
    isLocking = true;
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    setAppHidden(true);
    if (await JournalStore.flush()) {
      window.location.reload();
      return;
    }
    // Locking now would lose the last change
    isLocking = false;
    setAppHidden(false);
  }

  /* Lock screen */

  async function submitUnlock(event) {
    event.preventDefault();
    const input = el('unlock-passcode');
    const button = el('unlock-submit');
    if (button.disabled) return;
    el('unlock-error').textContent = '';
    button.disabled = true;
    button.textContent = 'Unlocking…';

    let error = '';
    try {
      if (!(await JournalStore.unlock(input.value))) error = 'That passcode is not right. Try again.';
    } catch {
      error = 'Your saved entries are damaged and can\'t be opened. If you have a backup, erase these entries and restore it.';
    }
    button.disabled = false;
    button.textContent = 'Unlock';
    if (error) {
      el('unlock-error').textContent = error;
      input.select();
      input.focus();
      return;
    }
    input.value = '';
    lastActive = Date.now();
    el('lock-screen').hidden = true;
    setAppHidden(false);
    updateSettings();
    onUnlocked();
    el('greeting').focus();
  }

  /* Passcode settings */

  const DIALOG_TEXT = {
    set: ['Set a passcode', 'You will need it every time you open your journal in this browser. If you forget it, nobody can recover your entries, so download a backup first.', 'Turn on lock'],
    change: ['Change passcode', 'Your entries will be encrypted again with the new passcode.', 'Change passcode'],
    remove: ['Turn off the lock?', 'Your entries will be saved without encryption, and anyone using this browser can read them.', 'Turn off lock'],
  };

  function openDialog(newMode) {
    mode = newMode;
    const [heading, text, action] = DIALOG_TEXT[mode];
    el('passcode-form').reset();
    showPasscodes(el('passcode-form'), false);
    el('passcode-dialog-heading').textContent = heading;
    el('passcode-dialog-text').textContent = text;
    el('passcode-submit').textContent = action;
    el('passcode-error').textContent = '';
    el('passcode-current-field').hidden = mode === 'set';
    el('passcode-new-field').hidden = mode === 'remove';
    el('passcode-repeat-field').hidden = mode === 'remove';
    el('passcode-dialog').showModal();
    el(mode === 'set' ? 'passcode-new' : 'passcode-current').focus();
  }

  // Returns the field to correct and what is wrong with it, or null
  async function findProblem() {
    if (mode !== 'remove') {
      if (el('passcode-new').value.length < MIN_LENGTH) {
        return ['passcode-new', `Use at least ${MIN_LENGTH} characters.`];
      }
      if (el('passcode-new').value !== el('passcode-repeat').value) {
        return ['passcode-repeat', 'The two new passcodes are not the same.'];
      }
    }
    if (mode !== 'set' && !(await JournalStore.checkPasscode(el('passcode-current').value))) {
      return ['passcode-current', 'The current passcode is not right.'];
    }
    return null;
  }

  async function submitDialog(event) {
    event.preventDefault();
    const button = el('passcode-submit');
    if (button.disabled) return;
    button.disabled = true;
    el('passcode-cancel').disabled = true;
    button.textContent = 'One moment…';
    el('passcode-error').textContent = '';

    let problem;
    try {
      problem = await findProblem();
      if (!problem) {
        if (!saveNow()) throw new Error('There are unsaved changes');
        if (mode === 'remove') await JournalStore.removePasscode();
        else await JournalStore.setPasscode(el('passcode-new').value);
      }
    } catch {
      problem = ['passcode-submit', 'That didn\'t work, and nothing has changed. Your browser\'s storage may be full or blocked.'];
    }
    button.disabled = false;
    el('passcode-cancel').disabled = false;
    button.textContent = DIALOG_TEXT[mode][2];
    if (problem) {
      el('passcode-error').textContent = problem[1];
      el(problem[0]).focus();
      return;
    }
    el('passcode-form').reset();
    el('passcode-dialog').close();
    updateSettings();
    updateEditorState();
    showMessage({
      set: 'The passcode lock is on.',
      change: 'Your passcode has been changed.',
      remove: 'The passcode lock is off.',
    }[mode]);
    window.scrollTo(0, 0);
  }

  function showPasscodes(form, visible) {
    form.querySelectorAll('.field__input').forEach((input) => { input.type = visible ? 'text' : 'password'; });
  }

  function start(callback) {
    onUnlocked = callback;
    updateSettings();
    if (JournalStore.isLocked()) {
      setAppHidden(true);
      el('lock-screen').hidden = false;
      el('unlock-passcode').focus();
    } else {
      onUnlocked();
    }
  }

  el('lock-now').addEventListener('click', lockNow);
  el('unlock-form').addEventListener('submit', submitUnlock);
  el('passcode-set').addEventListener('click', () => openDialog(JournalStore.hasPasscode() ? 'change' : 'set'));
  el('passcode-remove').addEventListener('click', () => openDialog('remove'));
  el('passcode-form').addEventListener('submit', submitDialog);
  el('passcode-cancel').addEventListener('click', () => el('passcode-dialog').close());
  // Esc must not close the dialog while the passcode is being changed
  el('passcode-dialog').addEventListener('cancel', (event) => {
    if (el('passcode-submit').disabled) event.preventDefault();
  });
  document.querySelectorAll('[data-shows]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => showPasscodes(el(checkbox.dataset.shows), checkbox.checked));
  });
  el('erase-open').addEventListener('click', () => {
    el('erase-dialog').returnValue = '';
    el('erase-dialog').showModal();
  });
  el('erase-dialog').addEventListener('close', () => {
    if (el('erase-dialog').returnValue !== 'erase') return;
    JournalStore.eraseLocked();
    window.location.reload();
  });

  // The clock is compared instead of using one long timer, because browsers
  // pause timers in the background and while the device sleeps
  const lockIfIdle = () => {
    if (Date.now() - lastActive > IDLE_LIMIT) lockNow();
  };
  ['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach((type) => {
    window.addEventListener(type, () => {
      lockIfIdle();
      if (!isLocking) lastActive = Date.now();
    }, { passive: true, capture: true });
  });
  document.addEventListener('visibilitychange', lockIfIdle);
  window.addEventListener('pageshow', lockIfIdle);
  setInterval(lockIfIdle, 15000);

  return { isShowing, start };
})();
