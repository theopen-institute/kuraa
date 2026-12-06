// Office documents (0219): which files they are, how a browser's keys reach LibreOffice, what LibreOffice's
// callbacks say, tiles as PNGs, and where edits to a file changed elsewhere are kept.
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { isShownType, shownTypeFor } from '@kuraa-writer/kernel';
import { officeFile, officeFormatOf, officeIcon, sheetIcon, slidesIcon } from '../src/index.js';
import { KEY, headersOf, keyInput, rectangle, rectangles } from '../src/engine/protocol.js';
import { encodePng } from '../src/png.js';
import { copyPath } from '../src/service.js';
import hostHalf from '../src/format-component.js';
import sources from '../src/sources.json' with { type: 'json' };

const press = (key: string, code: string, o: Partial<{ shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean; isComposing: boolean }> = {}) =>
  ({ key, code, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...o });

describe('the office format', () => {
  it('claims Word, Excel and PowerPoint files and OpenDocument text, spreadsheets and presentations by name, in any case, and nothing else', () => {
    for (const p of ['report.docx', 'drafts/Chapter 1.ODT', 'a/b.DocX', 'tides.xlsx', 'Tides.ODS', 'talk.pptx', 'talk.odp']) expect(officeFile.match(p)).toBe(true);
    for (const p of ['.docx', 'notes/.odt', 'report.docx.md', 'report.doc', 'old.xls', 'old.ppt', 'data.csv', 'docx']) expect(officeFile.match(p)).toBe(false);
    expect(officeFormatOf('a/Report.DOCX')).toBe('docx');
    expect(officeFormatOf('a/b.odt')).toBe('odt');
    expect(officeFormatOf('a/T.XLSX')).toBe('xlsx');
    expect(officeFormatOf('a/t.ods')).toBe('ods');
    expect(officeFormatOf('a/t.pptx')).toBe('pptx');
    expect(officeFormatOf('a/t.odp')).toBe('odp');
    expect(officeFormatOf('a/b.md')).toBeNull();
  });

  it('shows each kind of document with an icon of its own', () => {
    expect(officeFile.icon!('a/report.odt')).toBe(officeIcon);
    expect(officeFile.icon!('a/tides.xlsx')).toBe(sheetIcon);
    expect(officeFile.icon!('a/tides.ods')).toBe(sheetIcon);
    expect(officeFile.icon!('a/talk.pptx')).toBe(slidesIcon);
    expect(officeFile.icon!('a/talk.odp')).toBe(slidesIcon);
    for (const icon of [officeIcon, sheetIcon, slidesIcon]) for (const d of icon.paths) expect(d).toMatch(/^M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]+$/);
  });

  it('is a shown type (in the standard list after PDFs, as the host test checks)', () => {
    expect(isShownType(officeFile)).toBe(true);
    expect(shownTypeFor([officeFile], 'x/report.docx')?.id).toBe('office');
    for (const d of officeFile.icon!('a.docx')!.paths) expect(d).toMatch(/^M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]+$/);
  });

  it('is served in the host by its host half’s service (0428 §6), which downloads LibreOffice', () => {
    expect(hostHalf.type).toBe(officeFile);
    expect(hostHalf.service.label).toBe('LibreOffice');
    expect(hostHalf.service.downloads?.map((d) => [d.id, d.version])).toEqual([['libreoffice', sources.libreoffice.version]]);
    expect(hostHalf.service.acknowledges?.length).toBeGreaterThan(0);
  });

  it('pins the LibreOffice it builds by the commit its tag names', () => {
    expect(sources.libreoffice.tag).toBe(`libreoffice-${sources.libreoffice.version}`);
    expect(sources.libreoffice.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(sources.libreoffice.release).toBe(`libreoffice-v${sources.libreoffice.version}-kuraa`);
  });
});

