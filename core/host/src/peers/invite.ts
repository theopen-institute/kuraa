// Invite links (0028, 0050, 0066, 0121): what one carries, written as the `kuraa-invite:` code people pass on and
// read back, and the checks any device makes of one (signed by the device it names, not expired, not revoked; its
// holder's proof by the link's own key). Every device reads and signs a link alike: nothing here changes what a link
// says, or how. Which links a device made, revoked or used, and letting someone in by one, are Identity's
// (identity.ts).
import { signedList, signedText } from '@kuraa-writer/kernel/signed';
import c, { type Encoder, type State } from 'compact-encoding';
import { hashing } from '../base/crypto.js';
import crypto from 'hypercore-crypto';
import { linkHolderMessage, linkProofMessage, type JoinRole } from './policyOps.js';
import type { Member } from './config.js';
import { isHexKey, isSignature } from './shapes.js';
import { signHex, type SigningKey } from '../signer.js';

const hex = /^[0-9a-f]+$/;
const GROUP = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** An invite link as the device that made it keeps it. */
export interface IssuedLink {
  id: string;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: it lets one device in. */
  once: boolean;
  created: number;
  /** The group its grant lets its holder into; and whether that grant counts only for whom a device lets in (policy.ts, admit). */
  group?: string;
  /** For a server (0099): unlinked when the owner takes a server out, so none comes back by a link left over. */
  server?: boolean;
  admitted?: boolean;
  /** Of a key of its own (0121): only its holder joins by it. */
  bound?: boolean;
  /**
   * Whose place its holder is given as their join counts (0738): someone here who lost their identity, invited back as
   * a new one. Kept on this device alone, never in the link; let go of once given (or no longer theirs to give).
   */
  place?: string;
  /**
   * The owner a claim of ownership was made in the place of (0862): its holder, their new identity, is given the places
   * the claim kept for them and the owner's role as their join counts. Kept on this device alone, as `place` is.
   */
  owner?: string;
  /**
   * With `owner` (0979): the claim's owner's identity's word, given as they made the link, handing the workspace to
   * whoever joins by it (handoverText, to `l:` and its ID), which handover it is, and the signing key it is to be made
   * with: the owner's role is handed on by it as the join counts, with no one there to ask.
   */
  handover?: { n: number; signer: string; personKey: string; given: string };
}

/**
 * What an invite link carries: the workspace (its id; not its secret, which the
 * device that lets the holder in gives it), the topic to find the members by,
 * the device that made it, and its signature. A link made before 0050, the
 * secret in place of a topic, is refused as too old (0754).
 */
export interface InviteLink {
  workspace: { id: string; forkedFrom: string | null };
  /** The topic the members announce while the link lets people in, hex. */
  topic: string;
  /**
   * Ways in besides the DHT (0053): relays named, and servers that take TCP
   * (`key@host:port`). Not signed: a link changed to name others gets its holder
   * nowhere, as every connection proves the key it reaches.
   */
  hints?: LinkHints;
  issuer: Member;
  id: string;
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  /** The issuer's signature over all the link says but its hints, the issuer's name, the secret half of its key and how it is read (linkMessage), hex. */
  signature: string;
  /** Where the workspace has a policy (0066): the group the holder is put in, and as what, signed by an admin of it. */
  grant?: LinkGrant;
  /** The commit its maker's branch was at (0099), signed with the rest: what a device let in by a server takes as is. */
  tip?: string;
  /**
   * The secret half of the link's own key (0121), hex: whoever holds the link
   * proves it with it (linkProofFor), never showing it. Not signed (the grant
   * names the public half); not in a link shown to another device (withoutSecret).
   */
  linkSecret?: string;
  /** The hash of the workspace's secret as its maker had it (0121), signed: a server's word on the secret, checked. */
  secretHash?: string;
  /**
   * In place of the link's key's secret half (0698): its word for one signing key alone, as a server that holds a link
   * gives it to a device of someone it lets in by it. Only that key can join by it; the link's secret stays where it is.
   */
  bound?: { signer: string; proof: string };
  /**
   * How the workspace is read (0073, step 5), said before anyone joins by it: sealed, by each space's readers only, or
   * with the owner reading everything by its rule; none, not sealed (the owner, and its servers, read everything: 0110).
   * Not signed, as the issuer's name is not: once in, the workspace's own policy says how it is read.
   */
  reading?: 'readers' | 'owner';
  /**
   * In a sealed workspace (0757), the seed of an X-Wing key its maker sealed the workspace's own history's key to (a
   * lockbox carriers keep, so the holder reads it whoever is online), hex. Not signed; never in a link shown to another
   * device or held by a server (withoutSecret, boundTo), as the link's secret half is not.
   */
  historyKey?: string;
  /**
   * The latest handover of the workspace its maker had followed (0942), an `owner` operation's ID, signed with the
   * rest: the device joining keeps it as it keeps the genesis, and reads only a chain of checkpoints that makes it
   * final, so a former owner's chain from before it is no chain to it either. None: never handed over, as its maker knew.
   */
  handover?: string;
}

