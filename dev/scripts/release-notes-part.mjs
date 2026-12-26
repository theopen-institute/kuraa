// node dev/scripts/release-notes-part.mjs kuraa|notes < notes: a release's notes (0261, in its tag's message) as Kuraa's
// release takes them, or as Kuraa Notes' own release does (0636). Kuraa Notes' are the section headed "## Kuraa Notes"
// (pnpm release drafts it where its apps changed: release-notes.mjs), to the next "## " heading or the compare link;
// Kuraa's are the rest. Either may be empty: Kuraa Notes' release then says only what it was released with, where it is
// released (notes-changed.mjs, 1038: a section with words in it sends it out).
import { Buffer } from 'node:buffer';
import { argv, exit, stderr, stdin, stdout } from 'node:process';
import { resolve } from 'node:path';

export const HEADING = '## Kuraa Notes';

/** Whether `text` has Kuraa Notes' section: which sends it out, whatever changed (1038). */
export const hasNotesPart = (text) => notesPart(text, 'notes') !== '';

/** The part of `text` that `which` ('kuraa' or 'notes') releases with, trimmed, ending in a newline where not empty. */
export function notesPart(text, which) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === HEADING);
  let end = lines.length;
  if (start >= 0) {
    const next = lines.findIndex((l, i) => i > start && (/^## /.test(l) || l.startsWith('**Full Changelog**')));
    if (next >= 0) end = next;
  }
  const part = which === 'notes'
    ? (start >= 0 ? lines.slice(start + 1, end) : [])
    : (start >= 0 ? [...lines.slice(0, start), ...lines.slice(end)] : lines);
  const out = part.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out ? `${out}\n` : '';
}

if (argv[1] && resolve(argv[1]) === import.meta.filename) {
  const which = argv[2];
  if (which !== 'kuraa' && which !== 'notes') {
    stderr.write('release-notes-part: node dev/scripts/release-notes-part.mjs kuraa|notes < notes\n');
    exit(1);
  }
  // Read as it comes: readFileSync(0) fails on a pipe not yet written to (EAGAIN), as GitHub's runner had it (v0.26.5).
  const chunks = [];
  for await (const chunk of stdin) chunks.push(chunk);
  stdout.write(notesPart(Buffer.concat(chunks).toString('utf8'), which));
}
