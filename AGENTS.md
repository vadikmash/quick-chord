# AGENTS.md

## Cursor Cloud specific instructions

QuickChord is a **static, no-build web app** (vanilla HTML/CSS/JS + Web Audio API). There is no backend, database, sign-in, package manager, bundler, or build step.

### Running the app (dev)
Serve the repo root as static files and open it in a browser:

```bash
python3 -m http.server 8000
# visit http://localhost:8000
```

Opening `index.html` via `file://` also works, but serving over HTTP is preferred. The three scripts (`js/chords.js` → `js/audio.js` → `js/app.js`) load sequentially and communicate via shared globals.

### Lint / test / build
- **No dependencies to install** — there is no `package.json`, lockfile, or `requirements.txt`, so no `npm install`/`pip install` step is needed.
- **No build step** — files are served as-is.
- **No automated tests or linter** are configured in the repo. Verify changes by loading the app in a browser and exercising the timeline/playback.

### Gotchas
- Audio uses the Web Audio API, which browsers only start after a user gesture. Playback (Play button / `Space`) must be triggered by an actual click/keypress; audio will not start on page load.
- Projects are saved to browser `localStorage` only (per-origin). There is no server-side persistence.
