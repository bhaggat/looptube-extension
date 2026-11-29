import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllLoopData,
  clearLegacyLocalStorage,
  deleteSavedVideoLoop,
  formatLoopSummary,
  getRecentLoops,
  isConfigCustomized,
  isQuotaExceededError,
  loadPinnedLoopsAsync,
  loadSettingsAsync,
  loadVideoLoopData,
  loadVideoLoopDataAsync,
  recordRecentLoop,
  saveSettings,
  saveVideoLoopData,
  togglePinSavedVideoLoop,
} from '../src/content/storage';
import { DEFAULT_LOOP_CONFIG, PINNED_LOOPS_KEY, RECENT_LOOPS_KEY, SETTINGS_KEY } from '../src/shared/constants';

describe('storage helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns default data when videoId has no saved state', () => {
    const data = loadVideoLoopData('abc123');
    expect(data.videoId).toBe('abc123');
    expect(data.savedLoops).toEqual([]);
    expect(data.lastConfig).toEqual(DEFAULT_LOOP_CONFIG);
  });

  it('saves and restores per-video loop data & recent loops via chrome.storage.local without writing to window.localStorage', async () => {
    saveVideoLoopData({
      videoId: 'vid1',
      title: 'Test Song',
      savedLoops: [
        {
          id: '1',
          label: '0:30–1:00 · 3×',
          mode: 'section',
          startTime: 30,
          endTime: 60,
          infinite: false,
          repeatCount: 3,
          speed: 1,
          createdAt: 1000,
        },
      ],
      lastConfig: {
        active: true,
        mode: 'section',
        startTime: 30,
        endTime: 60,
        infinite: false,
        repeatCount: 3,
        speed: 0.75,
        autoStart: false,
      },
      updatedAt: 1000,
    });

    await new Promise((r) => setTimeout(r, 0));

    expect(window.localStorage.getItem('yt_loop_vid1')).toBeNull();
    expect(window.localStorage.getItem(RECENT_LOOPS_KEY)).toBeNull();

    const loaded = await loadVideoLoopDataAsync('vid1');
    expect(loaded.savedLoops).toHaveLength(1);
    expect(loaded.lastConfig.startTime).toBe(30);
    expect(loaded.lastConfig.speed).toBe(0.75);
    expect(loaded.lastConfig.autoStart).toBe(false);

    const recentRes = await chrome.storage.local.get(RECENT_LOOPS_KEY);
    const recent = recentRes[RECENT_LOOPS_KEY] as Array<{ videoId: string }>;
    expect(recent).toHaveLength(1);
    expect(recent[0].videoId).toBe('vid1');
  });

  it('handles corrupted JSON gracefully', () => {
    window.localStorage.setItem('yt_loop_broken', '{bad json');
    const data = loadVideoLoopData('broken');
    expect(data.lastConfig).toEqual(DEFAULT_LOOP_CONFIG);
  });

  it('formats summaries and detects customization', () => {
    expect(DEFAULT_LOOP_CONFIG.autoStart).toBe(true);
    expect(isConfigCustomized(DEFAULT_LOOP_CONFIG)).toBe(false);
    expect(
      isConfigCustomized({ ...DEFAULT_LOOP_CONFIG, mode: 'section', startTime: 10, endTime: 20 }),
    ).toBe(true);
    expect(
      isConfigCustomized({ ...DEFAULT_LOOP_CONFIG, autoStart: false }),
    ).toBe(true);
    expect(
      formatLoopSummary({
        active: true,
        mode: 'section',
        startTime: 15,
        endTime: 75,
        infinite: false,
        repeatCount: 4,
        speed: 1.25,
      }),
    ).toBe('0:15–1:15 · 4× · 1.25×');
  });

  it('allows at most 1 saved loop per video', async () => {
    saveVideoLoopData({
      videoId: 'vid-cap',
      savedLoops: [
        {
          id: '1',
          label: 'First',
          mode: 'section',
          startTime: 10,
          endTime: 20,
          infinite: false,
          repeatCount: 2,
          speed: 1,
          createdAt: 1000,
        },
        {
          id: '2',
          label: 'Second',
          mode: 'section',
          startTime: 30,
          endTime: 40,
          infinite: true,
          repeatCount: 3,
          speed: 1.5,
          createdAt: 2000,
        },
      ],
      lastConfig: DEFAULT_LOOP_CONFIG,
      updatedAt: 2000,
    });

    const loaded = await loadVideoLoopDataAsync('vid-cap');
    expect(loaded.savedLoops).toHaveLength(1);
    expect(loaded.savedLoops[0].id).toBe('1');
  });

  it('clears all saved loop data in localStorage fallback when chrome.storage is unavailable', () => {
    const originalChrome = (globalThis as { chrome?: unknown }).chrome;
    delete (globalThis as { chrome?: unknown }).chrome;
    try {
      saveVideoLoopData({
        videoId: 'v1',
        savedLoops: [],
        lastConfig: { ...DEFAULT_LOOP_CONFIG, active: true },
        updatedAt: 1,
      });
      expect(window.localStorage.getItem('yt_loop_v1')).not.toBeNull();
      clearAllLoopData();
      expect(window.localStorage.getItem('yt_loop_v1')).toBeNull();
      expect(getRecentLoops()).toEqual([]);
    } finally {
      (globalThis as { chrome?: unknown }).chrome = originalChrome;
    }
  });

  describe('chrome.storage.local exclusivity (uninstall-safe storage)', () => {
    const originalChrome = (globalThis as { chrome?: unknown }).chrome;

    afterEach(() => {
      if (originalChrome === undefined) {
        delete (globalThis as { chrome?: unknown }).chrome;
      } else {
        (globalThis as { chrome?: unknown }).chrome = originalChrome;
      }
    });

    it('clearLegacyLocalStorage removes only LoopTube keys', () => {
      window.localStorage.setItem('yt_loop_abc', '{"foo":1}');
      window.localStorage.setItem(RECENT_LOOPS_KEY, '[]');
      window.localStorage.setItem(SETTINGS_KEY, '{"autoStartConfigured":false}');
      window.localStorage.setItem('yt-player-volume', '80');

      clearLegacyLocalStorage();

      expect(window.localStorage.getItem('yt_loop_abc')).toBeNull();
      expect(window.localStorage.getItem(RECENT_LOOPS_KEY)).toBeNull();
      expect(window.localStorage.getItem(SETTINGS_KEY)).toBeNull();
      expect(window.localStorage.getItem('yt-player-volume')).toBe('80');
    });

    it('stores loop data, recent loops, and settings in chrome.storage.local without writing to window.localStorage', async () => {
      const store: Record<string, unknown> = {};
      (globalThis as { chrome?: unknown }).chrome = {
        storage: {
          local: {
            get: async (keys: string | string[] | null) => {
              if (keys === null) return { ...store };
              const list = Array.isArray(keys) ? keys : [keys];
              const out: Record<string, unknown> = {};
              for (const k of list) {
                if (k in store) out[k] = store[k];
              }
              return out;
            },
            set: async (items: Record<string, unknown>) => {
              Object.assign(store, items);
            },
            remove: async (keys: string | string[]) => {
              const list = Array.isArray(keys) ? keys : [keys];
              for (const k of list) delete store[k];
            },
          },
        },
      };

      saveVideoLoopData({
        videoId: 'vid-ext',
        title: 'Extension Video',
        savedLoops: [],
        lastConfig: { ...DEFAULT_LOOP_CONFIG, active: true, mode: 'section', startTime: 5, endTime: 15 },
        updatedAt: 100,
      });
      saveSettings({ autoStartConfigured: false });

      // Wait for async recordRecentLoop microtask
      await new Promise((r) => setTimeout(r, 0));

      expect(window.localStorage.getItem('yt_loop_vid-ext')).toBeNull();
      expect(window.localStorage.getItem(RECENT_LOOPS_KEY)).toBeNull();
      expect(window.localStorage.getItem(SETTINGS_KEY)).toBeNull();

      const loaded = await loadVideoLoopDataAsync('vid-ext');
      expect(loaded.lastConfig.startTime).toBe(5);
      expect(loaded.lastConfig.endTime).toBe(15);

      const settings = await loadSettingsAsync();
      expect(settings.autoStartConfigured).toBe(false);
      expect(Array.isArray(store[RECENT_LOOPS_KEY])).toBe(true);
    });
  });

  it('keeps all recent loops without capping at 5', async () => {
    await chrome.storage.local.remove(RECENT_LOOPS_KEY);

    for (let i = 1; i <= 7; i++) {
      recordRecentLoop(`vid-${i}`, `Video ${i}`, DEFAULT_LOOP_CONFIG);
      await new Promise((r) => setTimeout(r, 0));
    }

    const recentRes = await chrome.storage.local.get(RECENT_LOOPS_KEY);
    const recent = recentRes[RECENT_LOOPS_KEY] as Array<{ videoId: string }>;
    expect(recent).toHaveLength(7);
    expect(recent[0].videoId).toBe('vid-7');
    expect(recent[6].videoId).toBe('vid-1');
  });

  it('detects quota exceeded errors and notifies caller when saveVideoLoopData fails', async () => {
    expect(isQuotaExceededError(new DOMException('Quota exceeded', 'QuotaExceededError'))).toBe(true);
    expect(isQuotaExceededError(new Error('QUOTA_BYTES quota exceeded'))).toBe(true);
    expect(isQuotaExceededError(new Error('Network error'))).toBe(false);

    const origSet = chrome.storage.local.set;
    chrome.storage.local.set = vi.fn().mockRejectedValueOnce(new Error('QUOTA_BYTES quota exceeded'));
    const onQuotaExceeded = vi.fn();

    const saved = await saveVideoLoopData(
      {
        videoId: 'vid-full',
        savedLoops: [],
        lastConfig: DEFAULT_LOOP_CONFIG,
        updatedAt: 1000,
      },
      onQuotaExceeded,
    );

    expect(saved).toBe(false);
    expect(onQuotaExceeded).toHaveBeenCalledTimes(1);
    chrome.storage.local.set = origSet;
  });

  it('serializes concurrent recordRecentLoop calls without dropping entries', async () => {
    await chrome.storage.local.remove(RECENT_LOOPS_KEY);

    recordRecentLoop('conc-1', 'Video 1', DEFAULT_LOOP_CONFIG);
    recordRecentLoop('conc-2', 'Video 2', DEFAULT_LOOP_CONFIG);
    recordRecentLoop('conc-3', 'Video 3', DEFAULT_LOOP_CONFIG);
    await new Promise((r) => setTimeout(r, 10));

    const recentRes = await chrome.storage.local.get(RECENT_LOOPS_KEY);
    const recent = recentRes[RECENT_LOOPS_KEY] as Array<{ videoId: string }>;
    expect(recent.map((r) => r.videoId)).toEqual(['conc-3', 'conc-2', 'conc-1']);
  });

  it('deletes a single saved video loop from both recent list and per-video storage', async () => {
    await chrome.storage.local.remove(RECENT_LOOPS_KEY);

    await saveVideoLoopData({
      videoId: 'del-1',
      title: 'Delete Me',
      savedLoops: [],
      lastConfig: { ...DEFAULT_LOOP_CONFIG, active: true },
      updatedAt: 1000,
    });
    await saveVideoLoopData({
      videoId: 'keep-1',
      title: 'Keep Me',
      savedLoops: [],
      lastConfig: { ...DEFAULT_LOOP_CONFIG, active: true },
      updatedAt: 2000,
    });
    await new Promise((r) => setTimeout(r, 10));

    await deleteSavedVideoLoop('del-1');

    const recentRes = await chrome.storage.local.get(RECENT_LOOPS_KEY);
    const recent = recentRes[RECENT_LOOPS_KEY] as Array<{ videoId: string }>;
    expect(recent.map((r) => r.videoId)).toEqual(['keep-1']);

    const deletedVideo = await chrome.storage.local.get('yt_loop_del-1');
    expect(deletedVideo['yt_loop_del-1']).toBeUndefined();

    const keptVideo = await chrome.storage.local.get('yt_loop_keep-1');
    expect(keptVideo['yt_loop_keep-1']).toBeDefined();
  });

  it('pins up to 2 saved video loops, enforces limit, unpins, and cleans up on delete', async () => {
    await chrome.storage.local.remove(PINNED_LOOPS_KEY);
    await chrome.storage.local.remove(RECENT_LOOPS_KEY);

    expect(await togglePinSavedVideoLoop('v1')).toEqual({ pinnedIds: ['v1'], limitReached: false });
    expect(await togglePinSavedVideoLoop('v2')).toEqual({ pinnedIds: ['v1', 'v2'], limitReached: false });
    expect(await togglePinSavedVideoLoop('v3')).toEqual({ pinnedIds: ['v1', 'v2'], limitReached: true });
    expect(await loadPinnedLoopsAsync()).toEqual(['v1', 'v2']);

    // Unpinning v1 frees a slot
    expect(await togglePinSavedVideoLoop('v1')).toEqual({ pinnedIds: ['v2'], limitReached: false });
    expect(await togglePinSavedVideoLoop('v3')).toEqual({ pinnedIds: ['v2', 'v3'], limitReached: false });

    // Deleting a pinned video removes it from pinned list as well
    await deleteSavedVideoLoop('v2');
    expect(await loadPinnedLoopsAsync()).toEqual(['v3']);
  });
});
