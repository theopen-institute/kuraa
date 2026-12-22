// A server's wake relay (0400), as a server's component (1001 §6): where whoever runs the server gives it the app's push
// key (its options: `kuraa server components server-push keyFile=… keyId=… team=…`, or --push-key, --push-key-id,
// --push-team, --push-topic), its web side answers `/push/register` (a phone's push token, given a wake token),
// `/push/wake` (a device with work for that phone) and `/push/forget`, each a POST of JSON, at the top of its paths where
// phones and devices already out ask. Its registrations kept in its own folder. Without the key it does not start: the
// core says which options it needs.
import { join } from 'node:path';
import { defineRoute, routeError } from '@kuraa-writer/feature-kit';
import { defineHost, serverRoute, type HostFeature, type ServerContext } from '@kuraa-writer/host-kit';
import { z } from 'zod';
import { apnsSender, PushRelay, type PushOptions, type PushSender } from './relay.js';

export { PushRelay, REGISTRATION_UNUSED_MS, WAKE_GAP_MS, type Pushed, type PushSender } from './relay.js';

/** What each call is sent: JSON, read by the relay, which takes only what it knows. */
const body = z.record(z.string(), z.unknown());

export const REGISTER = defineRoute({ method: 'POST', path: 'push/register', body, reply: z.object({ token: z.string() }) });
export const WAKE = defineRoute({ method: 'POST', path: 'push/wake', body, reply: z.object({ woken: z.enum(['now', 'later']) }) });
export const FORGET = defineRoute({ method: 'POST', path: 'push/forget', body, reply: z.object({}) });

/** How pushes are sent: Apple's service from the options, or a test's. */
export type MakeSender = (o: PushOptions, log: (m: string) => void) => Promise<{ send: PushSender; close(): Promise<void> }>;

const WHY = 'The wake relay (0400): asked by phones and the devices they sync with, by the wake token they were told, never a page; no cookie read';

/** The wake relay's component, its pushes sent by `sender` (Apple's service, unless a test gives its own). */
export function serverPush(sender: MakeSender = apnsSender): HostFeature {
  return defineHost({
    id: 'server-push',
    server(ctx: ServerContext) {
      const o = ctx.options();
      // Apple's service reached once its key is read: each call waits for it; a key that cannot be read said once, and
      // each call then answered as the service unreached.
      const ready = sender({ keyFile: String(o.keyFile), keyId: String(o.keyId), team: String(o.team), topic: String(o.topic) }, (m) => ctx.log(m)).then(
        (push) => {
          ctx.log('the wake relay is on (/push/)');
          return { push, relay: new PushRelay({ file: join(ctx.kept, 'push-relay.json'), send: push.send, log: (m) => ctx.log(m) }) };
        },
        (e: unknown) => {
          ctx.log(`the wake relay could not start: ${e instanceof Error ? e.message : String(e)}`);
          return null;
        },
      );
      const relayed = async () => {
        const r = await ready;
        if (!r) throw routeError('unavailable', 'This wake relay could not start: whoever runs the server can say why');
        return r.relay;
      };
      const said = { why: WHY, pace: 'device', anyOrigin: true, top: true } as const;
      return {
        routes: [
          serverRoute(REGISTER, said, async ({ body: b }) => {
            const token = await (await relayed()).register(b.device, b.sandbox, b.renew);
            if (token === 'full') throw routeError('unavailable', 'This relay has as many phones as it takes');
            if (token === 'later') throw routeError('unavailable', 'Apple’s push service could not be reached: try again later');
            if (!token) throw routeError('bad-request', 'Not a push token');
            return { token };
          }),
          serverRoute(WAKE, said, async ({ body: b }) => {
            const woken = await (await relayed()).wake(b.token);
            if (woken === 'unknown') throw routeError('not-found', 'No such wake token');
            return { woken };
          }),
          serverRoute(FORGET, said, async ({ body: b }) => {
            if (!(await (await relayed()).forget(b.token))) throw routeError('not-found', 'No such wake token');
            return {};
          }),
        ],
        close: async () => {
          const r = await ready;
          r?.relay.close();
          await r?.push.close();
        },
      };
    },
  });
}

export default serverPush();
