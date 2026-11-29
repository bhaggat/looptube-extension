import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Keyboard, Pin, PinOff, Play, Repeat, Settings, SlidersHorizontal, Square, Trash2, X } from 'lucide-react';
import { deleteSavedVideoLoop, formatLoopSummary, loadPinnedLoopsAsync, togglePinSavedVideoLoop } from '../content/storage';
import { MAX_PINNED_LOOPS, PINNED_LOOPS_KEY, RECENT_LOOPS_KEY, STORAGE_KEY_PREFIX } from '../shared/constants';
import type { LoopStatus, RecentLoopEntry, RuntimeMessage } from '../shared/types';

// #20 — navigator.platform is deprecated; use userAgentData with a safe fallback
const IS_MAC = (() => {
  if (typeof navigator === 'undefined') return false;
  // Modern: navigator.userAgentData is available in Chromium ≥ 90
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  if (uaData?.platform) return /mac/i.test(uaData.platform);
  // Legacy fallback
  return /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
})();

const RecentThumb: React.FC<{ videoId: string }> = ({ videoId }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [videoId]);

  if (failed) return null;

  return (
    <img
      key={videoId}
      className="pp-recent-thumb"
      src={`https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`}
      alt=""
      onError={() => setFailed(true)}
    />
  );
};

