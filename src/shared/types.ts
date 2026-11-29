export type LoopMode = 'full' | 'section';

export interface LoopConfig {
  active: boolean;
  mode: LoopMode;
  startTime: number;
  endTime: number | null;
  infinite: boolean;
  repeatCount: number;
  speed: number;
  autoStart?: boolean;
}

export interface SavedLoop {
  id: string;
  label: string;
  mode: LoopMode;
  startTime: number;
  endTime: number | null;
  infinite: boolean;
  repeatCount: number;
  speed: number;
  createdAt: number;
}

export interface VideoLoopData {
  videoId: string;
  title?: string;
  savedLoops: SavedLoop[];
  lastConfig: LoopConfig;
  updatedAt: number;
}

export interface RecentLoopEntry {
  videoId: string;
  title: string;
  summary: string;
  updatedAt: number;
}

export interface LoopStatus {
  videoId: string | null;
  title: string;
  duration: number;
  currentTime: number;
  active: boolean;
  configured: boolean;
  currentRepeat: number;
  config: LoopConfig;
  savedLoops: SavedLoop[];
  isShorts: boolean;
}

export interface LoopSettings {
  autoStartConfigured: boolean;
}

export type RuntimeMessage =
  | { type: 'badgeUpdate'; active: boolean; configured: boolean; label: string }
  | { type: 'getStatus' }
  | { type: 'toggleLoop' }
  | { type: 'openOverlay' }
  | { type: 'stopLoop' }
  | { type: 'updateConfig'; config: Partial<LoopConfig> }
  | { type: 'saveLoop' }
  | { type: 'clearAllSaved' }
  | { type: 'deleteSavedVideo'; videoId: string };
