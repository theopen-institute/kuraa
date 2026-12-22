// Your servers (decisions 0442, 0451, 0456): a server paired with you once, by pairing words, takes an invite link for
// a server from any computer of yours, with nothing typed on it. Pairing makes you one of its people, its owner or an
// admin (0451): identities it knows, the owner saying who the admins are.
//
// - The line the words carry, `kuraa-server:…` (serverLine.ts): the server's name and key, the DHT key it listens on
//   for this, and a claim to a role.
// - The server listens on the DHT under a key pair made from its signing key (the same at each start, nothing kept);
//   a computer connects to it by that key (HyperDHT's connect: Noise, so only the server answers as it, and no one
//   else reads what is said).
// - One message each way, JSON on a Protomux channel, each saying whose it is: `add` (the link) answered `joining` or
//   `refused`; 0451's `claim`, `people`, `admin-words`, `remove-admin` and `owner`; and 0638's `settings`,
//   `set-settings`, `test-mail`, `restart`, `about` and `leave`; 0642's `accounts`, `invite`, `resend-invite` and
//   `cancel-invite`.
// - Whose (`as`, 0451): an identity's name, its log, and its key's signature over this connection's handshake hash, so
//   a signature taken from one connection says nothing on another. From a device of yours not keeping the identity
//   (0473 W1), the device's own signing key signs, its vouch from the identity said beside it: the server counts it
//   while the identity's log keeps that vouch and no workspace it holds has the key revoked, for routine requests alone
//   (changing the server's owner or admins needs the identity).
import c from 'compact-encoding';
import HyperDHT, { type KeyPair, type NoiseSocket } from 'hyperdht';
import Protomux from 'protomux';
import { hkdf } from '../base/crypto.js';
import { bootstrapNode, useDht } from './dht.js';
import { readEvent, resolve, vouchCounts, type KeyEvent } from './kel.js';
import { verifyHex } from './keyKinds.js';
import { IdentityKeyNeeded, type Vouched } from './person.js';
import { vouchProofMessage } from './records.js';
import { SECRET } from './serverLine.js';
import * as z from 'zod';
import { hexKey, isHexKey, isSignature, parsed } from './shapes.js';
import { signHex, type SigningKey } from '../signer.js';

export { checkLine, newClaim, readServerLine, serverLine, type ServerLine } from './serverLine.js';

export const SERVER_ADD_PROTOCOL = 'kuraa-server-add/1';
/** How long one exchange may take once asked. */
const EXCHANGE_MS = 20_000;
/** How long an update is given to download and be put in place before its answer (0951): the connection held so long. */
export const UPDATE_HELD_MS = 5 * 60_000;
/** The longest a server holds an answer to `given` for a change (0698): its connection kept that much longer. */
export const GIVEN_HELD_MOST_MS = 20 * 60_000;
/** Requests a server answers from one address in a minute (0638: thirty, as its owner's settings ask more than 0451's ten allowed). */
const PER_MINUTE = 30;
/** An identity's log, sent whole: at most this many events. */
const MAX_EVENTS = 1000;

/** The key pair a server listens on for links: made from its signing key's secret, the same at each start. */
export function addKeyPair(signingSecret: Uint8Array): KeyPair {
  return HyperDHT.keyPair(hkdf('sha256', signingSecret, SERVER_ADD_PROTOCOL, 'listen/1', 32));
}

/** A role on a server (0451). */
export type ServerPeopleRole = 'owner' | 'admin';

/** An identity's word for a request (0451), as sent: its name, its log, and its signature over this connection. */
export interface AsIdentity {
  name: string;
  events: unknown[];
  proof: string;
  /** Signed by a device of the person's, not the identity (0473 W1): its key, and the identity's vouch for it. */
  device?: AsDevice;
}

/** A device's word beside an identity's log (0473 W1): its signing key, and the vouch the identity signed for it. */
export interface AsDevice {
  key: string;
  /** The identity's key that vouched (its key then). */
  personKey: string;
  /** The name the vouch was signed with. */
  name: string;
  /** The identity's signature over vouchProofMessage: its statement, where numbered (0713), else vouchMessage(key, id, name, false, box). */
  vouch: string;
  /** The device's box key, where the vouch names one (0702: its statement as a device). */
  box?: string;
  /** The statement's number (0713), and what it says the key is, where said: in what the identity signed. */
  n?: number;
  keyName?: string;
  server?: string;
}

