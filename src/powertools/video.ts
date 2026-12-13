import type { VideoSnapshot } from './types';

export interface AbLoopState {
  start: number | null;
  end: number | null;
}

const abLoop: AbLoopState = { start: null, end: null };
let abListenerAttached = false;

export function clampPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.round(Math.min(16, Math.max(0.1, rate)) * 100) / 100;
}

export function findPrimaryVideo(doc: Document): HTMLVideoElement | null {
  const videos = [...doc.querySelectorAll('video')];
  if (!videos.length) return null;
  return (
    videos.find((v) => !v.paused && v.readyState >= 2) ??
    videos.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] ??
    null
  );
}

function attachAbListener(video: HTMLVideoElement): void {
  if (abListenerAttached) return;
  abListenerAttached = true;
  video.addEventListener('timeupdate', () => {
    if (abLoop.start !== null && abLoop.end !== null && abLoop.end > abLoop.start) {
      if (video.currentTime >= abLoop.end || video.currentTime < abLoop.start - 0.5) {
        video.currentTime = abLoop.start;
      }
    }
  });
}

export function getVideoSnapshot(doc: Document): VideoSnapshot {
  const videos = doc.querySelectorAll('video');
  const v = findPrimaryVideo(doc);
  return {
    count: videos.length,
    playbackRate: v ? v.playbackRate : 1,
    paused: v ? v.paused : true,
    loop: v ? v.loop : false,
    muted: v ? v.muted : false,
    abLoop: { ...abLoop },
    abActive: abLoop.start !== null && abLoop.end !== null && abLoop.end > abLoop.start,
  };
}

export async function controlVideo(
  doc: Document,
  action: string,
  value?: number,
): Promise<{ snapshot: VideoSnapshot; frameDataUrl?: string }> {
  const v = findPrimaryVideo(doc);
  if (!v) throw new Error('No HTML5 <video> element found on this frame.');
  attachAbListener(v);

  let frameDataUrl: string | undefined;
  switch (action) {
    case 'speed': {
      v.playbackRate = clampPlaybackRate(value ?? 1);
      break;
    }
    case 'toggle-play': {
      if (v.paused) await v.play();
      else v.pause();
      break;
    }
    case 'toggle-mute': {
      v.muted = !v.muted;
      break;
    }
    case 'toggle-loop': {
      v.loop = !v.loop;
      break;
    }
    case 'toggle-pip': {
      if (doc.pictureInPictureElement) await doc.exitPictureInPicture();
      else await v.requestPictureInPicture();
      break;
    }
    case 'mark-a': {
      abLoop.start = v.currentTime;
      if (abLoop.end !== null && abLoop.end <= abLoop.start) abLoop.end = null;
      break;
    }
    case 'mark-b': {
      abLoop.end = v.currentTime;
      if (abLoop.start === null || abLoop.end <= abLoop.start)
        abLoop.start = Math.max(0, abLoop.end - 5);
      v.currentTime = abLoop.start;
      break;
    }
    case 'clear-ab': {
      abLoop.start = null;
      abLoop.end = null;
      break;
    }
    case 'capture-frame': {
      if (v.videoWidth === 0 || v.videoHeight === 0)
        throw new Error('Video dimensions are unavailable until playback starts.');
      const canvas = doc.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to acquire 2D canvas context.');
      ctx.drawImage(v, 0, 0, v.videoWidth, v.videoHeight);
      try {
        frameDataUrl = canvas.toDataURL('image/png');
      } catch {
        throw new Error(
          'Cross-origin CORS restrictions prevent reading pixels from this video frame. Use Viewport Screenshot instead.',
        );
      }
      break;
    }
    default:
      throw new Error(`Unknown video action: ${action}`);
  }

  return {
    snapshot: getVideoSnapshot(doc),
    ...(frameDataUrl ? { frameDataUrl } : {}),
  };
}
