// The core's `devices` service (0196 §5, step 10): the person's devices, with their own pairing, for the feature that
// sends to them, places the marks made on what was sent, browses their libraries and brings notebooks in (the Devices
// feature). What stays the core's is the person's (their pairings) and rendering's: the PDF a document is sent as
// (where it came from written in, comments drawn in: devices.ts, device-comments.ts), and a PDF's text (pdf-text.ts).
// Apart from the routes (device-routes.ts), which the host's HTTP table holds: the host makes this service as it
// starts, before that table is there.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { DevicesService, KeptFile } from '@kuraa/run-kit';
import type { Host } from './host.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { originOf, personDevices, titleOf, withOrigin, workspaceOrigin } from './devices.js';
import { withComments } from './device-comments.js';
import { pdfText, placeInk } from './pdf-text.js';
import { HttpError } from './errors.js';

const devicesOf = (host: Host) => personDevices((m) => host.log(m));

/** A name for a file kept beside the person's pairings: lowercase words, digits and dashes, in folders. */
const KEPT_NAME = /^[a-z0-9][a-z0-9-]{0,80}(?:\/[a-z0-9][a-z0-9-]{0,80}){0,2}$/;

/**
 * A file kept beside the person's pairings (`<their folder>/devices/<name>.json`, or for one workspace
 * `<name>/<the workspace's folder, hashed>.json`): where the core kept what keeps a linked notebook in step
 * (`links`) before the Devices feature did (0196, step 10), so that what was kept stays.
 */
function keptFile(host: Host, name: string, workspace: boolean): KeptFile {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept with your pairings`);
  const base = join(dirname(personFile()), 'devices');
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

/** A document's path, or a folder's to compile (ending in `/`, the top level `/`), as the workspace has it. */
function pathOf(host: Host, v: string): string {
  if (v === '/') return '/';
  if (v.endsWith('/')) return `${host.relPath(v.replace(/\/+$/, ''))}/`;
  return host.relPath(v);
}

/** The service, for one host: given (Host.coreServices) only where it manages its person. */
export function devicesService(host: Host): DevicesService {
  const device = (id: string) => {
    const d = host.devices.get(id);
    if (!d) throw new HttpError(404, 'This host has no such device.');
    return d;
  };
  return {
    devices: () => [...host.devices.values()].map((d) => ({ id: d.id, label: d.label })),
    paired: async (id) => {
      const k = await devicesOf(host).paired(device(id).id);
      return k ? { account: k.account.name } : null;
    },
    connection: (id) => devicesOf(host).connection(device(id)),
    onChange: (id, fn) => devicesOf(host).onChange(device(id), fn),
    sendable: async (asked, comments) => {
      const path = pathOf(host, asked);
      const pdf = await host.renders.output(path, 'pdf');
      if (!pdf) throw new HttpError(422, 'Render it as a PDF first.');
      const workspace = await workspaceOrigin(host);
      const made = await host.renders.madeFrom(path, 'pdf');
      const stamped = await withOrigin(new Uint8Array(pdf), { workspace: workspace ?? '', name: host.name, path, commit: made?.commit ?? null, sent: new Date().toISOString() });
      const drawn = comments?.length ? await withComments(stamped, comments) : null;
      return { pdf: drawn?.pdf ?? stamped, title: await titleOf(host, path), workspace: host.name, ...(drawn ? { inMargin: drawn.inMargin, atEnd: drawn.atEnd } : {}) };
    },
    origin: (pdf) => originOf(pdf),
    workspace: () => workspaceOrigin(host),
    pdfText: (pdf) => pdfText(pdf),
    placeInk: (page, box) => placeInk(page, box),
    kept: (name, o) => keptFile(host, name, !!o?.workspace),
  };
}
