export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

const enc = new TextEncoder();

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  return out;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const idx = dataUrl.indexOf(',');
  if (idx === -1) throw new Error('Invalid image data URL.');
  const b64 = dataUrl.slice(idx + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Pure-TS %PDF-1.4 builder wrapping JPEG raster captures into valid PDF pages
 * with exact xref byte offsets (zero external dependencies).
 */
export function buildPdfFromJpegs(pages: PdfJpegPage[]): Uint8Array {
  if (!pages.length) throw new Error('At least one page image is required to build a PDF.');

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const push = (bytes: Uint8Array): void => {
    chunks.push(bytes);
    cursor += bytes.byteLength;
  };
  const pushStr = (s: string): void => push(enc.encode(s));

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object 1: Catalog, Object 2: Pages. Each page uses 3 objects: Page, Content, Image XObject.
  const pageObjIds: number[] = [];
  const writeObj = (id: number, body: Uint8Array[]): void => {
    offsets[id] = cursor;
    pushStr(`${id} 0 obj\n`);
    for (const part of body) push(part);
    pushStr('\nendobj\n');
  };

  let nextId = 3;
  const deferredPages: {
    pageId: number;
    contentId: number;
    imageId: number;
    page: PdfJpegPage;
  }[] = [];

  for (const page of pages) {
    if (page.width <= 0 || page.height <= 0 || page.jpegBytes.byteLength === 0)
      throw new Error('Invalid PDF page dimensions or JPEG payload.');
    const pageId = nextId++;
    const contentId = nextId++;
    const imageId = nextId++;
    pageObjIds.push(pageId);
    deferredPages.push({ pageId, contentId, imageId, page });
  }

  writeObj(1, [enc.encode('<< /Type /Catalog /Pages 2 0 R >>')]);
  writeObj(2, [
    enc.encode(
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    ),
  ]);

  for (const item of deferredPages) {
    // Convert pixels to PDF points at 72 dpi capped reasonably while preserving aspect ratio.
    const wPt = Math.max(1, Math.round((item.page.width * 72) / 96));
    const hPt = Math.max(1, Math.round((item.page.height * 72) / 96));
    const contentStream = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);

    writeObj(item.pageId, [
      enc.encode(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${item.imageId} 0 R >> >> /Contents ${item.contentId} 0 R >>`,
      ),
    ]);
    writeObj(item.contentId, [
      enc.encode(`<< /Length ${contentBytes.byteLength} >>\nstream\n`),
      contentBytes,
      enc.encode('\nendstream'),
    ]);
    writeObj(item.imageId, [
      enc.encode(
        `<< /Type /XObject /Subtype /Image /Width ${item.page.width} /Height ${item.page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${item.page.jpegBytes.byteLength} >>\nstream\n`,
      ),
      item.page.jpegBytes,
      enc.encode('\nendstream'),
    ]);
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${nextId}\n0000000000 65535 f \n`);
  for (let id = 1; id < nextId; id++) {
    const off = offsets[id] ?? 0;
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return concatBytes(chunks);
}
