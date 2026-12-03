// The HTTP routes for the person's tokens for online copies' sites (0285), added to http.ts's table, as keys to
// voices are (voice-routes.ts): a token is its person's setting, kept on this computer, so it is given and used only
// where the host manages its person. Asked by an online copy's address; kept by its site, for every copy there.
//
//   GET    /api/logins?url=        the site of that address, whether a token is kept for it (never the token), and
//                                  whether it is on all your computers
//   POST   /api/logins             { url, token, user? }: kept for the address's site on this computer
//   DELETE /api/logins?url=        removed
//   POST   /api/logins/share       { url, on }: the token on all your computers, or taken off them (0206)
import { z } from 'zod';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { onlineLogins, shownSite, siteOf, TOKEN_USER } from './online-logins.js';
import { keptChanged, setShared, sharingOf } from './shared-credentials.js';

const NOT_HERE = 'Tokens for online copies are kept only on the computer running this host, while it is not open to the network.';
const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

/** The site of an address, where this host keeps its person's credentials; refused, saying why, where not. */
function siteFor(host: Host, url: unknown): string {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
  const site = typeof url === 'string' ? siteOf(url) : null;
  if (!site) throw new HttpError(400, 'Only an online copy over https takes a token: over SSH, your SSH key is used.');
  return site;
}

async function loginView(host: Host, site: string) {
  const kept = await onlineLogins().read(site);
  return { site: shownSite(site), user: kept ? kept.account.name : null, sharing: await sharingOf(host, 'online', site) };
}

export const onlineRoutes: Route[] = [
  route('GET', '/api/logins', async ({ host, res, q }) => {
    send(res, 200, await loginView(host, siteFor(host, q.get('url'))));
  }),

  route('POST', '/api/logins', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ url: given('url'), token: given('token'), user: z.string().trim().optional() }));
    const site = siteFor(host, b.url);
    const token = b.token.trim();
    if (!token || /\s/.test(token)) throw new HttpError(400, 'A token is one word, as the site gave it.');
    await onlineLogins().keep(site, { credential: token, account: { name: b.user || TOKEN_USER } });
    // On all your computers, where it was: the new one there too.
    await keptChanged(host, 'online', site);
    host.log(`a token for ${shownSite(site)} kept on this computer`);
    send(res, 200, await loginView(host, site));
  }),

  route('DELETE', '/api/logins', async ({ host, res, q }) => {
    const site = siteFor(host, q.get('url'));
    await onlineLogins().remove(site);
    await keptChanged(host, 'online', site);
    send(res, 200, await loginView(host, site));
  }),

  route('POST', '/api/logins/share', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ url: given('url'), on: z.boolean({ error: '“on” is true or false' }) }));
    const site = siteFor(host, b.url);
    await setShared(host, 'online', site, b.on);
    send(res, 200, await loginView(host, site));
  }),
];
