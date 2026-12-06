// Images, a shown type (0209): which files they are, and how their view zooms and says their size.
import { describe, expect, it } from 'vitest';
import { isShownType, shownTypeFor } from '@kuraa-writer/kernel';
import { imageFile, imageIcon } from '../src/index.js';
import { bytesText, clampZoom, fitZoom, kindOf, MAX_ZOOM, MIN_ZOOM, stepZoom, zoomText } from '../src/view/zoom.js';

describe('the image format', () => {
  it('claims the images a browser draws, by name, in any case, and nothing else', () => {
    for (const p of ['bay.png', 'photos/Bay at dusk.JPG', 'a/b.jpeg', 'x.gif', 'x.webp', 'figure.svg', 'x.AVIF']) expect(imageFile.match(p)).toBe(true);
    // `.png` alone is a hidden file with no extension; HEIC and TIFF are not drawn by every engine; the rest are other files.
    for (const p of ['.png', 'a/.jpg', 'notes.png.md', 'png', 'scan.heic', 'scan.tiff', 'x.bmp', 'paper.pdf', 'x.svgz']) expect(imageFile.match(p)).toBe(false);
  });

  it('is a shown type: no schema, nothing parsed', () => {
    expect(isShownType(imageFile)).toBe(true);
    expect('parse' in imageFile).toBe(false);
    expect(imageFile.mediaType).toBe('image/*');
  });

  it('has an icon of strokes in a 16×16 box', () => {
    expect(imageFile.icon!('bay.png')).toBe(imageIcon);
    for (const d of imageIcon.paths) expect(d).toMatch(/^M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]+$/);
  });

  it('is found for an image among other shown types', () => {
    const pdf = { ...imageFile, id: 'pdf', match: (p: string) => p.endsWith('.pdf') };
    expect(shownTypeFor([pdf, imageFile], 'figures/bay.png')?.id).toBe('image');
    expect(shownTypeFor([pdf, imageFile], 'paper.pdf')?.id).toBe('pdf');
  });
});

describe('zooming an image', () => {
  it('fits it whole, never larger than its own size', () => {
    expect(fitZoom({ width: 4000, height: 3000 }, { width: 800, height: 600 })).toBe(0.2);
    // The narrower side decides.
    expect(fitZoom({ width: 1000, height: 3000 }, { width: 800, height: 600 })).toBe(0.2);
    expect(fitZoom({ width: 200, height: 100 }, { width: 800, height: 600 })).toBe(1);
    // Nothing to measure yet (or an SVG with no size of its own): its own size.
    expect(fitZoom({ width: 0, height: 0 }, { width: 800, height: 600 })).toBe(1);
    expect(fitZoom({ width: 200, height: 100 }, { width: 0, height: 0 })).toBe(1);
  });

  it('steps by a quarter, landing on its own size on the way', () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.8);
    expect(stepZoom(0.9, 1)).toBe(1);
    expect(stepZoom(1.1, -1)).toBe(1);
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(stepZoom(MIN_ZOOM, -1)).toBe(MIN_ZOOM);
    expect(clampZoom(100)).toBe(MAX_ZOOM);
    expect(clampZoom(0)).toBe(MIN_ZOOM);
  });

  it('says its zoom, kind and size as people read them', () => {
    expect(zoomText(1)).toBe('100%');
    expect(zoomText(0.0833)).toBe('8%');
    expect(kindOf('Bay.JPG')).toBe('JPEG');
    expect(kindOf('a.jpeg')).toBe('JPEG');
    expect(kindOf('a.webp')).toBe('WebP');
    expect(kindOf('figure.svg')).toBe('SVG');
    expect(bytesText(840)).toBe('840 bytes');
    expect(bytesText(66 * 1024)).toBe('66 KB');
    expect(bytesText(3.1 * 1024 * 1024)).toBe('3.1 MB');
  });
});
