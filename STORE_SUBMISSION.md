# LoopTube — Chrome Web Store Submission Guide

Step-by-step instructions for first-time publishing to the Chrome Web Store, configuring GitHub Pages & automated releases, and shipping future updates.

> Keep [`CHROMEWEBSTORE.md`](CHROMEWEBSTORE.md) updated alongside every release—it serves as the versioned source of truth for store copy, permissions justifications, and version history.

---

## Step 1 — Pre-Flight Verification & Build

1. **Confirm your local environment**:
   ```bash
   npm ci
   npx playwright install chromium   # Required once if Playwright Chromium is not installed
   ```

2. **Verify icons, extension bundle, store screenshots, and landing site**:
   ```bash
   npm run typecheck   # TypeScript verification
   npm run icons       # Regenerates public/icons/icon-{16,32,48,128}.png & icon.svg
   npm run assets      # Builds dist/ and captures all 5 screenshots + 2 promo tiles in store-assets/
   npm run site        # Builds site-dist/ from site/, icons, and screenshots
   npm run release     # Runs unit tests (Vitest), Playwright E2E tests, and packs release/looptube-v1.0.0.zip
   ```
   Expected outputs:
   - Extension bundle: `dist/`
   - Store graphics: `store-assets/screenshots/01..05*.png` (`1280×800`), `store-assets/promo-small-440x280.png` (`440×280`), `store-assets/promo-marquee-1400x560.png` (`1400×560`)
   - Uploadable package: `release/looptube-v1.0.0.zip` (validated by `scripts/zip.mjs` for Manifest V3, matching version, character limits, no remote scripts, no `eval`)

3. **Manual smoke test in Chrome (recommended)**:
   - Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist/`.
   - Open a standard YouTube video (`https://www.youtube.com/watch?v=...`), test the in-player loop button, A–B timeline markers, repeat count, playback speed, `Save`, `Auto-start`, and the toolbar popup (including `Pinned`, `Saved Loops`, and `Settings`).

4. **Ensure the live website, Privacy Policy, and Support URLs resolve**:
   - In the GitHub repo (`https://github.com/bhaggat/looptube-extension`), go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions** (NOT *Deploy from a branch*, which renders `README.md` with Jekyll instead of `site-dist/`). `.github/workflows/pages.yml` builds `site-dist/` and serves `site/CNAME` at `https://looptube.bhaggat.in`.
   - Verify these URLs return `200 OK` before submitting (the CWS review team checks the Privacy Policy URL):
     - `https://looptube.bhaggat.in`
     - `https://looptube.bhaggat.in/privacy-policy/`
     - `https://looptube.bhaggat.in/support/`

---

## Step 2 — First Upload in Chrome Developer Dashboard