/** What an invite link lets its holder be (0066): signed (boundGrantMessage) by an admin's signing key. */
export interface LinkGrant {
  group: string;
  /** As what (0099: or as a server). */
  role: JoinRole;
  /** The workspace's genesis (its pin); null in one from before. */
  genesis: string | null;
  /** The signing key that signed it. */
  granter: string;
  signature: string;
  /** The link's own key (0121), its public half, signed in the grant (boundGrantMessage). */
  linkKey?: string;
}

/** A link's grant as a link of the form before wrote it (decodeText). */
function decodeGrant(s: string | undefined): LinkGrant | undefined {
  const m = s ? /^g:([a-z0-9][a-z0-9-]{0,39}),(admin|member|server),([0-9a-f]{64}|-),([0-9a-f]{64}),([0-9a-f]{128})(?:,([0-9a-f]{64}))?$/.exec(s) : null;
  return m ? { group: m[1]!, role: m[2] as JoinRole, genesis: m[3] === '-' ? null : m[3]!, granter: m[4]!, signature: m[5]!, ...(m[6] ? { linkKey: m[6] } : {}) } : undefined;
}

/** The hash of a workspace's secret, as a link carries it (0121). */
export const secretHashOf = (secret: string) => hashing('sha256').update(signedText('kuraa-secret', secret)).digest('hex');

/**
 * A link bound to one signing key (0698): its key's secret half taken out, and its word for that key alone put in. Null
 * where the link has no key of its own, or not its secret half, to give its word with.
 */
export function boundTo(code: string, signer: string): string | null {
  const l = decodeLink(code);
  if (!isHexKey(signer)) return null;
  const proof = linkProofFor(l, signer);
  if (!proof || !l.linkSecret) return null;
  const { linkSecret: _, historyKey: __, ...rest } = l;
  void _;
  void __;
  return encodeLink({ ...rest, bound: { signer, proof } });
}

/** A link as shown to another device (0121): without the secret half of its key, which only its holder keeps. */
export function withoutSecret(code: string): string {
  const l = decodeLink(code);
  if (!l.linkSecret && !l.historyKey) return code;
  const rest = { ...l };
  delete rest.linkSecret;
  // Nor the key to the workspace's own history (0757), which only its holder opens with.
  delete rest.historyKey;
  return encodeLink(rest);
}

/** A link given the seed of the key its maker sealed the workspace's own history's key to (0757): its holder's alone. */
export function withHistoryKey(code: string, seed: string): string {
  return encodeLink({ ...decodeLink(code), historyKey: seed });
}

/**
 * The link's key's word (0121) that a signing key is its holder's; null where the link carries no key of its own. A link
 * bound to one signing key (0698) gives the word it carries, for that key alone.
 */
export function linkProofFor(l: InviteLink, signer: string): string | null {
  if (!l.linkSecret && l.bound && l.grant?.linkKey) return l.bound.signer === signer ? l.bound.proof : null;
  if (!l.linkSecret || !l.grant?.linkKey) return null;
  const secret = Buffer.from(l.linkSecret, 'hex');
  if (secret.length !== 64 || secret.subarray(32).toString('hex') !== l.grant.linkKey) return null;
  return signHex('device', { publicKey: secret.subarray(32), secretKey: secret }, linkProofMessage(l.workspace.id, l.id, signer));
}

