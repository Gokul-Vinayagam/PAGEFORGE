import { test, expect } from '@playwright/test';

test('site modules adapters, outdated diagnostics, video controller, and canvas-to-PDF export work in real Chromium', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/engine.html');

  const result = await page.evaluate(async () => {
    const loadMod = (p: string): Promise<unknown> => import(/* @vite-ignore */ p);
    const { applySiteAdapter, evaluateSiteHealth, restoreSiteAdapter } = (await loadMod(
      '/src/modules/adapters.ts',
    )) as typeof import('../../src/modules/adapters');
    const { defaultSiteModules } = (await loadMod(
      '/src/modules/types.ts',
    )) as typeof import('../../src/modules/types');
    const { controlVideo } = (await loadMod(
      '/src/powertools/video.ts',
    )) as typeof import('../../src/powertools/video');
    const { buildPdfFromJpegs, dataUrlToBytes } = (await loadMod(
      '/src/powertools/pdf.ts',
    )) as typeof import('../../src/powertools/pdf');

    const root = document.createElement('div');
    document.body.appendChild(root);

    // 1. Outdated selector detection on empty page
    const outdatedYt = evaluateSiteHealth('youtube', document);

    // 2. YouTube adapter: promo banner + skip button + active ad mute + restore after ad
    root.innerHTML = `
      <ytd-app>
        <ytd-banner-promo-renderer id="yt-promo">Upgrade</ytd-banner-promo-renderer>
        <div id="movie_player" class="ad-showing">
          <video class="html5-main-video"></video>
          <button class="ytp-skip-ad-button" style="display:inline-block">Skip Ad</button>
        </div>
      </ytd-app>
    `;
    let skipped = false;
    root.querySelector('.ytp-skip-ad-button')?.addEventListener('click', () => {
      skipped = true;
    });
    const ytBase = defaultSiteModules().find((m) => m.id === 'youtube');
    if (!ytBase) throw new Error('Missing YouTube module default.');
    const ytCfg = { ...ytBase, enabled: true, preferredSpeed: 1.5 };
    const ytState = { mutedByAdapter: false, previousMuted: false, appliedSpeed: false };
    const r1 = applySiteAdapter(ytCfg, document, ytState);
    const promoEl = root.querySelector('#yt-promo');
    const vid = root.querySelector('video');
    if (!(promoEl instanceof HTMLElement) || !vid) throw new Error('Fixture DOM missing elements.');
    const promoDisplayDuring = getComputedStyle(promoEl).display;
    const mutedDuringAd = vid.muted;

    root.querySelector('#movie_player')?.classList.remove('ad-showing');
    const r2 = applySiteAdapter(ytCfg, document, ytState);
    const mutedAfterAd = vid.muted;
    const speedAfterAd = vid.playbackRate;

    restoreSiteAdapter(document, ytState);
    const promoRestoredDisplay = promoEl.style.display;

    // 3. Netflix adapter
    root.innerHTML = `
      <div class="watch-video">
        <div data-uia="billboard-row" id="nf-promo">Promo</div>
        <button data-uia="player-skip-intro" style="display:inline-block">Skip</button>
        <video></video>
      </div>
    `;
    const nfBase = defaultSiteModules().find((m) => m.id === 'netflix');
    if (!nfBase) throw new Error('Missing Netflix module default.');
    const nfRes = applySiteAdapter({ ...nfBase, enabled: true }, document, {
      mutedByAdapter: false,
      previousMuted: false,
      appliedSpeed: false,
    });

    // 4. Video controller speed clamp & A-B loop state
    const vc = await controlVideo(document, 'speed', 4.5);
    await controlVideo(document, 'mark-a');

    // 5. Real browser canvas -> JPEG -> PDF bytes
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 120;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Missing 2D context.');
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 200, 120);
    const jpegUrl = c.toDataURL('image/jpeg', 0.9);
    const pdf = buildPdfFromJpegs([
      { jpegBytes: dataUrlToBytes(jpegUrl), width: 200, height: 120 },
    ]);
    const pdfHeader = new TextDecoder('latin1').decode(pdf.slice(0, 8));
    const pdfTail = new TextDecoder('latin1').decode(pdf.slice(-6));

    return {
      outdatedStatus: outdatedYt.status,
      skipped,
      promoDisplayDuring,
      promoRestoredDisplay,
      mutedDuringAd,
      mutedAfterAd,
      speedAfterAd,
      r1Health: r1.health.status,
      r2Hidden: r2.hiddenCount,
      nfHealth: nfRes.health.status,
      nfSkipped: nfRes.clickedSkip,
      vcRate: vc.snapshot.playbackRate,
      pdfHeader,
      pdfTail,
      pdfSize: pdf.byteLength,
    };
  });

  expect(result.outdatedStatus).toBe('outdated');
  expect(result.r1Health).toBe('healthy');
  expect(result.skipped).toBe(true);
  expect(result.promoDisplayDuring).toBe('none');
  expect(result.promoRestoredDisplay).toBe('');
  expect(result.mutedDuringAd).toBe(true);
  expect(result.mutedAfterAd).toBe(false);
  expect(result.speedAfterAd).toBe(1.5);
  expect(result.nfHealth).toBe('healthy');
  expect(result.nfSkipped).toBe(true);
  expect(result.vcRate).toBe(4.5);
  expect(result.pdfHeader).toBe('%PDF-1.4');
  expect(result.pdfTail.trim()).toBe('%%EOF');
  expect(result.pdfSize).toBeGreaterThan(200);
});
