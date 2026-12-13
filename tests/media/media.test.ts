import { describe, expect, it, vi } from 'vitest';
import { parseDashMpd } from '../../src/media/dash';
import { parseHlsMasterOrMedia, parseHlsMediaPlaylist } from '../../src/media/hls';
import { classifyRemuxMode, fetchTrackSegments } from '../../src/media/remux';
import { classifyMediaResponse } from '../../src/media/detect';

describe('HLS and DASH parsers and DRM refusal', () => {
  it('parses HLS master variants sorted by bandwidth and resolves audio groups', () => {
    const master = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aac",NAME="English",LANGUAGE="en",URI="audio/en.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.42e01e",AUDIO="aac"
low/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=1280x720,CODECS="avc1.4d401f",AUDIO="aac"
hd/index.m3u8
`;
    const parsed = parseHlsMasterOrMedia(master, 'https://cdn.example/video/master.m3u8');
    expect(parsed.encrypted).toBe(false);
    expect(parsed.variants.map((v) => v.height)).toEqual([720, 360]);
    expect(parsed.variants[0]?.url).toBe('https://cdn.example/video/hd/index.m3u8');
    expect(parsed.audioTracks[0]?.url).toBe('https://cdn.example/video/audio/en.m3u8');
  });

  it('parses HLS media playlist byte ranges and fMP4 map init URI', () => {
    const media = `#EXTM3U
#EXT-X-KEY:METHOD=NONE
#EXT-X-MAP:URI="init.mp4"
#EXT-X-BYTERANGE:1024@0
#EXTINF:4.0,
media.mp4
#EXT-X-BYTERANGE:2048
#EXTINF:3.5,
media.mp4
#EXT-X-ENDLIST
`;
    const res = parseHlsMediaPlaylist(media, 'https://cdn.example/streams/list.m3u8');
    expect(res.encrypted).toBe(false);
    expect(res.isLive).toBe(false);
    expect(res.track.initUrl).toBe('https://cdn.example/streams/init.mp4');
    expect(res.track.segments[0]?.byteRange).toEqual({ offset: 0, length: 1024 });
    expect(res.track.segments[1]?.byteRange).toEqual({ offset: 1024, length: 2048 });
  });

  it('explicitly refuses AES-128 and SAMPLE-AES HLS manifests', () => {
    const aes = `#EXTM3U
#EXT-X-KEY:METHOD=AES-128,URI="https://keys.example/key"
#EXTINF:5.0,
seg1.ts
`;
    const parsed = parseHlsMasterOrMedia(aes, 'https://cdn.example/encrypted.m3u8');
    expect(parsed.encrypted).toBe(true);
    expect(parsed.encryptionReason).toContain('refused');
    expect(parsed.variants).toEqual([]);

    const masterEnc = `#EXTM3U
#EXT-X-SESSION-KEY:METHOD=SAMPLE-AES,URI="skd://fairplay"
#EXT-X-STREAM-INF:BANDWIDTH=1200000
hd.m3u8
`;
    expect(parseHlsMasterOrMedia(masterEnc, 'https://cdn.example/m.m3u8').encrypted).toBe(true);
  });

  it('parses unencrypted DASH MPD SegmentTemplate timelines and refuses ContentProtection', () => {
    const mpd = `<?xml version="1.0"?>
<MPD type="static" mediaPresentationDuration="PT12S">
  <Period>
    <AdaptationSet contentType="video" mimeType="video/mp4">
      <Representation id="v720" bandwidth="1500000" width="1280" height="720" codecs="avc1.4d401f">
        <SegmentTemplate timescale="1000" initialization="init-$RepresentationID$.mp4" media="chunk-$RepresentationID$-$Number%03d$.m4s" startNumber="1">
          <SegmentTimeline>
            <S t="0" d="4000" r="2" />
          </SegmentTimeline>
        </SegmentTemplate>
      </Representation>
    </AdaptationSet>
    <AdaptationSet contentType="audio" lang="en" mimeType="audio/mp4">
      <Representation id="a128" bandwidth="128000" codecs="mp4a.40.2">
        <SegmentList>
          <Initialization sourceURL="audio-init.mp4" />
          <SegmentURL media="audio-1.m4s" />
        </SegmentList>
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;
    const parsed = parseDashMpd(mpd, 'https://cdn.example/dash/manifest.mpd');
    expect(parsed.encrypted).toBe(false);
    expect(parsed.variants[0]?.track?.initUrl).toBe('https://cdn.example/dash/init-v720.mp4');
    expect(parsed.variants[0]?.track?.segments.map((s) => s.url)).toEqual([
      'https://cdn.example/dash/chunk-v720-001.m4s',
      'https://cdn.example/dash/chunk-v720-002.m4s',
      'https://cdn.example/dash/chunk-v720-003.m4s',
    ]);
    expect(parsed.audioTracks[0]?.track?.segments[0]?.url).toBe(
      'https://cdn.example/dash/audio-1.m4s',
    );

    const drmMpd = `<MPD><Period><AdaptationSet><ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"/><Representation id="1"/></AdaptationSet></Period></MPD>`;
    const blocked = parseDashMpd(drmMpd, 'https://cdn.example/drm.mpd');
    expect(blocked.encrypted).toBe(true);
    expect(blocked.encryptionReason).toContain('DRM');
    expect(blocked.variants).toEqual([]);
  });
});