/** Whether a device showing a link holds it (0121): its key signed the device's signing key. Links without a key: yes. */
export function linkProven(l: InviteLink, signer: unknown, proof: unknown): boolean {
  if (!l.grant?.linkKey) return true;
  if (!isHexKey(signer) || !isSignature(proof)) return false;
  return crypto.verify(linkProofMessage(l.workspace.id, l.id, signer), Buffer.from(proof, 'hex'), Buffer.from(l.grant.linkKey, 'hex'));
}

/** The signing key's word (0654) that the link is shown from `device` (this device's key), for a hello: null where the link has no key. */
export function holderProofFor(l: InviteLink, signing: SigningKey, device: string): string | null {
  if (!l.grant?.linkKey) return null;
  return signHex('device', signing, linkHolderMessage(l.workspace.id, l.id, signing.publicKey.toString('hex'), device));
}

/**
 * Whether the device on a connection (`device`, the key the connection proved) is the one its signing key joins from
 * (0654): that key's word for it. Links without a key: yes, as linkProven.
 */
export function holderProven(l: InviteLink, signer: unknown, device: string, proof: unknown): boolean {
  if (!l.grant?.linkKey) return true;
  if (!isHexKey(signer) || !isHexKey(device) || !isSignature(proof)) return false;
  return crypto.verify(linkHolderMessage(l.workspace.id, l.id, signer, device), Buffer.from(proof, 'hex'), Buffer.from(signer, 'hex'));
}

/** Ways into a workspace besides the DHT, as an invite link carries them. */
export interface LinkHints { relays: string[]; tcp: string[] }

const HINT_TCP = /^[0-9a-f]{64}@[^\s,;|]{3,300}$/;

/** At most so many of each kind of hint is read from a link. */
const HINTS_READ = 8;

/**
 * What a link's maker signs: all it says but its hints, its maker's name, the secret half of its key and how the
 * workspace is read. The list after its maker's key, empty, was the devices it came into the workspace through
 * (0761: no longer in a link), kept in the text so that what is signed is the same on every version.
 */
export const linkMessage = (workspace: string, id: string, expires: number, once: boolean, issuer: string, topic: string, tip?: string, linkKey?: string, secretHash?: string, forkedFrom?: string | null, handover?: string) =>
  Buffer.from(signedText('kuraa-invite', workspace, id, expires, once ? 'once' : 'anyone', issuer, signedList([]), topic, ...(tip ? [`tip:${tip}`] : []), ...(linkKey ? [`key:${linkKey}`] : []), ...(secretHash ? [`secret:${secretHash}`] : []),
    // The workspace it was forked from (0665): the device joining takes it as its own, and fetches from that one's devices.
    ...(forkedFrom ? [`fork:${forkedFrom}`] : []),
    // The latest handover its maker had followed (0942).
    ...(handover ? [`handover:${handover}`] : [])));

// A link written compactly (0761): its fields as bytes, not as hex in text, by compact-encoding (Holepunch's, as the
// peers' messages are), behind a first byte that says the form; base64url after `kuraa-invite:`. About half as long as
// the text it replaces, the secret half of the link's key carried as its seed alone (its public half is the grant's).

/** The first byte of a link written compactly; a link of the form before starts with its workspace's id, in hex. */
const FORM = 2;

/** What is in a compact link besides what every link has: one bit each. */
const ONCE = 1;
const FORKED = 2;
const HINTED = 4;
const GRANTED = 8;
const TIPPED = 16;
const KEYED = 32;
const HASHED = 64;
const BOUND = 128;
const OWNER_READS = 256;
const READERS_READ = 512;
const HISTORY_KEYED = 1024;
const HANDED_OVER = 2048;

const ROLES: readonly JoinRole[] = ['admin', 'member', 'server'];

