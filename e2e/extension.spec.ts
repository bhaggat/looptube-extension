import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, MOCK_YOUTUBE_HTML, test } from './fixtures';

const TEST_VIDEO = readFileSync(resolve(import.meta.dirname, 'test-video.webm'));

test.describe('LoopTube Chrome Extension E2E', () => {
  test('injects player button, configures A-B loop, persists in localStorage, updates badge & popup', async ({ ext }) => {
    await ext.ctx.route('https://www.youtube.com/test-video.webm', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'video/webm',
        body: TEST_VIDEO,
      }),
    );
    await ext.ctx.route('https://www.youtube.com/watch*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: MOCK_YOUTUBE_HTML,
      }),
    );

    const ytPage = await ext.ctx.newPage();
    await ytPage.goto('https://www.youtube.com/watch?v=testVid123');

    // 1. In-player button is injected inside .ytp-left-controls
    const playerBtn = ytPage.getByTestId('looptube-player-btn');
    await expect(playerBtn).toBeVisible();

    // Verify visibility follows YouTube's .ytp-autohide class
    await ytPage.evaluate(() => document.getElementById('movie_player')?.classList.add('ytp-autohide'));
    await expect(ytPage.locator('.ytp-chrome-bottom')).toHaveCSS('opacity', '0');
    await ytPage.evaluate(() => document.getElementById('movie_player')?.classList.remove('ytp-autohide'));
    await expect(ytPage.locator('.ytp-chrome-bottom')).toHaveCSS('opacity', '1');

    // 2. Click player button to open overlay
    await playerBtn.click();
    const overlay = ytPage.getByTestId('looptube-overlay');
    await expect(overlay).toBeVisible();

    // 3. Configure N times = 2, Custom A-B range, and save loop
    await overlay.getByRole('button', { name: 'N Times' }).click();
    const repeatInput = overlay.getByRole('spinbutton', { name: 'Repeat count' });
    await repeatInput.fill('2');

    await overlay.getByRole('button', { name: 'Custom range' }).click();
    await expect(ytPage.getByTestId('looptube-timeline-markers')).toBeVisible();

    const startInput = overlay.getByLabel('Start time');
    await startInput.fill('0:10');
    await startInput.press('Enter');

    const endInput = overlay.getByLabel('End time');
    await endInput.fill('0:30');
    await endInput.press('Enter');

    await overlay.getByRole('button', { name: '0.75×' }).click();
    await overlay.getByRole('button', { name: /Save loop/i }).click();

    // 4. Start loop and verify playbackRate, badge, and looping behavior
    await ytPage.getByTestId('looptube-toggle-btn').click();
    await expect(playerBtn).toHaveClass(/lt-btn-active/);
    await expect(playerBtn).toContainText('1/2');

    const rate = await ytPage.evaluate(() => (window as unknown as { __getMockRate: () => number }).__getMockRate());
    expect(rate).toBe(0.75);

    // Check extension badge on the YouTube tab
    const ytTabId = await ext.helper.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      return tabs[0]?.id;
    });
    expect(ytTabId).toBeDefined();
    await expect.poll(async () => (await ext.badge(ytTabId)).text).toBe('1/2');

    // Trigger end of pass 1 -> rewinds to 10s, repeat becomes 2/2
    await ytPage.evaluate(() => (window as unknown as { __setMockTime: (t: number) => Promise<void> }).__setMockTime(30));
    await expect(playerBtn).toContainText('2/2');
    const timeAfterFirstPass = await ytPage.evaluate(() =>
      (window as unknown as { __getMockTime: () => number }).__getMockTime(),
    );
    expect(timeAfterFirstPass).toBeGreaterThanOrEqual(9.5);
    expect(timeAfterFirstPass).toBeLessThanOrEqual(12);

    // 5. Verify localStorage persistence on reload
    await ytPage.reload();
    await expect(ytPage.getByTestId('looptube-player-btn')).toBeVisible();
    await ytPage.getByTestId('looptube-player-btn').click();
    await expect(ytPage.getByTestId('looptube-overlay').getByRole('button', { name: 'Custom range' })).toHaveClass(
      /is-selected/,
    );

    // 6. Verify keyboard shortcut Alt+L toggles loop ON
    await ytPage.getByTestId('looptube-overlay').getByLabel('Close LoopTube panel').click();
    await ytPage.keyboard.press('Alt+l');
    await expect(ytPage.getByTestId('looptube-player-btn')).toHaveClass(/lt-btn-active/);

    // 7. Verify toolbar popup renders cleanly, scrolls only inside Saved Loops, shows count + playing highlight + pin section + hover delete
    const popupPage = await ext.ctx.newPage();
    await popupPage.setViewportSize({ width: 380, height: 600 });
    await popupPage.addInitScript((targetTabId) => {
      const origQuery = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = (async (queryInfo: chrome.tabs.QueryInfo) => {
        if (queryInfo?.active && queryInfo?.currentWindow) {
          return [{ id: targetTabId } as chrome.tabs.Tab];
        }
        return origQuery(queryInfo);
      }) as typeof chrome.tabs.query;
    }, ytTabId);
    await popupPage.goto(ext.url('popup.html'));
    await expect(popupPage.getByTestId('looptube-popup')).toBeVisible();
    await expect(popupPage.getByText('Saved Loops', { exact: true })).toBeVisible();
    await expect(popupPage.getByTestId('looptube-saved-count')).toHaveText('1');
    await expect(popupPage.getByTestId('looptube-pinned-section')).toHaveCount(0);
    await expect(popupPage.getByText('Test Guitar Solo').first()).toBeVisible();

    // Currently playing video in the list gets highlight + play icon
    const currentListRow = popupPage
      .getByTestId('looptube-saved-list')
      .locator('.pp-recent-item', { hasText: 'Test Guitar Solo' })
      .first();
    await expect(currentListRow).toHaveClass(/is-current/);
    await expect(currentListRow.getByTestId('looptube-playing-indicator-testVid123')).toBeVisible();

    // Seed many saved loops to verify scroll stays contained inside Saved Loops section
    await ext.helper.evaluate(async () => {
      const existingRes = await chrome.storage.local.get('yt_loop_recent_v1');
      const existing = Array.isArray(existingRes.yt_loop_recent_v1) ? existingRes.yt_loop_recent_v1 : [];
      const extra = Array.from({ length: 12 }, (_, i) => ({
        videoId: `extraVid${i + 1}`,
        title: `Extra Saved Video ${i + 1}`,
        summary: '0:05–0:25 · ∞',
        updatedAt: Date.now() - (i + 1) * 1000,
      }));
      await chrome.storage.local.set({ yt_loop_recent_v1: [...existing, ...extra] });
    });

    const savedList = popupPage.getByTestId('looptube-saved-list');
    await expect(popupPage.getByTestId('looptube-saved-count')).toHaveText('13');
    await expect(popupPage.getByText('Extra Saved Video 12')).toBeAttached();
    const scrollMetrics = await popupPage.evaluate(() => {
      const list = document.querySelector('[data-testid="looptube-saved-list"]') as HTMLElement;
      return {
        docScrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight,
        listScrolls: list.scrollHeight > list.clientHeight,
      };
    });
    expect(scrollMetrics.docScrolls).toBe(false);
    expect(scrollMetrics.listScrolls).toBe(true);

    // Hover saved video item to reveal pin + delete icons, pin up to 2 videos, verify 3rd shows limit notice, then unpin
    const row1 = savedList.locator('.pp-recent-item', { hasText: 'Extra Saved Video 1' }).first();
    const row1Actions = row1.locator('.pp-recent-actions');
    await expect(row1Actions).toHaveCSS('opacity', '0');
    await row1.hover();
    await expect(row1Actions).toHaveCSS('opacity', '1');
    await row1.getByRole('button', { name: 'Pin saved loop for Extra Saved Video 1' }).click();

    const pinnedSection = popupPage.getByTestId('looptube-pinned-section');
    await expect(pinnedSection).toBeVisible();
    await expect(popupPage.getByTestId('looptube-pinned-count')).toHaveText('1/2');
    await expect(popupPage.getByTestId('looptube-saved-count')).toHaveText('12');

    const row2 = savedList.locator('.pp-recent-item', { hasText: 'Extra Saved Video 2' }).first();
    await row2.hover();
    await row2.getByRole('button', { name: 'Pin saved loop for Extra Saved Video 2' }).click();
    await expect(popupPage.getByTestId('looptube-pinned-count')).toHaveText('2/2');
    await expect(popupPage.getByTestId('looptube-saved-count')).toHaveText('11');

    const row3 = savedList.locator('.pp-recent-item', { hasText: 'Extra Saved Video 3' }).first();
    await row3.hover();
    await row3.getByRole('button', { name: 'Pin saved loop for Extra Saved Video 3' }).click();
    await expect(popupPage.getByTestId('looptube-pin-limit-notice')).toBeVisible();

    // Unpin both -> pinned section disappears
    const pinnedRow1 = pinnedSection.locator('.pp-recent-item', { hasText: 'Extra Saved Video 1' }).first();
    await pinnedRow1.hover();
    await pinnedRow1.getByRole('button', { name: 'Unpin saved loop for Extra Saved Video 1' }).click();
    const pinnedRow2 = pinnedSection.locator('.pp-recent-item', { hasText: 'Extra Saved Video 2' }).first();
    await pinnedRow2.hover();
    await pinnedRow2.getByRole('button', { name: 'Unpin saved loop for Extra Saved Video 2' }).click();
    await expect(pinnedSection).toHaveCount(0);

    // Hover saved video item to reveal delete icon, open confirmation dialog, cancel, then confirm delete
    const targetRow = savedList.locator('.pp-recent-item', { hasText: 'Extra Saved Video 1' }).first();
    const deleteBtn = targetRow.getByRole('button', { name: 'Delete saved loop for Extra Saved Video 1' });
    await targetRow.hover();
    await deleteBtn.click();

    const confirmDialog = popupPage.getByTestId('looptube-delete-confirm-dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirmDialog).not.toBeVisible();
    await expect(savedList.getByText('Extra Saved Video 1', { exact: true })).toBeVisible();

    await targetRow.hover();
    await deleteBtn.click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Delete' }).click();
    await expect(confirmDialog).not.toBeVisible();
    await expect(savedList.getByText('Extra Saved Video 1', { exact: true })).toHaveCount(0);
    await expect(popupPage.getByTestId('looptube-saved-count')).toHaveText('12');

    // 8. Simulate playlist SPA navigation (?v=playlistVid2&list=PL123) and verify:
    //    - speed is restored to 1 on the new track
    //    - testVid123's saved config was NOT overwritten
    //    - Alt+Shift+L both opens and closes the overlay
    await ytPage.evaluate(() => {
      window.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState({}, '', '/watch?v=playlistVid2&list=PL123&index=2');
      const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
      if (titleEl) titleEl.textContent = 'Playlist Track 2';
      document.title = 'Playlist Track 2 - YouTube';
      window.dispatchEvent(new Event('yt-navigate-finish'));
    });

    await expect(ytPage.getByTestId('looptube-player-btn')).not.toHaveClass(/lt-btn-active/);
    const rateOnNextTrack = await ytPage.evaluate(() =>
      (window as unknown as { __getMockRate: () => number }).__getMockRate(),
    );
    expect(rateOnNextTrack).toBe(1);

    // Alt+Shift+L opens and closes overlay even when focus is inside overlay
    await ytPage.keyboard.press('Alt+Shift+L');
    await expect(ytPage.getByTestId('looptube-overlay')).toBeVisible();
    await ytPage.keyboard.press('Alt+Shift+L');
    await expect(ytPage.getByTestId('looptube-overlay')).not.toBeVisible();

    // Navigate back to testVid123 in playlist and verify saved loop config remained intact
    await ytPage.evaluate(() => {
      window.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState({}, '', '/watch?v=testVid123&list=PL123&index=1');
      const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
      if (titleEl) titleEl.textContent = 'Test Guitar Solo';
      document.title = 'Test Guitar Solo - YouTube';
      window.dispatchEvent(new Event('yt-navigate-finish'));
    });

    await ytPage.getByTestId('looptube-player-btn').click();
    await expect(ytPage.getByTestId('looptube-overlay').getByRole('button', { name: 'Custom range' })).toHaveClass(
      /is-selected/,
    );
    await expect(ytPage.getByTestId('looptube-overlay').getByLabel('Start time')).toHaveValue('0:10');
  });
});
