// The HTTP routes for the person's PDF links (0251; pdf-links.ts keeps them), added to http.ts's table: a PDF on a
// device linked to a file in a reference library, its marks written to the library as its own annotations. Only where
// the host manages its person, as their keys and pairings are: nothing here is a workspace's.
//
//   GET    /api/pdf-links             every link, and how it stands
//   POST   /api/pdf-links/send        { device, source, library, item, file }: the library's PDF sent to the device, linked
//   POST   /api/pdf-links/link        { device, document, source, library, item, file }: a PDF on the device linked (the same file)
//   POST   /api/pdf-links/copy        { …as link }: what is marked on it written to the library once, nothing linked
//   GET    /api/pdf-links/match       ?device=&document=: the library's file that a PDF on the device is (by its MD5), or null
//   POST   /api/pdf-links/keep        { id }: kept in step now (a stopped one tried again)
//   DELETE /api/pdf-links             ?id=: the link ended; what was written stays in the library
import { createHash } from 'node:crypto';
import type { Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { pdfLinks, worldOf } from './pdf-link-host.js';
import { personReferences } from './references.js';

const route = (method: Route['method'], path: string, handle: Route['handle']): Route => ({ method, path, handle });

const NOT_HERE = 'PDFs on your devices are linked to your libraries with your own pairing and key, only on the computer running this host, while it is not open to the network.';

function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
}

/** What a request may do, in words for people where it cannot (422), not as the host failing. */
async function said<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(422, (e as Error).message);
  }
}

const target = { device: given('device'), source: given('source'), library: given('library'), item: given('item'), file: given('file') };

export const pdfLinkRoutes: Route[] = [
  route('GET', '/api/pdf-links', async ({ host, res }) => {
    personal(host);
    send(res, 200, { links: await pdfLinks(host).list() });
  }),

  route('POST', '/api/pdf-links/send', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body(target));
    send(res, 200, { link: await said(() => pdfLinks(host).send(b)) });
  }),

  route('POST', '/api/pdf-links/link', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ ...target, document: given('document') }));
    send(res, 200, { link: await said(() => pdfLinks(host).link(b)) });
  }),

  route('POST', '/api/pdf-links/copy', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ ...target, document: given('document') }));
    send(res, 200, await said(() => pdfLinks(host).copy(b)));
  }),

  route('GET', '/api/pdf-links/match', async ({ host, res, q }) => {
    personal(host);
    const device = q.get('device') ?? '';
    const document = q.get('document') ?? '';
    if (!device || !document) throw new HttpError(400, 'Missing device or document');
    const match = await said(async () => {
      const world = worldOf(host);
      const c = await world.device(device);
      if (!c?.send?.find) throw new Error(`Pair your ${world.label('device', device)} first, in Settings › Components › Devices.`);
      const doc = await c.send.find(document);
      if (!doc) throw new Error(`That document is no longer on your ${world.label('device', device)}.`);
      const md5 = createHash('md5').update(await c.send.file(doc)).digest('hex');
      // Each library the person's keys reach that is switched on, in turn: the first with that file.
      for (const source of host.referenceSources.values()) {
        for (const info of await personReferences((m) => host.log(m)).onLibraries(source.id)) {
          const lib = await world.library(source.id, info.id);
          const found = lib?.fileByHash ? await lib.fileByHash(md5) : null;
          if (!found || !lib) continue;
          const it = await lib.item(found.item);
          return { source: source.id, sourceLabel: source.label, library: info.id, libraryName: info.name, item: found.item, file: found.key, title: String(it?.csl.title ?? ''), mayWrite: await world.mayWrite(source.id, info.id) };
        }
      }
      return null;
    });
    send(res, 200, { match });
  }),

  route('POST', '/api/pdf-links/keep', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ id: given('id') }));
    send(res, 200, { link: await said(() => pdfLinks(host).keepNow(b.id)) });
  }),

  route('DELETE', '/api/pdf-links', async ({ host, res, q }) => {
    personal(host);
    const id = q.get('id');
    if (!id) throw new HttpError(400, 'Missing id');
    await said(() => pdfLinks(host).unlink(id));
    send(res, 200, { ok: true });
  }),
];
