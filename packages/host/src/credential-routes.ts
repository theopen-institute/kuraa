// The HTTP routes for the person's credentials (0298, step 3), added to http.ts's table: one family for every
// component that asks for one (credentialed.ts), in place of a family for each kind. A credential is its person's
// setting, kept on this computer, so it is given and used only where the host manages its person (managePerson: the
// desktop app, the command line's own host), and in a seat its backups' tokens and its devices' pairings (0382, 0385,
// keepsHere): on a host open to the network, nobody uses its owner's key. What a component does with its credential,
// and what is kept beside it (libraries switched on, a device's pages written), is its feature's (the Library's, the
// Devices'), in that feature's settings.
//
//   GET    /api/credentials        ?url=: every credential asked for here, whose account each reaches (never the
//                                  credential), and how it stands for sharing; with an address, the credential by
//                                  site for that address's site too, kept or not (an online copy's); `onServer` in a
//                                  seat, whose server can read what is kept
//   POST   /api/credentials        { name, secret, user? }: checked by its component and kept on this computer
//   DELETE /api/credentials        ?name=: removed, with what its component kept beside it
//   POST   /api/credentials/share  { name, on?, allow? }: on all your computers, or taken off them (0206); where its
//                                  component asks first, allowed or not
//   POST   /api/credentials/copied { name, credential, account }: in a seat, one your computers share, opened by your
//                                  browser (0587), kept here as one added here is
import { z } from 'zod';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { askers, credentialChanged, everyNamed, featureFolder, inSeat, keepsHere, keptOf, labelOf, nameOf, shownSite, siteOf, type Named } from './credentialed.js';
import { credentialNamed, isTravelled, keptChanged, setAllowed, setShared, sharingOf } from './shared-credentials.js';

const NOT_HERE = 'Credentials are kept only on the computer running this host, while it is not open to the network, or in your seat on a server for what a seat keeps.';
const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

/** Only where it is kept (keepsHere): a seat keeps its backups' tokens and its devices' pairings (0382, 0385). */
function personal(host: Host, n: Named): void {
  if (!keepsHere(host, n.asker)) throw new HttpError(404, NOT_HERE);
}

/**
 * A credential as Settings shows it: what it is, whose account it reaches (never itself), how it stands for sharing;
 * in a seat (0539, `shared`: the names your computers share), whether it is kept here and whether your computers share
 * one, sealed where the server cannot read it.
 */
async function viewOf(host: Host, n: Named, shared: readonly string[] | null = null) {
  const manage = keepsHere(host, n.asker);
  const d = n.asker.declared;
  const k = manage ? await keptOf(n) : null;
  const account = k ? (k.account as { name: string; limits?: unknown }) : null;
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
    account: account ? { name: account.name, ...(typeof account.limits === 'string' ? { limits: account.limits } : {}) } : null,
    // Shared among your computers only from one that keeps your settings (0206): a seat keeps none (0382).
    sharing: host.options.managePerson ? await sharingOf(host, n) : null,
    ...(shared ? { seat: { here: manage, onComputers: shared.includes(n.name) } } : {}),
  };
}

/**
 * In a seat (0539): each feature's credential here that the seat does not keep (a key that is a computer's alone, as
 * Header art's Unsplash key is), shown as any other with nothing to add: said not here, and whether your computers
 * share one, which stays sealed for them. One by site has no name until a site is given: none such is listed.
 */
function notInSeat(host: Host, shared: readonly string[]) {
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
        seat: { here: false, onComputers: shared.includes(name) },
      });
    }
  }
  return out;
}

export const credentialRoutes: Route[] = [
  route('GET', '/api/credentials', async ({ host, res, q }) => {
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
    // A seat (0539): what your computers share, by name, so each credential says whether they have one.
    const shared = host.options.seatSees ? ((await host.options.seatSees().catch(() => null))?.credentials ?? []) : null;
    // A seat lists too, by site, those your computers share that it does not keep yet (0587: copied from them here).
    if (shared && !site) for (const n of await everyNamed(host, shared)) if (!list.some((x) => x.name === n.name)) list.push(n);
    const views = [...(await Promise.all(list.map((n) => viewOf(host, n, shared)))), ...(shared ? notInSeat(host, shared) : [])];
    const onServer = inSeat(host) || !!shared;
    send(res, 200, { canConnect: !!host.options.managePerson || inSeat(host), ...(onServer ? { onServer: true } : {}), credentials: views, ...(site ? { forUrl } : {}) });
  }),

  route('POST', '/api/credentials', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ name: given('name'), secret: given('secret'), user: z.string().trim().optional() }));
    const n = credentialNamed(host, b.name);
    personal(host, n);
    const secret = b.secret.trim();
    let checked: { credential: string; account: { name: string } };
    try {
      checked = await n.asker.declared.check(
        { secret, ...(b.user ? { user: b.user } : {}), ...(n.asker.declared.perSite ? { site: n.id } : {}) },
        { cacheDir: await n.asker.keeper.cacheDir(n.id), log: (m) => host.log(`${labelOf(n)}: ${m}`), fetch: n.asker.fetch },
      );
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
    await n.asker.keeper.keep(n.id, checked);
    credentialChanged(n.name);
    // On all your computers, where it was: the new one goes to them too (0206).
    await keptChanged(host, n).catch((e: Error) => host.log(`${labelOf(n)}: not shared again: ${e.message}`));
    host.log(`${labelOf(n)}: a credential kept on this computer`);
    send(res, 200, await viewOf(host, n));
  }),

  route('DELETE', '/api/credentials', async ({ host, res, q }) => {
    const n = credentialNamed(host, q.get('name') ?? '');
    personal(host, n);
    await n.asker.keeper.remove(n.id);
    credentialChanged(n.name);
    // Removed here: off your other computers too, where it was on them (0206).
    await keptChanged(host, n).catch((e: Error) => host.log(`${labelOf(n)}: not taken off your other computers: ${e.message}`));
    send(res, 200, await viewOf(host, n));
  }),

  // In a seat (0587): one your computers share, opened by your browser with your settings key (the seat never has it),
  // kept here for this server only, as one added here is: not checked again, as your computers do not check one they
  // take from each other; never put back in your settings from here.
  route('POST', '/api/credentials/copied', async ({ host, req, res }) => {
    if (!host.options.seatSees) throw new HttpError(404, 'Only a browser signed in to a server copies a credential from your computers: here they share it themselves');
    const b = await readChecked(req, body({ name: given('name'), credential: z.string().min(1).max(64 * 1024), account: z.record(z.string(), z.unknown()) }));
    const n = credentialNamed(host, b.name);
    personal(host, n);
    const v = { credential: b.credential, account: b.account };
    if (!isTravelled(v) || JSON.stringify(v.account).length > 16 * 1024) throw new HttpError(400, 'That is not a credential as your computers share it');
    await n.asker.keeper.keep(n.id, v);
    credentialChanged(n.name);
    host.log(`${labelOf(n)}: copied from your computers, kept for this server only`);
    send(res, 200, await viewOf(host, n, (await host.options.seatSees().catch(() => null))?.credentials ?? []));
  }),

  route('POST', '/api/credentials/share', async ({ host, req, res }) => {
    if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
    const b = await readChecked(req, body({ name: given('name'), on: z.boolean({ error: '“on” is true or false' }).optional(), allow: z.boolean({ error: '“allow” is true or false' }).optional() }));
    const n = credentialNamed(host, b.name);
    if (b.allow !== undefined) await setAllowed(host, n, b.allow);
    if (b.on !== undefined) await setShared(host, n, b.on);
    send(res, 200, await viewOf(host, n));
  }),
];