describe('media detection classification and bounded remux helpers', () => {
  it('classifies HTTP media MIME types and extensions without inspecting headers/cookies', () => {
    expect(classifyMediaResponse('https://cdn.example/live/master.m3u8?t=1', 'text/plain')).toBe(
      'hls',
    );
    expect(classifyMediaResponse('https://cdn.example/manifest', 'application/dash+xml')).toBe(
      'dash',
    );
    expect(classifyMediaResponse('https://cdn.example/clip.mp4', 'video/mp4')).toBe('video');
    expect(classifyMediaResponse('https://cdn.example/track.mp3', 'audio/mpeg')).toBe('audio');
    expect(classifyMediaResponse('https://cdn.example/index.html', 'text/html')).toBeNull();
    expect(classifyMediaResponse('chrome-extension://abc/video.mp4', 'video/mp4')).toBeNull();
  });

  it('detects MPEG-TS vs fMP4 remux mode from container header', () => {
    const tsBuf = new Uint8Array([0x47, 0x40, 0x00, 0x10]).buffer;
    const mp4Buf = new Uint8Array([0x00, 0x00, 0x00, 0x18]).buffer;
    expect(classifyRemuxMode(false, false, false, tsBuf)).toBe('remux-ts');
    expect(classifyRemuxMode(false, false, false, mp4Buf)).toBe('remux-fmp4');
    expect(classifyRemuxMode(true, true, false, mp4Buf)).toBe('remux-av');
    expect(classifyRemuxMode(false, false, true)).toBe('remux-audio');
  });

  it('rejects oversized streams exceeding byte or segment limits before allocating unbounded memory', async () => {
    const manySegments = Array.from({ length: 12 }, (_, i) => ({
      url: `https://cdn.example/s${i}.ts`,
      duration: 1,
    }));
    await expect(
      fetchTrackSegments(
        { url: 'https://cdn.example/p.m3u8', segments: manySegments },
        { maxBytes: 1024, maxSegments: 5, concurrency: 2 },
      ),
    ).rejects.toThrow(/5-segment limit/);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array(600), { status: 200 })),
    );
    await expect(
      fetchTrackSegments(
        {
          url: 'https://cdn.example/p.m3u8',
          segments: [
            { url: 'https://cdn.example/s1.ts', duration: 1 },
            { url: 'https://cdn.example/s2.ts', duration: 1 },
          ],
        },
        { maxBytes: 1000, maxSegments: 10, concurrency: 1 },
      ),
    ).rejects.toThrow(/memory limit/);
    vi.unstubAllGlobals();
  });
});
