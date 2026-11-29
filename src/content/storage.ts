import {
  DEFAULT_LOOP_CONFIG,
  DEFAULT_LOOP_SETTINGS,
  MAX_PINNED_LOOPS,
  MAX_SAVED_LOOPS,
  PINNED_LOOPS_KEY,
  RECENT_LOOPS_KEY,
  SETTINGS_KEY,
  STORAGE_KEY_PREFIX,
} from '../shared/constants';
import { formatTime } from '../shared/time';
import type { LoopConfig, LoopSettings, RecentLoopEntry, SavedLoop, VideoLoopData } from '../shared/types';

function sanitizeConfig(raw: Partial<LoopConfig> | undefined): LoopConfig {
  const mode = raw?.mode === 'section' ? 'section' : 'full';
  const startTime =
    typeof raw?.startTime === 'number' && Number.isFinite(raw.startTime) && raw.startTime >= 0
      ? raw.startTime
      : 0;
  const endTime =
    typeof raw?.endTime === 'number' && Number.isFinite(raw.endTime) && raw.endTime > startTime
      ? raw.endTime
      : null;
  const infinite = typeof raw?.infinite === 'boolean' ? raw.infinite : DEFAULT_LOOP_CONFIG.infinite;
  const repeatCount =
    typeof raw?.repeatCount === 'number' && Number.isFinite(raw.repeatCount) && raw.repeatCount >= 1
      ? Math.floor(raw.repeatCount)
      : DEFAULT_LOOP_CONFIG.repeatCount;
  const speed =
    typeof raw?.speed === 'number' && Number.isFinite(raw.speed) && raw.speed >= 0.25 && raw.speed <= 2
      ? Math.round(raw.speed * 100) / 100
      : 1;
  const active = Boolean(raw?.active);
  const autoStart = typeof raw?.autoStart === 'boolean' ? raw.autoStart : Boolean(DEFAULT_LOOP_CONFIG.autoStart);
  return { active, mode, startTime, endTime, infinite, repeatCount, speed, autoStart };
}

function sanitizeSavedLoops(raw: unknown): SavedLoop[] {
  if (!Array.isArray(raw)) return [];
  const valid: SavedLoop[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SavedLoop>;
    if (typeof obj.id !== 'string' || typeof obj.label !== 'string') continue;
    const cfg = sanitizeConfig(obj);
    valid.push({
      id: obj.id,
      label: obj.label,
      mode: cfg.mode,
      startTime: cfg.startTime,
      endTime: cfg.endTime,
      infinite: cfg.infinite,
      repeatCount: cfg.repeatCount,
      speed: cfg.speed,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
    });
  }
  return valid.slice(0, MAX_SAVED_LOOPS);
}

function parseVideoLoopData(videoId: string, rawObj: unknown): VideoLoopData {
  const parsed = (rawObj && typeof rawObj === 'object' ? rawObj : {}) as Partial<VideoLoopData>;
  return {
    videoId,
    title: typeof parsed.title === 'string' ? parsed.title : undefined,
    savedLoops: sanitizeSavedLoops(parsed.savedLoops),
    lastConfig: sanitizeConfig(parsed.lastConfig),
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
  };
}

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /quota/i.test(err);
  }
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return true;
  }
  if (e.code === 22 || e.code === 1014) {
    return true;
  }
  return typeof e.message === 'string' && /quota/i.test(e.message);
}

/**
 * Remove any legacy LoopTube keys from youtube.com's window.localStorage.
 * Chrome automatically clears chrome.storage.local on extension uninstall,
 * whereas window.localStorage on youtube.com would otherwise persist.
 */
export function clearLegacyLocalStorage(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith(STORAGE_KEY_PREFIX) ||
          k === RECENT_LOOPS_KEY ||
          k === PINNED_LOOPS_KEY ||
          k === SETTINGS_KEY)
      ) {
        keys.push(k);
      }
    }
    for (const k of keys) window.localStorage.removeItem(k);
  } catch {
    // Ignore storage access errors
  }
}

