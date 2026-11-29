import type { LoopConfig, LoopSettings } from './types';

export const STORAGE_KEY_PREFIX = 'yt_loop_';
export const RECENT_LOOPS_KEY = 'yt_loop_recent_v1';
export const PINNED_LOOPS_KEY = 'yt_loop_pinned_v1';
export const SETTINGS_KEY = 'looptube_settings_v1';
export const MAX_SAVED_LOOPS = 1;
export const MAX_PINNED_LOOPS = 2;

export const DEFAULT_LOOP_SETTINGS: LoopSettings = {
  autoStartConfigured: true,
};

export const DEFAULT_LOOP_CONFIG: LoopConfig = {
  active: false,
  mode: 'full',
  startTime: 0,
  endTime: null,
  infinite: true,
  repeatCount: 3,
  speed: 1,
  autoStart: false,
};

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 2.0;
export const SPEED_STEP = 0.05;
export const MIN_SECTION_GAP_SEC = 0.5;
