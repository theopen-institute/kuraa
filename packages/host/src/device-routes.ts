// The HTTP routes for devices (decision 0181; devices.ts keeps them), added to
// http.ts's table. A pairing is its person's, a setting of theirs, so pairing is
// only where the host manages its person (managePerson: a hub on this computer,
// 0047), as their identity and their reference libraries' keys are: on a host
// open to the network, nobody uses its owner's pairing. Nothing here writes to the
// workspace.
//
// What is the person's stays here: their pairings. What is done with the devices
// (sending, the marks made on what was sent, their libraries, notebooks brought in
// and linked) is the Devices feature's (0196, step 10: @kuraa/devices), given them
// as the core's `devices` service (devices-service.ts).
//
// The pairing itself is kept, removed and shared as every credential is (credential-routes.ts, 0298).
//
//   GET    /api/devices          the devices, whose account each reaches (never the pairing), and what each can do
//   POST   /api/devices/writes   { device, on }: its pages may be written from Kuraa (0252), or not
import type { Route } from './http.js';
import { readChecked, send } from './http.js';
import { z } from 'zod';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { personDevices } from './devices.js';

const route = (method: Route['method'], path: string, handle: Route['handle']): Route => ({ method, path, handle });

const NOT_HERE = 'Devices are paired with your own account, only on the computer running this host, while it is not open to the network.';

const devices = (host: Host) => personDevices((m) => host.log(m), () => host.shown);

function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
}

function deviceOf(host: Host, id: unknown) {
  const d = typeof id === 'string' ? host.devices.get(id) : undefined;
  if (!d) throw new HttpError(404, 'This host has no such device.');
  return d;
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
        account: k ? { name: k.account.name, ...(k.account.limits ? { limits: k.account.limits } : {}) } : null,
        // What it can do, once paired: the formats it may be sent.
        send: c?.send ? { formats: c.send.formats } : null,
        // Whether its pages may be written from Kuraa (0252), where they can be: null where the device cannot.
        writes: c?.pages?.edit ? await devices(host).writes(d.id) : null,
      };
    }));
    send(res, 200, { canPair: manage, devices: list });
  }),

  // Its pages written from Kuraa, or not (0252): the person's switch, kept with the pairing here.
  route('POST', '/api/devices/writes', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ device: given('device'), on: z.boolean({ error: '“on” is true or false' }) }));
    const device = deviceOf(host, b.device);
    try {
      await devices(host).setWrites(device.id, b.on);
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
    send(res, 200, { writes: b.on });
  }),

];