let storageWriteQueue: Promise<void> = Promise.resolve();
let clearEpoch = 0;

function enqueueStorageWrite(task: () => Promise<void>): Promise<void> {
  const next = storageWriteQueue.then(task, task);
  storageWriteQueue = next.catch(() => {});
  return next;
}

export function loadVideoLoopData(videoId: string): VideoLoopData {
  const fallback: VideoLoopData = {
    videoId,
    savedLoops: [],
    lastConfig: { ...DEFAULT_LOOP_CONFIG },
    updatedAt: Date.now(),
  };

  if (hasChromeStorage()) return fallback;

  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${videoId}`);
    if (!raw) return fallback;
    return parseVideoLoopData(videoId, JSON.parse(raw));
  } catch {
    return fallback;
  }
}

export async function loadVideoLoopDataEntryAsync(
  videoId: string,
): Promise<{ data: VideoLoopData; exists: boolean }> {
  const fallback: VideoLoopData = {
    videoId,
    savedLoops: [],
    lastConfig: { ...DEFAULT_LOOP_CONFIG },
    updatedAt: Date.now(),
  };
  if (!hasChromeStorage()) {
    try {
      const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${videoId}`);
      if (!raw) return { data: fallback, exists: false };
      return { data: parseVideoLoopData(videoId, JSON.parse(raw)), exists: true };
    } catch {
      return { data: fallback, exists: false };
    }
  }
  try {
    const key = `${STORAGE_KEY_PREFIX}${videoId}`;
    const res = await chrome.storage.local.get(key);
    const remoteRaw = res?.[key];
    if (!remoteRaw) return { data: fallback, exists: false };
    return { data: parseVideoLoopData(videoId, remoteRaw), exists: true };
  } catch {
    return { data: fallback, exists: false };
  }
}

export async function loadVideoLoopDataAsync(videoId: string): Promise<VideoLoopData> {
  const { data } = await loadVideoLoopDataEntryAsync(videoId);
  return data;
}

export async function saveVideoLoopData(
  data: VideoLoopData,
  onQuotaExceeded?: () => void,
): Promise<boolean> {
  const myEpoch = clearEpoch;
  try {
    const key = `${STORAGE_KEY_PREFIX}${data.videoId}`;
    const clean: VideoLoopData = {
      videoId: data.videoId,
      title: data.title,
      savedLoops: data.savedLoops.slice(0, MAX_SAVED_LOOPS),
      lastConfig: sanitizeConfig(data.lastConfig),
      updatedAt: Date.now(),
    };
    if (hasChromeStorage()) {
      if (myEpoch !== clearEpoch) return false;
      await chrome.storage.local.set({ [key]: clean });
    } else {
      window.localStorage.setItem(key, JSON.stringify(clean));
    }
    if (myEpoch === clearEpoch && (clean.lastConfig.active || clean.savedLoops.length > 0)) {
      recordRecentLoop(clean.videoId, clean.title || 'YouTube Video', clean.lastConfig);
    }
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) {
      onQuotaExceeded?.();
    }
    return false;
  }
}

export function formatLoopSummary(config: LoopConfig): string {
  const range =
    config.mode === 'section'
      ? `${formatTime(config.startTime, true)}–${config.endTime !== null ? formatTime(config.endTime, true) : 'End'}`
      : 'Full video';
  const count = config.infinite ? '∞' : `${config.repeatCount}×`;
  const speed = config.speed !== 1 ? ` · ${config.speed}×` : '';
  return `${range} · ${count}${speed}`;
}

function parseRecentLoops(raw: unknown): RecentLoopEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is RecentLoopEntry =>
      Boolean(item && typeof item.videoId === 'string' && typeof item.summary === 'string'),
  );
}

