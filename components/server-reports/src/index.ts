// A server's reports inbox (0936), as a server's component (1001 §5): its web side answers `/reports/key` (the key
// reports are sealed to) and takes `/reports` (a report, sealed, kept as it comes) while whoever runs the server has it
// take them (its option `takes`: `kuraa server reports on`, or Collect error logs and crash reports from users in the
// app); else both answer that it takes none, as devices know it. Kept for 30 days in its own folder, looked at each
// hour; read by whoever runs the server (`kuraa server reports`, over this folder: inbox.ts).
//
// At the top of the server's paths, where devices already out send them, as one of Kuraa's own may be.
import { defineRoute, routeError } from '@kuraa-writer/feature-kit';
import { defineHost, serverRoute } from '@kuraa-writer/host-kit';
import { z } from 'zod';
import { REPORT_MOST, ReportInbox, ReportRefused } from './inbox.js';

/** How seldom those past their days are looked for. */
const SWEEP_MS = 60 * 60_000;
/** Reports being received at once (0969, S-2): from one network, and from all. Each is written to the disk as it comes. */
const AT_ONCE = { each: 2, all: 8 };

export const KEY = defineRoute({ method: 'GET', path: 'reports/key', reply: z.object({ key: z.string() }) });
export const SEND = defineRoute({ method: 'POST', path: 'reports', reply: z.object({ id: z.string() }) });

const NONE = 'This server takes no reports';

export default defineHost({
  id: 'server-reports',
  server(ctx) {
    const inbox = new ReportInbox(ctx.kept, (m) => ctx.log(m));
    const takes = () => ctx.options().takes === true;
    ctx.every({ ms: SWEEP_MS, first: SWEEP_MS, due: () => inbox.sweep() });
    return {
      routes: [
        serverRoute(KEY, {
          why: 'The key reports of what went wrong are sealed to (0936), for people’s devices to send them, while whoever runs the server takes them; no cookie read',
          pace: 'page',
          anyOrigin: true,
          top: true,
        }, async () => {
          if (!takes()) throw routeError('not-found', NONE);
          return { key: await inbox.key() };
        }),
        serverRoute(SEND, {
          why: 'A report of what went wrong (0936), sent by a person’s device sealed to the inbox’s key, kept as it comes while whoever runs the server takes them; no cookie read, paced by a count of its own',
          pace: 'upload',
          anyOrigin: true,
          top: true,
          maxBytes: REPORT_MOST,
          stream: true,
          atOnce: AT_ONCE,
        }, async ({ stream }) => {
          if (!takes()) throw routeError('not-found', NONE);
          try {
            // Written to its folder as it comes, never held whole here.
            const id = await inbox.keepFrom(stream!, REPORT_MOST);
            ctx.log(`reports: one kept (${id})`);
            return { id };
          } catch (e) {
            if (e instanceof ReportRefused) throw routeError(e.status === 413 ? 'too-large' : 'bad-request', e.message);
            throw e;
          }
        }),
      ],
    };
  },
});
