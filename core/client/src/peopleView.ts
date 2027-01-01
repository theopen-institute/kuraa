// What Workspace settings' People and a person's or server's own view (0111)
// say of who is in the workspace: whose each computer is, whether someone is
// online (from their computers), how a computer is connected, and who may do
// what (change a role, remove someone, say a computer is lost or stolen). The
// same rules for the list and for each one's view.
import type { PeersInfo } from './api.js';
import { time } from './labels.js';
import { S } from './strings.js';

export type Info = Extract<PeersInfo, { enabled: true }>;
export type Device = Info['devices'][number];
export type Someone = NonNullable<Info['people']>['people'][number];
export type Server = NonNullable<NonNullable<Info['people']>['servers']>[number];
/** Someone in the workspace, as People lists them: a person, or a server. */
export type Member = { kind: 'person'; id: string; p: Someone } | { kind: 'server'; id: string; s: Server };
/** Which one a view is of: a person by their identity ID, a server by its key. */
export type Who = { kind: 'person' | 'server'; id: string };

/**
 * The server a person's device runs on (0697): a server made someone's device names it `On <server>`
 * (serverDeviceProcess.ts), and nothing else marks it; null for any other device.
 */
export const onServer = (d: { name: string; person: string | null; server?: boolean }): string | null => (d.person && !d.server ? (/^On (\S.*)$/.exec(d.name)?.[1] ?? null) : null);
/** A device as people know it: whose it is, and which computer; a device on a server said as one (0920). */
export const label = (d: { name: string; person: string | null; server?: boolean }) => {
  const server = onServer(d);
  return server ? S.devices.personsOnServer(d.person!, server) : d.person ? S.devices.on(d.person, d.name) : d.name;
};
/** A device in its person's own list (whose it is said already): a device on a server said as one (0920). */
export const deviceName = (d: { name: string; person: string | null; server?: boolean }, yours: boolean) => {
  const server = onServer(d);
  return server ? (yours ? S.devices.yoursOnServer(server) : S.devices.deviceOnServer(server)) : d.name;
};
export const nameOf = (p: Someone) => p.name ?? S.people.unknown;

/** A person's computers known here, but this one (said apart, as this computer). */
export const devicesOf = (i: Info, p: Someone) => i.devices.filter((d) => p.devices.includes(d.key));
/** A server's devices known here (its one for this workspace, or one before it). */
export const serverDevices = (i: Info, s: Server) => i.devices.filter((d) => s.devices.includes(d.key));
/** Computers no person here is known to be, nor a server (all of them, where there is no policy). */
export const others = (i: Info) => i.devices.filter((d) => !d.server && !(i.people?.founded && i.people.people.some((p) => p.devices.includes(d.key))));