/** Hex as bytes of a fixed length (a key, a signature, a link's id). */
const fixedHex = (enc: Encoder<Uint8Array>): Encoder<string> => ({
  preencode: (s, v) => enc.preencode(s, Buffer.from(v, 'hex')),
  encode: (s, v) => enc.encode(s, Buffer.from(v, 'hex')),
  decode: (s) => Buffer.from(enc.decode(s)).toString('hex'),
});
const key32 = fixedHex(c.fixed32);
const signature = fixedHex(c.fixed64);
const linkId = fixedHex(c.fixed(8));

/** A server that takes TCP (`key@host:port`): its key as bytes, then where it is. */
const tcpHint: Encoder<string> = {
  preencode: (s, v) => {
    key32.preencode(s, v.slice(0, 64));
    c.string.preencode(s, v.slice(65));
  },
  encode: (s, v) => {
    key32.encode(s, v.slice(0, 64));
    c.string.encode(s, v.slice(65));
  },
  decode: (s) => `${key32.decode(s)}@${c.string.decode(s)}`,
};

/** One field of a compact link, to measure and then write. */
interface Field { pre(s: State): void; put(s: State): void }
const field = <T>(enc: Encoder<T>, v: T): Field => ({ pre: (s) => enc.preencode(s, v), put: (s) => enc.encode(s, v) });

function compactFields(l: InviteLink): Field[] {
  const hints = l.hints && (l.hints.relays.length || l.hints.tcp.length) ? l.hints : undefined;
  // The seed alone: the public half is the grant's linkKey (decodeLink puts the two together again).
  const seed = l.linkSecret && l.grant?.linkKey ? l.linkSecret.slice(0, 64) : undefined;
  const flags = (l.once ? ONCE : 0) | (l.workspace.forkedFrom ? FORKED : 0) | (hints ? HINTED : 0) | (l.grant ? GRANTED : 0) | (l.tip ? TIPPED : 0) | (seed ? KEYED : 0)
    | (l.secretHash ? HASHED : 0) | (l.bound ? BOUND : 0) | (l.reading === 'owner' ? OWNER_READS : l.reading === 'readers' ? READERS_READ : 0) | (l.historyKey ? HISTORY_KEYED : 0) | (l.handover ? HANDED_OVER : 0);
  const fs = [field(c.uint8, FORM), field(c.uint, flags), field(c.hex, l.workspace.id), field(key32, l.topic)];
  if (l.workspace.forkedFrom) fs.push(field(c.string, l.workspace.forkedFrom));
  fs.push(field(key32, l.issuer.key), field(c.string, l.issuer.name), field(linkId, l.id), field(c.uint, l.expires), field(signature, l.signature));
  if (hints) fs.push(field(c.array(key32), hints.relays), field(c.array(tcpHint), hints.tcp));
  if (l.grant) {
    const g = l.grant;
    fs.push(field(c.string, g.group), field(c.uint8, ROLES.indexOf(g.role)), field(c.hex, g.genesis ?? ''), field(key32, g.granter), field(signature, g.signature), field(c.hex, g.linkKey ?? ''));
  }
  if (l.tip) fs.push(field(c.hex, l.tip));
  if (seed) fs.push(field(key32, seed));
  if (l.secretHash) fs.push(field(key32, l.secretHash));
  if (l.bound) fs.push(field(key32, l.bound.signer), field(signature, l.bound.proof));
  if (l.historyKey) fs.push(field(key32, l.historyKey));
  if (l.handover) fs.push(field(key32, l.handover));
  return fs;
}

/** A link as the `kuraa-invite:` code people pass on (0761: written compactly). */
export function encodeLink(l: InviteLink): string {
  const fs = compactFields(l);
  const s = c.state();
  for (const f of fs) f.pre(s);
  s.buffer = Buffer.allocUnsafe(s.end);
  for (const f of fs) f.put(s);
  return `kuraa-invite:${Buffer.from(s.buffer).toString('base64url')}`;
}

