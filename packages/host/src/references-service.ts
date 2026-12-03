// The core's `references` service (0196 §5, step 10): the person's reference libraries, with their own key, for the
// feature that cites, browses and reads notes with them (the Library). Apart from the routes (reference-routes.ts),
// which the host's HTTP table holds: the host makes this service as it starts, before that table is there.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { KeptFile, ReferencesService } from '@kuraa/run-kit';
import type { Host } from './host.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { personReferences } from './references.js';

export const refs = (host: Host) => personReferences((m) => host.log(m));

export const NOT_HERE = 'Reference libraries are reached with your own key, only on the computer running this host, while it is not open to the network.';

/** How often the person's keys are looked at again, for the sources watched with them. */
const WATCH_CHECK_MS = 60_000;

/** Why nothing can be searched, where nothing can: not here, no key, or every library switched off. */
export async function whyNone(host: Host): Promise<string> {
  if (!host.options.managePerson) return NOT_HERE;
  const labels = [...host.referenceSources.values()].map((s) => s.label);
  for (const s of host.referenceSources.values()) if (await refs(host).credential(s.id)) return 'Every library your key reaches is switched off, in Settings › Components › Reference libraries.';
  return labels.length ? `Add your ${labels.join(' or ')} key in Settings › Components › Reference libraries to cite from your library.` : 'This host has no reference libraries.';
}

/** A name for a file kept beside the person's key: lowercase words, digits and dashes, in folders. */
const KEPT_NAME = /^[a-z0-9][a-z0-9-]{0,80}(?:\/[a-z0-9][a-z0-9-]{0,80}){0,2}$/;

/**
 * A file kept beside the person's key (`<their folder>/references/<name>.json`, or for one workspace
 * `<name>/<the workspace's folder, hashed>.json`): where the core kept what keeps a link in step (`links`) and a
 * note's text not yet sent (`drafts/…`) before the Library did (0196, step 10), so that what was kept stays.
 */
function keptFile(host: Host, name: string, workspace: boolean): KeptFile {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept with your key`);
  const base = join(dirname(personFile()), 'references');
  const file = workspace ? join(base, name, `${createHash('sha256').update(host.dir).digest('hex').slice(0, 24)}.json`) : join(base, `${name}.json`);
  return {
    read: () => readFile(file, 'utf8').catch(() => null),
    write: async (text) => {
      await mkdir(dirname(file), { recursive: true });
      await writePrivate(file, text);
    },
    remove: () => rm(file, { force: true }),
  };
}

/** A workspace's member, asked of the service as a person part has it (0298): no workspace is its. */
export const notAWorkspace = (what: string) => new Error(`${what} is a workspace's, and a person part has none.`);

/** The service as a feature's person part has it (0298, step 1): the person's, with nothing kept for one workspace. */
export function personReferencesService(host: Host): ReferencesService {
  const s = referencesService(host);
  return {
    ...s,
    kept: (name, o) => {
      if (o?.workspace) throw notAWorkspace('A file kept for one workspace');
      return s.kept(name);
    },
  };
}

/** The service, for one host: given (Host.coreServices) only where it manages its person. */
export function referencesService(host: Host): ReferencesService {
  return {
    sources: () => [...host.referenceSources.values()].map((s) => ({ id: s.id, label: s.label })),
    opened: async () => (await refs(host).onOpened(host.referenceSources.values())).map((l) => ({ source: { id: l.source.id, label: l.source.label }, info: l.info, library: l.lib })),
    refresh: async (l, o) => {
      const source = host.referenceSources.get(l.source.id);
      if (source) await refs(host).refresh(source, l.library, l.info.id, o?.now ? { now: true } : { background: true });
    },
    problem: (l) => refs(host).problem(l.source.id, l.info.id),
    whyNone: () => whyNone(host),
    editsOn: (l) => refs(host).editsOn(l.source.id, l.info.id),
    library: async (sourceId, library) => {
      const source = host.referenceSources.get(sourceId);
      const k = source ? await refs(host).credential(source.id) : null;
      const info = k?.account.libraries.find((l) => l.id === library);
      const lib = source && info ? await refs(host).library(source, library) : null;
      if (!source || !info || !lib) return null;
      // Its copy as it is now, once it is old: made first where it never was.
      await refs(host).refresh(source, lib, library);
      return { source: { id: source.id, label: source.label }, info, library: lib };
    },
    marksOn: (l) => refs(host).marksOn(l.source.id, l.info.id),
    // Each source that can tell, watched with the person's key, and again with another as it changes.
    watch: (onChange) => {
      const watchers = new Map<string, { credential: string; stop: () => void }>();
      let stopped = false;
      const check = async () => {
        try {
          for (const s of host.referenceSources.values()) {
            if (!s.watch) continue;
            const k = await refs(host).credential(s.id);
            if (stopped) return;
            const w = watchers.get(s.id);
            if (w && w.credential !== k?.credential) {
              w.stop();
              watchers.delete(s.id);
            }
            if (k && !watchers.has(s.id)) {
              const ctx = { cacheDir: join(dirname(personFile()), 'references', 'cache', s.id), log: (m: string) => host.log(m) };
              watchers.set(s.id, { credential: k.credential, stop: s.watch(k.credential, () => onChange(), ctx) });
            }
          }
        } catch (e) {
          host.log(`could not watch your reference libraries for changes: ${(e as Error).message}`);
        }
      };
      void check();
      const timer = setInterval(() => void check(), WATCH_CHECK_MS);
      timer.unref?.();
      return () => {
        stopped = true;
        clearInterval(timer);
        for (const w of watchers.values()) w.stop();
        watchers.clear();
      };
    },
    kept: (name, o) => keptFile(host, name, !!o?.workspace),
  };
}