/** An identity, as a computer of its person holds it: enough to sign for a request (its secret half null where not here: 0454). */
export interface IdentitySigner {
  name: string;
  events: KeyEvent[];
  secretKey: Buffer | null;
  /** The identity's key held by the signer for the act in hand (0743: unlocked), where its secret is not in `secretKey`. */
  key?: SigningKey | null;
  /** Where the identity's secret is not here (0473 W1): this device's signing key and the identity's vouch for it. */
  device?: { key: SigningKey; vouched: Vouched } | null;
}

/** An identity a request was checked to come from (0451): its id, name and log, and the key that signed. */
export interface CheckedIdentity {
  id: string;
  name: string;
  events: KeyEvent[];
  key: string;
  /**
   * The key that signed is a device's of the person's, vouched for by `personKey` (0473 W1), not the identity's; with the
   * box key the vouch names for it, where it names one (signed with it).
   */
  device?: { personKey: string; box?: string };
}

/** A person with a role, as a server lists them. */
export interface ServerPerson {
  id: string;
  name: string;
}

/** A server's setting its owner may change from the app (0638). */
export type ServerSettingKey = 'name' | 'accounts' | 'accountDomains' | 'accountsByInvitation' | 'accountsKeepWorkspaces' | 'mailFrom' | 'smtp' | 'devicesFor' | 'deviceMemory' | 'keepRemovedDays' | 'autoUpdate' | 'reports';

/** A server's SMTP server as the app is shown it (0638): where it goes and as whom, its password only said as set. */
export interface ServerSmtpShown {
  host: string;
  port: number;
  user: string;
  secure: boolean;
  password: boolean;
}

/** A change to a server's settings, as it keeps it (0638): when, by whom, which. */
export interface ServerSettingsChanged {
  at: number;
  by: ServerPerson;
  what: ServerSettingKey[];
}

/** A server's settings as its owner and admins are shown them (0638). */
export interface ServerSettingsShown {
  name: string | null;
  accounts: boolean;
  accountDomains: string[];
  accountsByInvitation: boolean;
  /** The workspaces of the people with accounts here kept here too (0697). */
  accountsKeepWorkspaces: boolean;
  /** Its accounts have a recovery key, outside its data folder (0709): a passcode mailed restores an account. */
  accountsRecovery: boolean;
  mailFrom: string | null;
  smtp: ServerSmtpShown | null;
  /**
   * Who may use it as one of their devices, from a browser (0950), besides people with accounts: anyone using Kuraa, anyone
   * in a workspace it holds, its owner and admins alone, or no one. None from a server before 0950.
   */
  devicesFor?: 'anyone' | 'members' | 'admins' | 'none';
  /** Anyone using Kuraa understood (0.37): a server before refuses it, so it is offered only where this says so. */
  devicesForAnyone?: boolean;
  /** The memory each server device's process may take for its JavaScript, in MiB (0795). */
  deviceMemory: number;
  keepRemovedDays: number;
  autoUpdate: boolean;
  /** It takes reports of what went wrong (0936): in effect at once. */
  reports: boolean;
  /** Given on its command line, which wins: not changed from the app. */
  fixed: ServerSettingKey[];
  /** It has a web side, where accounts and server devices are of use. */
  web: boolean;
  /** It runs a release, which may update itself. */
  released: boolean;
  /** Saved since it started: in effect once it starts again. */
  pending: ServerSettingKey[];
  /** A service starts it again: it may be restarted from the app. */
  canRestart: boolean;
  changes: ServerSettingsChanged[];
}

/** A change to a server's settings, as its owner sends it (0638): null puts one back; an SMTP password left out is kept. */
export interface ServerSettingsChange {
  name?: string | null;
  accounts?: boolean;
  accountDomains?: string[];
  accountsByInvitation?: boolean;
  accountsKeepWorkspaces?: boolean;
  mailFrom?: string | null;
  smtp?: { host: string; port: number; user: string; password?: string; secure?: boolean } | null;
  devicesFor?: 'anyone' | 'members' | 'admins' | 'none';
  deviceMemory?: number | null;
  keepRemovedDays?: number;
  autoUpdate?: boolean;
  reports?: boolean;
}

