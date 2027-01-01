// The hub's HTTP surface (hub.ts): what it answers itself, apart from the workspaces' hosts under /w/<id>.
//
// Its API (/hub/api/…, the access code always asked) is a table of routes, as a host's is (http.ts): a method, a path
// (exact, or a pattern whose groups the handler reads), the gate it is behind, and a handler. The gate is checked by
// the table before the handler runs, and before anything sent is read (0613 §2E), so a route never relies on a check
// inside what it calls; the hub's own methods keep theirs, for the callers that are not routes. The access code itself
// is asked of every request but the few HUB_OPEN lists (0792 A5), before any route is chosen. Each route is served from
// its definition (@kuraa-writer/core-routes' HUB_*: 0831 R10e, L8), which the page asks by; the refusals that end a
// group of them (`*`, a path no route takes) are the table's own.
import { rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { FEATURE_ID } from '@kuraa-writer/feature-kit';
import { ONCE_PATH } from '@kuraa-writer/kernel/once';
import { RENDER_TOOLS_PATH } from '@kuraa-writer/kernel/render-wire';
import type { RendererPage } from '@kuraa-writer/run-kit';
import { HttpError } from './base/errors.js';
import { errorBody } from './error-kinds.js';
import { personRequest } from './person-routes.js';
import type { StaticFiles } from './static-files.js';
import { HUB_DEVICE, HUB_NOTIFICATIONS, HUB_PEOPLE, HUB_SERVERS, HUB_SETTINGS, HUB_WORKSPACES, HUB_YOURS, isYouStep, type CoreRoute, type YouSettings } from '@kuraa-writer/core-routes';
import { dispatch, MAX_BODY, PART_BODY, requestUrl, sameToken, send, sendError, SENT, serve, tokenOf, withStatus, type Asked, type CoreAnswer, type RouteIn, type ServedIn } from './http-core.js';
import { anyObject, body, checked, opaque, personOf } from './input.js';
import { corsHeaders, hostAllowed, refuseHost, type RequestGate } from './origins.js';
import { serveRenderTool } from './render-page.js';
import { tradeOnce, type OnceCodes } from './once-codes.js';
import { serveComponentFile } from './component-packages.js';
import { COMPONENT_FILE, notFound, openPathOf, pageFile, preflight, READS, type OpenAsked, type OpenPath } from './open-paths.js';
import { identityAct, kuraaVersion, type PersonKeys } from './peers/index.js';
import { COMPONENT_SET, type ServerSettingsChange } from './serverAdmin.js';
import { CONSOLE_MOST, ReportNotSent, WHAT_MOST } from './reports.js';
import type { HubReports } from './hub-reports.js';
import type { YouKeeper } from './youStore.js';
import type { YouSettings as KeptYou } from './you.js';
import type { YourServers } from './yourServers.js';
import type { HubPerson } from './hub-person.js';
import type { Across } from './across.js';
import type { RenderPage } from './render-page.js';
import type { PutAway } from './putAway.js';
import type { HubComponents } from './hub-components.js';
import type { DeviceSettings } from './hub-device-settings.js';
import type { DiskUseReader } from './diskUse.js';
import { EVENTS_MOST, type NotificationList } from './notificationList.js';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import type { Notices } from './notices.js';
import type { KeptWorkspaces } from './keptWorkspaces.js';
import type { LeftHistories } from './leftHistories.js';
import type { HubFolders } from './hub-folders.js';
import type { HubJoins } from './hub-joins.js';
import type { HubProfile } from './hub-profile.js';
import type { HubNodes } from './hub-nodes.js';
import type { HubForks } from './hub-forks.js';
import type { HubServers } from './hub-servers.js';
import type { NewerData } from './base/newerData.js';
import type { HubYours } from './hub-yours.js';
import type { HubSettings } from './hub-settings.js';
import type { BackupMade, BackupOffer } from './backupMaking.js';
import type { Entry, HubList, HubOptions, HubWorkspace, ServerGiven, ShownWorkspace } from './hub-types.js';

/** What a server answers to anything but its own few routes (0099). */
export const HEADLESS = 'This is a Kuraa server: it serves no app, and shows nothing of the workspaces it holds (its `server list` command says which)';

/** The id the app gives a join, to ask how it is going by. */
export const JOIN_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Joining by a link (input.ts): the link, said in `missing` if it is not there, and the id the page follows the join by, if it made a good one. */
const joinIn = (missing: string) => body({
  invitation: z.string({ error: missing }).refine((v) => v.trim() !== '', { error: missing }),
  progress: z.string().regex(JOIN_ID).optional().catch(undefined),
});

/**
 * What a route is behind, beyond the access code every one asks:
 * - `token`: the access code alone;
 * - `owner`: the owner of this computer (0047: the hub listens on it alone, and is no server device), else 403;
 * - `yours`: your settings' and your workspaces' (0376), the owner's, or on a server device its person's page's (0384, 0467);
 * - `serverDevice`: what only a server device answers, to its person's pages (0583): 404 anywhere else;
 * - `add`: workspaces may be added and taken off (not a hub of one folder: 403; not while it closes: 503).
 * Several are checked in the order given.
 */
export type Gate = 'token' | 'owner' | 'yours' | 'serverDevice' | 'add';

/** A route's gates: one, several, or those for the request (as its query asks more of it). */
export type Gates = Gate | readonly Gate[] | ((url: URL) => Gate | readonly Gate[]);

/**
 * What the hub's routes reach of it (hub.ts's Hub implements it; 0792 R5): its options they read, what kind of hub it is,
 * and its own face, its list and what is added to it and taken off, as a port, so this module need not import the hub,
 * which imports it. What they are given beyond it is its parts (HubParts) and HubOwn.
 */
export interface HubServed {
  readonly o: Pick<HubOptions, 'people' | 'server' | 'staticDir' | 'hosts'>;
  readonly profile: Pick<HubProfile, 'isServerDevice'>;
  readonly token: string;
  readonly owner: boolean;
  readonly renderPage: RenderPage | null;
  /** Codes good once that a page trades for the access code (0976: Open in Browser), where the device's app may ask for them. */
  readonly once: OnceCodes | null;
  newerDataHere(): NewerData | null;
  listing(): HubList;
  create(name: string, servers?: readonly string[], backups?: readonly string[], progress?: string, o?: { sealed?: boolean }): Promise<HubWorkspace & { servers?: ServerGiven[]; backups?: BackupMade[] }>;
  backupOffers(): Promise<BackupOffer[]>;
  remove(id: string, o?: { putAway?: boolean; asked?: boolean }): Promise<PutAway | null>;
  mayDelete(id: string): Promise<string | null>;
  deleteWorkspace(id: string): Promise<PutAway | null>;
  onlyHereOf(id: string): Promise<boolean>;
}

/**
 * The hub's parts the routes call (0831 R10c), each as the view of it they use: the hub's own collaborators, public on it
 * (hub.ts's Hub implements it), so that it keeps no method that only hands a request on to one of them.
 */
export interface HubParts {
  /** The device's own settings (hub-device-settings.ts): its name, what it saves, past versions, its features and slots. */
  readonly device: Pick<DeviceSettings, 'deviceName' | 'setDeviceName' | 'saveChoices' | 'setSaveChoices' | 'pastVersions' | 'setPastVersions' | 'letGoOpened' | 'updateLooks' | 'setUpdateLooks' | 'notificationsHere' | 'setNotificationsHere' | 'scopedFeatures' | 'deviceFeatures' | 'setDeviceFeature' | 'personHere' | 'setPersonHere' | 'deviceSlots' | 'setDeviceSlot' | 'componentOptions' | 'setComponentOptions'>;
  /** Reports of what went wrong (0936, hub-reports.ts): one sent, or given as a file. */
  readonly reports: Pick<HubReports, 'send' | 'asFile' | 'whereTo'>;
  /** What the workspaces here take on the disk (0742). */
  readonly diskReader: Pick<DiskUseReader, 'read'>;
  /** The device's list of notifications (1113), and what its person makes of each; null where the hub keeps none (a server's). */
  readonly notifications: Pick<NotificationList, 'seen' | 'dismiss'> | null;
  /** The list as its person's pages are given it: none of a kind they turned off (1114 §7). */
  listedNotifications(): Promise<NotificationListed[]>;
  /** The notices' listeners, for the kinds a person may turn off. */
  readonly notices: Pick<Notices, 'groups'>;
  /** A button of one pressed: those who raised it told (`DeviceServices.answerNotification`). */
  answerNotification(key: string, action: string): Promise<'answered' | 'gone' | 'unanswered'>;
  readonly leftHistories: Pick<LeftHistories, 'remove' | 'putBack'>;
  readonly keptWorkspaces: Pick<KeptWorkspaces, 'putBack'>;
  /** Its workspaces' folders (hub-folders.ts): one opened, this computer's folders browsed, one found again or moved. */
  readonly places: Pick<HubFolders, 'openFolder' | 'duplicate' | 'fork' | 'folders' | 'found' | 'takeBack' | 'move'>;
  /** The forks of the workspaces here (hub-forks.ts): those one knows of. */
  readonly forks: Pick<HubForks, 'of'>;
  /** Joining and copying (hub-joins.ts): a workspace joined by a link, or copied from a repository, and how a join goes. */
  readonly joining: Pick<HubJoins, 'join' | 'fromRepository' | 'joinStatus' | 'saidLater'>;
  /** Your servers and what is given to them (hub-servers.ts); a server device's, as its page may know them. */
  readonly giving: Pick<HubServers, 'yourServers' | 'deviceServers' | 'giveToServer' | 'workspacesForServer' | 'giveWorkspace' | 'ungiveWorkspace'>;
  /** Your workspaces as this device holds and offers them (hub-yours.ts): listed, asked for by a server device, one copied here. */
  readonly yourWorkspaces: Pick<HubYours, 'yoursNow' | 'serverDeviceAskYours' | 'openYours'>;
  /** Its settings as Preferences shows and keeps them (hub-settings.ts). */
  readonly preferences: Pick<HubSettings, 'settingsView' | 'saveSettings'>;
  /** The components it has (hub-components.ts): what they rest on, one added from a folder, one taken out. */
  readonly components: Pick<HubComponents, 'acknowledgments' | 'addComponent' | 'removeComponent' | 'checkUpdates' | 'updateComponent'>;
  /** What the workspaces here say of themselves (hub-nodes.ts): those with work no other device holds. */
  readonly nodes: Pick<HubNodes, 'onlyHere'>;
  /** Moves and imports between the workspaces here (across.ts: 0393, 0415). */
  readonly across: Pick<Across, 'moveAcross' | 'moveAllAcross' | 'importAcross' | 'importStandingOf' | 'updateImportOf'>;
  /**
   * Your identity on this device (hub-person.ts): your keys here, signing in again with your recovery key, your servers
   * found by it and recovered from ("I have my recovery key": 0806, step 3), and your identity's routes with no workspace open.
   */
  readonly person: Pick<HubPerson, 'keysHere' | 'signInPreview' | 'signInAgain' | 'findByRecoveryKey' | 'recoverFound' | 'personHere'>;
}

/** What the routes are given of the hub's own, beyond its public face and its parts (Hub.forRoutes). */
export interface HubOwn {
  mayOwn(): void;
  mayYours(): void;
  mayServerDevice(): void;
  mayAdd(): void;
  /** The workspaces on its list. */
  entries(): Entry[];
  /** Your settings' keeper (0205), where it keeps them. */
  you(): YouKeeper | null;
  /** Your servers (0442), where your settings are kept. */
  servers(): YourServers | null;
  keys(): PersonKeys;
  readOwnIds(): Promise<void>;
  shown(w: HubWorkspace): ShownWorkspace;
  log(m: string): void;
  gate(): RequestGate;
  pass(req: IncomingMessage, res: ServerResponse, id: string, path: string): void;
  renderPages(): readonly RendererPage[];
  /** The app's page's files (its staticDir), served by the hub. */
  pageFiles(): StaticFiles;
}

export interface HubContext extends Asked {
  hub: HubServed;
  parts: HubParts;
  own: HubOwn;
}

/** A route of the hub's (http-core.ts's, 0831 R4), each behind its gates. */
export interface HubRoute extends RouteIn<HubContext, Gates> {
  gate: Gates;
}

/** A route: its method, its path, its gates, what it takes where more than BODY_MAX (`body`), and its handler. */
function route(method: HubRoute['method'], path: HubRoute['path'], gate: Gates, handle: HubRoute['handle']): HubRoute;
function route(method: HubRoute['method'], path: HubRoute['path'], gate: Gates, o: Pick<HubRoute, 'body'>, handle: HubRoute['handle']): HubRoute;
function route(method: HubRoute['method'], path: HubRoute['path'], gate: Gates, a: Pick<HubRoute, 'body'> | HubRoute['handle'], b?: HubRoute['handle']): HubRoute {
  return typeof a === 'function' ? { method, path, gate, handle: a } : { method, path, gate, ...a, handle: b! };
}

/** What a core route's handler is given in the hub's table (0831 L8), and gives back. */
type HubServedIn<D extends CoreRoute> = ServedIn<HubContext, D>;
type HubHandle<D extends CoreRoute> = (c: HubServedIn<D>) => Promise<CoreAnswer<D>>;

/** A core route served from its definition (0831 L8), behind its gates; `o`: what it takes where more than BODY_MAX. */
function served<D extends CoreRoute>(def: D, gate: Gates, handle: HubHandle<D>): HubRoute;
function served<D extends CoreRoute>(def: D, gate: Gates, o: Pick<HubRoute, 'body'>, handle: HubHandle<D>): HubRoute;
function served<D extends CoreRoute>(def: D, gate: Gates, a: Pick<HubRoute, 'body'> | HubHandle<D>, b?: HubHandle<D>): HubRoute {
  return typeof a === 'function' ? { ...serve<HubContext, Gates, D>(def, { gate }, a), gate } : { ...serve<HubContext, Gates, D>(def, { gate, ...a }, b!), gate };
}

/** A refusal sent as the hub's routes send theirs (`{ error }`): nothing more is sent. */
function refused(res: ServerResponse, status: number, error: string): typeof SENT {
  send(res, status, { error });
  return SENT;
}

/** Whether whoever asked is no longer there for the answer: their connection closed before it. */
const gone = (res: ServerResponse) => () => res.destroyed && !res.writableFinished;

/** A route's gates for a request, in the order they are checked. */
export function gatesOf(r: Pick<HubRoute, 'gate'>, url: URL): Gate[] {
  const g = typeof r.gate === 'function' ? r.gate(url) : r.gate;
  return typeof g === 'string' ? [g] : [...g];
}

function check(gate: Gate, own: HubOwn): void {
  if (gate === 'owner') own.mayOwn();
  else if (gate === 'yours') own.mayYours();
  else if (gate === 'serverDevice') own.mayServerDevice();
  else if (gate === 'add') own.mayAdd();
}

const NOT_KEPT = 'Your settings are not kept by this host';

/** Your settings as the page has them (HUB_YOURS): read from JSON (the store's settings.json), so each feature's are JSON, as the route says. */
const asSent = (s: KeptYou): YouSettings => s as YouSettings;

/** The people on this device (0402), or null, said so: a host of one person's. */
function peopleOr404({ hub, res }: Pick<HubContext, 'hub' | 'res'>): NonNullable<HubOptions['people']> | null {
  if (!hub.o.people) send(res, 404, { error: 'This host is one person’s' });
  return hub.o.people ?? null;
}

/** Your settings' keeper, with your settings in it, once they are open (1090), or null, said so: this host keeps none of yours. */
async function youOr404({ own, res }: Pick<HubContext, 'own' | 'res'>): Promise<YouKeeper | null> {
  const you = own.you();
  const now = you ? await you.whenOpened() : 'none';
  if (!you || now !== 'open') {
    // Awaited from another device of yours (1092): said, so that the page holds what is changed until they are here.
    send(res, 404, { error: NOT_KEPT, ...(now === 'awaited' ? { awaited: true } : {}) });
    return null;
  }
  return you;
}

/** Your settings shut between being asked for and read: why, as their keeper says it (1093). */
function notReadNow(res: HubContext['res'], you: YouKeeper): typeof SENT {
  const why = you.notKept();
  return refused(res, why.status, why.message);
}

/** Your servers, or null, said so. */
function serversOr404({ own, res }: Pick<HubContext, 'own' | 'res'>): YourServers | null {
  const servers = own.servers();
  if (!servers) send(res, 404, { error: NOT_KEPT });
  return servers;
}

/** The people on this device (0402): who is kept here, and switching to another, or signing out (folder null). The owner's. */
const peopleRoutes: HubRoute[] = [
  // The list asked where there is none to give (a page not the owner's, a server's; a host of one person's): no one
  // (null), not a refusal, as every page asks it as it opens and a refusal is an error in its console each time.
  served(HUB_PEOPLE.list, 'token', async ({ hub }) => {
    const people = hub.owner ? hub.o.people : undefined;
    if (!people) return null;
    return { signedIn: people.folder, people: await people.list(), outOfSight: people.outOfSight === true, ...(people.alongside ? { alongside: true } : {}), ...(people.show ? { windows: true } : {}), ...(people.pageOf ? { switches: true } : {}) };
  }),
  // The page of someone signed in (0479, step 6), for a phone's one window to show: the window's person's, no folder given.
  served(HUB_PEOPLE.page, 'owner', async (c) => {
    const people = peopleOr404(c);
    if (!people) return SENT;
    const folder = c.q.get('folder') ?? undefined;
    const page = people.pageOf ? await people.pageOf(folder) : null;
    return page ?? refused(c.res, 404, 'No one by that folder is signed in on this device');
  }),
  // Whose a link, a search result or a notification is (0479): this window's person's, or someone else's signed in.
  served(HUB_PEOPLE.whose, 'owner', async (c) => {
    const people = peopleOr404(c);
    if (!people) return SENT;
    const workspace = c.q.get('workspace') || undefined;
    const person = c.q.get('person') || undefined;
    const whose = people.whose ? await people.whose({ ...(workspace ? { workspace } : {}), ...(person ? { person } : {}) }) : 'mine';
    return whose === null ? refused(c.res, 404, 'No one signed in on this device has it') : whose === 'mine' ? { mine: true as const } : whose;
  }),
  // What deleting your keys as you sign out would cost (step 3): for the warning to say it.
  served(HUB_PEOPLE.keys, 'owner', async (c) => {
    if (!peopleOr404(c)) return SENT;
    return c.parts.person.keysHere();
  }),
  // Your recovery key, to save before your keys go with it (0066's, here with no workspace open).
  served(HUB_PEOPLE.recovery, 'owner', async (c) => {
    if (!peopleOr404(c)) return SENT;
    const line = await c.own.keys().recoveryLine();
    return line ? { line } : refused(c.res, 404, 'Your recovery key is not on this device');
  }),
  served(HUB_PEOPLE.recoverySaved, 'owner', async (c) => {
    if (!peopleOr404(c)) return SENT;
    await c.own.keys().recoverySaved().catch((e: Error) => {
      throw new HttpError(400, e.message, e);
    });
    return c.parts.person.keysHere();
  }),
  // Signing in again with a recovery key where your keys were deleted (0402, 0753): the keys to keep shown first, as at
  // every door that recovers (preview), then kept as chosen (`keep`, `undo`), else those suggested.
  served(HUB_PEOPLE.signInPreview, 'owner', async (c) => {
    if (!peopleOr404(c)) return SENT;
    const { line } = await c.body(z.object({ line: z.string().trim().min(1) }, { error: 'Your recovery key (line)' }));
    return c.parts.person.signInPreview(line);
  }),
  served(HUB_PEOPLE.signIn, 'owner', async (c) => {
    if (!peopleOr404(c)) return SENT;
    const key = z.string().regex(/^[0-9a-f]{64}$/);
    const { line, keep, undo } = await c.body(z.object({ line: z.string().trim().min(1), keep: z.array(key).optional(), undo: z.array(key).optional() }, { error: 'Your recovery key (line), and the keys to keep as yours (keep, undo)' }));
    return c.parts.person.signInAgain(line, { ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) });
  }),
  // "I have my recovery key" on the welcome (0806, step 3): your servers found at the meeting point, or the one at the
  // address given, and what they hold of yours, with the keys to keep as every recovery shows them; then recovered with
  // what they gave, your workspaces offered to copy from them.
  served(HUB_PEOPLE.find, 'owner', async (c) => {
    const { line, address } = await c.body(z.object({ line: z.string().trim().min(1), address: z.string().trim().max(8000).optional() }, { error: 'Your recovery key (line), and where to look, if you know: one of your servers’ address, or a link to one of your workspaces (address)' }));
    return c.parts.person.findByRecoveryKey(line, address || undefined);
  }),
  served(HUB_PEOPLE.recover, 'owner', async (c) => {
    const key = z.string().regex(/^[0-9a-f]{64}$/);
    const { line, keep, undo } = await c.body(z.object({ line: z.string().trim().min(1), keep: z.array(key).optional(), undo: z.array(key).optional() }, { error: 'Your recovery key (line), and the keys to keep as yours (keep, undo)' }));
    return c.parts.person.recoverFound(line, { ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) });
  }),
  served(HUB_PEOPLE.forget, 'owner', async (c) => {
    const people = peopleOr404(c);
    if (!people) return SENT;
    const f = await c.body(z.object({ folder: z.string(), force: z.boolean().optional() }, { error: 'Whose folder to forget (folder)' }));
    const only = await people.forget(f.folder, { force: f.force === true }).catch((e: Error) => {
      throw new HttpError(400, e.message, e);
    });
    if (only) {
      send(c.res, 409, { error: 'Some of their workspaces have work no other device has yet', ...only });
      return SENT;
    }
    return { people: await people.list() };
  }),
  served(HUB_PEOPLE.switch, 'owner', async (c) => {
    const { parts, own, res } = c;
    const people = peopleOr404(c);
    if (!people) return SENT;
    const b = await c.body(z.object({ folder: z.string().nullable(), remove: z.boolean().optional(), force: z.boolean().optional(), deleteKeys: z.boolean().optional(), succeed: z.boolean().optional() }, { error: 'Whose folder to switch to (folder), or null to sign out; whether to remove your workspaces (remove) and your keys (deleteKeys) from this device; or (succeed) to make a new identity in your place, all kept' }));
    if (b.succeed && (b.folder !== null || b.remove || b.deleteKeys)) return refused(res, 400, 'A new identity in your place is made as you sign out, keeping everything of yours here');
    const folder = b.folder;
    if (folder !== null && !(await people.list()).some((p) => p.folder === folder)) return refused(res, 404, 'No one by that folder is kept on this device');
    // Your workspaces removed as you go only once their work is held elsewhere, unless you say so again (force).
    if (b.remove && !b.force) {
      const only = await parts.nodes.onlyHere();
      if (only.length) {
        send(res, 409, { error: 'Some of your workspaces have work no other device has yet', onlyHere: only });
        return SENT;
      }
    }
    // Your keys deleted: this device's key revoked by your identity first, as you ask, your presence asked where the key
    // store keeps it (0578); declined, nothing is done.
    const holder = b.deleteKeys ? await own.keys().readPerson() : null;
    const ownKey = holder?.inStore ? (await own.keys().signingKey()).publicKey.toString('hex') : null;
    const revocation = holder?.inStore && ownKey ? await identityAct('sign out and delete your keys from this device', () => own.keys().ownRevocation(), { t: 'remove', name: 'this device', key: ownKey }) : null;
    // Answered first: the switch closes this hub, and the page waits for the next and loads again.
    res.once('finish', () => void people.switchTo(folder, { remove: b.remove === true, deleteKeys: b.deleteKeys === true, ...(revocation ? { revocation } : {}), ...(b.succeed ? { succeed: true } : {}) }).catch((e: Error) => own.log(`could not switch: ${e.message}`)));
    return withStatus(202, { ok: true as const });
  }),
  // Anything else of theirs: the owner's still, and no route (said once it is known there are people here).
  route('GET', /^\/hub\/api\/people/, 'owner', (c) => void (peopleOr404(c) && send(c.res, 404, { error: 'Not found' }))),
  route('POST', /^\/hub\/api\/people\//, 'owner', (c) => void (peopleOr404(c) && send(c.res, 404, { error: 'Not found' }))),
];

