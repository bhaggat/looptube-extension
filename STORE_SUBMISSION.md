# LoopTube — Chrome Web Store Submission Guide

Follow this checklist for first-time publishing. Subsequent releases are automated via `npm run deploy` or pushing a `v*.*.*` git tag.

See [`CHROMEWEBSTORE.md`](CHROMEWEBSTORE.md) for the complete, copy-pasteable store listing copy, permissions justifications, privacy disclosures, and pre-publish checklist.

## 1. Build, Test & Package
```bash
npm ci
npm run icons
npm run build
npm run assets
npm run release
```
This builds `dist/`, regenerates `store-assets/` from the live extension in Chromium, runs unit + E2E tests, and packs `release/looptube-v1.0.0.zip`.

## 2. First Upload
1. Open [Chrome Web Store Developer Console](https://chrome.google.com/webstore/devconsole/adbed94e-07c7-40cf-a800-ededc8b898b1).
2. Click **+ New item** and upload `release/looptube-v1.0.0.zip`.
3. Copy the 32-character **Item ID** into:
   - `.env` (`CHROME_EXTENSION_ID=...`)
   - `scripts/site.mjs` (`STORE_ITEM_ID = '...'`)
   - GitHub Repo Secrets (`CHROME_EXTENSION_ID`, `CWS_PUBLISHER_ID`, `CWS_CLIENT_EMAIL`, `CWS_PRIVATE_KEY`).

## 3. Store Listing Fields
- **Title**: `LoopTube – YouTube Loop & Section Repeat`
- **Summary**: `Loop & repeat YouTube videos or any A-B section. Set repeat count, custom start/end time & per-video memory. Free & private.`
- **Category**: `Productivity` → `Workflow & Planning`
- **Language**: `English (United States)`
- **Homepage URL**: `https://looptube.bhaggat.in`
- **Privacy Policy URL**: `https://looptube.bhaggat.in/privacy-policy/`
- **Support URL**: `https://looptube.bhaggat.in/support/`
- **Screenshots**: Upload all 5 PNGs from `store-assets/screenshots/` (`1280×800`)
- **Small Promo Tile**: `store-assets/promo-small-440x280.png` (`440×280`)
- **Marquee Promo Tile**: `store-assets/promo-marquee-1400x560.png` (`1400×560`)

## 4. Privacy Practices
- **Single purpose**: Loop YouTube videos and custom A-B sections with repeat counts, playback speed control, and local per-video saved settings.
- **Permission justifications**:
  - `storage`: Persist per-video loop settings, saved loops, pinned favorites, and the recent loops list locally for playback restore and the toolbar popup.
  - `activeTab`: Read active YouTube tab loop status and send user-triggered toggle/overlay commands when the user clicks the toolbar icon.
  - `https://www.youtube.com/*`: Inject the in-player loop button, A-B progress bar markers, HUD notifications, and configuration overlay on YouTube watch and live pages.
- **Data usage**: No user data is collected or transmitted to developer or third-party servers. All loop data stays locally in `chrome.storage.local` (toolbar popup loads saved video thumbnails directly from YouTube `i.ytimg.com`).
