// Two versions together: your devices do not all update on one day. Run where an earlier release is checked out beside
// this one (KURAA_TRIALS_BEFORE: its folder, installed, its phone's host packed); passed over elsewhere. What is asked of
// your settings, which every device of yours writes (1088): each version reads what the other writes, neither
// writes the other's back (a commit each, by turns, for good), and no workspace is lost from the list, over days and
// weeks too (clock.mjs).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '../../../components/format-pandoc/src/index.js';
import { connectHeadless, type HeadlessClient } from '../../../core/session-prosemirror/src/testing.js';
import { addByWords, BEFORE, bring, type Device, firstDevice, newWorkspace, phonePacked, ROOT, sleep, trial, until, within, type Runtime } from './harness.js';

beforeAll(() => (BEFORE ? phonePacked() : undefined), 400_000);

const DAY = 24 * 60 * 60 * 1000;
type Kept = { value: unknown; at: number };
const settings = (d: Device) => JSON.parse(readFileSync(join(d.you, 'settings.json'), 'utf8')) as Record<string, Kept>;
const git = (d: Device, ...args: string[]) => execFileSync('git', args, { cwd: d.you, encoding: 'utf8' }).trim();
/** The size of each workspace's entry, by id: what tells one with its key records from one without. Null: marked out. */
const entries = (d: Device) =>
  Object.fromEntries(Object.entries(settings(d)).filter(([k]) => k.startsWith('workspace:')).map(([k, v]) => [k.slice('workspace:'.length), v.value === null ? null : JSON.stringify(v.value).length]));
const holders = (d: Device) => Object.entries(settings(d)).filter(([k, v]) => k.startsWith('holder:') && v.value !== null).map(([k]) => k).sort();
const head = (d: Device) => git(d, 'rev-parse', 'HEAD');
/** What was written to its settings since a commit: whose, a line each. */
const since = (d: Device, from: string) => git(d, 'log', '--no-merges', '--format=%an', `${from}..HEAD`).split('\n').filter(Boolean);

/** The devices' settings the same, and nothing written to them for a while. */
async function settled(...all: Device[]): Promise<void> {
  let last = '';
  let from = Date.now();
  await until(
    () => {
      const now = all.map((d) => `${head(d)} ${JSON.stringify(settings(d))}`);
      const files = new Set(all.map((d) => JSON.stringify(Object.entries(settings(d)).sort())));
      if (files.size > 1 || now.join() !== last) {
        last = now.join();
        from = Date.now();
      }
      return Date.now() - from;
    },
    (quiet) => quiet > 8000, 120_000, 'the settings to be the same on each, and at rest',
  );
}

const change = async (d: Device, key: string, value: unknown): Promise<void> => {
  // Just started: its settings open a moment after it serves.
  await until(() => d.get('/hub/api/you'), (r) => r.status === 200, 40_000, `${d.name} to keep its settings`);
  expect((await d.call('PATCH', '/hub/api/you', { change: { features: { editor: { [key]: value } } } })).status).toBe(200);
};
const has = (d: Device, key: string, value: unknown) => within(async () => (await d.get('/hub/api/you')).body?.settings?.features?.editor?.[key], (v) => v === value, 60_000);
/** Every workspace its settings offer copied to it; their ids there. */
async function takeAll(d: Device, n: number): Promise<string[]> {
  const y = await until(() => d.yours(), (x) => x.workspaces?.length === n, 90_000, `${n} workspaces offered on ${d.name}`);
  const out: string[] = [];
  for (const w of y.workspaces!) {
    const r = await d.post(`/hub/api/yours/${w.id}`);
    expect(r.status, `${w.name} copied to ${d.name}: ${JSON.stringify(r.body).slice(0, 300)}`).toBe(201);
    out.push(r.body.workspace.id as string);
  }
  return out;
}
const named = async (d: Device, name: string) => ((await d.get('/hub/api/workspaces')).body.workspaces as { id: string; name: string }[]).find((w) => w.name === name)!.id;
async function update(d: Device, root: string): Promise<void> {
  await d.stop();
  d.root = root;
  await d.start();
}

/** A laptop and a phone of the release before, with three workspaces on both. */
async function twoBefore(w: Parameters<Parameters<typeof trial>[1]>[0], runtime: Runtime) {
  const laptop = w.device('laptop');
  const phone = w.device('phone', runtime);
  laptop.root = phone.root = BEFORE!;
  await laptop.start();
  await firstDevice(laptop);
  await phone.start();
  await bring(laptop, phone);
  for (const n of ['Second', 'Third']) await newWorkspace(laptop, n);
  await takeAll(phone, 2);
  await settled(laptop, phone);
  return { laptop, phone };
}

