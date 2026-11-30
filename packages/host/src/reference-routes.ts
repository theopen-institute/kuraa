// The HTTP routes for reference libraries (decision 0173; references.ts keeps
// them), added to http.ts's table. A credential is its person's, and so is what
// they cite from (every library their key reaches, less those they switch off),
// so connecting one, and searching or citing with it, is only where the host
// manages its person (managePerson: a hub on this computer, 0047), as their
// identity is: on a host open to the network, nobody uses its owner's key.
// Nothing here is a workspace's but the bibliography citing writes into.
//
//   GET    /api/references           the sources, whose key each has (never the key), its libraries, which are on
//   POST   /api/references/key       { source, key }: checked with the source and kept on this computer
//   DELETE /api/references/key       ?source=: removed, with the copies kept with it
//   POST   /api/references/library   { source, library, on }: a library switched on or off
//   POST   /api/references/update    { source? }: the libraries switched on brought up to date now
//   GET    /api/references/search    ?q=&file=&limit=: items of the libraries switched on, less those `file` cites
//   POST   /api/references/cite      { item, file, by }: the item put in the bibliography `file` (or
//                                    references.json): its key there
import { existsSync } from 'node:fs';
import { z } from 'zod';
import { readWorkspaceFile, type ReferenceItem, type ReferenceSource } from '@kuraa/run-kit';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError, NotAllowed } from './errors.js';
import { unportablePath } from './files.js';
import type { Host } from './host.js';
import { citedFrom, DEFAULT_BIBLIOGRAPHY, entriesText, personReferences, readEntries, summary, withItem } from './references.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

const refs = (host: Host) => personReferences((m) => host.log(m));

const NOT_HERE = 'Reference libraries are reached with your own key, only on the computer running this host, while it is not open to the network.';

function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
}

function sourceOf(host: Host, id: unknown) {
  const s = typeof id === 'string' ? host.referenceSources.get(id) : undefined;
  if (!s) throw new HttpError(404, 'This host has no such reference library.');
  return s;
}

/** A bibliography a request names: a CSL JSON file in the workspace, not among its own settings. */
function bibliographyPath(host: Host, file: string): string {
  const path = host.relPath(file);
  if (!/\.json$/i.test(path)) throw new HttpError(400, 'Entries are added to a CSL JSON bibliography (a .json file)');
  if (/^(\.kuraa|\.git)(\/|$)/.test(path)) throw new HttpError(400, `${path} is not a bibliography`);
  const why = unportablePath(path);
  if (why) throw new HttpError(400, why);
  return path;
}

/** The text of a workspace file, or null if there is none. Never through a link (0037). */
async function textOf(host: Host, path: string): Promise<string | null> {
  if (!existsSync(host.resolvePath(path))) return null;
  return (await readWorkspaceFile(host.dir, path)).toString('utf8');
}

/** Why nothing can be searched, where nothing can: not here, no key, or every library switched off. */
async function whyNone(host: Host): Promise<string> {
  if (!host.options.managePerson) return NOT_HERE;
  const labels = [...host.referenceSources.values()].map((s) => s.label);
  for (const s of host.referenceSources.values()) if (await refs(host).credential(s.id)) return 'Every library your key reaches is switched off, in Settings › Components › Reference libraries.';
  return labels.length ? `Add your ${labels.join(' or ')} key in Settings › Components › Reference libraries to cite from your library.` : 'This host has no reference libraries.';
}

/** Lists taken in turns, so that each library's best matches come first. */
function inTurns<T>(lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]!);
  return out;
}

