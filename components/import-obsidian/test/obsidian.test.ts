// Obsidian import (0197): a vault recognised, its notes' links, embeds and
// Obsidian's own Markdown made Kuraa's, planned and written as Import writes them.
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { writePlan } from '@kuraa-writer/import';
import type { SourceEntry } from '@kuraa-writer/import/contract';
import { blockHeadings, callouts, convertNote, planVault, splitProperties, Vault } from '../src/index.js';
import { recognizeVault } from '../src/recognize.js';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF = new TextEncoder().encode('%PDF-1.4');

const DAILY = [
  '---', 'tags: [daily]', '---',
  'Met [[Ada Lovelace|Ada]] about [[Projects/Engine#Design notes]]. ![[diagram.png|300]] and [[report.pdf]].',
  '==Key== point %%hidden%% ^abc123',
  '',
  '> [!warning] Mind the [[Engine]]',
  '> Careful.',
  '> > [!tip]',
  '> > Nested.',
  '',
  '`[[not a link]]` and $a==b$',
  '',
  '```',
  '[[in code]] ==not marked==',
  '```',
  '[[Nowhere]] ![[Engine]]',
  '![[Engine]]',
  'After it.',
].join('\n');

function vault(): Map<string, Uint8Array> {
  const t = new TextEncoder();
  const files: Record<string, string | Uint8Array> = {
    '.obsidian/app.json': '{}',
    '.trash/old.md': 'gone',
    'Daily/2024-01-05.md': DAILY,
    'People/Ada Lovelace.md': '---\ntitle: Ada, Countess of Lovelace\naliases: [Ada]\n---\n# Ada\n\n[back](../Daily/2024-01-05.md)\n',
    'Projects/Engine.md': '## Design notes\n\nGears. See [[#Design notes]].\n',
    'attachments/diagram.png': PNG,
    'attachments/report.pdf': PDF,
    'Library/paper.pdf': PDF,
    'Board.canvas': '{"nodes":[]}',
  };
  return new Map(Object.entries(files).map(([p, v]) => [p, typeof v === 'string' ? t.encode(v) : v]));
}

const ids = () => {
  let n = 0;
  return () => `id${String(++n).padStart(5, '0')}`;
};

describe('finding what a link names, as Obsidian does', () => {
  const v = new Vault(['Daily/Today.md', 'Projects/Engine.md', 'Archive/Engine.md', 'Projects/sub/Notes.md', 'a/img.png', 'b/img.png', 'Projects/img.png']);
  it('by a path from the top or the note, else by name, the nearest first', () => {
    expect(v.resolve('Projects/Engine', 'Daily/Today.md')).toBe('Projects/Engine.md');
    expect(v.resolve('Engine', 'Projects/sub/Notes.md')).toBe('Projects/Engine.md');
    expect(v.resolve('Engine', 'Archive/x.md')).toBe('Archive/Engine.md');
    expect(v.resolve('sub/Notes', 'Daily/Today.md')).toBe('Projects/sub/Notes.md');
    expect(v.resolve('img.png', 'Projects/sub/Notes.md')).toBe('Projects/img.png');
    expect(v.resolve('../Projects/Engine.md', 'Daily/Today.md')).toBe('Projects/Engine.md');
    expect(v.resolve('notes', 'Daily/Today.md')).toBe('Projects/sub/Notes.md');
    // Two as near: the shorter path, then by name.
    expect(v.resolve('Engine', 'Daily/Today.md')).toBe('Archive/Engine.md');
    expect(v.resolve('Nowhere', 'Daily/Today.md')).toBeNull();
  });
});

describe('a note’s Markdown', () => {
  const r = { resolve: (t: string) => (t === 'A' || t === 'A.md' || t === '' ?{ kind: 'note' as const, id: 'k7f3q2', title: 'A' } : t === 'p.png' ? { kind: 'file' as const, name: 'F/p.png', image: true } : null) };
  it('makes links and embeds Kuraa’s', () => {
    expect(convertNote('[[A]], [[A|the a]], [[A#Two Words]], [[A#^blk]], [[#Two Words]]', r).body)
      .toBe('[doc:k7f3q2](doc:k7f3q2), [the a](doc:k7f3q2), [A > Two Words](doc:k7f3q2#two-words), [doc:k7f3q2](doc:k7f3q2), [A > Two Words](doc:k7f3q2#two-words)');
    expect(convertNote('![[p.png|120x80]] ![[p.png|A map]] ![](p.png) [x](A.md#Two%20Words)', r).body)
      .toBe('![](F/p.png){width=120px height=80px} ![A map](F/p.png) ![](F/p.png) [x](doc:k7f3q2#two-words)');
    expect(convertNote('| [[A\\|the a]] |', r).body).toBe('| [the a](doc:k7f3q2) |');
  });
  it('takes a link to a block to the heading it is under (1160)', () => {
    const blocks = blockHeadings('Before. ^top\n\n# One ^one\n\nA line. ^a1\n\n```\n# Not one\ncode ^no\n```\n\n## Two *words*\n\n> A quote.\n\n^q-2');
    expect([...blocks]).toEqual([['one', 'One'], ['a1', 'One'], ['q-2', 'Two *words*']]);
    const to = { resolve: (t: string) => (t === 'A' ? { kind: 'note' as const, id: 'k7f3q2', title: 'A', headingOf: (b: string) => blocks.get(b) ?? null } : null) };
    expect(convertNote('[[A#^q-2]] [[A#^a1|there]] [[A#^top]] [x](A#^a1)', to).body)
      .toBe('[A > Two *words*](doc:k7f3q2#two-words) [there](doc:k7f3q2#one) [doc:k7f3q2](doc:k7f3q2) [x](doc:k7f3q2#one)');
  });
  it('keeps the words of a link to nothing, and says how many', () => {
    expect(convertNote('[[Gone]] [[Gone|g]] ![[gone.png]]', r)).toEqual({ body: 'Gone g gone.png', unresolved: 3, embedded: 0 });
  });
  it('leaves code, math and addresses elsewhere alone', () => {
    const t = '`[[A]]` $x==y$ [site](https://example.org/a.md) [top](#h)\n\n```\n[[A]] %%c%%\n```';
    expect(convertNote(t, r).body).toBe(t);
  });
  it('makes callouts fenced divs, a callout in one too', () => {
    expect(callouts('> [!NOTE]- Read *this*\n> One.\n> > [!tip]\n> > Two.\nAfter.')).toBe(
      ':::: {.callout-note title="Read *this*"}\nOne.\n\n::: {.callout-tip}\nTwo.\n:::\n::::\n\nAfter.',
    );
  });
  it('reads properties, and keeps those it cannot read', () => {
    expect(splitProperties('---\na: 1\n---\nText').fields).toEqual({ a: 1 });
    const bad = splitProperties('---\na: [1\n---\nText');
    expect(bad.bad).toBe(true);
    expect(bad.body).toBe('```yaml\na: [1\n```\n\nText');
  });
});

