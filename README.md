# Daily Notes

A private journal that runs in your browser. Write entries, add a mood and tags, search them, and keep a daily streak.

## Your entries stay with you

Entries are saved in your browser on your own device. They are never sent to GitHub or anywhere else, and nobody who opens the link can see them. This also means that:

- each browser and device has its own entries;
- clearing your browser data erases them, so use **Download backup** regularly;
- anyone who uses the same browser profile can read them, because there is no password.

To move entries to another device, download a backup and choose **Restore backup** there. Don't add backup files to this repository.

## Work on it in VS Code

```bash
npm install
```

```bash
npm run watch
```

Open `index.html` in a browser. Edit styles in `static/scss/`, never in `static/css/`. Writing prompts are in `static/js/prompts.js`.

## Publish with GitHub Pages

1. Push this folder to a GitHub repository called `daily-notes`.
2. In the repository, open **Settings > Pages**.
3. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
4. After a minute or so the site is at `https://<your-username>.github.io/daily-notes/`.
