// The Devices feature's part for the person (0298; the broker of devices since 0427 §4): the devices its providers
// give (broker.ts), offered as its service (`devices.connections`) to its own workspace part, beside their PDF links
// (pdf-link-part.ts). Each pairing is its provider's credential, entered in the provider's row in Settings › Components ›
// You; whether a device may be changed from Kuraa (0252) is Devices' setting for the person. Its routes (./routes.ts),
// beside the links':
//
//   GET    paired          each device, whose account its pairing reaches (never the pairing), what it may be sent,
//                          whether it may be changed from Kuraa (null where it cannot be), and its provider's feature
//   POST   paired/writes   { device, on }: changed from Kuraa, or not
//
// And while it runs, each page of the person's is told when a device says it changed (`{ type: 'changed', device }`):
// what shows its marks or a document of its library asks again.
import { offer, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import { deviceBroker } from './broker.js';
import { DEVICE_CONNECTIONS } from './contract.js';
import { pdfLinksPart } from './pdf-link-part.js';
import { PAIRED, PAIRED_WRITES } from './routes.js';
import { served } from './served.js';

/** The part, as the person's Kuraa starts it. */
export function devicesPart(ctx: PersonContext): PersonPart {
  const devices = deviceBroker(ctx);
  const links = pdfLinksPart(ctx, devices);
  // Each page told of each device's change, as devices come (their providers' parts start beside this one).
  const telling = new Map<string, () => void>();
  const tellAll = () => {
    for (const d of devices.devices()) {
      if (!telling.has(d.id)) telling.set(d.id, devices.onChange(d.id, () => ctx.tell({ type: 'changed', device: d.id })));
    }
  };
  const stopTelling = ctx.onContributions(tellAll);
  tellAll();
  return {
    services: [offer(DEVICE_CONNECTIONS, devices)],
    routes: [
      ...(links.routes ?? []),
      served(PAIRED, async () => ({
        devices: await Promise.all(devices.devices().map(async (d) => {
          const k = await devices.paired(d.id);
          const c = k ? await devices.connection(d.id) : null;
          return {
            id: d.id,
            label: d.label,
            feature: d.feature,
            account: k ? { name: k.account, ...(k.limits ? { limits: k.limits } : {}) } : null,
            // What it can do, once paired: the formats it may be sent.
            send: c?.send ? { formats: c.send.formats } : null,
            // Whether it may be changed from Kuraa (0252), where it can be.
            writes: k ? await devices.writes(d.id) : null,
          };
        })),
      })),
      served(PAIRED_WRITES, async ({ body }) => {
        await devices.setWrites(body.device, body.on);
        return { writes: body.on };
      }),
    ],
    close: async () => {
      stopTelling();
      for (const stop of telling.values()) stop();
      await links.close?.();
      devices.close();
    },
  };
}
