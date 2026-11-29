# Future Implementations

> Planned post-publish features to revisit once LoopTube is published on the Chrome Web Store and `STORE_ITEM_ID` is populated in [`scripts/site.mjs`](scripts/site.mjs).

---

## 1. Shareable Video Loop Links (Single Video + Post-Install Handoff)

### Goal
Allow users to copy a shareable link for the current video (via an icon-only **Copy** button with a tooltip in the popup header beside the `Active` / status badge, and optionally per-row in `.pp-recent-actions`) that carries the YouTube video ID and exact loop settings (`mode`, `startTime`, `endTime`, `infinite`, `repeatCount`, `speed`, `autoStart`).

### Why We Deferred Until After Publishing
- **Chrome Web Store strips query parameters**: Links to `chromewebstore.google.com/detail/<id>?...` do not pass query parameters into `chrome.runtime.onInstalled`.
- **No Store Item ID yet**: `STORE_ITEM_ID` in [`scripts/site.mjs`](scripts/site.mjs) is currently empty (`''`), so neither a live store URL nor a fixed `chrome-extension://<id>` for `externally_connectable` is finalized yet.

### Recommended Architecture (Once Published)
1. **Landing-page share route (`https://looptube.bhaggat.in/share#<encoded>`)**:
   - Encode the shared payload in the URL `#hash` (client-side only; keeps shared video IDs/settings out of server logs and preserves privacy).
   - Compact payload fields: `{ v, title, mode, startTime, endTime, infinite, repeatCount, speed, autoStart }`.
2. **Manifest configuration ([`public/manifest.json`](public/manifest.json))**:
   - Add `"externally_connectable": { "matches": ["https://looptube.bhaggat.in/*"] }` so the landing page can detect whether LoopTube is installed and transfer the shared loop payload via `chrome.runtime.sendMessage(STORE_ITEM_ID, ...)`.
3. **Recipient flows on `looptube.bhaggat.in/share`**:
   - **Already installed**: Detect the extension via `externally_connectable`, preview the video + loop settings, and offer **"Save & Open in YouTube"**.
   - **Not installed yet**: Save the decoded payload in `looptube.bhaggat.in`'s `localStorage`, show the shared loop preview, and open the Chrome Web Store in a **new tab** (`target="_blank"`) so the landing tab remains open. Poll/listen on `visibilitychange` for the extension; once installed, transfer the payload into `chrome.storage.local` (or pending-import state) and prompt the user in the popup / YouTube tab to confirm saving.
4. **Popup UI ([`src/popup/PopupPanel.tsx`](src/popup/PopupPanel.tsx))**:
   - Add an icon-only **Copy** button with tooltip beside the status pill in `.pp-header` when a YouTube video is active/open (`status?.videoId && !status?.isShorts`), showing brief `"Copied"` feedback.
   - Optionally add a **Share** icon button in `.pp-recent-actions` (next to Pin & Delete) to share any saved/pinned loop without opening the video first.
   - Prompt before overwriting if the recipient already has saved settings for that `videoId`.

### Optional Companion: YouTube Direct Deep-Link Fallback
- Support links formatted as `https://www.youtube.com/watch?v=<id>&t=<start>s#looptube=<encoded>` (or query param):
  - Existing LoopTube users opening YouTube see an in-player prompt/toast via [`src/content/index.tsx`](src/content/index.tsx) offering **"Apply & Save shared loop?"**.
  - Non-users still land directly at the right timestamp (`&t=`) on YouTube.

---

## 2. Sharing a Whole List of Saved Videos (Export / Import)

### Goal
Let users share multiple saved loops at once (either their **Pinned** loops or their entire **Saved Loops** collection) without hitting URL length limits in chat apps.

### Recommended Approaches
1. **Small list share URL (`https://looptube.bhaggat.in/share#list=<encoded>`)**:
   - Suitable for sharing Pinned loops (up to 2) or small curated sets (≤ 10 videos).
   - On import, show a checklist preview allowing the recipient to select which videos to save and skip/confirm duplicates.
2. **Full-library JSON Export / Import (Settings view)**:
   - Add **Export Saved Loops** (download `.looptube.json` or copy compact share bundle) and **Import Saved Loops** inside the Settings panel of [`src/popup/PopupPanel.tsx`](src/popup/PopupPanel.tsx).
   - Works offline, requires zero additional manifest permissions, handles arbitrarily large saved lists without URL truncation, and validates imported entries with the same sanitization helpers in [`src/content/storage.ts`](src/content/storage.ts).