/** This device's own (0332, 0417): its name, what it saves, its features and slots. Changed by the owner alone. */
const deviceRoutes: HubRoute[] = [
  // This device's name (0332): what it is called in every workspace, the owner's to give.
  // Its name, and the release it runs (null from the repository): shown quietly at the foot of Settings' list.
  served(HUB_DEVICE.name, 'token', async ({ parts }) => ({ ...(await parts.device.deviceName()), release: kuraaVersion() })),
  served(HUB_DEVICE.setName, 'owner', async ({ parts, body: read }) => parts.device.setDeviceName((await read(z.object({ name: z.string() }, { error: 'The device’s name (name)' }))).name)),
  served(HUB_DEVICE.saving, 'token', async ({ parts }) => parts.device.saveChoices()),
  // The device's notifications (1113, 1114), its person's: the list, and what they make of each.
  served(HUB_NOTIFICATIONS.list, 'yours', async ({ parts }) => ({ notifications: await parts.listedNotifications() })),
  served(HUB_NOTIFICATIONS.here, 'owner', async ({ parts }) => parts.device.notificationsHere()),
  served(HUB_NOTIFICATIONS.setHere, 'owner', async ({ parts, body: read }) => parts.device.setNotificationsHere(await read(z.unknown()))),
  served(HUB_NOTIFICATIONS.kinds, 'yours', async ({ parts }) => ({ groups: parts.notifications ? parts.notices.groups() : [] })),
  served(HUB_NOTIFICATIONS.seen, 'yours', async ({ parts, body: read }) => {
    const { keys } = await read(z.object({ keys: z.array(z.string().max(600)).max(EVENTS_MOST) }, { error: 'The notifications seen, by their keys (keys)' }));
    parts.notifications?.seen(keys);
    return { notifications: await parts.listedNotifications() };
  }),
  served(HUB_NOTIFICATIONS.dismiss, 'yours', async ({ parts, body: read }) => {
    const { key } = await read(z.object({ key: z.string().max(600) }, { error: 'The notification dismissed, by its key (key)' }));
    if (!parts.notifications?.dismiss(key)) throw new HttpError(404, 'That notification is no longer there');
    return { notifications: await parts.listedNotifications() };
  }),
  served(HUB_NOTIFICATIONS.act, 'yours', async ({ parts, body: read }) => {
    const { key, action } = await read(z.object({ key: z.string().max(600), action: z.string().max(200) }, { error: 'The notification, by its key (key), and its button pressed (action)' }));
    // What the component that raised it refuses is its word to the person, not a fault of the hub's.
    const how = await parts.answerNotification(key, action).catch((e: unknown) => {
      throw e instanceof HttpError ? e : new HttpError(422, e instanceof Error ? e.message : String(e));
    });
    if (how === 'gone') throw new HttpError(404, 'That notification is no longer there');
    if (how === 'unanswered') throw new HttpError(409, 'Nothing here answers that now');
    return { notifications: await parts.listedNotifications() };
  }),
  // What the workspaces here take on the disk (0742): the owner's, as their folders are (0047).
  served(HUB_DEVICE.disk, 'owner', async ({ parts }) => parts.diskReader.read()),
  served(HUB_DEVICE.removeHistory, 'owner', async ({ parts, body: read }) => ({ left: await parts.leftHistories.remove((await read(z.object({ id: z.string() }, { error: 'The history to remove (id)' }))).id) })),
  served(HUB_DEVICE.putBackHistory, ['owner', 'add'], async ({ parts, own, body: read }) => {
    const b = await read(z.object({ id: z.string(), into: z.string().optional() }, { error: 'The history to put back (id), and the folder to put it in (into)' }));
    const back = await parts.leftHistories.putBack(b.id, b.into);
    return withStatus(201, { ...back, workspace: own.shown(back.workspace) });
  }),
  served(HUB_DEVICE.putBackDeleted, ['owner', 'add'], async ({ parts, own, body: read }) => {
    const b = await read(z.object({ id: z.string(), into: z.string().optional() }, { error: 'The deleted workspace to put back (id), and the folder to put it in (into)' }));
    const back = await parts.keptWorkspaces.putBack(b.id, b.into);
    return withStatus(201, { ...back, workspace: own.shown(back.workspace) });
  }),
  served(HUB_DEVICE.setSaving, 'owner', async ({ parts, body: read }) => parts.device.setSaveChoices(await read(z.unknown()))),
  // Past versions of large files (0756): kept here or fetched when opened, the owner's, as the folders are.
  served(HUB_DEVICE.pastVersions, 'owner', async ({ parts }) => parts.device.pastVersions()),
  served(HUB_DEVICE.setPastVersions, 'owner', async ({ parts, body: read }) => parts.device.setPastVersions(await read(z.unknown()))),
  served(HUB_DEVICE.letGoOpened, 'owner', async ({ parts, body: read }) => parts.device.letGoOpened(await read(z.unknown()))),
  // Whether it looks for updates on its own (0964): the owner's, as the app and its components are.
  served(HUB_DEVICE.updateLooks, 'owner', async ({ parts }) => parts.device.updateLooks()),
  served(HUB_DEVICE.setUpdateLooks, 'owner', async ({ parts, body: read }) => parts.device.setUpdateLooks(await read(z.unknown()))),
  // The features for you and for this device, with no workspace open (0417 §10); this device's choices of its own.
  served(HUB_DEVICE.features, 'token', async ({ parts }) => ({ features: parts.device.scopedFeatures() })),
  served(HUB_DEVICE.deviceFeatures, 'token', async ({ parts, res }) => {
    const chosen = parts.device.deviceFeatures();
    return chosen ? { features: chosen } : refused(res, 404, 'This host keeps no settings of its own');
  }),
  served(HUB_DEVICE.setDeviceFeature, 'owner', async ({ parts, body: read }) => {
    const b = await read(z.object({ id: z.string().regex(FEATURE_ID), on: z.boolean() }, { error: 'A device’s feature (id) and whether it is on (on)' }));
    return { features: await parts.device.setDeviceFeature(b.id, b.on) };
  }),
  // The device's components' options (1000 M1: an engine's images): its owner's, as what runs code here is, never a
  // workspace's (an image is code).
  served(HUB_DEVICE.componentOptions, 'owner', async ({ parts, res }) => parts.device.componentOptions() ?? refused(res, 404, 'This host keeps no settings of its own')),
  served(HUB_DEVICE.setComponentOptions, 'owner', async ({ parts, body: read }) => {
    const b = await read(z.object({ id: z.string().regex(FEATURE_ID), options: z.record(z.string(), z.unknown()) }, { error: 'A device’s component (id) and its options to set (options), each a value or null' }));
    return parts.device.setComponentOptions(b.id, b.options);
  }),
  // A person's features set otherwise on this device (0657), kept by its hub so that what runs for you here keeps to them
  // (1000 R7): the owner's, as this device's features are.
  served(HUB_DEVICE.personHere, 'owner', async ({ parts, res }) => {
    const chosen = parts.device.personHere();
    return chosen ? { features: chosen } : refused(res, 404, 'This host keeps no settings of its own');
  }),
  served(HUB_DEVICE.setPersonHere, 'owner', async ({ parts, body: read }) => {
    const b = await read(z.object({ id: z.string().regex(FEATURE_ID), on: z.boolean().nullable() }, { error: 'A person’s feature (id) and whether it is on here (on), or null' }));
    return { features: await parts.device.setPersonHere(b.id, b.on) };
  }),
  // What this device chose for its slots (0417 §7: which navigation, which pop-up menus).
  served(HUB_DEVICE.deviceSlots, 'token', async ({ parts, res }) => {
    const chosen = parts.device.deviceSlots();
    return chosen ? { slots: chosen } : refused(res, 404, 'This host keeps no settings of its own');
  }),
  served(HUB_DEVICE.setDeviceSlot, 'owner', async ({ parts, body: read }) => {
    const b = await read(z.object({ slot: z.string().max(40), chosen: z.string().min(1).max(200).nullable() }, { error: 'A device’s slot (slot) and what is chosen for it (chosen), or null for Kuraa’s own' }));
    return { slots: await parts.device.setDeviceSlot(b.slot, b.chosen) };
  }),
  // A report of what went wrong (0936): the owner's, as the device's logs are; sent where your settings say, or as a file.
  served(HUB_DEVICE.sendReport, 'owner', async ({ parts, body: read, res }) => {
    const asked = await read(REPORT_ASKED);
    try {
      return await parts.reports.send(asked);
    } catch (e) {
      if (e instanceof ReportNotSent) return refused(res, 400, e.message);
      throw e;
    }
  }),
  served(HUB_DEVICE.reportPlaces, 'owner', async ({ parts }) => parts.reports.whereTo()),
  served(HUB_DEVICE.reportFile, 'owner', async ({ parts, body: read, res }) => {
    const bytes = await parts.reports.asFile(await read(REPORT_ASKED));
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-length': bytes.length });
    res.end(bytes);
    return SENT;
  }),
];

