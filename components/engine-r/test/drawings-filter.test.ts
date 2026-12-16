// Blocks drawn by block renderers (0196, step 12), as a pandoc Lua filter for renderers whose pandoc runs elsewhere
// (R Markdown): run here with the computer's own pandoc, where it has one.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderDrawingText } from '@kuraa-writer/run-kit';
import { drawingsLuaFilter } from '../src/lua-filters.js';

const pandoc = (() => {
  try {
    return /\+lua/.test(execFileSync('pandoc', ['--version'], { encoding: 'utf8' })) ? 'pandoc' : null;
  } catch {
    return null;
  }
})();

describe('a block’s text, as drawings are matched by it', () => {
  it('has its lines’ ends as \\n, and nothing blank at its end', () => {
    expect(renderDrawingText('graph TD\r\n  A-->B\r\n\r\n')).toBe('graph TD\n  A-->B');
  });
});

describe.skipIf(!pandoc)('drawings as a pandoc Lua filter', () => {
  it('puts each drawing in place of the block of its language and text, every other block as it was', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-drawings-lua-'));
    try {
      mkdirSync(join(dir, 'drawings'));
      writeFileSync(join(dir, 'drawings', 'a.svg'), '<svg xmlns="http://www.w3.org/2000/svg" id="kd-a"><rect width="4" height="4"/></svg>');
      const filter = join(dir, 'drawings.lua');
      writeFileSync(filter, drawingsLuaFilter([{ language: 'mermaid', text: 'graph TD\n  A-->B', file: 'drawings/a.svg' }]));
      const input = join(dir, 'in.md');
      writeFileSync(input, '```mermaid\ngraph TD\n  A-->B\n```\n\n```{.Mermaid}\ngraph TD\n  A-->B\n\n```\n\n```mermaid\ngraph TD\n  A-->C\n```\n\n```python\ngraph TD\n  A-->B\n```\n');
      const html = execFileSync('pandoc', [input, '-t', 'html', '--wrap=none', `--lua-filter=${filter}`], { encoding: 'utf8', env: { ...process.env, KURAA_SCRATCH: dir } });
      expect(html.match(new RegExp(`<img src="${dir}/drawings/a.svg" class="kuraa-drawing" />`, 'g'))).toHaveLength(2);
      // The block of another text, and the Python one, as code.
      expect(html.match(/<pre class="sourceCode mermaid">/g)).toHaveLength(1);
      expect(html).toContain('<pre class="sourceCode python">');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
