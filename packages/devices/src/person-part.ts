// The Devices feature's part for the person (0298): their devices as their settings have them, the core's until
// 0298 (`/api/devices`, and its watch telling pages a device synced), beside their PDF links (pdf-link-part.ts). The
// pairing itself is a credential, kept by the core (Settings › Components › Devices); whether a device's pages may be
// written from Kuraa (0252) is the Devices' setting, kept with the pairing. Its routes, beside the links':
//
//   GET    paired          each device, whose account its pairing reaches (never the pairing), what it may be sent,
//                          and whether its pages may be written (null where they cannot be)
//   POST   paired/writes   { device, on }: its pages written from Kuraa, or not
//
// And while it runs, each page of the person's is told when a device says it changed (`{ type: 'changed', device }`):
// what shows its marks or a document of its library asks again.
import type { FeatureResponse, Json, PersonContext, PersonSession } from '@kuraa/feature-kit/host';
import { DEVICES_SERVICE, type DevicesService } from '@kuraa/run-kit';
import { pdfLinksPart } from './pdf-link-part.js';

const fail = (status: number, error: string): FeatureResponse => ({ status, body: { error } });

/** The part, as the person's Kuraa starts it. */
export function devicesPart(ctx: PersonContext): PersonSession {
  const devices = ctx.service<DevicesService>(DEVICES_SERVICE);
  const links = pdfLinksPart(ctx);
  if (!devices) return links;
  const stops = devices.devices().map((d) => devices.onChange(d.id, () => ctx.tell({ type: 'changed', device: d.id })));
  return {
    routes: [
      ...(links.routes ?? []),
      {
        method: 'GET',
        path: 'paired',
        handle: async () => {
          const list = await Promise.all(devices.devices().map(async (d) => {
            const k = await devices.paired(d.id);
            const c = k ? await devices.connection(d.id) : null;
            return {
              id: d.id,
              label: d.label,
              account: k ? { name: k.account, ...(k.limits ? { limits: k.limits } : {}) } : null,
              // What it can do, once paired: the formats it may be sent.
              send: c?.send ? { formats: c.send.formats } : null,
              // Whether its pages may be written from Kuraa (0252), where they can be.
              writes: k ? await devices.writes(d.id) : null,
            };
          }));
          return { body: { devices: list } as unknown as Json };
        },
      },
      {
        method: 'POST',
        path: 'paired/writes',
        handle: async ({ body }) => {
          const b = (body ?? {}) as Record<string, unknown>;
          if (typeof b.device !== 'string' || typeof b.on !== 'boolean') return fail(400, 'Missing device, or “on” (true or false)');
          try {
            await devices.setWrites(b.device, b.on);
          } catch (e) {
            return fail(422, (e as Error).message);
          }
          return { body: { writes: b.on } };
        },
      },
    ],
    close: async () => {
      for (const stop of stops) stop();
      await links.close?.();
    },
  };
}
