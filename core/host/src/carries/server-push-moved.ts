// TRANSITION(1001, until 0.39): a server's wake relay's registrations (push-relay.json, 0400) moved into its component's folder
//
// Before 1001 §6, a server's wake relay was the core's, its phones' registrations in `push-relay.json` in the server's
// folder. Since, it is a component of the server's (components/server-push), its registrations in its own folder
// (`components/server-push/push-relay.json`). Moved where the component has none yet; where it has (an older server run
// again since), each registration it lacks added to its own, none written over, so no phone needs to register again.
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { absent } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import { carry } from './carry.js';

const FILE = 'push-relay.json';
const into = (data: string) => join(data, 'components', 'server-push');

type Kept = { tokens?: Record<string, { device?: string }> };

export default carry({
  id: 'server-push-moved',
  record: '1001',
  version: '0.37.0',
  until: '0.39',
  scope: 'server',
  what: 'moving the server’s wake relay’s registrations into its component’s folder (components/server-push/)',
  needed: (ctx) => stat(join(ctx.data, FILE)).then(() => true, (e: unknown) => absent(e, false)),
  carry: async (ctx) => {
    const from = join(ctx.data, FILE);
    const to = join(into(ctx.data), FILE);
    await mkdir(into(ctx.data), { recursive: true, mode: 0o700 });
    const has = await readFile(to, 'utf8').catch((e: unknown) => absent(e, null));
    if (has === null) return rename(from, to);
    // Both: what the component lacks added to its own, its own kept as it is.
    const theirs = JSON.parse(await readFile(from, 'utf8')) as Kept;
    const mine = JSON.parse(has) as Kept;
    const devices = new Set(Object.values(mine.tokens ?? {}).map((r) => r.device));
    const added = Object.fromEntries(Object.entries(theirs.tokens ?? {}).filter(([token, r]) => !(token in (mine.tokens ?? {})) && !devices.has(r.device)));
    if (Object.keys(added).length) await writePrivate(to, JSON.stringify({ ...mine, tokens: { ...mine.tokens, ...added } }));
    await rm(from);
  },
});
