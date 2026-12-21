// TRANSITION(1001, until 0.39): a server's reports inbox (reports/, 0936) moved into its component's folder, and whether it took them into the component's option
//
// Before 1001 §5, a server's reports inbox was the core's: its key and the reports sealed to it in `reports/` in the
// server's folder, and whether it took them beside the key (`takes` in key.json). Since, it is a component of the
// server's (components/server-reports), its store in its own folder (`components/server-reports/`) and whether it takes
// them its option (`takes`, kept with the server's settings: `componentOptions`). Every report kept: each moved, never
// written over; one that cannot be moved left where it is, and said (still needed: tried again at the next start).
import { mkdir, readdir, readFile, rename, rm, rmdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { absent, readIfThere } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import { carry } from './carry.js';

const FROM = 'reports';
const COMPONENT = 'server-reports';
const into = (data: string) => join(data, 'components', COMPONENT);

/** Whether there is anything at a path. */
const there = (p: string) => stat(p).then(() => true, (e: unknown) => absent(e, false));

/** A key file's seed and whether it said reports were taken; null where it is not one. */
async function keyOf(file: string): Promise<{ secretKey: string; takes: boolean } | null> {
  const text = await readIfThere(file);
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as { secretKey?: unknown; takes?: unknown };
    return typeof v.secretKey === 'string' ? { secretKey: v.secretKey, takes: v.takes === true } : null;
  } catch {
    return null;
  }
}

/** The server's settings (settings.json) with the component's `takes` set, where they do not say it already. */
async function takesKept(data: string): Promise<void> {
  const file = join(data, 'settings.json');
  const text = await readIfThere(file);
  const kept = (text === null ? { v: 1, settings: {}, changes: [] } : JSON.parse(text)) as { settings?: { componentOptions?: Record<string, Record<string, unknown>> } } & Record<string, unknown>;
  const settings = kept.settings ?? {};
  const options = settings.componentOptions ?? {};
  if (options[COMPONENT]?.takes !== undefined) return;
  await writePrivate(file, `${JSON.stringify({ ...kept, settings: { ...settings, componentOptions: { ...options, [COMPONENT]: { ...options[COMPONENT], takes: true } } } }, null, 1)}\n`);
}

export default carry({
  id: 'server-reports-moved',
  record: '1001',
  version: '0.37.0',
  until: '0.39',
  scope: 'server',
  what: 'moving the server’s reports inbox into its component’s folder (components/server-reports/), and whether it takes them into its option',
  needed: (ctx) => there(join(ctx.data, FROM)),
  carry: async (ctx) => {
    const from = join(ctx.data, FROM);
    const to = into(ctx.data);
    await mkdir(to, { recursive: true, mode: 0o700 });
    // Its key first: whether it took reports kept as the component's option; moved where the component has none yet.
    const key = await keyOf(join(from, 'key.json'));
    if (key?.takes) await takesKept(ctx.data);
    let left = 0;
    if (key) {
      const has = await keyOf(join(to, 'key.json'));
      if (!has) await rename(join(from, 'key.json'), join(to, 'key.json'));
      else if (has.secretKey === key.secretKey) await rm(join(from, 'key.json'));
      else left++;
    }
    // Then every report, never written over; those sealed to a key left behind left with it.
    const names = await readdir(from).catch((e: unknown) => absent(e, [] as string[]));
    for (const n of names) {
      if (n === 'key.json') continue;
      if (left && n.endsWith('.sealed')) {
        left++;
        continue;
      }
      if (await there(join(to, n))) {
        // The same report already moved (a carry cut short): the copy here let go of only where it is the same.
        const [a, b] = await Promise.all([readFile(join(from, n)), readFile(join(to, n))]);
        if (a.equals(b)) await rm(join(from, n));
        else left++;
        continue;
      }
      await rename(join(from, n), join(to, n));
    }
    if (left) {
      ctx.log(`reports: ${left} left in ${from}: the component’s folder has a key of its own, which does not open them (kept, and read with kuraa server reports once moved by hand)`);
      return;
    }
    await rmdir(from).catch((e: unknown) => absent(e, undefined));
  },
});