/** A workspace a server holds, as its owner and admins are shown it (0638, as `server status` says it: 0112). */
export interface ServerWorkspaceShown {
  id: string;
  name: string;
  /** The workspace's own id (0394), from a server since 0.37: the app names it as it does where it holds it too. */
  workspace?: string;
  in: boolean;
  out?: string;
  online: number;
  devices: number;
  lastBrought: number | null;
  bytes: number | null;
}

/** A component as a server sets it for the people whose identities it keeps (0699): on or off, at first or always. */
export interface ComponentSet {
  on: boolean;
  /** Always so: their app offers no switch for it while the server keeps their identity. */
  fixed: boolean;
}

/** What a server sets for its people (0699), as its owner and admins are shown it. */
export interface ServerForPeopleShown {
  /** Components for you (a person's), by id; one not named as each person chooses. */
  components: Record<string, ComponentSet>;
  /** The most workspaces it keeps for each person (0697), and the most room they take, in bytes; null for none. */
  limits: { workspaces: number | null; bytes: number | null };
  /** Its people's reports sent to it (0936): set as where theirs go, unless they say otherwise. None from a server before. */
  reports?: boolean;
  by: ServerPerson | null;
  changed: number | null;
}

/** How a server stands, as its owner and admins are shown it (0638). */
export interface ServerAbout {
  release: string | null;
  /** Since when it runs (ms since 1970). */
  started: number;
  /** Run by a service (it is started again when it stops), not by hand. */
  service: boolean;
  /** Its disk: free and in all, in bytes; null where the system does not say. */
  disk: { free: number; total: number } | null;
  workspaces: ServerWorkspaceShown[];
  /** The latest release, where it is newer than the one it runs and could be taken (0951); none from a server before. */
  newer?: string | null;
  /** A release put in place and not yet run (0951): it runs once the server restarts. */
  placed?: string | null;
  /** Its owner may update it from the app (0951): installed as a release, with the release key to check one by. */
  canUpdate?: boolean;
}

/** Someone invited to make an account on a server (0642), as its owner and admins are shown it: never its link. */
export interface ServerInvitationShown {
  email: string;
  name: string;
  by: { id: string; name: string };
  made: number;
  expires: number;
}

/** A server's accounts (0611) and invitations (0642), as its owner and admins are shown them: never a key or a passkey. */
export interface ServerAccountsShown {
  /** Accounts are on as it runs (saved on and not yet restarted: not). */
  on: boolean;
  byInvitation: boolean;
  accounts: { email: string; person: string; name: string; devices: number; passkeys: number; made: number }[];
  invitations: ServerInvitationShown[];
}

/** A workspace a server gives the people whose identities it keeps (0698), as its owner and admins are shown it: never a link. */
export interface ServerGivenShown {
  workspace: string;
  name: string;
  domains: string[];
  emails: string[];
  /** Its people may not leave it from their app while their identity is kept there. */
  kept: boolean;
  by: ServerPerson;
  made: number;
  /** Links for one person each still waiting to be given. */
  left: number;
  /** People given a link who are not in yet. */
  people: number;
}

