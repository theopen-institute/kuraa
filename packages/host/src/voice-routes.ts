// The HTTP routes for the person's keys to cloud voices (0254, step 4), added to http.ts's table, as reference
// libraries' are (reference-routes.ts): a key is its person's setting, kept on this computer, so it is given and used
// only where the host manages its person. Reading with the voices is the reader's (the core's `voices` service, for
// its host half); what is the person's (their keys) is here, for Settings › Components › Voices.
//
//   GET    /api/voices          the voice sources that need a key: whose key each has (never the key), what the
//                               service says it does with what it is sent, whether the key is on all your computers
//   POST   /api/voices/key      { source, key }: checked with the service and kept on this computer
//   DELETE /api/voices/key      ?source=: removed
//   POST   /api/voices/share    { source, on }: the key on all your computers, or taken off them (0206)
import { z } from 'zod';
import { VOICES_SERVICE, type VoicesService } from '@kuraa/run-kit';
import { setShared, sharingOf } from './shared-credentials.js';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { voiceKeys } from './voices-service.js';

const NOT_HERE = 'Keys to voices are kept only on the computer running this host, while it is not open to the network.';
const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

function service(host: Host): VoicesService {
  const s = host.options.managePerson ? (host.coreServices.get(VOICES_SERVICE)?.() as VoicesService | null) : null;
  if (!s) throw new HttpError(404, NOT_HERE);
  return s;
}

function sourceOf(host: Host, id: unknown) {
  const s = typeof id === 'string' ? host.voiceSources.get(id) : undefined;
  if (!s?.credential) throw new HttpError(404, 'This host has no such voice service.');
  return s;
}

export const voiceRoutes: Route[] = [
  route('GET', '/api/voices', async ({ host, res }) => {
    const manage = !!host.options.managePerson;
    const keys = voiceKeys();
    const sources = await Promise.all([...host.voiceSources.values()].filter((s) => s.credential).map(async (s) => {
      const k = manage ? await keys.read(s.id) : null;
      const sharing = manage ? await sharingOf(host, 'voices', s.id) : null;
      return { id: s.id, label: s.label, description: s.description, credential: s.credential, privacy: s.privacy ?? null, sendsTo: s.sendsTo ?? null, account: k ? { name: k.account.name } : null, sharing };
    }));
    send(res, 200, { canConnect: manage, sources });
  }),

  route('POST', '/api/voices/key', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ source: given('source'), key: given('key') }));
    const source = sourceOf(host, b.source);
    // Checked with the service (refused, in its words: 422); on all your computers, where it was (the service says).
    send(res, 200, { account: await service(host).connect(source.id, b.key) });
  }),

  route('DELETE', '/api/voices/key', async ({ host, res, q }) => {
    const source = sourceOf(host, q.get('source'));
    await service(host).disconnect(source.id);
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/voices/share', async ({ host, req, res }) => {
    service(host);
    const b = await readChecked(req, body({ source: given('source'), on: z.boolean({ error: '“on” is true or false' }) }));
    const source = sourceOf(host, b.source);
    await setShared(host, 'voices', source.id, b.on);
    send(res, 200, { sharing: await sharingOf(host, 'voices', source.id) });
  }),
];
