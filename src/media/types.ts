export type MediaKind = 'hls' | 'dash' | 'video' | 'audio' | 'segment';

export const MAX_REMUX_BYTES = 256 * 1024 * 1024;
export const MAX_MEDIA_SEGMENTS = 1000;

export interface DetectedMedia {
  id: string;
  tabId: number;
  url: string;
  mime: string;
  kind: MediaKind;
  size: number | null;
  filename: string;
  pageOrigin: string;
  detectedAt: number;
}

export interface StreamSegment {
  url: string;
  duration: number;
  byteRange?: { offset: number; length: number };
}

export interface MediaTrack {
  url: string;
  initUrl?: string;
  segments: StreamSegment[];
}

export interface StreamVariant {
  id: string;
  url: string;
  label: string;
  bandwidth: number | null;
  width: number | null;
  height: number | null;
  codecs: string | null;
  audioGroup: string | null;
  track?: MediaTrack;
}

export interface AudioTrack {
  groupId: string;
  name: string;
  lang: string | null;
  url: string;
  track?: MediaTrack;
}

export interface ParsedManifest {
  kind: 'hls' | 'dash';
  masterUrl: string;
  encrypted: boolean;
  encryptionReason: string | null;
  isLive: boolean;
  variants: StreamVariant[];
  audioTracks: AudioTrack[];
}
