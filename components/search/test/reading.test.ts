// A search while a PDF's text is going into the index (0213): it says the PDF is still being read, never an answer
// without it as whole. The interleaving CI met now and then (search-pdfs.test.ts), made to happen each time: a search
// waits between building the index and asking for the workspace's sets while the PDF's text is put in, held where its
// language is told.
import { describe, expect, it, vi } from 'vitest';
import type { WorkspaceContext } from '@kuraa-writer/host-kit';

/** Each gate: open() lets what waits on it go; `reached` once something waits. */
function gate() {
  let open!: () => void;
  let reach!: () => void;
  const opened = new Promise<void>((r) => (open = r));
  const reached = new Promise<void>((r) => (reach = r));
  return { open, reached, wait: () => (reach(), opened) };
}

const telling = { gate: null as ReturnType<typeof gate> | null };

vi.mock('../src/analyze.js', async (original) => {
  const m = await original<typeof import('../src/analyze.js')>();
  return { ...m, loadDetector: async () => { await telling.gate?.wait(); return m.loadDetector(); } };
});

const { WorkspaceIndex } = await import('../src/workspace.js');

describe('a PDF going into the index (0213)', () => {
  it('is still being read for a search meanwhile', async () => {
    const files = ['notes.md', 'survey.pdf'];
    const pdfText = { gate: gate() };
    let listGate: ReturnType<typeof gate> | null = null;
    let lists = 0;
    let holdList = 0;
    const store = new Map<string, unknown>();
    const ctx = {
      list: async () => {
        if (holdList && ++lists === holdList) await listGate!.wait();
        return files;
      },
      belongsTo: () => null,
      live: async () => null,
      read: async (p: string) => (p === 'notes.md' ? 'The lugworm again.\n' : null),
      fields: async () => ({}),
      shownText: async (p: string) => {
        if (p !== 'survey.pdf') return null;
        await pdfText.gate.wait();
        return { text: 'The lugworm casts on the sand', pages: [0] };
      },
      typeOf: () => undefined,
      log: () => undefined,
      kept: (k: string) => ({
        json: async () => store.get(k) ?? null,
        setJson: async (v: unknown) => void store.set(k, v),
      }),
      // The part's queue, as the host keeps it: each once the one before has finished.
      serial: () => {
        let tail: Promise<unknown> = Promise.resolve();
        return <T>(fn: () => Promise<T>) => {
          const next = tail.then(fn, fn);
          tail = next.catch(() => undefined);
          return next;
        };
      },
    } as unknown as WorkspaceContext;
    const index = new WorkspaceIndex(ctx);

    // The first search builds the index, and sets the PDF to be read in the background (held as it is read).
    expect((await index.search('lugworm')).reading).toBe(1);
    await pdfText.gate.reached;

    // A search, held once the index is built (its second list: the first is the build's), before it asks for the sets.
    lists = 0;
    holdList = 2;
    listGate = gate();
    const searching = index.search('lugworm');
    await listGate.reached;

    // The PDF's text comes, and goes into the index: held there, as its language is told.
    telling.gate = gate();
    pdfText.gate.open();
    await telling.gate.reached;

    // The search goes on meanwhile: without the PDF yet, so the PDF still being read.
    listGate.open();
    const r = await searching;
    expect(r.files.map((f) => f.path)).toEqual(['notes.md']);
    expect(r.reading).toBe(1);

    // Once it is in, a search has it, and nothing still to read.
    telling.gate.open();
    await vi.waitFor(async () => expect((await index.search('lugworm')).reading).toBeUndefined());
    expect((await index.search('lugworm')).files.map((f) => f.path).sort()).toEqual(['notes.md', 'survey.pdf']);
    await index.close();
  });
});
