import type { MediaKind } from './types';

export function classifyMediaResponse(url: string, contentType: string): MediaKind | null {
  const ct = contentType.toLowerCase().split(';')[0]?.trim() ?? '';
  let path: string;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    path = parsed.pathname.toLowerCase();
  } catch {
    return null;
  }
  if (
    ct === 'application/vnd.apple.mpegurl' ||
    ct === 'application/x-mpegurl' ||
    path.endsWith('.m3u8')
  )
    return 'hls';
  if (ct === 'application/dash+xml' || path.endsWith('.mpd')) return 'dash';
  if (
    ct.startsWith('video/') ||
    path.endsWith('.mp4') ||
    path.endsWith('.webm') ||
    path.endsWith('.mov')
  )
    return 'video';
  if (
    ct.startsWith('audio/') ||
    path.endsWith('.mp3') ||
    path.endsWith('.m4a') ||
    path.endsWith('.aac') ||
    path.endsWith('.ogg')
  )
    return 'audio';
  return null;
}