/** What a report is asked with (0936): its person's words, and the page's console's last lines. */
const REPORT_ASKED = z.object({ what: z.string().max(WHAT_MOST).optional(), console: z.array(z.string().max(4000)).max(CONSOLE_MOST).optional() }, { error: 'What happened (what) and what the page said (console)' });

/** The files a copy is made without past versions of, as a refusal before named them (1074). */
const WITHOUT = z.array(z.string()).max(100_000).optional();
/** A copy refused for past versions this device can't fetch (1071): the refusal, with the files they are of, for the app to ask whether to copy without them (1074). */
function lackingSaid(res: ServerResponse, e: unknown): typeof SENT {
  const lacking = (e as { lacking?: string[] }).lacking;
  if (!lacking) throw e;
  send(res, 409, { ...errorBody(e, 409), lacking });
  return SENT;
}

/** The owner's: this computer's folders, Preferences, and components from elsewhere (0047, 0196). */
const ownerRoutes: HubRoute[] = [
  served(HUB_WORKSPACES.openFolder, ['owner', 'add'], async ({ parts, res, body: read }) => {
    // Its folder and how it is opened checked by openFolder, in its own words; a body that is no object refused here.
    const b = await read(body({ path: opaque, init: z.boolean().catch(false), as: opaque, sealed: z.boolean().catch(false), without: WITHOUT }));
    try {
      return withStatus(201, { workspace: await parts.places.openFolder(b.path, b.init, b.as, b.sealed, b.without) });
    } catch (e) {
      const notRepository = (e as { notRepository?: unknown }).notRepository;
      if (notRepository) {
        send(res, 409, { ...errorBody(e, 409), notRepository });
        return SENT;
      }
      // A copy of another device's workspace (0696): what it is, for the app to ask how to open it.
      const copied = (e as { copied?: unknown }).copied;
      if (copied) {
        send(res, 409, { ...errorBody(e, 409), copied });
        return SENT;
      }
      return lackingSaid(res, e);
    }
  }),
  // A workspace from a git repository by its address (0788): one of your backups, that workspace; else a copy of it.
  served(HUB_WORKSPACES.fromRepository, ['owner', 'add'], async ({ parts, own, res, body: read }) => {
    const b = await read(body({ url: z.string().max(2000), progress: z.string().regex(JOIN_ID).optional().catch(undefined), backup: z.literal(true).optional().catch(undefined) }));
    const { added, yours, unbacked } = await parts.joining.saidLater(gone(res), parts.joining.fromRepository(b.url, b.progress, !!b.backup));
    return withStatus(201, { workspace: own.shown(added), ...(yours ? { yours: true as const } : {}), ...(unbacked ? { unbacked } : {}) });
  }),
  served(HUB_WORKSPACES.folders, 'owner', async ({ parts, q }) => parts.places.folders(q.get('path'), q.get('hidden') === '1')),
  served(HUB_SETTINGS.get, 'owner', async ({ parts }) => parts.preferences.settingsView()),
  served(HUB_SETTINGS.acknowledgments, 'token', async ({ parts }) => ({ acknowledgments: await parts.components.acknowledgments() })),
  served(HUB_SETTINGS.save, 'owner', { body: { max: PART_BODY } }, async ({ parts, body: read }) => parts.preferences.saveSettings(await read(anyObject))),
  // The repositories that could be made for a new workspace's backups (0466), as Add a workspace offers them.
  served(HUB_WORKSPACES.backupOffers, 'owner', async ({ hub }) => ({ offers: await hub.backupOffers() })),
  // Components from elsewhere (0196, step 8): added from a folder, removed from the Components folder.
  // From a git repository or a zip file too (0925): a zip file's bytes in the body, as base64.
  served(HUB_SETTINGS.addComponent, 'owner', { body: { max: MAX_BODY } }, async ({ parts, body: read }) => parts.components.addComponent(await read(anyObject))),
  served(HUB_SETTINGS.checkComponents, 'owner', async ({ parts, body: read }) => parts.components.checkUpdates((await read(body({ force: z.boolean().catch(false) }))).force)),
  // Its id as the page encoded it, decoded by serve (1000 R2); escapes that are not UTF-8 (%E0) refused there (400).
  served(HUB_SETTINGS.updateComponent, 'owner', async ({ parts, params, body: read }) => parts.components.updateComponent(params.id, (await read(body({ version: z.string().min(1).max(300).nullable().optional() }))).version)),
  served(HUB_SETTINGS.removeComponent, 'owner', async ({ parts, params }) => parts.components.removeComponent(params.id)),
];

