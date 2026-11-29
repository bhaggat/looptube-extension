import { DEFAULT_LOOP_CONFIG, MIN_SECTION_GAP_SEC } from '../shared/constants';
import { clamp } from '../shared/time';
import type { LoopConfig } from '../shared/types';

export type LoopEngineListener = (state: {
  config: LoopConfig;
  currentRepeat: number;
  currentTime: number;
  duration: number;
}) => void;

export interface LoopEngineOptions {
  isAdPlaying?: () => boolean;
}

export class LoopEngine {
  private video: HTMLVideoElement | null = null;
  private progressBar: HTMLElement | null = null;
  private config: LoopConfig = { ...DEFAULT_LOOP_CONFIG };
  private currentRepeat = 1;
  private lastJumpAt = 0;
  private preLoopPlaybackRate = 1;
  private prevNativeLoop = false;
  private applyingRate = false;
  private rafId: number | null = null;
  private listeners = new Set<LoopEngineListener>();
  private isAdPlaying: () => boolean;
  /** True while the user is actively dragging the YouTube progress bar (#10) */
  private userScrubbing = false;

  constructor(options: LoopEngineOptions = {}) {
    this.isAdPlaying = options.isAdPlaying ?? (() => false);
  }

  attach(video: HTMLVideoElement): void {
    if (this.video === video) return;
    this.detach();
    this.video = video;
    this.video.addEventListener('timeupdate', this.handleTimeUpdate);
    this.video.addEventListener('ended', this.handleEnded);
    this.video.addEventListener('loadedmetadata', this.handleMetadata);
    this.video.addEventListener('durationchange', this.handleMetadata);
    this.video.addEventListener('seeking', this.handleSeeking);
    this.video.addEventListener('ratechange', this.handleRateChange);
    this.video.addEventListener('play', this.syncRaf);
    this.video.addEventListener('pause', this.stopRaf);
    if (this.config.active) {
      this.preLoopPlaybackRate = this.video.playbackRate || 1;
      this.prevNativeLoop = this.video.loop;
    }
    this.applyPlaybackRate();
    this.syncNativeLoop();
    this.syncRaf();
    this.emit();
    // #10 — Detect when user is manually scrubbing the YouTube progress bar
    const playerRoot = this.video.closest('#movie_player') ?? document;
    this.syncProgressBar(playerRoot.querySelector<HTMLElement>('.ytp-progress-bar'));
  }

  detach(): void {
    this.stopRaf();
    this.detachScrubListeners();
    if (!this.video) return;
    this.video.removeEventListener('timeupdate', this.handleTimeUpdate);
    this.video.removeEventListener('ended', this.handleEnded);
    this.video.removeEventListener('loadedmetadata', this.handleMetadata);
    this.video.removeEventListener('durationchange', this.handleMetadata);
    this.video.removeEventListener('seeking', this.handleSeeking);
    this.video.removeEventListener('ratechange', this.handleRateChange);
    this.video.removeEventListener('play', this.syncRaf);
    this.video.removeEventListener('pause', this.stopRaf);
    if (this.config.active) {
      this.restoreVideoState();
    }
    this.video = null;
  }

  /**
   * Temporarily suspends the seek-guard so manual scrubbing never snap-backs (#10).
   * Call when the user grabs the YouTube progress bar handle.
   */
  setUserScrubbing(scrubbing: boolean): void {
    this.userScrubbing = scrubbing;
  }

  syncProgressBar(bar: HTMLElement | null): void {
    if (this.progressBar === bar) return;
    this.detachScrubListeners();
    this.progressBar = bar;
    if (!bar) return;
    bar.addEventListener('pointerdown', this.onScrubStart, { capture: true });
    window.addEventListener('pointerup', this.onScrubEnd, { capture: true });
    window.addEventListener('pointercancel', this.onScrubEnd, { capture: true });
    window.addEventListener('blur', this.onScrubEnd);
  }

  private detachScrubListeners(): void {
    if (this.progressBar) {
      this.progressBar.removeEventListener('pointerdown', this.onScrubStart, { capture: true });
      this.progressBar = null;
    }
    window.removeEventListener('pointerup', this.onScrubEnd, { capture: true });
    window.removeEventListener('pointercancel', this.onScrubEnd, { capture: true });
    window.removeEventListener('blur', this.onScrubEnd);
    this.userScrubbing = false;
  }

