// Decision 0181, step 4 on the owner's tablet: the field note rendered as Kuraa renders it, with comments drawn in
// by the reMarkable component's own code (comments.ts; the host's before 0242), sent to Kuraa/Spike by the component. Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/send-commented.ts
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocRenderer, pandocWasm, typstParts } from '../../components/render-pandoc/src/index.ts';
import { withComments } from '../../components/device-remarkable/src/comments.ts';
import { pdfLayout } from '../../components/format-pdf/src/text.ts';
import { remarkableDevice } from '../../components/device-remarkable/src/index.ts';

const HERE = new URL('.', import.meta.url).pathname;
if (!pandocWasm() || !typstParts()) throw new Error('pandoc and Typst are not fetched here.');
const dir = mkdtempSync(join(tmpdir(), 'kuraa-rm-'));
let pdf: Uint8Array;
try {
  const ws = join(dir, 'workspace');
  const scratch = join(dir, 'scratch');
  mkdirSync(ws);
  mkdirSync(scratch);
  writeFileSync(join(ws, 'sample.md'), readFileSync(join(HERE, 'sample.md')));
  const r = await pandocRenderer.render({ scratch, workspace: ws, timeLimitMs: 120_000, signal: new AbortController().signal, log: () => {}, status: () => {}, read: async (p) => readFileSync(join(ws, p)) }, { input: join(ws, 'sample.md'), format: 'pdf' });
  if (!r.ok || !r.output) throw new Error(r.message);
  pdf = new Uint8Array(readFileSync(join(scratch, r.output)));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const drawn = await withComments(pdf, [
  { quote: { exact: 'I never trusted the council' }, by: 'Ana', text: 'Is this the 2019 council, or the new one?', replies: [{ by: 'Ben', text: 'The new one: she moved in 2021.' }] },
  { quote: { exact: 'Nobody came for three days.' }, by: 'Ana', text: 'Three days is in every account. Ελέγξτε τις ημερομηνίες.', replies: [] },
  { quote: { exact: 'the officials were not cruel, only *overwhelmed*' }, by: 'Ben', text: 'هذا مهم جدا', replies: [] },
  { quote: { exact: '**Distrust of institutions**' }, by: 'Li', text: '这个主题很重要 — and a longer comment, so that it wraps over several lines in the margin.', replies: [{ by: 'Ana', text: 'Agreed.' }] },
  { quote: { exact: 'reached the affluent streets first' }, by: 'Ana', text: '', highlightOnly: true, replies: [] },
  { quote: { exact: 'A sentence that is not in this version at all' }, by: 'Ana', text: 'Where did this go?', replies: [] },
  { quote: null, by: 'Ben', text: 'Overall: strong, but the second half needs the dates.', replies: [] },
], (bytes) => pdfLayout(bytes));
mkdirSync(join(HERE, 'out'), { recursive: true });
writeFileSync(join(HERE, 'out', 'with-comments.pdf'), drawn.pdf);
console.log(`in the margin ${drawn.inMargin}, at the end ${drawn.atEnd}`);
if (process.env.SEND === '0') process.exit(0);
const token = readFileSync(join(homedir(), '.config/kuraa-spike/remarkable-token'), 'utf8').trim();
const c = remarkableDevice().open(token, { cacheDir: mkdtempSync(join(tmpdir(), 'kuraa-rm-c-')), log: (m) => console.log('log:', m) });
const now = new Date();
const item = await c.send!.send(drawn.pdf, 'pdf', `A Field Note (with comments) · ${now.getDate()} ${now.toLocaleString('en-GB', { month: 'short' })} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, ['Spike']);
console.log(`sent: ${item.name} in Kuraa/${item.folder.join('/')}`);
c.close();
process.exit(0);
