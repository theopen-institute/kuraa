// Frozen (0434 §7): a host half built against host-kit 1 (kuraa.host 5.0) and feature-kit 6, as an author from
// elsewhere builds one; its build (built/) committed and never made again, and run against today's host by
// component-test's frozen.test.ts, so that an old major still working is a tested claim. A route (feature-kit's
// defineRoute), and its id and settings as its context gives them.
import { defineRoute, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import { defineHost, route } from '@kuraa-writer/host-kit';

/** A Standard Schema written out, as any library speaking it gives one (zod, in the template): nothing built in. */
function schema<T>(what: string, check: (v: unknown) => T | undefined): StandardSchemaV1<T> {
  return {
    '~standard': {
      version: 1,
      vendor: 'frozen',
      validate: (v) => {
        const value = check(v);
        return value === undefined ? { issues: [{ message: `not ${what}` }] } : { value };
      },
    },
  };
}

const HELLO = defineRoute({
  method: 'GET',
  path: 'hello',
  query: schema('a name', (v) => ({ name: typeof (v as { name?: unknown })?.name === 'string' ? (v as { name: string }).name : 'you' })),
  reply: schema('a greeting', (v) => v as { hello: string; id: string; settings: unknown }),
});

export default defineHost({
  id: 'frozen.host',
  workspace: (ctx) => ({
    routes: [route(HELLO, ({ query }) => ({ hello: `Hello, ${query.name}`, id: ctx.id, settings: ctx.settings() }))],
  }),
});