describe.skipIf(!BEFORE).concurrent('your devices on two versions at once', () => {
  it.each(['node', 'bare'] as Runtime[])('your settings go both ways, nothing is written back by turns, and workspaces come and go between them (the phone’s host on %s)', (runtime) =>
    trial(`versions-${runtime}`, async (w) => {
      const { laptop, phone } = await twoBefore(w, runtime);
      const before = entries(laptop);
      expect(Object.keys(before)).toHaveLength(3);
      await update(laptop, ROOT);
      await settled(laptop, phone);

      // A setting changed on the older one: here, and nothing answered to it.
      let from = head(laptop);
      await change(phone, 'smartPunctuation', false);
      expect(await has(laptop, 'smartPunctuation', false), 'the phone’s setting on the laptop').toBe(true);
      await settled(laptop, phone);
      expect(since(laptop, from), 'what the phone’s change brought').toEqual(['phone']);

      // On the newer: there, and the older one writes nothing back.
      from = head(laptop);
      await change(laptop, 'spellcheck', false);
      expect(await has(phone, 'spellcheck', false), 'the laptop’s setting on the phone').toBe(true);
      await settled(laptop, phone);
      expect(since(laptop, from), 'what the laptop’s change brought').not.toContain('phone');

      // A workspace made on each, copied to the other: the entries go without key records by now, and stay so.
      from = head(laptop);
      const made = await newWorkspace(laptop, 'From the laptop');
      const [there] = await takeAll(phone, 1);
      await laptop.write(made.id, 'one.md');
      expect(await within(() => phone.has(there!, 'one.md'), Boolean, 60_000), 'the laptop’s workspace on the phone').toBe(true);
      const theirs = await newWorkspace(phone, 'From the phone');
      const [here] = await takeAll(laptop, 1);
      await phone.write(theirs.id, 'two.md');
      expect(await within(() => laptop.has(here!, 'two.md'), Boolean, 60_000), 'the phone’s workspace on the laptop').toBe(true);
      await settled(laptop, phone);
      expect(since(laptop, from).length, `commits for two workspaces: ${since(laptop, from)}`).toBeLessThan(16);
      const lean = entries(laptop);
      for (const [id, size] of Object.entries(before)) expect(lean[id], `the entry of ${id.slice(0, 8)}…, ${size} before`).toBeLessThan(size!);
      expect(Object.values(lean).every((x) => x !== null)).toBe(true);

      // At rest: a workspace written in on both, and the settings left alone.
      from = head(laptop);
      await laptop.write(made.id, 'three.md');
      await phone.write(theirs.id, 'four.md');
      await sleep(20_000);
      expect(since(laptop, from)).toEqual([]);
      expect(since(phone, from)).toEqual([]);

      // Another device of the version before, signed in by its words: every workspace copied by the entries as they are now.
      const tablet = w.device('tablet');
      tablet.root = BEFORE!;
      await tablet.start();
      await addByWords(laptop, tablet);
      expect(await takeAll(tablet, 5)).toHaveLength(5);
      expect(await within(async () => tablet.has(await named(tablet, 'From the laptop'), 'three.md'), Boolean, 90_000), 'what the laptop wrote, on the tablet').toBe(true);
      await settled(laptop, phone, tablet);

      // The phone updated too: nothing lost, and at rest.
      const listed = Object.keys(entries(phone)).sort();
      await update(phone, ROOT);
      await change(phone, 'smartPunctuation', true);
      expect(await has(laptop, 'smartPunctuation', true)).toBe(true);
      await settled(laptop, phone, tablet);
      expect(Object.keys(entries(phone)).sort()).toEqual(listed);
      from = head(laptop);
      await sleep(15_000);
      expect(since(laptop, from)).toEqual([]);
    }), 900_000);

  it('days and weeks of it: each says again what it must, once, and no workspace is taken for one you left', () =>
    trial('versions-weeks', async (w) => {
      const { laptop, phone } = await twoBefore(w, 'node');
      await update(laptop, ROOT);
      await change(laptop, 'spellcheck', false);
      expect(await has(phone, 'spellcheck', false)).toBe(true);
      await settled(laptop, phone);
      const ids = Object.keys(entries(laptop)).sort();
      const held = holders(laptop);
      expect(held).toHaveLength(6);
      const wrote: Record<string, string[]> = {};
      for (const day of [1, 2, 9, 24, 60]) {
        const from = head(laptop);
        await Promise.all([laptop.stop(), phone.stop()]);
        laptop.ahead = phone.ahead = day * DAY;
        await Promise.all([laptop.start(), phone.start()]);
        expect(await within(() => phone.yours(), (y) => y.computers?.some((c) => c.name === 'laptop' && c.online), 60_000), `met on day ${day}`).toBe(true);
        await sleep(6000);
        await settled(laptop, phone);
        wrote[day] = since(laptop, from);
        expect(Object.entries(entries(laptop)).filter(([, v]) => v !== null).map(([k]) => k).sort(), `listed on day ${day}`).toEqual(ids);
        expect(holders(laptop), `held on day ${day}`).toEqual(held);
        expect(wrote[day]!.length, `written on day ${day}: ${wrote[day]}`).toBeLessThanOrEqual(6);
      }
      console.log('written to the settings, by day:', JSON.stringify(wrote));
      // The phone off for three weeks while the laptop is used, then on; and the other way.
      for (const [off, on] of [[phone, laptop], [laptop, phone]] as const) {
        const at = laptop.ahead;
        await off.stop();
        for (const days of [8, 16, 22]) {
          await on.stop();
          on.ahead = at + days * DAY;
          await on.start();
          await change(on, 'tabSize', days);
          await sleep(3000);
        }
        off.ahead = on.ahead;
        await off.start();
        expect(await has(off, 'tabSize', 22), `${off.name} back after three weeks`).toBe(true);
        await sleep(6000);
        await settled(laptop, phone);
        expect(Object.entries(entries(laptop)).filter(([, v]) => v !== null).map(([k]) => k).sort(), `listed after ${off.name} was off`).toEqual(ids);
        expect(holders(laptop), `held after ${off.name} was off`).toEqual(held);
        const from = head(laptop);
        await sleep(12_000);
        expect(since(laptop, from)).toEqual([]);
      }
      // A new device then, of the version before, is offered them all.
      const tablet = w.device('tablet');
      tablet.root = BEFORE!;
      tablet.ahead = laptop.ahead;
      await tablet.start();
      await addByWords(laptop, tablet);
      expect(await takeAll(tablet, 3)).toHaveLength(3);
    }), 900_000);

  it('a document is typed in together, live, and ends the same on both (a release that changes the Markdown format’s version says it is not)', () =>
    trial('versions-live', async (w) => {
      const laptop = w.device('laptop');
      const old = w.device('old');
      old.root = BEFORE!;
      await laptop.start();
      const { id } = await firstDevice(laptop);
      await laptop.write(id, 'notes.md', 'Ana:\n\nBen:\n\n{{< include parts.md >}}\n');
      await old.start();
      const there = await bring(laptop, old);
      expect(await within(() => old.has(there, 'notes.md'), Boolean, 60_000), 'the document on the older one').toBe(true);
      const open = async (d: Device, ws: string): Promise<HeadlessClient> => {
        const { room } = (await d.get(`/w/${ws}/api/rooms?path=notes.md`)).body as { room: string };
        const c = connectHeadless({ url: `${d.url.replace(/^http/, 'ws')}/w/${ws}/collab`, room, token: d.token, user: { name: d.name, email: `${d.name}@trial.invalid`, color: '#aa3355' }, schema: pandocMarkdown.schema });
        await c.ready;
        return c;
      };
      const [a, b] = [await open(laptop, id), await open(old, there)];
      try {
        const words = (c: HeadlessClient) => c.read().textContent;
        /** The end of the paragraph that begins so. */
        const endOf = (doc: ReturnType<HeadlessClient['read']>, begins: string) => {
          let at = -1;
          doc.forEach((n, pos) => {
            if (n.textContent.startsWith(begins)) at = pos + n.nodeSize - 1;
          });
          return at;
        };
        /** Letter by letter, with never a pause long enough to be committed: how much of it the other has before its end. */
        const type = async (on: HeadlessClient, other: HeadlessClient, begins: string, text: string) => {
          let seen = 0;
          for (const ch of text) {
            const doc = on.read();
            on.write(new Transform(doc).insert(endOf(doc, begins), pandocMarkdown.schema.text(ch)).doc);
            await sleep(60);
            for (let n = seen; n <= text.length; n++) if (words(other).includes(`${begins}${text.slice(0, n)}`)) seen = n;
          }
          return seen;
        };
        await sleep(4000);
        const ana = ' we came by night over the water';
        const ben = ' nobody met us at the old harbour';
        const one = await type(a, b, 'Ana:', ana);
        const two = await type(b, a, 'Ben:', ben);
        console.log(`typed on this version, there while it was typed: ${one} of ${ana.length}; on the older: ${two} of ${ben.length}`);
        expect(one, 'letters on the older one while they were typed on this').toBeGreaterThan(ana.length / 2);
        expect(two, 'letters on this one while they were typed on the older').toBeGreaterThan(ben.length / 2);
        // Both at once.
        await Promise.all([type(a, b, `Ana:${ana}`, ' and waited for the tide'), type(b, a, `Ben:${ben}`, ' so we slept in the boat')]);
        const whole = (c: HeadlessClient) => [...Array(c.read().childCount).keys()].map((n) => c.read().child(n).textContent);
        const said = [`Ana:${ana} and waited for the tide`, `Ben:${ben} so we slept in the boat`, '{{< include parts.md >}}'];
        await until(() => JSON.stringify([whole(a), whole(b)]), (t) => t === JSON.stringify([said, said]), 30_000, 'the same text on both');
        const file = (d: Device, ws: string) => d.get(`/w/${ws}/api/files?path=notes.md`).then((r) => (typeof r.body === 'string' ? r.body : null));
        await until(async () => [await file(laptop, id), await file(old, there)], ([x, y]) => typeof x === 'string' && x === y && said.slice(0, 2).every((t) => x.split(t).length === 2), 60_000, 'the same file on both, each passage once');
      } finally {
        a.destroy();
        b.destroy();
      }
    }), 300_000);
});