/** A compact link's bytes, read (FORM first); throws on any that are not one. */
function decodeCompact(bytes: Buffer): InviteLink {
  const s = c.state(0, bytes.length, bytes);
  c.uint8.decode(s);
  const flags = c.uint.decode(s);
  const id = c.hex.decode(s);
  const topic = key32.decode(s);
  const forkedFrom = flags & FORKED ? c.string.decode(s) : null;
  const issuer = { key: key32.decode(s), name: c.string.decode(s) };
  const lid = linkId.decode(s);
  const expires = c.uint.decode(s);
  const sig = signature.decode(s);
  const hints = flags & HINTED ? { relays: c.array(key32).decode(s).slice(0, HINTS_READ), tcp: c.array(tcpHint).decode(s).filter((a) => HINT_TCP.test(a)).slice(0, HINTS_READ) } : undefined;
  let grant: LinkGrant | undefined;
  if (flags & GRANTED) {
    const group = c.string.decode(s);
    const role = ROLES[c.uint8.decode(s)];
    const genesis = c.hex.decode(s);
    const granter = key32.decode(s);
    const granted = signature.decode(s);
    const linkKey = c.hex.decode(s);
    if (!GROUP.test(group) || !role || (genesis && !isHexKey(genesis)) || (linkKey && !isHexKey(linkKey))) throw new Error('damaged');
    grant = { group, role, genesis: genesis || null, granter, signature: granted, ...(linkKey ? { linkKey } : {}) };
  }
  const tip = flags & TIPPED ? c.hex.decode(s) : undefined;
  const seed = flags & KEYED ? key32.decode(s) : undefined;
  const secretHash = flags & HASHED ? key32.decode(s) : undefined;
  const bound = flags & BOUND ? { signer: key32.decode(s), proof: signature.decode(s) } : undefined;
  const historyKey = flags & HISTORY_KEYED ? key32.decode(s) : undefined;
  const handover = flags & HANDED_OVER ? key32.decode(s) : undefined;
  if (!id || !hex.test(id) || !Number.isSafeInteger(expires) || (tip !== undefined && !/^[0-9a-f]{40,64}$/.test(tip)) || (seed && !grant?.linkKey)) throw new Error('damaged');
  return {
    workspace: { id, forkedFrom }, topic, issuer, id: lid, expires, once: !!(flags & ONCE), signature: sig,
    ...(hints ? { hints } : {}), ...(grant ? { grant } : {}), ...(tip ? { tip } : {}),
    ...(seed ? { linkSecret: `${seed}${grant!.linkKey!}` } : {}), ...(secretHash ? { secretHash } : {}), ...(bound ? { bound } : {}),
    ...(flags & OWNER_READS ? { reading: 'owner' as const } : flags & READERS_READ ? { reading: 'readers' as const } : {}),
    ...(historyKey ? { historyKey } : {}), ...(handover ? { handover } : {}),
  };
}

/** Said of a link from before 0050, which a Kuraa of now joins by no more. */
export const TOO_OLD = 'This invite link is from a much older Kuraa. Ask for a new one.';

/** A `kuraa-invite:` code, read: written compactly (0761), or in the form before. */
export function decodeLink(code: string): InviteLink {
  const m = /^kuraa-invite:([A-Za-z0-9_-]+)$/.exec(code.trim());
  if (!m) throw new Error('Not an invite link (it starts with kuraa-invite:)');
  const bytes = Buffer.from(m[1]!, 'base64url');
  if (bytes[0] !== FORM) return decodeText(bytes.toString('utf8'));
  try {
    return decodeCompact(bytes);
  } catch {
    throw new Error('This invite link is damaged');
  }
}

/**
 * The name of a link's maker in a link of the form before (0361): its fields were joined by `|`, so a `|` in it (and
 * the `%` that says so) was written as `%7C` (`%25`).
 */
const nameOfField = (field: string) => field.replace(/%7C/gi, '|').replace(/%25/g, '%');

function decodeHints(s: string | undefined): LinkHints | undefined {
  if (!s) return undefined;
  const m = /^r:([^;]*);t:(.*)$/.exec(s);
  if (!m) return undefined;
  return { relays: m[1]!.split(',').filter((k) => isHexKey(k)).slice(0, HINTS_READ), tcp: m[2]!.split(',').filter((a) => HINT_TCP.test(a)).slice(0, HINTS_READ) };
}