/**
 * Your settings (0205) and your workspaces on your other computers (0376): the owner's, where this hub keeps them; on a
 * server device (0384, 0467), its person's, whose pages alone reach it (through the server's sign-in). Elsewhere the page keeps
 * your settings, as before.
 */
const yoursRoutes: HubRoute[] = [
  served(HUB_YOURS.you, 'yours', async (c) => {
    const { own, res } = c;
    const you = await youOr404(c);
    if (!you) return SENT;
    const settings = await you.read();
    // What the server keeping your identity sets for you (0699), beside them: the page lays it over them as it draws them.
    const setBy = settings ? await own.servers()?.setForYou().catch(() => null) : null;
    // Only read here (0582): the page keeps its changes on this device.
    return settings ? { settings: asSent(settings), ...(you.readOnly ? { readOnly: true as const } : {}), ...(setBy ? { setBy } : {}) } : notReadNow(res, you);
  }),
  served(HUB_YOURS.change, 'yours', { body: { max: PART_BODY } }, async (c) => {
    const b = await c.body(z.object({ change: z.record(z.string(), z.unknown()), fill: z.boolean().optional(), steps: z.array(z.unknown()).max(10_000).optional(), ago: z.number().nonnegative().optional() }, { error: 'The settings to change (change), whether only to fill in those not set (fill), what was changed of them (steps), and how long ago (ago)' }));
    const you = await youOr404(c);
    if (!you) return SENT;
    // Only read here (0582): nothing filled in (the keeper's store has what it has); a change refused (409).
    if (you.readOnly && b.fill === true) {
      const settings = await you.read();
      return settings ? { settings: asSent(settings), readOnly: true as const } : notReadNow(c.res, you);
    }
    // Its steps, where it says them (1093); dated by this device's clock, whatever the page's says.
    return { settings: asSent(await you.change(b.steps ? b.steps.filter(isYouStep) : b.change, { fill: b.fill === true, ...(b.ago === undefined ? {} : { at: Math.floor(Date.now() - b.ago) }) })) };
  }),
  // Your own themes (0471, step 5), kept with your settings where this hub keeps them: listed, a font of one, one
  // kept (its fonts as base64, in its fontFiles' order; none given: those it has), one taken away.
  served(HUB_YOURS.themes, 'yours', async (c) => {
    const you = await youOr404(c);
    return you ? { themes: await you.themes() } : SENT;
  }),
  served(HUB_YOURS.themeFont, 'yours', async (c) => {
    const you = await youOr404(c);
    if (!you) return SENT;
    const bytes = await you.themeFont(c.params.id, c.q.get('file') ?? '');
    if (!bytes) return refused(c.res, 404, 'No such font of a theme of yours');
    c.res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-length': bytes.length });
    c.res.end(bytes);
    return SENT;
  }),
  served(HUB_YOURS.saveTheme, 'yours', { body: { max: MAX_BODY } }, async (c) => {
    const you = await youOr404(c);
    if (!you) return SENT;
    const b = await c.body(z.object({ theme: z.unknown(), fonts: z.array(z.string().max(3_000_000)).max(12).optional(), draft: z.unknown().optional(), base: z.unknown().optional() }, { error: 'The theme (theme), the fonts it brings as base64 in its fontFiles’ order (fonts; none: those it has), the colours it waits on (draft, 0559; none: none), and the theme it was based on (base, 0566; none: Kuraa’s own)' }));
    await you.saveTheme(c.params.id, b.theme, b.fonts ? b.fonts.map((f) => new Uint8Array(Buffer.from(f, 'base64'))) : null, b.draft ?? null, b.base ?? null);
    return { themes: await you.themes() };
  }),
  served(HUB_YOURS.removeTheme, 'yours', async (c) => {
    const you = await youOr404(c);
    if (!you) return SENT;
    await you.removeTheme(c.params.id);
    return { themes: await you.themes() };
  }),
  route('*', /^\/hub\/api\/you\/themes(\/.*)?$/, 'yours', async (c) => {
    if (!(await youOr404(c))) return;
    if (/^\/[a-z0-9][a-z0-9-]{0,63}(\/font)?$/.test(c.params[0] ?? '')) return send(c.res, 405, { error: 'Not a way to change your themes' });
    return send(c.res, 404, { error: 'No such theme of yours' });
  }),
  served(HUB_YOURS.yours, 'yours', async ({ parts, res }) => {
    const now = await parts.yourWorkspaces.yoursNow();
    return now ?? refused(res, 404, NOT_KEPT);
  }),
  // Your settings awaited no longer, as you ask on this device (1018).
  served(HUB_YOURS.startHere, 'yours', async ({ own, res }) => {
    const you = own.you();
    if (!you) return refused(res, 404, NOT_KEPT);
    await you.startHere();
    return { ok: true as const };
  }),
  // A server device asking your computers for them (0467).
  served(HUB_YOURS.ask, 'yours', async ({ parts, res }) => {
    const now = await parts.yourWorkspaces.serverDeviceAskYours();
    return now ?? refused(res, 404, NOT_KEPT);
  }),
  // One of them copied here (0376); on a server device, by what your other devices answer (0467).
  served(HUB_YOURS.open, ['yours', 'add'], async ({ parts, own, res, params }) => {
    const { added, backup, waiting } = await parts.joining.saidLater(gone(res), parts.yourWorkspaces.openYours(params.id));
    return withStatus(201, { workspace: own.shown(added), ...(backup ? { backup } : {}), ...(waiting ? { waiting } : {}) });
  }),
];

