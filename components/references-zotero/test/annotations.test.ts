// Annotations on a PDF kept at Zotero (0251), against Zotero as fake-zotero.ts has it, which does what 0251's spike
// found Zotero itself doing: a key the client gives with version 0 made once and refused (412) where it exists, a
// change or deletion only at its version, what was deleted listed since a version.
import { readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pdfFile } from '@kuraa-writer/format-pdf';
import type { DeviceHighlight, DeviceInk, PdfMarkWrite, ReferenceLibrary, ShownGlyphPage } from '@kuraa-writer/references/contract';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { ZoteroLibrary } from '../src/index.js';
import { keyFor, nearestColour, sortIndex } from '../src/annotations.js';
import { drawMark } from '../src/pdf-marks.js';
import { article, FakeZotero } from './fake-zotero.js';

const LIB = 'users/4242';
let z: FakeZotero;
let lib: ReferenceLibrary;
const noWait = async () => undefined;

const PDF = new Uint8Array(readFileSync(new URL('../../../core/host/test/fixtures/field-note.pdf', import.meta.url)));
const MARKS = JSON.parse(readFileSync(new URL('../../../core/host/test/fixtures/field-note-marks.json', import.meta.url), 'utf8')) as (DeviceHighlight | DeviceInk)[];

/** The tablet's highlight 0251's spike matched to one made in Zotero on the same words, and an underline, as the Devices feature gives them (0298, step 5). */
let sequence: PdfMarkWrite;
let underline: PdfMarkWrite;
/** What Zotero is sent of each: as pdf-marks.ts draws it (pdf-marks.test.ts: as Zotero's reader draws one). */
const drawn = (w: PdfMarkWrite) => drawMark(w)!;

beforeAll(async () => {
  const [glyphs] = (await pdfFile.glyphs!(PDF)) as [ShownGlyphPage];
  const mark = (suffix: string) => MARKS.find((m) => m.id.endsWith(suffix))!;
  sequence = { from: 'urn:kuraa:remarkable:doc:page:23', page: 0, glyphs, mark: mark(':23') };
  underline = { from: 'urn:kuraa:remarkable:doc:page:25', page: 0, glyphs, mark: mark(':25') };
});

