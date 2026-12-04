// Links a host resolved, as a pandoc Lua filter (0182), for renderers whose pandoc runs elsewhere (R Markdown):
// run here with the computer's own pandoc, where it has one.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { linksLuaFilter } from '../src/lua-filters.js';

const pandoc = (() => {
  try {
    return /\+lua/.test(execFileSync('pandoc', ['--version'], { encoding: 'utf8' })) ? 'pandoc' : null;
  } catch {
    return null;
  }
})();

describe.skipIf(!pandoc)('links as a pandoc Lua filter', () => {
  it('sends a link to its section, its words alone otherwise, an autolink its title; every other link as it was', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-links-lua-'));
    try {
      const filter = join(dir, 'links.lua');
      writeFileSync(filter, linksLuaFilter({
        'doc:a1': { to: '#kuraa-document-1', text: 'The "Storm"' },
        'doc:b2': { to: null, text: 'The Harbour' },
        'doc:zz': { to: null, text: null },
      }));
      const input = join(dir, 'in.md');
      writeFileSync(input, 'See [doc:a1](doc:a1), the [storm chapter](doc:a1), [doc:b2](doc:b2), [the quay](doc:b2), <doc:a1>, [doc:zz](doc:zz) and a [site](https://example.org).\n');
      // Its lines joined (pandoc wraps them); the words given as they are (no quotes made curly: they are not read as Markdown).
      const html = execFileSync('pandoc', [input, '-t', 'html', `--lua-filter=${filter}`], { encoding: 'utf8' }).replace(/\s+/g, ' ');
      expect(html).toContain('<a href="#kuraa-document-1">The "Storm"</a>');
      expect(html).toContain('the <a href="#kuraa-document-1">storm chapter</a>');
      expect(html).toContain('The Harbour, the quay,');
      expect(html).toMatch(/<a href="#kuraa-document-1"[^>]*>The "Storm"<\/a>, doc:zz and a/);
      expect(html).toContain('<a href="https://example.org">site</a>');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