export const referenceRoutes: Route[] = [
  route('GET', '/api/references', async ({ host, res }) => {
    const manage = !!host.options.managePerson;
    const sources = await Promise.all([...host.referenceSources.values()].map(async (s) => {
      const k = manage ? await refs(host).credential(s.id) : null;
      if (!k) return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: null };
      const libraries = await Promise.all(k.account.libraries.map(async (l) => {
        const on = l.read && !k.off?.includes(l.id);
        const lib = on ? await refs(host).library(s, l.id) : null;
        // Looked at: brought up to date in the background, if it has never been or is stale.
        if (lib) void refs(host).refresh(s, lib, l.id, { background: true });
        return { ...l, on, copy: lib ? { updated: lib.updated(), size: lib.size(), problem: refs(host).problem(s.id, l.id) } : null };
      }));
      return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: { name: k.account.name, libraries } };
    }));
    send(res, 200, { canConnect: manage, sources });
  }),

  route('POST', '/api/references/key', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), key: given('key') }));
    const source = sourceOf(host, b.source);
    try {
      const account = await refs(host).connect(source, b.key);
      send(res, 200, { account });
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('DELETE', '/api/references/key', async ({ host, res, q }) => {
    personal(host);
    await refs(host).disconnect(sourceOf(host, q.get('source')).id);
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/references/library', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), library: given('library'), on: z.boolean() }));
    const source = sourceOf(host, b.source);
    try {
      await refs(host).setOn(source.id, b.library, b.on);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/references/update', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: z.string().optional() }));
    const sources = b.source ? [sourceOf(host, b.source)] : [...host.referenceSources.values()];
    const libs = await refs(host).onOpened(sources);
    if (!libs.length) throw new HttpError(409, await whyNone(host));
    await Promise.all(libs.map((l) => refs(host).refresh(l.source, l.lib, l.info.id, { now: true })));
    const problems = libs.map((l) => refs(host).problem(l.source.id, l.info.id)).filter((p): p is string => !!p);
    if (problems.length) throw new HttpError(502, [...new Set(problems)].join(' '));
    send(res, 200, { libraries: libs.map((l) => ({ source: l.source.id, library: l.info.id, updated: l.lib.updated(), size: l.lib.size() })) });
  }),

  route('GET', '/api/references/search', async ({ host, res, q }) => {
    const libs = host.options.managePerson ? await refs(host).onOpened(host.referenceSources.values()) : [];
    if (!libs.length) return send(res, 200, { items: [], reason: await whyNone(host) });
    // Each brought up to date in the background (begun if never made, again once stale): what is searched is the
    // copies there are, so one library still being copied (many, the first time, for a key reaching many groups)
    // keeps none of the others from @.
    for (const l of libs) void refs(host).refresh(l.source, l.lib, l.info.id, { background: true });
    // What the bibliography the document cites from has already is offered as its own entry, not again.
    const file = q.get('file');
    let entries: ReturnType<typeof readEntries> = [];
    if (file) {
      try {
        entries = readEntries(await textOf(host, bibliographyPath(host, file)), file);
      } catch { /* not one to read: nothing is left out */ }
    }
    const cited = new Map<string, Map<string, string>>();
    for (const l of libs) if (!cited.has(l.source.id)) cited.set(l.source.id, citedFrom(entries, l.source.id));
    const limit = Math.min(50, Math.max(1, Number(q.get('limit')) || 8));
    const several = libs.length > 1;
    const found = await Promise.all(libs.map(async (l) => {
      const leftOut = cited.get(l.source.id)!;
      const items = await l.lib.search(q.get('q') ?? '', limit + leftOut.size);
      return items.filter((i) => !leftOut.has(i.id)).map((i) => ({ ...summary(i), ...(several ? { library: l.info.name } : {}) }));
    }));
    const labels = [...new Set(libs.map((l) => l.source.label))];
    send(res, 200, { label: labels.join(', '), items: inTurns(found).slice(0, limit) });
  }),

  route('POST', '/api/references/cite', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ item: given('item'), file: z.string().catch(''), by: opaque }));
    const libs = host.options.managePerson ? await refs(host).onOpened(host.referenceSources.values()) : [];
    if (!libs.length) throw new HttpError(409, await whyNone(host));
    // The item, from whichever library switched on has it (its id is its address, the same in no two).
    let found: { item: ReferenceItem; source: ReferenceSource } | null = null;
    for (const l of libs) {
      const item = await l.lib.item(b.item);
      if (item) {
        found = { item, source: l.source };
        break;
      }
    }
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that item.');
    const { item, source } = found;
    const path = bibliographyPath(host, b.file || DEFAULT_BIBLIOGRAPHY);
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    const by = personOf(b.by);
    const coAuthors = by && by.email ? [by] : [];
    const abs = host.resolvePath(path);
    const message = (key: string) => `Cite ${key} from ${source.label}`;
    let key = '';
    let commit: string | null;
    if (existsSync(abs)) {
      commit = await host.serial(async () => {
        await host.requireWritable();
        let added = false;
        try {
          await host.changeText(path, (text) => {
            const r = withItem(readEntries(text, path), item, source.id);
            key = r.key;
            added = r.added;
            return r.added ? entriesText(r.entries) : text;
          });
        } catch (e) {
          if (e instanceof HttpError) throw e;
          throw new HttpError(409, (e as Error).message);
        }
        return added ? host.commitPaths([path], message(key), coAuthors) : null;
      });
    } else {
      // Made in a folder fewer read: into their space, never onto the workspace's own branch (0069).
      const space = host.peers ? await host.peers.spaceForNew(path) : null;
      const r = withItem([], item, source.id);
      key = r.key;
      commit = await host.serial(async () => {
        await host.requireWritable();
        return host.makeFiles([{ path, abs, data: entriesText(r.entries) }], () => (space ? host.commitIntoSpace(space, [path], message(key), coAuthors) : host.commitPaths([path], message(key), coAuthors)));
      });
    }
    send(res, 200, { key, file: path, entry: { ...summary(item), key }, commit });
  }),
];
