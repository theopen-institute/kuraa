// The HTTP routes for the person's credentials (0298, step 3; served from their definitions, core-routes' CREDENTIALS:
// 0831 R10e), added to http.ts's table: one family for every
// component that asks for one (credentialed.ts), in place of a family for each kind. A credential is its person's
// setting, kept on this computer, so it is given and used only where the host manages its person (managePerson: the
// desktop app, the command line's own host), and in a server device its backups' tokens and its devices' pairings (0382, 0385,
// keepsHere): on a host open to the network, nobody uses its owner's key. What a component does with its credential,
// and what is kept beside it (libraries switched on, a device's pages written), is its feature's (the Library's, the
// Devices'), in that feature's settings.
//
//   GET    /api/credentials        ?url=: every credential asked for here, whose account each reaches (never the
//                                  credential), and how it stands for sharing; with an address, the credential by
//                                  site for that address's site too, kept or not (an online copy's); `onServer` in a
//                                  server device, whose server can read what is kept
//   POST   /api/credentials        { name, secret, user? }: checked by its component and kept on this computer; where
//                                  its component takes an address as `user` (0873), read as one and kept with it
//   DELETE /api/credentials        ?name=: removed, with what its component kept beside it
//   POST   /api/credentials/share  { name, on?, allow? }: on all your computers, or taken off them (0206); where its
//                                  component asks first, allowed or not
import { z } from 'zod';
import type { Route } from './http-core.js';
import { servedBy } from './http-core.js';
import type { PersonGate } from './person-acts.js';
import { CREDENTIALS, type CredentialView } from '@kuraa-writer/core-routes';
import { body, given } from './input.js';
import { HttpError } from './base/errors.js';
import type { HostPorts } from './host-ports.js';
import { askers, everyNamed, featureFolder, inServerDevice, keepsHere, keptOf, labelOf, nameOf, shownSite, siteOf, type Named } from './credentialed.js';
import { credentialNamed, keptChanged, setAllowed, setShared, sharingOf } from './shared-credentials.js';
import { checkedFetch, enteredAddress } from './network.js';

/** What the credentials' routes need of the host (0792 R1: its port). */
type CredentialsHost = Pick<HostPorts, 'device' | 'features' | 'keys' | 'log' | 'options'>;

const NOT_HERE = 'Credentials are kept only on the computer running this host, while it is not open to the network, or in your device on a server for what a server device keeps.';
/** A core route served from its definition (0831 R10e), answering through the host's ports, behind its gate. */
const served = servedBy<HostPorts, PersonGate>();

/** Only where it is kept (keepsHere): a server device keeps its backups' tokens and its devices' pairings (0382, 0385). */
function personal(host: CredentialsHost, n: Named): void {
  if (!keepsHere(host, n.asker)) throw new HttpError(404, NOT_HERE);
}

/**
 * A credential as Settings shows it: what it is, whose account it reaches (never itself), how it stands for sharing;
 * in a server device (0539, `shared`: the names your computers share), whether it is kept here and whether your computers share
 * one, sealed where the server cannot read it.
 */
async function viewOf(host: CredentialsHost, n: Named, shared: readonly string[] | null = null): Promise<CredentialView> {
  const manage = keepsHere(host, n.asker);
  const d = n.asker.declared;
  const k = manage ? await keptOf(n) : null;
  const account = k ? (k.account as { name: string; limits?: unknown; address?: unknown }) : null;
  return {
    name: n.name,
    kind: n.asker.kind,
    // A feature's credential is shown under its feature (0417's credentials step), its name beside it.
    component: n.asker.feature ?? n.asker.id,
    label: labelOf(n),
    componentLabel: n.asker.label,
    description: n.asker.description,
    ...(d.perSite ? { site: shownSite(n.id) } : {}),
    credential: { label: d.label, placeholder: d.placeholder ?? null, help: d.help ?? null, reach: d.reach ?? null, user: d.user ?? null },
    account: account ? { name: account.name, ...(typeof account.limits === 'string' ? { limits: account.limits } : {}), ...(typeof account.address === 'string' ? { address: account.address } : {}) } : null,
    // Shared among your computers only from one that keeps your settings (0206): a server device keeps none (0382).
    sharing: host.options.managePerson ? await sharingOf(host, n) : null,
    ...(shared ? { serverDevice: { here: manage, onComputers: shared.includes(n.name) } } : {}),
  };
}

/**
 * In a server device (0539): each feature's credential here that the server device does not keep (a key that is a computer's alone, as
 * Header art's Unsplash key is), shown as any other with nothing to add: said not here, and whether your computers
 * share one, which stays sealed for them. One by site has no name until a site is given: none such is listed.
 */
