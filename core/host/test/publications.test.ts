// A page published (0268), made from the server's own copy: the document written into a folder of its own for its
// renderer, and nowhere else, whatever its name in the tree says (0966: on a Windows server, a name holding
// backslashes, `..\..\x.md`, one name in a tree, was written outside that folder by `join`).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { insideRender, publishedPage } from '../src/publications.js';
import type { Publication } from '../src/peers/policy.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A host with one document at `path` in its commit `v`, and a renderer that notes each input it is given. */
function hostWith(path: string) {
  const gitDir = mkdtempSync(join(tmpdir(), 'kuraa-publications-'));
  dirs.push(gitDir);
  const inputs: string[] = [];
  const renderer = {
    formats: ['html'],
    unavailable: async () => null,
    render: async (ctx: { scratch: string }, o: { input: string }) => {
      inputs.push(o.input);
      writeFileSync(join(ctx.scratch, 'out.html'), '<p>A</p>');
      return { ok: true, output: 'out.html' };
    },
  };
  const host = {
    git: {
      has: async () => true,
      list: async () => [{ path }],
      fileAt: async (_: string, p: string) => (p === path ? Buffer.from('# A\n') : null),
      gitDir: async () => gitDir,
      commitAt: async () => null,
    },
    log: () => undefined,
    runner: { standaloneFor: () => renderer, renderTimeLimitMs: 10_000 },
    spaceOf: () => null,
    typeFor: () => undefined,
  };
  return { host: host as unknown as Parameters<typeof publishedPage>[0], inputs, gitDir };
}

const pub = (path: string): Publication => ({ id: 'p1', version: 'v', path, space: null }) as unknown as Publication;

describe('a page published', () => {
  it('is rendered from its document, written inside the render\'s own folder', async () => {
    const h = hostWith('notes/a.md');
    const page = await publishedPage(h.host, 'ws', pub('notes/a.md'));
    expect(page).toMatchObject({ html: Buffer.from('<p>A</p>') });
    expect(h.inputs).toHaveLength(1);
    const rel = relative(h.gitDir, h.inputs[0]!);
    expect(rel.startsWith(`..${sep}`)).toBe(false);
    expect(rel.endsWith(join('workspace', 'notes', 'a.md'))).toBe(true);
  });

  it('is not made where its name holds a backslash or a control character, nor anything written for it (0966)', async () => {
    for (const path of ['..\\..\\..\\x.md', 'notes/..\\x.md', 'a\nb.md']) {
      const h = hostWith(path);
      expect(await publishedPage(h.host, 'ws', pub(path)), JSON.stringify(path)).toBeNull();
      expect(h.inputs).toEqual([]);
    }
  });

  it('names a place inside the render\'s folder, or none', () => {
    const root = join(tmpdir(), 'render', 'workspace');
    expect(insideRender(root, 'a/b.md')).toBe(join(root, 'a', 'b.md'));
    for (const path of ['', '/a.md', 'a//b.md', '../a.md', 'a/../../b.md', './a.md', '..\\a.md', 'a\\b.md', 'a\tb.md']) {
      expect(insideRender(root, path), JSON.stringify(path)).toBeNull();
    }
  });
});
