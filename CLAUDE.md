# CLAUDE.md

This file guides Claude Code when working in this repository.

## Project overview

- **Name:** Daily Notes
- **Purpose:** A private journal that runs in the browser and stores entries only on the user's own device.
- **Type:** Static front-end site (HTML + SCSS + vanilla JS)
- **Language of content:** English

## Folder structure

```
Daily Notes/
├── templates/
│   └── index.html          # Page markup
├── static/
│   ├── scss/               # Source styles — edit these
│   │   ├── style.scss      # Entry point: only @use partials, no rules
│   │   ├── _variables.scss # CSS custom properties (colors, etc.) on :root
│   │   ├── _fonts.scss     # @font-face / font imports
│   │   ├── _text.scss      # Typography (headings, links, buttons)
│   │   ├── _structure.scss # Base layout (body, skiplink, grids, padding utilities)
│   │   ├── _nav.scss       # Navigation
│   │   ├── _forms.scss     # Inputs, buttons, form elements
│   │   ├── _rich-text.scss # Formatted text and the formatting editor
│   │   ├── _journal.scss   # Entry list, editor, dialog
│   │   └── helpers/
│   │       └── _mixins.scss # Reusable mixins (breakpoints, etc.)
│   ├── css/                # Compiled output — DO NOT edit by hand
│   │   ├── style.css
│   │   └── style.css.map
│   ├── js/                 # Scripts
│   ├── images/             # Raster images (jpg, png, webp)
│   └── svg/                # Icons and vector graphics
├── index.html              # Forwards to templates/index.html
├── manifest.webmanifest    # Name, icon and colors of the installed app
├── sw.js                   # Service worker: lets the app open without internet
├── CHANGELOG.md            # Log of changes, newest first — keep updated
├── package.json
└── CLAUDE.md
```

## Build / compile

- SCSS is compiled with Dart Sass: `static/scss/style.scss` → `static/css/style.css`
- Command: `npm run watch` (or `npm run build` for a one-off)
- Never edit files in `static/css/` directly; change the SCSS and recompile.

## SCSS conventions

- Use the module system (`@use`), not `@import`.
- Every partial is prefixed with `_` and registered in `style.scss`.
- Partials that need mixins start with `@use 'helpers/mixins' as *;`.
- Colors and theme values live as CSS custom properties in `_variables.scss`:
  ```scss
  :root {
    --primary: #80622a;
    --secondary: #b89b5e;
    --tertiary: #9c5137;
    --text: #2b2520;
    --text-light: #ffffff;
    --link: #80622a;
    --background: #f8f3e9;
    --background-light: #f1e9da;
    --background-dark: #e6dac3;
    --font-body: system-ui, sans-serif;
    --font-heading: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
    // plus --surface, --on-primary, --shadow, --muted, --border, --danger, dark mode values, --transition, --gap-sm and --gap-sm-md (see the file)
  }
  ```
  Always use `var(--name)` instead of hard-coded colors.
- Put new styles in the partial that matches their concern; create a new partial only for a genuinely new area (e.g. `_cards.scss`) and add it to `style.scss`.
- Class naming: BEM: `.block__element--modifier`
- Responsive styles use the `respond-to()` mixin from `helpers/_mixins.scss`; prefer `from-*` (mobile-first). Breakpoints: sm 576px, md 768px, lg 992px, xl 1200px, xxl 1440px.
- `_structure.scss`, `_text.scss` and `helpers/_mixins.scss` are the standard base; extend them rather than rewriting them.

## Layout system

- `html` uses `font-size: 62.5%`, so `1rem = 10px` and `1.6rem = 16px`. Write sizes in `rem`.
- `header#top`, `footer#bottom`, `.content-grid` and `.layout-grid` share a named-line grid (`full-width`, `breakout`, `content`). Direct children sit in the `content` column by default; add `.breakout` or `.full-width` to a child to widen it. Add `.two-third` or `.half` to the grid element for a narrower content column.
- Inside `main`, padding utilities `.p-y-s|m|l` (vertical) and `.p-x-s|m|l` (horizontal) are available.
- `respond-to()` values: `only-xs|sm|md|lg|xl|xxl`, `up-to-xs|sm|md|lg|xl`, `from-sm|md|lg|xl|xxl`, plus `fine` and `coarse` for pointer type.
- Keep the `.skiplink` as the first element in `<body>` and `id="main"` on `<main>`.

## HTML conventions

