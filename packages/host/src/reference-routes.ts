// The HTTP routes for reference libraries (decision 0177; references.ts keeps
// them), added to http.ts's table. A credential is its person's, and so is what
// they cite from (every library their key reaches, less those they switch off),
// so connecting one, and using it, is only where the host manages its person
// (managePerson: a hub on this computer, 0047), as their identity is: on a host
// open to the network, nobody uses its owner's key.
//
// What is the person's stays here: their key, and which libraries are on. What is
// done with the libraries (searching, citing, browsing, notes, and documents kept
// in step with notes) is the Library feature's (0196, step 10: @kuraa/library's
// references.ts and links.ts), given them as the core's `references` service
// (references-service.ts).
//
//   GET    /api/references           the sources, whose key each has (never the key), its libraries, which are on
//   POST   /api/references/key       { source, key }: checked with the source and kept on this computer
//   DELETE /api/references/key       ?source=: removed, with the copies kept with it
//   POST   /api/references/library   { source, library, on?, edits?, marks? }: a library switched on or off; its notes
//                                     editable from Kuraa (0191); a device's marks written to its PDFs (0251)
//   POST   /api/references/update    { source? }: the libraries switched on brought up to date now
import { z } from 'zod';
import { NOT_HERE, refs, whyNone } from './references-service.js';
import { keptChanged, setShared, sharingOf } from './shared-credentials.js';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

export function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
}

function sourceOf(host: Host, id: unknown) {
  const s = typeof id === 'string' ? host.referenceSources.get(id) : undefined;
  if (!s) throw new HttpError(404, 'This host has no such reference library.');
  return s;
}

export const referenceRoutes: Route[] = [
  route('GET', '/api/references', async ({ host, res }) => {
    const manage = !!host.options.managePerson;
    const sources = await Promise.all([...host.referenceSources.values()].map(async (s) => {
      const k = manage ? await refs(host).credential(s.id) : null;
      // Whether it is on all your computers, and may be (0206).
      const sharing = manage ? await sharingOf(host, 'references', s.id) : null;
      if (!k) return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: null, sharing };
      const libraries = await Promise.all(k.account.libraries.map(async (l) => {
        const on = l.read && !k.off?.includes(l.id);
        const edits = !!k.edits?.includes(l.id);
        // Whether a device's marks may be written to its PDFs (0251).
        const marks = !!k.marks?.includes(l.id);
        const lib = on ? await refs(host).library(s, l.id) : null;
        // Looked at: brought up to date in the background, if it has never been or is stale.
        if (lib) void refs(host).refresh(s, lib, l.id, { background: true });
        return { ...l, on, edits, marks, copy: lib ? { updated: lib.updated(), size: lib.size(), problem: refs(host).problem(s.id, l.id) } : null };
      }));
      return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: { name: k.account.name, libraries }, sharing };
    }));
    send(res, 200, { canConnect: manage, sources });
  }),

  route('POST', '/api/references/key', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), key: given('key') }));
    const source = sourceOf(host, b.source);
    try {
      const account = await refs(host).connect(source, b.key);
      // On all your computers: the new key goes to them too (0206).
      await keptChanged(host, 'references', source.id).catch((e: Error) => host.log(`${source.label}: not shared again: ${e.message}`));
      send(res, 200, { account });
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('DELETE', '/api/references/key', async ({ host, res, q }) => {
    personal(host);
    const source = sourceOf(host, q.get('source'));
    await refs(host).disconnect(source.id);
    // Removed here: off your other computers too, where it was on them (0206).
    await keptChanged(host, 'references', source.id).catch((e: Error) => host.log(`${source.label}: not taken off your other computers: ${e.message}`));
    send(res, 200, { ok: true });
  }),

  // A key put on all your computers, or taken off them (0206): sealed in your settings' store for your own computers.
  route('POST', '/api/references/share', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), on: z.boolean({ error: '“on” is true or false' }) }));
    const source = sourceOf(host, b.source);
    await setShared(host, 'references', source.id, b.on);
    send(res, 200, { sharing: await sharingOf(host, 'references', source.id) });
  }),

  route('POST', '/api/references/library', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), library: given('library'), on: z.boolean().optional(), edits: z.boolean().optional(), marks: z.boolean().optional() }));
    const source = sourceOf(host, b.source);
    try {
      if (b.on !== undefined) await refs(host).setOn(source.id, b.library, b.on);
      if (b.edits !== undefined) await refs(host).setEdits(source.id, b.library, b.edits);
      if (b.marks !== undefined) await refs(host).setMarks(source.id, b.library, b.marks);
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

];
