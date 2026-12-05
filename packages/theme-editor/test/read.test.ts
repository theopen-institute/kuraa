// What a font file says of itself (0407): read from real fonts, WOFF2 and TrueType, static and variable.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFont } from '../src/read.js';

const ROOT = join(import.meta.dirname, '../../..');
const bytes = (path: string) => {
  const b = readFileSync(join(ROOT, path));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

describe('a font read for what it says of itself', () => {
  it('a WOFF2 named as a font service names its pieces: its family, weight and style from the font', async () => {
    // Fontsource's name says "atkinson"; the font says Atkinson Hyperlegible Mono (its family name ending in a weight).
    expect(await readFont(bytes('packages/client/src/fonts/atkinson-hyperlegible-mono-latin-ext-700-normal.woff2'))).toMatchObject({ family: 'Atkinson Hyperlegible Mono', weight: '700', style: 'normal', variable: false, fixed: true });
    const plex = await readFont(bytes('packages/client/src/fonts/IBMPlexMono-BoldItalic-Latin1.woff2'));
    expect(plex).toMatchObject({ family: 'IBM Plex Mono', weight: '700', style: 'italic', variable: false });
    expect(plex!.codePoints).toContain(0xe9);
  });

  it('a variable font: its weights', async () => {
    expect(await readFont(bytes('packages/client/src/fonts/inter-greek-opsz-italic.woff2'))).toMatchObject({ family: 'Inter', weight: '100 900', style: 'italic', variable: true, fixed: false });
  });

  it('a TrueType font; and none from what is not a font', async () => {
    expect(await readFont(bytes('tests/e2e/fixtures/fonts/KaTeX_Fraktur-Regular.ttf'))).toMatchObject({ family: 'KaTeX Fraktur', weight: '400', style: 'normal' });
    expect(await readFont(new TextEncoder().encode('wOF2 not really').buffer as ArrayBuffer)).toBeNull();
  });
});
