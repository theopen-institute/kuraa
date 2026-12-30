// A file converted into Markdown by pandoc.wasm (decision 0116: importing):
// Word, OpenDocument, RTF, EPUB or HTML in; pandoc's Markdown out, with the
// images it held extracted beside it. pandoc sees only the render's scratch
// folder (the file, copied there by the host, and where it writes), as for
// rendering (0107).
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { extname, join, posix, relative, sep } from 'node:path';
import type { ConvertedComment, ConvertRequest, ConvertResult, RendererContext } from '@kuraa-writer/run-kit';
import { docxHasComments, keepComments, takeComments, threadsIn } from './comments.js';
import { markOdtComments, odtCommentDivs } from './odt-comments.js';
import { editorTables } from './import-tables.js';
import type { Programs } from './programs.js';

/** pandoc's reader for each extension it converts from. */
export const READERS: Record<string, string> = {
  '.docx': 'docx',
  '.odt': 'odt',
  '.rtf': 'rtf',
  '.epub': 'epub',
  '.html': 'html',
  '.htm': 'html',
};

const MAX_LOG = 100_000;

/** Every file under a folder, as paths relative to it ('/'-separated). */
async function filesUnder(dir: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (d: string) => {
    for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile()) out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  await walk(dir);
  return out;
}

export async function convertToMarkdown(ctx: RendererContext, req: ConvertRequest, programs: Programs): Promise<ConvertResult> {
  const ext = extname(req.input).toLowerCase();
  const reader = READERS[ext];
  if (!reader) return { ok: false, message: `${ext || 'This kind of file'} is not one that can be imported.`, log: '' };
  const work = join(ctx.scratch, 'work');
  const out = join(ctx.scratch, 'out');
  const log = join(ctx.scratch, 'convert.log');
  await Promise.all([mkdir(work, { recursive: true }), mkdir(out, { recursive: true })]);
  await writeFile(log, '');
  const bytes = await readFile(req.input);
  // An OpenDocument text's comments, where they are asked for, marked in it before pandoc reads it (1116).
  const marked = req.comments === true && reader === 'odt' ? markOdtComments(bytes) : null;
  await writeFile(join(work, `in${ext}`), marked?.bytes ?? bytes);
  const run = (args: string[]) => programs.pandoc(args, { scratch: ctx.scratch, log, timeLimitMs: ctx.timeLimitMs, signal: ctx.signal });
  const failed = async (r: Awaited<ReturnType<typeof run>>): Promise<ConvertResult | null> => {
    const said = (await readFile(log, 'utf8').catch(() => '')).trim().slice(-MAX_LOG);
    if (r.stopped) return { ok: false, message: r.stopped, log: said };
    if (r.code === 0) return null;
    const last = said.split('\n').filter((l) => l.trim() && !/^\[WARNING\]/.test(l)).at(-1);
    return { ok: false, message: `It could not be read: pandoc: ${last ?? `it stopped with status ${r.code}`}`, log: said };
  };
  ctx.status('Converting…');
  // A Word document's comments, where they are asked for and it has some (0199): read with every change Word
  // tracks, made as if accepted here, each comment marked where it is. Else changes a Word file tracks: as they
  // would read once accepted. Read into pandoc's tree, its tables made ones the editor holds (0683), then written as
  // Markdown.
  const withComments = req.comments === true && reader === 'docx' && docxHasComments(bytes);
  let comments: ConvertedComment[] | undefined;
  const reading = [`/work/in${ext}`, '-f', reader, '-t', 'json', '--extract-media=/out/media', '-o', '/work/doc.json'];
  if (reader === 'docx') reading.push(withComments ? '--track-changes=all' : '--track-changes=accept');
  const no = await failed(await run(reading));
  if (no) return no;
  const doc = JSON.parse(await readFile(join(work, 'doc.json'), 'utf8')) as { blocks: { t: string; c?: unknown }[] };
  if (marked) odtCommentDivs(doc);
  const found = withComments ? keepComments(doc, threadsIn(bytes)) : marked?.comments ?? null;
  doc.blocks = editorTables(doc.blocks);
  await writeFile(join(work, 'doc.json'), JSON.stringify(doc));
  const not = await failed(await run(['/work/doc.json', '-f', 'json', '-t', 'markdown', '--standalone', '--wrap=none', '-o', '/out/out.md']));
  if (not) return not;
  if (found) {
    const taken = takeComments(await readFile(join(out, 'out.md'), 'utf8'), found);
    await writeFile(join(out, 'out.md'), taken.markdown);
    comments = taken.comments;
  }
  const said = (await readFile(log, 'utf8').catch(() => '')).trim().slice(-MAX_LOG);
  const markdown = await readFile(join(out, 'out.md'), 'utf8');
  const media: { name: string; file: string }[] = [];
  for (const rel of await filesUnder(join(out, 'media'))) {
    const file = posix.join('out', 'media', rel);
    if ((await stat(join(ctx.scratch, file))).size > 0) media.push({ name: `/out/media/${rel}`, file });
  }
  return { ok: true, markdown, media, ...(comments ? { comments } : {}), message: 'Converted.', log: said };
}
