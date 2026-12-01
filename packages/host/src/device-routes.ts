// The HTTP routes for devices (decision 0181; devices.ts keeps them), added to
// http.ts's table. A pairing is its person's, a setting of theirs, so pairing,
// and sending with it, is only where the host manages its person (managePerson:
// a hub on this computer, 0047), as their identity and their reference
// libraries' keys are: on a host open to the network, nobody uses its owner's
// pairing. Nothing here writes to the workspace.
//
//   GET    /api/devices          the devices, whose account each reaches (never the pairing), and what each can do
//   POST   /api/devices/pair     { device, code }: paired, and kept on this computer
//   DELETE /api/devices/pair     ?device=: the pairing removed, with what the component remembered
//   POST   /api/devices/send     { device, path, comments? }: the document's latest PDF (a folder compiled: its path
//                                ending in `/`) sent to the device, with the comments given drawn in (step 4):
//                                where it went
//   GET    /api/devices/marks    ?path=&fresh=: the marks made on what was sent of a document (step 2: highlights),
//                                each placed in its text as it is now; read from the devices, written nowhere
//   GET    /api/devices/captures what can be brought in (step 5: notebooks in the Kuraa folder), by device
//   POST   /api/devices/take     { device, id, folder, by }: one brought in as a new document there: its path
//   POST   /api/devices/link     { device, id, folder, by }: one brought in as a document linked to it (0191), kept in
//                                step from the device, read only here: its path (the one linked already, if any)
//   GET    /api/devices/overview ?fresh=: each device, whose account it reaches, the documents sent to it from this
//                                workspace with their marks (and how many are not kept), its notebooks to bring in
//   GET    /api/devices/library  ?device=: every folder and document on it, to browse (names alone)
//   GET    /api/devices/document ?device=&id=: one document of its library, read now to show: a PDF or an EPUB as
//                                it is there (its type, never sniffed, nothing in it run), a notebook's pages as JSON
import type { Route } from './http.js';
import { readChecked, send } from './http.js';
import { z } from 'zod';
import { body, given, opaque, personOf } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { bringIn, capturesOf, personDevices, sendDocument } from './devices.js';
import { linkNotebook } from './device-links.js';
import { marksFor } from './device-marks.js';
import { libraryOf, openOn, overviewOf } from './device-library.js';

const route = (method: Route['method'], path: string, handle: Route['handle']): Route => ({ method, path, handle });

const NOT_HERE = 'Devices are paired with your own account, only on the computer running this host, while it is not open to the network.';

const devices = (host: Host) => personDevices((m) => host.log(m));

/** Comments to draw into what is sent (step 4), as the annotations feature gives them: bounded, as any request is. */
export const Comments = z.array(z.object({
  quote: z.object({ exact: z.string().min(1).max(20_000), prefix: z.string().max(200).optional(), suffix: z.string().max(200).optional() }).nullable(),
  by: z.string().max(200),
  text: z.string().max(20_000),
  highlightOnly: z.boolean().optional(),
  replies: z.array(z.object({ by: z.string().max(200), text: z.string().max(20_000) })).max(500),
})).max(2_000).optional();

function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
}

function deviceOf(host: Host, id: unknown) {
  const d = typeof id === 'string' ? host.devices.get(id) : undefined;
  if (!d) throw new HttpError(404, 'This host has no such device.');
  return d;
}

/** A document's path, or a folder's to compile (ending in `/`, the top level `/`). */
function pathOf(host: Host, v: string): string {
  if (v === '/') return '/';
  if (v.endsWith('/')) return `${host.relPath(v.replace(/\/+$/, ''))}/`;
  return host.relPath(v);
}

export const deviceRoutes: Route[] = [
  route('GET', '/api/devices', async ({ host, res }) => {
    const manage = !!host.options.managePerson;
    const list = await Promise.all([...host.devices.values()].map(async (d) => {
      const k = manage ? await devices(host).paired(d.id) : null;
      const c = k ? await devices(host).connection(d) : null;
      return {
        id: d.id,
        label: d.label,
        description: d.description ?? '',
        pairing: d.pairing,
        reach: d.reach,
        account: k ? { name: k.account.name, ...(k.account.limits ? { limits: k.account.limits } : {}) } : null,
        // What it can do, once paired: the formats it may be sent.
        send: c?.send ? { formats: c.send.formats } : null,
      };
    }));
    send(res, 200, { canPair: manage, devices: list });
  }),

  route('POST', '/api/devices/pair', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ device: given('device'), code: given('code') }));
    const device = deviceOf(host, b.device);
    try {
      const account = await devices(host).pair(device, b.code);
      send(res, 200, { account });
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('DELETE', '/api/devices/pair', async ({ host, res, q }) => {
    personal(host);
    await devices(host).unpair(deviceOf(host, q.get('device')).id);
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/devices/send', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ device: given('device'), path: given('path'), comments: Comments }));
    const device = deviceOf(host, b.device);
    const path = pathOf(host, b.path);
    try {
      const item = await sendDocument(host, device, path, b.comments);
      send(res, 200, { name: item.name, folder: item.folder, device: device.label, ...(item.inMargin !== undefined ? { inMargin: item.inMargin, atEnd: item.atEnd } : {}) });
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('GET', '/api/devices/captures', async ({ host, res }) => {
    personal(host);
    try {
      send(res, 200, { captures: await capturesOf(host) });
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('POST', '/api/devices/take', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ device: given('device'), id: given('id'), folder: z.string().max(4096).catch(''), by: opaque }));
    const device = deviceOf(host, b.device);
    const folder = b.folder.trim() ? `${host.relPath(b.folder.replace(/\/+$/, ''))}/` : '';
    try {
      const { path, files } = await bringIn(host, device, b.id, folder, personOf(b.by));
      send(res, 200, { path, files });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('POST', '/api/devices/link', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ device: given('device'), id: given('id'), folder: z.string().max(4096).catch(''), by: opaque }));
    const device = deviceOf(host, b.device);
    const folder = b.folder.trim() ? `${host.relPath(b.folder.replace(/\/+$/, ''))}/` : '';
    try {
      send(res, 200, await linkNotebook(host, device, b.id, folder, personOf(b.by)));
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('GET', '/api/devices/overview', async ({ host, res, q }) => {
    personal(host);
    send(res, 200, { devices: await overviewOf(host, { fresh: q.get('fresh') === '1' }) });
  }),

  route('GET', '/api/devices/library', async ({ host, res, q }) => {
    personal(host);
    const device = deviceOf(host, q.get('device'));
    try {
      send(res, 200, await libraryOf(host, device));
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('GET', '/api/devices/document', async ({ host, res, q }) => {
    personal(host);
    const device = deviceOf(host, q.get('device'));
    let doc;
    try {
      doc = await openOn(host, device, q.get('id') ?? '');
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
    if (doc.format === 'notebook') return send(res, 200, doc);
    // As the workspace's own files are given (`/api/raw`): its type, never sniffed, and nothing in it run.
    res.writeHead(200, {
      'content-type': doc.format === 'pdf' ? 'application/pdf' : 'application/epub+zip',
      'content-length': String(doc.bytes.length),
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      'x-kuraa-name': encodeURIComponent(doc.name),
      ...(doc.format === 'epub' ? { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${doc.name}.epub`)}` } : {}),
    });
    res.end(Buffer.from(doc.bytes));
  }),

  route('GET', '/api/devices/marks', async ({ host, res, q }) => {
    personal(host);
    const path = host.relPath(q.get('path') ?? '');
    send(res, 200, await marksFor(host, path, { fresh: q.get('fresh') === '1' }));
  }),
];
