// The HTTP routes for reference libraries (decision 0173; references.ts keeps
// them), added to http.ts's table. A credential is its person's, so connecting
// one, and searching or citing with it, is only where the host manages its
// person (managePerson: a hub on this computer, 0047), as their identity is: on
// a host open to the network, nobody uses its owner's key. What the workspace
// cites from is the workspace's, for whoever may change its settings.
//
//   GET    /api/references           the sources, whose key each has (never the key), what the workspace cites from
//   POST   /api/references/key       { source, key }: checked with the source and kept on this computer
//   DELETE /api/references/key       ?source=: removed, with the copies kept with it
//   POST   /api/references/workspace { source, library, by }: what the workspace cites from ('' for nothing)
//   POST   /api/references/update    the workspace's library brought up to date now
//   GET    /api/references/search    ?q=&file=&limit=: items of the workspace's library, less those `file` cites
//   POST   /api/references/cite      { item, file, by }: the item put in the bibliography `file` (or the
//                                    workspace's): its key there
import { existsSync } from 'node:fs';
import { z } from 'zod';
import { readWorkspaceFile, writeWorkspaceFile } from '@kuraa/run-kit';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError, NotAllowed } from './errors.js';
import { unportablePath } from './files.js';
import type { Host } from './host.js';
import {
  citedFrom, DEFAULT_BIBLIOGRAPHY, entriesText, personReferences, readEntries, readSetting, REFERENCES_SETTING, settingText, summary, withItem,
  type ReferencesSetting,
} from './references.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

const refs = (host: Host) => personReferences((m) => host.log(m));

function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, 'Reference libraries are reached with your own key, only on the computer running this host, while it is not open to the network');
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

/** The workspace's library opened with this person's key, or why not. */
async function workspaceLibrary(host: Host): Promise<{ setting: ReferencesSetting; source: ReturnType<typeof sourceOf>; lib: NonNullable<Awaited<ReturnType<ReturnType<typeof refs>['library']>>> } | { reason: string }> {
  const setting = await readSetting(host.dir);
  if (!setting) return { reason: 'This workspace cites from no reference library.' };
  const source = host.referenceSources.get(setting.source);
  if (!source) return { reason: `This host has no ${setting.source}.` };
  if (!host.options.managePerson) return { reason: 'Reference libraries are reached with your own key, on your own computer.' };
  const lib = await refs(host).library(source, setting.library);
  if (!lib) return { reason: (await refs(host).credential(source.id)) ? `Your ${source.label} key does not reach ${setting.name || setting.library}.` : `Add your ${source.label} key in Settings › You to cite from ${setting.name || setting.library}.` };
  return { setting, source, lib };
}

export const referenceRoutes: Route[] = [
  route('GET', '/api/references', async ({ host, res }) => {
    const manage = !!host.options.managePerson;
    const sources = await Promise.all([...host.referenceSources.values()].map(async (s) => {
      const k = manage ? await refs(host).credential(s.id) : null;
      return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: k?.account ?? null };
    }));
    const setting = await readSetting(host.dir);
    const w = await workspaceLibrary(host);
    let copy = null;
    if ('lib' in w) {
      void refs(host).refresh(w.source, w.lib, w.setting.library);
      copy = { updated: w.lib.updated(), size: w.lib.size(), problem: refs(host).problem(w.source.id, w.setting.library) };
    }
    send(res, 200, { canConnect: manage, sources, workspace: setting, copy, reason: 'reason' in w && setting ? w.reason : null });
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

  route('POST', '/api/references/workspace', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ source: given('source'), library: z.string().catch(''), by: opaque }));
    const source = sourceOf(host, b.source);
    if (host.peers && !(await host.peers.access(REFERENCES_SETTING)).canWrite) throw new NotAllowed('You may not change what this workspace cites from');
    const before = await readSetting(host.dir);
    let next: ReferencesSetting | null = null;
    if (b.library) {
      const name = (await refs(host).credential(source.id))?.account.libraries.find((l) => l.id === b.library)?.name;
      if (!name) throw new HttpError(400, `Your ${source.label} key does not reach that library.`);
      next = { source: source.id, library: b.library, name, file: before?.file ?? DEFAULT_BIBLIOGRAPHY };
    }
    const by = personOf(b.by);
    const commit = await host.serial(async () => {
      await host.requireWritable();
      // Never through a link (0037). Nothing to cite from is a setting too, so that it merges as one.
      await writeWorkspaceFile(host.dir, REFERENCES_SETTING, next ? settingText(next) : '{}\n');
      return host.commitPaths([REFERENCES_SETTING], next ? `Cite from ${source.label}: ${next.name}` : 'Cite from no reference library', by && by.email ? [by] : []);
    });
    send(res, 200, { workspace: next, commit });
  }),

  route('POST', '/api/references/update', async ({ host, res }) => {
    personal(host);
    const w = await workspaceLibrary(host);
    if (!('lib' in w)) throw new HttpError(409, w.reason);
    await refs(host).refresh(w.source, w.lib, w.setting.library, { now: true });
    const problem = refs(host).problem(w.source.id, w.setting.library);
    if (problem) throw new HttpError(502, problem);
    send(res, 200, { updated: w.lib.updated(), size: w.lib.size() });
  }),

  route('GET', '/api/references/search', async ({ host, res, q }) => {
    const w = await workspaceLibrary(host);
    if (!('lib' in w)) return send(res, 200, { items: [], reason: w.reason });
    await refs(host).refresh(w.source, w.lib, w.setting.library);
    // What the bibliography the document cites from has already is offered as its own entry, not again.
    const file = q.get('file');
    let cited = new Map<string, string>();
    if (file) {
      try {
        cited = citedFrom(readEntries(await textOf(host, bibliographyPath(host, file)), file), w.source.id);
      } catch { /* not one to read: nothing is left out */ }
    }
    const limit = Math.min(50, Math.max(1, Number(q.get('limit')) || 8));
    const items = (await w.lib.search(q.get('q') ?? '', limit + cited.size)).filter((i) => !cited.has(i.id)).slice(0, limit);
    send(res, 200, { source: { id: w.source.id, label: w.source.label }, library: w.setting.name, items: items.map(summary), problem: refs(host).problem(w.source.id, w.setting.library) });
  }),

  route('POST', '/api/references/cite', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ item: given('item'), file: z.string().catch(''), by: opaque }));
    const w = await workspaceLibrary(host);
    if (!('lib' in w)) throw new HttpError(409, w.reason);
    const item = await w.lib.item(b.item);
    if (!item) throw new HttpError(404, `${w.setting.name || w.source.label} has no such item.`);
    const path = bibliographyPath(host, b.file || w.setting.file);
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    const by = personOf(b.by);
    const coAuthors = by && by.email ? [by] : [];
    const abs = host.resolvePath(path);
    const message = (key: string) => `Cite ${key} from ${w.source.label}`;
    let key = '';
    let commit: string | null;
    if (existsSync(abs)) {
      commit = await host.serial(async () => {
        await host.requireWritable();
        let added = false;
        try {
          await host.changeText(path, (text) => {
            const r = withItem(readEntries(text, path), item, w.source.id);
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
      const r = withItem([], item, w.source.id);
      key = r.key;
      commit = await host.serial(async () => {
        await host.requireWritable();
        return host.makeFiles([{ path, abs, data: entriesText(r.entries) }], () => (space ? host.commitIntoSpace(space, [path], message(key), coAuthors) : host.commitPaths([path], message(key), coAuthors)));
      });
    }
    send(res, 200, { key, file: path, entry: { ...summary(item), key }, commit });
  }),
];