/** A request, as a computer of yours sends it (`as` added as it is sent, signed over the connection). */
export type AddRequest =
  | { t: 'add'; link: string; by: string; as?: AsIdentity }
  // Your settings' store handed over to be carried, sealed (0830): by a link for a server to it, as `add`; kept apart
  // there as yours, never listed among your workspaces, and given back to your recovery key at the meeting point.
  | { t: 'keep-settings'; link: string; by: string; as?: AsIdentity }
  | { t: 'claim'; claim: string; as?: AsIdentity }
  | { t: 'people'; as?: AsIdentity }
  | { t: 'admin-words'; as?: AsIdentity }
  | { t: 'remove-admin'; id: string; as?: AsIdentity }
  | { t: 'owner'; id: string; as?: AsIdentity }
  // Its settings and how it stands (0638): asked by its owner and admins; changed, tried, restarted and left by its owner.
  | { t: 'settings'; as?: AsIdentity }
  | { t: 'set-settings'; change: ServerSettingsChange; as?: AsIdentity }
  | { t: 'test-mail'; to: string; as?: AsIdentity }
  | { t: 'restart'; as?: AsIdentity }
  // The latest release put in place, and restarted to where a service starts it again (0951): its owner's.
  | { t: 'update'; as?: AsIdentity }
  | { t: 'about'; as?: AsIdentity }
  | { t: 'leave'; workspace: string; as?: AsIdentity }
  // Its accounts (0642): listed for its owner and admins; someone invited, an invitation sent again or called off by its owner.
  | { t: 'accounts'; as?: AsIdentity }
  | { t: 'invite'; email: string; name: string; /** Workspaces given here, given this address too (0698). */ workspaces?: string[]; as?: AsIdentity }
  | { t: 'resend-invite'; email: string; as?: AsIdentity }
  | { t: 'cancel-invite'; email: string; as?: AsIdentity }
  // Workspaces given to its accounts' people (0698): by its owner and admins, with links for one person each an admin of
  // the workspace made; more links as they are used; no longer given (the links left said back, to be taken back).
  // `wait` (ms) with `since` (the digest of the last answer): held until it changes, as its links are used.
  | { t: 'given'; wait?: number; since?: string; as?: AsIdentity }
  | { t: 'give'; name: string; domains: string[]; emails: string[]; kept: boolean; links: string[]; as?: AsIdentity }
  | { t: 'give-links'; workspace: string; links: string[]; as?: AsIdentity }
  | { t: 'ungive'; workspace: string; as?: AsIdentity }
  // What it sets for its people (0699): shown its owner and admins; changed by its owner.
  | { t: 'for-people'; as?: AsIdentity }
  | { t: 'set-for-people'; components: Record<string, ComponentSet>; limits: { workspaces: number | null; bytes: number | null }; reports?: boolean; as?: AsIdentity }
  // Made one of your devices (0702): the key it would sign with as you asked, then your identity's word for it given,
  // with your settings' store to take (0384); its answer a one-time link to make a passkey there, for your browsers. Its
  // X-Wing key too, with its word for it (0779), named by your identity in the same act (`xwing`, the statement).
  | { t: 'device-key'; as?: AsIdentity }
  | { t: 'device'; vouched: unknown; you?: unknown; xwing?: unknown; as?: AsIdentity }
  // Your server device opened by a device of yours, not a browser (0073, step 4b): its key as sealed to the asking
  // device's box key; then given back opened, for the server device to start with, for a while.
  | { t: 'device-vault'; as?: AsIdentity }
  | { t: 'device-open'; vault: string; as?: AsIdentity }
  // A request one of the server's own components answers (1001 §3: `server.requests`), by its feature's id and the
  // request's kind: who may ask checked by the server before the component hears of it. One kind for every component's,
  // so a component adds none here. A server before it refuses it as a request it does not take.
  | { t: 'component'; feature: string; kind: string; body?: unknown; as?: AsIdentity };

/** What a server takes from your identity alone, not a device of yours (0451, 0638): who runs it, and how. */
export const identityOnly = (r: AddRequest, me: string): boolean =>
  r.t === 'device-key' || r.t === 'device' || r.t === 'admin-words' || r.t === 'owner' || (r.t === 'remove-admin' && r.id !== me) || r.t === 'set-settings' || r.t === 'set-for-people' || r.t === 'leave' || r.t === 'invite' || r.t === 'resend-invite';

/**
 * What every answer but a refusal says beside it (0645): the server's name as it is now, as its pairing words would
 * carry it (its --name, else its domain or address). The server's word: checked as a line's name is (checkName) where it
 * is taken.
 */
export interface Named {
  name?: string;
}

/** The server's answer but a refusal. */
type Answered =
  | { t: 'joining' }
  | { t: 'claimed'; role: ServerPeopleRole }
  | { t: 'people'; owner: ServerPerson | null; admins: ServerPerson[]; you: ServerPeopleRole | null; /** The release it runs; none from one before it said so, or run from the repository. */ release?: string; /** A newer release it could take (0951). */ newer?: string; /** Where it takes reports (0936): its web side, while it does. */ reports?: string }
  | { t: 'words'; code: string; expires: number }
  | { t: 'settings'; settings: ServerSettingsShown }
  | { t: 'about'; about: ServerAbout }
  /** Updated (0951): the release put in place (null: it runs the latest), and whether it restarts to it now. */
  | { t: 'updated'; version: string | null; restarting: boolean }
  | { t: 'accounts'; accounts: ServerAccountsShown }
  | { t: 'invited'; invitation: ServerInvitationShown }
  | { t: 'given'; given: ServerGivenShown[]; digest?: string }
  | { t: 'ungiven'; links: string[] }
  | { t: 'for-people'; forPeople: ServerForPeopleShown }
  | { t: 'device-key'; key: string; box: string; xwing?: string; xwingProof?: string }
  | { t: 'device'; link: string; expires: number }
  | { t: 'device-vault'; vault: string | null }
  | { t: 'device-open'; until: number }
  /** A component's answer (1001 §3), as it gave it. */
  | { t: 'component'; body: unknown }
  | { t: 'done' };