describe('keys, as LibreOffice takes them', () => {
  it('types a character with the key it was typed on', () => {
    expect(keyInput(press('a', 'KeyA'), 'down', false)).toEqual({ kind: 'key', type: 'down', charCode: 97, keyCode: KEY.A });
    expect(keyInput(press('A', 'KeyA', { shiftKey: true }), 'down', false)).toEqual({ kind: 'key', type: 'down', charCode: 65, keyCode: KEY.A | KEY.SHIFT });
    expect(keyInput(press('é', 'KeyE', { altKey: true }), 'down', true)!.charCode).toBe(0xe9);
    expect(keyInput(press('7', 'Digit7'), 'up', false)).toEqual({ kind: 'key', type: 'up', charCode: 55, keyCode: KEY.NUM0 + 7 });
  });

  it('gives a shortcut no character, ⌘ on a Mac and Ctrl elsewhere being MOD1, by where the key is', () => {
    expect(keyInput(press('b', 'KeyB', { metaKey: true }), 'down', true)).toEqual({ kind: 'key', type: 'down', charCode: 0, keyCode: (KEY.A + 1) | KEY.MOD1 });
    expect(keyInput(press('b', 'KeyB', { ctrlKey: true }), 'down', false)!.keyCode).toBe((KEY.A + 1) | KEY.MOD1);
    // A layout that makes the key something else (Dvorak's x on the B key's place): still where it is.
    expect(keyInput(press('x', 'KeyB', { metaKey: true }), 'down', true)!.keyCode).toBe((KEY.A + 1) | KEY.MOD1);
    expect(keyInput(press('b', 'KeyB', { ctrlKey: true }), 'down', true)!.keyCode).toBe((KEY.A + 1) | KEY.MOD3);
  });

  it('names the keys that type nothing', () => {
    expect(keyInput(press('Enter', 'Enter'), 'down', false)).toEqual({ kind: 'key', type: 'down', charCode: 13, keyCode: KEY.RETURN });
    expect(keyInput(press('Backspace', 'Backspace'), 'down', false)).toEqual({ kind: 'key', type: 'down', charCode: 0, keyCode: KEY.BACKSPACE });
    expect(keyInput(press('ArrowLeft', 'ArrowLeft', { shiftKey: true }), 'down', false)!.keyCode).toBe(KEY.LEFT | KEY.SHIFT);
    expect(keyInput(press('F2', 'F2'), 'down', false)!.keyCode).toBe(KEY.F1 + 1);
    expect(keyInput(press(' ', 'Space'), 'down', false)).toEqual({ kind: 'key', type: 'down', charCode: 32, keyCode: KEY.SPACE });
  });

  it('leaves out a modifier alone and what an input method is composing', () => {
    for (const k of ['Shift', 'Meta', 'Control', 'Alt', 'Dead']) expect(keyInput(press(k, k), 'down', true)).toBeNull();
    expect(keyInput(press('a', 'KeyA', { isComposing: true }), 'down', false)).toBeNull();
  });
});

describe("LibreOffice's rectangles", () => {
  it('reads one, and several, in twips', () => {
    expect(rectangle('1418, 1418, 0, 276')).toEqual({ x: 1418, y: 1418, w: 0, h: 276 });
    expect(rectangle('EMPTY')).toBeNull();
    expect(rectangle('1, 2, 3')).toBeNull();
    expect(rectangles('10, 20, 30, 40; 50, 60, 70, 80')).toEqual([{ x: 10, y: 20, w: 30, h: 40 }, { x: 50, y: 60, w: 70, h: 80 }]);
    expect(rectangles('')).toEqual([]);
  });
});

describe('tiles as PNGs', () => {
  it('encodes RGBA rows that decode to the same pixels', () => {
    const w = 3, h = 2;
    const px = new Uint8Array(w * h * 4).map((_, i) => (i * 37) % 256);
    const png = Buffer.from(encodePng(px, w, h));
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(w);
    expect(png.readUInt32BE(20)).toBe(h);
    // IDAT: inflate it and undo each row's filter.
    const at = png.indexOf('IDAT') - 4;
    const raw = inflateSync(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const filter = raw[y * (w * 4 + 1)]!;
      for (let x = 0; x < w * 4; x++) {
        const v = raw[y * (w * 4 + 1) + 1 + x]!;
        out[y * w * 4 + x] = filter === 2 && y > 0 ? (v + out[(y - 1) * w * 4 + x]!) & 0xff : v;
      }
    }
    expect([...out]).toEqual([...px]);
    expect(png.subarray(-8, -4).toString('ascii')).toBe('IEND');
  });
});

describe('edits to a file changed elsewhere', () => {
  it('are kept beside it, under the first free name', async () => {
    expect(await copyPath('a/report.docx', '2026-12-01', () => true)).toBe('a/report (edited 2026-12-01).docx');
    const taken = new Set(['a/report (edited 2026-12-01).docx']);
    expect(await copyPath('a/report.docx', '2026-12-01', (p) => !taken.has(p))).toBe('a/report (edited 2026-12-01 2).docx');
    expect(await copyPath('notes.odt', '2026-12-01', async () => true)).toBe('notes (edited 2026-12-01).odt');
  });
});

describe("a spreadsheet's headers", () => {
  it("are read from LibreOffice's JSON: each row's and column's far edge and its label", () => {
    const h = headersOf({ rows: [{ size: '0', text: '0' }, { size: 255, text: '1' }, { size: '510', text: '2' }], columns: [{ size: 0, text: '0' }, { size: 1275, text: 'A' }], other: 1 });
    expect(h).toEqual({ rows: [{ size: 0, text: '0' }, { size: 255, text: '1' }, { size: 510, text: '2' }], columns: [{ size: 0, text: '0' }, { size: 1275, text: 'A' }] });
  });

  it('leave out what is not a size, and are empty where there are none', () => {
    expect(headersOf({ rows: [{ size: 'x', text: '1' }, { size: 17 }] })).toEqual({ rows: [{ size: 17, text: '' }], columns: [] });
    expect(headersOf(null)).toEqual({ rows: [], columns: [] });
    expect(headersOf({ rows: 'no' })).toEqual({ rows: [], columns: [] });
  });
});