export function recordRecentLoop(videoId: string, title: string, config: LoopConfig): void {
  try {
    const entry: RecentLoopEntry = {
      videoId,
      title: title || 'YouTube Video',
      summary: formatLoopSummary(config),
      updatedAt: Date.now(),
    };

    if (hasChromeStorage()) {
      const myEpoch = clearEpoch;
      void enqueueStorageWrite(async () => {
        if (myEpoch !== clearEpoch) return;
        const res = await chrome.storage.local.get(RECENT_LOOPS_KEY);
        if (myEpoch !== clearEpoch) return;
        const existing = parseRecentLoops(res?.[RECENT_LOOPS_KEY]).filter((r) => r.videoId !== videoId);
        const next = [entry, ...existing];
        await chrome.storage.local.set({ [RECENT_LOOPS_KEY]: next });
      });
      return;
    }

    const existing = getRecentLoops().filter((r) => r.videoId !== videoId);
    const next = [entry, ...existing];
    window.localStorage.setItem(RECENT_LOOPS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function getRecentLoops(): RecentLoopEntry[] {
  if (hasChromeStorage()) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_LOOPS_KEY);
    if (!raw) return [];
    return parseRecentLoops(JSON.parse(raw));
  } catch {
    return [];
  }
}

function parsePinnedLoops(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= MAX_PINNED_LOOPS) break;
    }
  }
  return out;
}

