# Choir Companion

A portable, offline rehearsal aid for choir conductors. Use it to play starting pitches (single notes, selected parts, or the full chord), give a configurable count-in, and find any pitch on an 88-key reference piano. There is no account, no server and no advertising, and songs stay on your own device.

**Version 0.3.2 — NOT YET RUN IN A BROWSER OR ON A DEVICE. JavaScript syntax has been checked with Node.js, but this is not a runtime test.** The code was written without being run. See "Project records" below for the current status.

---

## Project records (read this first if you are continuing the work)
All project records live in **`index.html`**, inside `<script type="text/markdown" id="project-memory">`. You can also read them in the app under ☰ → About. They contain:
- **RESUME POINT**: the file list, how the files depend on each other, and what is missing.
- **STATUS**: milestones, known bugs and limitations, open questions, next actions.
- **DECISIONS**: numbered architecture and product decisions (D-001 …).
- **CHANGELOG**
- **TEST PLAN**: what has been tested, on which device, and the result.

These records stand in for the separate STATUS / DECISIONS / CHANGELOG / TEST_PLAN / PRODUCT_BLUEPRINT files the brief asked for (decision D-021). Update them with every change. Suggested: keep the original blueprint as `docs/choir_companion_blueprint_v0_2.html`.

## Files
| File | Purpose |
|---|---|
| `index.html` | Page layout and project records |
| `styles.css` | All styling |
| `js/core.js` | Pitch maths, count-in event model, song model and validation |
| `js/share.js` | Copy/paste share format and backup format |
| `js/store.js` | On-device storage (IndexedDB), settings defaults, starter songs |
| `js/audio.js` | Sound synthesis and audio-clock count-in scheduling |
| `js/ui-*.js` | Screens: core shell, library, editor, count-in, piano, data, pages |
| `js/tests.js` | Built-in self-tests |
| `js/main.js` | Starts the app and registers the offline cache |
| `sw.js` | Offline cache (service worker) |
| `manifest.webmanifest`, `icon.svg` | Home Screen install details and icon |

There is no build step: these files *are* the app.

---

## 1. Run it on your Mac
Double-clicking `index.html` will **not** work properly, because browsers restrict storage for local files. Use a tiny local web server instead:
1. Open **Terminal** (Applications → Utilities).
2. Type `cd ` (with a space after it), drag the `choir-companion` folder onto the Terminal window, then press Return.
3. Type `python3 -m http.server 8000` and press Return. (If macOS offers to install developer tools, accept.)
4. In Safari, open **http://localhost:8000**
5. To stop the server, click Terminal and press **Control‑C**.

The offline cache is deliberately turned off on `localhost`, so your edits always show. Add `?sw` to the address to test it.

## 2. Run the self-tests
Open **http://localhost:8000/?test**, or in the app go to ☰ → Self-tests. Tap **Copy results** to share them.
If the page stays on "Loading…", see Troubleshooting.

## 3. Put the project on GitHub (GitHub Desktop)
1. Install **GitHub Desktop** (desktop.github.com) and sign in.
2. **File → Add Local Repository…**, choose the `choir-companion` folder. When it says this is not a repository, click **create a repository**, then **Create Repository**.
3. Bottom-left: type a summary (e.g. "Version 0.3.2"), then click **Commit to main**.
4. Click **Publish repository**. Free GitHub Pages needs a **public** repository, so untick "Keep this code private" unless you have a paid plan.

## 4. Publish with GitHub Pages
1. On github.com open your repository → **Settings → Pages**.
2. Under "Build and deployment", choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. After 1–2 minutes the app is at `https://YOUR-USERNAME.github.io/choir-companion/`.
GitHub Pages uses HTTPS, which offline mode requires. Cloudflare Pages also works: point it at the same repository with no build command.

## 5. Install on an iPhone
1. Open the address in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open the app once from the new icon **while online**, so it can save itself for offline use.
4. Test it: turn on airplane mode, fully close the app (swipe it away), and reopen it. Your songs and sound should still work.

## 6. Releasing an update (checklist)
1. Make your changes.
2. Increase `APP_VERSION` in `js/core.js` (e.g. `0.3.2`).
3. Change `CACHE` in `sw.js` to match (e.g. `choir-companion-v0.3.2`). **If you skip this, phones keep the old version.**
4. If you added a file, add it to `ASSETS` in `sw.js` **and** add a `<script>` tag for it in `index.html`.
5. Update the project records in `index.html` (status, changelog, test results).
6. Run the self-tests locally.
7. In GitHub Desktop: **Commit to main**, then **Push origin**.
8. On the iPhone: open the app, close it fully, then open it again. The new version appears on the **second** launch.

## 7. Protecting data
- **Users' songs** exist only on their own device. Export a backup regularly: ☰ → Backup & restore → Export → **Save to Files** (iCloud Drive is a good place).
- **Deleting the Home Screen app deletes its songs.** Back up first.
- Sharing (⇪) is for sending songs to people. Backup files are for recovery.
- **The code**: GitHub holds the master copy and GitHub Desktop keeps a copy on your Mac. For an extra archive, use Code → Download ZIP on github.com from time to time.

## Troubleshooting
- **Stuck on "Loading…"**: a file is missing, misnamed or damaged. Names are case-sensitive on GitHub Pages (`js/ui-core.js`, not `JS/UI-Core.js`). To see the error, turn on Safari → Settings → Advanced → "Show features for web developers", then Develop → Show JavaScript Console. The message names the file and line.
- **"SyntaxError"**: code was damaged while copying from a chat. Re-copy that file using the code block's copy button.
- **Works online but not offline**: every file listed in `ASSETS` in `sw.js` must exist. The offline cache only runs over HTTPS (or on localhost with `?sw`).
- **No sound**: check the volume and the ring/silent switch, and tap the yellow "Sound was paused" bar if it appears.
- **Phone shows the old version**: `CACHE` was not changed, or the app needs one more full close and reopen.

## Known platform limitations (iPhone)
- Sound stops when the app is in the background or the phone is locked. A running count-in is cancelled.
- The silent switch may mute the app on iOS versions without `navigator.audioSession`.
- iOS may clear website storage for apps that are not installed on the Home Screen. Install the app and keep backups.
- Only an SVG icon exists so far. There is no apple-touch-icon link or PNG icon yet; add a 180×180 PNG and appropriate 192×192 / 512×512 manifest PNGs before treating iOS Home Screen and Android install icons as complete.

## Roadmap
See STATUS in the project records. In short: device testing → hardening (M7) → full warm-ups (M8) → optional native packaging, MusicXML/MIDI import (M9). Move to Vite + TypeScript + Vitest when the code passes about 2,500 lines (D-001).