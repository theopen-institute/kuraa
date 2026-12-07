// References' person part (0427 §3), the broker: the sources its providers contribute, read and told as they change;
// each library opened once; what the person chose, from their settings or from what this computer kept; and what is
// said where no library can be searched.
import { describe, expect, it } from 'vitest';
import { fakePersonContext } from '@kuraa-writer/component-fakes';
import { serviceName, servicesByName, type Contributed } from '@kuraa-writer/feature-kit';
import { referencesFeature } from '../src/index.js';
import { REFERENCE_LIBRARIES, type ReferenceAccount, type ReferenceLibraries, type ReferenceLibrary, type ReferenceSource } from '../src/contract.js';

const ACCOUNT: ReferenceAccount = {
  name: 'ana',
  libraries: [
    { id: 'lib/1', name: 'My Library', read: true, notes: true, write: true },
    { id: 'lib/2', name: 'Group', read: true, notes: true, write: false },
  ],
};

/** A library of the test's, in memory, its closing counted. */
function library(id: string, closed: string[]): ReferenceLibrary {
  let updated: string | null = null;
  return {
    update: async () => void (updated = new Date().toISOString()),
    updated: () => updated,
    search: async () => [],
    item: async () => null,
    size: () => 0,
    close: () => void closed.push(id),
  };
}

/** A source of the test's: its account as the test sets it, each opening counted, its credential's word given by `change()`. */
function source(o: { account?: ReferenceAccount | null; slowOpen?: Promise<void> } = {}) {
  let account = o.account === undefined ? ACCOUNT : o.account;
  const opened: string[] = [];
  const closed: string[] = [];
  const told = new Set<() => void>();
  const s: ReferenceSource = {
    id: 'refs',
    label: 'Refs',
    account: async () => account,
    open: async (id) => {
      opened.push(id);
      await o.slowOpen;
      return account ? library(id, closed) : null;
    },
    onAccount: (fn) => (told.add(fn), () => void told.delete(fn)),
  };
  return {
    s,
    opened,
    closed,
    change(next: ReferenceAccount | null) {
      account = next;
      for (const fn of told) fn();
    },
  };
}

const from = (s: ReferenceSource): Contributed<ReferenceSource>[] => [{ from: 'test-refs', value: s }];

function start(o: Parameters<typeof fakePersonContext>[0] = {}) {
  const ctx = fakePersonContext({ feature: referencesFeature, ...o });
  const part = referencesFeature.person!(ctx);
  const refs = servicesByName(part.services)![serviceName(REFERENCE_LIBRARIES)] as ReferenceLibraries;
  return { ctx, part, refs };
}

describe('References, the broker of reference libraries (0427 §3)', () => {
  it('opens a library once when it is asked for twice at once', async () => {
    let go!: () => void;
    const t = source({ slowOpen: new Promise<void>((r) => (go = r)) });
    const { refs } = start({ contributions: { 'references.sources': from(t.s) } });
    const both = Promise.all([refs.library('refs', 'lib/1'), refs.library('refs', 'lib/1')]);
    await new Promise((r) => setTimeout(r, 0));
    go();
    const [a, b] = await both;
    expect(a?.library).toBe(b?.library);
    // Both asked the source (neither knew of the other), and the one opened second was closed, not kept.
    expect(t.closed).toEqual(['lib/1']);
    expect((await refs.opened()).filter((l) => l.info.id === 'lib/1').map((l) => l.library)).toEqual([a!.library]);
  });

  it('takes what the person chose from their settings, else from what this computer kept, and tells as it changes', async () => {
    const t = source();
    // Kept here (moved from beside the key, say): lib/2 off.
    const { ctx, refs } = start({ contributions: { 'references.sources': from(t.s) }, kept: { choices: JSON.stringify({ libraries: { refs: { 'lib/2': { on: false } } } }) } });
    expect((await refs.opened()).map((l) => l.info.id)).toEqual(['lib/1']);
    let told = 0;
    refs.onChoices(() => void told++);

    // Their settings say: they win, and what this computer keeps follows them.
    await ctx.setSettings({ libraries: { refs: { 'lib/1': { on: false }, 'lib/2': { marks: true } } } });
    expect((await refs.opened()).map((l) => l.info.id)).toEqual(['lib/2']);
    expect(await refs.marksOn((await refs.opened())[0]!)).toBe(true);
    expect(told).toBe(1);
    expect(JSON.parse((await ctx.kept('choices').read())!)).toEqual({ libraries: { refs: { 'lib/1': { on: false }, 'lib/2': { marks: true } } } });
    // lib/1, switched off, closed (its copy stays for when it is on again).
    expect(t.closed).toEqual(['lib/1']);

    // Settings that say nothing of libraries leave the choices as they are.
    const fresh = start({ contributions: { 'references.sources': from(source().s) }, settings: { libraries: { refs: { 'lib/1': { edits: true } } } }, kept: { choices: JSON.stringify({ libraries: { refs: { 'lib/1': { on: false } } } }) } });
    const on = await fresh.refs.opened();
    expect(on.map((l) => l.info.id)).toEqual(['lib/1', 'lib/2']);
    expect(await fresh.refs.editsOn(on[0]!)).toBe(true);
  });

  it('says why no library can be searched: none reachable here, no key, or every one switched off', async () => {
    expect(await start().refs.whyNone()).toMatch(/No reference library can be reached here/);
    const t = source({ account: null });
    const { ctx, refs } = start({ contributions: { 'references.sources': from(t.s) } });
    expect(await refs.whyNone()).toBe('Add your Refs key in Settings › Components › You › Reference libraries to cite from your library.');
    t.change(ACCOUNT);
    await ctx.setSettings({ libraries: { refs: { 'lib/1': { on: false }, 'lib/2': { on: false } } } });
    expect(await refs.opened()).toEqual([]);
    expect(await refs.whyNone()).toBe('Every library your key reaches is switched off, in Settings › Components › You › Reference libraries.');
  });

  it('closes a source’s libraries as its credential changes, and as it goes, telling those listening', async () => {
    const t = source();
    const { ctx, refs } = start({ contributions: { 'references.sources': from(t.s) } });
    await refs.opened();
    let told = 0;
    refs.onChoices(() => void told++);
    t.change({ ...ACCOUNT, libraries: [ACCOUNT.libraries[0]!] });
    expect([t.closed.sort(), told]).toEqual([['lib/1', 'lib/2'], 1]);
    expect((await refs.opened()).map((l) => l.info.id)).toEqual(['lib/1']);
    expect(t.opened).toEqual(['lib/1', 'lib/2', 'lib/1']);

    // Its provider gone (switched off): no source, its library closed.
    ctx.setContributions('references.sources', []);
    expect(refs.sources()).toEqual([]);
    expect(t.closed.length).toBe(3);
    expect(told).toBe(2);
  });
});