/**
 * Your servers (0442): listed, paired by the words a server shows, changed, removed, and handed a workspace; the owner's.
 * A server device's page (0539) is told what it may know of them, and does nothing with them.
 */
const serverRoutes: HubRoute[] = [
  served(HUB_SERVERS.list, 'yours', async ({ hub, parts, own, res }) => {
    if (hub.profile.isServerDevice) return { servers: null, serverDevice: await parts.giving.deviceServers() };
    const servers = await parts.giving.yourServers();
    if (!servers) return refused(res, 404, NOT_KEPT);
    // Still carrying your settings, off your list (0963): said where any do.
    const carrying = (await own.servers()?.carrying().catch(() => [])) ?? [];
    return carrying.length ? { servers, carrying } : { servers };
  }),
  served(HUB_SERVERS.pair, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({ code: z.string({ error: 'The words the server shows' }).max(200, { error: 'The words the server shows' }) }));
    return withStatus(201, { server: await servers.pair(b.code) });
  }),
  served(HUB_SERVERS.workspaces, 'owner', async (c) => {
    if (!serversOr404(c)) return SENT;
    return { workspaces: await c.parts.giving.workspacesForServer(c.params.key) };
  }),
  served(HUB_SERVERS.give, 'owner', async (c) => {
    if (!serversOr404(c)) return SENT;
    await c.parts.giving.giveToServer(c.params.key, c.params.workspace);
    return { ok: true as const };
  }),
  served(HUB_SERVERS.set, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({ newWorkspaces: z.boolean().optional() }));
    return { server: await servers.set(c.params.key, b) };
  }),
  served(HUB_SERVERS.remove, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? servers.remove(c.params.key) : SENT;
  }),
  served(HUB_SERVERS.stopCarrying, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    await servers.stopCarrying(c.params.key, { asked: true });
    return { ok: true as const };
  }),
  // Its owner and admins (0451): listed; words for an admin; an admin taken off, or made the owner.
  served(HUB_SERVERS.people, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? servers.people(c.params.key, { fresh: c.q.get('fresh') === '1' }) : SENT;
  }),
  // Whether it is reached (0520), as Settings › You shows it.
  served(HUB_SERVERS.status, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? servers.status(c.params.key) : SENT;
  }),
  // Made one of your devices (0702): its one-time link for a passkey there, for your browsers.
  served(HUB_SERVERS.device, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? withStatus(201, await servers.makeDevice(c.params.key)) : SENT;
  }),
  served(HUB_SERVERS.adminWords, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? withStatus(201, await servers.admin.adminWords(c.params.key)) : SENT;
  }),
  served(HUB_SERVERS.removeAdmin, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    await servers.admin.removeAdmin(c.params.key, c.params.id);
    return { ok: true as const };
  }),
  served(HUB_SERVERS.makeOwner, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    await servers.admin.makeOwner(c.params.key, c.params.id);
    return { ok: true as const };
  }),
  // Its settings and how it stands (0638): seen by its owner and admins; changed, tried, restarted and left by its owner
  // (the server says which may, and checks the change: refused, 400, with why).
  served(HUB_SERVERS.settings, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? { settings: await servers.admin.settings(c.params.key) } : SENT;
  }),
  served(HUB_SERVERS.setSettings, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({ change: z.record(z.string(), z.unknown()) }));
    return { settings: await servers.admin.setSettings(c.params.key, b.change as ServerSettingsChange) };
  }),
  served(HUB_SERVERS.testMail, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({ to: z.string({ error: 'An email address' }).max(254, { error: 'An email address' }) }));
    await servers.admin.testMail(c.params.key, b.to);
    return { ok: true as const };
  }),
  served(HUB_SERVERS.restart, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    await servers.admin.restart(c.params.key);
    return { ok: true as const };
  }),
  served(HUB_SERVERS.update, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? await servers.admin.update(c.params.key) : SENT;
  }),
  served(HUB_SERVERS.about, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? { about: await servers.admin.about(c.params.key) } : SENT;
  }),
  served(HUB_SERVERS.leave, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    await servers.admin.leave(c.params.key, c.params.workspace);
    return { ok: true as const };
  }),
  // Its accounts and invitations (0642): listed for its owner and admins; someone invited, again, or not, by its owner.
  served(HUB_SERVERS.accounts, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? { accounts: await servers.admin.accounts(c.params.key) } : SENT;
  }),
  served(HUB_SERVERS.invite, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({
      email: z.string({ error: 'An email address' }).max(254, { error: 'An email address' }), name: z.string().max(200).optional(),
      workspaces: z.array(z.string().max(100)).max(50).optional(),
    }));
    return withStatus(201, { invitation: await servers.admin.invite(c.params.key, b.email, b.name ?? '', b.workspaces ?? []) });
  }),
  // The workspaces it gives its accounts' people (0698): listed for its owner and admins; given, from a workspace here
  // whose admin you are; no longer given.
  served(HUB_SERVERS.given, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? { given: await servers.admin.given(c.params.key) } : SENT;
  }),
  // What it sets for its people (0699): shown its owner and admins; changed by its owner.
  served(HUB_SERVERS.forPeople, 'owner', async (c) => {
    const servers = serversOr404(c);
    return servers ? { forPeople: await servers.admin.forPeople(c.params.key) } : SENT;
  }),
  served(HUB_SERVERS.setForPeople, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({
      components: z.record(z.string().max(100), COMPONENT_SET).refine((v) => Object.keys(v).length <= 500, { error: 'At most 500 components' }),
      limits: z.object({ workspaces: z.number().int().min(0).nullable(), bytes: z.number().int().min(0).nullable() }),
      reports: z.boolean().optional(),
    }));
    return { forPeople: await servers.admin.setForPeople(c.params.key, b) };
  }),
  served(HUB_SERVERS.giveWorkspace, 'owner', async (c) => {
    if (!serversOr404(c)) return SENT;
    const list = (what: string) => z.array(z.string({ error: what }).max(254, { error: what })).max(100, { error: `At most 100 ${what}` });
    const b = await c.body(body({
      workspace: z.string({ error: 'A workspace' }).max(100), domains: list('domains'), emails: list('addresses'), kept: z.boolean(),
    }));
    return withStatus(201, { given: await c.parts.giving.giveWorkspace(c.params.key, b.workspace, b) });
  }),
  served(HUB_SERVERS.ungive, 'owner', async (c) => {
    return serversOr404(c) ? { given: await c.parts.giving.ungiveWorkspace(c.params.key, c.params.workspace) } : SENT;
  }),
  served(HUB_SERVERS.invitation, 'owner', async (c) => {
    const servers = serversOr404(c);
    if (!servers) return SENT;
    const b = await c.body(body({ email: z.string({ error: 'An email address' }).max(254, { error: 'An email address' }) }));
    if (c.params.act === 'resend') return { invitation: await servers.admin.resendInvitation(c.params.key, b.email) };
    await servers.admin.cancelInvitation(c.params.key, b.email);
    return { ok: true as const };
  }),
  route('*', /^\/hub\/api\/servers(\/.*)?$/, 'owner', (c) => void (serversOr404(c) && send(c.res, 404, { error: 'No such route' }))),
];