/**
 * Why a server refused, where it says by a code as well as in words (1000 R5): read by the code, the words for people.
 * `no-role`: you are not its owner or an admin, of any request that needs either (your role there is read by it:
 * yourServers.ts). A component's request (1001 §3): `not-owner`, `no-role`, `no-account` (none here), who may ask it;
 * `no-such-request` (no component on answers it); `bad-request` (its body is not as the request says); `failed` (the
 * component's answer threw, or is not as it says). A server before these says none.
 */
export type RefusalCode = 'not-owner' | 'no-role' | 'no-account' | 'no-such-request' | 'bad-request' | 'failed';

/** The server's answer: its name beside it (0645), or a refusal, by its code where it gives one. */
export type AddAnswer = (Answered & Named) | { t: 'refused'; message: string; code?: RefusalCode };

const ANSWERS = new Set(['joining', 'claimed', 'people', 'words', 'settings', 'about', 'updated', 'accounts', 'invited', 'given', 'ungiven', 'for-people', 'device-key', 'device', 'device-vault', 'device-open', 'component', 'done']);

/** What an identity signs for a request on a connection (0451): the protocol, the connection's handshake hash, its name. */
const proofMessage = (hash: Buffer, name: string) => Buffer.concat([Buffer.from(`${SERVER_ADD_PROTOCOL}\0as\0`), hash, Buffer.from(name, 'utf8')]);
/** What a device of the identity's signs instead (0473 W1): told apart from the identity's own word. */
const deviceProofMessage = (hash: Buffer, name: string) => Buffer.concat([Buffer.from(`${SERVER_ADD_PROTOCOL}\0device\0`), hash, Buffer.from(name, 'utf8')]);

/**
 * An identity's word for a request on the connection whose handshake hash is `hash`: signed by the identity's key where
 * it is here, else by this device's own key, vouched for (0473 W1); IdentityKeyNeeded where neither.
 */
export function identityProof(hash: Buffer, who: IdentitySigner): AsIdentity {
  const own = who.key ?? (who.secretKey ? { publicKey: who.secretKey.subarray(32), secretKey: who.secretKey } : null);
  if (own) return { name: who.name, events: who.events, proof: signHex('identity', own, proofMessage(hash, who.name)) };
  const d = who.device;
  if (!d || d.vouched.held) throw new IdentityKeyNeeded();
  const key = (d.key.publicKey ?? d.key.secretKey!.subarray(32)).toString('hex');
  return {
    name: who.name,
    events: who.events,
    proof: signHex('device', d.key, deviceProofMessage(hash, who.name)),
    device: {
      key, personKey: d.vouched.personKey, name: d.vouched.name, vouch: d.vouched.proof, ...(d.vouched.box !== undefined ? { box: d.vouched.box } : {}),
      ...(d.vouched.n !== undefined ? { n: d.vouched.n, ...(d.vouched.keyName !== undefined ? { keyName: d.vouched.keyName } : {}), ...(d.vouched.server !== undefined ? { server: d.vouched.server } : {}) } : {}),
    },
  };
}

/**
 * An identity's word, checked (0451): its log whole and not in dispute, and its key now signed over this connection's
 * handshake hash. Null where not. Whether a later log replaced that key is the server's to see (people.ts).
 */
