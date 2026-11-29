import { chromium, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const DIST = resolve(import.meta.dirname, '../dist');
const TEST_VIDEO_B64 = readFileSync(resolve(import.meta.dirname, 'test-video.webm')).toString('base64');

export async function launch(userDataDir: string): Promise<BrowserContext> {
  return chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: !process.env.HEADED,
    args: [
      `--disable-extensions-except=${DIST}`,
      `--load-extension=${DIST}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
}

export async function serviceWorker(ctx: BrowserContext): Promise<Worker> {
  return ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
}

export class Ext {
  constructor(
    public ctx: BrowserContext,
    public sw: Worker,
    public id: string,
    public helper: Page,
  ) {}

  url(path: string) {
    return `chrome-extension://${this.id}/${path}`;
  }

  async badge(tabId?: number): Promise<{ text: string; title: string }> {
    return this.helper.evaluate(async (tid) => {
      const query = tid !== undefined ? { tabId: tid } : {};
      const [text, title] = await Promise.all([
        chrome.action.getBadgeText(query),
        chrome.action.getTitle(query),
      ]);
      return { text, title };
    }, tabId);
  }
}

export const MOCK_YOUTUBE_HTML = `<!doctype html>
<html>
<head>
  <title>Test Guitar Solo - YouTube</title>
  <style>
    body { margin: 0; background: #0f0f0f; color: #fff; font-family: Roboto, sans-serif; }
    #movie_player { position: relative; width: 800px; height: 450px; background: #000; margin: 20px; }
    .ytp-chrome-bottom { position: absolute; bottom: 0; left: 0; right: 0; height: 48px; background: rgba(0,0,0,0.6); transition: opacity 0.2s; }
    #movie_player.ytp-autohide .ytp-chrome-bottom { opacity: 0; pointer-events: none; }
    .ytp-progress-bar { position: relative; width: 100%; height: 6px; background: rgba(255,255,255,0.2); }
    .ytp-left-controls { display: flex; align-items: center; height: 40px; padding: 0 12px; gap: 8px; }
    .ytp-button { background: transparent; border: none; color: #fff; cursor: pointer; height: 36px; }
  </style>
</head>
<body>
  <h1 class="ytd-watch-metadata"><yt-formatted-string>Test Guitar Solo</yt-formatted-string></h1>
  <div id="movie_player">
    <video class="html5-main-video" src="data:video/webm;base64,${TEST_VIDEO_B64}" preload="auto" muted></video>
    <div class="ytp-chrome-bottom">
      <div class="ytp-progress-bar"></div>
      <div class="ytp-left-controls">
        <button class="ytp-play-button ytp-button">Play</button>
      </div>
    </div>
  </div>
  <script>
    window.__setMockTime = async (t) => {
      const v = document.querySelector('video.html5-main-video');
      await new Promise((resolve) => {
        v.addEventListener('seeked', resolve, { once: true });
        v.currentTime = t;
      });
      v.dispatchEvent(new Event('timeupdate'));
    };
    window.__getMockTime = () => document.querySelector('video.html5-main-video').currentTime;
    window.__getMockRate = () => document.querySelector('video.html5-main-video').playbackRate;
  </script>
</body>
</html>`;

export const test = base.extend<{ profileDir: string; ext: Ext }>({
  // eslint-disable-next-line no-empty-pattern
  profileDir: async ({}, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'looptube-e2e-'));
    await use(dir);
    rmSync(dir, { recursive: true, force: true });
  },
  ext: async ({ profileDir }, use) => {
    const ctx = await launch(profileDir);
    const sw = await serviceWorker(ctx);
    const id = new URL(sw.url()).host;
    const helper = await ctx.newPage();
    await helper.goto(`chrome-extension://${id}/popup.html`);
    await use(new Ext(ctx, sw, id, helper));
    await ctx.close();
  },
});

export { expect } from '@playwright/test';
