# Chrome Web Store Listing — LoopTube

> Last Updated: 2026-11-29

## Store Listing

**Extension Name**
LoopTube – YouTube Loop & Section Repeat

**Short Description** (124 / 132 characters)
Loop & repeat YouTube videos or any A-B section. Set repeat count, custom start/end time & per-video memory. Free & private.

**Detailed Description** (plain text — ready to paste into Chrome Developer Dashboard)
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

**Category**
Productivity (Workflow & Planning)

**Single Purpose**
Loop YouTube videos and custom A-B sections with repeat counts, playback speed control, and local per-video saved settings.

**Primary Language**
English (United States)

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG | ✅ Ready | `public/icons/icon-128.png` |
| Screenshot 1 | 1280×800 PNG | ✅ Ready | `store-assets/screenshots/01-in-player-overlay.png` |
| Screenshot 2 | 1280×800 PNG | ✅ Ready | `store-assets/screenshots/02-ab-timeline-markers.png` |
| Screenshot 3 | 1280×800 PNG | ✅ Ready | `store-assets/screenshots/03-repeat-counter-and-speed.png` |
| Screenshot 4 | 1280×800 PNG | ✅ Ready | `store-assets/screenshots/04-saved-loops-memory.png` |
| Screenshot 5 | 1280×800 PNG | ✅ Ready | `store-assets/screenshots/05-toolbar-badge-popup.png` |
| Small Promo Tile | 440×280 PNG | ✅ Ready | `store-assets/promo-small-440x280.png` |
| Marquee Promo Tile | 1400×560 PNG | ✅ Ready | `store-assets/promo-marquee-1400x560.png` |

### Screenshot Notes
All 5 screenshots are captured directly from the compiled extension running in Chromium via `npm run assets` (`scripts/store-assets.mjs`):
1. **01-in-player-overlay.png** — In-player Loop button (`ON` pill) + floating configuration panel (`Active · ∞`, `Full video`, `Playback Speed`, `Stop Loop`, `Save`, `Reset`).
2. **02-ab-timeline-markers.png** — Visual A–B section markers rendered on YouTube's progress bar (`0:12`–`0:38`), dual-handle slider, `0.5s` nudge buttons, `Set A here` / `Set B here`, and `Jump to A`.
3. **03-repeat-counter-and-speed.png** — Exact repeat count (`N Times` = `5`), live `2/5` badge in player & toolbar, `0.75×` playback speed preset, `Saved` confirmation, and shortcut HUD toast.
4. **04-saved-loops-memory.png** — Toolbar popup showing active loop card, `Pinned (2/2)` favorites, `Saved Loops` list with currently-playing indicator and hover Pin/Delete actions, and sticky `Stop` / `Configure` controls.
5. **05-toolbar-badge-popup.png** — Toolbar popup Settings view displaying OS-aware keyboard shortcuts and `Clear all history` alongside an active shortcut HUD toast on the player.

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | `permissions` | Stores per-video loop settings, saved loops, pinned favorite video IDs, and the recent loops summary locally on the user's browser so configurations persist across sessions and display in the toolbar popup. |
| `activeTab` | `permissions` | Reads the active YouTube tab's loop status and sends user-triggered toggle or overlay commands only when the user clicks the LoopTube toolbar icon. |
| `https://www.youtube.com/*` | `host_permissions` | Injects the in-player loop button, A-B progress bar markers, HUD notifications, and floating configuration overlay on YouTube video watch and live pages. |

---

## Privacy & Data Use

### Data Collection
**Does the extension collect user data?** No

- No personally identifiable information, health, financial, authentication, communications, location, web history, or user activity data is collected or transmitted off-device.
- All loop preferences and saved entries remain in `chrome.storage.local` on the user's browser and are cleared automatically on uninstall or via **Settings → Clear all history**.
- When the toolbar popup displays saved video rows, thumbnail images are loaded directly by the browser from YouTube (`https://i.ytimg.com/vi/<videoId>/mqdefault.jpg`).

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy & Support Links

- **Privacy Policy URL**: `https://looptube.bhaggat.in/privacy-policy/`
- **Support URL**: `https://looptube.bhaggat.in/support/`
- **Homepage URL**: `https://looptube.bhaggat.in`
- **Source Repository**: `https://github.com/bhaggat/looptube-extension`

---

## Distribution & Developer Info

- **Visibility**: Public
- **Regions**: All regions
- **Publisher Name**: Dhruv Bhagat
- **Contact Email**: `dhruvbhagat98@gmail.com`

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-11-29 | Initial release: in-player loop overlay, visual A–B timeline markers, 1–999 repeat counter, 0.25×–2.0× speed presets, per-video saved loops & auto-start, pinned favorites (up to 2), keyboard shortcuts, toolbar badge, and ad/playlist handling. | Draft |