/** The workspaces on the list: listed, added, joined, moved, deleted; and what goes between them (0393, 0415). */
const workspaceRoutes: HubRoute[] = [
  served(HUB_WORKSPACES.list, 'token', async ({ hub, own }) => {
    await own.readOwnIds();
    return hub.listing();
  }),
  served(HUB_WORKSPACES.add, 'add', async ({ hub, parts, own, res, body: read }) => {
    const b = await read(z.discriminatedUnion('kind', [
      // With the servers of yours to hand it to as it is made (0442), by key; and the repositories to make for its
      // backups (0466), by their offers' keys.
      // `sealed` (0914): founded sealed, its owner's choice (experimental), its sealed work on refs of its own (0868:
      // no new workspace is made on pack logs); unsealed otherwise.
      body({ kind: z.literal('new'), name: opaque, servers: z.array(z.string().max(64)).max(20).optional(), backups: z.array(z.string().max(200)).max(10).optional(), progress: z.string().regex(JOIN_ID).optional().catch(undefined), sealed: z.boolean().optional() }),
      // `goOn` (0688): a link for a workspace held here founded again, the copy here going on there, as asked.
      // `beside` (1075): a fork of a workspace held here joined beside it, both kept.
      // `replaces` (0730): the listed workspace joined again from its own People, whose removed copy the new one replaces.
      joinIn('Paste an invitation or subscription link').extend({ kind: z.literal('join'), goOn: z.boolean().optional(), beside: z.boolean().optional(), replaces: z.string().max(200).optional() }),
    ], { error: 'Add a new workspace (kind: new) or join one (kind: join)' }));
    if (b.kind === 'new') {
      const { servers, backups, ...made } = await hub.create(String(b.name ?? ''), hub.owner ? (b.servers ?? []) : [], hub.owner ? (b.backups ?? []) : [], b.progress, b.sealed ? { sealed: true } : {});
      return withStatus(201, { workspace: own.shown(made), ...(servers ? { servers } : {}), ...(backups ? { backups } : {}) });
    }
    return withStatus(201, { workspace: own.shown(await parts.joining.saidLater(gone(res), parts.joining.join(b.invitation, b.progress, b.goOn === true, b.replaces, b.beside === true))) });
  }),
  served(HUB_WORKSPACES.join, 'token', joinStatus),
  // A file or folder moved to another of the hub's workspaces (0393); several chosen together (`paths`), each checked
  // before any goes.
  served(HUB_WORKSPACES.moveAcross, 'token', async ({ parts, body: read }) => {
    const b = await read(body({ from: opaque, path: opaque, paths: opaque, to: opaque, folder: opaque }));
    if (Array.isArray(b.paths)) return parts.across.moveAllAcross(String(b.from ?? ''), b.paths.map(String), String(b.to ?? ''), String(b.folder ?? ''));
    return parts.across.moveAcross(String(b.from ?? ''), String(b.path ?? ''), String(b.to ?? ''), String(b.folder ?? ''));
  }),
  // A document of another of the hub's workspaces imported into one, for a link to it (0415).
  served(HUB_WORKSPACES.importAcross, 'token', async ({ parts, body: read }) => {
    const b = await read(body({ from: opaque, path: opaque, to: opaque, by: opaque }));
    return parts.across.importAcross(String(b.from ?? ''), String(b.path ?? ''), String(b.to ?? ''), personOf(b.by));
  }),
  // How an import stands against its source, where this device holds it (0415, step 2): null where it does not.
  served(HUB_WORKSPACES.importStanding, 'token', async ({ parts, q }) => ({ standing: await parts.across.importStandingOf(q.get('workspace') ?? '', q.get('path') ?? '') })),
  // An import taken again from its source, by hand (0415, step 2).
  served(HUB_WORKSPACES.updateImport, 'token', async ({ parts, body: read }) => {
    const b = await read(body({ workspace: opaque, path: opaque, by: opaque }));
    return parts.across.updateImportOf(String(b.workspace ?? ''), String(b.path ?? ''), personOf(b.by));
  }),
  // Its folder, gone from where the list had it, found where the person says it went (0700 step 3: Find it…).
  served(HUB_WORKSPACES.found, ['owner', 'add'], async ({ parts, params, body: read }) => {
    const b = await read(z.object({ path: z.string() }, { error: 'Where its folder is now (path)' }));
    return { workspace: await parts.places.found(params.id, b.path) };
  }),
  // Its folder, taken by another computer, pointed to this one's history again (1000 B8).
  served(HUB_WORKSPACES.takeBack, ['owner', 'add'], async ({ parts, params }) => ({ workspace: await parts.places.takeBack(params.id) })),
  // Its folder moved out of one a cloud service keeps (0103).
  served(HUB_WORKSPACES.move, ['owner', 'add'], async ({ parts, params }) => ({ workspace: await parts.places.move(params.id) })),
  // Duplicated (0914): its folder copied beside it, the copy a workspace of your own; `sealed`, founded sealed.
  served(HUB_WORKSPACES.duplicate, ['owner', 'add'], async ({ parts, own, params, res, body: read }) => {
    const b = await read(body({ sealed: z.boolean().optional(), without: WITHOUT }));
    try {
      return withStatus(201, { workspace: own.shown(await parts.places.duplicate(params.id, b.sealed === true, b.without)) });
    } catch (e) {
      return lackingSaid(res, e);
    }
  }),
  // Forked beside itself (1070): the copy a workspace of its own, the one forked as it was. And the forks known of one.
  served(HUB_WORKSPACES.fork, ['owner', 'add'], async ({ parts, own, params, res, body: read }) => {
    const b = await read(body({ without: WITHOUT }));
    try {
      return withStatus(201, { workspace: own.shown(await parts.places.fork(params.id, b.without)) });
    } catch (e) {
      return lackingSaid(res, e);
    }
  }),
  served(HUB_WORKSPACES.forks, 'owner', async ({ parts, params }) => parts.forks.of(params.id)),
  // Deleted (0545): on all your computers, its folders put away; refused, in words for people, where it may not be.
  served(HUB_WORKSPACES.whyNotDelete, ['owner', 'add'], async ({ hub, params }) => ({ why: await hub.mayDelete(params.id) })),
  served(HUB_WORKSPACES.delete, ['owner', 'add'], async ({ hub, params }) => ({ ok: true as const, went: await hub.deleteWorkspace(params.id) })),
  // Whether this device holds work no other does (0545: said before its folder is put away).
  served(HUB_WORKSPACES.onlyHere, 'token', async ({ hub, params }) => ({ onlyHere: await hub.onlyHereOf(params.id) })),
  // Taken off the list. `?folder=away` (0545): its folder put away too, to the Trash, else kept thirty days: the
  // owner's alone, as deleting is (0613 L1).
  served(HUB_WORKSPACES.remove, (url) => (url.searchParams.get('folder') === 'away' ? ['owner', 'add'] : 'add'), async ({ hub, q, params }) => {
    const went = await hub.remove(params.id, { putAway: q.get('folder') === 'away', asked: true });
    return { ok: true as const, ...(went ? { went } : {}) };
  }),
];

