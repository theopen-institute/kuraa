// Frozen (0434 §7): a host half built against host-kit 1 (kuraa.host 5.0) before `kuraa.host`'s split (0434 §5), using
// what then left it for points of their own: a person part (`kuraa.host.person`), a credential (`.credentials`) and a
// download (`.downloads`). Its build (built/) committed and never made again, and run against today's host by
// component-test's frozen.test.ts, so that a host half naming kuraa.host 5.0 still being given them is a tested claim.
import { defineRoute, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import { defineHost, route, type BaseContext } from '@kuraa-writer/host-kit';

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

interface Given { part: string; credential: string | null; download: string }

const GIVEN = (path: string) => defineRoute({ method: 'GET', path, reply: schema('what it was given', (v) => v as Given) });
const WORKSPACE = GIVEN('workspace-given');
const PERSON = GIVEN('person-given');

/** What a part is given of its credential and its download. */
async function given(part: string, ctx: BaseContext): Promise<Given> {
  const credential = await ctx.credential('key');
  const download = await ctx.download('frozen-model').state();
  return { part, credential: credential ? credential.account.name : null, download: download.state };
}

export default defineHost({
  id: 'frozen.person',
  credentials: [
    {
      name: 'key',
      label: 'Frozen key',
      async check({ secret }) {
        if (!secret.startsWith('f-')) throw new Error('Not a frozen key.');
        return { credential: secret, account: { name: 'frozen' } };
      },
    },
  ],
  downloads: [
    {
      id: 'frozen-model',
      label: 'Frozen model',
      description: 'Nothing, never fetched.',
      version: '1',
      downloadBytes: 1,
      present: async () => null,
      fetch: async () => {
        throw new Error('Frozen: never fetched.');
      },
      remove: async () => undefined,
    },
  ],
  person: (ctx) => {
    let changed = 0;
    ctx.onCredentialsChange(() => void changed++);
    return { routes: [route(PERSON, () => given('person', ctx))] };
  },
  workspace: (ctx) => ({
    routes: [route(WORKSPACE, () => given('workspace', ctx))],
  }),
});
