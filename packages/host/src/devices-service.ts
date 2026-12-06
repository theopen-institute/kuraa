// The core's `devices` service (0196 §5, step 10): the person's devices, with their own pairing, for the feature that
// sends to them, places the marks made on what was sent, browses their libraries and brings notebooks in (the Devices
// feature). What stays the core's is the person's (their pairings) and rendering's: the PDF a document is sent as,
// as rendered, and where it came from. What is drawn into it and read from it is the device component's (0242).
// Apart from the routes (device-routes.ts), which the host's HTTP table holds: the host makes this service as it
// starts, before that table is there.
import type { DeviceConnection, DevicesService } from '@kuraa-writer/run-kit';
import type { Host } from './host.js';
import { keptFile, personFolderOf } from './kept-files.js';
import { personDevices, titleOf, workspaceOrigin } from './devices.js';
import { HttpError } from './errors.js';
import { notAWorkspace } from './references-service.js';

/** The person folder of a host given the service: its person's own, or its seat's (0385). */
function folderOf(host: Host): string {
  const folder = personFolderOf(host);
  if (folder === null) throw new HttpError(404, 'This host keeps nobody’s devices.');
  return folder;
}

const devicesOf = (host: Host) => personDevices(folderOf(host), (m) => host.log(m), () => host.shown);

/** A document's path, or a folder's to compile (ending in `/`, the top level `/`), as the workspace has it. */
function pathOf(host: Host, v: string): string {
  if (v === '/') return '/';
  if (v.endsWith('/')) return `${host.relPath(v.replace(/\/+$/, ''))}/`;
  return host.relPath(v);
}

/** Whether a device's connection can change anything there from Kuraa (0252, 0390): what the person's switch is for. */
const changes = (c: DeviceConnection) => !!(c.pages?.edit || c.library?.makeFolder || c.library?.trash);

/** The service, for one host: given (Host.coreServices) only where it manages its person, or is a seat that keeps its person's devices (0385). */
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
      return k ? { account: k.account.name, ...(k.account.limits ? { limits: k.account.limits } : {}) } : null;
    },
    writes: async (id) => {
      const d = device(id);
      const c = await devicesOf(host).connection(d);
      return c && changes(c) ? devicesOf(host).writes(d.id) : null;
    },
    setWrites: (id, on) => devicesOf(host).setWrites(device(id).id, on),
    // Without what changes the device (its pages' `edit`, 0252; its library's `makeFolder` and `trash`, 0390) while
    // changing it from Kuraa is off: the person's switch, asked at each use.
    connection: async (id) => {
      const d = device(id);
      const c = await devicesOf(host).connection(d);
      if (!c || !changes(c) || await devicesOf(host).writes(d.id)) return c;
      const out = { ...c };
      if (c.pages) {
        const { edit: _off, ...pages } = c.pages;
        out.pages = pages;
      }
      if (c.library) {
        const { makeFolder: _f, trash: _t, ...library } = c.library;
        out.library = library;
      }
      return out;
    },
    onChange: (id, fn) => devicesOf(host).onChange(device(id), fn),
    rendered: async (asked) => {
      const path = pathOf(host, asked);
      const pdf = await host.renders.output(path, 'pdf');
      if (!pdf) throw new HttpError(422, 'Render it as a PDF first.');
      const workspace = await workspaceOrigin(host);
      const made = await host.renders.madeFrom(path, 'pdf');
      const origin = { workspace: workspace ?? '', name: host.name, path, commit: made?.commit ?? null, sent: new Date().toISOString() };
      return { pdf: new Uint8Array(pdf), title: await titleOf(host, path), workspace: host.name, origin };
    },
    workspace: () => workspaceOrigin(host),
    kept: (name, o) => keptFile(folderOf(host), 'devices', 'your pairings', name, o?.workspace ? host.dir : null),
  };
}

/** The service as a feature's person part has it (0298, step 1): the person's devices, nothing of a workspace's. */
export function personDevicesService(host: Host): DevicesService {
  const s = devicesService(host);
  return {
    ...s,
    rendered: () => Promise.reject(notAWorkspace('A document rendered')),
    workspace: () => Promise.reject(notAWorkspace('Where a PDF came from')),
    kept: (name, o) => {
      if (o?.workspace) throw notAWorkspace('A file kept for one workspace');
      return s.kept(name);
    },
  };
}