export function checkIdentity(v: unknown, hash: Buffer | null): CheckedIdentity | null {
  const x = v as Partial<AsIdentity> | null;
  if (!hash || !x || typeof x.name !== 'string' || !x.name.trim() || x.name.length > 200 || !isSignature(x.proof)) return null;
  if (!Array.isArray(x.events) || !x.events.length || x.events.length > MAX_EVENTS) return null;
  const events = x.events.map(readEvent);
  if (events.some((e) => !e)) return null;
  const state = resolve(events as KeyEvent[]);
  if (!state || state.disputed) return null;
  if (x.device !== undefined) {
    // A device's word (0473 W1): its own key signed this connection, the identity vouched for that key, and the log
    // still keeps it.
    const d = x.device as Partial<AsDevice> | null;
    if (!d || !isHexKey(d.key) || typeof d.personKey !== 'string' || typeof d.name !== 'string' || d.name.length > 200 || !isSignature(d.vouch) || (d.box !== undefined && !isHexKey(d.box))) return null;
    if (d.n !== undefined && (!Number.isSafeInteger(d.n) || d.n < 1 || d.box === undefined || (d.keyName !== undefined && (typeof d.keyName !== 'string' || d.keyName.length > 200)) || (d.server !== undefined && !isHexKey(d.server)))) return null;
    if (!verifyHex(d.key, deviceProofMessage(hash, x.name), x.proof)) return null;
    const stated = d.n !== undefined ? { n: d.n, ...(d.keyName !== undefined ? { keyName: d.keyName } : {}), ...(d.server !== undefined ? { server: d.server } : {}) } : {};
    let signed = false;
    try {
      signed = verifyHex(d.personKey, vouchProofMessage(d.key, { person: state.id, name: d.name, ...(d.box !== undefined ? { box: d.box } : {}), ...stated }), d.vouch);
    } catch {
      // A field holding a NUL: never signed.
    }
    if (!signed) return null;
    if (!vouchCounts(state, d.personKey, d.key)) return null;
    return { id: state.id, name: x.name.trim(), events: state.events, key: d.key, device: { personKey: d.personKey, ...(d.box !== undefined ? { box: d.box } : {}) } };
  }
  if (!verifyHex(state.current, proofMessage(hash, x.name), x.proof)) return null;
  return { id: state.id, name: x.name.trim(), events: state.events, key: state.current };
}

/**
 * An identity checked against its log as the server last kept it (0451): the two together, the later wins. Null where
 * the key that signed is no longer its key there (replaced by a recovery, 0433, which this computer had not heard of),
 * or the two disagree; else the identity, with the log as far as either knows it.
 */
export function withKnownLog(who: CheckedIdentity, known: unknown[] | undefined): CheckedIdentity | null {
  const kept = (known ?? []).map(readEvent).filter((e): e is KeyEvent => !!e);
  const state = resolve([...kept, ...who.events], who.id);
  if (!state || state.disputed) return null;
  // A device's key counts while the log as either knows it keeps its vouch (0473 W1); the identity's, while it is its key.
  if (who.device ? !vouchCounts(state, who.device.personKey, who.key) : state.current !== who.key) return null;
  return { ...who, events: state.events };
}

function channelOn(socket: NoiseSocket, onmessage: (m: unknown) => void, onclose: () => void) {
  const mux = Protomux.from(socket);
  const channel = mux.createChannel({ protocol: SERVER_ADD_PROTOCOL, onclose })!;
  const message = channel.addMessage({ encoding: c.json, onmessage });
  channel.open();
  return { send: (m: unknown) => message.send(m) };
}

/** A server's refusal of a word it could not check. */
const UNCHECKED = 'your identity’s word for this could not be checked: update the app';

