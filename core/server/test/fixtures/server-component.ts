// A server's component for the tests (1001): its part for the server only logs, as it opens and closes, and counts
// how often it was made and closed, for a test to see where it runs and where it never does.
import { defineHost, type ServerContext, type ServerPart } from '@kuraa-writer/host-kit';

/** How often its part was made and closed, and the context it was last given. */
export interface Made {
  made: number;
  closed: number;
  ctx: ServerContext | null;
}

/** A server component by `id` (`fixture`, one of Kuraa's own; `acme.fixture`, from elsewhere), and its manifest. */
export function serverComponent(id = 'fixture', o: { manifest?: Record<string, unknown>; part?: (ctx: ServerContext) => ServerPart } = {}) {
  const made: Made = { made: 0, closed: 0, ctx: null };
  const feature = defineHost({
    id,
    server(ctx) {
      made.made++;
      made.ctx = ctx;
      ctx.log('its part for the server opened');
      const more = o.part?.(ctx) ?? {};
      return {
        ...more,
        close: async () => {
          made.closed++;
          ctx.log('its part for the server closed');
          await more.close?.();
        },
      };
    },
  });
  const manifest = {
    id,
    label: 'A server fixture',
    host: './host.js',
    scope: 'server',
    brings: { features: [id] },
    requires: { 'kuraa.server': '1.0' },
    ...o.manifest,
  };
  return { feature, manifest, made };
}