/** How a join is going (JoinStatus), by the id the app gave it. */
async function joinStatus({ parts, res, params }: HubServedIn<typeof HUB_WORKSPACES.join>): Promise<CoreAnswer<typeof HUB_WORKSPACES.join>> {
  const status = JOIN_ID.test(params.id) ? parts.joining.joinStatus(params.id) : null;
  return status ?? refused(res, 404, 'No join under way by that id');
}

/** The hub's API in the app (everything but a server's). */
export const HUB_ROUTES: readonly HubRoute[] = [...workspaceRoutes, ...peopleRoutes, ...deviceRoutes, ...ownerRoutes, ...yoursRoutes, ...serverRoutes];

/**
 * A server's API (0099), beside its part's own routes (the workspaces it holds and how each stands, its status and
 * metrics, its key given up: @kuraa-writer/server's): joining one by a link for a server, how a join is going, and
 * letting one go. No workspace's files, history or people: whoever has the access code runs the server, and sees what
 * it holds only by `kuraa-server list`.
 */
export const SERVER_ROUTES: readonly HubRoute[] = [
  served(HUB_WORKSPACES.add, 'add', async ({ parts, body: read }) => {
    const b = await read(body({ kind: opaque }).loose());
    if (b.kind !== 'join') throw new HttpError(403, 'A server can’t make workspaces. It keeps those shared with it.');
    const { invitation, progress } = checked(joinIn('Give an invite link for a server'), b);
    return withStatus(201, { workspace: await parts.joining.join(invitation, progress) });
  }),
  served(HUB_WORKSPACES.join, 'token', joinStatus),
  // A workspace let go of (kuraa server remove <id>): off the list, and its copy here taken away; the server
  // stays in the workspace until its owner takes it out.
  served(HUB_WORKSPACES.remove, 'add', async ({ hub, own, params }) => {
    const e = own.entries().find((x) => x.id === params.id);
    await hub.remove(params.id);
    if (e) await rm(e.dir, { recursive: true, force: true, maxRetries: 5 });
    return { ok: true as const };
  }),
];