/** Whose a request is (0456: every one says): an identity's word, checked as a whole by checkIdentity. */
const as = z.custom<AsIdentity>((v) => !!v && typeof v === 'object');
/** A request as received, by its kind. */
const request = z.discriminatedUnion('t', [
  z.object({ t: z.literal('add'), link: z.string().max(64 * 1024), by: z.string().catch('').transform((by) => by.slice(0, 200)), as }),
  z.object({ t: z.literal('keep-settings'), link: z.string().max(64 * 1024), by: z.string().catch('').transform((by) => by.slice(0, 200)), as }),
  z.object({ t: z.literal('claim'), claim: z.string().regex(SECRET), as }),
  z.object({ t: z.enum(['people', 'admin-words']), as }),
  z.object({ t: z.enum(['remove-admin', 'owner']), id: hexKey, as }),
  // 0638: the change itself is the server's to check (settings.ts there), each setting by its own rule.
  z.object({ t: z.enum(['settings', 'restart', 'about', 'update']), as }),
  z.object({ t: z.literal('set-settings'), change: z.record(z.string(), z.unknown()), as }),
  z.object({ t: z.literal('test-mail'), to: z.string().max(254), as }),
  z.object({ t: z.literal('leave'), workspace: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/), as }),
  z.object({ t: z.literal('accounts'), as }),
  z.object({ t: z.literal('invite'), email: z.string().max(254), name: z.string().max(200), workspaces: z.array(z.string().max(100)).max(100).optional(), as }),
  z.object({ t: z.literal('resend-invite'), email: z.string().max(254), as }),
  z.object({ t: z.literal('cancel-invite'), email: z.string().max(254), as }),
  // 0698: whom a workspace is given to, and its links, are the server's to check (given.ts there).
  z.object({ t: z.literal('given'), wait: z.number().int().min(0).max(GIVEN_HELD_MOST_MS).optional(), since: z.string().max(64).optional(), as }),
  z.object({ t: z.literal('give'), name: z.string().max(200), domains: z.array(z.string().max(253)).max(2000), emails: z.array(z.string().max(254)).max(2000), kept: z.boolean(), links: z.array(z.string().max(8 * 1024)).max(50), as }),
  z.object({ t: z.literal('give-links'), workspace: z.string().max(100), links: z.array(z.string().max(8 * 1024)).max(50), as }),
  z.object({ t: z.literal('ungive'), workspace: z.string().max(100), as }),
  // 0699: which components, and the limits, are the server's to check (forPeople.ts there).
  z.object({ t: z.literal('for-people'), as }),
  z.object({
    t: z.literal('set-for-people'),
    components: z.record(z.string().max(100), z.object({ on: z.boolean(), fixed: z.boolean() })),
    limits: z.object({ workspaces: z.number().int().min(0).nullable(), bytes: z.number().int().min(0).nullable() }),
    reports: z.boolean().optional(),
    as,
  }),
  // 0702: the vouch and the settings' store are the server's to check (serverDevices.ts there), as an approval's were.
  z.object({ t: z.literal('device-key'), as }),
  z.object({ t: z.literal('device'), vouched: z.unknown(), you: z.unknown().optional(), xwing: z.unknown().optional(), as }),
  z.object({ t: z.literal('device-vault'), as }),
  z.object({ t: z.literal('device-open'), vault: z.string().regex(/^[0-9a-f]{64}$/), as }),
  // 1001 §3: the body is the component's to check, by the schema its request declares (the server's serverParts.ts).
  z.object({ t: z.literal('component'), feature: z.string().regex(/^[a-z0-9][a-z0-9.-]{0,99}$/), kind: z.string().regex(/^[a-z][a-z0-9-]{0,62}$/), body: z.unknown().optional(), as }),
]);

/** A request as received, saying whose it is, or null where it is not one. */
const requestOf = (m: unknown): (AddRequest & { as: AsIdentity }) | null => parsed(request, m);

export interface ListenOptions {
  /** DHT bootstrap servers (none: the public network), as the server's devices use. */
  bootstrap?: unknown[];
  /**
   * The process's DHT node as the server's workspaces make it: its fixed UDP port (--dht-port), and whether it serves
   * the DHT. This listener may be the first to make the node, before any workspace's sync reaches it: made without
   * them, the node sat on HyperDHT's default port, which the server's firewall does not open, and the app asking from
   * outside was not reached.
   */
  dht?: { port?: number; ephemeral?: boolean };
  keyPair: KeyPair;
  /** What to answer a request: `who`, the identity it was checked to come from (0451). */
  answer: (r: AddRequest, who: CheckedIdentity) => Promise<AddAnswer>;
  log?: (m: string) => void;
}

