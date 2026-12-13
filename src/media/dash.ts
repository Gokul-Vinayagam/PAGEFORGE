import type { AudioTrack, MediaTrack, ParsedManifest, StreamSegment, StreamVariant } from './types';

function attrMap(tagAttrs: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/giu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tagAttrs)) !== null) {
    const key = m[1] ?? '';
    const val = m[2] !== undefined ? m[2] : (m[3] ?? '');
    out[key] = val.replaceAll('&amp;', '&');
  }
  return out;
}

function tagContents(
  xml: string,
  tagName: string,
): { attrs: Record<string, string>; body: string }[] {
  const out: { attrs: Record<string, string>; body: string }[] = [];
  const re = new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/${tagName}>`, 'giu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    out.push({ attrs: attrMap(m[1] ?? ''), body: m[2] ?? '' });
  }
  return out;
}

function selfClosingOrOpenAttrs(xml: string, tagName: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const re = new RegExp(`<${tagName}\\b([^>]*)/?>`, 'giu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) out.push(attrMap(m[1] ?? ''));
  return out;
}

function firstBaseUrl(xml: string, fallback: string): string {
  const m = /<BaseURL[^>]*>([^<]+)<\/BaseURL>/iu.exec(xml);
  return m?.[1] ? new URL(m[1].trim(), fallback).href : fallback;
}

function expandTemplate(template: string, repId: string, num: number, time: number): string {
  return template
    .replaceAll('$RepresentationID$', repId)
    .replaceAll('$Time$', String(time))
    .replace(/\$Number(?:%0(\d+)d)?\$/gu, (_, pad?: string) =>
      pad ? String(num).padStart(Number(pad), '0') : String(num),
    );
}

function parseIsoDurationSeconds(raw: string | undefined): number {
  if (!raw) return 0;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/iu.exec(raw.trim());
  if (!m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

function buildTemplateTrack(
  tmplAttrs: Record<string, string>,
  tmplBody: string,
  repId: string,
  base: string,
  totalSec: number,
): MediaTrack | undefined {
  const mediaTpl = tmplAttrs.media;
  if (!mediaTpl) return undefined;
  const timescale = Math.max(1, Number(tmplAttrs.timescale ?? '1'));
  const startNumber = Number(tmplAttrs.startNumber ?? '1');
  const initTpl = tmplAttrs.initialization;
  const initUrl = initTpl
    ? new URL(expandTemplate(initTpl, repId, startNumber, 0), base).href
    : undefined;
  const segments: StreamSegment[] = [];

  const timelineS = selfClosingOrOpenAttrs(tmplBody, 'S');
  if (timelineS.length) {
    let time = 0;
    let num = startNumber;
    for (const s of timelineS) {
      if (s.t !== undefined) time = Number(s.t);
      const d = Number(s.d ?? '0');
      const r = Number(s.r ?? '0');
      if (d <= 0) continue;
      const count = r >= 0 ? r + 1 : 1;
      for (let i = 0; i < count && segments.length < 1000; i++) {
        segments.push({
          url: new URL(expandTemplate(mediaTpl, repId, num++, time), base).href,
          duration: d / timescale,
        });
        time += d;
      }
    }
  } else if (tmplAttrs.duration) {
    const dur = Number(tmplAttrs.duration) / timescale;
    const count = dur > 0 && totalSec > 0 ? Math.min(1000, Math.ceil(totalSec / dur)) : 1;
    for (let i = 0; i < count; i++) {
      segments.push({
        url: new URL(expandTemplate(mediaTpl, repId, startNumber + i, 0), base).href,
        duration: dur,
      });
    }
  }
  return { url: base, ...(initUrl ? { initUrl } : {}), segments };
}

export function parseDashMpd(xml: string, masterUrl: string): ParsedManifest {
  if (!/<MPD\b/iu.test(xml)) throw new Error('Invalid DASH MPD manifest (missing <MPD> tag).');
  if (/<ContentProtection\b|cenc:pssh|urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed/iu.test(xml)) {
    return {
      kind: 'dash',
      masterUrl,
      encrypted: true,
      encryptionReason:
        'DRM-protected DASH stream (<ContentProtection>) is refused; PageForge does not bypass DRM.',
      isLive: false,
      variants: [],
      audioTracks: [],
    };
  }

  const mpdAttrs = selfClosingOrOpenAttrs(xml, 'MPD')[0] ?? {};
  const isLive = mpdAttrs.type?.toLowerCase() === 'dynamic';
  const totalSec = parseIsoDurationSeconds(mpdAttrs.mediaPresentationDuration);
  const mpdBase = firstBaseUrl(xml, masterUrl);
  const variants: StreamVariant[] = [];
  const audioTracks: AudioTrack[] = [];

  for (const period of tagContents(xml, 'Period')) {
    const periodBase = firstBaseUrl(period.body, mpdBase);
    for (const adapt of tagContents(period.body, 'AdaptationSet')) {
      const adaptBase = firstBaseUrl(adapt.body, periodBase);
      const adaptContent =
        `${adapt.attrs.contentType ?? ''} ${adapt.attrs.mimeType ?? ''}`.toLowerCase();
      const isAudio = adaptContent.includes('audio');
      const setTmpl = tagContents(adapt.body, 'SegmentTemplate')[0];

      for (const rep of tagContents(adapt.body, 'Representation')) {
        const repId = rep.attrs.id ?? `rep-${variants.length + audioTracks.length + 1}`;
        const repBase = firstBaseUrl(rep.body, adaptBase);
        const bandwidth = rep.attrs.bandwidth ? Number(rep.attrs.bandwidth) : null;
        const width = rep.attrs.width ? Number(rep.attrs.width) : null;
        const height = rep.attrs.height ? Number(rep.attrs.height) : null;
        const codecs = rep.attrs.codecs ?? adapt.attrs.codecs ?? null;
        const mime = rep.attrs.mimeType ?? adapt.attrs.mimeType ?? '';
        const repIsAudio = isAudio || mime.toLowerCase().includes('audio');

        let track: MediaTrack | undefined;
        const repTmpl = tagContents(rep.body, 'SegmentTemplate')[0] ?? setTmpl;
        if (repTmpl) {
          track = buildTemplateTrack(repTmpl.attrs, repTmpl.body, repId, repBase, totalSec);
        } else {
          const segList = tagContents(rep.body, 'SegmentList')[0];
          if (segList) {
            const initAttr = selfClosingOrOpenAttrs(segList.body, 'Initialization')[0];
            const segUrls = selfClosingOrOpenAttrs(segList.body, 'SegmentURL');
            track = {
              url: repBase,
              ...(initAttr?.sourceURL
                ? { initUrl: new URL(initAttr.sourceURL, repBase).href }
                : {}),
              segments: segUrls
                .filter((s) => s.media)
                .map((s) => ({
                  url: new URL(s.media ?? '', repBase).href,
                  duration: 0,
                })),
            };
          } else {
            track = { url: repBase, segments: [{ url: repBase, duration: totalSec }] };
          }
        }

        const kbps = bandwidth ? `${Math.round(bandwidth / 1000)} kbps` : 'Stream';
        if (repIsAudio) {
          audioTracks.push({
            groupId: 'dash-audio',
            name: `${adapt.attrs.lang ?? 'Audio'} (${kbps})`,
            lang: adapt.attrs.lang ?? null,
            url: repBase,
            ...(track ? { track } : {}),
          });
        } else {
          variants.push({
            id: repId,
            url: repBase,
            label: height ? `${height}p (${kbps})` : kbps,
            bandwidth,
            width,
            height,
            codecs,
            audioGroup: 'dash-audio',
            ...(track ? { track } : {}),
          });
        }
      }
    }
  }

  variants.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0));
  return {
    kind: 'dash',
    masterUrl,
    encrypted: false,
    encryptionReason: null,
    isLive,
    variants,
    audioTracks,
  };
}
