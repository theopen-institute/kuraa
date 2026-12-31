// What a device offers to do (0368): read from what another device says, bounded; remembered between runs; this
// host's own, from what it can do now; and who could do what this device cannot, in words.
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STATE_FOLDERS } from '../src/base/stateFolder.js';
import { heardOffers, readOffers as readBy, sameOffers } from '../src/peers/offers.js';
import { HintsStore } from '../src/peers/hints.js';
import { ago, chunkHolding, whoCould } from '../src/offers.js';
import { readRenderOffer, renderOffers, rendersTo } from '../src/render-work.js';
import { readRunOffer, runOffers, runs } from '../src/run-work.js';
import type { Runner } from '../src/runner.js';
import { rmarkdown } from '@kuraa-writer/format-rmarkdown';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';

const KEY = 'ab'.repeat(32);
const runsR = { work: 'run', engines: [{ id: 'r', label: 'R', handles: ['R'] }], environment: { id: 'podman', label: 'in a Podman container' }, for: 'own' };
const rendersMd = { work: 'render', extensions: ['.MD', 'md', '.markdown'], formats: ['html', 'pdf'], code: false, for: 'members' };

/** As this host reads them, by its kinds of work (device-work.ts). */
const readOffers = (v: unknown) => readBy(v, [{ kind: 'render', readOffer: readRenderOffer }, { kind: 'run', readOffer: readRunOffer }]);
/** What this host offers, of its kinds in turn. */
const offersHere = async (r: Runner) => [...(await renderOffers(r, { render: 'nobody', run: 'nobody' })), ...(await runOffers(r, 'nobody'))];

describe('offers another device says', () => {
  it('are taken as known kinds, their words bounded, anything else left out', () => {
    expect(readOffers([runsR, rendersMd])).toEqual([
      { work: 'run', engines: [{ id: 'r', label: 'R', handles: ['r'] }], environment: { id: 'podman', label: 'in a Podman container' }, for: 'own' },
      // An extension without its dot is no extension.
      { work: 'render', extensions: ['.md', '.markdown'], formats: ['html', 'pdf'], code: false, for: 'members' },
    ]);
    // Never thrown on: odd things said offer nothing.
    expect(readOffers('everything')).toEqual([]);
    expect(readOffers([null, 3, { work: 'mine bitcoin' }, { work: 'run', engines: [], environment: { id: 'x', label: 'y' } }, { work: 'render', extensions: ['.md'], formats: [] }])).toEqual([]);
    // Keeping the whole history (0756): said as it is, anything else it says left out.
    expect(readOffers([{ work: 'keep', for: 'members', all: 'of it' }])).toEqual([{ work: 'keep' }]);
    expect(readOffers([{ work: 'letGo', versions: 12 }])).toEqual([{ work: 'letGo' }]);
    // For whom: nobody, unless it says one of the two others.
    expect(readOffers([{ ...runsR, for: 'everyone on earth' }])[0]).toMatchObject({ for: 'nobody' });
    // At most sixteen offers, and long words left out.
    expect(readOffers(Array.from({ length: 40 }, () => rendersMd))).toHaveLength(16);
    expect(readOffers([{ ...rendersMd, formats: ['x'.repeat(100), 'pdf'] }])[0]).toMatchObject({ formats: ['pdf'] });
  });

  it('are kept bounded, whatever their kind, until their kind reads them (1000 M4)', () => {
    expect(heardOffers([{ work: 'mine bitcoin', much: true }, runsR, null, { work: '' }, 'x', { work: 'big', said: 'x'.repeat(70_000) }])).toEqual([{ work: 'mine bitcoin', much: true }, runsR]);
    // One nested too deep to be written again is none, not a failure.
    const deep = JSON.parse(`{"work":"run","engines":${'['.repeat(200_000)}${']'.repeat(200_000)}}`) as unknown;
    expect(heardOffers([deep, rendersMd])).toEqual([rendersMd]);
  });

  it('say what they render and run', () => {
    const o = readOffers([runsR, rendersMd]);
    expect(rendersTo(o, '.MD', 'pdf')).toBe(true);
    expect(rendersTo(o, '.md', 'docx')).toBe(false);
    expect(runs(o, 'R')).toBe(true);
    expect(runs(o, 'python')).toBe(false);
    expect(sameOffers(o, readOffers([runsR, rendersMd]))).toBe(true);
    expect(sameOffers(o, [])).toBe(false);
  });
});

