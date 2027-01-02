# Changelog

All notable changes to Daily Notes are listed here, newest first.
Claude updates this file whenever I ask for changes (see CLAUDE.md).

## 2027-01-02

### Added
- Popup to read an entry, with a pencil button that opens the edit form (`templates/index.html`, `static/js/main.js`).
- Formatting editor for "Your thoughts" with bold, italic, underline, headings, quotes and lists (`static/js/rich-editor.js`, `static/js/rich-text.js`, `_rich-text.scss`).
- Links, code in a sentence, code blocks and an emoji picker in the formatting editor (`static/js/rich-popups.js`, `static/js/emojis.js`).
- Daily Notes can be installed as an app on phones and computers, with its own icon (`manifest.webmanifest`, `static/js/pwa.js`), and works without internet (`sw.js`).
- "Install as an app" card at the bottom of the page.
- Backups in the installed iPhone app go through the share menu.

### Changed
- Clicking an entry in the list opens the popup instead of the edit form.
- Locking the journal closes any open popup first (`static/js/lock.js`).
- Darker backdrop behind all popups (`_journal.scss`).

## 2026-12-31

### Added
- Initial project scaffold (templates, SCSS partials, JS entry point, build script).
- Journal page with autosave, editing and deleting in `templates/index.html` and `static/js/`.
- Search, tags, moods, writing prompts and a day streak.
- Backup and restore through a downloaded file.
- Dark mode and a phone layout that shows the list and the editor one at a time.
- Root `index.html` that forwards to the journal, for GitHub Pages.
- Custom select for the mood and tag filters in `static/js/select.js`, with full keyboard support.
- Greeting that follows the time of day.
- Passcode lock that encrypts entries, with a lock screen, a Lock button and automatic locking after five minutes (`static/js/crypto.js` and `static/js/lock.js`).

### Changed
- Cozy cream-and-gold look with serif headings, rounded cards and a warm dark mode.
- Entries are shown as a timeline, and moods as pill-shaped buttons.
- On phones and tablets, New entry floats at the bottom of the screen.
- Script and stylesheet links have a version number, so updates show up right away.
