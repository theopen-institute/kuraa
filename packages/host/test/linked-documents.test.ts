// The workspace's linked documents (0191, linked-documents.ts), found from a file list listed once until its files are
// said to change (0411): a page asks for a document's link every ten seconds, and each asking listed the whole workspace
// three times, a git status each.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from '../src/index.js';
import { FILE_LIST_KEPT_MS, headersKept, linkedBy } from '../src/linked-documents.js';

const linked = (title: string) => `---\ntitle: ${title}\nzotero-note: "note-${title}"\n---\n\nText.\n`;
const byNote = (f: string) => f === 'zotero-note';

describe('the linked documents', () => {
  let dir: string;
  let running: RunningHost | null = null;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-linked-documents-'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    writeFileSync(join(dir, 'a.md'), linked('a'));
  });
  afterEach(async () => {
    vi.useRealTimers();
    await running?.close();
    running = null;
    rmSync(dir, { recursive: true, force: true });
  });

  it('list the workspace once until its files are said to change, or for a while where nothing says', async () => {
    // Not watched, so that only what this test says is said.
    running = await startHost({ dir, watchFiles: false, run: { engines: [], components: [] } });
    const { host } = running;
    const listed = vi.spyOn(host.workspaceFiles, 'list');
    const paths = async () => (await linkedBy(host.workspaceFiles, byNote)).map((d) => d.path);

    // Asked together, and again: one listing.
    expect(await Promise.all([paths(), paths(), paths()])).toEqual([['a.md'], ['a.md'], ['a.md']]);
    expect(await paths()).toEqual(['a.md']);
    expect(listed).toHaveBeenCalledTimes(1);

    // A file made, unsaid: not yet found. Said: found.
    writeFileSync(join(dir, 'b.md'), linked('b'));
    expect(await paths()).toEqual(['a.md']);
    host.filesChanged(['b.md']);
    expect(await paths()).toEqual(['a.md', 'b.md']);
    expect(listed).toHaveBeenCalledTimes(2);

    // A header changed in a file listed already: read again, without listing (each header is kept by its file's stamp).
    writeFileSync(join(dir, 'b.md'), '---\ntitle: b\n---\n\nUnlinked.\n');
    expect(await paths()).toEqual(['a.md']);
    expect(listed).toHaveBeenCalledTimes(2);

    // Nothing said for long enough: listed again, for a change nothing told of.
    writeFileSync(join(dir, 'c.md'), linked('c'));
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + FILE_LIST_KEPT_MS + 1 });
    expect(await paths()).toEqual(['a.md', 'c.md']);
    expect(listed).toHaveBeenCalledTimes(3);
  });

  it('are kept by each host for its files alone, forgotten once a file is gone or its host closes (0613 2H)', async () => {
    running = await startHost({ dir, watchFiles: false, run: { engines: [], components: [] } });
    const { host } = running;
    writeFileSync(join(dir, 'b.md'), linked('b'));
    host.filesChanged(['b.md']);
    expect((await linkedBy(host.workspaceFiles, byNote)).map((d) => d.path)).toEqual(['a.md', 'b.md']);
    expect(headersKept(host.workspaceFiles)).toBe(2);
    // Another workspace's host keeps its own, and its files' are not this one's.
    const other = mkdtempSync(join(tmpdir(), 'kuraa-linked-documents-'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: other });
    writeFileSync(join(other, 'c.md'), linked('c'));
    const second = await startHost({ dir: other, watchFiles: false, run: { engines: [], components: [] } });
    try {
      expect((await linkedBy(second.host.workspaceFiles, byNote)).map((d) => d.path)).toEqual(['c.md']);
      expect(headersKept(second.host.workspaceFiles)).toBe(1);
      expect(headersKept(host.workspaceFiles)).toBe(2);
    } finally {
      await second.close();
      rmSync(other, { recursive: true, force: true });
    }
    expect(headersKept(second.host.workspaceFiles)).toBe(0);
    // A file gone: its header forgotten at the next look.
    unlinkSync(join(dir, 'b.md'));
    host.filesChanged(['b.md']);
    expect((await linkedBy(host.workspaceFiles, byNote)).map((d) => d.path)).toEqual(['a.md']);
    expect(headersKept(host.workspaceFiles)).toBe(1);
    await running.close();
    running = null;
    expect(headersKept(host.workspaceFiles)).toBe(0);
  });
});
