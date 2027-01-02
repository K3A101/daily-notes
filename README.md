# Daily Notes

A private journal that runs in your browser. Write entries with simple formatting, add a mood and tags, search them, and keep a daily streak.

## Your entries stay with you

Entries are saved in your browser on your own device. They are never sent to GitHub or anywhere else, and nobody who opens the link can see them. This also means that:

- each browser and device has its own entries;
- clearing your browser data erases them, so use **Download backup** regularly;
- anyone who uses the same browser profile can read them, unless you set a passcode.

## Passcode lock

Choose **Set a passcode** at the bottom of the page. Your entries are then encrypted (AES-256, with a key made from your passcode), and the journal locks when you close it or after five minutes without activity.

- A forgotten passcode can't be recovered. A backup file is the only way back.
- Backup files are not encrypted, so keep them somewhere safe.
- Each browser has its own passcode.

## Install it on your phone

Open the live link on your phone:

- **iPhone or iPad:** in Safari, tap the Share button, then **Add to Home Screen**. The installed app starts empty, so move your entries with a backup.
- **Android:** in Chrome, tap **Install** at the bottom of the page, or choose **Add to Home screen** in the menu.

After the first visit it also opens without internet. Updates arrive by themselves the next time you open it online.

## Move entries

To move entries to another device, download a backup and choose **Restore backup** there. Don't add backup files to this repository.

## Work on it in VS Code

```bash
npm install
```

```bash
npm run watch
```

Open `index.html` in a browser. Edit styles in `static/scss/`, never in `static/css/`. Writing prompts are in `static/js/prompts.js`, and the emojis in the picker are in `static/js/emojis.js`.

## Publish with GitHub Pages

1. Push this folder to a GitHub repository called `daily-notes`.
2. In the repository, open **Settings > Pages**.
3. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
4. After a minute or so the site is at `https://<your-username>.github.io/daily-notes/`.
