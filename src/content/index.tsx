import '../styles/content.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { DEFAULT_LOOP_CONFIG, MIN_SECTION_GAP_SEC, RECENT_LOOPS_KEY, STORAGE_KEY_PREFIX } from '../shared/constants';
import { clamp, formatTime } from '../shared/time';
import type { LoopConfig, LoopStatus, RuntimeMessage, SavedLoop, VideoLoopData } from '../shared/types';
import { LoopEngine } from './loopEngine';
import { LoopOverlay } from './LoopOverlay';
import { PlayerButton } from './PlayerButton';
import {
  clearAllLoopData,
  clearLegacyLocalStorage,
  formatLoopSummary,
  isConfigCustomized,
  loadVideoLoopData,
  loadVideoLoopDataEntryAsync,
  saveVideoLoopData,
} from './storage';
import { TimelineMarkers } from './TimelineMarkers';

export function extractVideoId(urlStr = window.location.href): string | null {
  try {
    const url = new URL(urlStr);
    if (url.pathname.startsWith('/shorts/')) return null;
    if (url.pathname === '/watch' || url.pathname === '/watch/') {
      const v = url.searchParams.get('v')?.trim();
      return v || null;
    }
    const liveMatch = url.pathname.match(/^\/live\/([^/?#]+)/);
    if (liveMatch?.[1]) return liveMatch[1];
    return null;
  } catch {
    return null;
  }
}

export function isShortsPage(urlStr = window.location.href): boolean {
  try {
    return new URL(urlStr).pathname.startsWith('/shorts/');
  } catch {
    return false;
  }
}

function getPlayerElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#movie_player');
}

function getMainVideo(): HTMLVideoElement | null {
  const root: ParentNode = getPlayerElement() ?? document;
  return root.querySelector<HTMLVideoElement>('video.html5-main-video');
}

function isPlayerShowingAd(): boolean {
  const player = getPlayerElement();
  return Boolean(player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')));
}

function getVideoTitle(): string {
  const el =
    document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ??
    document.querySelector('#title h1');
  const text = el?.textContent?.trim();
  if (text) return text;
  return document.title.replace(/ - YouTube$/, '').trim() || 'YouTube Video';
}

function sendBadgeUpdate(active: boolean, configured: boolean, label: string): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  const msg: RuntimeMessage = { type: 'badgeUpdate', active, configured, label };
  chrome.runtime.sendMessage(msg).catch(() => {});
}

const LoopTubeApp: React.FC = () => {
  const engineRef = useRef<LoopEngine>(new LoopEngine({ isAdPlaying: isPlayerShowingAd }));
  const [videoId, setVideoId] = useState<string | null>(() => extractVideoId());
  const [loadedVideoId, setLoadedVideoId] = useState<string | null>(null);
  const [navSettledTick, setNavSettledTick] = useState(0);
  const [overlayOpen, setOverlayOpen] = useState(false);

  const [controlsContainer, setControlsContainer] = useState<HTMLElement | null>(null);
  const [playerContainer, setPlayerContainer] = useState<HTMLElement | null>(null);
  const [progressBar, setProgressBar] = useState<HTMLElement | null>(null);

  const [config, setConfig] = useState<LoopConfig>({ ...DEFAULT_LOOP_CONFIG });
  const [currentRepeat, setCurrentRepeat] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [savedLoops, setSavedLoops] = useState<SavedLoop[]>([]);
  const savedLoopsRef = useRef<SavedLoop[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hasAutoStartedRef = useRef(false);
  const quotaWarnedRef = useRef(false);
  const hasStoredEntryRef = useRef(false);
  const prevVideoIdRef = useRef<string | null>(null);
  const isNavigatingRef = useRef(false);
  const navFallbackTimerRef = useRef<number | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    // #15 — 3000ms gives screen readers and users sufficient time to read
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const tryAutoStart = useCallback(() => {
    if (isNavigatingRef.current || hasAutoStartedRef.current || isPlayerShowingAd()) return;
    if (savedLoopsRef.current.length === 0) return;
    const engine = engineRef.current;
    const current = engine.getConfig();
    const video = getMainVideo();
    if (video && !video.paused && !video.ended && video.readyState >= 2) {
      hasAutoStartedRef.current = true;
      if (!current.active) {
        engine.start();
      }
    }
  }, []);

  const settleNavigation = useCallback(() => {
    if (navFallbackTimerRef.current !== null) {
      window.clearTimeout(navFallbackTimerRef.current);
      navFallbackTimerRef.current = null;
    }
    if (isNavigatingRef.current) {
      isNavigatingRef.current = false;
      setNavSettledTick((t) => t + 1);
      tryAutoStart();
    }
  }, [tryAutoStart]);

  const syncDomTargets = useCallback(() => {
    const player = getPlayerElement();
    const root: ParentNode = player ?? document;
    const leftControls = root.querySelector<HTMLElement>('.ytp-left-controls');
    const progress = root.querySelector<HTMLElement>('.ytp-progress-bar');
    const video = root.querySelector<HTMLVideoElement>('video.html5-main-video');

    setPlayerContainer((prev) => (prev === player ? prev : player));
    setControlsContainer((prev) => (prev === leftControls ? prev : leftControls));
    setProgressBar((prev) => (prev === progress ? prev : progress));

    if (video) {
      engineRef.current.attach(video);
    }
    engineRef.current.syncProgressBar(progress);
  }, []);

  // Load saved config when videoId changes
  useEffect(() => {
    const engine = engineRef.current;
    const prevId = prevVideoIdRef.current;
    prevVideoIdRef.current = videoId;

    hasAutoStartedRef.current = false;
    hasStoredEntryRef.current = false;
    setOverlayOpen(false);
    loadedVideoIdRef.current = null;
    setLoadedVideoId(null);
    engine.stop();

    if (!videoId) {
      if (navFallbackTimerRef.current !== null) {
        window.clearTimeout(navFallbackTimerRef.current);
        navFallbackTimerRef.current = null;
      }
      isNavigatingRef.current = false;
      savedLoopsRef.current = [];
      setSavedLoops([]);
      engine.setConfig({ ...DEFAULT_LOOP_CONFIG }, { resetCounter: true, skipBoundsClamp: true });
      sendBadgeUpdate(false, false, '');
      return;
    }

    // During SPA / playlist track transitions, YouTube reuses the <video> element and updates
    // DOM title/metadata asynchronously. Guard auto-start & storage until navigation settles.
    if (prevId !== null && prevId !== videoId) {
      isNavigatingRef.current = true;
      if (navFallbackTimerRef.current !== null) {
        window.clearTimeout(navFallbackTimerRef.current);
      }
      navFallbackTimerRef.current = window.setTimeout(() => {
        navFallbackTimerRef.current = null;
        if (isNavigatingRef.current) {
          isNavigatingRef.current = false;
          setNavSettledTick((t) => t + 1);
          tryAutoStart();
        }
      }, 600);
    }

    let cancelled = false;

    const resolveInitialConfig = (data: VideoLoopData): LoopConfig => {
      return { ...data.lastConfig, active: false };
    };

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      clearLegacyLocalStorage();
      savedLoopsRef.current = [];
      setSavedLoops([]);
      engine.setConfig({ ...DEFAULT_LOOP_CONFIG }, { resetCounter: true, skipBoundsClamp: true });

      loadVideoLoopDataEntryAsync(videoId).then(({ data: remote, exists }) => {
        if (cancelled) return;
        hasStoredEntryRef.current = exists;
        savedLoopsRef.current = remote.savedLoops;
        setSavedLoops(remote.savedLoops);
        const remoteConfig = resolveInitialConfig(remote);
        engine.setConfig(remoteConfig, { resetCounter: true, skipBoundsClamp: true });
        loadedVideoIdRef.current = videoId;
        setLoadedVideoId(videoId);
        if (remote.savedLoops.length > 0) {
          tryAutoStart();
        }
      });
    } else {
      const data = loadVideoLoopData(videoId);
      hasStoredEntryRef.current = isConfigCustomized(data.lastConfig) || data.savedLoops.length > 0;
      savedLoopsRef.current = data.savedLoops;
      setSavedLoops(data.savedLoops);
      const initialConfig = resolveInitialConfig(data);
      engine.setConfig(initialConfig, { resetCounter: true, skipBoundsClamp: true });
      loadedVideoIdRef.current = videoId;
      setLoadedVideoId(videoId);
      if (data.savedLoops.length > 0) {
        tryAutoStart();
      }
    }

    return () => {
      cancelled = true;
    };
  }, [videoId, tryAutoStart]);

  // Auto-start loop when video begins playing (only for saved loops)
  useEffect(() => {
    if (!videoId || loadedVideoId !== videoId || savedLoops.length === 0 || hasAutoStartedRef.current) return;
    const video = getMainVideo();
    if (!video) return;

    const onReadyOrPlaying = () => {
      tryAutoStart();
    };

    video.addEventListener('playing', onReadyOrPlaying);
    video.addEventListener('canplay', onReadyOrPlaying);
    return () => {
      video.removeEventListener('playing', onReadyOrPlaying);
      video.removeEventListener('canplay', onReadyOrPlaying);
    };
  }, [videoId, loadedVideoId, savedLoops.length, playerContainer, tryAutoStart]);

  // Re-sync LoopEngine and auto-start when YouTube finishes an ad on #movie_player
  useEffect(() => {
    if (!playerContainer) return;
    let wasAd = isPlayerShowingAd();
    const attrObserver = new MutationObserver(() => {
      const nowAd = isPlayerShowingAd();
      if (nowAd !== wasAd) {
        wasAd = nowAd;
        engineRef.current.syncExternalState();
        if (!nowAd) {
          tryAutoStart();
        }
      }
    });
    attrObserver.observe(playerContainer, { attributes: true, attributeFilter: ['class'] });
    return () => attrObserver.disconnect();
  }, [playerContainer, tryAutoStart]);

  // Subscribe to engine state
  useEffect(() => {
    const engine = engineRef.current;
    return engine.subscribe((snap) => {
      setConfig(snap.config);
      setCurrentRepeat(snap.currentRepeat);
      setCurrentTime(snap.currentTime);
      setDuration(snap.duration);
    });
  }, []);

  // Persist config when user edits or activates loop (never while previous video's state is still settling)
  useEffect(() => {
    if (!videoId || loadedVideoId !== videoId || isNavigatingRef.current) return;
    const configured = isConfigCustomized(config);
    if (!hasStoredEntryRef.current && !configured && !config.active && savedLoops.length === 0) {
      return;
    }
    hasStoredEntryRef.current = true;
    void saveVideoLoopData(
      {
        videoId,
        title: getVideoTitle(),
        savedLoops,
        lastConfig: config,
        updatedAt: Date.now(),
      },
      () => {
        if (!quotaWarnedRef.current) {
          quotaWarnedRef.current = true;
          showToast('Storage limit reached — clear old saved loops in the LoopTube popup to free space.');
        }
      },
    );
  }, [videoId, loadedVideoId, config, savedLoops, navSettledTick, showToast]);

  // Update extension badge (separate from storage writes so repeat ticks don't churn storage)
  useEffect(() => {
    if (!videoId) {
      sendBadgeUpdate(false, false, '');
      return;
    }
    if (loadedVideoId !== videoId) return;
    const configured = isConfigCustomized(config);
    const label = config.active
      ? config.infinite
        ? 'ON'
        : `${currentRepeat}/${config.repeatCount}`
      : configured
      ? '•'
      : '';
    sendBadgeUpdate(config.active, configured, label);
  }, [videoId, loadedVideoId, config, currentRepeat]);

  // Watch YouTube SPA navigation and throttled DOM changes
  useEffect(() => {
    syncDomTargets();

    const onNavigateStart = () => {
      isNavigatingRef.current = true;
    };

    const onNavigate = () => {
      const nextId = extractVideoId();
      setVideoId((prev) => (prev !== nextId ? nextId : prev));
      settleNavigation();
      syncDomTargets();
      setTimeout(syncDomTargets, 150);
    };

    window.addEventListener('yt-navigate-start', onNavigateStart);
    window.addEventListener('yt-navigate-finish', onNavigate);
    window.addEventListener('yt-page-data-updated', onNavigate);
    window.addEventListener('popstate', onNavigate);

    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const nextId = extractVideoId();
        setVideoId((prev) => (prev !== nextId ? nextId : prev));
        syncDomTargets();
      });
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.removeEventListener('yt-navigate-start', onNavigateStart);
      window.removeEventListener('yt-navigate-finish', onNavigate);
      window.removeEventListener('yt-page-data-updated', onNavigate);
      window.removeEventListener('popstate', onNavigate);
      observer.disconnect();
    };
  }, [syncDomTargets, settleNavigation]);

  // Also settle navigation when the reused <video> loads metadata for the new playlist item
  useEffect(() => {
    const video = getMainVideo();
    if (!video) return;
    const onLoadedMetadata = () => {
      if (isNavigatingRef.current && loadedVideoIdRef.current === videoId) {
        settleNavigation();
      }
    };
    video.addEventListener('loadedmetadata', onLoadedMetadata);
    return () => video.removeEventListener('loadedmetadata', onLoadedMetadata);
  }, [videoId, playerContainer, settleNavigation]);

  // Sync if storage is cleared or current video loop is deleted from popup on another tab
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const videoKey = videoId ? `${STORAGE_KEY_PREFIX}${videoId}` : null;
    const onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      const clearedAll = Boolean(changes[RECENT_LOOPS_KEY] && changes[RECENT_LOOPS_KEY].newValue === undefined);
      const deletedCurrent = Boolean(videoKey && changes[videoKey] && changes[videoKey].newValue === undefined);
      if (clearedAll || deletedCurrent) {
        hasStoredEntryRef.current = false;
        quotaWarnedRef.current = false;
        savedLoopsRef.current = [];
        setSavedLoops([]);
        engineRef.current.stop();
        engineRef.current.setConfig({ ...DEFAULT_LOOP_CONFIG }, { resetCounter: true, skipBoundsClamp: true });
      }
    };
    chrome.storage.onChanged.addListener(onStorageChanged);
    return () => chrome.storage.onChanged.removeListener(onStorageChanged);
  }, [videoId]);

  // #2 — Track playerContainer width so the overlay clamps cleanly on narrow players
  useEffect(() => {
    if (!playerContainer) return;
    const updateWidth = () => {
      const rect = playerContainer.getBoundingClientRect();
      if (rect.width > 0) {
        playerContainer.style.setProperty('--lt-player-width', `${Math.round(rect.width)}px`);
      }
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(playerContainer);
    return () => ro.disconnect();
  }, [playerContainer]);

  // Close overlay on outside click (capture phase so YouTube handlers cannot swallow it)
  useEffect(() => {
    if (!overlayOpen) return;
    let pressedOutside = false;
    const isInsideOverlayOrBtn = (target: HTMLElement | null) =>
      Boolean(
        target?.closest('[data-testid="looptube-overlay"]') ||
          target?.closest('[data-testid="looptube-player-btn"]'),
      );
    const onDocPointerDown = (e: PointerEvent) => {
      pressedOutside = !isInsideOverlayOrBtn(e.target as HTMLElement | null);
    };
    const onDocClick = (e: MouseEvent) => {
      if (!pressedOutside) return;
      pressedOutside = false;
      if (isInsideOverlayOrBtn(e.target as HTMLElement | null)) return;
      setOverlayOpen(false);
    };
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('click', onDocClick, true);
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('click', onDocClick, true);
    };
  }, [overlayOpen]);

  // Keyboard shortcuts (capture phase so open overlay stopPropagation doesn't block Alt+Shift+L / Alt+L)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && overlayOpen) {
        e.preventDefault();
        e.stopPropagation();
        setOverlayOpen(false);
        return;
      }

      if (!videoId || !e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const engine = engineRef.current;

      if (e.shiftKey && e.code === 'KeyL') {
        e.preventDefault();
        e.stopPropagation();
        setOverlayOpen((prev) => !prev);
      } else if (!e.shiftKey && e.code === 'KeyL') {
        e.preventDefault();
        e.stopPropagation();
        engine.toggle();
        const next = engine.getConfig();
        showToast(next.active ? `Loop ON (${next.infinite ? '∞' : `${next.repeatCount}×`})` : 'Loop OFF');
      } else if (e.code === 'BracketLeft') {
        e.preventDefault();
        e.stopPropagation();
        const dur = engine.getDuration() || 600;
        const curEnd = engine.getConfig().endTime ?? dur;
        const start = clamp(Math.round(engine.getCurrentTime() * 10) / 10, 0, Math.max(0, curEnd - MIN_SECTION_GAP_SEC));
        engine.setConfig({ mode: 'section', startTime: start });
        showToast(`Loop Start (A): ${formatTime(start, true)}`);
      } else if (e.code === 'BracketRight') {
        e.preventDefault();
        e.stopPropagation();
        const dur = engine.getDuration() || 600;
        const curStart = engine.getConfig().startTime;
        const end = clamp(Math.round(engine.getCurrentTime() * 10) / 10, curStart + MIN_SECTION_GAP_SEC, dur);
        engine.setConfig({ mode: 'section', endTime: end });
        showToast(`Loop End (B): ${formatTime(end, true)}`);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        const cur = engine.getConfig();
        const nextCount = Math.min(999, cur.repeatCount + 1);
        engine.setConfig({ infinite: false, repeatCount: nextCount });
        showToast(`Repeat count: ${nextCount}×`);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        const cur = engine.getConfig();
        const nextCount = Math.max(1, cur.repeatCount - 1);
        engine.setConfig({ infinite: false, repeatCount: nextCount });
        showToast(`Repeat count: ${nextCount}×`);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [videoId, overlayOpen, showToast]);

  const handleSaveLoop = useCallback(async (): Promise<boolean> => {
    if (!videoId) return false;
    const current = engineRef.current.getConfig();
    const isDuplicate = savedLoops.some(
      (item) =>
        item.mode === current.mode &&
        Math.abs(item.startTime - current.startTime) < 0.05 &&
        ((item.endTime === null && current.endTime === null) ||
          (item.endTime !== null && current.endTime !== null && Math.abs(item.endTime - current.endTime) < 0.05)) &&
        item.infinite === current.infinite &&
        item.repeatCount === current.repeatCount &&
        item.speed === current.speed,
    );
    if (isDuplicate) {
      showToast('Loop already saved');
      return false;
    }

    const next: SavedLoop = {
      id: `${Date.now()}`,
      label: formatLoopSummary(current),
      mode: current.mode,
      startTime: current.startTime,
      endTime: current.endTime,
      infinite: current.infinite,
      repeatCount: current.repeatCount,
      speed: current.speed,
      createdAt: Date.now(),
    };
    const hadSaved = savedLoops.length > 0;
    const updatedLoops = [next];
    let quotaExceeded = false;
    const saved = await saveVideoLoopData(
      {
        videoId,
        title: getVideoTitle(),
        savedLoops: updatedLoops,
        lastConfig: { ...current, autoStart: true },
        updatedAt: Date.now(),
      },
      () => {
        quotaExceeded = true;
        quotaWarnedRef.current = true;
        showToast('Storage limit reached — clear old saved loops in the LoopTube popup to free space.');
      },
    );
    if (saved) {
      quotaWarnedRef.current = false;
      hasStoredEntryRef.current = true;
      hasAutoStartedRef.current = true;
      savedLoopsRef.current = updatedLoops;
      setSavedLoops(updatedLoops);
      showToast(hadSaved ? 'Saved loop updated' : 'Loop saved');
      return true;
    }
    if (!quotaExceeded) {
      showToast('Could not save loop to storage');
    }
    return false;
  }, [videoId, savedLoops, showToast]);

  // Listen to popup / background messages
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;

    const handler = (
      message: RuntimeMessage,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (res?: unknown) => void,
    ) => {
      const engine = engineRef.current;
      switch (message.type) {
        case 'getStatus': {
          const cur = engine.getConfig();
          const status: LoopStatus = {
            videoId,
            title: getVideoTitle(),
            duration: engine.getDuration(),
            currentTime: engine.getCurrentTime(),
            active: cur.active,
            configured: isConfigCustomized(cur),
            currentRepeat: engine.getCurrentRepeat(),
            config: cur,
            savedLoops,
            isShorts: isShortsPage(),
          };
          sendResponse(status);
          return true;
        }
        case 'toggleLoop': {
          engine.toggle();
          sendResponse({ ok: true });
          return true;
        }
        case 'stopLoop': {
          engine.stop();
          sendResponse({ ok: true });
          return true;
        }
        case 'openOverlay': {
          setOverlayOpen(true);
          sendResponse({ ok: true });
          return true;
        }
        case 'updateConfig': {
          engine.setConfig(message.config);
          sendResponse({ ok: true });
          return true;
        }
        case 'saveLoop': {
          handleSaveLoop();
          sendResponse({ ok: true });
          return true;
        }
        case 'clearAllSaved': {
          clearAllLoopData();
          hasStoredEntryRef.current = false;
          quotaWarnedRef.current = false;
          savedLoopsRef.current = [];
          setSavedLoops([]);
          engine.stop();
          engine.setConfig({ ...DEFAULT_LOOP_CONFIG }, { resetCounter: true, skipBoundsClamp: true });
          sendResponse({ ok: true });
          return true;
        }
        case 'deleteSavedVideo': {
          if (videoId && message.videoId === videoId) {
            hasStoredEntryRef.current = false;
            quotaWarnedRef.current = false;
            savedLoopsRef.current = [];
            setSavedLoops([]);
            engine.stop();
            engine.setConfig({ ...DEFAULT_LOOP_CONFIG }, { resetCounter: true, skipBoundsClamp: true });
          }
          sendResponse({ ok: true });
          return true;
        }
        default:
          return false;
      }
    };

    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, [videoId, savedLoops, handleSaveLoop]);

  const handleJumpToStart = () => {
    const video = getMainVideo();
    if (video && !isPlayerShowingAd()) {
      video.currentTime = config.startTime;
    }
  };

  if (!videoId) return null;

  const configured = isConfigCustomized(config);

  return (
    <>
      {controlsContainer &&
        createPortal(
          <PlayerButton
            config={config}
            configured={configured}
            currentRepeat={currentRepeat}
            overlayOpen={overlayOpen}
            onClick={() => setOverlayOpen((prev) => !prev)}
          />,
          controlsContainer,
        )}

      {playerContainer &&
        toastMessage &&
        createPortal(
          <div className="lt-toast" role="status" aria-live="polite" data-testid="looptube-toast">
            {toastMessage}
          </div>,
          playerContainer,
        )}

      {playerContainer &&
        overlayOpen &&
        createPortal(
          <LoopOverlay
            config={config}
            currentRepeat={currentRepeat}
            currentTime={currentTime}
            duration={duration}
            videoId={videoId}
            onUpdateConfig={(partial) => engineRef.current.setConfig(partial)}
            onStart={() => engineRef.current.start()}
            onStop={() => engineRef.current.stop()}
            onReset={() => {
              engineRef.current.stop();
              savedLoopsRef.current = [];
              setSavedLoops([]);
              engineRef.current.setConfig({ ...DEFAULT_LOOP_CONFIG }, { resetCounter: true, skipBoundsClamp: true });
            }}
            onSaveLoop={handleSaveLoop}
            onJumpToStart={handleJumpToStart}
            onClose={() => setOverlayOpen(false)}
          />,
          playerContainer,
        )}

      {progressBar &&
        config.mode === 'section' &&
        createPortal(
          <TimelineMarkers
            duration={duration}
            startTime={config.startTime}
            endTime={config.endTime}
            onChangeBounds={(startTime, endTime) =>
              engineRef.current.setConfig({ mode: 'section', startTime, endTime })
            }
          />,
          progressBar,
        )}
    </>
  );
};

function mount() {
  if (document.getElementById('looptube-root')) return;
  const host = document.createElement('div');
  host.id = 'looptube-root';
  host.style.display = 'contents';
  document.body.appendChild(host);
  createRoot(host).render(<LoopTubeApp />);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