1. Open the [Chrome Web Store Developer Console](https://chrome.google.com/webstore/devconsole/adbed94e-07c7-40cf-a800-ededc8b898b1).
2. Click **+ New item**.
3. Upload `release/looptube-v1.0.0.zip`.
4. Copy the 32-character **Item ID** shown in the URL / item header right away (you will need it in Step 6 for `scripts/site.mjs`, `.env`, and GitHub Secrets).

---

## Step 3 — Fill Out the Store Listing Tab

Enter the following exact values (matching `public/manifest.json` and `CHROMEWEBSTORE.md`):

- **Title** (`40 / 75` chars):
  `LoopTube – YouTube Loop & Section Repeat`
- **Summary** (`124 / 132` chars):
  `Loop & repeat YouTube videos or any A-B section. Set repeat count, custom start/end time & per-video memory. Free & private.`
- **Description** (plain text — paste directly):
  ```text
  LoopTube adds clean, accurate video and A-B section looping directly inside the YouTube player, with repeat counts, playback speed presets, and per-video saved loops.

  KEY FEATURES
  • In-Player Loop Button — Sits natively in YouTube’s player controls and auto-hides with the control bar. Shows a live status pill (ON or 2/5) when a loop is active.
  • Visual A-B Section Looping — Switch between Full video and Custom range, drag A and B handles directly on YouTube’s progress bar, nudge timestamps by 0.5s, jump to A, or capture live timestamps with "Set A here" and "Set B here".
  • Infinite or Exact Repeat Counts — Loop endlessly or set an exact repeat count from 1 to 999 times with a live counter in both the player and toolbar badge.
  • Playback Speed Presets — Adjust speed from 0.25x to 2.0x with slider control and one-tap presets (0.25x, 0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x) for music practice, choreography, and study.
  • Per-Video Memory & Auto-Start — Click Save on any video to remember its loop configuration and automatically start looping the next time you open that video.
  • Toolbar Popup & Pinned Favorites — View active loop status, pin up to 2 favorite videos to the top, reopen saved videos in one click, or clear saved history from Settings.
  • Keyboard Shortcuts — Toggle loops (Alt+L / Option+L), open or close the loop panel (Alt+Shift+L), set A/B markers (Alt+[ and Alt+]), and step repeat counts (Alt+Left / Alt+Right).
  • Ad & Playlist Safe — Automatically pauses loop checks during YouTube ads and restores playback speed cleanly when advancing to the next video in a playlist. Note: YouTube Shorts already loop natively, so LoopTube focuses on standard watch and live videos.

  HOW TO USE
  1. Open any standard YouTube video (/watch or /live/).
  2. Click the Loop icon in the player control bar (or press Alt+Shift+L).
  3. Choose Infinite or N Times, Full video or Custom A-B range, and your preferred speed.
  4. Click Start Loop and optionally click Save to remember the loop for that video.

  PRIVACY
  LoopTube does not collect, track, or transmit any personal data. All loop configurations, saved loops, and pinned favorites are stored locally in your browser and are automatically removed if you uninstall the extension.

  SUPPORT
  Questions, feedback, or bug reports? Visit https://looptube.bhaggat.in/support/, open an issue at https://github.com/bhaggat/looptube-extension/issues, or email dhruvbhagat98@gmail.com.

  Version 1.0.0 — Initial public release with in-player A-B timeline markers, live repeat counter, 0.25x–2x speed presets, per-video auto-start memory, pinned favorites, Settings shortcuts guide, and toolbar status badge.
  ```
- **Category**: `Productivity` → `Workflow & Planning`
- **Language**: `English (United States)`
- **Graphic Assets**:
  - **Store Icon** (`128×128`): `public/icons/icon-128.png`
  - **Screenshots** (`1280×800`, upload in order):
    1. `store-assets/screenshots/01-in-player-overlay.png`
    2. `store-assets/screenshots/02-ab-timeline-markers.png`
    3. `store-assets/screenshots/03-repeat-counter-and-speed.png`
    4. `store-assets/screenshots/04-saved-loops-memory.png`
    5. `store-assets/screenshots/05-toolbar-badge-popup.png`
  - **Small Promo Tile** (`440×280`): `store-assets/promo-small-440x280.png`
  - **Marquee Promo Tile** (`1400×560`): `store-assets/promo-marquee-1400x560.png`
- **Additional Fields**:
  - **Homepage / Official URL**: `https://looptube.bhaggat.in`
  - **Support URL**: `https://looptube.bhaggat.in/support/`
  - **Mature content**: Unchecked / No

---

## Step 4 — Fill Out the Privacy Practices Tab

- **Single purpose description**:
  `Loop YouTube videos and custom A-B sections with repeat counts, playback speed control, and local per-video saved settings.`
- **Permission justifications**:
  - `https://www.youtube.com/*` (**Host permission**):
    `Injects the in-player loop button, A-B progress bar markers, shortcut HUD notifications, and floating configuration overlay on YouTube video watch and live pages.`
  - `storage`:
    `Stores per-video loop settings, saved loops, pinned favorite video IDs, and the recent loops summary locally in the user's browser (chrome.storage.local) so configurations persist across sessions and display in the toolbar popup.`
  - `activeTab`:
    `Reads the active YouTube tab's loop status and sends user-triggered toggle or overlay commands only when the user clicks the LoopTube toolbar icon.`
- **Remote Code**:
  Select **No, I am not using remote code** (all JavaScript and CSS are bundled locally in `dist/`).
- **Data Usage**:
  - **Does this item collect user data?**: **No** (do not check any collected data types; LoopTube uses no analytics, tracking, accounts, or backend servers; saved video thumbnails in the popup load directly in the browser from YouTube `i.ytimg.com`).
  - **Certifications**: Check all 3 compliance boxes (not sold to third parties, not used for unrelated purposes, not used for creditworthiness/lending).
- **Privacy Policy URL**:
  `https://looptube.bhaggat.in/privacy-policy/`

---

## Step 5 — Distribution & Submit for Review

1. Open the **Account** tab (if not already verified) and confirm **Contact email** (`dhruvbhagat98@gmail.com`) is verified.
2. Open **Pricing & Distribution**:
   - **Pricing**: `Free`
   - **Visibility**: `Public`
   - **Regions**: `All regions`
3. Click **Save draft**, verify zero warnings across all tabs, then click **Submit for review** (`Publish automatically once approved` or manual deferred publishing).

---

## Step 6 — Post-Upload Wiring & Future Releases

Once the 32-character **Item ID** is generated in the Chrome Developer Console:

1. **Activate the Store button on the landing site**:
   - Set `export const STORE_ITEM_ID = '<YOUR_32_CHAR_ITEM_ID>';` in [`scripts/site.mjs`](scripts/site.mjs).
   - Commit and push to `main` — `.github/workflows/pages.yml` automatically rebuilds and updates `https://looptube.bhaggat.in` with the live **Add to Chrome — it’s free** button.

2. **Configure local `.env` for CLI deploys (`scripts/deploy.js`)**:
   - Copy/fill `.env` (never commit `.env` — it is gitignored):
     ```env
     CHROME_EXTENSION_ID=<YOUR_32_CHAR_ITEM_ID>
     CHROME_PUBLISHER_ID=adbed94e-07c7-40cf-a800-ededc8b898b1
     CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL=cws-publisher@chrome-store-504212.iam.gserviceaccount.com
     CHROME_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
     CHROME_PUBLISH_TYPE=DEFAULT_PUBLISH
     ```

3. **Configure GitHub Repository Secrets for tag-based CI deploys (`.github/workflows/deploy.yml`)**:
   In GitHub **Settings → Secrets and variables → Actions**, add:
   - `CHROME_EXTENSION_ID` → `<YOUR_32_CHAR_ITEM_ID>`
   - `CWS_PUBLISHER_ID` → `adbed94e-07c7-40cf-a800-ededc8b898b1` *(maps to `CHROME_PUBLISHER_ID`)*
   - `CWS_CLIENT_EMAIL` → `cws-publisher@chrome-store-504212.iam.gserviceaccount.com` *(maps to `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL`)*
   - `CWS_PRIVATE_KEY` → `"-----BEGIN PRIVATE KEY-----..."` *(maps to `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY`)*

4. **Shipping subsequent updates (`v1.0.1+`)**:
   - **Option A — Local deploy script (auto-bumps version)**:
     - Update `CHROMEWEBSTORE.md` (and `npm run assets` if UI changed).
     - Run `npm run deploy:patch` (or `deploy:minor` / `deploy:major`; add `-- --dry-run` to test zipping without uploading, or use `npm run upload` to upload a draft without submitting for review).
     - Commit the bumped `package.json`, `package-lock.json`, `public/manifest.json`, and `CHROMEWEBSTORE.md` to `main`.
   - **Option B — Git tag CI deploy**:
     - Bump `version` in `package.json`, `package-lock.json`, and `public/manifest.json` first (since `.github/workflows/deploy.yml` runs `node scripts/deploy.js` without a bump argument and CWS rejects duplicate versions).
     - Commit to `main`, then push a tag:
       ```bash
       git tag v1.0.1
       git push origin main v1.0.1
       ```