// TRANSITION(0761, until 0.33): a link of the form before, its fields as text joined by `|`, read where it was made by an older Kuraa or given before
function decodeText(payload: string): InviteLink {
  const [id, where, forkedFrom, key, name, linkId, expires, once, signature, throughField, hintsField, grantField, tipField, keyField, hashField, boundField, readingField] = payload.split('|');
  // One made before 0050 carries the workspace's secret in place of a topic (0754: no longer read); one naming devices
  // its maker came in through, from pairing records before 0072 (0712), was signed over them (0761: none now).
  if ((where && /^[0-9a-f]{64}$/.test(where)) || throughField) throw new Error(TOO_OLD);
  const topic = where?.slice(2) ?? '';
  if (!id || !where || !key || !name || !linkId || !signature || throughField === undefined || !hex.test(id) || !isHexKey(topic) || !hex.test(key) || !/^[0-9a-f]{16}$/.test(linkId) || !/^\d+$/.test(expires ?? '') || (once !== '0' && once !== '1') || !hex.test(signature)) {
    throw new Error('This invite link is damaged');
  }
  const hints = decodeHints(hintsField);
  const grant = decodeGrant(grantField);
  if (grantField && !grant) throw new Error('This invite link is damaged');
  const tip = tipField && /^p:[0-9a-f]{40,64}$/.test(tipField) ? tipField.slice(2) : undefined;
  if (tipField && !tip) throw new Error('This invite link is damaged');
  const linkSecret = keyField && /^k:[0-9a-f]{128}$/.test(keyField) ? keyField.slice(2) : undefined;
  if (keyField && !linkSecret) throw new Error('This invite link is damaged');
  const secretHash = hashField && /^h:[0-9a-f]{64}$/.test(hashField) ? hashField.slice(2) : undefined;
  if (hashField && !secretHash) throw new Error('This invite link is damaged');
  const b = boundField ? /^b:([0-9a-f]{64})\.([0-9a-f]{128})$/.exec(boundField) : null;
  if (boundField && !b) throw new Error('This invite link is damaged');
  return {
    workspace: { id, forkedFrom: forkedFrom || null }, topic, issuer: { key, name: nameOfField(name) }, id: linkId, expires: Number(expires), once: once === '1', signature,
    ...(hints ? { hints } : {}), ...(grant ? { grant } : {}), ...(tip ? { tip } : {}), ...(linkSecret ? { linkSecret } : {}), ...(secretHash ? { secretHash } : {}),
    ...(b ? { bound: { signer: b[1]!, proof: b[2]! } } : {}),
    // Said, not checked: one it does not know is left unsaid.
    ...(readingField === 's:o' ? { reading: 'owner' as const } : readingField === 's:r' ? { reading: 'readers' as const } : {}),
  };
}

/**
 * Why a link does not let a device join this workspace, or null if it does:
 * it is for this workspace, made by a member (any member's counts: 0038),
 * signed by it, not expired, and neither revoked nor used.
 */
export function checkLink(l: InviteLink, o: { workspace: string; members: string[]; revoked: string[]; now?: number }): string | null {
  if (l.workspace.id !== o.workspace) return 'the link is for another workspace';
  if (!o.members.includes(l.issuer.key)) return 'the link was made by a device that is not in the workspace';
  if (!linkSigned(l)) return 'the link is not signed by the device it names';
  if (l.expires !== 0 && l.expires < (o.now ?? Date.now())) return 'the link has expired';
  if (o.revoked.includes(l.id)) return l.once ? 'the link was used, or revoked' : 'the link was revoked';
  return null;
}

/** Whether a link is as the device it names made it: its signature over all it says but the workspace's secret. */
export function linkSigned(l: InviteLink): boolean {
  return crypto.verify(linkMessage(l.workspace.id, l.id, l.expires, l.once, l.issuer.key, l.topic, l.tip, l.grant?.linkKey, l.secretHash, l.workspace.forkedFrom, l.handover), Buffer.from(l.signature, 'hex'), Buffer.from(l.issuer.key, 'hex'));
}