/** A request to the hub's API, its access code checked already: its route found, its gates checked, then answered. */
async function answer(c: Omit<HubContext, 'params'>, routes: readonly HubRoute[], none: string): Promise<void> {
  await dispatch(routes, c, {
    log: (m) => c.own.log(m),
    check: (gate, { url, own }) => {
      for (const g of gatesOf({ gate }, url)) check(g, own);
    },
    none,
  });
}

/** The app's page, its index.html told whose it is where several people use the device. */
function servePage(hub: HubServed, own: HubOwn, req: IncomingMessage, res: ServerResponse): void {
  // Whose page it is, on a device several people use (0402): it keeps its storage by their folder, as a server device's
  // page does by the server device (0173). The first person's says nothing, and keeps it as before (0705: their folder too).
  const folder = hub.o.people?.first ? undefined : hub.o.people?.folder;
  own.pageFiles().serve(req, res, folder ? `<meta name="kuraa-person" content="${folder}" />` : undefined);
}

/** What an open path of the hub's is given. */
export interface HubAsked extends OpenAsked {
  hub: HubServed;
  own: HubOwn;
}

/**
 * What the app's hub answers without its access code (0792 A5), and why; everything else asks it, before any route is
 * chosen. A workspace's requests (/w/<id>/…) are its host's, which asks it by its own list (http.ts, HOST_OPEN).
 */
export const HUB_OPEN: readonly OpenPath<HubAsked>[] = [
  preflight(),
  {
    why: 'The page’s own files (the app’s code, the same for everyone, nothing of anyone’s): the page is loaded before it has the code, which its address gives it',
    is: (method, path, { hub }) => READS.has(method) && pageFile(hub.o.staticDir, path),
    serve: ({ hub, own, req, res }) => servePage(hub, own, req, res),
  },
  {
    why: 'Components’ client halves (0196, step 6): their code as published, the same for every workspace, loaded by the page as modules, which send no code',
    is: (method, path) => READS.has(method) && COMPONENT_FILE.test(path),
    serve: async ({ hub, req, res }) => void ((await serveComponentFile(hub.o.hosts?.clients, req, res)) || notFound(res)),
  },
  {
    why: 'The programs the render page runs (0300), as published (pandoc, Typst and its fonts): fetched by its worker, which sends no code; the page then connects with it',
    is: (method, path, { hub }) => READS.has(method) && !!hub.renderPage && path.startsWith(RENDER_TOOLS_PATH),
    serve: ({ own, req, res }) => serveRenderTool((requestUrl(req)?.pathname ?? '').slice(RENDER_TOOLS_PATH.length), res, own.renderPages()),
  },
  {
    why: 'The one open path that is not a file (0976): a code good once and for a minute, which the desktop app had this hub make for Open in Browser, traded for the access code, so that no lasting code is on the command line that starts a browser, which every account on the computer can read. Spent by its first trade (a failed try spends none: a page of another site could otherwise keep it from working), answered only past the Host check and to a page this hub lets read it, and only by a hub the device’s app asks (none on a server, nor a server device): elsewhere it asks the code as any request does',
    is: (method, path, { hub }) => method === 'POST' && path === ONCE_PATH && hub.once !== null,
    serve: ({ hub, own, req, res }) => tradeOnce(hub.once!, hub.token, own.gate(), req, res),
  },
];

/** Whether a request is for one of the page's own files (HUB_OPEN's), which a hub answers before it is ready (1094). */
export function asksPageFile(req: IncomingMessage, staticDir: string | undefined): boolean {
  const url = requestUrl(req);
  return !!url && READS.has(req.method ?? 'GET') && pageFile(staticDir, url.pathname);
}

/** Every request to the hub: its API, a workspace's (passed to its host), your identity's, and the app's own files. */
export async function hubRequest(hub: HubServed, parts: HubParts, own: HubOwn, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = requestUrl(req);
  if (!url) return send(res, 400, { error: 'Bad request' });
  const w = /^\/w\/([a-z0-9-]+)(\/.*)?$/.exec(url.pathname);
  if (!hostAllowed(req, own.gate())) return refuseHost(res);
  const c = { hub, parts, own, req, res, url, q: url.searchParams };
  try {
    // A server is headless (0099): its own few routes, with the access code, and nothing else.
    if (hub.o.server) {
      if (!url.pathname.startsWith('/hub/api/')) return send(res, 404, { error: HEADLESS });
      if (!sameToken(tokenOf(req), hub.token)) return send(res, 401, { error: 'Unauthorized' });
      if (await hub.o.server.api(req, res, url)) return;
      return await answer(c, SERVER_ROUTES, HEADLESS);
    }
    // A workspace's: its host's, which asks the access code of all but what it lists as open (HOST_OPEN).
    if (w) return own.pass(req, res, w[1]!, `${w[2] ?? '/'}${url.search}`);
    corsHeaders(req, res, own.gate());
    // What needs no access code (HUB_OPEN), answered by what it names; then the code, of everything else.
    const open = openPathOf(HUB_OPEN, req.method ?? 'GET', url.pathname, { hub, own, req, res });
    if (open) return await open.serve({ hub, own, req, res });
    if (!sameToken(tokenOf(req), hub.token)) return send(res, 401, { error: 'Unauthorized' });
    // A newer Kuraa wrote this device's data (0644): your identity is not read, nor a workspace added or joined, until
    // this one is updated (an identity read as none would be made anew). Said as what it is (`newer-data`).
    const newer = hub.newerDataHere();
    if (newer && (url.pathname.startsWith('/api/person') || url.pathname.startsWith('/api/pair') || (url.pathname === '/hub/api/workspaces' && req.method === 'POST'))) return send(res, 409, errorBody(newer, 409));
    if (url.pathname.startsWith('/hub/api/')) return await answer(c, HUB_ROUTES, `No route: ${req.method} ${url.pathname}`);
    // Your identity, with no workspace asked for (0386: the welcome signs you in from another device; Settings › You):
    // the hub's own, where it keeps its owner's, as each of its workspaces' hosts answers them.
    if (hub.owner && (url.pathname.startsWith('/api/person') || url.pathname.startsWith('/api/pair')) && (await personRequest(parts.person.personHere(), req, res, url))) return;
    // A client that asks a hub for one workspace's API is told this is a hub.
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/git')) return send(res, 404, { error: 'This is a hub: workspaces are under /w/<id>', hub: true });
    // Anything else, with the code: the page, as it answers a path that names none of its files (index.html).
    servePage(hub, own, req, res);
  } catch (err) {
    sendError(res, err, (m) => own.log(m));
  }
}