export async function loadPinnedLoopsAsync(): Promise<string[]> {
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(PINNED_LOOPS_KEY);
      return parsePinnedLoops(res?.[PINNED_LOOPS_KEY]);
    } catch {
      return [];
    }
  }
  try {
    const raw = window.localStorage.getItem(PINNED_LOOPS_KEY);
    return raw ? parsePinnedLoops(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export async function togglePinSavedVideoLoop(
  videoId: string,
): Promise<{ pinnedIds: string[]; limitReached: boolean }> {
  try {
    if (hasChromeStorage()) {
      let result: { pinnedIds: string[]; limitReached: boolean } = {
        pinnedIds: [],
        limitReached: false,
      };
      await enqueueStorageWrite(async () => {
        const res = await chrome.storage.local.get(PINNED_LOOPS_KEY);
        const existing = parsePinnedLoops(res?.[PINNED_LOOPS_KEY]);
        if (existing.includes(videoId)) {
          const next = existing.filter((id) => id !== videoId);
          await chrome.storage.local.set({ [PINNED_LOOPS_KEY]: next });
          result = { pinnedIds: next, limitReached: false };
          return;
        }
        if (existing.length >= MAX_PINNED_LOOPS) {
          result = { pinnedIds: existing, limitReached: true };
          return;
        }
        const next = [...existing, videoId];
        await chrome.storage.local.set({ [PINNED_LOOPS_KEY]: next });
        result = { pinnedIds: next, limitReached: false };
      });
      return result;
    }

    const existing = await loadPinnedLoopsAsync();
    if (existing.includes(videoId)) {
      const next = existing.filter((id) => id !== videoId);
      window.localStorage.setItem(PINNED_LOOPS_KEY, JSON.stringify(next));
      return { pinnedIds: next, limitReached: false };
    }
    if (existing.length >= MAX_PINNED_LOOPS) {
      return { pinnedIds: existing, limitReached: true };
    }
    const next = [...existing, videoId];
    window.localStorage.setItem(PINNED_LOOPS_KEY, JSON.stringify(next));
    return { pinnedIds: next, limitReached: false };
  } catch {
    return { pinnedIds: [], limitReached: false };
  }
}

export async function deleteSavedVideoLoop(videoId: string): Promise<void> {
  const key = `${STORAGE_KEY_PREFIX}${videoId}`;
  try {
    if (hasChromeStorage()) {
      await enqueueStorageWrite(async () => {
        const res = await chrome.storage.local.get(RECENT_LOOPS_KEY);
        const existing = parseRecentLoops(res?.[RECENT_LOOPS_KEY]);
        const next = existing.filter((r) => r.videoId !== videoId);
        await chrome.storage.local.set({ [RECENT_LOOPS_KEY]: next });

        const pinnedRes = await chrome.storage.local.get(PINNED_LOOPS_KEY);
        const existingPinned = parsePinnedLoops(pinnedRes?.[PINNED_LOOPS_KEY]);
        if (existingPinned.includes(videoId)) {
          await chrome.storage.local.set({
            [PINNED_LOOPS_KEY]: existingPinned.filter((id) => id !== videoId),
          });
        }

        if (typeof chrome.storage.local.remove === 'function') {
          await chrome.storage.local.remove(key);
        }
      });
      return;
    }

    window.localStorage.removeItem(key);
    const existing = getRecentLoops().filter((r) => r.videoId !== videoId);
    window.localStorage.setItem(RECENT_LOOPS_KEY, JSON.stringify(existing));
    const existingPinned = await loadPinnedLoopsAsync();
    if (existingPinned.includes(videoId)) {
      window.localStorage.setItem(
        PINNED_LOOPS_KEY,
        JSON.stringify(existingPinned.filter((id) => id !== videoId)),
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAllLoopData(): void {
  clearEpoch += 1;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(STORAGE_KEY_PREFIX)) keys.push(k);
    }
    for (const k of keys) window.localStorage.removeItem(k);
    window.localStorage.removeItem(RECENT_LOOPS_KEY);
    window.localStorage.removeItem(PINNED_LOOPS_KEY);
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      void enqueueStorageWrite(async () => {
        if (typeof chrome.storage.local.get === 'function') {
          const all = await chrome.storage.local.get(null);
          if (!all) return;
          const chromeKeys = Object.keys(all).filter(
            (k) => k === RECENT_LOOPS_KEY || k === PINNED_LOOPS_KEY || k.startsWith(STORAGE_KEY_PREFIX),
          );
          if (chromeKeys.length > 0) {
            await chrome.storage.local.remove(chromeKeys);
          }
        } else {
          await chrome.storage.local.remove(RECENT_LOOPS_KEY);
          await chrome.storage.local.remove(PINNED_LOOPS_KEY);
        }
      });
    }
  } catch {
    // Ignore
  }
}

export function isConfigCustomized(config: LoopConfig): boolean {
  const defaultAutoStart = Boolean(DEFAULT_LOOP_CONFIG.autoStart);
  const autoStart = typeof config.autoStart === 'boolean' ? config.autoStart : defaultAutoStart;
  return (
    config.mode === 'section' ||
    !config.infinite ||
    config.startTime > 0 ||
    config.endTime !== null ||
    config.speed !== 1 ||
    autoStart !== defaultAutoStart
  );
}

export function sanitizeSettings(raw: unknown): LoopSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<LoopSettings>;
  return {
    autoStartConfigured:
      typeof obj.autoStartConfigured === 'boolean'
        ? obj.autoStartConfigured
        : DEFAULT_LOOP_SETTINGS.autoStartConfigured,
  };
}

export function loadSettings(): LoopSettings {
  if (hasChromeStorage()) return { ...DEFAULT_LOOP_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_LOOP_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOOP_SETTINGS };
  }
}

export async function loadSettingsAsync(): Promise<LoopSettings> {
  if (!hasChromeStorage()) return loadSettings();
  try {
    const res = await chrome.storage.local.get(SETTINGS_KEY);
    const remoteRaw = res?.[SETTINGS_KEY];
    if (!remoteRaw) return { ...DEFAULT_LOOP_SETTINGS };
    return sanitizeSettings(remoteRaw);
  } catch {
    return { ...DEFAULT_LOOP_SETTINGS };
  }
}

export function saveSettings(settings: LoopSettings): void {
  const clean = sanitizeSettings(settings);
  if (hasChromeStorage()) {
    chrome.storage.local.set({ [SETTINGS_KEY]: clean }).catch(() => {});
    return;
  }
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors
  }
}