/** A server's side: listening for requests under its key pair, until closed. */
export async function listenForAdds(o: ListenOptions): Promise<{ close(): Promise<void> }> {
  const dht = await useDht(o.bootstrap?.map(bootstrapNode), o.dht);
  const asked = new Map<string, { count: number; since: number }>();
  const sockets = new Set<NoiseSocket>();
  const server = dht.createServer(undefined, (socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('close', () => sockets.delete(socket));
    let giveUp = setTimeout(() => socket.destroy(), EXCHANGE_MS);
    giveUp.unref?.();
    let answered = false;
    const ch = channelOn(socket, (m) => void (async () => {
      if (answered) return void socket.destroy();
      answered = true;
      const from = socket.rawStream?.remoteHost ?? socket.remotePublicKey.toString('hex');
      const now = Date.now();
      const seen = asked.get(from);
      const n = seen && now - seen.since < 60_000 ? seen : { count: 0, since: now };
      n.count++;
      asked.set(from, n);
      if (asked.size > 1000) for (const [k, v] of asked) if (now - v.since >= 60_000) asked.delete(k);
      let a: AddAnswer;
      const r = requestOf(m);
      // An answer held for a change (0698): the connection kept as long as it may be held.
      // And one for an update (0951), as long as its download may take.
      if ((r?.t === 'given' && r.wait) || r?.t === 'update') {
        clearTimeout(giveUp);
        giveUp = setTimeout(() => socket.destroy(), (r.t === 'given' ? r.wait! : UPDATE_HELD_MS) + EXCHANGE_MS);
        giveUp.unref?.();
      }
      if (n.count > PER_MINUTE) a = { t: 'refused', message: 'Too many requests: try again in a minute' };
      else if (!r) a = { t: 'refused', message: 'Not a request this server takes' };
      else {
        const who = checkIdentity(r.as, socket.handshakeHash);
        if (!who) a = { t: 'refused', message: UNCHECKED };
        else {
          try {
            a = await o.answer(r, who);
          } catch (e) {
            a = { t: 'refused', message: (e as Error).message };
          }
        }
      }
      ch.send(a);
      // The answer given time to leave before the connection goes.
      setTimeout(() => socket.end(), 200).unref?.();
    })(), () => {
      clearTimeout(giveUp);
      socket.destroy();
    });
  });
  await server.listen(o.keyPair);
  return {
    close: async () => {
      for (const s of sockets) s.destroy();
      await server.close().catch(() => undefined);
      await dht.destroy().catch(() => undefined);
    },
  };
}

/** Why asking a server failed: not reached, or it refused (its words, and its code where it gives one: 1000 R5). */
export class ServerAskError extends Error {
  constructor(message: string, readonly reason: 'unreached' | 'refused', readonly code?: RefusalCode) {
    super(message);
  }
}

export interface AskOptions {
  bootstrap?: unknown[];
  ms?: number;
  name?: string;
  /** Asking as this identity (0451): its word signed over the connection, once it is open. */
  as: IdentitySigner;
}

/** A computer's side: one request to the server listening under `at`, and its answer. */
/**
 * The DHT node held, between steps that each take and let go of it (pairing words, then the server asked): kept as it
 * is, so the second need not start one afresh. Let go of by the function given back.
 */
export async function holdDht(bootstrap?: unknown[]): Promise<() => Promise<void>> {
  const dht = await useDht(bootstrap?.map(bootstrapNode));
  return () => dht.destroy().catch(() => undefined);
}

export async function askServer(at: string, request: AddRequest, o: AskOptions): Promise<AddAnswer> {
  const dht = await useDht(o.bootstrap?.map(bootstrapNode));
  const who = o.name ? `“${o.name}”` : 'The server';
  const unreached = () => new ServerAskError(`${who} was not reached: see that it runs, and is up to date`, 'unreached');
  try {
    return await new Promise<AddAnswer>((resolveAsk, reject) => {
      const socket = dht.connect(Buffer.from(at, 'hex'));
      let settled = false;
      const done = (e: Error | null, a?: AddAnswer) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (e) reject(e);
        else resolveAsk(a!);
      };
      const timer = setTimeout(() => done(unreached()), o.ms ?? EXCHANGE_MS);
      timer.unref?.();
      socket.on('error', () => done(unreached()));
      let byDevice = false;
      const ch = channelOn(socket, (m) => {
        const a = m as AddAnswer | null;
        if (a && typeof a.t === 'string' && ANSWERS.has(a.t)) done(null, a);
        else if (a?.t === 'refused' && typeof a.message === 'string') {
          // Signed by this device (0473 W1): refused for a device your identity no longer keeps.
          const why = byDevice && a.message === UNCHECKED
            ? 'this device’s word for your identity could not be checked: do this on the device keeping your identity'
            : a.message;
          done(new ServerAskError(`${who} refused: ${why}`, 'refused', typeof a.code === 'string' ? a.code : undefined));
        }
        else done(new ServerAskError(`${who} gave an answer this app does not read: update it`, 'refused'));
      }, () => done(new ServerAskError(`${who} closed the connection without answering: update it`, 'unreached')));
      // Signed over the handshake hash: known once the connection is open.
      void socket.opened.then((open) => {
        if (!open || !socket.handshakeHash) return done(unreached());
        let as: AsIdentity;
        try {
          as = identityProof(socket.handshakeHash, o.as);
        } catch (e) {
          return done(e as Error);
        }
        byDevice = !!as.device;
        ch.send({ ...request, as });
      }, () => done(unreached()));
    });
  } finally {
    await dht.destroy().catch(() => undefined);
  }
}
