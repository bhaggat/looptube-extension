import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Play,
  Repeat,
  RotateCcw,
  Save,
  SkipBack,
  Square,
  X,
} from 'lucide-react';
import { MIN_SECTION_GAP_SEC, SPEED_MAX, SPEED_MIN, SPEED_STEP } from '../shared/constants';
import { clamp, formatTime, parseTime } from '../shared/time';
import type { LoopConfig } from '../shared/types';
import { useFocusTrap } from './useFocusTrap';

interface LoopOverlayProps {
  config: LoopConfig;
  currentRepeat: number;
  currentTime: number;
  duration: number;
  videoId?: string | null;
  onUpdateConfig: (partial: Partial<LoopConfig>) => void;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  onSaveLoop: () => void | boolean | Promise<boolean | void>;
  onJumpToStart?: () => void;
  onClose: () => void;
}

// #8 — Extended presets include SPEED_MIN (0.25) and SPEED_MAX (2.0)
const SPEED_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

export const LoopOverlay: React.FC<LoopOverlayProps> = ({
  config,
  currentRepeat,
  currentTime,
  duration,
  onUpdateConfig,
  onStart,
  onStop,
  onReset,
  onSaveLoop,
  onJumpToStart,
  onClose,
}) => {
  const hasDuration = duration > 0;
  const effectiveDuration = hasDuration ? duration : 600;
  const gap = Math.min(MIN_SECTION_GAP_SEC, effectiveDuration);
  const displayStart = clamp(config.startTime, 0, Math.max(0, effectiveDuration - gap));
  const effectiveEnd = clamp(
    config.endTime ?? effectiveDuration,
    Math.min(effectiveDuration, displayStart + gap),
    effectiveDuration,
  );

  const [startInput, setStartInput] = useState(formatTime(displayStart, true));
  const [endInput, setEndInput] = useState(formatTime(effectiveEnd, true));
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [saveAnnouncement, setSaveAnnouncement] = useState('');

  // #16 — Focus trap
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPressedRef = useRef(false);
  const resetBtnRef = useRef<HTMLButtonElement>(null);
  const cancelResetBtnRef = useRef<HTMLButtonElement>(null);
  const wasConfirmResetRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const saveRafRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef('');
  const mountedRef = useRef(true);
  useFocusTrap(dialogRef, true);

  useEffect(() => {
    if (confirmReset) {
      cancelResetBtnRef.current?.focus();
    } else if (wasConfirmResetRef.current) {
      resetBtnRef.current?.focus();
    }
    wasConfirmResetRef.current = confirmReset;
  }, [confirmReset]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (saveRafRef.current !== null) {
        window.cancelAnimationFrame(saveRafRef.current);
      }
    };
  }, []);

  const handleSaveClick = async () => {
    const result = await onSaveLoop();
    if (!mountedRef.current || result === false) return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    if (saveRafRef.current !== null) {
      window.cancelAnimationFrame(saveRafRef.current);
    }

    setSavedFeedback(true);

    // VoiceOver skips consecutive identical live-region updates; append NBSP on repeat
    let message = 'Saved';
    if (message === lastAnnouncementRef.current) {
      message += '\u00A0';
    }
    lastAnnouncementRef.current = message;
    setSaveAnnouncement('');
    saveRafRef.current = window.requestAnimationFrame(() => {
      setSaveAnnouncement(message);
      saveRafRef.current = null;
    });

    saveTimerRef.current = window.setTimeout(() => {
      setSavedFeedback(false);
      setSaveAnnouncement('');
      saveTimerRef.current = null;
    }, 2000);
  };

  useEffect(() => {
    setStartInput(formatTime(displayStart, true));
  }, [displayStart]);

  useEffect(() => {
    setEndInput(formatTime(effectiveEnd, true));
  }, [effectiveEnd]);

  const commitStartInput = () => {
    const parsed = parseTime(startInput);
    if (parsed === null) {
      setStartInput(formatTime(displayStart, true));
      return;
    }
    const clamped = clamp(parsed, 0, Math.max(0, effectiveEnd - gap));
    onUpdateConfig({ mode: 'section', startTime: clamped });
  };

  const commitEndInput = () => {
    const parsed = parseTime(endInput);
    if (parsed === null) {
      setEndInput(formatTime(effectiveEnd, true));
      return;
    }
    const clamped = clamp(parsed, Math.min(effectiveDuration, displayStart + gap), effectiveDuration);
    onUpdateConfig({ mode: 'section', endTime: clamped });
  };

  const nudgeStart = (delta: number) => {
    const next = clamp(
      Math.round((displayStart + delta) * 10) / 10,
      0,
      Math.max(0, effectiveEnd - gap),
    );
    onUpdateConfig({ mode: 'section', startTime: next });
  };

  const nudgeEnd = (delta: number) => {
    const next = clamp(
      Math.round((effectiveEnd + delta) * 10) / 10,
      Math.min(effectiveDuration, displayStart + gap),
      effectiveDuration,
    );
    onUpdateConfig({ mode: 'section', endTime: next });
  };

  const startPct = (clamp(displayStart, 0, effectiveDuration) / effectiveDuration) * 100;
  const endPct = (clamp(effectiveEnd, displayStart, effectiveDuration) / effectiveDuration) * 100;
  const startOnTop = displayStart > effectiveDuration * 0.85;

  return (
    <>
      <div
        className="lt-backdrop"
        data-testid="looptube-backdrop"
        aria-hidden="true"
        onPointerDown={(e) => {
          backdropPressedRef.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (backdropPressedRef.current) {
            backdropPressedRef.current = false;
            onClose();
          }
        }}
      />
      <div
        ref={dialogRef}
        className="lt-overlay"
        data-testid="looptube-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="LoopTube Configuration"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
            return;
          }
          e.stopPropagation();
        }}
      >
        {/* Header — pinned at top */}
        <div className="lt-header">
        <div className="lt-brand">
          <span className="lt-brand-icon" aria-hidden="true">
            <Repeat size={14} />
          </span>
          <span>LoopTube</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className={`lt-status-badge ${config.active ? 'is-active' : ''}`}>
            {config.active
              ? config.infinite
                ? 'Active · ∞'
                : `Active · ${currentRepeat}/${config.repeatCount}`
              : 'Idle'}
          </span>
          <button
            type="button"
            className="lt-close-btn"
            aria-label="Close LoopTube panel"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Scrollable inner body */}
      <div className="lt-body" data-testid="looptube-body">
        {/* Repeat Count */}
        <div className="lt-section">
        <div className="lt-section-label">
          <span>Repeat</span>
        </div>
        {/* #14 — ARIA group on mode toggle */}
        <div role="group" aria-label="Repeat mode" className="lt-segmented">
          <button
            type="button"
            aria-pressed={config.infinite}
            className={`lt-seg-btn ${config.infinite ? 'is-selected' : ''}`}
            onClick={() => onUpdateConfig({ infinite: true })}
          >
            ∞ Infinite
          </button>
          <button
            type="button"
            aria-pressed={!config.infinite}
            className={`lt-seg-btn ${!config.infinite ? 'is-selected' : ''}`}
            onClick={() => onUpdateConfig({ infinite: false })}
          >
            N Times
          </button>
        </div>
        {!config.infinite && (
          <div className="lt-repeat-row">
            <span style={{ color: '#d1d5db', fontSize: 12 }}>Repeat count:</span>
            <div className="lt-stepper">
              <button
                type="button"
                aria-label="Decrease repeat count"
                onClick={() =>
                  onUpdateConfig({ repeatCount: Math.max(1, config.repeatCount - 1) })
                }
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={999}
                aria-label="Repeat count"
                value={config.repeatCount}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val) && val >= 1) {
                    onUpdateConfig({ repeatCount: Math.min(999, val) });
                  }
                }}
              />
              <button
                type="button"
                aria-label="Increase repeat count"
                onClick={() =>
                  onUpdateConfig({ repeatCount: Math.min(999, config.repeatCount + 1) })
                }
              >
                +
              </button>
            </div>
            {/* #4 — Warn when at the ceiling */}
            {config.repeatCount >= 999 && (
              <span className="lt-repeat-max-warn">Max</span>
            )}
          </div>
        )}
      </div>

      {/* Section A → B */}
      <div className="lt-section">
        <div className="lt-section-label">
          <span>Section (A → B)</span>
          {config.mode === 'section' && onJumpToStart && (
            <button
              type="button"
              className="lt-mini-btn"
              title="Seek video to start marker (A)"
              onClick={onJumpToStart}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <SkipBack size={10} /> Jump to A
              </span>
            </button>
          )}
        </div>
        {/* #14 — ARIA group on section mode toggle */}
        <div role="group" aria-label="Section mode" className="lt-segmented">
          <button
            type="button"
            aria-pressed={config.mode === 'full'}
            className={`lt-seg-btn ${config.mode === 'full' ? 'is-selected' : ''}`}
            onClick={() => onUpdateConfig({ mode: 'full', startTime: 0, endTime: null })}
          >
            Full video
          </button>
          <button
            type="button"
            aria-pressed={config.mode === 'section'}
            className={`lt-seg-btn ${config.mode === 'section' ? 'is-selected' : ''}`}
            onClick={() =>
              onUpdateConfig({
                mode: 'section',
                startTime: displayStart,
                endTime: hasDuration ? (config.endTime ?? effectiveDuration) : config.endTime,
              })
            }
          >
            Custom range
          </button>
        </div>

        {config.mode === 'section' && (
          <>
            <div className="lt-range-wrap">
              <div className="lt-range-track">
                <div
                  className="lt-range-fill"
                  style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
                />
              </div>
              <input
                type="range"
                aria-label="Loop start slider"
                className="lt-range-input"
                style={{ zIndex: startOnTop ? 3 : 1 }}
                min={0}
                max={effectiveDuration}
                step={0.5}
                disabled={!hasDuration}
                value={displayStart}
                onChange={(e) => {
                  const val = Math.min(Number(e.target.value), effectiveEnd - gap);
                  onUpdateConfig({ mode: 'section', startTime: Math.max(0, val) });
                }}
              />
              <input
                type="range"
                aria-label="Loop end slider"
                className="lt-range-input"
                style={{ zIndex: 2 }}
                min={0}
                max={effectiveDuration}
                step={0.5}
                disabled={!hasDuration}
                value={effectiveEnd}
                onChange={(e) => {
                  const val = Math.max(Number(e.target.value), Math.min(effectiveDuration, displayStart + gap));
                  onUpdateConfig({ mode: 'section', endTime: Math.min(effectiveDuration, val) });
                }}
              />
            </div>

            <div className="lt-time-grid">
              {/* Start (A) */}
              <div className="lt-time-box">
                <div className="lt-time-box-label">A — Start</div>
                <div className="lt-time-input-row">
                  <button
                    type="button"
                    className="lt-nudge-btn"
                    title="Nudge start -0.5s"
                    aria-label="Nudge start -0.5s"
                    onClick={() => nudgeStart(-0.5)}
                  >
                    −
                  </button>
                  <input
                    type="text"
                    aria-label="Start time"
                    className="lt-time-input"
                    value={startInput}
                    onChange={(e) => setStartInput(e.target.value)}
                    onBlur={commitStartInput}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitStartInput();
                    }}
                  />
                  <button
                    type="button"
                    className="lt-nudge-btn"
                    title="Nudge start +0.5s"
                    aria-label="Nudge start +0.5s"
                    onClick={() => nudgeStart(0.5)}
                  >
                    +
                  </button>
                </div>
                {/* #6 — "Set A here" quick-capture button */}
                <button
                  type="button"
                  className="lt-mini-btn lt-capture-btn"
                  title="Set loop start to current playback position"
                  onClick={() => {
                    const nextStart = clamp(
                      Math.round(currentTime * 10) / 10,
                      0,
                      Math.max(0, effectiveEnd - gap),
                    );
                    onUpdateConfig({ mode: 'section', startTime: nextStart });
                  }}
                >
                  ▶ Set A here ({formatTime(currentTime, true)})
                </button>
              </div>

              {/* End (B) */}
              <div className="lt-time-box">
                <div className="lt-time-box-label">B — End</div>
                <div className="lt-time-input-row">
                  <button
                    type="button"
                    className="lt-nudge-btn"
                    title="Nudge end -0.5s"
                    aria-label="Nudge end -0.5s"
                    onClick={() => nudgeEnd(-0.5)}
                  >
                    −
                  </button>
                  <input
                    type="text"
                    aria-label="End time"
                    className="lt-time-input"
                    value={endInput}
                    onChange={(e) => setEndInput(e.target.value)}
                    onBlur={commitEndInput}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEndInput();
                    }}
                  />
                  <button
                    type="button"
                    className="lt-nudge-btn"
                    title="Nudge end +0.5s"
                    aria-label="Nudge end +0.5s"
                    onClick={() => nudgeEnd(0.5)}
                  >
                    +
                  </button>
                </div>
                {/* #6 — "Set B here" quick-capture button */}
                <button
                  type="button"
                  className="lt-mini-btn lt-capture-btn"
                  title="Set loop end to current playback position"
                  onClick={() => {
                    const nextEnd = clamp(
                      Math.round(currentTime * 10) / 10,
                      Math.min(effectiveDuration, displayStart + gap),
                      effectiveDuration,
                    );
                    onUpdateConfig({ mode: 'section', endTime: nextEnd });
                  }}
                >
                  Set B here ({formatTime(currentTime, true)}) ▶
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Speed */}
      <div className="lt-section" data-testid="looptube-speed-section">
        <div className="lt-section-label">
          <span>Playback Speed</span>
          <span style={{ color: '#ffffff' }}>{config.speed}×</span>
        </div>
        <div className="lt-speed-row">
          <input
            type="range"
            aria-label="Playback speed"
            className="lt-speed-slider"
            min={SPEED_MIN}
            max={SPEED_MAX}
            step={SPEED_STEP}
            value={config.speed}
            onChange={(e) => onUpdateConfig({ speed: Number(e.target.value) })}
          />
        </div>
        {/* #8 — Extended speed presets now include 0.25× and 2× */}
        <div className="lt-speed-presets">
          {SPEED_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={Math.abs(config.speed - preset) < 0.01}
              className={`lt-speed-pill ${Math.abs(config.speed - preset) < 0.01 ? 'is-selected' : ''}`}
              onClick={() => onUpdateConfig({ speed: preset })}
            >
              {preset}×
            </button>
          ))}
        </div>
      </div>

      {/* Per-video Auto-start */}
      <div className="lt-section" data-testid="looptube-autostart-section">
        <div className="lt-section-label">
          <span>Playback Options</span>
        </div>
        <div className="lt-toggle-row">
          <div className="lt-toggle-text">
            <span className="lt-toggle-title">Auto-start on video play</span>
            <span className="lt-toggle-desc">Automatically start loop for this video</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(config.autoStart)}
            aria-label="Auto-start on video play"
            className={`lt-switch ${config.autoStart ? 'is-on' : ''}`}
            onClick={() => onUpdateConfig({ autoStart: !config.autoStart })}
          >
            <span className="lt-switch-thumb" />
          </button>
        </div>
      </div>
      </div>

      {/* Inline reset confirmation */}
      {confirmReset ? (
        <div className="lt-confirm-box" role="alertdialog" aria-label="Confirm reset">
          <span className="lt-confirm-msg">Reset loop settings?</span>
          <div className="lt-confirm-actions">
            <button
              type="button"
              className="lt-btn-danger-sm"
              onClick={() => {
                setConfirmReset(false);
                onReset();
              }}
            >
              Reset
            </button>
            <button
              ref={cancelResetBtnRef}
              type="button"
              className="lt-mini-btn"
              onClick={() => setConfirmReset(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        /* Footer — pinned at bottom */
        <div className="lt-footer" data-testid="looptube-footer">
          <button
            type="button"
            className={`lt-primary-btn ${config.active ? 'is-stop' : ''}`}
            data-testid="looptube-toggle-btn"
            onClick={config.active ? onStop : onStart}
          >
            {config.active ? (
              <>
                <Square size={14} /> Stop Loop
              </>
            ) : (
              <>
                <Play size={14} /> Start Loop
              </>
            )}
          </button>
          <button
            type="button"
            className={`lt-secondary-btn lt-save-btn${savedFeedback ? ' is-saved' : ''}`}
            data-testid="looptube-save-btn"
            data-saved={savedFeedback ? 'true' : undefined}
            title={savedFeedback ? 'Loop saved' : 'Save loop for this video'}
            aria-label={savedFeedback ? 'Saved' : 'Save loop'}
            onClick={handleSaveClick}
          >
            {savedFeedback ? (
              <>
                <Check size={15} aria-hidden="true" /> Saved
              </>
            ) : (
              <>
                <Save size={15} aria-hidden="true" /> Save
              </>
            )}
          </button>
          <span className="lt-visually-hidden" role="status" aria-live="polite">
            {saveAnnouncement}
          </span>
          <button
            ref={resetBtnRef}
            type="button"
            className="lt-secondary-btn"
            title="Reset loop settings"
            aria-label="Reset loop settings"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      )}
      </div>
    </>
  );
};