function notInServerDevice(host: CredentialsHost, shared: readonly string[]) {
  const kept = new Set(askers(host).map((a) => nameOf(a)));
  const out = [];
  for (const f of host.features?.loaded.values() ?? []) {
    for (const c of f.credentials ?? []) {
      const name = `${featureFolder(f.id)}/${c.name}`;
      if (c.perSite || kept.has(name)) continue;
      out.push({
        name,
        kind: 'features' as const,
        component: f.id,
        label: f.label,
        componentLabel: f.label,
        description: f.description ?? '',
        credential: { label: c.label, placeholder: c.placeholder ?? null, help: c.help ?? null, reach: c.reach ?? null, user: c.user ?? null },
        account: null,
        sharing: null,
        serverDevice: { here: false, onComputers: shared.includes(name) },
      });
    }
  }
  return out;
}

export const credentialRoutes: Route<HostPorts, PersonGate>[] = [
  served(CREDENTIALS.list, async ({ host, q }) => {
    const list = await everyNamed(host);
    // An address's site, for each component that keeps one by site: kept or not, to add one.
    const site = q.get('url') ? siteOf(q.get('url')!) : null;
    const forUrl: string[] = [];
    if (site) {
      for (const a of askers(host).filter((x) => x.declared.perSite)) {
        if (!list.some((n) => n.asker === a && n.id === site)) list.push({ asker: a, id: site, name: nameOf(a, site) });
        forUrl.push(nameOf(a, site));
      }
    }
    // A server device (0539): what your computers share, by name, so each credential says whether they have one.
    const shared = host.options.serverDeviceSees ? ((await host.options.serverDeviceSees().catch(() => null))?.credentials ?? []) : null;
    // A server device lists too, by site, those your computers share that it does not keep yet (0587: copied from them here).
    if (shared && !site) for (const n of await everyNamed(host, shared)) if (!list.some((x) => x.name === n.name)) list.push(n);
    const views = [...(await Promise.all(list.map((n) => viewOf(host, n, shared)))), ...(shared ? notInServerDevice(host, shared) : [])];
    const onServer = inServerDevice(host) || !!shared;
    return { canConnect: !!host.options.managePerson || inServerDevice(host), ...(onServer ? { onServer: true } : {}), credentials: views, ...(site ? { forUrl } : {}) };
  }),

  served(CREDENTIALS.keep, async ({ host, body: read }) => {
    const b = await read(body({ name: given('name'), secret: given('secret'), user: z.string().trim().optional() }));
    const n = credentialNamed(host, b.name);
    personal(host, n);
    const secret = b.secret.trim();
    // An address entered with it (0873: `user.address`): read here, not by the component; what checks the credential
    // may reach its host, and it is kept with the account as read here, whatever the check gives.
    let entered: { address: string; host: string } | null = null;
    if (n.asker.declared.user?.address) {
      try {
        entered = enteredAddress(b.user ?? '');
      } catch (e) {
        throw new HttpError(422, (e as Error).message, e);
      }
    }
    const fetch = entered && n.asker.feature && host.features
      ? checkedFetch(host.features.networkRule(n.asker.feature, async () => [entered.host]))
      : n.asker.fetch;
    let checked: { credential: string; account: { name: string; limits?: string; address?: string } };
    try {
      checked = await n.asker.declared.check(
        { secret, ...(entered ? { user: entered.address } : b.user ? { user: b.user } : {}), ...(n.asker.declared.perSite ? { site: n.id } : {}) },
        { cacheDir: await n.asker.keeper.cacheDir(n.id), log: (m) => host.log(`${labelOf(n)}: ${m}`), fetch },
      );
    } catch (e) {
      throw new HttpError(422, (e as Error).message, e);
    }
    const { address: _given, ...account } = checked.account;
    checked = { credential: checked.credential, account: entered ? { ...account, address: entered.address } : account };
    await n.asker.keeper.keep(n.id, checked);
    host.device.credentialChanges.changed(n.name);
    // On all your computers, where it was: the new one goes to them too (0206).
    await keptChanged(host, n).catch((e: Error) => host.log(`${labelOf(n)}: not shared again: ${e.message}`));
    host.log(`${labelOf(n)}: a credential kept on this computer`);
    return viewOf(host, n);
  }),

  served(CREDENTIALS.remove, async ({ host, q }) => {
    const n = credentialNamed(host, q.get('name') ?? '');
    personal(host, n);
    await n.asker.keeper.remove(n.id);
    host.device.credentialChanges.changed(n.name);
    // Removed here: off your other computers too, where it was on them (0206).
    await keptChanged(host, n).catch((e: Error) => host.log(`${labelOf(n)}: not taken off your other computers: ${e.message}`));
    return viewOf(host, n);
  }),

  // Shared among your computers only from one that keeps your settings, where the host manages its person (`person`).
  served(CREDENTIALS.share, { gate: 'person' }, async ({ host, body: read }) => {
    const b = await read(body({ name: given('name'), on: z.boolean({ error: '“on” is true or false' }).optional(), allow: z.boolean({ error: '“allow” is true or false' }).optional() }));
    const n = credentialNamed(host, b.name);
    if (b.allow !== undefined) await setAllowed(host, n, b.allow);
    if (b.on !== undefined) await setShared(host, n, b.on);
    return viewOf(host, n);
  }),
];