beforeEach(async () => {
  z = new FakeZotero();
  z.access = { library: true, notes: true, write: true };
  z.put(LIB, { key: 'ITEM0001', itemType: 'report', csl: article('Kuraa', 2026, 'A Field Note on Flooded Councils') });
  z.put(LIB, { key: 'ATTACH01', itemType: 'attachment', parentItem: 'ITEM0001', linkMode: 'imported_file', contentType: 'application/pdf', filename: 'field-note.pdf', md5: '1c08439ab2b8d3f9ef6e8ec502e28883' });
  lib = new ZoteroLibrary(z.key, LIB, { cacheDir: await mkdtemp(join(tmpdir(), 'kuraa-zotero-')), log: () => undefined, type: () => pandocMarkdown }, { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
});

describe('a mark’s key, colour and order, as Zotero writes them (0251)', () => {
  it('makes the same key of the same mark, eight of Zotero’s characters', () => {
    expect(keyFor(sequence.from)).toBe(keyFor(sequence.from));
    expect(keyFor(sequence.from)).not.toBe(keyFor(underline.from));
    expect(keyFor(sequence.from)).toMatch(/^[23456789ABCDEFGHIJKLMNPQRSTUVWXYZ]{8}$/);
  });

  it('takes the nearest of Zotero’s eight colours for a highlight', () => {
    // The tablet's yellow and green, as reMarkable shows them.
    expect(nearestColour('#f2d300')).toBe('#ffd400');
    expect(nearestColour('#3faa4f')).toBe('#5fb236');
    expect(nearestColour('#2f6fd6')).toBe('#2ea8e5');
    expect(nearestColour('not a colour')).toBe('#ffd400');
  });

  it('writes its place in the page’s order as Zotero does: page, offset, top', () => {
    expect(sortIndex(drawn(sequence))).toBe('00000|000946|00415');
  });
});

describe('annotations on a PDF kept at Zotero (0251)', () => {
  it('finds an attachment by its file’s MD5, from the copy', async () => {
    await lib.update();
    expect(await lib.fileByHash!('1C08439AB2B8D3F9EF6E8EC502E28883')).toEqual({ item: `http://zotero.org/${LIB}/items/ITEM0001`, key: 'ATTACH01' });
    expect(await lib.fileByHash!('00000000000000000000000000000000')).toBeNull();
    // Its MD5 among the item's files, too.
    expect((await lib.item(`http://zotero.org/${LIB}/items/ITEM0001`))?.files?.[0]?.md5).toBe('1c08439ab2b8d3f9ef6e8ec502e28883');
  });

  it('makes each from its mark, with the key the mark gives, version 0, a write token, and no comment or tags', async () => {
    const out = await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }, { mark: underline }]);
    // Each with the colour Zotero keeps: the nearest of its eight for a highlight, as drawn for ink.
    expect(out).toEqual([{ id: keyFor(sequence.from), version: expect.any(Number), colour: '#5fb236' }, { id: keyFor(underline.from), version: expect.any(Number), colour: '#000000' }]);
    const sent = z.posted.at(-1)!;
    expect(sent.token).toMatch(/^[0-9a-f]{32}$/);
    expect(sent.objects[0]).toEqual({
      key: keyFor(sequence.from), version: 0, itemType: 'annotation', parentItem: 'ATTACH01', annotationComment: '', tags: [],
      annotationType: 'highlight', annotationColor: '#5fb236', annotationText: 'described the same sequence:', annotationPageLabel: '1',
      annotationSortIndex: '00000|000946|00415', annotationPosition: JSON.stringify({ pageIndex: 0, rects: drawn(sequence).rects }),
    });
    // Ink: its paths and width, its colour as drawn.
    expect(sent.objects[1]).toMatchObject({ annotationType: 'ink', annotationColor: '#000000', annotationPosition: JSON.stringify({ pageIndex: 0, width: drawn(underline).width, paths: drawn(underline).paths }) });
    expect(sent.objects[1]).not.toHaveProperty('annotationText');
    // As Zotero then lists them.
    const listed = await lib.annotations!('ATTACH01');
    expect(listed.map((a) => [a.id, a.kind, a.page, a.colour, a.comment, a.text])).toEqual([
      [keyFor(sequence.from), 'highlight', 0, '#5fb236', '', 'described the same sequence:'],
      [keyFor(underline.from), 'ink', 0, '#000000', '', undefined],
    ]);
    // Where each lies, to be drawn over its page (1118).
    expect(listed.map((a) => a.rects ?? null)).toEqual([drawn(sequence).rects, null]);
    expect([listed[1]!.paths, listed[1]!.width]).toEqual([drawn(underline).paths, drawn(underline).width]);
  });

  it('makes nothing twice: written again from anywhere, each is there already, at its version', async () => {
    const [first] = await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }]);
    const again = await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }]);
    expect(again).toEqual([{ exists: { id: keyFor(sequence.from), version: (first as { version: number }).version } }]);
    expect(await lib.annotations!('ATTACH01')).toHaveLength(1);
  });

  it('changes one only at the version it was sent at, never its comment or tags; says when it changed there or is gone', async () => {
    const [made] = (await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }])) as [{ id: string; version: number }];
    // Its text changed on the tablet to words the page does not have (drawn by the tablet's boxes, elsewhere), its colour Zotero's.
    const moved: PdfMarkWrite = { ...sequence, mark: { ...(sequence.mark as DeviceHighlight), text: 'words this page does not have' }, keepColour: true };
    const [changed] = await lib.writeAnnotations!('ATTACH01', [{ mark: moved, version: made.version }]);
    expect(changed).toEqual({ id: made.id, version: expect.any(Number) });
    const fields = z.patched.at(-1)!.fields!;
    expect(fields.annotationPosition).toBe(JSON.stringify({ pageIndex: 0, rects: drawn(moved).rects }));
    expect(drawn(moved).rects).not.toEqual(drawn(sequence).rects);
    // Its colour kept: Zotero's left as it is; and never a comment.
    expect(Object.keys(fields)).not.toContain('annotationColor');
    expect(Object.keys(fields)).not.toContain('annotationComment');
    // Sent again at the old version (someone changed it in Zotero since): refused, nothing written.
    expect(await lib.writeAnnotations!('ATTACH01', [{ mark: moved, version: made.version }])).toEqual([{ changed: true }]);
    // Deleted in Zotero: gone.
    z.remove(LIB, made.id);
    expect(await lib.writeAnnotations!('ATTACH01', [{ mark: moved, version: (changed as { version: number }).version }])).toEqual([{ gone: true }]);
  });

  it('deletes one only at its version: else changed, or gone already', async () => {
    const [made] = (await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }])) as [{ id: string; version: number }];
    z.put(LIB, { ...z.libraries.get(LIB)!.get(made.id)!, annotation: { ...z.libraries.get(LIB)!.get(made.id)!.annotation, annotationComment: 'mine' } });
    expect(await lib.deleteAnnotation!(made.id, made.version)).toBe('changed');
    const now = z.libraries.get(LIB)!.get(made.id)!.version;
    expect(await lib.deleteAnnotation!(made.id, now)).toBe('deleted');
    expect(await lib.deleteAnnotation!(made.id, now)).toBe('gone');
  });

  it('lists what was deleted in Zotero since a version, and the version to ask from next', async () => {
    const [made] = (await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }, { mark: underline }])) as [{ id: string; version: number }];
    const since = z.version;
    z.remove(LIB, made.id);
    const d = await lib.deleted!(since);
    expect(d).toEqual({ ids: [made.id], version: z.version });
    expect((await lib.deleted!(d.version)).ids).toEqual([]);
  });

  it('sends a write a gateway lost again, with the same token, and makes it once', async () => {
    z.refusals.push({ status: 502 });
    const out = await lib.writeAnnotations!('ATTACH01', [{ mark: sequence }]);
    expect(out).toEqual([{ id: keyFor(sequence.from), version: expect.any(Number), colour: '#5fb236' }]);
    expect(await lib.annotations!('ATTACH01')).toHaveLength(1);
  });

  it('refuses, in words, a mark that says nowhere on the page it lies', async () => {
    const { rects: _r, ...nowhere } = sequence.mark as DeviceHighlight;
    expect(await lib.writeAnnotations!('ATTACH01', [{ mark: { ...sequence, mark: nowhere } }])).toEqual([{ failed: expect.stringMatching(/nowhere/) }]);
    expect(z.posted).toHaveLength(0);
  });

  it('says in words where the key may not write', async () => {
    z.access = { library: true, notes: true, write: false };
    await expect(lib.writeAnnotations!('ATTACH01', [{ mark: sequence }])).rejects.toThrow(/write access/);
  });
});