  private onScrubStart = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.userScrubbing = true;
  };

  private onScrubEnd = (): void => {
    this.userScrubbing = false;
  };

  subscribe(listener: LoopEngineListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getConfig(): LoopConfig {
    return { ...this.config };
  }

  getCurrentRepeat(): number {
    return this.currentRepeat;
  }

  getDuration(): number {
    if (this.isAdPlaying()) return 0;
    const d = this.video?.duration;
    return typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : 0;
  }

  getCurrentTime(): number {
    if (this.isAdPlaying()) return 0;
    const t = this.video?.currentTime;
    return typeof t === 'number' && Number.isFinite(t) && t >= 0 ? t : 0;
  }

  setConfig(
    partial: Partial<LoopConfig>,
    {
      resetCounter = false,
      skipBoundsClamp = false,
    }: { resetCounter?: boolean; skipBoundsClamp?: boolean } = {},
  ): void {
    const duration = this.getDuration();
    const next: LoopConfig = { ...this.config, ...partial };

    if (next.mode === 'full') {
      next.startTime = 0;
      next.endTime = null;
    } else if (skipBoundsClamp || duration <= 0) {
      next.startTime = Math.max(0, next.startTime);
      if (next.endTime !== null) {
        next.endTime = Math.max(next.startTime + MIN_SECTION_GAP_SEC, next.endTime);
      }
    } else {
      const gap = Math.min(MIN_SECTION_GAP_SEC, duration);
      next.startTime = clamp(next.startTime, 0, Math.max(0, duration - gap));
      if (next.endTime !== null) {
        next.endTime = clamp(next.endTime, Math.min(duration, next.startTime + gap), duration);
      }
    }

    next.repeatCount = Math.max(1, Math.floor(next.repeatCount || 1));
    next.speed = clamp(Math.round((next.speed || 1) * 100) / 100, 0.25, 2.0);

    const wasActive = this.config.active;
    if (!wasActive && next.active && this.video) {
      this.preLoopPlaybackRate = this.video.playbackRate || 1;
      this.prevNativeLoop = this.video.loop;
    }

    this.config = next;

    if (wasActive && !next.active) {
      this.currentRepeat = 1;
      this.stopRaf();
      this.restoreVideoState();
    } else if (resetCounter || (!wasActive && next.active)) {
      this.currentRepeat = 1;
    }

    if (!wasActive && next.active && this.video && !this.isAdPlaying()) {
      const { start, end } = this.getEffectiveBounds();
      if (this.video.currentTime < start || (end > 0 && this.video.currentTime >= end)) {
        this.jumpTo(start);
      }
    }

    this.applyPlaybackRate();
    this.syncNativeLoop();
    this.syncRaf();
    this.emit();
  }

  start(partial?: Partial<LoopConfig>): void {
    this.setConfig({ ...partial, active: true }, { resetCounter: true });
    if (this.video && this.video.paused && !this.isAdPlaying()) {
      this.video.play().catch(() => {});
    }
  }

  stop(): void {
    if (!this.config.active) return;
    this.config = { ...this.config, active: false };
    this.currentRepeat = 1;
    this.stopRaf();
    this.restoreVideoState();
    this.emit();
  }

  toggle(): void {
    if (this.config.active) {
      this.stop();
    } else {
      this.start();
    }
  }

  /** Re-sync playback rate, native loop, and metadata after external state changes (e.g. ad end). */
  syncExternalState(): void {
    if (!this.video) return;
    if (this.isAdPlaying()) {
      this.video.loop = false;
      this.emit();
      return;
    }
    this.applyPlaybackRate();
    this.syncNativeLoop();
    this.syncRaf();
    this.emit();
  }

  getEffectiveBounds(): { start: number; end: number } {
    const duration = this.getDuration();
    if (this.config.mode === 'full') {
      return { start: 0, end: duration };
    }
    if (duration <= 0) {
      const start = Math.max(0, this.config.startTime);
      const end =
        this.config.endTime !== null
          ? Math.max(start + MIN_SECTION_GAP_SEC, this.config.endTime)
          : 0;
      return { start, end };
    }
    const gap = Math.min(MIN_SECTION_GAP_SEC, duration);
    const start = clamp(this.config.startTime, 0, Math.max(0, duration - gap));
    const end =
      this.config.endTime !== null
        ? clamp(this.config.endTime, Math.min(duration, start + gap), duration)
        : duration;
    return { start, end };
  }

  private restoreVideoState(): void {
    if (!this.video) return;
    this.applyingRate = true;
    try {
      this.video.playbackRate = this.preLoopPlaybackRate || 1;
    } finally {
      this.applyingRate = false;
    }
    this.video.loop = this.prevNativeLoop;
  }

  private syncNativeLoop(): void {
    if (!this.video) return;
    if (!this.config.active) return;
    // Use native <video loop> for infinite full-video loops so backgrounded tabs
    // and MSE streams never fire `ended` and trigger YouTube playlist auto-advance.
    const shouldNativeLoop = !this.isAdPlaying() && this.config.mode === 'full' && this.config.infinite;
    if (this.video.loop !== shouldNativeLoop) {
      this.video.loop = shouldNativeLoop;
    }
  }

  private applyPlaybackRate(): void {
    if (!this.video || this.isAdPlaying()) return;
    if (this.config.active && Math.abs(this.video.playbackRate - this.config.speed) > 0.01) {
      this.applyingRate = true;
      try {
        this.video.playbackRate = this.config.speed;
      } finally {
        this.applyingRate = false;
      }
    }
  }

  private jumpTo(time: number): void {
    if (!this.video || this.isAdPlaying()) return;
    this.lastJumpAt = Date.now();
    this.video.currentTime = time;
  }

  private triggerLoopBoundary(force = false): void {
    if (!this.video || !this.config.active || this.isAdPlaying()) return;
    const now = Date.now();
    const { start, end } = this.getEffectiveBounds();
    const rate = this.video.playbackRate || 1;
    const spanMs = end > start ? ((end - start) / rate) * 1000 : 1000;
    const cooldownMs = force ? 50 : Math.min(350, Math.max(80, spanMs * 0.45));
    if (now - this.lastJumpAt < cooldownMs) return;

    if (this.config.infinite || this.currentRepeat < this.config.repeatCount) {
      this.currentRepeat += 1;
      this.jumpTo(start);
      if (this.video.paused) {
        this.video.play().catch(() => {});
      }
      this.emit();
    } else {
      this.stop();
    }
  }

  private syncRaf = (): void => {
    this.stopRaf();
    if (
      typeof requestAnimationFrame !== 'function' ||
      !this.video ||
      !this.config.active ||
      this.video.paused
    ) {
      return;
    }
    const tick = () => {
      if (!this.video || !this.config.active || this.video.paused) {
        this.rafId = null;
        return;
      }
      if (!this.isAdPlaying() && !this.userScrubbing && !this.video.seeking) {
        const { end } = this.getEffectiveBounds();
        if (end > 0 && this.video.currentTime >= end - 0.05) {
          this.triggerLoopBoundary();
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  };

  private stopRaf = (): void => {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  private handleSeeking = (): void => {
    // Do not snap-back when the user manually seeks, even outside loop bounds.
    // Loop reset only triggers when playback reaches the end boundary.
  };

  private handleRateChange = (): void => {
    if (!this.video || !this.config.active || this.isAdPlaying() || this.applyingRate) return;
    if (Math.abs(this.video.playbackRate - this.config.speed) > 0.01) {
      this.applyPlaybackRate();
    }
  };

  private handleTimeUpdate = (): void => {
    if (!this.video || this.isAdPlaying()) return;
    if (this.config.active && !this.video.paused && !this.video.seeking && !this.userScrubbing) {
      const duration = this.getDuration();
      const { end } = this.getEffectiveBounds();
      const rate = this.video.playbackRate || 1;
      const nearVideoEnd = duration > 0 && end >= duration - 0.35;
      const willContinue = this.config.infinite || this.currentRepeat < this.config.repeatCount;
      const lookahead =
        nearVideoEnd && willContinue
          ? Math.max(0.35, 0.25 * rate)
          : Math.max(0.15, 0.14 * rate);
      if (end > 0 && this.video.currentTime >= end - lookahead) {
        this.triggerLoopBoundary();
        return;
      }
    }
    this.emit();
  };

  private handleEnded = (): void => {
    if (!this.video || !this.config.active || this.isAdPlaying()) return;
    this.triggerLoopBoundary(true);
  };

  private handleMetadata = (): void => {
    if (this.isAdPlaying()) return;
    this.applyPlaybackRate();
    this.syncNativeLoop();
    this.emit();
  };

  private emit(): void {
    const snapshot = {
      config: this.getConfig(),
      currentRepeat: this.currentRepeat,
      currentTime: this.getCurrentTime(),
      duration: this.getDuration(),
    };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
