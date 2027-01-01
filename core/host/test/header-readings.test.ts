// What documents' headers were read as, kept between starts (1157): given back for the same text alone, by the same
// version alone, written when the files are listed and only where something changed.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { HeaderReadings } from '../src/header-readings.js';

const DOC = '---\ntitle: The harbour\nkeywords: [boats, fog]\n---\n\nBoats.\n';

describe('what headers were read as, kept between starts', () => {
  let dir: string;
  const made = (version = '1.0.0', recalled: [string, unknown][] = []) => {
    const type = { ...md, header: { ...md.header!, recall: (text: string, fields: Record<string, unknown>) => void recalled.push([text, fields]) } };
    return new HeaderReadings({ version: () => version, typeFor: (p) => (p.endsWith('.md') ? type : undefined), log: () => undefined });
  };
  beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'kuraa-headers-'))));
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('gives each back at the next start, and nothing to another version', async () => {
    const file = join(dir, 'headers.json');
    const first = made();
    await first.load(file);
    first.note('a.md', DOC, md);
    first.note('plain.md', 'No header.\n', md);
    first.note('odd.md', '---\nscore: .nan\n---\n\nText.\n', md);
    await first.write(new Set(['a.md', 'plain.md', 'odd.md']));

    const again: [string, unknown][] = [];
    await made('1.0.0', again).load(file);
    expect(again).toEqual([['---\ntitle: The harbour\nkeywords: [boats, fog]\n---\n\n', { title: 'The harbour', keywords: ['boats', 'fog'] }]]);
    const newer: [string, unknown][] = [];
    await made('1.0.1', newer).load(file);
    expect(newer).toEqual([]);
  });

  it('lets go of files no longer there, and writes nothing where nothing changed', async () => {
    const file = join(dir, 'headers.json');
    const first = made();
    await first.load(file);
    first.note('a.md', DOC, md);
    first.note('b.md', DOC, md);
    await first.write(new Set(['a.md']));
    expect(Object.keys((JSON.parse(await readFile(file, 'utf8')) as { headers: object }).headers)).toEqual(['a.md']);
    await rm(file);
    first.note('a.md', `${DOC}More.\n`, md);
    await first.write();
    await expect(readFile(file)).rejects.toThrow();
  });

  it('answers for the title and the fields without the YAML being read', () => {
    const text = '---\ntitle: Never read\n---\n\n';
    md.header!.recall!(text, { title: 'Given back' });
    expect(md.header!.title!.read(`${text}Text.\n`)).toBe('Given back');
    expect(md.header!.read(text)).toEqual({ title: 'Given back' });
  });
});
