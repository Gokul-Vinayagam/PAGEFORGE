export interface SavedTabEntry {
  url: string;
  title: string;
  pinned: boolean;
}

export interface TabSession {
  id: string;
  name: string;
  createdAt: number;
  tabs: SavedTabEntry[];
}

export interface UaOverrideRule {
  id: string;
  domain: string;
  userAgent: string;
  enabled: boolean;
}

export interface PowerToolsDnrPrefs {
  stripTrackingParams: boolean;
  upgradeHttps: boolean;
}

export interface ExtractedLink {
  url: string;
  text: string;
}

export interface ExtractedImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface VideoSnapshot {
  count: number;
  playbackRate: number;
  paused: boolean;
  loop: boolean;
  muted: boolean;
  abLoop: { start: number | null; end: number | null };
  abActive: boolean;
}

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
  devicePixelRatio: number;
}

export const UA_PRESETS: Record<string, string> = {
  'Chrome Windows':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Edge Windows':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  'Firefox Windows':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Chrome Android':
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