export const PopupPanel: React.FC = () => {
  const [tabId, setTabId] = useState<number | null>(null);
  const [status, setStatus] = useState<LoopStatus | null>(null);
  const [recent, setRecent] = useState<RecentLoopEntry[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [pinLimitNotice, setPinLimitNotice] = useState(false);
  const [loading, setLoading] = useState(true);
  // #1 / #5 — Confirm before clearing all saved data
  const [confirmClear, setConfirmClear] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RecentLoopEntry | null>(null);
  const statusReqIdRef = useRef(0);
  const pinNoticeTimerRef = useRef<number | null>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const cancelDeleteBtnRef = useRef<HTMLButtonElement>(null);
  const confirmTitleId = useId();

  const loadRecent = useCallback(async () => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    try {
      const [res, pinned] = await Promise.all([
        chrome.storage.local.get(RECENT_LOOPS_KEY),
        loadPinnedLoopsAsync(),
      ]);
      const list = res[RECENT_LOOPS_KEY];
      if (Array.isArray(list)) {
        setRecent(list);
      }
      setPinnedIds(pinned);
    } catch {
      // ignore
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    const reqId = ++statusReqIdRef.current;
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
      setLoading(false);
      return;
    }
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (reqId !== statusReqIdRef.current) return;
      if (!tab?.id) {
        setLoading(false);
        return;
      }
      setTabId(tab.id);
      const res = (await chrome.tabs.sendMessage(tab.id, { type: 'getStatus' } satisfies RuntimeMessage)) as
        | LoopStatus
        | undefined;
      if (reqId !== statusReqIdRef.current) return;
      if (res) setStatus(res);
    } catch {
      if (reqId === statusReqIdRef.current) {
        setStatus(null);
      }
    } finally {
      if (reqId === statusReqIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    refreshStatus();
    loadRecent();
  }, [refreshStatus, loadRecent]);

  // Keep recent and pinned loops in sync if updated externally while popup is open
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      if (changes[RECENT_LOOPS_KEY]) {
        const next = changes[RECENT_LOOPS_KEY].newValue;
        setRecent(Array.isArray(next) ? next : []);
      }
      if (changes[PINNED_LOOPS_KEY]) {
        const nextPinned = changes[PINNED_LOOPS_KEY].newValue;
        setPinnedIds(
          Array.isArray(nextPinned)
            ? nextPinned.filter((id): id is string => typeof id === 'string').slice(0, MAX_PINNED_LOOPS)
            : [],
        );
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  useEffect(() => {
    return () => {
      if (pinNoticeTimerRef.current !== null) {
        window.clearTimeout(pinNoticeTimerRef.current);
      }
    };
  }, []);

  // Keep repeat counter, video title, and status fresh while popup is open (e.g. playlist advance)
  useEffect(() => {
    if (tabId === null || status === null) return;
    const timer = window.setInterval(() => {
      refreshStatus();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [tabId, status !== null, refreshStatus]);

  const sendToTab = async (msg: RuntimeMessage) => {
    if (tabId === null) return;
    try {
      await chrome.tabs.sendMessage(tabId, msg);
      await refreshStatus();
      await loadRecent();
    } catch {
      // ignore
    }
  };

  // #5 — Count how many videos have saved data so the confirmation message is informative
  const getLoopCount = async (): Promise<{ videos: number; loops: number }> => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return { videos: 0, loops: 0 };
    try {
      const all = await chrome.storage.local.get(null);
      const keys = Object.keys(all).filter((k) => k.startsWith(STORAGE_KEY_PREFIX));
      const loops = keys.reduce((sum, k) => {
        const val = all[k] as { savedLoops?: unknown[] } | undefined;
        return sum + (Array.isArray(val?.savedLoops) ? val.savedLoops.length : 0);
      }, 0);
      return { videos: keys.length, loops };
    } catch {
      return { videos: 0, loops: 0 };
    }
  };

  const [clearStats, setClearStats] = useState<{ videos: number; loops: number } | null>(null);

  const handleClearRequest = async () => {
    const stats = await getLoopCount();
    setClearStats(stats);
    setConfirmClear(true);
  };

  const handleClearConfirmed = async () => {
    if (tabId !== null) {
      await sendToTab({ type: 'clearAllSaved' });
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const all = await chrome.storage.local.get(null);
        const keys = Object.keys(all).filter(
          (k) => k === RECENT_LOOPS_KEY || k === PINNED_LOOPS_KEY || k.startsWith(STORAGE_KEY_PREFIX),
        );
        if (keys.length > 0) {
          await chrome.storage.local.remove(keys);
        }
      } catch {
        await chrome.storage.local.remove(RECENT_LOOPS_KEY).catch(() => {});
        await chrome.storage.local.remove(PINNED_LOOPS_KEY).catch(() => {});
      }
    }
    setRecent([]);
    setPinnedIds([]);
    setConfirmClear(false);
    setClearStats(null);
  };

  const handleTogglePin = useCallback(async (videoId: string) => {
    const { pinnedIds: nextPinned, limitReached } = await togglePinSavedVideoLoop(videoId);
    setPinnedIds(nextPinned);
    if (limitReached) {
      setPinLimitNotice(true);
      if (pinNoticeTimerRef.current !== null) {
        window.clearTimeout(pinNoticeTimerRef.current);
      }
      pinNoticeTimerRef.current = window.setTimeout(() => {
        setPinLimitNotice(false);
        pinNoticeTimerRef.current = null;
      }, 3000);
    } else {
      setPinLimitNotice(false);
    }
  }, []);

  const handleDeleteSavedLoop = useCallback(
    async (videoId: string) => {
      if (tabId !== null && status?.videoId === videoId) {
        try {
          await chrome.tabs.sendMessage(tabId, { type: 'deleteSavedVideo', videoId } satisfies RuntimeMessage);
        } catch {
          // ignore if content script is unreachable
        }
      }
      await deleteSavedVideoLoop(videoId);
      setRecent((prev) => prev.filter((item) => item.videoId !== videoId));
      setPinnedIds((prev) => prev.filter((id) => id !== videoId));
      setPinLimitNotice(false);
      if (tabId !== null && status?.videoId === videoId) {
        await refreshStatus();
      }
    },
    [tabId, status?.videoId, refreshStatus],
  );

  // Sync native <dialog> modal open/close state with pendingDelete
  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;
    if (pendingDelete) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      cancelDeleteBtnRef.current?.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [pendingDelete]);

  // Fallback light-dismiss for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && typeof dialog.close === 'function') {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleConfirmDialogClose = async () => {
    const dialog = confirmDialogRef.current;
    const returnValue = dialog?.returnValue ?? '';
    if (dialog) {
      dialog.returnValue = '';
    }
    const target = pendingDelete;
    setPendingDelete(null);

    if (returnValue === 'delete' && target) {
      await handleDeleteSavedLoop(target.videoId);
    }
  };

  const pinnedItems = useMemo(() => {
    const byId = new Map(recent.map((item) => [item.videoId, item]));
    return pinnedIds
      .map((id) => byId.get(id))
      .filter((item): item is RecentLoopEntry => Boolean(item))
      .slice(0, MAX_PINNED_LOOPS);
  }, [recent, pinnedIds]);

  const unpinnedItems = useMemo(() => {
    const pinnedSet = new Set(pinnedItems.map((item) => item.videoId));
    return recent.filter((item) => !pinnedSet.has(item.videoId));
  }, [recent, pinnedItems]);

  const renderSavedItem = (item: RecentLoopEntry, isPinned: boolean) => {
    const isCurrent = Boolean(status?.videoId && item.videoId === status.videoId);
    const pinAtLimit = !isPinned && pinnedItems.length >= MAX_PINNED_LOOPS;

    return (
      <div
        key={item.videoId}
        className={`pp-recent-item${isCurrent ? ' is-current' : ''}${isPinned ? ' is-pinned' : ''}`}
      >
        <a
          className="pp-recent-link"
          href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.videoId)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <RecentThumb videoId={item.videoId} />
          <div className="pp-recent-info">
            <div className="pp-recent-title-row">
              {isCurrent && (
                <span
                  className="pp-playing-badge"
                  title="Currently playing"
                  aria-label="Currently playing"
                  data-testid={`looptube-playing-indicator-${item.videoId}`}
                >
                  <Play size={9} fill="currentColor" aria-hidden="true" />
                </span>
              )}
              <div className="pp-recent-title">{item.title}</div>
            </div>
            <div className="pp-recent-meta">{item.summary}</div>
          </div>
        </a>
        <div className="pp-recent-actions">
          <button
            type="button"
            className={`pp-recent-action pp-recent-pin${isPinned ? ' is-pinned' : ''}${pinAtLimit ? ' is-at-limit' : ''}`}
            title={isPinned ? 'Unpin' : pinAtLimit ? `Max ${MAX_PINNED_LOOPS} pinned videos` : 'Pin to top'}
            aria-label={isPinned ? `Unpin saved loop for ${item.title}` : `Pin saved loop for ${item.title}`}
            aria-pressed={isPinned}
            onClick={() => handleTogglePin(item.videoId)}
          >
            {isPinned ? <PinOff size={13} aria-hidden="true" /> : <Pin size={13} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="pp-recent-action pp-recent-delete"
            title={`Delete saved loop for ${item.title}`}
            aria-label={`Delete saved loop for ${item.title}`}
            onClick={() => setPendingDelete(item)}
          >
            <Trash2 size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  // #17 — Distinguish between "on a non-YT tab" and "on YT but no video playing"
  const noVideoTitle = status === null
    ? 'Not on a YouTube video'   // content script didn't respond = non-YT tab
    : 'No video playing';        // content script responded but videoId is null

  return (
    <div className="pp-root" data-testid="looptube-popup">
      <div className="pp-header">
        <div className="pp-brand">
          <span className="pp-brand-badge" aria-hidden="true">
            <Repeat size={14} />
          </span>
          <span>LoopTube</span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {!settingsOpen && (
            <span className={`pp-pill ${status?.active ? 'is-active' : ''}`}>
              {status?.active
                ? status.config.infinite
                  ? 'Active · ∞'
                  : `Active · ${status.currentRepeat}/${status.config.repeatCount}`
                : status?.videoId
                ? 'Ready'
                : 'Standby'}
            </span>
          )}
          <button
            type="button"
            className="pp-link-btn"
            title={settingsOpen ? 'Back' : 'Settings'}
            aria-label={settingsOpen ? 'Back' : 'Settings'}
            onClick={() => {
              setSettingsOpen((v) => !v);
              setConfirmClear(false);
              setPendingDelete(null);
            }}
          >
            {settingsOpen ? <ArrowLeft size={14} /> : <Settings size={14} />}
          </button>
        </div>
      </div>

      {settingsOpen ? (
        <div className="pp-settings">
          <div className="pp-shortcuts-section" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
            <div className="pp-shortcuts-toggle" style={{ cursor: 'default', marginBottom: 6 }}>
              <Keyboard size={12} aria-hidden="true" />
              <span>Keyboard shortcuts</span>
            </div>
            <div className="pp-shortcuts-grid" role="list">
              {[
                [IS_MAC ? '⌥ L' : 'Alt + L', 'Toggle loop on/off'],
                [IS_MAC ? '⌥ ⇧ L' : 'Alt + Shift + L', 'Open/close player panel'],
                [IS_MAC ? '⌥ [' : 'Alt + [', 'Set A (loop start) to current time'],
                [IS_MAC ? '⌥ ]' : 'Alt + ]', 'Set B (loop end) to current time'],
                [IS_MAC ? '⌥ ←' : 'Alt + ←', 'Decrease repeat count'],
                [IS_MAC ? '⌥ →' : 'Alt + →', 'Increase repeat count'],
                ['Esc', 'Close player panel'],
              ].map(([key, desc]) => (
                <div key={key} className="pp-shortcut-row" role="listitem">
                  <kbd className="pp-kbd">{key}</kbd>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pp-footer">
            {confirmClear ? (
              <div className="pp-confirm-box" style={{ marginTop: 0, width: '100%' }}>
                <div className="pp-confirm-msg">
                  {clearStats && clearStats.loops > 0
                    ? `Delete ${clearStats.loops} saved loop${clearStats.loops !== 1 ? 's' : ''} across ${clearStats.videos} video${clearStats.videos !== 1 ? 's' : ''}?`
                    : 'Clear all loop history?'}
                </div>
                <div className="pp-confirm-actions">
                  <button type="button" className="pp-btn-danger-sm" onClick={handleClearConfirmed}>
                    Yes, clear all
                  </button>
                  <button type="button" className="pp-link-btn" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="pp-link-btn" onClick={handleClearRequest}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Trash2 size={11} /> Clear all history
                </span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>

      {loading ? (
        <div className="pp-card">Checking active tab…</div>
      ) : status?.isShorts ? (
        <div className="pp-card">
          <div className="pp-video-title">YouTube Shorts</div>
          <div className="pp-summary">Shorts already loop natively. Open a standard YouTube video to use A-B section loops and repeat counts.</div>
        </div>
      ) : status?.videoId ? (
        <div className="pp-card">
          <div className="pp-video-title">{status.title}</div>
          <div className="pp-summary">{formatLoopSummary(status.config)}</div>
        </div>
      ) : (
        <div className="pp-card">
          {/* #17 — Better empty state copy */}
          <div className="pp-video-title">{noVideoTitle}</div>
          <div className="pp-summary">
            {status === null
              ? 'Navigate to a YouTube video and click the loop icon in the player controls to start looping.'
              : `Open any YouTube video, then click the loop icon on the player controls${IS_MAC ? ' or press ⌥⇧L' : ' or press Alt+Shift+L'} to open the loop panel.`}
          </div>
        </div>
      )}

      {pinnedItems.length > 0 && (
        <div className="pp-pinned-section" data-testid="looptube-pinned-section">
          <div className="pp-section-title">
            <Pin size={11} aria-hidden="true" />
            <span>Pinned</span>
            <span className="pp-count-badge" data-testid="looptube-pinned-count">
              {pinnedItems.length}/{MAX_PINNED_LOOPS}
            </span>
          </div>
          <div className="pp-pinned-list" data-testid="looptube-pinned-list">
            {pinnedItems.map((item) => renderSavedItem(item, true))}
          </div>
        </div>
      )}

      <div className="pp-section-title">
        <span>Saved Loops</span>
        {unpinnedItems.length > 0 && (
          <span className="pp-count-badge" data-testid="looptube-saved-count">
            {unpinnedItems.length}
          </span>
        )}
      </div>
      {pinLimitNotice && (
        <div className="pp-inline-notice" role="status" aria-live="polite" data-testid="looptube-pin-limit-notice">
          Only {MAX_PINNED_LOOPS} pinned videos allowed — unpin one first.
        </div>
      )}
      {recent.length > 0 ? (
        unpinnedItems.length > 0 ? (
          <div className="pp-recent-list" data-testid="looptube-saved-list">
            {unpinnedItems.map((item) => renderSavedItem(item, false))}
          </div>
        ) : (
          <div className="pp-all-pinned-note" data-testid="looptube-all-pinned-note">
            All saved loops are pinned above.
          </div>
        )
      ) : (
        <div className="pp-empty-autoplay" data-testid="looptube-empty-autoplay-guide">
          <svg
            className="pp-empty-illustration"
            viewBox="0 0 328 148"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="Illustration showing how to open LoopTube in the YouTube player and click Save to auto-start loops"
          >
            {/* Background card */}
            <rect width="328" height="148" rx="8" fill="#1B1B22" />
            <rect x="0.5" y="0.5" width="327" height="147" rx="7.5" stroke="rgba(255,255,255,0.08)" />

            {/* Left side: Mini YouTube player + control bar */}
            <rect x="12" y="14" width="136" height="86" rx="6" fill="#101014" stroke="rgba(255,255,255,0.1)" />
            {/* Video play triangle */}
            <path d="M74 44L90 53L74 62V44Z" fill="rgba(255,255,255,0.2)" />
            {/* Progress bar */}
            <rect x="20" y="76" width="120" height="3" rx="1.5" fill="rgba(255,255,255,0.15)" />
            <rect x="20" y="76" width="52" height="3" rx="1.5" fill="#FF3B30" />
            {/* Player controls bar */}
            <rect x="20" y="85" width="10" height="7" rx="1.5" fill="rgba(255,255,255,0.35)" />
            <rect x="35" y="87" width="20" height="3" rx="1.5" fill="rgba(255,255,255,0.2)" />
            {/* Highlighted LoopTube button in player bar */}
            <rect x="62" y="82" width="18" height="13" rx="3.5" fill="rgba(255,59,48,0.22)" stroke="#FF3B30" strokeWidth="1.2" />
            <path
              d="M68 87.2H73.5L72.2 85.9M74 89.8H68.5L69.8 91.1"
              stroke="#FF6B4A"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Step 1 badge */}
            <circle cx="22" cy="24" r="8" fill="#FF3B30" />
            <text x="22" y="27.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
              1
            </text>
            <text x="35" y="27" fill="#D1D5DB" fontSize="9.5" fontWeight="600" fontFamily="system-ui, sans-serif">
              Click Loop icon
            </text>

            {/* Connector arrow */}
            <path
              d="M153 60H167M167 60L163 56M167 60L163 64"
              stroke="#FF6B4A"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Right side: Mini LoopTube overlay panel with Save button */}
            <rect x="172" y="14" width="144" height="120" rx="7" fill="#141418" stroke="rgba(255,255,255,0.14)" />
            {/* Step 2 badge */}
            <circle cx="184" cy="28" r="8" fill="#FF3B30" />
            <text x="184" y="31.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
              2
            </text>
            <text x="197" y="31" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
              Save your loop
            </text>

            {/* Loop settings preview bars */}
            <rect x="180" y="45" width="128" height="18" rx="4" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.08)" />
            <rect x="186" y="52" width="46" height="4" rx="2" fill="rgba(255,255,255,0.28)" />
            <rect x="274" y="52" width="26" height="4" rx="2" fill="rgba(255,255,255,0.18)" />

            {/* Highlighted Save button row */}
            <rect x="180" y="71" width="76" height="28" rx="6" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.14)" />
            <text x="218" y="88" textAnchor="middle" fill="#D1D5DB" fontSize="9" fontWeight="600" fontFamily="system-ui, sans-serif">
              Start Loop
            </text>
            <rect x="261" y="71" width="47" height="28" rx="6" fill="rgba(255,59,48,0.18)" stroke="#FF3B30" strokeWidth="1.2" />
            <text x="284.5" y="88" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="system-ui, sans-serif">
              Save
            </text>

            {/* Helper caption inside card */}
            <text x="244" y="121" textAnchor="middle" fill="#9CA3AF" fontSize="8.5" fontFamily="system-ui, sans-serif">
              Auto-loops on next video open
            </text>

            {/* Bottom left shortcut pill */}
            <rect x="12" y="108" width="136" height="26" rx="5" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.08)" />
            <text x="80" y="124" textAnchor="middle" fill="#9CA3AF" fontSize="9" fontFamily="system-ui, sans-serif">
              {IS_MAC ? 'Shortcut: ⌥ ⇧ L' : 'Shortcut: Alt + Shift + L'}
            </text>
          </svg>
          <div className="pp-empty-title">No saved videos yet</div>
          <div className="pp-empty-desc">
            Open any YouTube video, click the <strong>Loop</strong> icon in the player bar, and click{' '}
            <strong>Save</strong> to automatically loop it next time you open the video.
          </div>
        </div>
      )}

      {status?.videoId && !status?.isShorts && (
        <div className="pp-sticky-footer">
          <div className="pp-actions">
            <button
              type="button"
              className={`pp-btn-primary ${status.active ? 'is-stop' : ''}`}
              title={status.active ? 'Stop' : 'Start Loop'}
              aria-label={status.active ? 'Stop' : 'Start Loop'}
              onClick={() => sendToTab({ type: 'toggleLoop' })}
            >
              {status.active ? <Square size={14} /> : <Play size={14} />}
            </button>
            <button
              type="button"
              className="pp-btn-secondary"
              title="Configure"
              aria-label="Configure"
              onClick={async () => {
                await sendToTab({ type: 'openOverlay' });
                window.close();
              }}
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>
        </div>
      )}

        </>
      )}

      <dialog
        ref={confirmDialogRef}
        className="pp-confirm-dialog"
        aria-labelledby={confirmTitleId}
        data-testid="looptube-delete-confirm-dialog"
        onClose={handleConfirmDialogClose}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        {pendingDelete && (
          <>
            <div className="pp-dialog-header">
              <h1 id={confirmTitleId} className="pp-dialog-title">
                Delete saved loop?
              </h1>
              <button
                type="button"
                className="pp-dialog-close"
                aria-label="Close"
                onClick={() => confirmDialogRef.current?.close('cancel')}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <p className="pp-dialog-desc">
              Remove <strong className="pp-dialog-video">{pendingDelete.title}</strong> from your saved loops?
            </p>
            {pendingDelete.summary && (
              <div className="pp-dialog-meta">{pendingDelete.summary}</div>
            )}
            <form method="dialog" className="pp-dialog-actions" onSubmit={(e) => e.preventDefault()}>
              <button
                ref={cancelDeleteBtnRef}
                type="button"
                className="pp-btn-secondary"
                autoFocus
                onClick={() => confirmDialogRef.current?.close('cancel')}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pp-btn-danger"
                onClick={() => confirmDialogRef.current?.close('delete')}
              >
                Delete
              </button>
            </form>
          </>
        )}
      </dialog>
    </div>
  );
};
