// The filter for rendering outside Kuraa (0182): run with the computer's own pandoc, where it has one, on a workspace
// of a few documents.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OUTSIDE_FILTER } from '../src/outsideFilter.js';

const pandoc = (() => {
  try {
    return /\+lua/.test(execFileSync('pandoc', ['--version'], { encoding: 'utf8' }));
  } catch {
    return false;
  }
})();

describe.skipIf(!pandoc)('the filter for rendering outside Kuraa', () => {
  it('finds the workspace’s documents by their ids, and links to their files, titled where the words were the id', () => {
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-outside-'));
    try {
      mkdirSync(join(ws, '.git'), { recursive: true });
      writeFileSync(join(ws, '.git', 'HEAD'), 'ref: refs/heads/main\n');
      mkdirSync(join(ws, 'novel'), { recursive: true });
      mkdirSync(join(ws, 'notes'), { recursive: true });
      writeFileSync(join(ws, 'novel', 'storm.md'), '---\ntitle: "The Storm"\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
      // A document from before 0207: its id by the field's name then.
      writeFileSync(join(ws, 'novel', 'calm.md'), '---\ntitle: Calm\ndocument-id: old0calm\n---\n\nStill.\n');
      writeFileSync(join(ws, 'notes', 'day.md'), '---\ntitle: A day\n---\n\nSee [doc:k7f3q2ab](doc:k7f3q2ab), [the chapter](doc:k7f3q2ab), <doc:k7f3q2ab>, [rain](doc:k7f3q2ab#rain), and [doc:zz](doc:zz). Then <doc:old0calm>.\n');
      const filter = join(ws, 'kuraa-links.lua');
      writeFileSync(filter, OUTSIDE_FILTER);
      const html = execFileSync('pandoc', [join(ws, 'notes', 'day.md'), '-t', 'html', `--lua-filter=${filter}`], { encoding: 'utf8' }).replace(/\s+/g, ' ');
      expect(html).toContain('<a href="../novel/storm.md">The Storm</a>');
      expect(html).toContain('<a href="../novel/storm.md">the chapter</a>');
      expect(html.match(/<a href="\.\.\/novel\/storm\.md"/g)).toHaveLength(3);
      expect(html).toContain('<a href="../novel/storm.md#rain">rain</a>');
      expect(html).toContain('and doc:zz.');
      expect(html).toContain('<a href="../novel/calm.md">Calm</a>');
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});