describe('recognising a vault', () => {
  const entries = (m: Map<string, Uint8Array>, prefix = ''): SourceEntry[] => [...m].map(([path, b]) => ({ path: `${prefix}${path}`, size: b.length, bytes: async () => b }));
  it('takes a .zip of its folder, named by it, without what it hides', () => {
    const r = recognizeVault({ name: 'download', from: 'zip', entries: entries(vault(), 'My Vault/') });
    expect(r && 'files' in r && r.name).toBe('My Vault');
    const paths = r && 'files' in r ? r.files.map((f) => f.path) : [];
    expect(paths).toContain('Daily/2024-01-05.md');
    expect(paths.some((p) => p.startsWith('.'))).toBe(false);
  });
  it('takes one note, and passes over what has none', () => {
    expect(recognizeVault({ name: 'x', from: 'file', entries: entries(new Map([['Idea.md', PNG]])) })).toMatchObject({ name: 'Idea' });
    expect(recognizeVault({ name: 'x', from: 'folder', entries: entries(new Map([['a.png', PNG]])) })).toBeNull();
  });
});

describe('planning a vault', async () => {
  const r = await planVault({ files: vault(), name: 'My Vault', convert: async () => ({ ok: false, message: 'not used' }) }, ids());
  if (!r.ok) throw new Error(r.message);
  const written = writePlan(r.folder, '', []);
  const file = (p: string) => written.files.find((f) => f.path === p);
  const text = (p: string) => file(p)?.text ?? '';
  const header = (p: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text(p))?.[1] ?? '{}') as Record<string, unknown>;
  // Ids in the order of the notes by name: Daily, People, Projects.
  const [daily, ada, engine] = ['id00001', 'id00002', 'id00003'];

  it('keeps the vault’s folders, folders first, and leaves out what it hides and an attachments folder emptied', () => {
    expect(written.root).toBe('My Vault');
    expect(text('My Vault/.kuraa-order')).toMatch(/\nDaily\nLibrary\nPeople\nProjects\nboard\.canvas\n$/);
    expect(written.files.some((f) => /trash|obsidian|attachments/.test(f.path))).toBe(false);
    expect(file('My Vault/Library/paper.pdf')?.bytes).toEqual(PDF);
  });

  it('titles each note by its name or its title, keeping its properties and giving it an id', () => {
    expect(header('My Vault/Daily/2024-01-05.md')).toEqual({ title: '2024-01-05', 'kuraa-document-id': daily, tags: ['daily'] });
    expect(header('My Vault/People/ada-countess-of-lovelace.md')).toEqual({ title: 'Ada, Countess of Lovelace', 'kuraa-document-id': ada, aliases: ['Ada'] });
  });

  it('makes its text Kuraa’s', () => {
    const t = text('My Vault/Daily/2024-01-05.md');
    expect(t).toContain(`Met [Ada](doc:${ada}) about [Engine > Design notes](doc:${engine}#design-notes). ![](2024-01-05.md.files/diagram.png){width=300px} and [report.pdf](2024-01-05.md.files/report.pdf).`);
    expect(t).toContain('[Key]{.mark} point <!--hidden-->\n');
    expect(t).toContain(':::: {.callout-warning title="Mind the Engine"}\nCareful.\n\n::: {.callout-tip}\nNested.\n:::\n::::');
    expect(t).toContain('`[[not a link]]` and $a==b$');
    expect(t).toContain('```\n[[in code]] ==not marked==\n```');
    expect(t).toContain(`Nowhere [doc:${engine}](doc:${engine})\n\n{{< include ../Projects/engine.md >}}\n\nAfter it.`);
    expect(file('My Vault/Daily/2024-01-05.md.files/diagram.png')?.bytes).toEqual(PNG);
    expect(text('My Vault/People/ada-countess-of-lovelace.md')).toContain(`[back](doc:${daily})`);
    expect(text('My Vault/Projects/engine.md')).toContain(`See [Engine > Design notes](doc:${engine}#design-notes).`);
  });

  it('says what it could not bring as it was', () => {
    expect(r.left).toEqual([
      'Board.canvas: kept as a file, not shown in Kuraa',
      '1 link to notes not in the vault (kept as their words)',
      '1 embedded note (![[…]]), made links',
    ]);
  });
});
