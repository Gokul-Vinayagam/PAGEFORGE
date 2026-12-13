import type { AudioTrack, MediaTrack, ParsedManifest, StreamSegment, StreamVariant } from './types';

function resolveUri(uri: string, base: string): string {
  return new URL(uri.trim(), base).href;
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([A-Z0-9-]+)=("([^"]*)"|[^,]*)/giu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const key = (m[1] ?? '').toUpperCase();
    const val = m[3] !== undefined ? m[3] : (m[2] ?? '').trim();
    attrs[key] = val;
  }
  return attrs;
}

function parseByteRange(
  raw: string,
  lastEnd: number,
): { offset: number; length: number } | undefined {
  const m = /^(\d+)(?:@(\d+))?$/u.exec(raw.trim());
  if (!m) return undefined;
  const length = Number(m[1]);
  const offset = m[2] !== undefined ? Number(m[2]) : lastEnd;
  if (!Number.isSafeInteger(length) || !Number.isSafeInteger(offset) || length <= 0 || offset < 0)
    return undefined;
  return { offset, length };
}

export function parseHlsMediaPlaylist(
  text: string,
  playlistUrl: string,
): { encrypted: boolean; encryptionReason: string | null; isLive: boolean; track: MediaTrack } {
  const lines = text.split(/\r?\n/u).map((l) => l.trim());
  if (!lines.some((l) => l.startsWith('#EXTM3U')))
    throw new Error('Invalid HLS playlist (missing #EXTM3U header).');

  let encrypted = false;
  let encryptionReason: string | null = null;
  let isLive = true;
  let initUrl: string | undefined;
  const segments: StreamSegment[] = [];
  let nextDuration = 0;
  let nextByteRange: { offset: number; length: number } | undefined;
  let lastByteEnd = 0;

  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#EXT-X-KEY:') || line.startsWith('#EXT-X-SESSION-KEY:')) {
      const attrs = parseAttrs(line.slice(line.indexOf(':') + 1));
      const method = (attrs.METHOD ?? 'AES-128').toUpperCase();
      if (method !== 'NONE') {
        encrypted = true;
        encryptionReason = `Encrypted HLS stream (METHOD=${method}) is refused; PageForge does not decrypt or bypass DRM/encrypted streams.`;
      }
      continue;
    }
    if (line.startsWith('#EXT-X-MAP:')) {
      const attrs = parseAttrs(line.slice(11));
      if (attrs.URI) initUrl = resolveUri(attrs.URI, playlistUrl);
      continue;
    }
    if (line.startsWith('#EXT-X-BYTERANGE:')) {
      nextByteRange = parseByteRange(line.slice(17), lastByteEnd);
      if (nextByteRange) lastByteEnd = nextByteRange.offset + nextByteRange.length;
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const dur = Number.parseFloat(line.slice(8).split(',')[0] ?? '0');
      nextDuration = Number.isFinite(dur) ? dur : 0;
      continue;
    }
    if (line === '#EXT-X-ENDLIST') {
      isLive = false;
      continue;
    }
    if (line.startsWith('#')) continue;
    segments.push({
      url: resolveUri(line, playlistUrl),
      duration: nextDuration,
      ...(nextByteRange ? { byteRange: nextByteRange } : {}),
    });
    nextDuration = 0;
    nextByteRange = undefined;
  }

  return {
    encrypted,
    encryptionReason,
    isLive,
    track: { url: playlistUrl, ...(initUrl ? { initUrl } : {}), segments },
  };
}

export function parseHlsMasterOrMedia(text: string, masterUrl: string): ParsedManifest {
  const lines = text.split(/\r?\n/u).map((l) => l.trim());
  if (!lines.some((l) => l.startsWith('#EXTM3U')))
    throw new Error('Invalid HLS manifest (missing #EXTM3U header).');

  if (!lines.some((l) => l.startsWith('#EXT-X-STREAM-INF:'))) {
    const media = parseHlsMediaPlaylist(text, masterUrl);
    return {
      kind: 'hls',
      masterUrl,
      encrypted: media.encrypted,
      encryptionReason: media.encryptionReason,
      isLive: media.isLive,
      variants: media.encrypted
        ? []
        : [
            {
              id: 'default',
              url: masterUrl,
              label: `Direct stream (${media.track.segments.length} segments)`,
              bandwidth: null,
              width: null,
              height: null,
              codecs: null,
              audioGroup: null,
              track: media.track,
            },
          ],
      audioTracks: [],
    };
  }

  let encrypted = false;
  let encryptionReason: string | null = null;
  const variants: StreamVariant[] = [];
  const audioTracks: AudioTrack[] = [];
  let pendingAttrs: Record<string, string> | null = null;

  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#EXT-X-SESSION-KEY:') || line.startsWith('#EXT-X-KEY:')) {
      const attrs = parseAttrs(line.slice(line.indexOf(':') + 1));
      const method = (attrs.METHOD ?? 'AES-128').toUpperCase();
      if (method !== 'NONE') {
        encrypted = true;
        encryptionReason = `Encrypted HLS master manifest (METHOD=${method}) is refused; PageForge does not bypass DRM/encryption.`;
      }
      continue;
    }
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttrs(line.slice(13));
      if (attrs.TYPE === 'AUDIO' && attrs.URI && attrs['GROUP-ID']) {
        audioTracks.push({
          groupId: attrs['GROUP-ID'],
          name: attrs.NAME || attrs.LANGUAGE || 'Audio',
          lang: attrs.LANGUAGE ?? null,
          url: resolveUri(attrs.URI, masterUrl),
        });
      }
      continue;
    }
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      pendingAttrs = parseAttrs(line.slice(18));
      continue;
    }
    if (line.startsWith('#')) continue;
    if (pendingAttrs) {
      const bandwidth = pendingAttrs.BANDWIDTH ? Number(pendingAttrs.BANDWIDTH) : null;
      const resMatch = /^(\d+)x(\d+)$/u.exec(pendingAttrs.RESOLUTION ?? '');
      const width = resMatch ? Number(resMatch[1]) : null;
      const height = resMatch ? Number(resMatch[2]) : null;
      const codecs = pendingAttrs.CODECS ?? null;
      const url = resolveUri(line, masterUrl);
      const kbps = bandwidth ? `${Math.round(bandwidth / 1000)} kbps` : 'Unknown bitrate';
      variants.push({
        id: `v-${variants.length + 1}`,
        url,
        label: height ? `${height}p (${kbps})` : kbps,
        bandwidth: Number.isFinite(bandwidth) ? bandwidth : null,
        width,
        height,
        codecs,
        audioGroup: pendingAttrs.AUDIO ?? null,
      });
      pendingAttrs = null;
    }
  }

  variants.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0));
  return {
    kind: 'hls',
    masterUrl,
    encrypted,
    encryptionReason,
    isLive: false,
    variants: encrypted ? [] : variants,
    audioTracks: encrypted ? [] : audioTracks,
  };
}