/** The order of People (0111): the owner, the admins, the members, then the servers; by name within each. */
const RANK = { owner: 0, admin: 1, member: 2 } as const;
export function members(i: Info): Member[] {
  const people = [...(i.people?.people ?? [])].sort((a, b) => RANK[a.role] - RANK[b.role] || nameOf(a).localeCompare(nameOf(b)));
  const servers = [...(i.people?.servers ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  return [...people.map((p) => ({ kind: 'person' as const, id: p.id, p })), ...servers.map((s) => ({ kind: 'server' as const, id: s.key, s }))];
}
export const memberName = (m: Member) => (m.kind === 'person' ? nameOf(m.p) : m.s.name);
/** What kind of member, in a word: owner, admin, member, server. */
export const kindWord = (m: Member) => (m.kind === 'server' ? S.people.server : m.p.role === 'owner' ? S.people.owner : m.p.role === 'admin' ? S.people.admin : S.people.member);
/** What their role may do, as a tooltip on it (1014); none for a server. */
export const roleAbout = (m: Member) => (m.kind === 'server' ? undefined : m.p.role === 'owner' ? S.people.ownerTitle : m.p.role === 'admin' ? S.people.adminTitle : S.people.memberTitle);

/**
 * Whether someone is online, from their computers: this one (you, or this
 * server), any online, or reached through another; else when one was last seen.
 */
export function stateOf(ds: Device[], here: boolean): { dot: 'online' | 'through' | null; text: string } {
  if (here) return { dot: 'online', text: S.devices.isOnline };
  if (ds.some((d) => d.online)) return { dot: 'online', text: S.devices.isOnline };
  if (ds.some((d) => d.through.length)) return { dot: 'through', text: S.devices.isOnline };
  const seen = Math.max(0, ...ds.map((d) => d.lastSeen ?? 0));
  return { dot: null, text: seen ? S.devices.lastSeen(time(new Date(seen).toISOString())) : S.devices.isOffline };
}
export const memberDevices = (i: Info, m: Member) => (m.kind === 'person' ? devicesOf(i, m.p) : serverDevices(i, m.s));
export const memberState = (i: Info, m: Member) => stateOf(memberDevices(i, m), m.kind === 'person' ? m.p.you : m.s.you);
/** A computer of someone's running another Kuraa, that does not sync with this one: said on their line. */
export const kuraaOf = (ds: Device[]) => ds.find((d) => d.kuraa)?.kuraa ?? null;
/** The release a server's device said it runs (0155), for its line: a server has one device. */
export const releaseOf = (ds: Device[]) => ds.find((d) => d.release)?.release ?? null;

/** A format as people know it (`docx`: Word). */
const FORMAT_NAMES: Record<string, string> = { html: 'HTML', docx: 'Word', pdf: 'PDF', epub: 'EPUB', odt: 'OpenDocument', rtf: 'RTF', md: 'Markdown' };
/** A list in words: "a, b and c". */
const listed = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** What a device can do, in words (0368): the code it runs and where, and the formats it renders to; '' if nothing. */
export function offersOf(d: Device): string {
  const offers = d.offers ?? [];
  const out: string[] = [];
  for (const o of offers) if (o.work === 'run') out.push(S.devices.runs(listed([...new Set(o.engines.map((e) => e.label))]), o.environment.label));
  const formats = [...new Set(offers.flatMap((o) => (o.work === 'render' ? o.formats : [])))].map((f) => FORMAT_NAMES[f] ?? f.toUpperCase());
  if (formats.length) out.push(S.devices.renders(listed(formats)));
  return out.join(' ');
}

/** The devices a device not connected here is reached through, by name. */
export const via = (i: Info, d: Device) => d.through.map((k) => i.devices.find((x) => x.key === k)).filter((x) => !!x).map(label).join(', ');
/** How a computer is now, in words (0053): how it is connected, or when it was last seen. */
export function deviceState(i: Info, d: Device): { text: string; title?: string } {
  if (d.online) {
    return d.via === 'lan' ? { text: S.devices.viaLan, title: S.devices.viaLanTitle }
      : d.via === 'tcp' ? { text: S.devices.viaTcp, title: S.devices.viaTcpTitle }
      : d.via === 'tunnel' ? { text: S.devices.viaTunnel, title: S.devices.viaTunnelTitle }
      : { text: S.devices.isOnline };
  }
  if (d.through.length) return { text: S.devices.through(via(i, d)), title: S.devices.throughTitle(via(i, d)) };
  if (d.notReached) return { text: S.devices.notReached(time(new Date(d.notReached).toISOString())), title: S.devices.notReachedTitle };
  return { text: d.lastSeen ? S.devices.lastSeen(time(new Date(d.lastSeen).toISOString())) : S.devices.isOffline };
}

/**
 * Whether a device has this computer's latest work (0551), beside how it is connected: connected, *synced*, *syncing…*
 * for a moment after a change here, *not synced since* after that; else when it last had it, if it ever did (its time
 * not said twice where it is when it was last seen, 0900). A server connected says so in its own words instead
 * (serverHolds).
 */
export function deviceSync(d: Device, now = Date.now()): { text: string; title: string; behind: boolean } | null {
  if (d.online && d.holdsMine !== undefined) {
    if (d.server) return null;
    if (d.holdsMine) return { text: S.devices.synced, title: S.devices.syncedTitle, behind: false };
    const since = d.behindSince ?? now;
    return now - since < SAY_BEHIND_MS
      ? { text: S.devices.syncing, title: S.devices.syncingTitle, behind: false }
      : { text: S.devices.notSynced(time(new Date(since).toISOString())), title: S.devices.notSyncedTitle, behind: true };
  }
  if (!d.lastSynced) return null;
  const synced = time(new Date(d.lastSynced).toISOString());
  // Away since the time it last had it (deviceState's "last seen", to the minute): the time said once (0900).
  const seen = !d.online && !d.through.length && d.lastSeen ? time(new Date(d.lastSeen).toISOString()) : null;
  return { text: synced === seen ? S.devices.hadAll : S.devices.lastSynced(synced), title: S.devices.lastSyncedTitle, behind: false };
}

/** Behind for this long, a server is said to be (0112): until then it is said to be taking your work in (0459). */
const SAY_BEHIND_MS = 2 * 60_000;
/** Behind for this long, members no longer rely on it to pass work on (peers.ts, SERVER_BEHIND_MS). */
export const LONG_BEHIND_MS = 10 * 60_000;
/** How long no other device may be connected before it is said this device may have been removed. */
export const NO_CONTACT_MS = 30 * 60_000;
/** How long changes to who is in the workspace may go unsettled before it is said (0504, 0903): an hour. */
const UNSETTLED_MS = 60 * 60_000;
/**
 * Why changes to who is in are not settled, where that is to be said, and since when: one to come before them
 * (`awaiting`); this person to choose a primary device (`choose`, 1026) or to sign out one no device is (`gone`, 1044),
 * each said at once, as it waits for them alone; the rest once it is long: another device of theirs is the primary one
 * (`yours`), it has not begun the record (`notBegun`), or it has not been here (`waiting`). Said by People and by Health,
 * each in its words, from this one reading (1072).
 */
export function unsettledOf(s: Extract<PeersInfo, { enabled: true }>['settling'], now = Date.now()): { why: 'awaiting' | 'choose' | 'gone' | 'yours' | 'notBegun' | 'waiting'; since: number } | null {
  if (!s || s.unmovedSince === null) return null;
  if (!s.canTake && !s.writerGone && now - s.unmovedSince < UNSETTLED_MS) return null;
  return { why: s.waitingFor ? 'awaiting' : s.canTake ? 'choose' : s.writerGone ? 'gone' : s.ownersOther ? 'yours' : s.notBegun ? 'notBegun' : 'waiting', since: s.unmovedSince };
}
/**
 * Whether a server holds this device's latest work (0112), from its devices
 * connected here: 'holds' only where it does; 'taking' while it has lacked it for
 * a moment, the work on its way (0459: never said to be held before it is);
 * 'behind' (since when) after that; null where none of its devices is connected.
 */
export function serverHolds(ds: Device[], now = Date.now()): { state: 'holds' } | { state: 'taking'; since: number } | { state: 'behind'; since: number; long: boolean } | null {
  const on = ds.filter((d) => d.online && d.holdsMine !== undefined);
  if (!on.length) return null;
  if (on.some((d) => d.holdsMine)) return { state: 'holds' };
  const since = Math.min(...on.map((d) => d.behindSince ?? now));
  return now - since < SAY_BEHIND_MS ? { state: 'taking', since } : { state: 'behind', since, long: now - since >= LONG_BEHIND_MS };
}

/** How a server says it stands (0121), from its devices connected here: the latest said; null where none said. */
export function serverHealth(ds: Device[]): NonNullable<Device['health']> | null {
  const said = ds.filter((d) => d.online && d.health).map((d) => d.health!);
  if (!said.length) return null;
  return said.reduce((a, b) => ((b.lastFetch ?? 0) > (a.lastFetch ?? 0) ? b : a));
}

/**
 * Whether you own the workspace (0070), as its people say: on a device still in it or one taken out, the same owner the
 * People list and Leave this workspace go by (0902).
 */
export const youOwn = (i: Info) => !!i.people?.people.some((p) => p.you && (p.role === 'owner' || p.id === i.people?.owner));
/**
 * Whether Claim ownership… is offered among Workspace settings' commands (0753, 0876): to anyone with a copy that syncs
 * but its owner, who has nothing to claim (0902).
 */
export const mayClaim = (i: Info) => !!i.people && !youOwn(i);

/** Whether you may invite here: an admin, or anyone where there is no policy yet. */
export const isAdmin = (i: Info) => i.people?.admin ?? true;
/** Whether you may change this person's role, or take them out: admins are the owner's to make and unmake (0070); the owner is no one's. */
export const mayManagePerson = (i: Info, p: Someone) => isAdmin(i) && i.canInvite && !i.removed && !p.you && p.role !== 'owner' && (p.role === 'member' || !!i.people?.assignsAdmins);
/** Whether you add and remove servers: the owner (0099), on a device still in. */
export const managesServers = (i: Info) => !!i.people?.managesServers && i.canInvite && !i.removed;

export type RoleChoice = 'member' | 'admin' | 'owner';
/**
 * The roles you may choose for this person from their role's menu: admins are
 * the owner's to make and unmake (0070), and the owner hands over theirs. None:
 * their role is shown, not offered.
 */
export function rolesFor(i: Info, p: Someone): RoleChoice[] {
  if (p.you || p.role === 'owner' || i.removed || !i.canInvite) return [];
  const mine = i.people?.owner && i.people.owner === i.people.people.find((x) => x.you)?.id;
  const out: RoleChoice[] = [];
  if (isAdmin(i) && i.people?.assignsAdmins) out.push('member', 'admin');
  if (mine) out.push('owner');
  return out;
}

/**
 * Those who lost their identity, by it, named as who they are now (0686, 0689: *Bo (now Ada)*), from each identity
 * that took a lost one's place. `names`: what each is called, where not by their name alone.
 */
export function continuedNames(people: readonly { id: string; name: string | null; continues?: { id: string; name: string | null } }[], names: { readonly [id: string]: string } = {}): { [id: string]: string } {
  const out: { [id: string]: string } = {};
  for (const p of people) {
    const now = names[p.id] ?? p.name?.trim();
    if (p.continues && now) out[p.continues.id] ??= S.people.continuedAs(p.continues.name?.trim() || now, now);
  }
  return out;
}

/**
 * Whether you may remove a person's computer (lost, stolen or retired): it is yours (1041: removed by its own person,
 * everywhere). Never this computer: another says so of it.
 */
export function mayBlock(i: Info, p: Someone | undefined, d: Device): boolean {
  // Another copy here (0138): blocking it would block this computer too.
  if (!i.canInvite || i.removed || d.server || d.thisComputer) return false;
  // Yours alone (1041): someone else's is out as they are taken out of the workspace.
  return !!p?.you;
}

/**
 * Direct connections blocked on this network (0953: the DHT not reached, UDP blocked), said by what still syncs: through
 * a server connected (by its own device, or over TCP to one), else with devices on this network alone; '' where nothing
 * is connected, which the sync light says already (0666).
 */
export function blockedSaid(i: Pick<Info, 'devices'>): string {
  const online = i.devices.filter((d) => d.online);
  if (online.some((d) => d.server || d.via === 'tcp')) return S.devices.blocked.servers;
  if (online.some((d) => d.via === 'lan')) return S.devices.blocked.lan;
  return '';
}

/** What People says of this computer's network (0053), where it says anything: blocked said by cause (0953). */
export function networkSaid(i: Info): string {
  const kind = i.network?.kind;
  if (!kind) return '';
  return kind === 'unreachable' ? blockedSaid(i) : S.devices.network[kind];
}