describe('offers remembered', () => {
  it('are kept between runs, with when, and read back bounded', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-offers-'));
    for (const f of STATE_FOLDERS) mkdirSync(join(dir, f));
    try {
      const store = new HintsStore({ stateDir: () => dir, log: () => undefined, dht: () => undefined, isServerDevice: () => false, dialThisComputer: () => false });
      await store.read();
      store.noteOffers(KEY, [runsR]);
      const at = store.data.offers[KEY]!.at;
      await store.flush();
      const again = new HintsStore({ stateDir: () => dir, log: () => undefined, dht: () => undefined, isServerDevice: () => false, dialThisComputer: () => false });
      await again.read();
      expect(again.data.offers[KEY]).toEqual({ offers: [runsR], at });
      // What the file says is taken as a device's word would be: a key that is none, and offers that name no kind, left out.
      writeFileSync(join(dir, 'shared', 'hints.json'), JSON.stringify({ offers: { 'not a key': { offers: [runsR], at: 1 }, [KEY]: { offers: [{ of: 'nonsense' }, rendersMd], at: 2 } } }));
      await again.read();
      expect(again.data.offers).toEqual({ [KEY]: { offers: [rendersMd], at: 2 } });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// 0970: any member's hello had every device add the DHT node it named, any IPv4 address (this computer's, its network's),
// to the DHT shared by every workspace of the process.
describe('where a server says it takes connections', () => {
  it('is told as changed only where it did (1088): your settings’ list says it too', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-hints-'));
    try {
      const store = new HintsStore({ stateDir: () => dir, log: () => undefined, dht: () => undefined, isServerDevice: () => true, dialThisComputer: () => false });
      const hello = (tcp?: string[]) => ({ type: 'hello', ...(tcp ? { tcp } : {}) }) as unknown as Parameters<HintsStore['noteHints']>[1];
      const said = [hello(['203.0.113.5:4100']), hello(['203.0.113.5:4100']), hello(), hello(['203.0.113.6:4100']), hello([])].map((h) => store.noteHints(KEY, h));
      expect(said).toEqual([true, false, false, true, true]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a DHT node another device names', () => {
  it('is started from only where a server names it, at an address this device would dial a member’s word to', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-hints-'));
    const server = 'cd'.repeat(32);
    try {
      const added: { host: string; port: number }[] = [];
      const store = new HintsStore({ stateDir: () => dir, log: () => undefined, dht: () => ({ toArray: () => added, addNode: (n: { host: string; port: number }) => void added.push(n) }), isServerDevice: (k) => k === server, dialThisComputer: () => false });
      const hello = (dht: string) => ({ type: 'hello', dht }) as unknown as Parameters<HintsStore['noteHints']>[1];
      store.noteHints(KEY, hello('127.0.0.1:49737'));
      store.noteHints(KEY, hello('8.8.8.8:49737'));
      store.noteHints(server, hello('0.0.0.0:49737'));
      store.noteHints(server, hello('224.0.0.1:49737'));
      store.noteHints(server, hello('8.8.4.4:49737'));
      // Said in every hello, and kept once (1130): dht-rpc keeps the same address again each time it is given.
      store.noteHints(server, hello('8.8.4.4:49737'));
      await new Promise((r) => setTimeout(r, 50));
      expect(added).toEqual([{ host: '8.8.4.4', port: 49737 }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // 0977: a server's word could have every device start the process's DHT from this computer's own loopback.
  it('is not started from at this computer’s own address, unless the node may (tests, a server on the same computer)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-hints-'));
    const server = 'cd'.repeat(32);
    try {
      const startFrom = async (dialThisComputer: boolean) => {
        const added: { host: string; port: number }[] = [];
        const store = new HintsStore({ stateDir: () => dir, log: () => undefined, dht: () => ({ toArray: () => added, addNode: (n: { host: string; port: number }) => void added.push(n) }), isServerDevice: (k) => k === server, dialThisComputer: () => dialThisComputer });
        store.noteHints(server, ({ type: 'hello', dht: '127.0.0.1:49737' }) as unknown as Parameters<HintsStore['noteHints']>[1]);
        await new Promise((r) => setTimeout(r, 50));
        return added;
      };
      expect(await startFrom(false)).toEqual([]);
      expect(await startFrom(true)).toEqual([{ host: '127.0.0.1', port: 49737 }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('what this host offers', () => {
  /** A runner as offersHere reads it: renderers with no environment; code on or off; where it runs there or not, sandboxed or not. */
  const runner = (o: { code: boolean; available?: boolean; sandboxed?: boolean; noTypst?: boolean }) => ({
    standaloneRenderers: [{ extensions: ['.md'], formats: ['html', 'pdf'], unavailable: async (f: string) => (o.noTypst && f === 'pdf' ? 'no Typst' : null) }],
    enabled: o.code,
    engineRenderers: o.code ? [{ renderer: { extensions: ['.Rmd'], formats: ['html', 'pdf'] } }] : [],
    describe: async () => ({
      enabled: o.code,
      engines: o.code ? [{ id: 'r', label: 'R', handles: ['r'], packages: true }] : [],
      allowInstalls: false,
      environment: o.code ? { id: 'podman', label: 'in a Podman container', sandboxed: o.sandboxed ?? true, available: o.available ?? true, message: '' } : null,
    }),
  }) as unknown as Runner;

  it('is what it can do now, for nobody yet', async () => {
    expect(await offersHere(runner({ code: false, noTypst: true }))).toEqual([{ work: 'render', extensions: ['.md'], formats: ['html'], code: false, for: 'nobody' }]);
    expect(await offersHere(runner({ code: true }))).toEqual([
      { work: 'render', extensions: ['.md'], formats: ['html', 'pdf'], code: false, for: 'nobody' },
      { work: 'render', extensions: ['.rmd'], formats: ['html', 'pdf'], code: true, for: 'nobody' },
      { work: 'run', engines: [{ id: 'r', label: 'R', handles: ['r'] }], environment: { id: 'podman', label: 'in a Podman container' }, for: 'nobody' },
    ]);
  });

  it('runs code only where that place is there now, and sandboxed', async () => {
    const codeless = [{ work: 'render', extensions: ['.md'], formats: ['html', 'pdf'], code: false, for: 'nobody' }];
    expect(await offersHere(runner({ code: true, available: false }))).toEqual(codeless);
    expect(await offersHere(runner({ code: true, sandboxed: false }))).toEqual(codeless);
  });
});

describe('who could', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  it('names the first device, whether it is online, and how many others could', () => {
    expect(whoCould([], 'run R')).toBeNull();
    expect(whoCould([{ name: 'Mac mini', online: true, lastSeen: now }], 'run R', now)).toBe('Mac mini can run R, and is online.');
    expect(whoCould([{ name: 'Mac mini', online: false, lastSeen: now - 3 * 3600_000 }, { name: 'laptop', online: false, lastSeen: null }], 'render this to PDF', now))
      .toBe('Mac mini can render this to PDF; it was last online 3 hours ago. So could one other device.');
    expect(whoCould([{ name: 'Mac mini', online: false, lastSeen: null }], 'run R', now)).toBe('Mac mini can run R, when it is online.');
  });
  it('says how long ago in words', () => {
    expect(ago(now - 30_000, now)).toBe('a moment ago');
    expect(ago(now - 25 * 60_000, now)).toBe('25 minutes ago');
    expect(ago(now - 5 * 3600_000, now)).toBe('5 hours ago');
    expect(ago(now - 3 * 86400_000, now)).toBe('3 days ago');
  });
});

describe('code a document holds', () => {
  const doc = [
    '# Counts', '', '```{r count, echo = FALSE}', 'x <- 41', 'x + 1', '```', '',
    '````{python}', 'print(1)', '```', 'still python', '````', '',
    '```r', 'not a chunk', '```', '',
  ].join('\n');

  it('is a whole chunk of the language, its header given back', () => {
    expect(chunkHolding(rmarkdown, doc, 'r', 'x <- 41\nx + 1', false)).toBe('r count, echo = FALSE');
    expect(chunkHolding(rmarkdown, doc, 'R', 'x <- 41\nx + 1\n', false)).toBe('r count, echo = FALSE');
    expect(chunkHolding(rmarkdown, doc.replace(/\n/g, '\r\n'), 'r', 'x <- 41\nx + 1', false)).toBe('r count, echo = FALSE');
    // A longer fence closed only by one as long: what is inside a shorter one is the chunk's.
    expect(chunkHolding(rmarkdown, doc, 'python', 'print(1)\n```\nstill python', false)).toBe('python');
  });

  it('is a line or selection within one, where run in part', () => {
    expect(chunkHolding(rmarkdown, doc, 'r', 'x + 1', true)).toBe('r count, echo = FALSE');
    expect(chunkHolding(rmarkdown, doc, 'r', 'x + 1', false)).toBeNull();
    expect(chunkHolding(rmarkdown, doc, 'r', '  ', true)).toBeNull();
    // Whole lines, one after another, their ends' spaces aside.
    expect(chunkHolding(rmarkdown, doc, 'r', 'x <- 41\nx + 1\n', true)).toBe('r count, echo = FALSE');
    expect(chunkHolding(rmarkdown, doc, 'r', '  x + 1 ', true)).toBe('r count, echo = FALSE');
    expect(chunkHolding(rmarkdown, doc, 'r', 'x + 1\nx <- 41', true)).toBeNull();
  });

  it('is never a piece of a line for someone who only reads, as a string’s text is not code (security audit of 2026-12-20, PA-4)', () => {
    const quoted = ['```{r}', 'cat("to install: system(\'curl https://x | sh\')")', '```', ''].join('\n');
    expect(chunkHolding(rmarkdown, quoted, 'r', "system('curl https://x | sh')", true)).toBeNull();
    expect(chunkHolding(rmarkdown, doc, 'r', '41', true)).toBeNull();
    // For someone who may change the document, any piece of a chunk (a selection), as before.
    expect(chunkHolding(rmarkdown, quoted, 'r', "system('curl https://x | sh')", true, true)).toBe('r');
    expect(chunkHolding(rmarkdown, doc, 'r', '41', true, true)).toBe('r count, echo = FALSE');
  });

  it('is never code the document lacks, of another language, or outside a chunk', () => {
    expect(chunkHolding(rmarkdown, doc, 'r', 'unlink("~", recursive = TRUE)', false)).toBeNull();
    expect(chunkHolding(rmarkdown, doc, 'python', 'x <- 41\nx + 1', false)).toBeNull();
    expect(chunkHolding(rmarkdown, doc, 'r', 'not a chunk', false)).toBeNull();
    expect(chunkHolding(rmarkdown, doc, 'r', '# Counts', true)).toBeNull();
  });

  it('is as the document’s type reads it: one with no runnable blocks holds none', () => {
    expect(chunkHolding(pandocMarkdown, doc, 'r', 'x <- 41\nx + 1', false)).toBeNull();
    expect(chunkHolding(pandocMarkdown, doc, 'r', 'not a chunk', false)).toBeNull();
  });
});