- Semantic HTML5 (`header`, `nav`, `main`, `section`, `footer`).
- Set `<html lang="en">` and a meaningful `<title>`.
- Link the compiled stylesheet: `<link rel="stylesheet" href="../static/css/style.css">`
- Images need descriptive `alt` text; decorative images use `alt=""`.
- Accessibility target: WCAG 2.2 AA

## JavaScript

- Vanilla JS in `static/js/`, loaded with `<script src="..." defer>`.
- Classic scripts, not ES modules, so the page also works when opened as a file. `theme.js` sets dark mode before first paint, `crypto.js` does the encryption, `store.js` is the only file that touches saved entries (localStorage), `lock.js` runs the lock screen and passcode settings, `prompts.js` holds the writing prompts, `rich-text.js` cleans and converts formatted text, `rich-editor.js` runs the formatting editor, `rich-popups.js` its link and emoji popups, `emojis.js` holds the emoji list, `select.js` turns a `<select>` into the custom dropdown (call `refresh()` after changing its options or value from code), `main.js` runs the page, `pwa.js` handles installing and runs last.

## Fonts & assets

- Fonts: body `system-ui`, headings Iowan Old Style / Palatino / Georgia. All come with the device, so nothing is downloaded (set in `_variables.scss`).
- Icons go in `static/svg/`, images in `static/images/`.
- Optimize images before adding them.

## Formatted text

- An entry's `body` is always plain text (used for search and the list). `rich` holds the same text as HTML, only when it has formatting. Entries from before the editor have no `rich` and need no conversion.
- Links may only go to web and email addresses; `RichText.toAddress()` checks this. Images are not allowed.
- `lock.js` defines `el()`, so scripts that use it must load after `lock.js`.
- To support another format, add it in `rich-text.js` (what is allowed), `rich-editor.js` (the command), the toolbar in `templates/index.html` and `_rich-text.scss`.

## Passcode lock

- Without a passcode, entries are plain text under `daily-notes.entries`. With one, they are encrypted under `daily-notes.locked` and the plain copy is removed.
- Never store the passcode or key, and never remove one copy of the entries before the other is stored.
- Change entries only through `JournalStore.save`, `remove` and `restore`. With a passcode they store a moment later; `hasUnsaved()` and `onWrite()` tell when.
- After any change to `store.js`, `crypto.js` or `lock.js`, test: wrong passcode, full storage, two open tabs, and locking right after typing.

## Look and feel

- Cozy: cream and gold, serif headings, rounded white cards with soft shadows, pill buttons. Dark mode uses warm browns.
- The bright gold (`--secondary`) is for decoration only. Text and buttons use `--primary` or `--link`, which have enough contrast.

## Publishing

- GitHub Pages serves `main`. Browsers keep files for ten minutes, so raise the `?v=` number on every script and stylesheet link in `templates/index.html` when CSS or JS changes. Otherwise old and new files get mixed.

## Installed app

- `sw.js` must stay in the project root, or it can't cover the whole app. It stores every file that `templates/index.html` links to with `../`, so new files are included by themselves.
- Files with a `?v=` number are always served from the stored copy. Without raising the number, people who installed the app never get the change.
- The bar color in `theme.js` and `manifest.webmanifest` repeats `--background`; change them together.
- The app icons in `static/images/` are exports of `static/svg/app-icon.svg` (180, 192 and 512 pixels).

## Changelog

- `CHANGELOG.md` lives in the project root, newest entries first, one `## YYYY-MM-DD` heading per day.
- Under each date, group bullets by `### Added`, `### Changed`, `### Fixed` or `### Removed`.
- Whenever I ask for a change that edits project files, add an entry in the same turn, before replying. Reuse today's date heading if it exists; otherwise create it at the top.
- One short, plain-language bullet per change, naming the file or feature (e.g. "Added contact form styles to `_forms.scss`").
- Don't log changes to `CHANGELOG.md` itself, and don't log questions, explanations or edits that were reverted before finishing.

## Working agreements for Claude

- Keep changes small and match the existing structure above.
- Don't add frameworks or dependencies without asking.
- After changing SCSS, remind me to recompile (or run the build command).
- Ignore `node_modules/`, `.idea/`, and `.DS_Store`.
- Update `CHANGELOG.md` for every change I ask for (see Changelog above).
- Never commit real journal entries or backup files; the repository is public.
- Show entry text with `textContent`, or with `RichText.render()` for formatted text. Never put saved or pasted HTML on the page any other way.
- The root `index.html` only forwards to `templates/index.html`, so GitHub Pages has a start page. Keep it.
