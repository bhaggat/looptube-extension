# LoopTube – YouTube Loop & Section Repeat

A clean, lightweight Chrome extension (Manifest V3) for looping full YouTube videos or custom A–B sections with exact repeat counts, playback speed presets, visual timeline markers, and local per-video memory.

- **Website**: https://looptube.bhaggat.in
- **Privacy Policy**: https://looptube.bhaggat.in/privacy-policy/
- **Support**: https://looptube.bhaggat.in/support/

## Features

- **In-player loop button & overlay**: Integrates directly into YouTube's player control bar (follows autohide) with a live `ON` or `2/5` status pill.
- **Visual A–B section markers**: Drag `A` and `B` handles directly on YouTube's progress bar, nudge start/end by `0.5s`, jump to `A`, or capture live playback timestamps with **Set A here** / **Set B here**.
- **Infinite or exact repeat count**: Loop infinitely (`∞`) or set `1–999` repeats with a live counter in both the player and extension badge.
- **Playback speed presets**: Adjust playback speed from `0.25×` to `2.0×` with slider and one-tap presets (`0.25×`, `0.5×`, `0.75×`, `1×`, `1.25×`, `1.5×`, `2×`).
- **Per-video memory & auto-start**: Click **Save** on any video to store its loop settings locally (`chrome.storage.local`) and automatically start looping the next time you open that video.
- **Toolbar popup**: View active video status, pin up to 2 favorite videos, manage saved loops, and open Settings for shortcuts or clearing history.
- **Ad & playlist safe**: Suspends loop boundary checks during YouTube ads and restores playback rate on SPA/playlist transitions.

## Keyboard Shortcuts

| Windows / Linux | macOS | Action |
|---|---|---|
| `Alt + L` | `⌥ L` | Toggle loop ON / OFF |
| `Alt + Shift + L` | `⌥ ⇧ L` | Open / close in-player loop panel |
| `Alt + [` | `⌥ [` | Set A (loop start) to current time |
| `Alt + ]` | `⌥ ]` | Set B (loop end) to current time |
| `Alt + ←` / `Alt + →` | `⌥ ←` / `⌥ →` | Decrease / increase repeat count |
| `Esc` | `Esc` | Close in-player loop panel |

## Development

```bash
npm ci
npm test          # Vitest unit & component tests
npm run typecheck # TypeScript check
npm run build     # Build extension into dist/
npm run test:e2e  # Playwright extension E2E suite
npm run assets    # Generate Chrome Web Store screenshots & promo tiles from dist/
npm run site      # Build landing site into site-dist/
npm run zip       # Validate dist/ and package release/looptube-v<version>.zip
```

Load `dist/` as an unpacked extension at `chrome://extensions` with **Developer mode** enabled.
