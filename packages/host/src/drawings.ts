// Blocks' drawings, kept for renders (0196, §8, step 12). A block renderer draws in the page; the page sends what it
// drew in Kuraa's own light theme, and the host checks it again (as the page did: @kuraa/editor-kit/drawing) and keeps
// it, by the block's language and text alone, in .git/kuraa/drawings. A render puts each block that has one in place
// of the block (renders.ts); one no page has drawn since it last changed is its text, the render saying so.
//
// Any page with the workspace's access may send one, as any may render: what it sends is checked to be data, and it
// could have written the block's text, or an image, as well. The latest sent for a text is kept. What renders have not
// used for longest goes, past MAX_KEPT.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkDrawing } from '@kuraa/editor-kit/drawing';
import { BLOCK_LANGUAGE, drawingText } from '@kuraa/editor-kit';

/** The most drawings a workspace keeps. */
const MAX_KEPT = 2000;

/** What is said of a drawing besides it: by what, and when. */
interface DrawingMeta {
  language: string;
  renderer: string;
  version: string;
  at: string;
}

/** A drawing sent to be kept. */
export interface DrawingSent {
  language: string;
  text: string;
  renderer: string;
  version: string;
  svg: string;
}

export class Drawings {
  /** The languages drawings have been kept for: the blocks a render says are not drawn. */
  private languages: Set<string> | null = null;
  private writes = Promise.resolve();

  constructor(private readonly dir: string) {}

  private key(language: string, text: string): string {
    return createHash('sha256').update(JSON.stringify([language, drawingText(text)])).digest('hex').slice(0, 40);
  }

  /** A drawing kept, checked again first; else why not. */
  async keep(d: DrawingSent): Promise<{ kept: true } | { problem: string }> {
    const language = d.language.toLowerCase();
    if (!BLOCK_LANGUAGE.test(language)) return { problem: `"${d.language}" is not a block's language` };
    const checked = checkDrawing(d.svg, null);
    if ('problem' in checked) return { problem: `The drawing is not kept: ${checked.problem}.` };
    const key = this.key(language, d.text);
    const meta: DrawingMeta = { language, renderer: d.renderer, version: d.version, at: new Date().toISOString() };
    const run = this.writes.then(async () => {
      await mkdir(this.dir, { recursive: true });
      const file = join(this.dir, `${key}.svg`);
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, checked.svg);
      await rename(tmp, file);
      await writeFile(join(this.dir, `${key}.json`), JSON.stringify(meta));
      const known = await this.known();
      if (!known.has(language)) {
        known.add(language);
        await writeFile(join(this.dir, 'languages.json'), JSON.stringify([...known]));
      }
      await this.prune();
    });
    this.writes = run.catch(() => undefined);
    await run;
    return { kept: true };
  }

  /** The languages drawings have been kept for here. */
  async known(): Promise<Set<string>> {
    if (!this.languages) {
      try {
        const v = JSON.parse(await readFile(join(this.dir, 'languages.json'), 'utf8')) as unknown;
        this.languages = new Set(Array.isArray(v) ? v.filter((l): l is string => typeof l === 'string' && BLOCK_LANGUAGE.test(l)) : []);
      } catch {
        this.languages = new Set();
      }
    }
    return this.languages;
  }

  /** The drawing kept for a block, its file, if there is one (and marked used now). */
  async find(language: string, text: string): Promise<string | null> {
    const file = join(this.dir, `${this.key(language.toLowerCase(), text)}.svg`);
    const st = await stat(file).catch(() => null);
    if (!st?.isFile()) return null;
    const now = new Date();
    await utimes(file, now, now).catch(() => undefined);
    return file;
  }

  /** Those least used lately taken away, past MAX_KEPT. */
  private async prune(): Promise<void> {
    const names = (await readdir(this.dir).catch(() => [] as string[])).filter((n) => n.endsWith('.svg'));
    if (names.length <= MAX_KEPT) return;
    const dated = await Promise.all(names.map(async (n) => ({ n, t: (await stat(join(this.dir, n)).catch(() => null))?.mtimeMs ?? 0 })));
    dated.sort((a, b) => a.t - b.t);
    for (const { n } of dated.slice(0, names.length - MAX_KEPT)) {
      await rm(join(this.dir, n), { force: true });
      await rm(join(this.dir, n.replace(/\.svg$/, '.json')), { force: true });
    }
  }
}

/**
 * The fenced blocks of a Markdown document: each with its info string (as written after the fence) and its text,
 * the fence's indent taken from each line, as pandoc reads them. Blocks in a quote are not found.
 */
export function fencedBlocks(text: string): { info: string; text: string }[] {
  const out: { info: string; text: string }[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const open = /^([ \t]*)(`{3,}|~{3,})(.*)$/.exec(lines[i]!);
    if (!open) continue;
    const [, indent, fence, info] = open as unknown as [string, string, string, string];
    if (fence[0] === '`' && info.includes('`')) continue;
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const close = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(lines[j]!);
      if (close && close[1]![0] === fence[0] && close[1]!.length >= fence.length) break;
      const line = lines[j]!;
      let cut = 0;
      while (cut < indent.length && cut < line.length && (line[cut] === ' ' || line[cut] === '\t')) cut++;
      body.push(line.slice(cut));
    }
    out.push({ info: info.trim(), text: body.join('\n') });
    i = j;
  }
  return out;
}
